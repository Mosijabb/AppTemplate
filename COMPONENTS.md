# COMPONENTS.md

> **Status: Phase 1 skeleton.** The component inventory is implemented in Phases 3A–3B. This file
> records the inventory the template must deliver.

## Planned inventory

### `components/ui/` — generic primitives

| Component | Notes |
| --- | --- |
| `button` | CVA variants: primary, secondary, outline, ghost, danger, link; sizes: sm, md, lg, icon |
| `input`, `textarea`, `select` | form controls with disabled / error / helper states |
| `checkbox`, `switch` | Radix primitives |
| `label` | associated with its control |
| `form-field` | label + description + error wiring for RHF/Zod |
| `card` | surface with heading, body and footer slots |
| `badge` | status colour variants |
| `avatar` | image / initials fallback |
| `separator` | semantic divider |
| `tooltip` | Radix |
| `skeleton`, `spinner`, `progress` | loading feedback |
| `empty-state`, `error-state` | required empty and error states |
| `dialog`, `confirmation-dialog` | Radix dialog with focus management |
| `dropdown-menu` | Radix menu |
| `tabs` | Radix tabs |
| `popover` | Radix popover |

### `components/layout/`

`AppShell`, `Sidebar` (configuration-driven), `Header`, `PageHeader`, `Section`.

### `components/forms/`

RHF + Zod integrated field components and `FormProvider` helpers.

### `components/feedback/`

Sonner-based `toast` wrapper and state primitives.

### `features/`

`dashboard/`, `settings/`, `ai-playground/`.

---

This stub is replaced by the full `COMPONENTS.md` (props tables, CVA variants, usage examples and
accessibility notes) in Phase 10.