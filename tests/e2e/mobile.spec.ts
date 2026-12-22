import { test, expect } from "@playwright/test";

test("mobile 360px viewport has no horizontal overflow on catalog and builder", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });

  for (const route of ["/", "/catalog", "/builder"]) {
    await page.goto(route);
    const hasOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth + 1;
    });
    expect(hasOverflow, `Horizontal overflow detected on ${route}`).toBe(false);
  }
});
