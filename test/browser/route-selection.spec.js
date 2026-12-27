const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

const songs = {
  shared: ["A", "B", "C"],
  alternative: ["A", "B"],
  unlinked: ["A", "B"],
  bd: ["B", "D"],
  be: ["B", "E"],
  ce: ["C", "E"],
  df: ["D", "F"],
  ef: ["E", "F"],
};
const credits = Object.entries(songs).flatMap(([track_id, people]) =>
  people.map((individual_id) => ({ individual_id, track_id })),
);
const people = ["A", "B", "C", "D", "E", "F"].map((_id) => ({
  _id,
  names: [_id],
}));
function fixture(unavailableFinish = false) {
  const tracks = Object.keys(songs).map((_id) => ({
    _id,
    names: [_id === "alternative" ? "Alternative <song>" : _id],
    artists: [{ names: ["Artist"] }],
    releases: [{ names: ["Release"] }],
    ...(_id === "unlinked" || (unavailableFinish && ["df", "ef"].includes(_id))
      ? {}
      : { url: `https://example.com/${_id}` }),
  }));
  return renderRoutes(
    createRouteFinder(credits)("A", "F"),
    "A",
    "F",
    people,
    tracks,
  );
}
const radio = (page, track, from, to) =>
  page.locator(
    `.route-choice input[data-track-id="${track}"][data-from="individual:${from}"][data-to="individual:${to}"]`,
  );

async function selectTrack(page, input) {
  await input.check();
  const dialog = page.locator("#missing-embed-dialog");
  if (await dialog.isVisible())
    await dialog.getByRole("button", { name: "Keep empty slot" }).click();
}

async function open(page, html = fixture()) {
  await page.route("**/go?*", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("/go?start=A&end=F");
  await expect(page.locator("#selected-route")).toBeVisible();
  await page.locator('[data-node="individual:A"] summary').click();
}

test("selects one connected song per step and preserves only compatible later choices", async ({
  page,
}) => {
  const external = [];
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:18080")
      external.push(request.url());
  });
  await page.addInitScript(() => {
    document.addEventListener("route-selection-change", (event) => {
      window.routeState = event.detail;
    });
  });
  await open(page);
  const list = page.locator(".selected-route-list > li");
  await expect(list).toHaveCount(0);
  await expect(radio(page, "shared", "A", "B")).toBeEnabled();
  await expect(radio(page, "shared", "A", "C")).toBeEnabled();
  await expect(radio(page, "unlinked", "A", "B")).toBeEnabled();
  await expect(radio(page, "bd", "B", "D")).toBeDisabled();
  await expect(radio(page, "df", "D", "F")).toBeDisabled();
  await radio(page, "shared", "A", "B").focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: "Keep empty slot" }).click();
  await expect(radio(page, "shared", "A", "B")).toBeChecked();
  await expect(radio(page, "bd", "B", "D")).toBeEnabled();
  await expect(radio(page, "ce", "C", "E")).toBeDisabled();
  await selectTrack(page, radio(page, "bd", "B", "D"));
  await expect(radio(page, "df", "D", "F")).toBeEnabled();
  await expect(radio(page, "ef", "E", "F")).toBeDisabled();
  await selectTrack(page, radio(page, "df", "D", "F"));
  await expect(list).toHaveCount(3);
  await expect(page.locator(".route-selection-status")).toHaveText(
    "Route complete: 3 songs selected.",
  );
  expect(
    await page.evaluate(() =>
      window.routeState.tracks.map((track) => track.trackId),
    ),
  ).toEqual(["shared", "bd", "df"]);
  expect(await page.evaluate(() => window.routeState.complete)).toBe(true);
  await expect(list.locator("i")).toHaveCount(3);

  await selectTrack(page, radio(page, "alternative", "A", "B"));
  await expect(list).toHaveCount(3);
  await expect(list.first()).toContainText("Alternative <song>");
  await expect(list.locator("song")).toHaveCount(0);
  await expect(radio(page, "bd", "B", "D")).toBeChecked();
  await selectTrack(page, radio(page, "shared", "A", "C"));
  await expect(list).toHaveCount(1);
  await expect(radio(page, "bd", "B", "D")).not.toBeChecked();
  await expect(radio(page, "bd", "B", "D")).toBeDisabled();
  await expect(radio(page, "ce", "C", "E")).toBeEnabled();
  await expect(radio(page, "df", "D", "F")).toBeDisabled();
  await selectTrack(page, radio(page, "ce", "C", "E"));
  await selectTrack(page, radio(page, "ef", "E", "F"));
  expect(
    await page.evaluate(() =>
      window.routeState.tracks.map((track) => [track.from, track.to]),
    ),
  ).toEqual([
    ["A", "C"],
    ["C", "E"],
    ["E", "F"],
  ]);
  await expect(page.locator(".show-player")).toHaveCount(0);
  await expect(page.locator("#track-player")).toBeVisible();
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Clear selections" }).click();
  await expect(list).toHaveCount(0);
  await expect(page.locator(".route-choice input:checked")).toHaveCount(0);
  await expect(radio(page, "ce", "C", "E")).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Clear selections" }),
  ).toBeDisabled();
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test("allows completing a route with a confirmed empty final slot", async ({
  page,
}) => {
  await open(page, fixture(true));
  await selectTrack(page, radio(page, "shared", "A", "B"));
  await selectTrack(page, radio(page, "bd", "B", "D"));
  await expect(radio(page, "df", "D", "F")).toBeEnabled();
  await selectTrack(page, radio(page, "df", "D", "F"));
  await expect(page.locator(".route-selection-status")).toContainText(
    "Route complete",
  );
  await expect(
    page.locator(".player-items > li").last().locator(".player-placeholder"),
  ).toHaveText("No player loaded.");
});

test("player panel follows radio events, closes, reopens, and clears without loading media", async ({
  page,
}) => {
  const external = [];
  const errors = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:18080")
      external.push(request.url());
  });
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page);
  const panel = page.locator("#track-player");
  const items = panel.locator(".player-items > li");
  const reopen = page.getByRole("button", { name: "Show selected tracks" });
  await expect(panel).toBeHidden();
  await expect(reopen).toBeDisabled();
  await selectTrack(page, radio(page, "shared", "A", "B"));
  await expect(panel).toBeVisible();
  await expect(items).toHaveCount(1);
  await expect(items.first()).toHaveAttribute("data-track-id", "shared");
  await expect(items.first().getByRole("link")).toHaveAttribute(
    "href",
    "https://example.com/shared",
  );
  await expect(items.first().getByRole("link")).toHaveAttribute(
    "rel",
    "noopener noreferrer",
  );
  await selectTrack(page, radio(page, "bd", "B", "D"));
  await expect(items).toHaveCount(2);
  const bounds = await items.evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { x: box.x, y: box.y };
    }),
  );
  expect(bounds[1].x).toBeGreaterThan(bounds[0].x);
  expect(bounds[1].y).toBe(bounds[0].y);
  await selectTrack(page, radio(page, "df", "D", "F"));
  await expect(items).toHaveCount(3);
  await expect(panel.locator(".player-status")).toContainText("Route complete");
  // Simulate local content in a slot to verify cleanup, without external requests.
  const removed = await items
    .first()
    .locator(".player-placeholder")
    .evaluateHandle((element) => {
      const child = document.createElement("span");
      child.textContent = "Local fixture";
      element.append(child);
      return child;
    });
  await panel.getByRole("button", { name: "Close player panel" }).click();
  await expect(panel).toBeHidden();
  await expect(items).toHaveCount(0);
  expect(await removed.evaluate((element) => element.isConnected)).toBe(false);
  await expect(radio(page, "df", "D", "F")).toBeChecked();
  await reopen.click();
  await expect(panel).toBeVisible();
  await expect(items).toHaveCount(3);
  await expect(panel.locator("#track-player-heading")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(items).toHaveCount(0);
  await reopen.click();
  await selectTrack(page, radio(page, "shared", "A", "C"));
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText("A → C");
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Clear selections" }).click();
  await expect(panel).toBeHidden();
  await expect(items).toHaveCount(0);
  await expect(reopen).toBeDisabled();
  await expect(page.locator("iframe, audio, video, embed, object")).toHaveCount(
    0,
  );
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});

test("keeps unchanged local frame state across additions and compatible replacements", async ({
  page,
}) => {
  const external = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:18080")
      external.push(request.url());
  });
  await open(page);
  await selectTrack(page, radio(page, "shared", "A", "B"));
  const items = page.locator(".player-items > li");
  const firstCard = await items.first().elementHandle();
  const frame = await items
    .first()
    .locator(".player-placeholder")
    .evaluateHandle((element) => {
      const frame = document.createElement("iframe");
      frame.srcdoc = '<p id="state">initial</p>';
      element.replaceChildren(frame);
      return frame;
    });
  await expect
    .poll(() =>
      frame.evaluate(
        (element) =>
          element.contentDocument?.getElementById("state")?.textContent,
      ),
    )
    .toBe("initial");
  await frame.evaluate((element) => {
    element.contentDocument.getElementById("state").textContent =
      "preserved state";
  });
  await selectTrack(page, radio(page, "bd", "B", "D"));
  expect(await firstCard.evaluate((element) => element.isConnected)).toBe(true);
  expect(
    await frame.evaluate(
      (element) => element.contentDocument.getElementById("state").textContent,
    ),
  ).toBe("preserved state");
  await selectTrack(page, radio(page, "df", "D", "F"));
  const secondCard = await items.nth(1).elementHandle();
  const thirdCard = await items.nth(2).elementHandle();
  await expect(items).toHaveCount(3);
  await selectTrack(page, radio(page, "alternative", "A", "B"));
  expect(await firstCard.evaluate((element) => element.isConnected)).toBe(
    false,
  );
  expect(await frame.evaluate((element) => element.isConnected)).toBe(false);
  expect(await secondCard.evaluate((element) => element.isConnected)).toBe(
    true,
  );
  expect(await thirdCard.evaluate((element) => element.isConnected)).toBe(true);
  await selectTrack(page, radio(page, "shared", "A", "C"));
  await expect(items).toHaveCount(1);
  expect(await secondCard.evaluate((element) => element.isConnected)).toBe(
    false,
  );
  expect(await thirdCard.evaluate((element) => element.isConnected)).toBe(
    false,
  );
  expect(external).toEqual([]);
});

test("local frames fit player cards at desktop and mobile sizes", async ({
  page,
}) => {
  await open(page);
  await selectTrack(page, radio(page, "shared", "A", "B"));
  const slot = page.locator(".player-placeholder").first();
  await slot.evaluate((element) => {
    const frame = document.createElement("iframe");
    frame.srcdoc = "<p>Local test content</p>";
    element.replaceChildren(frame);
  });
  for (const viewport of [
    { width: 1440, height: 1000 },
    { width: 375, height: 812 },
  ]) {
    await page.setViewportSize(viewport);
    const geometry = await slot.evaluate((element) => {
      const frame = element.querySelector("iframe").getBoundingClientRect();
      const parent = element.getBoundingClientRect();
      return {
        left: frame.left - parent.left,
        right: parent.right - frame.right,
      };
    });
    expect(geometry.left).toBeGreaterThanOrEqual(0);
    expect(geometry.right).toBeGreaterThanOrEqual(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});

test("clearing opens the starting song list and focuses the first enabled radio", async ({
  page,
}) => {
  await open(page);
  await selectTrack(page, radio(page, "shared", "A", "B"));
  const start = page.locator('[data-node="individual:A"] details');
  await start.locator("summary").click();
  await expect(start).not.toHaveAttribute("open");
  const clear = page.getByRole("button", { name: "Clear selections" });
  await clear.focus();
  await page.keyboard.press("Enter");
  await expect(clear).toBeDisabled();
  await expect(start).toHaveAttribute("open", "");
  await expect(
    page.locator(".route-choice input:not(:disabled)").first(),
  ).toBeFocused();
  await expect(page.locator(".route-choice input:checked")).toHaveCount(0);
});

test("clearing focuses the diagram when no enabled radio remains", async ({
  page,
}) => {
  await open(page);
  await selectTrack(page, radio(page, "shared", "A", "B"));
  // Simulate graph connectivity changing after a selection has been made.
  await page
    .locator('.route-choice input[data-step="0"]')
    .evaluateAll((inputs) => {
      for (const input of inputs) {
        input.dataset.from = "individual:unavailable";
      }
    });
  const clear = page.getByRole("button", { name: "Clear selections" });
  await clear.focus();
  await page.keyboard.press("Enter");
  await expect(clear).toBeDisabled();
  await expect(page.locator(".route-choice input:not(:disabled)")).toHaveCount(
    0,
  );
  await expect(page.locator(".route-scroll")).toBeFocused();
});

test("missing-embed confirmation supports keep, choose another, Escape, and rollback", async ({
  page,
}) => {
  const external = [];
  page.on("request", (request) => {
    if (new URL(request.url()).origin !== "http://127.0.0.1:18080")
      external.push(request.url());
  });
  await page.addInitScript(() => {
    window.selectionEvents = 0;
    document.addEventListener("route-selection-change", () => {
      window.selectionEvents++;
    });
  });
  await open(page);
  const dialog = page.getByRole("dialog", {
    name: "No embedded player available",
  });
  const missing = radio(page, "unlinked", "A", "B");
  await expect(missing).toBeEnabled();
  await missing.check();
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".missing-embed-title")).toHaveText("unlinked");
  await expect(page.locator(".player-items > li")).toHaveCount(0);
  await expect(radio(page, "bd", "B", "D")).toBeDisabled();
  await dialog.getByRole("button", { name: "Choose another track" }).click();
  await expect(dialog).toBeHidden();
  await expect(missing).not.toBeChecked();
  await expect(missing).toBeFocused();
  await expect(page.locator(".player-items > li")).toHaveCount(0);

  await missing.check();
  await dialog.getByRole("button", { name: "Keep empty slot" }).click();
  await expect(page.locator(".player-items > li")).toHaveCount(1);
  await expect(page.locator(".player-placeholder")).toHaveText(
    "No player loaded.",
  );
  await expect(radio(page, "bd", "B", "D")).toBeEnabled();
  await selectTrack(page, radio(page, "bd", "B", "D"));
  await selectTrack(page, radio(page, "df", "D", "F"));
  const firstCard = await page
    .locator(".player-items > li")
    .first()
    .elementHandle();
  const events = await page.evaluate(() => window.selectionEvents);
  const alternateBranch = radio(page, "shared", "A", "C");
  await alternateBranch.check();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(missing).toBeChecked();
  await expect(radio(page, "bd", "B", "D")).toBeChecked();
  await expect(page.locator(".player-items > li")).toHaveCount(3);
  expect(await firstCard.evaluate((element) => element.isConnected)).toBe(true);
  expect(await page.evaluate(() => window.selectionEvents)).toBe(events);

  await alternateBranch.check();
  await dialog.getByRole("button", { name: "Keep empty slot" }).click();
  await expect(page.locator(".player-items > li")).toHaveCount(1);
  await expect(radio(page, "ce", "C", "E")).toBeEnabled();
  await expect(radio(page, "bd", "B", "D")).toBeDisabled();
  await radio(page, "alternative", "A", "B").check();
  await expect(dialog.locator(".missing-embed-title")).toHaveText(
    "Alternative <song>",
  );
  await expect(dialog.locator("song")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  const bounds = await dialog.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(375);
  await dialog.getByRole("button", { name: "Choose another track" }).click();
  await expect(page.locator("iframe, audio, video")).toHaveCount(0);
  expect(external).toEqual([]);
});
