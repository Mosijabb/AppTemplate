import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Bot,
  FlaskConical,
  LayoutPanelLeft,
  Puzzle,
  ServerCog,
  type LucideIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { repositoryDirName, siteConfig } from "@/config/site";
import { ChatDemo } from "@/features/ai-demo/ChatDemo";

/**
 * Landing page.
 *
 * A Server Component: the static marketing content renders to HTML and ships
 * no component JavaScript. Only the interactive pieces — the theme toggle and
 * the streaming chat demo — are client islands.
 */

const FEATURES: Array<{ title: string; icon: LucideIcon; items: string[] }> = [
  {
    title: "UI Primitives",
    icon: Puzzle,
    items: [
      "Button", "Input", "Textarea", "Label", "Select", "Checkbox", "Switch", "Card", "Badge",
      "Avatar", "Skeleton", "Spinner", "Progress", "Separator", "Dialog", "Dropdown", "Tabs", "Popover",
    ],
  },
  {
    title: "Layout System",
    icon: LayoutPanelLeft,
    items: ["AppShell", "Sidebar", "Header", "PageHeader", "Section", "Toolbar"],
  },
  {
    title: "OpenRouter Integration",
    icon: Bot,
    items: ["Streaming", "Rate Limited", "Allowlist", "Error Normalization", "Server-Side Only"],
  },
  {
    title: "Feedback System",
    icon: Bell,
    items: ["Toasts (Sonner)", "Empty State", "Error State", "Duration Policy"],
  },
  {
    title: "Infrastructure",
    icon: ServerCog,
    items: ["AppError Model", "Zod Validation", "API Helpers", "Env Validation", "TypeScript Strict"],
  },
  {
    title: "Test Suite",
    icon: FlaskConical,
    items: ["Vitest", "Testing Library", "Playwright E2E", "JSDOM", "CI Ready"],
  },
];

const QUICK_START: Array<{ title: string; code: string }> = [
  {
    title: "1. Clone & Install",
    code: `git clone ${siteConfig.repositoryUrl}
cd ${repositoryDirName}
npm install`,
  },
  {
    title: "2. Configure",
    code: `cp .env.example .env
# Add your OpenRouter key:
OPENROUTER_API_KEY=sk-...
OPENROUTER_ALLOWED_MODELS=openrouter/free
AI_API_ENABLED=true`,
  },
  {
    title: "3. Develop",
    code: `npm run dev        # Start dev server
npm run test       # Run tests
npm run build      # Production build
npm run lint       # Lint`,
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-background font-sans antialiased">
      <header className="sticky top-0 z-header border-b border-border bg-background/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <Link href="/" className="flex items-center gap-3 rounded-md">
            <span
              aria-hidden
              className="flex size-9 items-center justify-center rounded-md bg-primary text-lg font-bold text-primary-foreground"
            >
              {siteConfig.name.charAt(0).toUpperCase()}
            </span>
            <span className="text-lg font-semibold tracking-tight text-foreground">{siteConfig.name}</span>
          </Link>
          <nav aria-label="Primary" className="flex items-center gap-1 sm:gap-2">
            <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
              <Link href="/playground">Playground</Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link href="/dashboard">Dashboard</Link>
            </Button>
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12">
        <section className="mb-16" aria-labelledby="hero-heading">
          <div className="mb-10 max-w-2xl">
            <h1 id="hero-heading" className="mb-3 text-3xl font-bold tracking-tight sm:text-4xl">
              Everything you need to ship
            </h1>
            <p className="mb-6 text-lg text-muted-foreground">
              A Next.js 16 SaaS starter with production-ready primitives, layouts, and a
              server-side OpenRouter AI integration.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/dashboard">
                  Open the dashboard
                  <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="/playground">Try the AI playground</Link>
              </Button>
            </div>
          </div>

          <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ title, icon: Icon, items }) => (
              <li key={title}>
                <Card className="h-full">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <span className="flex size-7 items-center justify-center rounded-md bg-primary/10 text-primary">
                        <Icon className="size-4" aria-hidden />
                      </span>
                      {title}
                    </CardTitle>
                  </CardHeader>
                  <CardBody className="pt-0">
                    <ul className="flex flex-wrap gap-1.5" aria-label={`${title} highlights`}>
                      {items.map((item) => (
                        <li key={item}>
                          <Badge variant="neutral" className="text-xs">
                            {item}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </CardBody>
                </Card>
              </li>
            ))}
          </ul>
        </section>

        <Separator className="mb-12" />

        <section className="mb-16" aria-labelledby="demo-heading">
          <div className="mb-8">
            <h2 id="demo-heading" className="mb-2 text-2xl font-semibold tracking-tight">
              Live AI Demo
            </h2>
            <p className="text-muted-foreground">
              Try the OpenRouter integration. Messages stream in real time via SSE. Requires{" "}
              <code className="rounded-sm bg-surface-secondary px-1.5 py-0.5 font-mono text-xs">
                OPENROUTER_API_KEY
              </code>{" "}
              in{" "}
              <code className="rounded-sm bg-surface-secondary px-1.5 py-0.5 font-mono text-xs">.env</code>.
            </p>
          </div>

          <Card className="max-w-3xl">
            <CardHeader>
              <CardTitle>Chat with OpenRouter</CardTitle>
            </CardHeader>
            <CardBody className="space-y-4">
              <ChatDemo />
              <p className="text-center text-xs text-muted-foreground">
                Powered by <code className="font-mono">POST /api/ai/chat</code> with streaming SSE
                &bull; Rate limited per IP
              </p>
            </CardBody>
          </Card>
        </section>

        <Separator className="mb-12" />

        <section aria-labelledby="quick-start-heading">
          <h2 id="quick-start-heading" className="mb-6 text-2xl font-semibold tracking-tight">
            Quick Start
          </h2>
          <div className="grid gap-6 md:grid-cols-3">
            {QUICK_START.map(({ title, code }) => (
              <Card key={title}>
                <CardHeader>
                  <CardTitle>{title}</CardTitle>
                </CardHeader>
                <CardBody className="pt-0">
                  {/* Focusable so keyboard users can scroll overflowing code. */}
                  <pre
                    tabIndex={0}
                    className="overflow-x-auto rounded-md bg-surface-secondary p-4 text-sm"
                  >
                    <code>{code}</code>
                  </pre>
                </CardBody>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto max-w-6xl px-4 py-8 text-center text-sm text-muted-foreground">
          <p>Built with Next.js 16, Tailwind v4, TypeScript, and OpenRouter</p>
          <p className="mt-1">
            <a
              href={siteConfig.repositoryUrl}
              className="rounded-sm underline underline-offset-4 hover:text-foreground"
              target="_blank"
              rel="noopener noreferrer"
            >
              GitHub
            </a>{" "}
            &middot; MIT License &middot; {siteConfig.name}
          </p>
        </div>
      </footer>
    </div>
  );
}
