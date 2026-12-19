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
        // Midnight Club palette
        baize: {
          950: '#0a0f0d',
          900: '#0d1a14',
          850: '#0f2018',
          800: '#12271c',
          700: '#1a3527',
          600: '#234636',
          500: '#2f5a45',
          400: '#3f7358',
          300: '#5c9478',
          200: '#8ab8a0',
          100: '#c2dbce',
        },
        brass: {
          700: '#8a6d2f',
          600: '#a9853d',
          500: '#c9a349',
          400: '#e0b64f',
          300: '#eecb7c',
          200: '#f6e0ab',
          100: '#fdf3da',
        },
        night: {
          950: '#07090b',
          900: '#0a0e12',
          800: '#10161b',
          700: '#182028',
          600: '#232e38',
          500: '#33414e',
          400: '#4d5f70',
          300: '#7b8fa3',
          200: '#aabcc9',
          100: '#dce8ef',
        },
        success: '#34d399',
        warning: '#fbbf24',
        danger: '#f87171',
        info: '#60a5fa',
      },
      boxShadow: {
        glow: '0 0 24px rgba(224,182,79,0.18), 0 0 60px rgba(224,182,79,0.08)',
        'glow-sm': '0 0 12px rgba(224,182,79,0.25)',
        card: '0 2px 16px rgba(0,0,0,0.35)',
        'neon-amber': '0 0 18px rgba(251,191,36,0.35), 0 0 42px rgba(251,191,36,0.12)',
        'neon-red': '0 0 18px rgba(248,113,113,0.4), 0 0 42px rgba(248,113,113,0.15)',
        'neon-blue': '0 0 18px rgba(96,165,250,0.35), 0 0 42px rgba(96,165,250,0.12)',
        'neon-green': '0 0 18px rgba(52,211,153,0.3), 0 0 42px rgba(52,211,153,0.1)',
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
