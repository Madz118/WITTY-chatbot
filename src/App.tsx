import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatWorkspace } from './components/ChatWorkspace';
import { Homepage } from './components/Homepage';
import { TopBar } from './components/TopBar';
import { streamWittyReply } from './lib/chatClient';
import { getModeConfig, isValidModeId } from './lib/modes';
import {
  createNewConversation,
  deriveConversationTitle,
  loadConversations,
  saveConversations,
} from './lib/storage';
import type { ChatMessage, Conversation, WittyModeId } from './types/chat';

function makeMessageId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const saved = loadConversations();
    return saved.length > 0 ? saved : [createNewConversation('friend-mode')];
  });
  const [activeId, setActiveId] = useState<string>(() => conversations[0]?.id ?? '');
  const [view, setView] = useState<'home' | 'chat'>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return 'chat';
    }
    return 'home';
  });
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const conversationsRef = useRef(conversations);
  conversationsRef.current = conversations;

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  const activeConversation =
    conversations.find((c) => c.id === activeId) ?? conversations[0];

  const runAssistantTurn = useCallback(
    async (convId: string, mode: WittyModeId, historyMessages: ChatMessage[], vibe?: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsGenerating(true);
      setErrorMessage(null);

      const assistantId = makeMessageId();
      const placeholderMessage: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        mode,
        meta: vibe ? { vibe } : undefined,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: [...historyMessages, placeholderMessage],
                updatedAt: Date.now(),
              }
            : c
        )
      );

      try {
        await streamWittyReply(
          {
            mode,
            vibe,
            messages: historyMessages.map((m) => ({
              role: m.role,
              content: m.content,
            })),
          },
          {
            signal: controller.signal,
            onChunk: (delta) => {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === convId
                    ? {
                        ...c,
                        updatedAt: Date.now(),
                        messages: c.messages.map((m) =>
                          m.id === assistantId ? { ...m, content: m.content + delta } : m
                        ),
                      }
                    : c
                )
              );
            },
          }
        );
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to reach WITTY right now. Please try again.';
        setErrorMessage(message);
        // Remove empty assistant placeholder if nothing streamed yet
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  messages: c.messages.filter(
                    (m) => m.id !== assistantId || m.content.trim().length > 0
                  ),
                }
              : c
          )
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsGenerating(false);
      }
    },
    []
  );

  const handleSendMessage = useCallback(
    (text: string, vibe?: string, targetConvId?: string, overrideMode?: WittyModeId) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const convId = targetConvId ?? activeConversation.id;
      const targetConv =
        conversationsRef.current.find((c) => c.id === convId) ?? activeConversation;
      const effectiveMode = overrideMode ?? targetConv.mode;

      const userMessage: ChatMessage = {
        id: makeMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
        mode: effectiveMode,
        meta: vibe ? { vibe } : undefined,
      };

      const nextMessages = [...targetConv.messages, userMessage];
      const shouldUpdateTitle = targetConv.messages.length === 0;

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                mode: effectiveMode,
                title: shouldUpdateTitle
                  ? deriveConversationTitle(trimmed, effectiveMode)
                  : c.title,
                messages: nextMessages,
                updatedAt: Date.now(),
              }
            : c
        )
      );

      void runAssistantTurn(convId, effectiveMode, nextMessages, vibe);
    },
    [activeConversation, runAssistantTurn]
  );

  const handleStartChat = useCallback(
    (options?: { mode?: WittyModeId; initialPrompt?: string }) => {
      const requestedMode =
        options?.mode && isValidModeId(options.mode) ? options.mode : 'friend-mode';
      const modeCfg = getModeConfig(requestedMode);

      // Reuse an existing empty conversation in the same mode if no prompt, or create a fresh one
      const freshConv = createNewConversation(requestedMode);
      setConversations((prev) => [freshConv, ...prev]);
      setActiveId(freshConv.id);
      setErrorMessage(null);
      setView('chat');

      if (options?.initialPrompt?.trim()) {
        // Trigger immediately on next state cycle using explicit targetConvId & mode
        const userMessage: ChatMessage = {
          id: makeMessageId(),
          role: 'user',
          content: options.initialPrompt.trim(),
          createdAt: Date.now(),
          mode: requestedMode,
        };
        const withUser: Conversation = {
          ...freshConv,
          title: deriveConversationTitle(options.initialPrompt, requestedMode),
          messages: [userMessage],
        };
        setConversations((prev) => [withUser, ...prev.filter((c) => c.id !== freshConv.id)]);
        void runAssistantTurn(freshConv.id, requestedMode, [userMessage]);
        return;
      }

      if (modeCfg.instantLaunch && modeCfg.instantSeedPrompt) {
        const userMessage: ChatMessage = {
          id: makeMessageId(),
          role: 'user',
          content:
            requestedMode === 'random-chaos'
              ? 'Give me some Random Chaos.'
              : requestedMode === 'daily-dose'
              ? 'Hit me with today’s Daily Dose.'
              : 'Pitch me a What If scenario.',
          createdAt: Date.now(),
          mode: requestedMode,
        };
        const withUser: Conversation = {
          ...freshConv,
          title: modeCfg.name,
          messages: [userMessage],
        };
        setConversations((prev) => [withUser, ...prev.filter((c) => c.id !== freshConv.id)]);
        void runAssistantTurn(freshConv.id, requestedMode, [userMessage]);
      }
    },
    [runAssistantTurn]
  );

  const handleCreateConversation = useCallback(
    (mode: WittyModeId = 'friend-mode') => {
      abortRef.current?.abort();
      setIsGenerating(false);
      setErrorMessage(null);
      const fresh = createNewConversation(mode);
      setConversations((prev) => [fresh, ...prev]);
      setActiveId(fresh.id);
    },
    []
  );

  const handleDeleteConversation = useCallback(
    (id: string) => {
      setConversations((prev) => {
        const filtered = prev.filter((c) => c.id !== id);
        if (filtered.length === 0) {
          const fallback = createNewConversation('friend-mode');
          setActiveId(fallback.id);
          return [fallback];
        }
        if (id === activeId) {
          setActiveId(filtered[0].id);
        }
        return filtered;
      });
    },
    [activeId]
  );

  const handleClearConversation = useCallback(() => {
    abortRef.current?.abort();
    setIsGenerating(false);
    setErrorMessage(null);
    const modeCfg = getModeConfig(activeConversation.mode);
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeConversation.id
          ? { ...c, title: modeCfg.name, messages: [], updatedAt: Date.now() }
          : c
      )
    );
  }, [activeConversation.id, activeConversation.mode]);

  const handleChangeMode = useCallback(
    (mode: WittyModeId) => {
      setErrorMessage(null);
      const modeCfg = getModeConfig(mode);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                mode,
                title: c.messages.length === 0 ? modeCfg.name : c.title,
                updatedAt: Date.now(),
              }
            : c
        )
      );
    },
    [activeConversation.id]
  );

  const handleRegenerateLast = useCallback(() => {
    if (isGenerating) return;
    const msgs = activeConversation.messages;
    if (msgs.length === 0) return;

    // Trim trailing assistant messages back to the last user turn
    let lastUserIndex = msgs.length - 1;
    while (lastUserIndex >= 0 && msgs[lastUserIndex].role !== 'user') {
      lastUserIndex--;
    }
    if (lastUserIndex < 0) return;

    const historyUpToUser = msgs.slice(0, lastUserIndex + 1);
    const vibe = historyUpToUser[lastUserIndex]?.meta?.vibe;
    void runAssistantTurn(
      activeConversation.id,
      activeConversation.mode,
      historyUpToUser,
      vibe
    );
  }, [activeConversation, isGenerating, runAssistantTurn]);

  const handleRetryLast = useCallback(() => {
    handleRegenerateLast();
  }, [handleRegenerateLast]);

  const handleStopGenerating = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
  }, []);

  return (
    <div className="min-h-dvh bg-[#101014] text-[#F8FAFC]">
      <TopBar
        view={view}
        onGoHome={() => setView('home')}
        onStartChat={() =>
          view === 'chat'
            ? handleCreateConversation(activeConversation.mode)
            : handleStartChat({ mode: 'friend-mode' })
        }
      />

      {view === 'home' ? (
        <Homepage onStartChat={handleStartChat} />
      ) : (
        <ChatWorkspace
          conversations={conversations}
          activeConversation={activeConversation}
          isGenerating={isGenerating}
          errorMessage={errorMessage}
          onSelectConversation={(id) => {
            abortRef.current?.abort();
            setIsGenerating(false);
            setErrorMessage(null);
            setActiveId(id);
          }}
          onCreateConversation={handleCreateConversation}
          onDeleteConversation={handleDeleteConversation}
          onClearConversation={handleClearConversation}
          onChangeMode={handleChangeMode}
          onSendMessage={(text, vibe) => handleSendMessage(text, vibe)}
          onRegenerateLast={handleRegenerateLast}
          onRetryLast={handleRetryLast}
          onStopGenerating={handleStopGenerating}
          onGoHome={() => setView('home')}
        />
      )}
    </div>
  );
}
