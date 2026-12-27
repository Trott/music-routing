const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

test("allows unlinked route choices while keeping external links HTTPS-only", async ({
  page,
}) => {
  const tracks = [
    { _id: "missing", names: ["Missing URLs"] },
    { _id: "blank", names: ["Blank URLs"], url: " ", embedUrl: " " },
    { _id: "link", names: ["Track URL"], url: "https://example.com/track" },
    {
      _id: "embed",
      names: ["Embed URL"],
      embedUrl: "https://example.com/player",
    },
    { _id: "http", names: ["Insecure track"], url: "http://example.com/track" },
    {
      _id: "http-embed",
      names: ["Insecure embed"],
      embedUrl: "http://example.com/player",
    },
    { _id: "invalid", names: ["Invalid link"], url: "javascript:alert(1)" },
    {
      _id: "credentials",
      names: ["Credentials"],
      url: "https://user:pass@example.com/track",
    },
    { _id: "relative", names: ["Relative link"], url: "/track" },
    {
      _id: "fallback",
      names: ["Secure fallback"],
      url: "http://example.com/track",
      embedUrl: "https://example.com/player",
    },
  ].map((track) => ({ artists: [], releases: [], ...track }));
  const credits = tracks.flatMap((track) =>
    ["A", "B"].map((individual_id) => ({ individual_id, track_id: track._id })),
  );
  const html = renderRoutes(
    createRouteFinder(credits)("A", "B"),
    "A",
    "B",
    ["A", "B"].map((_id) => ({ _id, names: [_id] })),
    tracks,
  );
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("/go?start=A&end=B");
  await page.locator("summary").click();
  const choice = (name) =>
    page
      .locator(".connecting-songs li")
      .filter({ has: page.locator("strong", { hasText: name }) })
      .getByRole("radio");
  await expect(choice("Missing URLs")).toBeEnabled();
  await expect(choice("Blank URLs")).toBeEnabled();
  await expect(choice("Track URL")).toBeEnabled();
  await expect(choice("Track URL")).toHaveAttribute(
    "data-url",
    "https://example.com/track",
  );
  await expect(choice("Embed URL")).toBeEnabled();
  for (const name of [
    "Insecure track",
    "Insecure embed",
    "Invalid link",
    "Credentials",
    "Relative link",
  ]) {
    await expect(choice(name)).toBeEnabled();
    await expect(
      page
        .locator(".connecting-songs li")
        .filter({ has: page.locator("strong", { hasText: name }) })
        .locator("strong a"),
    ).toHaveCount(0);
  }
  await expect(choice("Secure fallback")).toBeEnabled();
  await expect(page.locator(".show-player")).toHaveCount(0);
  await expect(page.locator("#track-player")).toBeHidden();
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
  await choice("Secure fallback").check();
  await page.getByRole("button", { name: "Keep empty slot" }).click();
  const selectedLink = page.locator(".player-items a");
  await expect(selectedLink).toHaveAttribute(
    "href",
    "https://example.com/player",
  );
  await expect(selectedLink).toHaveAttribute("target", "_blank");
  await expect(selectedLink).toHaveAttribute("rel", "noopener noreferrer");
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
});
