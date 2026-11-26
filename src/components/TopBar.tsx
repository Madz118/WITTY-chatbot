import { ArrowUpRight } from 'lucide-react';
import { WittyAvatar } from './WittyAvatar';

interface TopBarProps {
  view: 'home' | 'chat';
  onGoHome: () => void;
  onStartChat: () => void;
  onScrollToSection?: (sectionId: string) => void;
}

export function TopBar({ view, onGoHome, onStartChat, onScrollToSection }: TopBarProps) {
  const handleNavClick = (sectionId: string) => {
    if (view !== 'home') {
      onGoHome();
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return;
    }
    if (onScrollToSection) {
      onScrollToSection(sectionId);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 border-b border-white/[0.07] bg-[#101014]/90 backdrop-blur-md">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={onGoHome}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
          aria-label="WITTY Home"
        >
          <WittyAvatar size="sm" />
          <span className="font-display text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0">
            WITTY
          </span>
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#A1A1AA]"
        >
          <button
            type="button"
            onClick={() => handleNavClick('modes')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            Modes
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('starters')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            Starters
          </button>
          <button
            type="button"
            onClick={() => handleNavClick('capabilities')}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            What I Do
          </button>
          <button
            type="button"
            onClick={onStartChat}
            className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0 py-1 cursor-pointer"
          >
            Chat
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onStartChat}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-[#8B5CF6] hover:bg-[#7C3AED] active:scale-[0.98] text-sm font-semibold text-[#F8FAFC] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22D3EE]"
          >
            <span>{view === 'chat' ? 'New chat' : 'Start chatting'}</span>
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
