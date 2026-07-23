import type { Config } from 'tailwindcss'

const config: Config = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: 'var(--brand-bg)',
          card: 'var(--brand-card)',
          input: 'var(--brand-input)',
          border: 'var(--brand-border)',
          borderMuted: 'var(--brand-border-muted)',
          accent: '#6366F1',
          accentHover: '#4F46E5',
          accentViolet: '#8B5CF6',
          text: 'var(--brand-text)',
          textMuted: 'var(--brand-text-muted)',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
export default config
