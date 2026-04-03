import type { Config } from 'tailwindcss'

const config: Config = {
  content: ['./src/renderer/src/**/*.{js,ts,jsx,tsx}', './src/renderer/index.html'],
  theme: {
    extend: {
      colors: {
        base: '#0D0D0D',
        surface: '#111111',
        card: '#141414',
        raised: '#1A1A1A',
        hover: '#222222',
        green: {
          DEFAULT: '#00B876',
          bright: '#00E070',
          dim: '#007A4D'
        },
        red: {
          DEFAULT: '#CC2200',
          muted: '#A93226'
        },
        gold: {
          DEFAULT: '#D4AC0D',
          dim: '#8B720A'
        },
        purple: '#7B2FBE',
        teal: '#0F9E9E',
        border: {
          subtle: '#1E1E1E',
          default: '#232323',
          accent: '#2A2A2A'
        }
      },
      fontFamily: {
        display: ['"Space Mono"', 'monospace'],
        body: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', '"Fira Code"', 'monospace']
      },
      fontSize: {
        '2xs': '10px',
        xs: '11px',
        sm: '12px',
        base: '13px',
        md: '14px'
      }
    }
  },
  plugins: []
}

export default config
