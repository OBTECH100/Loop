import type { Config } from "tailwindcss";

// LOOP design tokens. Navy chrome, light neutral surfaces, blue primary actions,
// green/amber/red sentiment, and purple reserved for AI-related elements.
const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 950: "#0B1220", 900: "#101828", 800: "#18263A", 700: "#223552", 300: "#94A3B8", 200: "#CBD5E1" },
        surface: { DEFAULT: "#F8FAFC", card: "#FFFFFF", line: "#E5E7EB", sunken: "#F1F5F9" },
        ink: { DEFAULT: "#111827", soft: "#64748B", faint: "#94A3B8" },
        brand: { 50: "#EEF2FF", 100: "#E0E7FF", 500: "#4B73F0", 600: "#315BEA", 700: "#2748C4" },
        positive: { 50: "#E7F6F0", 500: "#16A37A", 700: "#0E7A5B" },
        neutral: { 50: "#FDF4E3", 500: "#E9A23B", 700: "#9A6412" },
        negative: { 50: "#FCECEC", 500: "#E05252", 700: "#B63A3A" },
        ai: { 50: "#F3EEFE", 500: "#8B5CF6", 700: "#6D3FD1" },
      },
      fontFamily: {
        sans: ["var(--font-geist)", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica Neue", "Arial", "sans-serif"],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)",
        pop: "0 12px 32px -8px rgba(16,24,40,0.18), 0 2px 6px rgba(16,24,40,0.06)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        blink: { "0%,80%,100%": { opacity: "0.25" }, "40%": { opacity: "1" } },
      },
      animation: { blink: "blink 1.2s infinite ease-in-out" },
    },
  },
  plugins: [],
};
export default config;
