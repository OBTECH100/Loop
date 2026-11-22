import type { Config } from "tailwindcss";

// LOOP design tokens. Navy chrome, light neutral surfaces, blue primary actions,
// green/amber/red sentiment, and purple reserved for AI-related elements.
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "rgb(var(--c-navy-950) / <alpha-value>)",
          900: "rgb(var(--c-navy-900) / <alpha-value>)",
          800: "rgb(var(--c-navy-800) / <alpha-value>)",
          700: "rgb(var(--c-navy-700) / <alpha-value>)",
          300: "rgb(var(--c-navy-300) / <alpha-value>)",
          200: "rgb(var(--c-navy-200) / <alpha-value>)",
        },
        surface: {
          DEFAULT: "rgb(var(--c-surface) / <alpha-value>)",
          card: "rgb(var(--c-card) / <alpha-value>)",
          line: "rgb(var(--c-line) / <alpha-value>)",
          sunken: "rgb(var(--c-sunken) / <alpha-value>)",
        },
        ink: {
          DEFAULT: "rgb(var(--c-ink) / <alpha-value>)",
          soft: "rgb(var(--c-ink-soft) / <alpha-value>)",
          faint: "rgb(var(--c-ink-faint) / <alpha-value>)",
        },
        brand: {
          50: "rgb(var(--c-brand-50) / <alpha-value>)",
          100: "rgb(var(--c-brand-100) / <alpha-value>)",
          500: "rgb(var(--c-brand-500) / <alpha-value>)",
          600: "rgb(var(--c-brand-600) / <alpha-value>)",
          700: "rgb(var(--c-brand-700) / <alpha-value>)",
          solid: "rgb(var(--c-brand-solid) / <alpha-value>)",
          "solid-hover": "rgb(var(--c-brand-solid-hover) / <alpha-value>)",
        },
        positive: {
          50: "rgb(var(--c-positive-50) / <alpha-value>)",
          500: "rgb(var(--c-positive-500) / <alpha-value>)",
          700: "rgb(var(--c-positive-700) / <alpha-value>)",
          solid: "rgb(var(--c-positive-solid) / <alpha-value>)",
        },
        neutral: {
          50: "rgb(var(--c-neutral-50) / <alpha-value>)",
          500: "rgb(var(--c-neutral-500) / <alpha-value>)",
          700: "rgb(var(--c-neutral-700) / <alpha-value>)",
        },
        negative: {
          50: "rgb(var(--c-negative-50) / <alpha-value>)",
          500: "rgb(var(--c-negative-500) / <alpha-value>)",
          700: "rgb(var(--c-negative-700) / <alpha-value>)",
          solid: "rgb(var(--c-negative-solid) / <alpha-value>)",
        },
        ai: {
          50: "rgb(var(--c-ai-50) / <alpha-value>)",
          500: "rgb(var(--c-ai-500) / <alpha-value>)",
          700: "rgb(var(--c-ai-700) / <alpha-value>)",
          solid: "rgb(var(--c-ai-solid) / <alpha-value>)",
        },
      },
      fontFamily: {
        sans: [
          "var(--font-geist)",
          "ui-sans-serif",
          "system-ui",
          "-apple-system",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(16,24,40,0.04), 0 1px 3px rgba(16,24,40,0.06)",
        glow: "0 0 0 1px rgb(var(--c-brand-600) / 0.25), 0 12px 40px -12px rgb(var(--c-brand-600) / 0.35)",
        pop: "0 12px 32px -8px rgba(16,24,40,0.18), 0 2px 6px rgba(16,24,40,0.06)",
      },
      keyframes: {
        shimmer: { "100%": { transform: "translateX(100%)" } },
        blink: { "0%,80%,100%": { opacity: "0.25" }, "40%": { opacity: "1" } },
        draw: { "0%": { strokeDashoffset: "1" }, "100%": { strokeDashoffset: "0" } },
        "pulse-ring": { "0%": { transform: "scale(0.8)", opacity: "0.6" }, "100%": { transform: "scale(1.6)", opacity: "0" } },
        float: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-10px)" } },
        drift: { "0%": { transform: "translate3d(0,0,0) scale(1)" }, "100%": { transform: "translate3d(40px,-30px,0) scale(1.12)" } },
      },
      animation: {
        draw: "draw 1.6s ease-out 0.4s both",
        "pulse-ring": "pulse-ring 2.4s ease-out infinite",
        blink: "blink 1.2s infinite ease-in-out",
        float: "float 7s ease-in-out infinite",
        "float-slow": "float 11s ease-in-out infinite",
        drift: "drift 18s ease-in-out infinite alternate",
        "spin-slow": "spin 24s linear infinite",
      },
    },
  },
  plugins: [],
};
export default config;
