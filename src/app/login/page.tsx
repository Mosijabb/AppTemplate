import type { Metadata } from "next";
import Link from "next/link";

import { Card, CardBody, CardDescription, CardHeader } from "@/components/ui/card";
import { siteConfig } from "@/config/site";
import { SignInForm } from "@/features/auth/SignInForm";
import { resolvePasswordAuthConfig } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

/**
 * Sign-in page for the shared-password reference auth adapter.
 *
 * `next` is restricted to a same-origin absolute path ("/x", never "//x" or
 * "https://…") so the page cannot be used as an open redirect.
 */
function safeNext(value: string | string[] | undefined): string {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (candidate && /^\/(?![/\\])/.test(candidate)) {
    return candidate;
  }
  return "/playground";
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>;
}) {
  const { next } = await searchParams;
  const configured = resolvePasswordAuthConfig() !== null;

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-background px-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <h1 className="text-xl font-semibold text-foreground">Sign in to {siteConfig.name}</h1>
          <CardDescription>
            {configured
              ? "Enter the access password to continue."
              : "Sign-in is not configured on this deployment."}
          </CardDescription>
        </CardHeader>
        <CardBody className="flex flex-col gap-4">
          {configured ? <SignInForm next={safeNext(next)} /> : null}
          <Link href="/" className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
            Back to home
          </Link>
        </CardBody>
      </Card>
    </main>
  );
}
