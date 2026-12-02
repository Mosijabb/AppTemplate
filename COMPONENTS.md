# COMPONENTS.md

## `components/ui/` — generic primitives

| Component | Props | Variants | Notes |
| --- | --- | --- | --- |
| `Button` | `variant`, `size`, `loading`, `loadingText`, `asChild`, `disabled` | primary, secondary, outline, ghost, danger, link × sm, md, lg, icon | Loading state disables to prevent double-submission |
| `Input` | `type`, `error`, `disabled`, native input props | — | `error` sets `aria-invalid` and danger border |
| `Textarea` | `rows`, `error`, `disabled`, native textarea props | — | Same error treatment as `Input` |
| `Select` | native select props | — | Radix Select, portalled content |
| `Checkbox` | native checkbox props | — | Radix Checkbox, supports indeterminate |
| `Switch` | native switch props | — | Radix Switch, `role="switch"` |
| `Label` | `htmlFor`, native label props | — | Radix Label, always visible |
| `Card` | `variant` | card, muted | Header, Title, Description, Body, Footer slots |
| `Badge` | `variant` | neutral, primary, success, warning, danger, outline | Status pill |
| `Avatar` | `src`, `name`, `fallback`, `size`, `initials` | sm, md, lg | Image with initials fallback |
| `Separator` | `orientation`, `decorative` | horizontal, vertical | Radix Separator |
| `Skeleton` | `className` | — | Pulsing placeholder |
| `Spinner` | `label`, `size` | sm, md, lg | `role="status"`, `aria-live="polite"` |
| `Progress` | `value`, native props | — | Radix Progress, `aria-valuenow` etc. |
| `EmptyState` | `title`, `description`, `icon`, `action` | — | Optional icon and action content |
| `ErrorState` | `title`, `description`, `onRetry`, `retryLabel`, `icon` | — | `role="alert"`, retry action |
| `Dialog` | Radix Dialog props | — | Focus management, Escape closes, focus returns |
| `DialogContent` | `showCloseButton` | — | Optional close button |
| `ConfirmationDialog` | `open`, `onOpenChange`, `title`, `description`, `confirmLabel`, `cancelLabel`, `variant`, `isConfirming`, `onConfirm`, `onCancel` | default, destructive | Destructive variant adds warning icon + danger button |
| `DropdownMenu` | Radix DropdownMenu props | — | CheckboxItem, RadioItem, Sub, Separator, Shortcut |
| `Tabs` | Radix Tabs props | — | Roving focus, arrow-key navigation |
| `Popover` | Radix Popover props | — | Non-modal floating panel |
| `ThemeToggle` | `className` | — | Light / dark / system via `next-themes` |

## `components/layout/`

| Component | Props | Notes |
| --- | --- | --- |
| `AppShell` | `children`, `groups`, `header`, `className` | Responsive sidebar + header, mobile drawer |
| `Sidebar` | `groups`, `currentPath`, `onNavigate`, `collapsed`, `className` | Configuration-driven navigation |
| `Header` | `title`, `breadcrumbs`, `actions`, `className` | Page header bar |
| `PageHeader` | `title`, `description`, `breadcrumbs`, `actions`, `metadata`, `className` | Canonical page heading |
| `Section` | `title`, `description`, `actions`, `toolbar`, `children`, `className` | Semantic content section |
| `SectionToolbar` | `children`, native div props | Right-aligned controls |

## `components/forms/`

| Component | Props | Notes |
| --- | --- | --- |
| `FormInput` | `name`, `label`, `description`, `error`, `inputProps` | RHF Controller + Input |
| `FormTextarea` | `name`, `label`, `description`, `error`, `textareaProps` | RHF Controller + Textarea |
| `FormSelect` | `name`, `label`, `options`, `description`, `error`, `placeholder`, `selectProps` | RHF Controller + Select |
| `FormCheckbox` | `name`, `label`, `description`, `error`, `checkboxProps` | RHF Controller + Checkbox |
| `FormSwitch` | `name`, `label`, `description`, `error`, `switchProps` | RHF Controller + Switch |
| `FormProvider` | `config`, `children` | RHF + Zod resolver wrapper |
| `useZodForm` | `schema`, `defaultValues`, `onSubmit` | Typed form hook |
| `useFormReset` | `defaultValues`, `onReset` | Form reset helper |

## `components/feedback/`

| Component | Props | Notes |
| --- | --- | --- |
| `toast` | `success`, `info`, `warning`, `error`, `dismiss` | Centralized Sonner wrapper |
| `ToastProvider` | — | Single `<Toaster />` in root layout |

## `features/`

| Feature | Description |
| --- | --- |
| `dashboard/` | DashboardClient — summary cards, quick actions, recent activity |
| `settings/` | SettingsClient — profile, password, notifications, danger zone tabs |
| `ai-playground/` | PlaygroundClient — model selector, streaming chat, token display |

## Naming conventions

- Components are PascalCase, exported as named exports.
- Variants use `class-variance-authority` (CVA) with a single `cva()` call.
- Props use semantic names (`variant`, `size`, `error`, `disabled`) — no boolean
  piles for unrelated concerns.
- Every component supports `className` for composition.
- No component-specific colours — all colours reference design tokens.