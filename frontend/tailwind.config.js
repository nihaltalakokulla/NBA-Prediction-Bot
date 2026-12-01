/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#07090E',
          900: '#0A0D13',
          850: '#0E121A',
          800: '#11151D',
          750: '#151B25',
          700: '#1B2230',
          600: '#252E3D',
        },
        fog: {
          100: '#F4F6FA',
          200: '#DDE2EB',
          300: '#C7CEDA',
          400: '#9AA4B5',
          500: '#758095',
          600: '#5A6476',
        },
        accent: {
          DEFAULT: '#FF6B35',
          soft: '#FF8A5E',
          dim: '#D95926',
        },
        series: {
          blue: '#3987E5',
          orange: '#D95926',
          aqua: '#199E70',
        },
        good: '#0CA30C',
        warning: '#FAB219',
        critical: '#D03B3B',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['"Barlow Condensed"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.03) inset, 0 18px 40px -24px rgba(0,0,0,0.8)',
        glow: '0 0 0 1px rgba(255,107,53,0.35), 0 12px 40px -12px rgba(255,107,53,0.45)',
      },
      backgroundImage: {
        'grid-faint': 'linear-gradient(rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.025) 1px, transparent 1px)',
      },
      keyframes: {
        rise: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        rise: 'rise 420ms cubic-bezier(0.22, 1, 0.36, 1) both',
        'pulse-soft': 'pulseSoft 1.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
