import { useCallback, useEffect, useRef, useState } from 'react';
import { ChatWorkspace } from './components/ChatWorkspace';
import { Homepage } from './components/Homepage';
import { TopBar } from './components/TopBar';
import { streamWittyReply, summarizeConversation } from './lib/chatClient';
import {
  buildFallbackSummary,
  countConversationChars,
  createContinuedConversation,
  shouldPrepareSummary,
  shouldRolloverOnSend,
} from './lib/conversationManager';
import { getModeConfig, isValidModeId } from './lib/modes';
import {
  createNewConversation,
  deriveConversationTitle,
  loadConversations,
  saveConversations,
} from './lib/storage';
import type { ChatMessage, Conversation, PreparedRolloverSummary, WittyModeId } from './types/chat';

function makeMessageId(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

const SUMMARY_TIMEOUT_MS = 5500;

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
  const inFlightSummariesRef = useRef<Map<string, Promise<PreparedRolloverSummary>>>(new Map());

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  const activeConversation =
    conversations.find((c) => c.id === activeId) ?? conversations[0];

  /**
   * Prepares and caches a compact summary once per (conversationId, messageCount)
   * without duplicating work or surfacing API errors to the user.
   */
  const prepareSummaryOnce = useCallback(
    (conv: Conversation): Promise<PreparedRolloverSummary> => {
      if (
        conv.preparedSummary &&
        conv.preparedSummary.messageCount === conv.messages.length
      ) {
        return Promise.resolve(conv.preparedSummary);
      }

      const key = `${conv.id}:${conv.messages.length}`;
      const existingPromise = inFlightSummariesRef.current.get(key);
      if (existingPromise) {
        return existingPromise;
      }

      const messageCountSnapshot = conv.messages.length;
      const charCountSnapshot = countConversationChars(conv.messages);
      const messagesSnapshot = conv.messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const promise = (async (): Promise<PreparedRolloverSummary> => {
        let prepared: PreparedRolloverSummary;
        try {
          const timeoutController = new AbortController();
          const timer = setTimeout(() => timeoutController.abort(), SUMMARY_TIMEOUT_MS);
          try {
            const summaryText = await summarizeConversation(
              {
                mode: conv.mode,
                messages: messagesSnapshot,
                previousSummary: conv.carriedContext,
              },
              timeoutController.signal
            );
            prepared = {
              text: summaryText,
              messageCount: messageCountSnapshot,
              charCount: charCountSnapshot,
              source: 'ai',
              createdAt: Date.now(),
            };
          } finally {
            clearTimeout(timer);
          }
        } catch {
          prepared = {
            text: buildFallbackSummary(messagesSnapshot, conv.carriedContext),
            messageCount: messageCountSnapshot,
            charCount: charCountSnapshot,
            source: 'local',
            createdAt: Date.now(),
          };
        }

        // Persist prepared summary only if it is still relevant (not superseded by an AI summary)
        setConversations((prev) =>
          prev.map((c) => {
            if (c.id !== conv.id) return c;
            if (c.messages.length !== messageCountSnapshot) return c;
            return { ...c, preparedSummary: prepared };
          })
        );

        return prepared;
      })().finally(() => {
        inFlightSummariesRef.current.delete(key);
      });

      inFlightSummariesRef.current.set(key, promise);
      return promise;
    },
    []
  );

  // Monitor active conversation length so reloaded or long threads quietly prepare ahead of 4,000 chars
  useEffect(() => {
    if (isGenerating || !activeConversation) return;
    if (shouldPrepareSummary(activeConversation)) {
      void prepareSummaryOnce(activeConversation);
    }
  }, [activeConversation, isGenerating, prepareSummaryOnce]);

  const runAssistantTurn = useCallback(
    async (
      convId: string,
      mode: WittyModeId,
      historyMessages: ChatMessage[],
      vibe?: string,
      carriedContext?: string,
      options?: {
        existingAssistantId?: string;
        existingController?: AbortController;
      }
    ) => {
      let controller: AbortController;
      if (options?.existingController) {
        controller = options.existingController;
      } else {
        abortRef.current?.abort();
        controller = new AbortController();
        abortRef.current = controller;
      }

      setIsGenerating(true);
      setErrorMessage(null);

      const assistantId = options?.existingAssistantId ?? makeMessageId();
      if (!options?.existingAssistantId) {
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
      }

      let streamedSuccessfully = false;

      try {
        await streamWittyReply(
          {
            mode,
            vibe,
            carriedContext,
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
        streamedSuccessfully = true;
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

        if (streamedSuccessfully) {
          const latestConv = conversationsRef.current.find((c) => c.id === convId);
          if (latestConv && shouldPrepareSummary(latestConv)) {
            void prepareSummaryOnce(latestConv);
          }
        }
      }
    },
    [prepareSummaryOnce]
  );

  const handleSendMessage = useCallback(
    async (text: string, vibe?: string, targetConvId?: string, overrideMode?: WittyModeId) => {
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

      if (shouldRolloverOnSend(targetConv, trimmed)) {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        setIsGenerating(true);
        setErrorMessage(null);

        const cachedReady =
          targetConv.preparedSummary &&
          targetConv.preparedSummary.messageCount === targetConv.messages.length
            ? targetConv.preparedSummary.text
            : null;

        const initialSummary =
          cachedReady ??
          buildFallbackSummary(targetConv.messages, targetConv.carriedContext);

        const { updatedParent, nextConversation } = createContinuedConversation(
          targetConv,
          initialSummary,
          effectiveMode
        );

        const assistantId = makeMessageId();
        const assistantPlaceholder: ChatMessage = {
          id: assistantId,
          role: 'assistant',
          content: '',
          createdAt: Date.now(),
          mode: effectiveMode,
          meta: vibe ? { vibe } : undefined,
        };

        const nextHistory = [userMessage];
        const populatedNextConv: Conversation = {
          ...nextConversation,
          messages: [userMessage, assistantPlaceholder],
          updatedAt: Date.now(),
        };

        // Keep full prior conversation history intact while switching seamlessly into the continued thread
        setConversations((prev) => [
          populatedNextConv,
          ...prev.map((c) => (c.id === updatedParent.id ? updatedParent : c)),
        ]);
        setActiveId(populatedNextConv.id);

        let finalContext = initialSummary;
        if (!cachedReady) {
          try {
            const prepared = await prepareSummaryOnce(targetConv);
            if (controller.signal.aborted) {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === populatedNextConv.id
                    ? {
                        ...c,
                        messages: c.messages.filter(
                          (m) => m.id !== assistantId || m.content.trim().length > 0
                        ),
                      }
                    : c
                )
              );
              return;
            }
            if (prepared.text.trim()) {
              finalContext = prepared.text.trim();
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === populatedNextConv.id ? { ...c, carriedContext: finalContext } : c
                )
              );
            }
          } catch {
            // Keep deterministic fallback context seamlessly
          }
        }

        if (controller.signal.aborted) return;

        void runAssistantTurn(
          populatedNextConv.id,
          effectiveMode,
          nextHistory,
          vibe,
          finalContext,
          {
            existingAssistantId: assistantId,
            existingController: controller,
          }
        );
        return;
      }

      const nextMessages = [...targetConv.messages, userMessage];
      const shouldUpdateTitle = targetConv.messages.length === 0 && !targetConv.continuedFrom;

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

      void runAssistantTurn(
        convId,
        effectiveMode,
        nextMessages,
        vibe,
        targetConv.carriedContext
      );
    },
    [activeConversation, prepareSummaryOnce, runAssistantTurn]
  );

  const handleStartChat = useCallback(
    (options?: { mode?: WittyModeId; initialPrompt?: string }) => {
      const requestedMode =
        options?.mode && isValidModeId(options.mode) ? options.mode : 'friend-mode';
      const modeCfg = getModeConfig(requestedMode);

      const freshConv = createNewConversation(requestedMode);
      setConversations((prev) => [freshConv, ...prev]);
      setActiveId(freshConv.id);
      setErrorMessage(null);
      setView('chat');

      if (options?.initialPrompt?.trim()) {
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
          ? {
              ...c,
              title: modeCfg.name,
              messages: [],
              carriedContext: undefined,
              continuedFrom: undefined,
              continuedToId: undefined,
              preparedSummary: undefined,
              updatedAt: Date.now(),
            }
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
      vibe,
      activeConversation.carriedContext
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
          onSendMessage={(text, vibe) => {
            void handleSendMessage(text, vibe);
          }}
          onRegenerateLast={handleRegenerateLast}
          onRetryLast={handleRetryLast}
          onStopGenerating={handleStopGenerating}
          onGoHome={() => setView('home')}
        />
      )}
    </div>
  );
}
