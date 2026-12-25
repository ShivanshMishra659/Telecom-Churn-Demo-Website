import React from 'react';

/**
 * Delicate low-opacity botanical corner washes echoing the Meng To sketchbook aesthetic.
 * Rendered solely on the outer canvas behind cards so charts remain razor-sharp.
 */
export const BotanicalBackdrop: React.FC = () => (
  <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none" aria-hidden="true">
    {/* Top-left fern sprig */}
    <svg
      viewBox="0 0 260 220"
      className="absolute -left-6 -top-4 w-56 sm:w-72 opacity-[0.14] dark:opacity-[0.07]"
      fill="none"
    >
      <path
        d="M10 10 C60 65, 115 110, 195 165"
        stroke="var(--accent-sage)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      {[
        'M32 32 C18 22, 16 12, 28 8 C34 14, 34 24, 32 32Z',
        'M50 48 C46 28, 52 16, 62 18 C64 28, 58 40, 50 48Z',
        'M70 64 C50 62, 38 68, 38 78 C49 78, 62 74, 70 64Z',
        'M88 80 C86 58, 94 46, 106 48 C108 60, 99 72, 88 80Z',
        'M108 98 C86 98, 72 106, 72 118 C85 118, 99 110, 108 98Z',
        'M128 114 C128 92, 138 80, 150 84 C150 96, 140 108, 128 114Z',
        'M148 130 C128 132, 116 140, 118 152 C130 150, 142 142, 148 130Z',
        'M168 146 C168 128, 176 118, 186 120 C186 130, 178 140, 168 146Z',
        'M188 160 C172 164, 164 172, 166 180 C176 178, 184 170, 188 160Z',
      ].map((d, i) => (
        <path key={i} d={d} fill="var(--accent-sage)" opacity={0.65 - i * 0.04} />
      ))}
    </svg>

    {/* Top-right blossom branch */}
    <svg
      viewBox="0 0 240 200"
      className="absolute -right-8 top-4 w-52 sm:w-64 opacity-[0.13] dark:opacity-[0.07]"
      fill="none"
    >
      <path
        d="M235 28 C185 52, 145 84, 98 128"
        stroke="var(--ink-muted)"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path
        d="M170 62 C158 46, 148 34, 138 28"
        stroke="var(--ink-muted)"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <circle cx="136" cy="27" r="7" fill="var(--accent-ochre)" opacity="0.45" />
      <circle cx="118" cy="108" r="8" fill="var(--accent-terracotta)" opacity="0.32" />
      <circle cx="96" cy="128" r="6" fill="var(--accent-sage)" opacity="0.42" />
      <circle cx="192" cy="52" r="5" fill="var(--accent-ochre)" opacity="0.35" />
    </svg>

    {/* Bottom-right soft pressed leaf */}
    <svg
      viewBox="0 0 220 220"
      className="absolute -right-6 -bottom-6 w-48 sm:w-64 opacity-[0.11] dark:opacity-[0.06]"
      fill="none"
    >
      <path
        d="M190 210 C150 155, 118 115, 78 58"
        stroke="var(--accent-terracotta)"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M180 198 C120 182, 74 140, 72 56 C140 76, 186 126, 180 198Z"
        fill="var(--accent-ochre)"
        opacity="0.32"
      />
      <path
        d="M148 156 L108 150 M132 134 L102 122 M116 112 L94 96 M148 156 L154 118 M132 134 L138 100"
        stroke="var(--accent-terracotta)"
        strokeWidth="0.9"
        opacity="0.4"
      />
    </svg>
  </div>
);

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({ eyebrow, title, subtitle, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-4 border-b border-rule pb-4">
    <div className="space-y-1 min-w-0">
      <div className="eyebrow">{eyebrow}</div>
      <h2 className="text-3xl sm:text-4xl font-medium text-ink leading-none">{title}</h2>
      {subtitle && <p className="text-sm text-umber max-w-2xl pt-1 leading-relaxed">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </div>
);

interface KpiCardProps {
  label: string;
  value: string;
  sub?: string;
  accent?: 'slate' | 'terracotta' | 'sage' | 'ochre' | 'ink';
  highlight?: boolean;
}

const ACCENT_MAP: Record<NonNullable<KpiCardProps['accent']>, string> = {
  slate: 'text-slatewater',
  terracotta: 'text-terracotta',
  sage: 'text-sage',
  ochre: 'text-ochre',
  ink: 'text-ink',
};

export const KpiCard: React.FC<KpiCardProps> = ({ label, value, sub, accent = 'ink', highlight }) => (
  <div
    className={`sheet-card p-4 sm:p-5 flex flex-col justify-between transition-transform duration-150 hover:-translate-y-0.5 ${
      highlight ? 'ring-1 ring-ochre/60' : ''
    }`}
  >
    <div className="eyebrow leading-snug">{label}</div>
    <div className={`mt-2 text-2xl sm:text-3xl font-serif font-semibold tabular leading-none ${ACCENT_MAP[accent]}`}>
      {value}
    </div>
    {sub && <div className="mt-2 text-xs text-umber font-mono leading-snug">{sub}</div>}
  </div>
);
