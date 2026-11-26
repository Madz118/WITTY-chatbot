import type { ChatMessage, Conversation, MessageRole, WittyModeId } from '../types/chat.ts';
import { getModeConfig } from './modes.ts';
import { createNewConversation } from './storage.ts';

/** Start preparing a compact summary in the background as conversation approaches 4,000 chars */
export const CONVERSATION_PREPARE_THRESHOLD = 3400;

/** Roll over into a fresh conversation with restored context before crossing 4,000 chars */
export const CONVERSATION_ROLLOVER_THRESHOLD = 3850;

/** Upper bound for compact restored context so it stays lean across multiple rollovers */
export const MAX_CARRIED_CONTEXT_CHARS = 1400;

export function countConversationChars(
  messages: ReadonlyArray<{ content: string }>
): number {
  let total = 0;
  for (const msg of messages) {
    total += msg.content.trim().length;
  }
  return total;
}

export function shouldPrepareSummary(conv: Conversation): boolean {
  if (conv.continuedToId) return false;
  if (conv.messages.length < 2) return false;

  const hasNonEmptyAssistant = conv.messages.some(
    (m) => m.role === 'assistant' && m.content.trim().length > 0
  );
  if (!hasNonEmptyAssistant) return false;

  const totalChars = countConversationChars(conv.messages);
  if (totalChars < CONVERSATION_PREPARE_THRESHOLD) return false;

  if (
    conv.preparedSummary &&
    conv.preparedSummary.messageCount === conv.messages.length
  ) {
    return false;
  }

  return true;
}

export function shouldRolloverOnSend(conv: Conversation, nextUserText: string): boolean {
  if (conv.messages.length === 0) return false;

  const currentChars = countConversationChars(conv.messages);
  const nextChars = currentChars + nextUserText.trim().length;

  // If the current thread is already approaching/at 4,000 chars or this message pushes it there
  if (currentChars >= CONVERSATION_ROLLOVER_THRESHOLD) return true;
  if (nextChars >= CONVERSATION_ROLLOVER_THRESHOLD) return true;
  if (conv.preparedSummary && nextChars >= CONVERSATION_PREPARE_THRESHOLD) return true;

  return false;
}

export function deriveContinuedTitle(originalTitle: string, mode: WittyModeId): string {
  const cleaned = originalTitle.replace(/\s+\(part\s+\d+\)$/i, '').replace(/\s+\(cont\.\)$/i, '').trim();
  const base = cleaned || getModeConfig(mode).name;
  const partMatch = originalTitle.match(/\(part\s+(\d+)\)$/i);
  if (partMatch) {
    const nextPart = Number(partMatch[1]) + 1;
    return `${base} (part ${nextPart})`;
  }
  if (/\(cont\.\)$/i.test(originalTitle.trim())) {
    return `${base} (part 3)`;
  }
  return `${base} (part 2)`;
}

function truncateLine(text: string, maxLen: number): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= maxLen) return singleLine;
  return `${singleLine.slice(0, maxLen - 3).trimEnd()}...`;
}

/**
 * Deterministic fallback compaction used if the summarization API call fails.
 * Preserves prior context, user preferences/statements, questions, and relevant AI replies.
 */
export function buildFallbackSummary(
  messages: ReadonlyArray<{ role: MessageRole; content: string }>,
  previousSummary?: string
): string {
  const sections: string[] = [];

  if (previousSummary && previousSummary.trim()) {
    sections.push(`Prior context: ${truncateLine(previousSummary, 420)}`);
  }

  const userMsgs = messages.filter((m) => m.role === 'user' && m.content.trim().length > 0);
  const aiMsgs = messages.filter((m) => m.role === 'assistant' && m.content.trim().length > 0);

  const recentQuestions = userMsgs
    .filter((m) => m.content.includes('?'))
    .slice(-3)
    .map((m) => truncateLine(m.content, 130));

  const recentUserPoints = userMsgs
    .slice(-4)
    .map((m) => truncateLine(m.content, 150));

  const recentAiPoints = aiMsgs
    .slice(-3)
    .map((m) => truncateLine(m.content, 170));

  if (recentUserPoints.length > 0) {
    sections.push(`User details & topics: ${recentUserPoints.join(' | ')}`);
  }
  if (recentQuestions.length > 0) {
    sections.push(`Recent questions: ${recentQuestions.join(' | ')}`);
  }
  if (recentAiPoints.length > 0) {
    sections.push(`WITTY's recent replies: ${recentAiPoints.join(' | ')}`);
  }

  const combined = sections.join('\n').trim();
  if (combined.length <= MAX_CARRIED_CONTEXT_CHARS) return combined;
  return `${combined.slice(0, MAX_CARRIED_CONTEXT_CHARS - 3).trimEnd()}...`;
}

export function buildSummarizePrompt(
  messages: ReadonlyArray<{ role: MessageRole; content: string }>,
  previousSummary: string | undefined,
  mode: WittyModeId
): { systemInstruction: string; userPrompt: string } {
  const modeName = getModeConfig(mode).name;

  const systemInstruction = `You are a memory compaction engine for WITTY, a witty conversational AI friend.
Your job is to produce a compact, high-signal context summary (under ${MAX_CARRIED_CONTEXT_CHARS} characters) so WITTY can seamlessly continue in a fresh thread without losing memory or repeating itself.

Rules:
- Preserve: user name/preferences/tone, personal facts shared, ongoing topics or storylines, unresolved questions, and key jokes/advice/replies WITTY already gave (so WITTY doesn't repeat them).
- If an earlier summary is provided, merge only NEW facts from the recent messages into a single unified summary—never duplicate old items.
- Write concise bullet points in plain text (no meta-commentary like "Here is the summary").
- Keep it under ${MAX_CARRIED_CONTEXT_CHARS} characters.`;

  const transcript = messages
    .filter((m) => m.content.trim().length > 0)
    .map((m) => `${m.role === 'user' ? 'User' : 'WITTY'}: ${m.content.trim()}`)
    .join('\n\n');

  const priorBlock = previousSummary?.trim()
    ? `EARLIER THREAD MEMORY:\n${previousSummary.trim()}\n\n`
    : '';

  const userPrompt = `Active mode: ${modeName}\n\n${priorBlock}NEW MESSAGES TO COMPACT:\n${transcript}`;

  return { systemInstruction, userPrompt };
}

export function createContinuedConversation(
  parentConv: Conversation,
  summaryText: string,
  nextMode?: WittyModeId
): { updatedParent: Conversation; nextConversation: Conversation } {
  const effectiveMode = nextMode ?? parentConv.mode;
  const fresh = createNewConversation(
    effectiveMode,
    deriveContinuedTitle(parentConv.title, effectiveMode)
  );

  const normalizedSummary = summaryText.trim().slice(0, MAX_CARRIED_CONTEXT_CHARS);

  const nextConversation: Conversation = {
    ...fresh,
    personaId: parentConv.personaId,
    carriedContext: normalizedSummary || undefined,
    continuedFrom: {
      id: parentConv.id,
      title: parentConv.title,
    },
  };

  const updatedParent: Conversation = {
    ...parentConv,
    continuedToId: nextConversation.id,
    updatedAt: Date.now(),
  };

  return { updatedParent, nextConversation };
}

export function getConversationCharStats(messages: ReadonlyArray<ChatMessage>): {
  totalChars: number;
  percentOfLimit: number;
} {
  const totalChars = countConversationChars(messages);
  const percentOfLimit = Math.min(100, Math.round((totalChars / 4000) * 100));
  return { totalChars, percentOfLimit };
}
