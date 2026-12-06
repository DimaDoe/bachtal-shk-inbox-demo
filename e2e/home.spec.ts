import { expect, test } from "@playwright/test";

test("Startseite ist sichtbar", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("heading", { name: "Bachtal SHK – Anfragen-Inbox" }),
  ).toBeVisible();
  await expect(page.getByText("Portfolio-Demo")).toBeVisible();
  await expect(
    page.getByText("Fiktiver Betrieb, keine echten Kunden, keine echte Beratung."),
  ).toBeVisible();
  await expect(page.getByText(/fiktiv/)).toBeVisible();
});
