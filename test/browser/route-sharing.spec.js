const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

const start = 'Start & "é" #/';
const middle = "Middle / one";
const other = 'Other "branch"';
const end = "End # musician";
const shared = 'shared<&"é#';
const base = `/go?${new URLSearchParams({ start, end })}`;

function fixture(changed = false) {
  const connections = [
    [shared, [start, middle, other]],
    ["alternative", [start, middle]],
    [changed ? "finish-new" : "finish", [middle, end]],
    ["other-finish", [other, end]],
  ];
  const credits = connections.flatMap(([track_id, people]) =>
    people.map((individual_id) => ({ individual_id, track_id })),
  );
  const tracks = connections.map(([_id]) => ({
    _id,
    names: [_id],
    artists: [],
    releases: [],
  }));
  const people = [start, middle, other, end].map((_id) => ({
    _id,
    names: [_id],
  }));
  return renderRoutes(
    createRouteFinder(credits)(start, end),
    start,
    end,
    people,
    tracks,
  );
}
async function serve(page, html = fixture()) {
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://127.0.0.1:18080") return route.abort();
    return url.pathname === "/go"
      ? route.fulfill({ contentType: "text/html", body: html })
      : route.continue();
  });
}
const radio = (page, id, to) =>
  page.locator(
    `.route-choice input[data-track-id=${JSON.stringify(id)}][data-to=${JSON.stringify(`individual:${to}`)}]`,
  );
async function choose(page, id, to) {
  await radio(page, id, to).check();
  await page.getByRole("button", { name: "Keep empty slot" }).click();
}
function saved(steps, v = 1) {
  return new URLSearchParams({
    playlist: JSON.stringify({ v, steps }),
  }).toString();
}
const firstStep = [shared, start, middle];
const secondStep = ["finish", middle, end];

test("share link restores exact choices in a fresh browser context and stays current after edits", async ({
  page,
  browser,
}) => {
  await serve(page);
  await page.goto(base);
  await page.locator(".song-details summary").first().click();
  await choose(page, shared, middle);
  await choose(page, "finish", end);
  const link = page.url();
  await expect(
    page.locator(".copy-route-link, .route-share-field"),
  ).toHaveCount(0);
  expect(
    JSON.parse(
      new URLSearchParams(new URL(link).hash.slice(1)).get("playlist"),
    ),
  ).toEqual({ v: 1, steps: [firstStep, secondStep] });
  const context = await browser.newContext();
  try {
    const recipient = await context.newPage();
    await serve(recipient);
    await recipient.goto(link);
    await expect(radio(recipient, shared, middle)).toBeChecked();
    await expect(radio(recipient, "finish", end)).toBeChecked();
    await expect(recipient.locator(".player-items > li")).toHaveCount(2);
    await expect(recipient.locator(".route-selection-status")).toContainText(
      "Route complete",
    );
    await expect(
      recipient.locator("#missing-embed-dialog"),
    ).not.toHaveAttribute("open");
    await expect(recipient.locator(".route-layer")).toHaveCount(3);
    await recipient.setViewportSize({ width: 375, height: 812 });
    expect(
      await recipient.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await recipient.reload();
    await expect(radio(recipient, "finish", end)).toBeChecked();
    await expect(recipient.locator(".player-items > li")).toHaveCount(2);
  } finally {
    await context.close();
  }

  await radio(page, shared, other).check();
  await expect(page.locator("#missing-embed-dialog")).toBeVisible();
  expect(page.url()).toBe(link);
  await page.getByRole("button", { name: "Choose another track" }).click();
  expect(page.url()).toBe(link);
  await choose(page, "alternative", middle);
  expect(page.url()).not.toBe(link);
  await expect(radio(page, "finish", end)).toBeChecked();
  await page.getByRole("button", { name: "Clear selections" }).click();
  expect(
    new URLSearchParams(new URL(page.url()).hash.slice(1)).has("playlist"),
  ).toBe(false);
  await expect(
    page.locator(".copy-route-link, .route-share-field"),
  ).toHaveCount(0);
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
});

test("restores partial routes, handles changed data, and reacts to hash navigation", async ({
  page,
}) => {
  await serve(page, fixture(true));
  await page.goto(`${base}#${saved([firstStep, secondStep])}`);
  await expect(radio(page, shared, middle)).toBeChecked();
  await expect(page.locator(".player-items > li")).toHaveCount(1);
  await expect(page.locator(".route-restore-status")).toContainText(
    "Some saved choices are no longer available",
  );
  await expect(radio(page, "finish-new", end)).toBeEnabled();
  const partial = page.url();
  expect(
    JSON.parse(
      new URLSearchParams(new URL(partial).hash.slice(1)).get("playlist"),
    ).steps,
  ).toEqual([firstStep]);
  await page.reload();
  await expect(radio(page, shared, middle)).toBeChecked();
  await expect(page.locator(".route-restore-status")).toBeEmpty();
  await page.evaluate(
    (fragment) => {
      window.location.hash = fragment;
    },
    saved([
      [shared, start, other],
      ["other-finish", other, end],
    ]),
  );
  await expect(radio(page, "other-finish", end)).toBeChecked();
  await expect(radio(page, shared, middle)).not.toBeChecked();
});

test("rejects malformed saved routes and refuses disconnected or injected choices", async ({
  page,
}) => {
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await serve(page);
  for (const fragment of [
    new URLSearchParams({ playlist: "not-json" }).toString(),
    saved([firstStep], 2),
    saved([[1, start, middle]]),
    saved([["<img src=x onerror=alert(1)>", start, middle]]),
    saved([firstStep, ["other-finish", other, end]]),
  ]) {
    await page.goto(`${base}#${fragment}`);
    await expect(page.locator(".route-restore-status")).not.toBeEmpty();
    await expect(page.locator(".route-choice input:checked")).toHaveCount(
      fragment === saved([firstStep, ["other-finish", other, end]]) ? 1 : 0,
    );
    await expect(page.locator("iframe, audio, video, img[src=x]")).toHaveCount(
      0,
    );
    await expect(page.locator("#missing-embed-dialog")).not.toHaveAttribute(
      "open",
    );
  }
  expect(errors).toEqual([]);
});
