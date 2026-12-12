/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './app/**/*.{ts,tsx,mdx}',
    './components/**/*.{ts,tsx,mdx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette: premium green (#0F7A4D) + gold (#C9A227) on white.
        brand: {
          50: '#eef9f3',
          100: '#d4f0e1',
          200: '#abe1c8',
          300: '#75cca7',
          400: '#3fb182',
          500: '#1d9468',
          600: '#0F7A4D',
          700: '#0c6340',
          800: '#0a4f34',
          900: '#083f2b',
        },
        gold: {
          50: '#fbf7e9',
          100: '#f6eec9',
          200: '#ecdc96',
          300: '#e0c65f',
          400: '#d4b23a',
          500: '#C9A227',
          600: '#a9841f',
          700: '#86661a',
          800: '#6b5118',
          900: '#5a4416',
        },
        ink: {
          DEFAULT: '#111827',
          soft: '#374151',
          mute: '#6b7280',
        },
        // Homepage surfaces: alternating white / light grey, hairline borders.
        mist: '#F8F9FA',
        line: '#EDEDED',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        brand: ['var(--font-brand)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      container: {
        center: true,
        padding: '1rem',
        screens: { '2xl': '1280px' },
      },
    },
  },
  plugins: [],
};
