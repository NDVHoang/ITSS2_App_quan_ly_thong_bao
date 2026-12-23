import type { Source } from './model';

interface SourceIconProps {
  nguon: Source;
  className?: string;
}

export function SourceIcon({ nguon, className = '' }: SourceIconProps) {
  const cls = `source-icon brand-svg ${nguon.toLowerCase()} ${className}`.trim();

  if (nguon === 'Teams') {
    return (
      <span aria-hidden="true" className={cls} title="Microsoft Teams">
        <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none">
          <rect width="32" height="32" rx="8" fill="#5059C9" />
          <circle cx="22.5" cy="10.5" r="3" fill="#9EA6FF" />
          <path d="M18.5 14.5h6.5a2 2 0 0 1 2 2v4a4.5 4.5 0 0 1-4.5 4.5h-1a4 4 0 0 1-3-1.35V14.5Z" fill="#7B83EB" />
          <rect x="5" y="10" width="14" height="14" rx="2.5" fill="#464EB8" stroke="#FFFFFF" strokeWidth="0.9" />
          <path d="M9 14.2h6v1.8h-2.1v5.3h-1.8V16H9v-1.8Z" fill="#FFFFFF" />
        </svg>
      </span>
    );
  }

  if (nguon === 'Gmail') {
    return (
      <span aria-hidden="true" className={cls} title="Gmail">
        <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none">
          <rect width="32" height="32" rx="8" fill="#FFFFFF" />
          <path d="M6.5 22.5V12.2l4.2 3.1v7.2H8a1.5 1.5 0 0 1-1.5-1.5Z" fill="#4285F4" />
          <path d="M25.5 22.5V12.2l-4.2 3.1v7.2H24a1.5 1.5 0 0 0 1.5-1.5Z" fill="#34A853" />
          <path d="M21.3 15.3V9.8l4.2-3.1v5.5l-4.2 3.1Z" fill="#FBBC04" />
          <path d="M10.7 15.3L16 19.2l5.3-3.9V9.8L16 13.7 10.7 9.8v5.5Z" fill="#EA4335" />
          <path d="M6.5 12.2V9.8c0-1.3 1.5-2.1 2.5-1.3l1.7 1.3v5.5l-4.2-3.1Z" fill="#C5221F" />
          <path d="M25.5 12.2V9.8c0-1.3-1.5-2.1-2.5-1.3l-1.7 1.3v5.5l4.2-3.1Z" fill="#FBBC04" />
        </svg>
      </span>
    );
  }

  if (nguon === 'Zalo') {
    return (
      <span aria-hidden="true" className={cls} title="Zalo">
        <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none">
          <rect width="32" height="32" rx="8" fill="#0068FF" />
          <path
            d="M16 6.5c-5.5 0-9.8 3.8-9.8 8.6 0 2.5 1.2 4.8 3.1 6.4l-.8 3.6 3.5-1.6c1.2.4 2.6.6 4 .6 5.5 0 9.8-3.8 9.8-8.6S21.5 6.5 16 6.5Z"
            fill="#FFFFFF"
          />
          <text
            x="16"
            y="18.3"
            textAnchor="middle"
            fill="#0068FF"
            fontSize="7.4"
            fontWeight="800"
            fontFamily="system-ui, -apple-system, sans-serif"
            letterSpacing="-0.2"
          >
            Zalo
          </text>
        </svg>
      </span>
    );
  }

  // eHust (HUST crimson badge)
  return (
    <span aria-hidden="true" className={cls} title="eHust">
      <svg viewBox="0 0 32 32" width="100%" height="100%" fill="none">
        <rect width="32" height="32" rx="8" fill="#C8102E" />
        <rect x="4" y="4" width="24" height="24" rx="5.5" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="1.2" />
        <text
          x="16"
          y="20"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="11"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
          letterSpacing="-0.5"
        >
          eH
        </text>
      </svg>
    </span>
  );
}
