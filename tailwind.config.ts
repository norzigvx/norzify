import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        oled: {
          black: '#000000',
          surface: '#08080A',
          hover: '#121216',
          elevated: '#18181E',
          border: 'rgba(255, 255, 255, 0.06)',
          text: '#FFFFFF',
          secondary: '#8E8E93',
          muted: '#48484A'
        },
        neon: {
          purple: '#7C3AED',
          blue: '#3B82F6',
          cyan: '#06B6D4'
        }
      },
      fontFamily: {
        sans: ['"Segoe UI Variable Text"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Segoe UI Variable Display"', '"Inter"', 'system-ui', 'sans-serif'],
        mono: ['"Cascadia Mono"', '"JetBrains Mono"', 'monospace']
      }
    }
  },
  plugins: []
};

export default config;
