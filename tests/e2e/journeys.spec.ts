import { test, expect } from "@playwright/test";

test.describe("FitTogether core browser journeys", () => {
  test("guest can filter catalog, inspect product, and build an outfit draft", async ({ page }) => {
    await page.goto("/catalog?occasion=OFFICE");
    await expect(page.getByRole("heading", { name: "Discover Catalog" })).toBeVisible();
    await expect(page.getByText("Crisp White Poplin Office Shirt")).toBeVisible();

    await page.getByText("Crisp White Poplin Office Shirt").click();
    await expect(page).toHaveURL(/\/products\/kora-crisp-white-poplin-shirt/);
    await expect(page.getByRole("heading", { name: "Size & Fit Advisor" })).toBeVisible();

    // Calculate guest fit estimate
    await page.getByLabel("Height (cm)").fill("175");
    await page.getByLabel("Weight (kg)").fill("70");
    await page.getByLabel(/Chest \(cm\)/).fill("96");
    await page.getByRole("button", { name: "Calculate Fit Estimate" }).click();
    await expect(page.getByText(/Recommended:/i)).toBeVisible();

    // Add to builder
    await page.getByRole("button", { name: "Add to Look Builder" }).click();
    await expect(page).toHaveURL(/\/builder/);
    await expect(page.getByText("Your Look (1/3)")).toBeVisible();
  });

  test("public shared look opens without auth and customizes as local draft", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto("/looks/demo-office-under-2500");
    await expect(page.getByText("Public Shared Look")).toBeVisible();
    await expect(page.getByText("Monday Office Crisp Under ₹2,500")).toBeVisible();
    await expect(page.getByText(/customer@fittogether\.demo/)).toHaveCount(0);

    await page.getByRole("button", { name: "Customize this look" }).click();
    await expect(page).toHaveURL(/\/builder/);
    await expect(page.getByText("Your Look (3/3)")).toBeVisible();
    await context.close();
  });
});
