import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { Providers } from "@/components/ui/providers";
import { THEME_INIT_SCRIPT } from "@/components/ui/theme";

const geist = localFont({ src: "./fonts/GeistVF.woff", variable: "--font-geist", weight: "100 900", display: "swap" });
const geistMono = localFont({ src: "./fonts/GeistMonoVF.woff", variable: "--font-geist-mono", weight: "100 900", display: "swap" });

// Every page is rendered per request so it can carry that request's CSP nonce (statically built HTML cannot).
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "LOOP — Understand your customers. Act with confidence.", template: "%s · LOOP" },
  description:
    "LOOP is AI-powered customer feedback intelligence: collect feedback, find the themes, and act on what customers really say.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#101828" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
