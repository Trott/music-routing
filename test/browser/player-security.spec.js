const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

const title = '<img src=x onerror="window.injected=true"> & "Song"';
const credits = ["A", "B"].map((individual_id) => ({
  individual_id,
  track_id: "song",
}));
const html = renderRoutes(
  createRouteFinder(credits)("A", "B"),
  "A",
  "B",
  ["A", "B"].map((_id) => ({ _id, names: [_id] })),
  [
    {
      _id: "song",
      names: [title],
      artists: [],
      releases: [],
      url: "https://example.com/track",
    },
  ],
);

test("fallback renders titles as text and accepts only absolute HTTP(S) URLs without credentials", async ({
  page,
}) => {
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("/go?start=A&end=B");
  await page.locator("summary").click();
  const button = page.locator(".show-player");
  const content = page.locator(".player-placeholder");
  for (const [url, accepted] of [
    ['https://example.com/?q="value"&t=20', true],
    ["http://example.com/song", true],
    ["javascript:window.injected=true", false],
    ["data:text/html,<script>window.injected=true</script>", false],
    ["//example.com/song", false],
    ["/relative", false],
    ["https://user:password@example.com/track", false],
    ["not a URL", false],
  ]) {
    await button.evaluate((element, value) => {
      element.dataset.url = value;
    }, url);
    await button.click();
    await expect(content).toHaveText(title);
    await expect(
      content.locator("img, script, iframe, audio, video"),
    ).toHaveCount(0);
    if (accepted) {
      await expect(content.locator("a")).toHaveAttribute(
        "href",
        new URL(url).href,
      );
      await expect(content.locator("a")).toHaveAttribute("target", "_blank");
      await expect(content.locator("a")).toHaveAttribute(
        "rel",
        "noopener noreferrer",
      );
    } else {
      await expect(content.locator("a")).toHaveCount(0);
    }
  }
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
});

test("closing with the button or Escape removes panel content and restores focus", async ({
  page,
}) => {
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("/go?start=A&end=B");
  await page.locator("summary").click();
  const button = page.locator(".show-player");
  const content = page.locator(".player-placeholder");
  for (const close of ["button", "Escape"]) {
    await button.click();
    // A local blank document exercises cleanup without accessing external media.
    const frame = await content.evaluateHandle((element) => {
      const iframe = document.createElement("iframe");
      iframe.srcdoc = "<p>Local test document</p>";
      element.replaceChildren(iframe);
      return iframe;
    });
    await expect(content.locator("iframe")).toHaveCount(1);
    if (close === "button") {
      await page.getByRole("button", { name: "Close player panel" }).click();
    } else {
      await page.locator("#player-track-title").focus();
      await page.keyboard.press("Escape");
    }
    await expect(page.locator("#track-player")).toBeHidden();
    await expect(content).toBeEmpty();
    expect(await frame.evaluate((element) => element.isConnected)).toBe(false);
    await expect(button).toHaveAttribute("aria-expanded", "false");
    await expect(button).toBeFocused();
    await frame.dispose();
  }
});
