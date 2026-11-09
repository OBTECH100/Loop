import type { Config } from "tailwindcss";

// Palette follows the brief: deep navy text/navigation, light neutral surfaces, blue primary
// actions, green/amber/red sentiment, purple reserved for AI features.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#0A1228", 900: "#0F1B33", 800: "#18274A", 700: "#24375F", 300: "#9FB0CC", 200: "#C5D0E3" },
        surface: { DEFAULT: "#F6F7F9", card: "#FFFFFF", line: "#E2E6EE" },
        ink: { DEFAULT: "#0F1B33", soft: "#4A5873", faint: "#76829B" },
        brand: { 50: "#EEF3FF", 100: "#DCE6FF", 600: "#2456E5", 700: "#1C46C2" },
        positive: { 50: "#E8F6EC", 700: "#17653A" },
        neutral: { 50: "#FDF3E1", 700: "#8A5A0B" },
        negative: { 50: "#FCE9E9", 700: "#A32222" },
        ai: { 50: "#F1EBFD", 700: "#5B2DB8" },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
