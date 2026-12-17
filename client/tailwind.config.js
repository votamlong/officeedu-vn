/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', 'sans-serif'],
        display: ['"Fredoka"', '"Be Vietnam Pro"', 'sans-serif'],
      },
      colors: {
        word: '#185ABD',
        excel: '#107C41',
        ppt: '#C43E1C',
        xp: '#FFAB19',
        pass: '#16A34A',
        fail: '#DC2626',
        surface: '#F6F8FB',
      },
    },
  },
  plugins: [],
};
