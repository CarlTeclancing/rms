import { readFileSync } from 'node:fs';

const tokens = JSON.parse(readFileSync(new URL('../shared/designTokens.json', import.meta.url), 'utf8'));

export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: [tokens.font, 'ui-sans-serif', 'system-ui', 'sans-serif']
      },
      colors: {
        brand: {
          50: '#FFF4EB',
          100: '#FFE7D6',
          200: '#FFC49D',
          500: tokens.colors.primary,
          600: '#C74E00',
          700: '#A64000',
          purple: tokens.colors.primaryDark
        },
        app: tokens.colors.background,
        ink: tokens.colors.text,
        muted: tokens.colors.muted,
        line: tokens.colors.border,
        lavender: '#F3ECF9'
      },
      boxShadow: {
        soft: '0 18px 60px rgba(45, 0, 80, 0.06)',
        brand: '0 14px 28px rgba(240, 96, 0, 0.18)'
      }
    }
  },
  plugins: []
};
