import React from "react";

interface IconProps {
  size?: number;
  className?: string;
}

const BaseSvg: React.FC<IconProps & { children: React.ReactNode }> = ({
  size = 16,
  className = "",
  children,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`cvh-svg-icon ${className}`.trim()}
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const IconArrowLeft: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M19 12H5" />
    <path d="m12 19-7-7 7-7" />
  </BaseSvg>
);

export const IconArrowRight: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M5 12h14" />
    <path d="m12 5 7 7-7 7" />
  </BaseSvg>
);

export const IconChevronLeft: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="m15 18-6-6 6-6" />
  </BaseSvg>
);

export const IconChevronRight: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="m9 18 6-6-6-6" />
  </BaseSvg>
);

export const IconChevronDown: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="m6 9 6 6 6-6" />
  </BaseSvg>
);

export const IconChevronUp: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="m18 15-6-6-6 6" />
  </BaseSvg>
);

export const IconEye: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
    <circle cx="12" cy="12" r="3" />
  </BaseSvg>
);

export const IconEyeOff: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
    <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
    <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
    <path d="m2 2 20 20" />
  </BaseSvg>
);

export const IconRefresh: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
    <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
    <path d="M16 16h5v5" />
  </BaseSvg>
);

export const IconSettings: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </BaseSvg>
);

export const IconPlus: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </BaseSvg>
);

export const IconCheck: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M20 6 9 17l-5-5" />
  </BaseSvg>
);

export const IconClock: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </BaseSvg>
);

export const IconCopy: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </BaseSvg>
);

export const IconEdit: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </BaseSvg>
);

export const IconExternalLink: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </BaseSvg>
);

export const IconUpload: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" x2="12" y1="3" y2="15" />
  </BaseSvg>
);

export const IconCreditCard: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <rect width="20" height="14" x="2" y="5" rx="2" />
    <line x1="2" x2="22" y1="10" y2="10" />
  </BaseSvg>
);

export const IconWallet: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
  </BaseSvg>
);

export const IconUsers: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </BaseSvg>
);

export const IconSparkles: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" />
  </BaseSvg>
);

export const IconX: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </BaseSvg>
);

export const IconCoins: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <circle cx="8" cy="8" r="6" />
    <path d="M18.09 10.37A6 6 0 1 1 10.34 18" />
    <path d="M7 6h1v4" />
    <path d="m16.71 13.88.7.71-2.82 2.82" />
  </BaseSvg>
);

export const IconLayoutGrid: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <rect width="7" height="7" x="3" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="3" rx="1" />
    <rect width="7" height="7" x="14" y="14" rx="1" />
    <rect width="7" height="7" x="3" y="14" rx="1" />
  </BaseSvg>
);

export const IconReceipt: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
    <path d="M8 7h8" />
    <path d="M8 11h8" />
    <path d="M8 15h5" />
  </BaseSvg>
);

export const IconTrendingUp: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </BaseSvg>
);

export const IconPiggyBank: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M19 5c-1.5 0-2.8 1.4-3 2-3.5-1.5-11-.3-11 5 0 1.8 0 3 2 4.5V20h4v-2h3v2h4v-4c1-.5 1.7-1 2-2h2v-4h-2c0-1-.5-1.5-1-2V5z" />
    <path d="M2 9v1c0 1.1.9 2 2 2h1" />
    <path d="M16 11h.01" />
  </BaseSvg>
);

export const IconShoppingBag: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
    <path d="M3 6h18" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </BaseSvg>
);

export const IconBookOpen: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
    <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
  </BaseSvg>
);

export const IconSearch: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </BaseSvg>
);

export const IconTrash: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
  </BaseSvg>
);

export const IconPause: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <rect x="6" y="4" width="4" height="16" rx="1" />
    <rect x="14" y="4" width="4" height="16" rx="1" />
  </BaseSvg>
);

export const IconPlay: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <polygon points="6 3 20 12 6 21 6 3" />
  </BaseSvg>
);

export const IconFastForward: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <polygon points="13 19 22 12 13 5 13 19" />
    <polygon points="2 19 11 12 2 5 2 19" />
  </BaseSvg>
);

export const IconFileText: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8" />
    <path d="M16 13H8" />
    <path d="M16 17H8" />
  </BaseSvg>
);

export const IconCalculator: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <rect width="16" height="20" x="4" y="2" rx="2" />
    <line x1="8" x2="16" y1="6" y2="6" />
    <line x1="16" x2="16" y1="14" y2="18" />
    <path d="M16 10h.01" />
    <path d="M12 10h.01" />
    <path d="M8 10h.01" />
    <path d="M12 14h.01" />
    <path d="M8 14h.01" />
    <path d="M12 18h.01" />
    <path d="M8 18h.01" />
  </BaseSvg>
);

export const IconAward: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <circle cx="12" cy="8" r="6" />
    <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
  </BaseSvg>
);

export const IconLink: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </BaseSvg>
);

export const IconMinus: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M5 12h14" />
  </BaseSvg>
);

export const IconBarChart: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <line x1="18" x2="18" y1="20" y2="10" />
    <line x1="12" x2="12" y1="20" y2="4" />
    <line x1="6" x2="6" y1="20" y2="14" />
  </BaseSvg>
);

export const IconDownload: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" x2="12" y1="15" y2="3" />
  </BaseSvg>
);

export const IconDatabase: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <ellipse cx="12" cy="5" rx="9" ry="3" />
    <path d="M3 5v14a9 3 0 0 0 18 0V5" />
    <path d="M3 12a9 3 0 0 0 18 0" />
  </BaseSvg>
);

export const IconTable: React.FC<IconProps> = (p) => (
  <BaseSvg {...p}>
    <path d="M12 3v18" />
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18" />
    <path d="M3 15h18" />
  </BaseSvg>
);
