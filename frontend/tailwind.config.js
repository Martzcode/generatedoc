/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{html,ts}'],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#2b3a67',
          dark: '#1f2a4d',
          ink: '#1f2430',
          muted: '#767c8c',
          subtle: '#9aa0ae',
          border: '#d7dae0',
          line: '#e2e4ea',
          bg: '#f5f6fa',
          danger: '#c0392b',
        },
      },
    },
  },
  plugins: [],
};
