export type WittyModeId =
  | 'friend-mode'
  | 'random-chaos'
  | 'roast-me'
  | 'reply-generator'
  | 'reality-check'
  | 'make-it-funny'
  | 'daily-dose'
  | 'what-if';

export type MessageRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: number;
  mode: WittyModeId;
  /** Optional metadata for future voice/image/feedback features */
  meta?: {
    vibe?: string;
    regenerated?: boolean;
  };
}

export interface Conversation {
  id: string;
  title: string;
  mode: WittyModeId;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  /** Extension point for future auth, sharing, and persona customization */
  personaId?: string;
  sharedId?: string;
}

export interface WittyModeConfig {
  id: WittyModeId;
  name: string;
  shortLabel: string;
  description: string;
  placeholder: string;
  /** Whether clicking this mode from home/toolbar can immediately generate a prompt-free opening */
  instantLaunch: boolean;
  instantSeedPrompt?: string;
  /** Optional tone/vibe presets shown in the composer for modes like Reply Generator */
  vibes?: string[];
  accent: 'violet' | 'cyan';
  featuredOnHero: boolean;
}

export interface ChatApiRequest {
  mode: WittyModeId;
  messages: Array<{ role: MessageRole; content: string }>;
  vibe?: string;
  stream?: boolean;
}

export interface StorageProvider {
  loadConversations: () => Conversation[];
  saveConversations: (conversations: Conversation[]) => void;
}
