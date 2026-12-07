import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * Automated accessibility checks (axe-core) for the main pages, in both
 * themes. Fails on `serious` and `critical` WCAG 2.x A/AA violations; minor
 * and moderate findings are printed for follow-up but do not fail the run.
 *
 * axe catches roughly a third of WCAG issues (contrast, names, roles, ARIA
 * misuse, landmarks). It complements, not replaces, keyboard and screen
 * reader testing.
 */
const PAGES = ["/", "/dashboard", "/workflow", "/settings", "/playground", "/login", "/this-page-does-not-exist"];
const THEMES = ["light", "dark"] as const;

for (const theme of THEMES) {
  test.describe(`accessibility (${theme} theme)`, () => {
    test.beforeEach(async ({ page }) => {
      // next-themes reads `localStorage.theme` before first paint.
      await page.addInitScript((value) => window.localStorage.setItem("theme", value), theme);
    });

    for (const path of PAGES) {
      test(`${path} has no serious or critical violations`, async ({ page }) => {
        await page.goto(path);
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        // Let fonts/hydration settle so contrast is measured on final styles.
        await page.waitForLoadState("networkidle");

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();

        const blocking = results.violations.filter(
          (v) => v.impact === "serious" || v.impact === "critical"
        );
        const advisory = results.violations.filter((v) => !blocking.includes(v));
        if (advisory.length > 0) {
          console.log(
            `[axe advisory] ${path} (${theme}): ${advisory.map((v) => `${v.id}(${v.impact})`).join(", ")}`
          );
        }

        expect(
          blocking.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            targets: v.nodes.slice(0, 5).map((n) => n.target.join(" ")),
          }))
        ).toEqual([]);
      });
    }
  });
}
