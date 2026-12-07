"use client";

import { useState } from "react";
import { z } from "@/lib/validation/zod";
import Link from "next/link";
import { Check } from "lucide-react";
import { useFormContext } from "react-hook-form";

import { Stepper } from "@/components/ui/stepper";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormProvider, FormInput, FormSelect, FormCheckbox } from "@/components/forms";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

const steps = [
  { label: "Personal Info" },
  { label: "Account Details" },
  { label: "Preferences" },
  { label: "Review" },
] as const;

type StepId = (typeof steps)[number]["label"];

const step1Schema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Enter a valid email address"),
});

const step2Schema = z.object({
  username: z.string().min(3, "Username must be at least 3 characters"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const step3Schema = z.object({
  notifications: z.boolean(),
  timezone: z.string().min(1, "Please select a timezone"),
});

const allStepSchemas: Record<StepId, z.ZodType<unknown>> = {
  "Personal Info": step1Schema,
  "Account Details": step2Schema,
  Preferences: step3Schema,
  // Only `username` is read on submit (to drive the demo error path).
  Review: z.object({ username: z.string().optional() }),
};

function StepContent({ step }: { step: StepId }) {
  switch (step) {
    case "Personal Info":
      return (
        <div className="space-y-4">
          <FormInput
            name="name"
            label="Full Name"
            inputProps={{ placeholder: "John Doe", required: true, autoComplete: "name" }}
          />
          <FormInput
            name="email"
            label="Email Address"
            inputProps={{
              type: "email",
              placeholder: "you@example.com",
              required: true,
              autoComplete: "email",
            }}
          />
        </div>
      );
    case "Account Details":
      return (
        <div className="space-y-4">
          <FormInput
            name="username"
            label="Username"
            inputProps={{ placeholder: "@johndoe", required: true, autoComplete: "username" }}
          />
          <FormInput
            name="password"
            label="Password"
            inputProps={{
              type: "password",
              placeholder: "••••••••",
              required: true,
              autoComplete: "new-password",
            }}
          />
        </div>
      );
    case "Preferences":
      return (
        <div className="space-y-4">
          <FormCheckbox
            name="notifications"
            label="Enable notifications"
            description="Receive an email when something important happens."
          />
          <FormSelect
            name="timezone"
            label="Timezone"
            placeholder="Select a timezone"
            options={[
              { value: "UTC", label: "UTC" },
              { value: "America/New_York", label: "Eastern Time" },
              { value: "America/Los_Angeles", label: "Pacific Time" },
              { value: "Europe/London", label: "London Time" },
            ]}
          />
        </div>
      );
    case "Review":
      return <ReviewSummary />;
    default:
      return null;
  }
}

const TIMEZONE_LABELS: Record<string, string> = {
  UTC: "UTC",
  "America/New_York": "Eastern Time",
  "America/Los_Angeles": "Pacific Time",
  "Europe/London": "London Time",
};

/**
 * Read-back of everything entered so far, so the user can check it before
 * finishing. Values live in the single form instance shared by all steps.
 */
function ReviewSummary() {
  const { getValues } = useFormContext();
  const values = getValues() as Partial<{
    name: string;
    email: string;
    username: string;
    password: string;
    notifications: boolean;
    timezone: string;
  }>;

  const rows: Array<[string, string]> = [
    ["Full Name", values.name || "—"],
    ["Email Address", values.email || "—"],
    ["Username", values.username || "—"],
    ["Password", values.password ? "••••••••" : "—"],
    ["Notifications", values.notifications ? "Enabled" : "Disabled"],
    ["Timezone", (values.timezone && TIMEZONE_LABELS[values.timezone]) || values.timezone || "—"],
  ];

  return (
    <dl className="divide-y divide-border rounded-md border border-border text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-2 px-4 py-2.5">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words font-medium text-foreground">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Initial values for every step. Without a default, an untouched checkbox is
 * `undefined` and `z.boolean()` rejects it with a cryptic message, blocking
 * the step until the user toggles it twice.
 */
const WORKFLOW_DEFAULTS = {
  name: "",
  email: "",
  username: "",
  password: "",
  notifications: false,
  timezone: "",
};

/** Username that triggers the simulated server error (demo only). */
const FAILING_USERNAME = "fail";

/**
 * Multi-step form demo: per-step Zod validation, a stepper, a review step and
 * a simulated async submit with an error path.
 *
 * The submit failure is deterministic (use the username `fail`) rather than
 * random, so the success path is stable in E2E tests and the error state can
 * still be demonstrated on demand.
 */
export function WorkflowClient() {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStep = steps[activeStepIndex];
  const stepId: StepId = activeStep!.label;
  const canGoNext = activeStepIndex < steps.length - 1;
  const canGoPrevious = activeStepIndex > 0;

  const goToPrevious = () => {
    setError(null);
    setActiveStepIndex((prev) => prev - 1);
  };

  const advance = async (values: { username?: string }) => {
    setError(null);

    if (canGoNext) {
      setCompletedSteps((prev) => {
        if (prev.includes(activeStepIndex)) return prev;
        return [...prev, activeStepIndex];
      });
      setActiveStepIndex((prev) => prev + 1);
      return;
    }

    try {
      await new Promise((resolve, reject) => {
        setTimeout(() => {
          if (values.username?.trim().toLowerCase() === FAILING_USERNAME) {
            reject(new Error("Server temporarily unavailable. Please try again."));
          } else {
            resolve(void 0);
          }
        }, 800);
      });
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed. Please try again.");
    }
  };

  const startOver = () => {
    setSubmitted(false);
    setError(null);
    setCompletedSteps([]);
    setActiveStepIndex(0);
  };

  if (submitted) {
    return (
      <div className="mx-auto max-w-md py-8">
        <Card className="border-success bg-success/5">
          <CardBody className="py-8 text-center">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-full bg-success text-success-foreground">
              <Check className="size-8" aria-hidden />
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-foreground">Workflow Complete</h1>
            <CardDescription className="mt-1.5">
              Your information has been submitted successfully.
            </CardDescription>
          </CardBody>
          <CardBody className="flex flex-col gap-2 pt-0 sm:flex-row">
            <Button className="w-full sm:flex-1" onClick={startOver}>
              Start over
            </Button>
            <Button asChild variant="outline" className="w-full sm:flex-1">
              <Link href="/dashboard">Go to dashboard</Link>
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl py-2">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Setup Workflow</h1>
        <p className="text-muted-foreground mt-2">
          Complete the four steps below to set up your account. Use the username{" "}
          <code className="rounded-sm bg-surface-secondary px-1 font-mono text-sm">fail</code> to
          preview the error state.
        </p>
      </div>

      <Stepper steps={steps} activeStep={activeStepIndex} completedSteps={completedSteps} />

      <div className="mt-8">
        <Card>
          <CardHeader>
            <CardTitle>{activeStep!.label}</CardTitle>
            <CardDescription>Step {activeStepIndex + 1} of {steps.length}</CardDescription>
          </CardHeader>
          <CardBody className="pt-0">
            {error ? (
              <Alert variant="danger" className="mb-4">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <FormProvider
              config={{
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                schema: allStepSchemas[stepId] as z.ZodType<any>,
                defaultValues: WORKFLOW_DEFAULTS,
                onSubmit: advance,
              }}
            >
              {(f) => (
                <form onSubmit={f.onSubmit} className="space-y-6">
                  <StepContent step={stepId} />

                  <div className="flex items-center justify-between gap-2 pt-6">
                    {canGoPrevious ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={goToPrevious}
                        disabled={f.formState.isSubmitting}
                      >
                        Previous
                      </Button>
                    ) : null}

                    <div className="ml-auto flex items-center gap-2">
                      <Button
                        type="submit"
                        loading={f.formState.isSubmitting}
                        loadingText={canGoNext ? "Processing…" : "Submitting…"}
                      >
                        {canGoNext ? "Next" : "Finish"}
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </FormProvider>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
