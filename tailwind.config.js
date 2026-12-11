/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#040908',
        panel: '#081210',
        border: '#132A23',
        text: '#ECFDF5',
        dim: '#7A9990',
        accent: '#10B981',
        agent: '#22D3EE',
        classical: '#F59E0B',
        good: '#34D399',
        ok: '#FBBF24',
        bad: '#F43F5E',
        muted: '#2D4840',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
