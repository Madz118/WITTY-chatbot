import type { Conversation, WittyModeId } from '../types/chat.ts';
import { getModeConfig } from './modes.ts';

const STORAGE_KEY = 'witty_conversations_v1';
const MAX_STORED_CONVERSATIONS = 40;

export function createNewConversation(
  mode: WittyModeId = 'friend-mode',
  customTitle?: string
): Conversation {
  const now = Date.now();
  const modeCfg = getModeConfig(mode);
  return {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `conv_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: customTitle || modeCfg.name,
    mode,
    messages: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function deriveConversationTitle(firstUserMessage: string, mode: WittyModeId): string {
  const cleaned = firstUserMessage.replace(/\s+/g, ' ').trim();
  if (!cleaned) return getModeConfig(mode).name;
  if (cleaned.length <= 38) return cleaned;
  return `${cleaned.slice(0, 35).trimEnd()}...`;
}

export function loadConversations(): Conversation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (c): c is Conversation =>
        Boolean(c) &&
        typeof c.id === 'string' &&
        typeof c.mode === 'string' &&
        Array.isArray(c.messages)
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmed = conversations.slice(0, MAX_STORED_CONVERSATIONS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
