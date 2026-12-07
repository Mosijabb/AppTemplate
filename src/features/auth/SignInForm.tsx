"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { readApiErrorMessage } from "@/lib/ai/chat-stream";

/**
 * Sign-in form for the shared-password reference auth adapter.
 *
 * Posts JSON to `/api/auth/session` (the JSON content type doubles as the
 * CSRF guard), then navigates to `next` — already sanitized server-side to a
 * same-origin path.
 */
export function SignInForm({ next }: { next: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password || pending) return;
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError(await readApiErrorMessage(res));
        return;
      }
      router.replace(next);
      router.refresh();
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={error !== null}
          aria-describedby={error ? "password-error" : undefined}
        />
        {error ? (
          <p id="password-error" role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={pending || !password}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

/** Ends the session and reloads server-rendered state. */
export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          await fetch("/api/auth/session", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
          });
        } finally {
          setPending(false);
          router.refresh();
        }
      }}
    >
      Sign out
    </Button>
  );
}
