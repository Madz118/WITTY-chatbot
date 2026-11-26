import type { WittyModeConfig, WittyModeId } from '../types/chat.ts';

export const WITTY_MODES: readonly WittyModeConfig[] = [
  {
    id: 'random-chaos',
    name: 'Random Chaos',
    shortLabel: 'Random Chaos',
    description: 'Drops you straight into an unhinged, funny conversation out of nowhere.',
    placeholder: 'Play along or ask for chaos...',
    instantLaunch: true,
    instantSeedPrompt:
      'Start an unexpected, wildly entertaining conversation with me out of nowhere. Throw out an absurdly relatable observation, bizarre hypothetical, or dramatic mini-scenario and ask me to weigh in.',
    accent: 'cyan',
    featuredOnHero: true,
  },
  {
    id: 'roast-me',
    name: 'Roast Me',
    shortLabel: 'Roast Me',
    description: 'Playful, razor-sharp roasts with internet-friend affection. Zero actual malice.',
    placeholder: 'Share your routine or habits...',
    instantLaunch: false,
    vibes: ['Playful', 'Extra Spicy', 'Dry Sarcasm'],
    accent: 'violet',
    featuredOnHero: true,
  },
  {
    id: 'reply-generator',
    name: 'Reply Generator',
    shortLabel: 'Reply Generator',
    description: 'Paste a DM, text, or awkward email and get clever replies you can actually send.',
    placeholder: 'Paste the message you got...',
    instantLaunch: false,
    vibes: ['Smooth', 'Petty', 'Chaotic', 'Mature & Unbothered'],
    accent: 'cyan',
    featuredOnHero: true,
  },
  {
    id: 'reality-check',
    name: 'Reality Check',
    shortLabel: 'Reality Check',
    description: 'Honest, direct advice delivered with humour instead of sugar-coating.',
    placeholder: 'Pitch your dilemma...',
    instantLaunch: false,
    vibes: ['Gentle Truth', 'Brutally Honest'],
    accent: 'violet',
    featuredOnHero: true,
  },
  {
    id: 'daily-dose',
    name: 'Daily Dose',
    shortLabel: 'Daily Dose',
    description: 'A fresh comedic observation, hot take, or weirdly accurate thought for today.',
    placeholder: 'Ask for another take...',
    instantLaunch: true,
    instantSeedPrompt:
      'Give me today’s Daily Dose: one sharp, original comedic observation, weirdly relatable internet thought, or micro-joke that feels like a text from my funniest friend.',
    accent: 'cyan',
    featuredOnHero: true,
  },
  {
    id: 'make-it-funny',
    name: 'Make It Funny',
    shortLabel: 'Make It Funny',
    description: 'Drop boring text—captions, emails, bios, excuses—and watch it become comedy.',
    placeholder: 'Paste text to make funny...',
    instantLaunch: false,
    vibes: ['Dry & Deadpan', 'Unhinged', 'Dramatic'],
    accent: 'violet',
    featuredOnHero: false,
  },
  {
    id: 'what-if',
    name: 'What If',
    shortLabel: 'What If',
    description: 'Interactive hypothetical rabbit holes where we argue the absurd logistics.',
    placeholder: 'Drop a "What if..." scenario...',
    instantLaunch: true,
    instantSeedPrompt:
      'Pitch me an interactive, slightly chaotic "What If" hypothetical scenario where the stakes are petty or ridiculous, and ask me what my first move is.',
    accent: 'cyan',
    featuredOnHero: false,
  },
  {
    id: 'friend-mode',
    name: 'Friend Mode',
    shortLabel: 'Friend Mode',
    description: 'Just talking. Smart banter, real advice, slang fluency, and zero corporate stiffness.',
    placeholder: 'What is on your mind?',
    instantLaunch: false,
    accent: 'violet',
    featuredOnHero: false,
  },
] as const;

export const EXAMPLE_STARTERS: ReadonlyArray<{
  text: string;
  mode: WittyModeId;
  category: string;
}> = [
  {
    text: 'Roast my daily routine.',
    mode: 'roast-me',
    category: 'Savage but Friendly',
  },
  {
    text: 'Give me a comeback for this message.',
    mode: 'reply-generator',
    category: 'Reply Generator',
  },
  {
    text: "Tell me why I'm procrastinating.",
    mode: 'reality-check',
    category: 'Reality Check',
  },
  {
    text: 'Make my boring day interesting.',
    mode: 'random-chaos',
    category: 'Random Chaos',
  },
  {
    text: 'Give me an Instagram bio that actually has personality.',
    mode: 'make-it-funny',
    category: 'Social Media Helper',
  },
];

export function getModeConfig(modeId: string): WittyModeConfig {
  return WITTY_MODES.find((m) => m.id === modeId) ?? WITTY_MODES[WITTY_MODES.length - 1];
}

export function isValidModeId(value: unknown): value is WittyModeId {
  return typeof value === 'string' && WITTY_MODES.some((m) => m.id === value);
}
