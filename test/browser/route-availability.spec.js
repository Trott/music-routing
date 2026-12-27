const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

test("disables route choices only when both URL fields are absent or blank", async ({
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
  await expect(choice("Missing URLs")).toBeDisabled();
  await expect(choice("Blank URLs")).toBeDisabled();
  await expect(choice("Track URL")).toBeEnabled();
  await expect(choice("Track URL")).toHaveAttribute(
    "data-url",
    "https://example.com/track",
  );
  await expect(choice("Embed URL")).toBeEnabled();
  await expect(page.locator(".show-player")).toHaveCount(0);
  await expect(page.locator("#track-player")).toBeHidden();
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
});
