import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpLeft,
  Check,
  Copy,
  Flame,
  HelpCircle,
  Home,
  Menu,
  MessageSquareReply,
  Plus,
  RefreshCw,
  Scale,
  Send,
  Shuffle,
  SmilePlus,
  Sparkles,
  Square,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { getModeConfig, WITTY_MODES } from '../lib/modes';
import type { ChatMessage, Conversation, WittyModeId } from '../types/chat';
import { FormattedMessage } from './FormattedMessage';
import { WittyAvatar } from './WittyAvatar';

interface ChatWorkspaceProps {
  conversations: Conversation[];
  activeConversation: Conversation;
  isGenerating: boolean;
  errorMessage: string | null;
  onSelectConversation: (id: string) => void;
  onCreateConversation: (mode?: WittyModeId) => void;
  onDeleteConversation: (id: string) => void;
  onClearConversation: () => void;
  onChangeMode: (mode: WittyModeId) => void;
  onSendMessage: (text: string, vibe?: string) => void;
  onRegenerateLast: () => void;
  onRetryLast: () => void;
  onStopGenerating: () => void;
  onGoHome: () => void;
}

const MODE_ICONS: Record<WittyModeId, typeof Flame> = {
  'random-chaos': Shuffle,
  'roast-me': Flame,
  'reply-generator': MessageSquareReply,
  'reality-check': Scale,
  'daily-dose': Sun,
  'make-it-funny': SmilePlus,
  'what-if': HelpCircle,
  'friend-mode': Sparkles,
};

const MODE_QUICK_CHIPS: Record<WittyModeId, string[]> = {
  'friend-mode': [
    'Tell me a story that escalated way too fast.',
    'Give me 3 brutally honest life tips.',
    'I am bored, entertain me.',
  ],
  'random-chaos': [
    'Hit me with fresh chaos.',
    'Start a petty workplace conspiracy.',
    'Give me an unhinged 2am thought.',
  ],
  'roast-me': [
    'I drink iced coffee in winter and snooze 4 alarms.',
    'Roast my daily routine.',
    'I have 47 open browser tabs right now.',
  ],
  'reply-generator': [
    'They texted "hey stranger 👀" after 4 months.',
    'My boss asked "Got a quick minute?" at 4:58 PM.',
    'Someone replied "k." to a whole paragraph.',
  ],
  'reality-check': [
    "Tell me why I'm procrastinating.",
    'Should I double-text them or protect my peace?',
    'I keep buying courses instead of starting.',
  ],
  'make-it-funny': [
    'Turn "Running 15 mins late, sorry!" into comedy.',
    'Make an Instagram bio about coffee and poor sleep.',
    'Rewrite "Per my last email" so it hurts politely.',
  ],
  'daily-dose': [
    'Give me today’s Daily Dose.',
    'One more—make it slightly unhinged.',
    'Give me a sharp observation about modern dating.',
  ],
  'what-if': [
    'What if everyone could see your internal monologue for 10 seconds?',
    'What if you woke up as your boss tomorrow?',
    'Pitch me a bizarre What If scenario.',
  ],
};

function formatTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function ChatWorkspace({
  conversations,
  activeConversation,
  isGenerating,
  errorMessage,
  onSelectConversation,
  onCreateConversation,
  onDeleteConversation,
  onClearConversation,
  onChangeMode,
  onSendMessage,
  onRegenerateLast,
  onRetryLast,
  onStopGenerating,
  onGoHome,
}: ChatWorkspaceProps) {
  const [input, setInput] = useState('');
  const [selectedVibe, setSelectedVibe] = useState<string>('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeModeConfig = getModeConfig(activeConversation.mode);
  const ActiveModeIcon = MODE_ICONS[activeModeConfig.id];

  // Reset selected vibe when mode changes
  useEffect(() => {
    setSelectedVibe(activeModeConfig.vibes?.[0] ?? '');
  }, [activeModeConfig.id, activeModeConfig.vibes]);

  // Auto-scroll to latest message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation.messages.length, activeConversation.messages[activeConversation.messages.length - 1]?.content, isGenerating]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, [input]);

  const handleSubmit = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isGenerating) return;
    setInput('');
    onSendMessage(trimmed, selectedVibe || undefined);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId((prev) => (prev === msg.id ? null : prev)), 1800);
    } catch {
      // Clipboard fallback ignored if blocked
    }
  };

  const handleInstantSpark = () => {
    if (isGenerating || !activeModeConfig.instantSeedPrompt) return;
    onSendMessage(activeModeConfig.instantSeedPrompt, selectedVibe || undefined);
  };

  const lastMessage = activeConversation.messages[activeConversation.messages.length - 1];
  const lastAssistantId =
    [...activeConversation.messages].reverse().find((m) => m.role === 'assistant')?.id ?? null;

  const parentConversation = activeConversation.continuedFrom
    ? conversations.find((c) => c.id === activeConversation.continuedFrom?.id) ?? null
    : null;
  const nextConversation = activeConversation.continuedToId
    ? conversations.find((c) => c.id === activeConversation.continuedToId) ?? null
    : null;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#131319] border-r border-white/[0.07]">
      <div className="p-4 border-b border-white/[0.07] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            onCreateConversation(activeConversation.mode);
            setMobileDrawerOpen(false);
          }}
          className="flex-1 inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-sm font-semibold text-[#F8FAFC] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New conversation</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(false)}
          className="lg:hidden min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#A1A1AA] hover:text-[#F8FAFC] hover:bg-white/5"
          aria-label="Close navigation drawer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="p-3 border-b border-white/[0.07]">
        <p className="px-2 pb-2 text-xs font-medium text-[#A1A1AA]">Interaction Modes</p>
        <div className="grid grid-cols-2 gap-1.5">
          {WITTY_MODES.map((m) => {
            const Icon = MODE_ICONS[m.id];
            const isActive = m.id === activeConversation.mode;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onChangeMode(m.id);
                  setMobileDrawerOpen(false);
                }}
                className={`flex items-center gap-2 min-h-[38px] px-2.5 py-1.5 rounded-lg text-[12px] font-medium transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#8B5CF6]/20 text-[#F8FAFC] border border-[#8B5CF6]/50'
                    : 'bg-[#191920] text-[#A1A1AA] hover:text-[#F8FAFC] hover:bg-[#20202a] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    m.accent === 'cyan' ? 'text-[#22D3EE]' : 'text-[#8B5CF6]'
                  }`}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">{m.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Conversation History */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1">
        <p className="px-2 pb-1.5 text-xs font-medium text-[#A1A1AA]">Recent Chats</p>
        {conversations.map((conv) => {
          const isSelected = conv.id === activeConversation.id;
          const modeLabel = getModeConfig(conv.mode).shortLabel;
          return (
            <div
              key={conv.id}
              className={`group flex items-center gap-1 rounded-xl transition-colors ${
                isSelected ? 'bg-[#191920] border border-white/10' : 'hover:bg-white/[0.04]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectConversation(conv.id);
                  setMobileDrawerOpen(false);
                }}
                className="flex-1 min-w-0 text-left px-3 py-2.5 cursor-pointer"
              >
                <p
                  className={`text-sm font-medium truncate ${
                    isSelected ? 'text-[#F8FAFC]' : 'text-[#F8FAFC]/80'
                  }`}
                >
                  {conv.title}
                </p>
                <p className="text-[11px] text-[#A1A1AA] truncate mt-0.5">
                  {modeLabel} · {conv.messages.length} msgs
                  {conv.continuedToId ? ' · continued' : ''}
                </p>
              </button>
              {conversations.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteConversation(conv.id)}
                  aria-label={`Delete '${conv.title}'`}
                  className="min-h-[36px] min-w-[36px] mr-1 flex items-center justify-center rounded-lg text-[#A1A1AA] opacity-60 group-hover:opacity-100 hover:text-rose-400 hover:bg-white/5 transition-all cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="p-3 border-t border-white/[0.07]">
        <button
          type="button"
          onClick={onGoHome}
          className="w-full inline-flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-xl bg-[#191920] hover:bg-[#22222c] border border-white/[0.08] text-xs font-medium text-[#A1A1AA] hover:text-[#F8FAFC] transition-colors cursor-pointer"
        >
          <Home className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Back to WITTY Home</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-64px)] flex bg-[#101014] text-[#F8FAFC] overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[312px] shrink-0 h-full">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Chat Panel */}
      <section className="flex-1 flex flex-col min-w-0 h-full">
        {/* Chat Sub-header */}
        <div className="shrink-0 h-14 px-4 sm:px-6 border-b border-white/[0.07] bg-[#101014] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Open conversations and modes"
              className="lg:hidden min-h-[40px] min-w-[40px] -ml-1 flex items-center justify-center rounded-xl text-[#A1A1AA] hover:text-[#F8FAFC] hover:bg-white/5 cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div
              className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                activeModeConfig.accent === 'cyan'
                  ? 'bg-[#22D3EE]/12 text-[#22D3EE]'
                  : 'bg-[#8B5CF6]/15 text-[#8B5CF6]'
              }`}
            >
              <ActiveModeIcon className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-sm sm:text-base font-semibold text-[#F8FAFC] truncate">
                {activeModeConfig.name}
              </h1>
              <p className="text-xs text-[#A1A1AA] truncate hidden sm:block">
                {activeModeConfig.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeConversation.messages.length > 0 && (
              <button
                type="button"
                onClick={onClearConversation}
                disabled={isGenerating}
                aria-label="Clear conversation"
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-white/10 bg-[#191920] hover:bg-[#22222c] disabled:opacity-40 text-xs font-medium text-[#A1A1AA] hover:text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Clear<span className="hidden sm:inline"> conversation</span>
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Message Stream */}
        <div
          className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
          data-testid="chat-message-list"
        >
          <div className="max-w-3xl mx-auto space-y-6">
            {activeConversation.continuedFrom && (
              <div className="flex items-center justify-center">
                {parentConversation ? (
                  <button
                    type="button"
                    onClick={() => onSelectConversation(parentConversation.id)}
                    className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-[#22D3EE] transition-colors py-1 cursor-pointer"
                  >
                    <ArrowUpLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      Continued from{' '}
                      <span className="text-[#F8FAFC]/85 underline decoration-white/20 underline-offset-4">
                        {parentConversation.title}
                      </span>
                    </span>
                  </button>
                ) : (
                  <span className="text-xs text-[#A1A1AA]/80 py-1">
                    Continued from earlier chat
                  </span>
                )}
              </div>
            )}

            {activeConversation.messages.length === 0 ? (
              <div className="py-10 sm:py-16 flex flex-col items-center text-center">
                <WittyAvatar size="lg" />
                <h2 className="mt-4 font-display text-2xl font-semibold text-[#F8FAFC]">
                  {activeModeConfig.name} is ready
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#A1A1AA] leading-relaxed">
                  {activeModeConfig.description}
                </p>

                {activeModeConfig.instantLaunch && (
                  <button
                    type="button"
                    onClick={handleInstantSpark}
                    disabled={isGenerating}
                    className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] text-sm font-semibold text-[#101014] transition-colors cursor-pointer"
                  >
                    <ActiveModeIcon className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {activeModeConfig.id === 'random-chaos'
                        ? 'Drop Random Chaos'
                        : activeModeConfig.id === 'daily-dose'
                        ? 'Get Today’s Daily Dose'
                        : 'Pitch a What If'}
                    </span>
                  </button>
                )}

                <div className="mt-8 w-full max-w-xl space-y-2">
                  <p className="text-xs text-[#A1A1AA]">Or start with one of these</p>
                  <div className="flex flex-wrap justify-center gap-2">
                    {MODE_QUICK_CHIPS[activeModeConfig.id].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => onSendMessage(chip, selectedVibe || undefined)}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#191920] hover:bg-[#22222c] border border-white/10 hover:border-[#8B5CF6]/50 text-xs sm:text-sm text-[#F8FAFC] transition-colors text-left cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              activeConversation.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isLatestAssistant = msg.id === lastAssistantId;
                const isStreamingEmpty =
                  !isUser && isGenerating && msg.id === lastMessage?.id && !msg.content;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] flex flex-col items-end">
                        <div className="px-4 py-3 rounded-2xl rounded-br-sm bg-[#8B5CF6]/20 border border-[#8B5CF6]/40 text-[15px] text-[#F8FAFC] leading-relaxed whitespace-pre-wrap break-words">
                          {msg.content}
                        </div>
                        <span className="mt-1.5 text-[11px] text-[#A1A1AA]">
                          You · {formatTime(msg.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                }

                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <WittyAvatar size="sm" className="mt-1" />
                    <div className="flex-1 min-w-0 max-w-[90%] sm:max-w-[82%]">
                      <div
                        className={`rounded-2xl rounded-bl-sm bg-[#191920] border border-white/[0.08] ${
                          isStreamingEmpty ? 'w-fit px-4 py-3' : 'w-fit max-w-full px-4 py-3.5'
                        }`}
                      >
                        {isStreamingEmpty ? (
                          <div
                            className="flex items-center gap-1.5 py-1"
                            aria-label="WITTY is typing"
                          >
                            <span className="w-2 h-2 rounded-full bg-[#22D3EE] typing-dot" />
                            <span className="w-2 h-2 rounded-full bg-[#8B5CF6] typing-dot" />
                            <span className="w-2 h-2 rounded-full bg-[#22D3EE] typing-dot" />
                          </div>
                        ) : (
                          <FormattedMessage content={msg.content} />
                        )}
                      </div>

                      {msg.content && (
                        <div className="mt-1.5 flex items-center justify-between gap-3 px-1">
                          <span className="text-[11px] text-[#A1A1AA]">
                            WITTY · {getModeConfig(msg.mode).shortLabel} ·{' '}
                            {formatTime(msg.createdAt)}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopy(msg)}
                              aria-label="Copy response"
                              className="inline-flex items-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-medium text-[#A1A1AA] hover:text-[#F8FAFC] hover:bg-white/5 transition-colors cursor-pointer"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-[#22D3EE]" aria-hidden="true" />
                                  <span className="text-[#22D3EE]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>

                            {isLatestAssistant && !isGenerating && (
                              <button
                                type="button"
                                onClick={onRegenerateLast}
                                aria-label="Regenerate response"
                                className="inline-flex items-center gap-1 min-h-[30px] px-2 py-1 rounded-md text-[11px] font-medium text-[#A1A1AA] hover:text-[#F8FAFC] hover:bg-white/5 transition-colors cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Regenerate</span>
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}

            {nextConversation && (
              <div className="pt-2 flex items-center justify-center border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => onSelectConversation(nextConversation.id)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-[#22D3EE] transition-colors py-2 cursor-pointer"
                >
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Continued in{' '}
                    <span className="text-[#F8FAFC]/85 underline decoration-white/20 underline-offset-4">
                      {nextConversation.title}
                    </span>
                  </span>
                </button>
              </div>
            )}

            {/* Inline Error State */}
            {errorMessage && (
              <div
                role="alert"
                className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 text-sm text-rose-200">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={onRetryLast}
                  disabled={isGenerating}
                  className="self-start sm:self-center shrink-0 inline-flex items-center gap-1.5 min-h-[36px] px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-semibold text-rose-100 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer Area */}
        <div className="shrink-0 border-t border-white/[0.07] bg-[#101014] px-4 sm:px-6 py-3 sm:py-4">
          <div className="max-w-3xl mx-auto">
            {/* Mode-specific Vibe Controls or Instant Spark */}
            {(activeModeConfig.vibes || activeModeConfig.instantLaunch) && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                {activeModeConfig.vibes ? (
                  <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tone options">
                    <span className="text-xs text-[#A1A1AA] mr-1">Vibe:</span>
                    {activeModeConfig.vibes.map((vibe) => (
                      <button
                        key={vibe}
                        type="button"
                        onClick={() => setSelectedVibe(vibe)}
                        className={`min-h-[30px] px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          selectedVibe === vibe
                            ? 'bg-[#8B5CF6] text-[#F8FAFC]'
                            : 'bg-[#191920] text-[#A1A1AA] hover:text-[#F8FAFC] border border-white/10'
                        }`}
                      >
                        {vibe}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div />
                )}

                {activeModeConfig.instantLaunch && activeConversation.messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleInstantSpark}
                    disabled={isGenerating}
                    className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#22D3EE]/12 hover:bg-[#22D3EE]/20 text-xs font-medium text-[#22D3EE] transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <ActiveModeIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {activeModeConfig.id === 'random-chaos'
                        ? 'New chaos'
                        : activeModeConfig.id === 'daily-dose'
                        ? 'Fresh dose'
                        : 'New What If'}
                    </span>
                  </button>
                )}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="flex items-end gap-2 p-2 rounded-2xl bg-[#191920] border border-white/10 focus-within:border-[#8B5CF6]/70 transition-colors"
            >
              <label htmlFor="chat-composer-input" className="sr-only">
                Message WITTY
              </label>
              <textarea
                id="chat-composer-input"
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={activeModeConfig.placeholder}
                className="flex-1 min-h-[44px] max-h-36 resize-none bg-transparent px-3 py-2.5 text-[15px] text-[#F8FAFC] placeholder:text-[#A1A1AA]/70 focus:outline-none leading-relaxed"
              />

              {isGenerating ? (
                <button
                  type="button"
                  onClick={onStopGenerating}
                  aria-label="Stop generating"
                  className="shrink-0 min-h-[44px] min-w-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-[#F8FAFC] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="shrink-0 min-h-[44px] min-w-[44px] px-4 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] disabled:opacity-40 disabled:hover:bg-[#8B5CF6] text-[#F8FAFC] flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <span className="hidden sm:inline">Send</span>
                  <Send className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </form>

            <p className="mt-1.5 text-[11px] text-[#A1A1AA]/75 text-center sm:text-left px-1">
              Enter to send · Shift + Enter for new line
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
