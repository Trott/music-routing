const { test, expect } = require("@playwright/test");
const { createRouteFinder } = require("../../lib/route-graph");
const { renderRoutes } = require("../../lib/render-routes");

const credits = [
  ["mp3", "A", "B"],
  ["other", "A", "B"],
  ["finish", "B", "C"],
].flatMap(([track_id, ...people]) =>
  people.map((individual_id) => ({ individual_id, track_id })),
);
const tracks = [
  {
    _id: "mp3",
    names: ["Local test audio"],
    url: "https://example.invalid/test.MP3?download=1",
  },
  {
    _id: "other",
    names: ["Other track"],
    url: "https://example.invalid/other.mp3",
  },
  { _id: "finish", names: ["Finish"], url: "https://example.invalid/track" },
].map((track) => ({ artists: [], releases: [], ...track }));
const html = renderRoutes(
  createRouteFinder(credits)("A", "C"),
  "A",
  "C",
  ["A", "B", "C"].map((_id) => ({ _id, names: [_id] })),
  tracks,
);

async function choose(page, id) {
  await page.locator(`.route-choice input[data-track-id="${id}"]`).check();
  const dialog = page.locator("#missing-embed-dialog");
  if (id === "finish") {
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Keep empty slot" }).click();
  } else {
    await expect(dialog).toBeHidden();
  }
}

function silentAudio() {
  // A locally generated silent WAV; no recordings are fetched by this test.
  const samples = 8000 * 10;
  const bytes = Buffer.alloc(44 + samples * 2);
  bytes.write("RIFF");
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write("WAVEfmt ", 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(8000, 24);
  bytes.writeUInt32LE(16000, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write("data", 36);
  bytes.writeUInt32LE(samples * 2, 40);
  return bytes;
}

async function silentPlayback(audio) {
  await audio.evaluate(async (element) => {
    await element.play();
  });
}

test("MP3 selections skip confirmation and locally fulfilled audio cleans up on switch, close and clear", async ({
  page,
}) => {
  const external = [];
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (tracks.slice(0, 2).some((track) => track.url === url.href)) {
      return route.fulfill({ contentType: "audio/wav", body: silentAudio() });
    }
    if (url.origin !== "http://127.0.0.1:18080") {
      external.push(url.href);
      return route.abort();
    }
    return url.pathname === "/go"
      ? route.fulfill({ contentType: "text/html", body: html })
      : route.continue();
  });
  await page.goto("/go?start=A&end=C");
  await page.locator('[data-node="individual:A"] summary').click();
  await choose(page, "mp3");
  const audio = page.locator("audio");
  await expect(audio).toHaveCount(1);
  await expect(audio).toHaveAttribute("controls", "");
  await expect(audio).toHaveAttribute("preload", "none");
  await expect(audio).toHaveAttribute("src", tracks[0].url);
  await expect(audio.locator("source")).toHaveCount(0);
  await expect(audio).toHaveAttribute("aria-label", "Local test audio");
  await expect(page.locator(".player-items a")).toHaveAttribute(
    "href",
    tracks[0].url,
  );
  await silentPlayback(audio);
  const first = await audio.elementHandle();
  await choose(page, "finish");
  expect(
    await first.evaluate((element) => element.isConnected && !element.paused),
  ).toBe(true);
  await choose(page, "other");
  expect(
    await first.evaluate(
      (element) =>
        !element.isConnected && element.paused && !element.hasAttribute("src"),
    ),
  ).toBe(true);
  await expect(audio).toHaveAttribute("src", tracks[1].url);
  await silentPlayback(audio);
  const second = await audio.elementHandle();
  await page.getByRole("button", { name: "Close player panel" }).click();
  expect(
    await second.evaluate(
      (element) =>
        !element.isConnected && element.paused && !element.hasAttribute("src"),
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Show selected tracks" }).click();
  await expect(audio).toHaveAttribute("src", tracks[1].url);
  await audio.evaluate((element) => element.dispatchEvent(new Event("error")));
  await expect(page.locator(".player-placeholder").first()).toContainText(
    "Audio could not be loaded",
  );
  await silentPlayback(audio);
  const third = await audio.elementHandle();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("button", { name: "Clear selections" }).click();
  expect(
    await third.evaluate(
      (element) =>
        !element.isConnected && element.paused && !element.hasAttribute("src"),
    ),
  ).toBe(true);
  await expect(audio).toHaveCount(0);
  expect(external).toEqual([]);
});
