import type { Metadata } from "next";
import { headers } from "next/headers";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import { siteConfig } from "@/config/site";
import { ToastProvider } from "@/lib/feedback/toast";

/**
 * Root layout for the template.
 *
 * Installs:
 *  - the Inter font family (exposed as `--font-inter` for Tailwind)
 *  - the `next-themes` provider that supports light / dark / system
 *    and persists the choice in `localStorage`
 *
 * It also forwards the per-request CSP nonce to `next-themes`.
 *
 * The `data-theme` attribute is what the design tokens in `globals.css`
 * key off (and the `dark:` variant, see `@custom-variant` in globals.css). `suppressHydrationWarning`
 * is required because `next-themes` reads `localStorage` on the client.
 */
const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: {
    default: siteConfig.name,
    template: `%s · ${siteConfig.name}`,
  },
  description: siteConfig.description,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Per-request CSP nonce from `src/proxy.ts`. next-themes renders an inline
  // script (applies the saved theme before paint); under the strict
  // nonce-based CSP it only runs if it carries this nonce. Reading request
  // headers makes every page dynamic — required anyway for per-request
  // nonces (see DECISIONS.md "CSP").
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    // The font variable must live on <html>: `--font-sans` (and the base
    // `html { font-family }` rule) are resolved at the root, so defining
    // `--font-inter` only on <body> left every page without an explicit
    // `font-sans` class falling back to the browser's serif font.
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <body>
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
          nonce={nonce}
        >
          {children}
          <ToastProvider />
        </ThemeProvider>
      </body>
    </html>
  );
}