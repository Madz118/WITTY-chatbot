import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  buildWittySystemInstruction,
  classifyGeminiError,
  formatHistoryForGemini,
  validateChatRequest,
  validateSummarizeRequest,
} from './src/lib/wittyPrompt.ts';
import {
  buildSummarizePrompt,
  MAX_CARRIED_CONTEXT_CHARS,
} from './src/lib/conversationManager.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

// Simple per-IP sliding window rate limiter (45 requests / 60s)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 45;
const rateBuckets = new Map<string, number[]>();

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const timestamps = (rateBuckets.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    const oldest = timestamps[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    rateBuckets.set(ip, timestamps);
    return { allowed: false, retryAfterSeconds };
  }
  timestamps.push(now);
  rateBuckets.set(ip, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    const err = new Error('MISSING_API_KEY: GEMINI_API_KEY is not configured.');
    (err as { status?: number }).status = 403;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      const isTransient = classified.status === 503 || classified.status === 500;
      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await sleep(350 * attempt);
    }
  }
  throw lastError;
}

let primaryCooldownUntil = 0;

async function generateWittyWithFallback(
  ai: GoogleGenAI,
  contents: ReturnType<typeof formatHistoryForGemini>,
  systemInstruction: string
) {
  const now = Date.now();
  if (now >= primaryCooldownUntil) {
    try {
      return await withTransientRetry(() =>
        ai.models.generateContent({
          model: PRIMARY_MODEL,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );
    } catch (primaryErr) {
      const classified = classifyGeminiError(primaryErr);
      if (classified.status !== 429) {
        throw primaryErr;
      }
      // Pause hitting primary model for 5 minutes when its quota/rate bucket is exhausted
      primaryCooldownUntil = Date.now() + 5 * 60_000;
    }
  }

  return await withTransientRetry(() =>
    ai.models.generateContent({
      model: FALLBACK_MODEL,
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
      },
    })
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    const configured = Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, model: PRIMARY_MODEL, fallbackModel: FALLBACK_MODEL, configured });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSeconds));
      res.status(429).json({
        error: `Whoa, slow down—rate limit reached. Try again in ${rate.retryAfterSeconds}s.`,
        code: 'RATE_LIMITED',
        retryable: true,
      });
      return;
    }

    const validation = validateChatRequest(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({
        error: validation.error,
        code: 'VALIDATION_ERROR',
        retryable: false,
      });
      return;
    }

    const { mode, messages, vibe, carriedContext, stream } = validation.data;
    const systemInstruction = buildWittySystemInstruction(mode, vibe, carriedContext);
    const contents = formatHistoryForGemini(messages);

    if (stream === false) {
      try {
        const ai = getGeminiClient();
        const response = await generateWittyWithFallback(ai, contents, systemInstruction);
        const text = response.text ?? '';
        res.json({ text });
      } catch (err) {
        const classified = classifyGeminiError(err);
        if (classified.status === 429) {
          console.warn('[WITTY /api/chat quota]', classified.code, classified.status);
        } else {
          console.error('[WITTY /api/chat error]', classified.code, classified.status);
        }
        res.status(classified.status).json({
          error: classified.message,
          code: classified.code,
          retryable: classified.retryable,
        });
      }
      return;
    }

    // Server-Sent Events (SSE) streaming response
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const writeEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const ai = getGeminiClient();
      const response = await generateWittyWithFallback(ai, contents, systemInstruction);

      const fullText = response.text ?? '';
      if (!fullText) {
        throw new Error('Empty response received from Gemini.');
      }

      // Stream out over SSE in small word-group chunks for natural typing flow
      const tokens = fullText.match(/\S+\s*/g) ?? [fullText];
      const chunkSize = 4;
      for (let i = 0; i < tokens.length; i += chunkSize) {
        if (res.writableEnded) break;
        writeEvent({ text: tokens.slice(i, i + chunkSize).join('') });
        if (i + chunkSize < tokens.length) {
          await sleep(18);
        }
      }

      writeEvent({ done: true });
      res.end();
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (classified.status === 429) {
        console.warn('[WITTY /api/chat stream quota]', classified.code, classified.status);
      } else {
        console.error('[WITTY /api/chat stream error]', classified.code, classified.status);
      }
      writeEvent({
        error: classified.message,
        code: classified.code,
        status: classified.status,
        retryable: classified.retryable,
      });
      res.end();
    }
  });

  app.post('/api/summarize', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const rate = checkRateLimit(clientIp);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Rate limit reached while compacting conversation.',
        code: 'RATE_LIMITED',
        retryable: true,
      });
      return;
    }

    const validation = validateSummarizeRequest(req.body);
    if (!validation.ok) {
      res.status(validation.status).json({
        error: validation.error,
        code: 'VALIDATION_ERROR',
        retryable: false,
      });
      return;
    }

    const { mode, messages, previousSummary } = validation.data;
    const { systemInstruction, userPrompt } = buildSummarizePrompt(
      messages,
      previousSummary,
      mode
    );

    try {
      const ai = getGeminiClient();
      const response = await generateWittyWithFallback(
        ai,
        [{ role: 'user', parts: [{ text: userPrompt }] }],
        systemInstruction
      );
      const summary = (response.text ?? '').trim().slice(0, MAX_CARRIED_CONTEXT_CHARS);
      if (!summary) {
        throw new Error('Empty summary returned from model.');
      }
      res.json({ summary });
    } catch (err) {
      const classified = classifyGeminiError(err);
      console.warn('[WITTY /api/summarize fallback]', classified.code, classified.status);
      res.status(classified.status).json({
        error: classified.message,
        code: classified.code,
        retryable: classified.retryable,
      });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WITTY server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WITTY server:', err);
  process.exit(1);
});
