import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

/**
 * Root layout for the template.
 *
 * Deliberately minimal. The themed HTML shell, fonts and the theme
 * persistence provider are added in Phase 2 (design system), along with the
 * global stylesheet that imports Tailwind CSS v4.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: {
    default: "Starter",
    template: "%s · Starter",
  },
  description: "A reusable Next.js App Router SaaS starter with a server-side OpenRouter integration.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body className="bg-background text-foreground antialiased">{children}</body>
    </html>
  );
}