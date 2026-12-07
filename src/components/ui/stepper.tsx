import { Check, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepperStepProps {
  index: number;
  label: string;
  status: "pending" | "active" | "completed";
  isLast: boolean;
}

function StepperStep({ index, label, status, isLast }: StepperStepProps) {
  const isActive = status === "active";
  const isCompleted = status === "completed";

  return (
    <li className="flex shrink-0 items-center gap-2" aria-current={isActive ? "step" : undefined}>
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium border transition-colors",
          isCompleted
            ? "bg-success border-success text-success-foreground"
            : isActive
              ? "bg-primary border-primary text-primary-foreground"
              : "border-border text-muted-foreground"
        )}
      >
        {isCompleted ? <Check className="size-3.5" strokeWidth={3} /> : index + 1}
      </span>
      <span
        className={cn(
          "text-sm transition-colors",
          isCompleted ? "text-success" : isActive ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {label}
        {isCompleted ? <span className="sr-only"> (completed)</span> : null}
      </span>
      {!isLast && (
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 transition-colors",
            isCompleted ? "text-success" : isActive ? "text-primary" : "text-muted-foreground"
          )}
          aria-hidden
        />
      )}
    </li>
  );
}

interface StepperProps {
  steps: readonly { label: string }[];
  activeStep: number;
  completedSteps: number[];
  className?: string;
}

export function Stepper({ steps, activeStep, completedSteps, className }: StepperProps) {
  return (
    // Wraps instead of scrolling horizontally: a scrollable region of
    // non-focusable items cannot be scrolled from the keyboard (axe
    // `scrollable-region-focusable`, WCAG 2.1.1), and wrapping keeps every
    // step visible on narrow screens without an extra tab stop.
    <ol
      className={cn("flex flex-wrap items-center gap-x-4 gap-y-2 pb-2", className)}
      aria-label="Workflow progress"
    >
      {steps.map((step, index) => {
        // The active step wins over "completed" so revisiting an earlier step
        // still shows where the user currently is.
        const status =
          index === activeStep
            ? "active"
            : completedSteps.includes(index)
              ? "completed"
              : "pending";
        return (
          <StepperStep
            key={step.label}
            index={index}
            label={step.label}
            status={status}
            isLast={index === steps.length - 1}
          />
        );
      })}
    </ol>
  );
}

Stepper.displayName = "Stepper";
