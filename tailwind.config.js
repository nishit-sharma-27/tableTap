/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx}", "./components/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF6F9",
        ink: "#1F131B",
        plum: "#6B214F",
        "plum-hover": "#50163B",
        "plum-soft": "#FDF2F8",
        pistachio: "#4D7C0F",
        "pistachio-soft": "#F2F7E8",
        espresso: "#1F131B",
        muted: "#63545E",
        line: "#E8DCE5",
        saffron: "#6B214F",
        ember: "#50163B",
        veg: "#16A34A",
        nonveg: "#DC2626",
        turmeric: "#D97706",
        rose: "#E11D48",
        mint: "#059669",
        kitchen: "#0C0A09",
      },
      fontFamily: {
        sans: ["var(--font-sans)", "var(--font-devanagari)", "ui-sans-serif", "system-ui"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        warm: "0 18px 50px -24px rgba(107, 33, 79, 0.22)",
        card: "0 8px 28px -16px rgba(107, 33, 79, 0.18)",
      },
      backgroundImage: {
        "saffron-gradient": "linear-gradient(120deg, #F97316 0%, #EA580C 55%, #D97706 100%)",
      },
    },
  },
  plugins: [],
};
