"use client";

import { useState } from "react";
import { z } from "zod";
import Link from "next/link";

import { Stepper } from "@/components/ui/stepper";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { FormProvider, useZodForm } from "@/components/forms";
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
  Review: z.object({}),
};

function StepContent({ step }: { step: StepId }) {
  switch (step) {
    case "Personal Info":
      return (
        <div className="space-y-4">
          <label className="text-sm font-medium text-foreground">Full Name</label>
          <input
            defaultValue=""
            className="h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            placeholder="John Doe"
          />
          <label className="text-sm font-medium text-foreground mt-4">Email Address</label>
          <input
            type="email"
            defaultValue=""
            className="h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            placeholder="you@example.com"
          />
        </div>
      );
    case "Account Details":
      return (
        <div className="space-y-4">
          <label className="text-sm font-medium text-foreground">Username</label>
          <input
            defaultValue=""
            className="h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            placeholder="@johndoe"
          />
          <label className="text-sm font-medium text-foreground mt-4">Password</label>
          <input
            type="password"
            defaultValue=""
            className="h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            placeholder="••••••••"
          />
        </div>
      );
    case "Preferences":
      return (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <input id="notifications" type="checkbox" defaultChecked={false} className="mt-1" />
            <label htmlFor="notifications" className="text-sm text-foreground">
              Enable notifications
            </label>
          </div>
          <label className="text-sm font-medium text-foreground">Timezone</label>
          <select
            defaultValue="UTC"
            className="h-10 w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
          >
            <option value="UTC">UTC</option>
            <option value="America/New_York">Eastern Time</option>
            <option value="America/Los_Angeles">Pacific Time</option>
            <option value="Europe/London">London Time</option>
          </select>
        </div>
      );
    case "Review":
      return (
        <div className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Personal Info</span>
            <span className="text-foreground">Completed</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Account Details</span>
            <span className="text-foreground">Completed</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Preferences</span>
            <span className="text-foreground">Completed</span>
          </div>
        </div>
      );
    default:
      return null;
  }
}

export default function WorkflowPage() {
  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeStep = steps[activeStepIndex];
  const stepId: StepId = activeStep!.label;
  const canGoNext = activeStepIndex < steps.length - 1;
  const canGoPrevious = activeStepIndex > 0;

  const form = useZodForm({
    schema: allStepSchemas[stepId],
    defaultValues: {},
    onSubmit: async () => {
      setError(null);

      if (canGoNext) {
        setCompletedSteps((prev) => {
          if (prev.includes(activeStepIndex)) return prev;
          return [...prev, activeStepIndex];
        });
        setActiveStepIndex((prev) => prev + 1);
      } else {
        try {
          await new Promise((resolve, reject) => {
            setTimeout(() => {
              if (Math.random() < 0.9) {
                resolve(void 0);
              } else {
                reject(new Error("Server temporarily unavailable. Please try again."));
              }
            }, 800);
          });
          setSubmitted(true);
        } catch (err) {
          setError(err instanceof Error ? err.message : "Submission failed. Please try again.");
        }
      }
    },
  });

  const goToPrevious = () => {
    setError(null);
    setActiveStepIndex((prev) => prev - 1);
  };

  if (submitted) {
    return (
      <div className="max-w-md mx-auto py-12 px-4">
        <Card className="border-success bg-success/5">
          <CardBody className="text-center py-8">
            <div className="flex size-16 items-center justify-center rounded-full bg-success text-success-foreground mx-auto mb-4">
              <span className="text-2xl">✓</span>
            </div>
            <CardTitle>Workflow Complete</CardTitle>
            <CardDescription>
              Your information has been submitted successfully.
            </CardDescription>
          </CardBody>
          <CardBody className="pt-0">
            <Button asChild className="w-full">
              <Link href="/">Start Over</Link>
            </Button>
          </CardBody>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight">Setup Workflow</h1>
        <p className="text-muted-foreground mt-2">
          Complete the four steps below to set up your account.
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
              <Alert variant="danger">
                <AlertTitle>Error</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <FormProvider
              config={{
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                schema: allStepSchemas[stepId] as z.ZodType<any>,
                defaultValues: {},
                onSubmit: form.onSubmit,
              }}
            >
              {(f) => (
                <form onSubmit={f.onSubmit} className="space-y-6">
                  <StepContent step={stepId} />

                  <div className="flex items-center justify-between pt-6">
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

                    <div className="flex items-center gap-2">
                      {canGoNext ? (
                        <Button
                          type="submit"
                          disabled={f.formState.isSubmitting}
                        >
                          {f.formState.isSubmitting ? "Processing…" : "Next"}
                        </Button>
                      ) : (
                        <Button
                          type="submit"
                          disabled={f.formState.isSubmitting}
                        >
                          {f.formState.isSubmitting ? "Submitting…" : "Finish"}
                        </Button>
                      )}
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
