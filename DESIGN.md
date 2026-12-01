# DESIGN.md

> **Status: Phase 1 skeleton.** The design system itself is implemented in Phase 2. This file
> records the direction and the rules the system must follow.

## Visual direction

Professional, modern, minimalist, calm, structured and consistent.

Deliberately avoided: unnecessary gradients, excessive radius, decorative animation, inconsistent
spacing, random colours, heavy borders, unnecessary shadows and oversized type.

## Design tokens

Colors are defined as **semantic** tokens (`--color-background`, `--color-primary`,
`--color-muted-foreground`, …) and exposed with `@theme inline`. Light and dark values live
side by side; components never contain arbitrary colour values.

| Group | Tokens |
| --- | --- |
| Surfaces | `background`, `surface`, `surface-secondary`, `surface-elevated` |
| Text | `foreground`, `muted-foreground` |
| Borders | `border`, `border-strong` |
| Primary | `primary`, `primary-foreground`, `primary-hover` |
| Feedback | `success`, `success-foreground`, `warning`, `warning-foreground`, `danger`, `danger-foreground` |
| Focus | `focus-ring` |

Typography uses **Inter** via `next/font` with Display, H1–H4, Body, Body Small, Caption and Label
styles. Base body size is 16px at a 1.5 line height. Spacing is a 4px scale. Radius ranges from
small to full; shadows go subtle → modal; there are z-index layers, transition durations, container
widths and breakpoint utilities.

## Responsive behaviour

Mobile-first. Layout collapses from a labelled sidebar to a slide-in overlay, content widths stay
within their containers, and interactive targets remain comfortable on touch screens.

## Accessibility

- Visible keyboard focus indicators (`focus-ring`) on every interactive element.
- Sufficient contrast in both themes.
- Semantic HTML and labels that are always visible (or programmatically associated) for inputs.
- `prefers-reduced-motion` honoured for all transitions.
- Native HTML semantics used before ARIA; ARIA only where semantics are genuinely insufficient.

---

This stub is replaced by the full `DESIGN.md` (tokens table, type scale, spacing, radius, shadows,
z-index, breakpoints, component inventory and accessibility rules) in Phase 10.