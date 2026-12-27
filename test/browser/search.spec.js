const { test, expect } = require("@playwright/test");

test("distinguishes namesakes with optional disambiguation and selects the right ID", async ({
  page,
}) => {
  await page.route("**/musicians.json", (route) =>
    route.fulfill({
      json: [
        {
          id: "reed-player",
          names: ["Modesto Briseno"],
          disambiguation: "Reed player with Chamber Jazz Sextet (1938–1965)",
        },
        {
          id: "trumpeter",
          names: ["Modesto Briseno"],
          disambiguation: "Trumpeter with Dawan Muhammad <not HTML>",
        },
        { id: "other", names: ["Another Musician"] },
      ],
    }),
  );
  await page.goto("/");
  const input = page.locator("#start");
  await expect(input).toHaveAttribute("role", "combobox");
  await input.fill("Modes");
  const options = page.locator("#start-suggestions [role=option]");
  await expect(options).toHaveCount(2);
  await expect(options.nth(0).locator("small")).toHaveText(
    "Reed player with Chamber Jazz Sextet (1938–1965)",
  );
  await expect(options.nth(1).locator("small")).toHaveText(
    "Trumpeter with Dawan Muhammad <not HTML>",
  );
  await expect(options.nth(1).locator("small > *")).toHaveCount(0);
  await options.nth(1).click();
  await expect(input).toHaveValue("Modesto Briseno");
  await expect(page.locator('input[type="hidden"][name=start]')).toHaveValue(
    "trumpeter",
  );

  await input.fill("Modes");
  await input.press("ArrowDown");
  await input.press("Enter");
  await expect(page.locator('input[type="hidden"][name=start]')).toHaveValue(
    "reed-player",
  );

  await input.fill("Another");
  await expect(options).toHaveCount(1);
  await expect(options).toHaveText("Another Musician");
  await expect(options.locator("small")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  await input.fill("Modes");
  await expect(options).toHaveCount(2);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await options.first().click();
  await page.locator("#end").fill("Another");
  await page.locator("#end-suggestions [role=option]").click();
  await expect(input).not.toHaveAttribute("name");
  await expect(page.locator("#end")).not.toHaveAttribute("name");
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: "Submitted" }),
  );
  await page.getByRole("button", { name: "Find route" }).click();
  await page.waitForURL("**/go?**");
  expect([...new URL(page.url()).searchParams.entries()]).toEqual([
    ["start", "reed-player"],
    ["end", "other"],
  ]);
});
