# ARCHITECTURE.md

> **Status: Phase 1 skeleton.** This file is a placeholder that will be fully written in Phase 10.
> The rules below are the architecture the template already follows and must keep following.

## Fixed stack

| Area | Technology |
| --- | --- |
| Framework | Next.js App Router (Next 16) |
| Language | TypeScript (`strict: true`) |
| UI | React 19 |
| Styling | Tailwind CSS v4 (CSS-first `@theme`) |
| Components | Custom components + Radix UI primitives |
| Icons | `lucide-react` |
| Validation | Zod |
| Forms | React Hook Form + `@hookform/resolvers` |
| Class management | `clsx` + `tailwind-merge` |
| Variants | `class-variance-authority` |
| Theme | `next-themes` (light / dark / system) |
| Toasts | Sonner |
| AI | `@openrouter/sdk` (server-side only) |
| Testing | Vitest + React Testing Library, Playwright |
| Deployment | Vercel |
| Package manager | npm |

## Folder layout

```
src/
  app/            routing and composition
  components/
    ui/           generic primitives (buttons, inputs, dialogs, …)
    layout/       AppShell, Sidebar, Header, PageHeader
    common/       shared application-level pieces
    forms/        form controls and field components
    feedback/     empty, error, loading and notification states
    data-display/ tables, cards, lists of data
  features/       dashboard, settings, ai-playground
  hooks/          reusable client hooks
  lib/
    utils/        class merging and generic helpers
    validation/   Zod schemas and form integrations
    errors/       application error types and normalization
    env/          validated server-side environment
    openrouter/   the shared AI service layer
  config/         centralized application configuration
  types/          shared TypeScript definitions
  styles/         design tokens and global styles
tests/            unit / components / e2e
```

## Rules

1. `app/` handles routing and composition only — no business logic.
2. `components/ui/` is generic; it must never contain application-specific logic.
3. `lib/openrouter/` is the **only** module allowed to import `@openrouter/sdk`.
4. `OPENROUTER_API_KEY` must never appear in a file reachable from the client bundle.
5. Server components by default; client components only for interactivity.
6. Every AI request is model-validated against the server-side allowlist and rate limited.

---

This stub will be replaced by the full `ARCHITECTURE.md` (server/client boundaries, API
conventions, OpenRouter architecture, error handling, extension points) in Phase 10.