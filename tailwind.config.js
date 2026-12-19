/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#0e0e10',
        sidebar: '#131315',
        surface: '#18181b',
        elevated: '#1f1f23',
        hairline: 'rgba(255, 255, 255, 0.08)',
      },
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Segoe UI Variable"',
          'Inter',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"SF Mono"',
          'ui-monospace',
          '"JetBrains Mono"',
          '"Cascadia Code"',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
