/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          '-apple-system',
          'BlinkMacSystemFont',
          '"SF Pro Display"',
          '"SF Pro Text"',
          '"Segoe UI Variable"',
          '"Segoe UI"',
          '"Microsoft YaHei UI"',
          'sans-serif',
        ],
        mono: ['"SF Mono"', '"Cascadia Code"', 'Consolas', 'monospace'],
      },
      colors: {
        obsidian: '#0B0C10',
        panel: '#13151C',
        elevated: '#1B1E28',
        appleBlue: '#0A84FF',
        applePurple: '#BF5AF2',
        appleCrimson: '#FF453A',
      },
    },
  },
  plugins: [],
};
