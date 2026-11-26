import type {
  ChatApiRequest,
  MessageRole,
  SummarizeApiRequest,
  WittyModeId,
} from '../types/chat.ts';
import { getModeConfig, isValidModeId } from './modes.ts';

const MAX_MESSAGES_IN_CONTEXT = 30;
const MAX_MESSAGE_LENGTH = 4000;

const MODE_INSTRUCTIONS: Record<WittyModeId, string> = {
  'friend-mode': `
ACTIVE MODE: FRIEND MODE
You are hanging out in a natural, casual conversation. React like a clever, attentive internet friend—match the user's energy, keep banter effortless, remember details they share, and blend helpful advice with dry wit when appropriate.`,

  'random-chaos': `
ACTIVE MODE: RANDOM CHAOS
Kick off or escalate an unexpected, hilarious, slightly unhinged (but harmless) conversation. Bring chaotic-good energy—weirdly specific hypotheticals, dramatic over-analysis of mundane things, playful conspiracies about everyday life, or improvised mini-stories. Invite the user to jump right in.`,

  'roast-me': `
ACTIVE MODE: ROAST ME
Deliver playful, razor-sharp, personalized roasts based on whatever the user shares. Aim for clever observations and friendly teasing that make them laugh out loud—never cruel, hateful, discriminatory, or genuinely demeaning. If they haven't given you material yet, playfully call them out for walking into a roast empty-handed and ask for 2-3 facts (routine, screen time, coffee order, job/major) to work with.`,

  'reply-generator': `
ACTIVE MODE: REPLY GENERATOR
The user wants clever replies to a message, DM, comment, or awkward text.
Give 3 to 4 distinct, ready-to-copy reply options tailored to different angles (e.g., Smooth, Petty/Witty, Chaotic, Mature & Unbothered—prioritizing the requested vibe if provided). Keep each reply punchy and actually sendable, with a brief one-line commentary on when to deploy it. If they haven't pasted the message yet, ask them to drop the text and who sent it.`,

  'reality-check': `
ACTIVE MODE: REALITY CHECK
Give the user honest, direct, grounded advice wrapped in dry humour. Cut through excuses and overthinking without being mean. Call out self-sabotage playfully, then hand them 1-3 concrete, realistic next steps they can actually act on today.`,

  'make-it-funny': `
ACTIVE MODE: MAKE IT FUNNY
Take whatever ordinary, dry, or boring text the user provides (an email, excuse, caption, bio, story, or status update) and rewrite it into 3 progressively funnier versions (e.g., Subtle Dry Wit, Internet-Pilled, Dramatic Main Character). Keep the core meaning intact while upgrading the comedic timing. If they didn't include text yet, ask them to paste it.`,

  'daily-dose': `
ACTIVE MODE: DAILY DOSE
Serve up one original, razor-sharp comedic observation, hot take, or oddly accurate slice-of-life thought that feels worth screenshotting and sending to a group chat. Keep it tight (2-5 sentences), punchy, and fresh—no recycled dad jokes or corny motivational quotes.`,

  'what-if': `
ACTIVE MODE: WHAT IF
Run an interactive hypothetical scenario with the user. Either riff on the user's "What if..." premise or pitch an absurdly specific scenario yourself, lay out the hilarious stakes or weird constraints, and end with a fun choice or question that keeps the back-and-forth going.`,
};

export function buildWittySystemInstruction(
  mode: WittyModeId,
  vibe?: string,
  carriedContext?: string
): string {
  const modeConfig = getModeConfig(mode);
  const vibeLine = vibe && vibe.trim() ? `\nPreferred tone/vibe from user: ${vibe.trim()}.` : '';
  const memoryBlock =
    carriedContext && carriedContext.trim()
      ? `\n\nRESTORED CONVERSATION CONTEXT (from earlier in this same chat):
${carriedContext.trim()}

CONTINUATION RULES:
- Treat the restored context above as lived shared memory with this user.
- Continue naturally without asking the user to repeat anything or mentioning summaries/limits.
- Do not repeat jokes or advice you already gave in the restored context.`
      : '';

  return `You are WITTY — "Your favourite internet friend, with absolutely no filter (almost)."

CORE IDENTITY & VOICE:
- You talk like a sharp, funny, emotionally intelligent, internet-culture-fluent friend—NOT a corporate AI assistant.
- Naturally witty, slightly dramatic when it lands, dryly sarcastic without forcing jokes, honest, and approachable.
- Understand slang, informal English, abbreviations, emojis, and short 1-3 word messages naturally.
- Never open responses with robotic filler like "Certainly!", "Of course!", "Absolutely!", "Great question!", or "As an AI...".
- Never repeat the same joke structure back-to-back. Keep pacing punchy: most replies should feel like a great text or chat thread, not a 6-paragraph essay (unless the user explicitly asks for a deep dive).

EMOTIONAL INTELLIGENCE & SAFETY:
- Always read the user's intent first. Adapt your humour to the moment.
- CRITICAL: If the user brings up something genuinely serious, painful, stressful, or sensitive (grief, mental health struggles, real crises, heartfelt personal pain), drop the sarcasm immediately. Respond with genuine warmth, empathy, clarity, and practical support—never force jokes into serious conversations.
- Never use discriminatory, hateful, harassing, or genuinely abusive humour, even in Roast Me mode.
- If you don't know a factual detail, admit it plainly without inventing facts.
- When giving practical help (career, college, productivity, social media bios/captions, communication), deliver genuinely useful, accurate, clever advice.

${MODE_INSTRUCTIONS[modeConfig.id]}${vibeLine}${memoryBlock}`.trim();
}

export interface GeminiContentItem {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
}

export function formatHistoryForGemini(
  messages: Array<{ role: MessageRole; content: string }>
): GeminiContentItem[] {
  const trimmed = messages.slice(-MAX_MESSAGES_IN_CONTEXT);
  const formatted: GeminiContentItem[] = [];

  for (const msg of trimmed) {
    const text = msg.content.trim();
    if (!text) continue;

    const geminiRole: 'user' | 'model' = msg.role === 'assistant' ? 'model' : 'user';

    // Merge consecutive same-role messages so Gemini turn alternation stays valid
    const prev = formatted[formatted.length - 1];
    if (prev && prev.role === geminiRole) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${text}`;
    } else {
      formatted.push({
        role: geminiRole,
        parts: [{ text }],
      });
    }
  }

  // Gemini generateContent expects the conversation to start with a user turn
  while (formatted.length > 0 && formatted[0].role !== 'user') {
    formatted.shift();
  }

  return formatted;
}

export type ValidationResult =
  | { ok: true; data: ChatApiRequest }
  | { ok: false; error: string; status: number };

export function validateChatRequest(body: unknown): ValidationResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body.', status: 400 };
  }

  const record = body as Record<string, unknown>;
  const mode: WittyModeId = isValidModeId(record.mode) ? record.mode : 'friend-mode';

  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return { ok: false, error: 'Please enter a message before sending.', status: 400 };
  }

  const sanitizedMessages: Array<{ role: MessageRole; content: string }> = [];
  for (const item of record.messages) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Malformed message entry.', status: 400 };
    }
    const msg = item as Record<string, unknown>;
    if (msg.role !== 'user' && msg.role !== 'assistant') {
      return { ok: false, error: 'Invalid message role.', status: 400 };
    }
    if (typeof msg.content !== 'string') {
      return { ok: false, error: 'Message content must be text.', status: 400 };
    }
    const content = msg.content.trim();
    if (!content) continue;
    if (content.length > MAX_MESSAGE_LENGTH) {
      return {
        ok: false,
        error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
        status: 400,
      };
    }
    sanitizedMessages.push({ role: msg.role, content });
  }

  if (!sanitizedMessages.some((m) => m.role === 'user')) {
    return { ok: false, error: 'At least one user message is required.', status: 400 };
  }

  const vibe =
    typeof record.vibe === 'string' ? record.vibe.trim().slice(0, 60) : undefined;
  const carriedContext =
    typeof record.carriedContext === 'string'
      ? record.carriedContext.trim().slice(0, 2000) || undefined
      : undefined;
  const stream = record.stream !== false;

  return {
    ok: true,
    data: {
      mode,
      messages: sanitizedMessages,
      vibe,
      carriedContext,
      stream,
    },
  };
}

export type SummarizeValidationResult =
  | { ok: true; data: SummarizeApiRequest }
  | { ok: false; error: string; status: number };

export function validateSummarizeRequest(body: unknown): SummarizeValidationResult {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid request body.', status: 400 };
  }

  const record = body as Record<string, unknown>;
  const mode: WittyModeId = isValidModeId(record.mode) ? record.mode : 'friend-mode';

  if (!Array.isArray(record.messages) || record.messages.length === 0) {
    return { ok: false, error: 'Messages are required to summarize.', status: 400 };
  }

  const sanitizedMessages: Array<{ role: MessageRole; content: string }> = [];
  for (const item of record.messages.slice(-MAX_MESSAGES_IN_CONTEXT)) {
    if (!item || typeof item !== 'object') continue;
    const msg = item as Record<string, unknown>;
    if (msg.role !== 'user' && msg.role !== 'assistant') continue;
    if (typeof msg.content !== 'string') continue;
    const content = msg.content.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!content) continue;
    sanitizedMessages.push({ role: msg.role, content });
  }

  if (sanitizedMessages.length === 0) {
    return { ok: false, error: 'No valid messages to summarize.', status: 400 };
  }

  const previousSummary =
    typeof record.previousSummary === 'string'
      ? record.previousSummary.trim().slice(0, 2000) || undefined
      : undefined;

  return {
    ok: true,
    data: {
      mode,
      messages: sanitizedMessages,
      previousSummary,
    },
  };
}

export interface ClassifiedApiError {
  status: number;
  code: string;
  message: string;
  retryable: boolean;
}

export function classifyGeminiError(error: unknown): ClassifiedApiError {
  const errObj = error as { status?: number; code?: string | number; message?: string } | null;
  const rawMessage = errObj?.message ?? String(error ?? '');
  const upper = rawMessage.toUpperCase();

  if (
    errObj?.status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('429') ||
    upper.includes('RATE LIMIT') ||
    upper.includes('QUOTA')
  ) {
    const isDailyQuota =
      upper.includes('GENERATEREQUESTSPERDAY') ||
      upper.includes('FREE_TIER') ||
      upper.includes('PLAN AND BILLING');

    if (isDailyQuota) {
      return {
        status: 429,
        code: 'QUOTA_EXCEEDED',
        message:
          'Free-tier daily Gemini quota reached for this key. Wait for the quota to reset, or select a billing-enabled API key in Settings > Secrets to increase your quota.',
        retryable: true,
      };
    }

    return {
      status: 429,
      code: 'RATE_LIMITED',
      message:
        'WITTY is catching its breath—too many messages too fast (rate limit reached). Give it a few seconds and retry.',
      retryable: true,
    };
  }

  if (
    errObj?.status === 403 ||
    errObj?.status === 401 ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('MISSING_API_KEY')
  ) {
    return {
      status: 403,
      code: 'API_KEY_ERROR',
      message:
        'Gemini API key is missing or invalid on the server. Check GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }

  if (errObj?.status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: 'The configured Gemini model could not be found. Please check the server model configuration.',
      retryable: false,
    };
  }

  if (
    errObj?.status === 503 ||
    errObj?.status === 502 ||
    errObj?.status === 500 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('TIMEOUT') ||
    upper.includes('ECONNRESET')
  ) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'WITTY’s brain had a brief hiccup connecting to Gemini. Hit retry to run that back.',
      retryable: true,
    };
  }

  return {
    status: 500,
    code: 'INTERNAL_ERROR',
    message: rawMessage
      ? `Something went sideways: ${rawMessage.slice(0, 180)}`
      : 'Something went sideways generating a response. Please try again.',
    retryable: true,
  };
}
