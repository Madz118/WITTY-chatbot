import { useState } from 'react';

interface WittyAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  sm: 'w-7 h-7 rounded-lg',
  md: 'w-9 h-9 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
};

export function WittyAvatar({ size = 'md', className = '' }: WittyAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden bg-[#191920] border border-white/10 flex items-center justify-center ${SIZE_CLASSES[size]} ${className}`}
    >
      {!imgFailed ? (
        <img
          src="/src/assets/images/witty_avatar_1795695432978.jpg"
          alt="WITTY avatar"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="w-3/5 h-3/5 text-[#8B5CF6]"
        >
          <rect
            x="4"
            y="5"
            width="24"
            height="19"
            rx="6"
            stroke="currentColor"
            strokeWidth="2.2"
          />
          <circle cx="12" cy="13.5" r="1.5" fill="#22D3EE" />
          <circle cx="20" cy="13.5" r="1.5" fill="#22D3EE" />
          <path
            d="M12 18c1.2 1.4 2.5 2 4 2s2.8-.6 4-2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
}
