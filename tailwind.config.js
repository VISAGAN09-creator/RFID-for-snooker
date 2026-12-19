/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        // Best Snooker Academy black, white and yellow palette
        baize: {
          950: 'var(--color-baize-950)',
          900: 'var(--color-baize-900)',
          850: 'var(--color-baize-850)',
          800: 'var(--color-baize-800)',
          700: 'var(--color-baize-700)',
          600: 'var(--color-baize-600)',
          500: 'var(--color-baize-500)',
          400: 'var(--color-baize-400)',
          300: 'var(--color-baize-300)',
          200: 'var(--color-baize-200)',
          100: 'var(--color-baize-100)',
        },
        brass: {
          700: 'var(--color-brass-700)',
          600: 'var(--color-brass-600)',
          500: 'var(--color-brass-500)',
          400: 'var(--color-brass-400)',
          300: 'var(--color-brass-300)',
          200: 'var(--color-brass-200)',
          100: 'var(--color-brass-100)',
        },
        night: {
          950: 'var(--color-night-950)',
          900: 'var(--color-night-900)',
          800: 'var(--color-night-800)',
          700: 'var(--color-night-700)',
          600: 'var(--color-night-600)',
          500: 'var(--color-night-500)',
          400: 'var(--color-night-400)',
          300: 'var(--color-night-300)',
          200: 'var(--color-night-200)',
          100: 'var(--color-night-100)',
        },
        ivory: 'var(--color-ivory)',
        white: 'var(--color-true-white)',
        black: 'var(--color-true-black)',
        success: 'var(--color-success)',
        warning: 'var(--color-warning)',
        danger: 'var(--color-danger)',
        info: 'var(--color-info)',
      },
      boxShadow: {
        glow: 'var(--shadow-card)',
        'glow-sm': 'var(--shadow-card)',
        card: 'var(--shadow-card)',
        'neon-amber': 'var(--shadow-card)',
        'neon-red': 'var(--shadow-card)',
        'neon-blue': 'var(--shadow-card)',
        'neon-green': 'var(--shadow-card)',
      },
      animation: {
        'pulse-slow': 'pulse 2.4s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};
