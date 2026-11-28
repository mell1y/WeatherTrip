module.exports = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./contexts/**/*.{js,jsx,ts,tsx}",
    "./utils/**/*.{js,jsx,ts,tsx}",
  ],
  presets: [require("nativewind/preset")],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        surface: { DEFAULT: "#ffffff", dark: "#1c1c1e" },
        screen: { DEFAULT: "#f5f5f7", dark: "#000000" },
        ink: { DEFAULT: "#111827", dark: "#f9fafb" },
        muted: { DEFAULT: "#6b7280", dark: "#9ca3af" },
        line: { DEFAULT: "#e5e7eb", dark: "#2c2c2e" },
        brand: "#0ea5e9",
      },
    },
  },
  plugins: [],
};