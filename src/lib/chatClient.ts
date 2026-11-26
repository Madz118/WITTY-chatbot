import type { ChatApiRequest, SummarizeApiRequest } from '../types/chat.ts';

export class ChatStreamError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status = 500, code = 'CHAT_ERROR', retryable = true) {
    super(message);
    this.name = 'ChatStreamError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

export async function summarizeConversation(
  payload: SummarizeApiRequest,
  signal?: AbortSignal
): Promise<string> {
  const response = await fetch('/api/summarize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });

  const data = (await response.json().catch(() => ({}))) as {
    summary?: string;
    error?: string;
    code?: string;
    retryable?: boolean;
  };

  if (!response.ok || !data.summary) {
    throw new ChatStreamError(
      data.error || `Summarization failed (${response.status})`,
      response.status,
      data.code || 'SUMMARIZE_ERROR',
      data.retryable ?? response.status >= 500
    );
  }

  return data.summary;
}

export async function streamWittyReply(
  payload: ChatApiRequest,
  callbacks: {
    onChunk: (delta: string) => void;
    signal?: AbortSignal;
  }
): Promise<string> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, stream: true }),
    signal: callbacks.signal,
  });

  const contentType = response.headers.get('content-type') || '';

  if (!response.ok || contentType.includes('application/json')) {
    let data: { error?: string; code?: string; retryable?: boolean } = {};
    try {
      data = await response.json();
    } catch {
      // ignore parse failure
    }
    throw new ChatStreamError(
      data.error || `Request failed (${response.status})`,
      response.status,
      data.code || 'HTTP_ERROR',
      data.retryable ?? response.status >= 500
    );
  }

  if (!response.body) {
    throw new ChatStreamError('No response stream received from server.', 500, 'NO_STREAM', true);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  const processEventBlock = (rawEvent: string) => {
    const lines = rawEvent.split('\n');
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const jsonStr = line.slice(6).trim();
      if (!jsonStr) continue;

      let parsed: {
        text?: string;
        done?: boolean;
        error?: string;
        code?: string;
        status?: number;
        retryable?: boolean;
      };
      try {
        parsed = JSON.parse(jsonStr);
      } catch {
        continue;
      }

      if (parsed.error) {
        throw new ChatStreamError(
          parsed.error,
          parsed.status ?? 500,
          parsed.code ?? 'STREAM_ERROR',
          parsed.retryable ?? true
        );
      }

      if (parsed.text) {
        fullText += parsed.text;
        callbacks.onChunk(parsed.text);
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const rawEvent of events) {
      processEventBlock(rawEvent);
    }
  }

  if (buffer.trim()) {
    processEventBlock(buffer);
  }

  return fullText;
}
