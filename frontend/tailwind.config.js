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
        display: [
          '"Plus Jakarta Sans"',
          'Inter',
          'Noto Sans Devanagari',
          'Noto Sans Gujarati',
          'system-ui',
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
        accent: {
          DEFAULT: 'rgb(var(--color-accent) / <alpha-value>)',
          2: 'rgb(var(--color-accent-2) / <alpha-value>)',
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
      backgroundImage: {
        'brand-gradient':
          'linear-gradient(135deg, rgb(var(--color-primary)) 0%, rgb(var(--color-accent)) 100%)',
        'brand-gradient-soft':
          'linear-gradient(135deg, rgb(var(--color-primary) / 0.10) 0%, rgb(var(--color-accent) / 0.06) 55%, rgb(var(--color-accent-2) / 0.08) 100%)',
        shimmer:
          'linear-gradient(90deg, transparent 0%, rgb(var(--color-surface) / 0.65) 50%, transparent 100%)',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(var(--color-shadow) / 0.05), 0 1px 3px -1px rgb(var(--color-shadow) / 0.04)',
        'card-hover':
          '0 12px 32px -12px rgb(var(--color-shadow) / 0.18), 0 4px 10px -6px rgb(var(--color-shadow) / 0.10)',
        popover:
          '0 16px 40px -10px rgb(var(--color-shadow) / 0.22), 0 6px 14px -8px rgb(var(--color-shadow) / 0.12)',
        glow: '0 8px 24px -8px rgb(var(--color-primary) / 0.55)',
        'glow-lg': '0 14px 36px -10px rgb(var(--color-primary) / 0.6)',
        'inner-highlight': 'inset 0 1px 0 0 rgb(255 255 255 / 0.18)',
      },
      transitionDuration: {
        fast: '150ms',
        normal: '220ms',
        slow: '350ms',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
      keyframes: {
        shimmer: {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(100%)' },
        },
        'page-enter': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'rise-in': {
          from: { opacity: '0', transform: 'translateY(10px) scale(0.985)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'radar-sweep': {
          from: { transform: 'rotate(0deg)' },
          to: { transform: 'rotate(360deg)' },
        },
        'ping-soft': {
          '0%': { transform: 'scale(0.6)', opacity: '0.7' },
          '100%': { transform: 'scale(1.9)', opacity: '0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-4px)' },
        },
        'gradient-pan': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        'progress-indeterminate': {
          '0%': { transform: 'translateX(-100%) scaleX(0.4)' },
          '50%': { transform: 'translateX(30%) scaleX(0.6)' },
          '100%': { transform: 'translateX(100%) scaleX(0.4)' },
        },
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
        'fade-in': 'fade-in 180ms ease-out',
        'scale-in': 'scale-in 200ms cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-in-right': 'slide-in-right 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-in-left': 'slide-in-left 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        'slide-up': 'slide-up 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        indeterminate: 'indeterminate 1.1s ease-in-out infinite',
        shimmer: 'shimmer 1.6s ease-in-out infinite',
        // 'backwards', not 'both': a transform left on after the animation would turn every
        // position:fixed child (drawers, modals, bottom action bars) relative to the page.
        'page-enter': 'page-enter 320ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'rise-in': 'rise-in 340ms cubic-bezier(0.22, 1, 0.36, 1) backwards',
        'radar-sweep': 'radar-sweep 2.4s linear infinite',
        'ping-soft': 'ping-soft 2s cubic-bezier(0, 0, 0.2, 1) infinite',
        float: 'float 3.2s ease-in-out infinite',
        'gradient-pan': 'gradient-pan 6s ease-in-out infinite',
        'progress-indeterminate': 'progress-indeterminate 1.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
