/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: {
          DEFAULT: 'var(--bg-canvas, #121110)',
          deep: 'var(--bg-vignette, #0b0a09)',
          card: 'var(--bg-surface, #1a1816)',
          panel: 'var(--bg-elevated, #23201d)',
        },
        surface: 'var(--bg-surface, #1a1816)',
        elevated: 'var(--bg-elevated, #23201d)',
        cream: '#f5ecdd',
        stone: '#a89f91',
        hairline: 'rgba(245, 236, 221, 0.09)',
        gold: {
          DEFAULT: 'rgb(var(--theme-accent-rgb, 212 138 78) / <alpha-value>)',
          hover: 'var(--theme-accent-hi, #e5a46a)',
          dim: 'var(--theme-accent-dim, #a96934)',
        },
        accent: {
          blue: '#4a8fe7',
          cyan: '#45939b',
          red: '#c45b6b',
          green: '#4f8f72',
        },
      },
      fontFamily: {
        display: ['var(--font-display, "Fraunces")', '"Fraunces"', 'Georgia', 'serif'],
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        gold: '0 8px 28px rgba(var(--theme-accent-rgb, 212 138 78), 0.2)',
        'gold-lg': '0 14px 42px rgba(var(--theme-accent-rgb, 212 138 78), 0.28)',
      },
    },
  },
  plugins: [],
}
