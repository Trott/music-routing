const { test, expect } = require("@playwright/test");

test("accepts exact musician IDs in start and end", async ({ request }) => {
  const response = await request.get("/go", {
    params: { start: "Elvis Presley", end: "Scotty Moore" },
  });
  expect(response.ok()).toBe(true);
  expect(await response.text()).toContain('class="route-diagram"');
});

test("rejects partial names, different casing, aliases, and unknown IDs", async ({
  request,
}) => {
  for (const start of [
    "Elvis",
    "elvis presley",
    "Sid Luscious",
    "unknown-musician",
  ]) {
    const response = await request.get("/go", {
      params: { start, end: "Scotty Moore" },
    });
    const body = await response.text();
    expect(body).toContain("Could not find");
    expect(body).not.toContain('class="route-diagram"');
  }
  const response = await request.get("/go", {
    params: { start: "Elvis Presley", end: "Scotty" },
  });
  expect(await response.text()).toContain("Could not find");
});

test("uses only start and end, ignoring obsolete ID parameters", async ({
  request,
}) => {
  const response = await request.get("/go", {
    params: {
      start: "Elvis Presley",
      end: "Scotty Moore",
      startId: "invalid",
      endId: "invalid",
    },
  });
  expect(await response.text()).toContain('class="route-diagram"');
  const invalid = await request.get("/go", {
    params: {
      start: "Elvis",
      end: "Scotty",
      startId: "Elvis Presley",
      endId: "Scotty Moore",
    },
  });
  expect(await invalid.text()).toContain("Could not find");
  const missing = await request.get("/go", {
    params: { startId: "Elvis Presley", endId: "Scotty Moore" },
  });
  expect(await missing.text()).toContain("Missing start or end");
});

test("supports exact-ID form submissions without JavaScript", async ({
  browser,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:18080/");
    await page.locator("#start").fill("Elvis Presley");
    await page.locator("#end").fill("Scotty Moore");
    await page.getByRole("button", { name: "Find route" }).click();
    await page.waitForURL("**/go?**");
    expect([...new URL(page.url()).searchParams.keys()]).toEqual([
      "start",
      "end",
    ]);
    await expect(page.locator(".route-title")).toContainText("Elvis Presley");
  } finally {
    await context.close();
  }
});
