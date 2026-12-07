import { expect, test, type Page } from "@playwright/test";

/**
 * The strict, nonce-based CSP must not break the app: no CSP violation may be
 * reported on any main page (in either theme), and next-themes' inline
 * no-flash script must run under the nonce.
 */
const PAGES = ["/", "/dashboard", "/workflow", "/settings", "/playground", "/login"];

async function collectCspViolations(page: Page): Promise<string[]> {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/content security policy/i.test(message.text())) {
      violations.push(`console: ${message.text()}`);
    }
  });
  await page.addInitScript(() => {
    const store: string[] = [];
    (window as unknown as { __cspViolations: string[] }).__cspViolations = store;
    document.addEventListener("securitypolicyviolation", (event) => {
      store.push(`${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return violations;
}

test.describe("Content-Security-Policy", () => {
  test("HTML responses carry a per-request nonce policy without 'unsafe-inline' scripts", async ({ request }) => {
    const first = await request.get("/");
    const second = await request.get("/");
    const policy = first.headers()["content-security-policy"] ?? "";
    const scriptSrc = policy.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src")) ?? "";

    expect(scriptSrc).toMatch(/'nonce-[A-Za-z0-9+/=]+'/);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(second.headers()["content-security-policy"]).not.toBe(policy);

    // HSTS without preload/includeSubDomains (forks opt in deliberately).
    expect(first.headers()["strict-transport-security"]).toBe("max-age=31536000");
    expect(first.headers()["x-powered-by"]).toBeUndefined();
  });

  test("API responses get a deny-all policy", async ({ request }) => {
    const res = await request.get("/api/ai/status");
    expect(res.headers()["content-security-policy"]).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers()["cache-control"]).toContain("no-store");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`no CSP violations on main pages (${theme})`, async ({ page }) => {
      const consoleViolations = await collectCspViolations(page);
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);

      for (const path of PAGES) {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        await page.waitForLoadState("networkidle");
        const eventViolations = await page.evaluate(
          () => (window as unknown as { __cspViolations: string[] }).__cspViolations
        );
        expect(eventViolations, `CSP violations on ${path}`).toEqual([]);
      }
      expect(consoleViolations).toEqual([]);
    });
  }

  test("next-themes' inline script runs under the nonce (theme applied without the app bundle)", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem("theme", "dark"));
    // Block every JS chunk: React never hydrates, so the only thing that can
    // set data-theme is next-themes' inline script — which runs only if it
    // carries the request's nonce.
    await page.route("**/_next/static/chunks/**", (route) => route.abort());
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});
