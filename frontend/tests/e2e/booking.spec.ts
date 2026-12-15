import { expect, test } from "@playwright/test";

const storageState = process.env.PLAYWRIGHT_BOOKING_STATE;
const mentorId = process.env.PLAYWRIGHT_MENTOR_ID;
test.use({ storageState });

test("a verified member can request an available mentor slot", async ({ page }) => {
  test.skip(!storageState || !mentorId, "Set PLAYWRIGHT_BOOKING_STATE and PLAYWRIGHT_MENTOR_ID for a verified local test member and seeded mentor.");
  await page.goto(`/mentors/${mentorId}`);
  await expect(page.getByRole("heading", { name: "Request a mentoring session" })).toBeVisible();

  const slot = page.locator('input[type="radio"][name="slot"]').first();
  await expect(slot).toBeVisible();
  await slot.check();
  await page.getByLabel("Topic").fill("Career planning");
  await page.getByLabel("Short message").fill("I would appreciate advice on my next career step.");
  await page.getByRole("button", { name: "Confirm request" }).click();
  await expect(page.getByText("Your mentoring request was sent.")).toBeVisible();
});
