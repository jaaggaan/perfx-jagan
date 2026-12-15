import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Anton_SC, Hanken_Grotesk, JetBrains_Mono, Outfit, Space_Mono } from "next/font/google";
import "./globals.css";

// Stitch theme fonts (9 Dec 2026): Outfit for headings, Hanken Grotesk for text, JetBrains Mono for numbers.
// The whole site (website, sign-in, app) uses the Stitch theme; Geist stays as the fallback.
const outfit = Outfit({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-outfit", display: "swap" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-hanken", display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], weight: ["400", "500", "600"], variable: "--font-jetbrains", display: "swap" });
// Fonts for the PerfX landing, book-a-demo, login and dashboard designs (referenced by family name in those components).
const spaceMono = Space_Mono({ subsets: ["latin"], weight: ["400", "700"], variable: "--font-space-mono", display: "swap" });
const antonSc = Anton_SC({ subsets: ["latin"], weight: ["400"], variable: "--font-anton-sc", display: "swap" });

export const metadata: Metadata = {
  title: "PerfX",
  description: "Predict which ads will win for your brand before you spend.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="stitch"
      className={`${GeistSans.variable} ${GeistMono.variable} ${outfit.variable} ${hanken.variable} ${jetbrains.variable} ${spaceMono.variable} ${antonSc.variable} h-full antialiased`}
    >
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
