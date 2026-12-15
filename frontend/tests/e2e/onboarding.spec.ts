import { expect, test } from "@playwright/test";

const storageState = process.env.PLAYWRIGHT_ONBOARDING_STATE;
test.use({ storageState });

test("an onboarding-incomplete member can resume the profile wizard", async ({ page }) => {
  test.skip(!storageState, "Set PLAYWRIGHT_ONBOARDING_STATE to a valid OAuth storage state for an onboarding-incomplete test account.");
  await page.goto("/onboarding");
  await expect(page.getByRole("heading", { name: "The basics" })).toBeVisible();
  await expect(page.getByText("Step 1 of 4")).toBeVisible();
  await expect(page.getByLabel("Full name")).toBeVisible();
});
