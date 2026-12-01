// For Tailwind CSS v4
module.exports = {
  theme: {
    extend: {
      colors: {
        'stv-sky': '#78c0e0',
        'stv-bell': '#449dd1',
        'stv-persian': '#192bc2',
        'stv-coffee': '#160a1a',
        'stv-amaranth': '#9c0d38',
      },
      fontFamily: {
        display: ['Sarpanch', 'system-ui', 'sans-serif'],
        sans: ['Sarpanch', 'system-ui', 'sans-serif'],
      },
    },
  },
  darkMode: ['media', 'class'],
  content: [
    './src/**/*.{astro,html,js,ts,jsx,tsx}',
    './pages/**/*.{astro,html,js,ts,jsx,tsx}',
    './components/**/*.{astro,html,js,ts,jsx,tsx}',
  ],
  themeColorMode: 'media',
};