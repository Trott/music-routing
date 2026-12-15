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

test("uses selected dropdown IDs and never falls back from an invalid selected ID", async ({
  request,
}) => {
  const response = await request.get("/go", {
    params: {
      start: "Elvis",
      end: "Scotty",
      startId: "Elvis Presley",
      endId: "Scotty Moore",
    },
  });
  expect(await response.text()).toContain('class="route-diagram"');
  const invalid = await request.get("/go", {
    params: { start: "Elvis Presley", end: "Scotty Moore", startId: "invalid" },
  });
  expect(await invalid.text()).toContain("Could not find");
});
