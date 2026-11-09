import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "LOOP — Close the loop on customer feedback", template: "%s · LOOP" },
  description: "LOOP collects customer feedback from every channel and uses AI to show what customers are really saying.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
