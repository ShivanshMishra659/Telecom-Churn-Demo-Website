/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        linen: 'var(--bg-canvas)',
        sheet: 'var(--bg-sheet)',
        wash: 'var(--bg-wash)',
        rule: 'var(--border-rule)',
        ink: 'var(--ink-primary)',
        umber: 'var(--ink-muted)',
        slatewater: 'var(--accent-slate)',
        terracotta: 'var(--accent-terracotta)',
        sage: 'var(--accent-sage)',
        ochre: 'var(--accent-ochre)',
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        sheet: '0 10px 30px -12px rgba(38, 33, 27, 0.12), 0 1px 3px rgba(38, 33, 27, 0.06)',
        'sheet-sm': '0 4px 14px -6px rgba(38, 33, 27, 0.10), 0 1px 2px rgba(38, 33, 27, 0.05)',
        lens: '0 12px 32px -10px rgba(74, 58, 34, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.65)',
      },
    },
  },
  plugins: [],
};
