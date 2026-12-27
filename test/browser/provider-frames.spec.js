const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

test.use({ serviceWorkers: "block" });

function fixture(connections) {
  const credits = connections.flatMap(([id, from, to]) =>
    [from, to].map((individual_id) => ({ individual_id, track_id: id })),
  );
  const people = [
    ...new Set(connections.flatMap(([, from, to]) => [from, to])),
  ].map((_id) => ({ _id, names: [_id] }));
  const tracks = connections.map(([_id, , , embedUrl]) => ({
    _id,
    names: [`Fixture ${_id}`],
    artists: [],
    releases: [],
    embedUrl,
    url: "https://example.invalid/recording",
  }));
  return renderRoutes(
    createRouteFinder(credits)("A", "C"),
    "A",
    "C",
    people,
    tracks,
  );
}

async function intercept(context, html, providerUrls = []) {
  const requests = [];
  const blocked = [];
  // All non-local traffic is fulfilled or aborted before it can reach a service.
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === "http://127.0.0.1:18080") {
      return url.pathname === "/go"
        ? route.fulfill({ contentType: "text/html", body: html })
        : route.continue();
    }
    if (providerUrls.includes(url.href)) {
      requests.push(url.href);
      return route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><title>Local fixture</title><p id="state">initial</p>',
      });
    }
    blocked.push(url.href);
    return route.abort();
  });
  return { requests, blocked };
}

const choice = (page, id) =>
  page.locator(`.route-choice input[data-track-id="${id}"]`);
const player = (page, id) =>
  page.locator(`.player-items > li[data-track-id="${id}"] iframe`);

async function loadedFrame(locator) {
  await expect(locator).toHaveCount(1);
  await locator.scrollIntoViewIfNeeded();
  const element = await locator.elementHandle();
  const frame = await element.contentFrame();
  await expect(frame.locator("#state")).toHaveText("initial");
  return { element, frame };
}

for (const [provider, base] of [
  ["Bandcamp", "https://bandcamp.com/EmbeddedPlayer/"],
  ["Spotify", "https://open.spotify.com/embed/track/"],
]) {
  test(`${provider} frames are created, retained, cleared, and recreated using local responses`, async ({
    page,
    context,
  }) => {
    // These synthetic identifiers deliberately do not identify real recordings.
    const urls = ["first", "alternative", "second"].map(
      (id) => `${base}local-test-${id}`,
    );
    const html = fixture([
      ["first", "A", "B", urls[0]],
      ["alternative", "A", "B", urls[1]],
      ["second", "B", "C", urls[2]],
    ]);
    const { requests, blocked } = await intercept(context, html, urls);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("/go?start=A&end=C");
    await page.locator('[data-node="individual:A"] summary').click();
    await choice(page, "first").check();
    await expect(player(page, "first")).toHaveAttribute("src", urls[0]);
    await expect(player(page, "first")).toHaveAttribute(
      "title",
      "1. Fixture first",
    );
    const first = await loadedFrame(player(page, "first"));
    await first.frame.locator("#state").evaluate((element) => {
      element.textContent = "first state";
    });

    await choice(page, "second").check();
    await expect(player(page, "second")).toHaveAttribute("src", urls[2]);
    const second = await loadedFrame(player(page, "second"));
    await second.frame.locator("#state").evaluate((element) => {
      element.textContent = "second state";
    });
    expect(await first.element.evaluate((element) => element.isConnected)).toBe(
      true,
    );
    await expect(first.frame.locator("#state")).toHaveText("first state");
    expect(requests.filter((url) => url === urls[0])).toHaveLength(1);

    await choice(page, "alternative").check();
    expect(await first.element.evaluate((element) => element.isConnected)).toBe(
      false,
    );
    expect(
      await second.element.evaluate((element) => element.isConnected),
    ).toBe(true);
    await expect(second.frame.locator("#state")).toHaveText("second state");
    expect(requests.filter((url) => url === urls[2])).toHaveLength(1);
    const alternative = await loadedFrame(player(page, "alternative"));
    await page.getByRole("button", { name: "Clear selections" }).click();
    await expect(page.locator(".player-items iframe")).toHaveCount(0);
    expect(
      await second.element.evaluate((element) => element.isConnected),
    ).toBe(false);
    expect(
      await alternative.element.evaluate((element) => element.isConnected),
    ).toBe(false);

    await choice(page, "alternative").check();
    await choice(page, "second").check();
    const reopenedAlternative = await loadedFrame(player(page, "alternative"));
    const reopenedSecond = await loadedFrame(player(page, "second"));
    expect(requests.filter((url) => url === urls[1])).toHaveLength(2);
    expect(requests.filter((url) => url === urls[2])).toHaveLength(2);
    await page.getByRole("button", { name: "Clear selections" }).click();
    await expect(page.locator(".player-items iframe")).toHaveCount(0);
    expect(
      await reopenedAlternative.element.evaluate(
        (element) => element.isConnected,
      ),
    ).toBe(false);
    expect(
      await reopenedSecond.element.evaluate((element) => element.isConnected),
    ).toBe(false);
    await expect(page.locator("#track-player")).toBeHidden();
    expect(blocked).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("rejects lookalike hosts and invalid embed URLs without making provider requests", async ({
  page,
  context,
}) => {
  const invalid = [
    "https://evilbandcamp.com/player",
    "https://bandcamp.com.evil.invalid/player",
    "https://open.spotify.com.evil.invalid/player",
    "https://evilopen.spotify.com/player",
    "http://bandcamp.com/player",
    "https://user:pass@bandcamp.com/player",
    "javascript:alert(1)",
    "not a URL",
  ];
  const connections = invalid.map((url, i) => [`invalid${i}`, "A", "B", url]);
  connections.push(["finish", "B", "C", ""]);
  const { requests, blocked } = await intercept(context, fixture(connections));
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/go?start=A&end=C");
  await page.locator('[data-node="individual:A"] summary').click();
  for (let i = 0; i < invalid.length; i++) {
    await choice(page, `invalid${i}`).check();
    await page.getByRole("button", { name: "Keep empty slot" }).click();
    await expect(page.locator(".player-items iframe")).toHaveCount(0);
    await expect(page.locator(".player-items .player-placeholder")).toHaveText(
      "No player loaded.",
    );
  }
  expect(requests).toEqual([]);
  expect(blocked).toEqual([]);
  expect(errors).toEqual([]);
});
