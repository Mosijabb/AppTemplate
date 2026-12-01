# Starter — Project Overview

`mosi-template` is a reusable foundation for multiple independent SaaS and web applications,
built for Vercel with a server-side OpenRouter AI integration.

> **Phase 1 status: implementation notes only.** This document is the overview and the list of
> what comes next. It is intentionally short until the Phase 2–10 documents are written.

## What is in this repository (Phase 1)

- A TypeScript-strict, Next.js 16 App Router application shell (`src/app`).
- A placeholder page (`src/app/page.tsx`) and global stylesheet.
- Environment variable example (`.env.example`) and a validated, server-only environment module
  (`src/lib/env`).
- Folder structure and toolchain config for the full template: Tailwind CSS v4, Radix-based UI,
  Zod, React Hook Form, Sonner, Vitest, React Testing Library and Playwright.
- Test, lint and type-check scaffolding.

## What is NOT in this repository yet

The following are deliberately not implemented — they belong to later phases and will be added
without changing the architecture recorded here:

| Area | Phase |
| --- | --- |
| Tailwind v4 design system (tokens, light/dark themes, `next-themes`) | 2 |
| Reusable UI components (buttons, forms, Radix primitives, feedback) | 3A–3B |
| App layout system (sidebar, header, page header, layouts) | 4 |
| API response utilities, app errors, shared validation | 5 |
| **OpenRouter shared service, streaming route, rate-limit interface** | 6 |
| Hooks and the modular settings page | 7 |
| Demo application (dashboard, component showcase, settings, AI Playground, workflow) | 8 |
| Unit, component, integration and E2E tests | 9 |
| Final documentation and audit | 10 |

## Architecture at a glance

```
src/app/          routing and composition only
src/components/   generic UI, layout, forms, feedback, data display
src/features/     product-specific functionality
src/lib/          shared infrastructure: utils, validation, errors, env, openrouter
src/config/       centralized application configuration
src/types/        shared TypeScript definitions
tests/            unit, components, e2e (never mixed with production components)
```

The most important rule for this template: **application UI never talks to OpenRouter**. Every AI
request goes through the shared, server-side OpenRouter service in `src/lib/openrouter/`, which
owns authentication, model selection, streaming, errors, retries and usage metadata. The AI
Playground and every future application reuse that service and choose their own models and prompts.

See `ARCHITECTURE.md` (Phase 10) for the full specification, and the master specification that this
template implements.

## Next steps

1. Phase 2 installs Tailwind CSS v4, the Inter font, the theme provider and the design tokens.
2. Phases 3–10 add components, layouts, infrastructure, the AI service, settings, the demo
   application, tests and documentation.

See `.phase-1-notes.md` for the exact state of Phase 1, including the commands to run and the
verification that is still outstanding.