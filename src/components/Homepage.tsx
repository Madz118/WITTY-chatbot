import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Flame,
  MessageSquareReply,
  Scale,
  Send,
  Shuffle,
  SmilePlus,
  Sparkles,
  Sun,
  HelpCircle,
} from 'lucide-react';
import { EXAMPLE_STARTERS, WITTY_MODES } from '../lib/modes';
import type { WittyModeId } from '../types/chat';
import { WittyAvatar } from './WittyAvatar';

interface HomepageProps {
  onStartChat: (options?: { mode?: WittyModeId; initialPrompt?: string }) => void;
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

const CAPABILITIES: ReadonlyArray<{
  number: string;
  title: string;
  description: string;
  examples: string;
  mode: WittyModeId;
}> = [
  {
    number: '01.',
    title: 'Funny Conversations',
    description:
      'Casual banter, absurd workplace observations, college chaos, and playful arguments that actually feel alive.',
    examples: 'Banter · Playful debates · Hot takes',
    mode: 'friend-mode',
  },
  {
    number: '02.',
    title: 'Savage but Friendly',
    description:
      'Clever comebacks, affectionate roasts, and honest reality checks that hit the nerve without ever crossing the line.',
    examples: 'Roast Me · Reality Check · Comebacks',
    mode: 'roast-me',
  },
  {
    number: '03.',
    title: 'Social Media Helper',
    description:
      'Instagram bios with actual personality, captions that are not cringe, DM replies, reel hooks, and comment energy.',
    examples: 'Bios · Captions · DM Replies',
    mode: 'reply-generator',
  },
  {
    number: '04.',
    title: 'Everyday Life Helper',
    description:
      'Career decisions, procrastination spirals, awkward texts, and real dilemmas solved with sharp wit and real accuracy.',
    examples: 'Career · Productivity · Communication',
    mode: 'reality-check',
  },
  {
    number: '05.',
    title: 'Creative Entertainment',
    description:
      'Unpredictable mini-stories, fictional text threads, interactive What If rabbit holes, and random group-chat challenges.',
    examples: 'Random Chaos · What If · Daily Dose',
    mode: 'what-if',
  },
];

export function Homepage({ onStartChat }: HomepageProps) {
  const [heroInput, setHeroInput] = useState('');

  const heroQuickModes = WITTY_MODES.filter((m) => m.featuredOnHero);

  const handleHeroSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = heroInput.trim();
    if (!trimmed) {
      onStartChat({ mode: 'friend-mode' });
      return;
    }
    onStartChat({ mode: 'friend-mode', initialPrompt: trimmed });
  };

  return (
    <main className="min-h-[calc(100dvh-64px)] bg-[#101014] text-[#F8FAFC]">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/[0.06]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full bg-gradient-to-r from-[#8B5CF6]/15 via-[#22D3EE]/10 to-transparent blur-3xl"
        />

        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-16 sm:pt-20 sm:pb-24">
          <div className="flex flex-col items-center text-center">
            <div className="mb-6 flex items-center gap-3">
              <WittyAvatar size="lg" />
            </div>

            <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#F8FAFC] text-balance">
              WITTY
            </h1>

            <p className="mt-3 font-display text-xl sm:text-2xl font-medium text-[#22D3EE] text-balance">
              Your favourite internet friend.
            </p>

            <p className="mt-3 max-w-xl text-base sm:text-lg text-[#A1A1AA] leading-relaxed text-balance">
              Got problems? Questions? Questionable decisions? Let&apos;s talk.
            </p>

            {/* Primary Chat Input + Start Chatting Action */}
            <form
              onSubmit={handleHeroSubmit}
              className="mt-9 w-full max-w-2xl"
              aria-label="Start a conversation with WITTY"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 p-2 rounded-2xl bg-[#191920] border border-white/10 focus-within:border-[#8B5CF6]/70 transition-colors">
                <label htmlFor="hero-chat-input" className="sr-only">
                  Say something to WITTY
                </label>
                <input
                  id="hero-chat-input"
                  type="text"
                  value={heroInput}
                  onChange={(e) => setHeroInput(e.target.value)}
                  placeholder="Vent, ask something weird, or paste a text you need a comeback for..."
                  className="flex-1 min-h-[44px] bg-transparent px-3.5 text-[15px] text-[#F8FAFC] placeholder:text-[#A1A1AA]/70 focus:outline-none"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] active:scale-[0.98] text-sm font-semibold text-[#F8FAFC] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
                  >
                    <span>{heroInput.trim() ? 'Send' : 'Start chatting'}</span>
                    {heroInput.trim() ? (
                      <Send className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Quick-Launch Featured Mode Buttons */}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5 max-w-3xl">
              {heroQuickModes.map((mode) => {
                const Icon = MODE_ICONS[mode.id];
                const isCyan = mode.accent === 'cyan';
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onStartChat({ mode: mode.id })}
                    className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#191920] hover:bg-[#22222c] border border-white/10 hover:border-white/20 text-sm font-medium text-[#F8FAFC] transition-all active:scale-[0.98] whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isCyan ? 'text-[#22D3EE]' : 'text-[#8B5CF6]'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{mode.name}</span>
                  </button>
                );
              })}
            </div>

            <p className="mt-4 text-xs text-[#A1A1AA]">
              With absolutely no filter (almost) · Zero corporate politeness · Powered by live AI
            </p>
          </div>
        </div>
      </section>

      {/* Example Conversation Starters */}
      <section id="starters" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-b border-white/[0.06]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F8FAFC]">
              Break the ice
            </h2>
            <p className="mt-1.5 text-sm sm:text-base text-[#A1A1AA]">
              Click any prompt to jump straight into a live conversation.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onStartChat({ mode: 'random-chaos' })}
            className="self-start sm:self-auto inline-flex items-center gap-2 min-h-[40px] px-4 py-2 rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/10 hover:bg-[#22D3EE]/15 text-sm font-medium text-[#22D3EE] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Shuffle className="w-4 h-4" aria-hidden="true" />
            <span>Surprise me</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {EXAMPLE_STARTERS.map((starter) => (
            <button
              key={starter.text}
              type="button"
              onClick={() =>
                onStartChat({ mode: starter.mode, initialPrompt: starter.text })
              }
              className="group text-left p-5 rounded-2xl bg-[#191920] hover:bg-[#1f1f29] border border-white/[0.08] hover:border-[#8B5CF6]/45 transition-all flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
            >
              <div>
                <div className="text-xs text-[#A1A1AA] mb-2">
                  <span>{starter.category}</span>
                </div>
                <p className="font-display text-lg font-medium text-[#F8FAFC] leading-snug">
                  &ldquo;{starter.text}&rdquo;
                </p>
              </div>
              <div className="flex items-center justify-between text-xs font-medium text-[#8B5CF6] group-hover:text-[#22D3EE] transition-colors">
                <span>Try this prompt</span>
                <ArrowRight
                  className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* All 8 Interaction Modes */}
      <section id="modes" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 border-b border-white/[0.06]">
        <div className="mb-8">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F8FAFC]">
            Eight modes for whatever mood you&apos;re in
          </h2>
          <p className="mt-1.5 text-sm sm:text-base text-[#A1A1AA]">
            Switch personalities mid-thread anytime—from unhinged banter to sharp, honest advice.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WITTY_MODES.map((mode) => {
            const Icon = MODE_ICONS[mode.id];
            const isCyan = mode.accent === 'cyan';
            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => onStartChat({ mode: mode.id })}
                className="group text-left p-5 rounded-2xl bg-[#191920] hover:bg-[#20202a] border border-white/[0.08] hover:border-white/20 transition-all flex flex-col justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                        isCyan
                          ? 'bg-[#22D3EE]/12 text-[#22D3EE]'
                          : 'bg-[#8B5CF6]/15 text-[#8B5CF6]'
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span className="text-xs text-[#A1A1AA]">
                      {mode.instantLaunch ? 'Instant spark' : 'Interactive'}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                    {mode.name}
                  </h3>
                  <p className="mt-1.5 text-sm text-[#A1A1AA] leading-relaxed">
                    {mode.description}
                  </p>
                </div>

                <div className="text-xs font-medium text-[#F8FAFC]/80 group-hover:text-[#22D3EE] inline-flex items-center gap-1.5 transition-colors">
                  <span>Open {mode.name}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Core Capabilities Showcase */}
      <section id="capabilities" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4 lg:sticky lg:top-24">
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F8FAFC] text-balance">
              Not another polite search bar
            </h2>
            <p className="mt-3 text-sm sm:text-base text-[#A1A1AA] leading-relaxed">
              WITTY remembers your context, catches your sarcasm, knows when to joke and when to be
              real, and never starts a reply with &ldquo;Certainly!&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => onStartChat({ mode: 'friend-mode' })}
              className="mt-6 inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] text-sm font-semibold text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
            >
              <span>Talk to WITTY now</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="lg:col-span-8 divide-y divide-white/[0.08] border-y border-white/[0.08]">
            {CAPABILITIES.map((cap) => (
              <div
                key={cap.number}
                className="py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="max-w-xl">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-xs text-[#22D3EE] tabular-nums">
                      {cap.number}
                    </span>
                    <h3 className="font-display text-lg font-semibold text-[#F8FAFC]">
                      {cap.title}
                    </h3>
                  </div>
                  <p className="mt-1.5 text-sm text-[#A1A1AA] leading-relaxed">
                    {cap.description}
                  </p>
                  <p className="mt-2 text-xs text-[#A1A1AA]/80">{cap.examples}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onStartChat({ mode: cap.mode })}
                  className="self-start sm:self-center shrink-0 min-h-[40px] px-4 py-2 rounded-xl bg-[#191920] hover:bg-[#23232e] border border-white/10 text-xs font-medium text-[#F8FAFC] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Try mode
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="border-t border-white/[0.06] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#A1A1AA]">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-[#F8FAFC]">WITTY</span>
            <span aria-hidden="true">·</span>
            <span>Your favourite internet friend, with absolutely no filter (almost).</span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => onStartChat({ mode: 'daily-dose' })}
              className="hover:text-[#F8FAFC] transition-colors cursor-pointer"
            >
              Daily Dose
            </button>
            <button
              type="button"
              onClick={() => onStartChat({ mode: 'random-chaos' })}
              className="hover:text-[#F8FAFC] transition-colors cursor-pointer"
            >
              Random Chaos
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
