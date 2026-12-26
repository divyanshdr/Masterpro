import React from 'react';

interface MasterPrepLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export const MasterPrepLogo: React.FC<MasterPrepLogoProps> = ({
  size = 34,
  showWordmark = true,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none group">
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 transition-transform duration-200 ease-out group-hover:scale-105 drop-shadow-[0_4px_12px_rgba(29,78,216,0.22)]"
      >
        <defs>
          <linearGradient id="fmgeMinimalMark" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>

        {/* Clean Minimalist Squircle Frame */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="11"
          fill="url(#fmgeMinimalMark)"
        />
        <rect
          x="2.75"
          y="2.75"
          width="34.5"
          height="34.5"
          rx="10.25"
          stroke="rgba(255,255,255,0.28)"
          strokeWidth="1.1"
        />

        {/* Single Precision Continuous Pulse Mark */}
        <path
          d="M8.5 21H13.6L16.8 12.5L21.1 27.8L25.2 14.8L27.8 21H31.5"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {showWordmark && (
        <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0">
          FMGE{' '}
          <span className="font-semibold text-[#1D4ED8] dark:text-sky-400">
            Master
          </span>
        </span>
      )}
    </span>
  );
};
