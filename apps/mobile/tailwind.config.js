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
        surface: { DEFAULT: "#FBFAF7", dark: "#292524" },
        screen: { DEFAULT: "#F5F5F4", dark: "#1C1917" },
        ink: { DEFAULT: "#1C1917", dark: "#F5F5F4" },
        muted: { DEFAULT: "#78716C", dark: "#A8A29E" },
        line: { DEFAULT: "#D6D3D1", dark: "#44403C" },
        brand: "#D97706",
      },
      fontFamily: {
        serif: ["Lora_700Bold"],
        mono: ["JetBrainsMono_400Regular"],
      },
    },
  },
  plugins: [],
};