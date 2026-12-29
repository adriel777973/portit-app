/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        brand: { 50: "#fff6ec", 100: "#ffe9d0", 400: "#ff8f33", 500: "#f97316", 600: "#e05a08", 700: "#b94309" },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Sora", "Inter", "ui-sans-serif", "sans-serif"],
      },
      boxShadow: { card: "0 8px 30px rgba(15, 23, 42, 0.08)" },
    },
  },
  plugins: [],
};
