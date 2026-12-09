/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          'Inter',
          'Noto Sans Devanagari',
          'Noto Sans Gujarati',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
      },
      fontSize: {
        xs: ['12px', { lineHeight: '16px' }],
        sm: ['14px', { lineHeight: '20px' }],
        base: ['16px', { lineHeight: '24px' }],
        lg: ['20px', { lineHeight: '28px' }],
        xl: ['24px', { lineHeight: '32px' }],
        '2xl': ['30px', { lineHeight: '38px' }],
      },
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--color-primary) / <alpha-value>)',
          hover: 'rgb(var(--color-primary-hover) / <alpha-value>)',
          soft: 'rgb(var(--color-primary-soft) / <alpha-value>)',
          foreground: 'rgb(var(--color-primary-foreground) / <alpha-value>)',
        },
        success: {
          DEFAULT: 'rgb(var(--color-success) / <alpha-value>)',
          soft: 'rgb(var(--color-success-soft) / <alpha-value>)',
        },
        warning: {
          DEFAULT: 'rgb(var(--color-warning) / <alpha-value>)',
          soft: 'rgb(var(--color-warning-soft) / <alpha-value>)',
        },
        danger: {
          DEFAULT: 'rgb(var(--color-danger) / <alpha-value>)',
          soft: 'rgb(var(--color-danger-soft) / <alpha-value>)',
        },
        info: {
          DEFAULT: 'rgb(var(--color-info) / <alpha-value>)',
          soft: 'rgb(var(--color-info-soft) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--color-surface) / <alpha-value>)',
          subtle: 'rgb(var(--color-surface-subtle) / <alpha-value>)',
        },
        canvas: 'rgb(var(--color-canvas) / <alpha-value>)',
        border: {
          DEFAULT: 'rgb(var(--color-border) / <alpha-value>)',
          strong: 'rgb(var(--color-border-strong) / <alpha-value>)',
        },
        text: {
          DEFAULT: 'rgb(var(--color-text) / <alpha-value>)',
          muted: 'rgb(var(--color-text-muted) / <alpha-value>)',
        },
        status: {
          slate: {
            bg: 'rgb(var(--status-slate-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-slate-fg) / <alpha-value>)',
            border: 'rgb(var(--status-slate-border) / <alpha-value>)',
          },
          emerald: {
            bg: 'rgb(var(--status-emerald-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-emerald-fg) / <alpha-value>)',
            border: 'rgb(var(--status-emerald-border) / <alpha-value>)',
          },
          'emerald-solid': {
            bg: 'rgb(var(--status-emerald-solid-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-emerald-solid-fg) / <alpha-value>)',
            border: 'rgb(var(--status-emerald-solid-border) / <alpha-value>)',
          },
          indigo: {
            bg: 'rgb(var(--status-indigo-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-indigo-fg) / <alpha-value>)',
            border: 'rgb(var(--status-indigo-border) / <alpha-value>)',
          },
          violet: {
            bg: 'rgb(var(--status-violet-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-violet-fg) / <alpha-value>)',
            border: 'rgb(var(--status-violet-border) / <alpha-value>)',
          },
          amber: {
            bg: 'rgb(var(--status-amber-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-amber-fg) / <alpha-value>)',
            border: 'rgb(var(--status-amber-border) / <alpha-value>)',
          },
          teal: {
            bg: 'rgb(var(--status-teal-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-teal-fg) / <alpha-value>)',
            border: 'rgb(var(--status-teal-border) / <alpha-value>)',
          },
          sky: {
            bg: 'rgb(var(--status-sky-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-sky-fg) / <alpha-value>)',
            border: 'rgb(var(--status-sky-border) / <alpha-value>)',
          },
          blue: {
            bg: 'rgb(var(--status-blue-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-blue-fg) / <alpha-value>)',
            border: 'rgb(var(--status-blue-border) / <alpha-value>)',
          },
          green: {
            bg: 'rgb(var(--status-green-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-green-fg) / <alpha-value>)',
            border: 'rgb(var(--status-green-border) / <alpha-value>)',
          },
          gray: {
            bg: 'rgb(var(--status-gray-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-gray-fg) / <alpha-value>)',
            border: 'rgb(var(--status-gray-border) / <alpha-value>)',
          },
          rose: {
            bg: 'rgb(var(--status-rose-bg) / <alpha-value>)',
            fg: 'rgb(var(--status-rose-fg) / <alpha-value>)',
            border: 'rgb(var(--status-rose-border) / <alpha-value>)',
          },
        },
        whatsapp: {
          canvas: 'rgb(var(--color-whatsapp-canvas) / <alpha-value>)',
          header: 'rgb(var(--color-whatsapp-header) / <alpha-value>)',
          bubble: 'rgb(var(--color-whatsapp-bubble) / <alpha-value>)',
          tick: 'rgb(var(--color-whatsapp-tick) / <alpha-value>)',
        },
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(var(--color-shadow) / 0.04), 0 0 0 1px rgb(var(--color-border) / 0.35)',
        popover:
          '0 12px 28px -6px rgb(var(--color-shadow) / 0.14), 0 4px 10px -4px rgb(var(--color-shadow) / 0.08)',
      },
      transitionDuration: {
        fast: '150ms',
        normal: '200ms',
      },
      keyframes: {
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'scale-in': {
          from: { opacity: '0', transform: 'translateY(4px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'slide-in-right': {
          from: { transform: 'translateX(24px)', opacity: '0' },
          to: { transform: 'translateX(0)', opacity: '1' },
        },
        'slide-in-left': {
          from: { transform: 'translateX(-24px)', opacity: '0' },
          to: { transform: 'translateX(0)', opacity: '1' },
        },
        'slide-up': {
          from: { transform: 'translateY(16px)', opacity: '0' },
          to: { transform: 'translateY(0)', opacity: '1' },
        },
        'indeterminate': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(250%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 150ms ease-out',
        'scale-in': 'scale-in 180ms ease-out',
        'slide-in-right': 'slide-in-right 200ms ease-out',
        'slide-in-left': 'slide-in-left 200ms ease-out',
        'slide-up': 'slide-up 200ms ease-out',
        indeterminate: 'indeterminate 1.1s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
