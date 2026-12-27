const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

// A diamond with multiple song choices on one connection. Keep this independent
// of the changing music dataset, but use the real HTML renderer and client code.
const credits = [
  ["ab", "A", "B"],
  ["ac", "A", "C"],
  ...Array.from({ length: 8 }, (_, i) => [`bd${i}`, "B", "D"]),
  ["cd", "C", "D"],
].flatMap(([track_id, ...people]) =>
  people.map((individual_id) => ({ track_id, individual_id })),
);
const individuals = ["A", "B", "C", "D"].map((_id) => ({
  _id,
  names: [`Musician ${_id}`],
}));
const tracks = [...new Set(credits.map((credit) => credit.track_id))].map(
  (_id) => ({
    _id,
    names: [`Song ${_id}`],
    artists: [{ names: ["Artist"] }],
    releases: [{ names: ["Release"] }],
    ...(_id === "bd0"
      ? {
          url: "https://example.com/watch?v=1&t=30",
          embedUrl: 'https://example.com/player?id=1&label="sample"',
        }
      : {}),
  }),
);
const html = renderRoutes(
  createRouteFinder(credits)("A", "D"),
  "A",
  "D",
  individuals,
  tracks,
);
const expectedEdges = [
  ["A", "B"],
  ["A", "C"],
  ["B", "D"],
  ["C", "D"],
];

async function expectAlignedArrows(page) {
  await expect(page.locator(".connection")).toHaveCount(expectedEdges.length);
  // Compare actual SVG endpoints in viewport coordinates to DOM geometry.
  // Each expected edge must have its own arrow; duplicate or missing arrows fail.
  await expect
    .poll(
      () =>
        page.evaluate((edges) => {
          const paths = [...document.querySelectorAll(".connection")];
          const used = new Set();
          for (const [from, to] of edges) {
            const source = document.querySelector(
              `[data-node="individual:${from}"]`,
            );
            const target = document.querySelector(
              `[data-node="individual:${to}"]`,
            );
            if (!source || !target) return false;
            const sourceCard = source.getBoundingClientRect();
            const targetCard = target.getBoundingClientRect();
            const sourceName = source
              .querySelector(".musician-name")
              .getBoundingClientRect();
            const targetName = target
              .querySelector(".musician-name")
              .getBoundingClientRect();
            const index = paths.findIndex((path, i) => {
              if (
                used.has(i) ||
                !path.getAttribute("d") ||
                path.getTotalLength() === 0
              )
                return false;
              const matrix = path.getScreenCTM();
              if (!matrix) return false;
              const start = path.getPointAtLength(0).matrixTransform(matrix);
              const end = path
                .getPointAtLength(path.getTotalLength())
                .matrixTransform(matrix);
              const marker = path.getAttribute("marker-end");
              return (
                marker === "url(#arrow)" &&
                document.querySelector("#arrow path") &&
                Math.abs(start.x - sourceCard.right) < 2 &&
                Math.abs(start.y - (sourceName.top + sourceName.height / 2)) <
                  2 &&
                Math.abs(end.x - targetCard.left) < 2 &&
                Math.abs(end.y - (targetName.top + targetName.height / 2)) < 2
              );
            });
            if (index === -1) return false;
            used.add(index);
          }
          const diagram = document.querySelector(".route-diagram");
          const svg = diagram.querySelector("svg");
          return (
            Number(svg.getAttribute("width")) === diagram.offsetWidth &&
            Number(svg.getAttribute("height")) === diagram.offsetHeight
          );
        }, expectedEdges),
      { message: "Every arrow should join its expected musician cards" },
    )
    .toBe(true);
}

const pathGeometry = (page) =>
  page
    .locator(".connection")
    .evaluateAll((paths) => paths.map((path) => path.getAttribute("d")));

test("draws all branches and keeps arrows aligned after song toggles and resizing", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      errors.push(`${response.status()} ${response.url()}`);
  });
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("/go?start=A&end=D");
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator("[data-node]")).toHaveCount(4);
  await expect(page.locator("details[open]")).toHaveCount(0);
  await expectAlignedArrows(page);
  const initialGeometry = await pathGeometry(page);

  const songs = page.locator('[data-node="individual:B"] details');
  await songs.locator("summary").click();
  await expect(songs).toHaveAttribute("open", "");
  await expect(songs.locator("li")).toHaveCount(8);
  await expect(songs.locator("li").first()).toBeVisible();
  await expect(
    songs.getByRole("link", { name: "Song bd0", exact: true }),
  ).toHaveAttribute("href", "https://example.com/watch?v=1&t=30");
  await expect(
    songs.getByRole("link", { name: "Song bd0", exact: true }),
  ).toHaveAttribute("target", "_blank");
  await expect(
    songs.getByRole("link", { name: "Song bd0", exact: true }),
  ).toHaveAttribute("rel", "noopener noreferrer");
  await expect(
    songs.locator("li").filter({ hasText: "Song bd1" }).locator("a"),
  ).toHaveCount(0);
  // Ensure the fixture actually moved cards, so stale initial paths cannot pass.
  await expect.poll(() => pathGeometry(page)).not.toEqual(initialGeometry);
  await expectAlignedArrows(page);

  const desktopWidth = await page
    .locator("svg.route-arrows")
    .getAttribute("width");
  await page.setViewportSize({ width: 375, height: 812 });
  await expect
    .poll(() => page.locator("svg.route-arrows").getAttribute("width"))
    .not.toBe(desktopWidth);
  await expectAlignedArrows(page);

  await songs.locator("summary").focus();
  await page.keyboard.press("Enter");
  await expect(songs).not.toHaveAttribute("open");
  await expectAlignedArrows(page);
  await page.locator(".route-scroll").evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    element.scrollTop = element.scrollHeight;
  });
  await expectAlignedArrows(page);
  expect(errors).toEqual([]);
});
