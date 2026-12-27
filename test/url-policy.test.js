const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseSafeHttpsUrl } = require("../public/url-policy");

test("accepts absolute HTTPS URLs, preserving queries and timestamps", () => {
  assert.equal(
    parseSafeHttpsUrl("https://example.com/track?a=1&t=30#section").href,
    "https://example.com/track?a=1&t=30#section",
  );
  assert.equal(
    parseSafeHttpsUrl("HTTPS://EXAMPLE.COM/track").href,
    "https://example.com/track",
  );
});

test("rejects insecure, invalid, credentialed, relative and non-string URLs", () => {
  for (const value of [
    undefined,
    null,
    {},
    [],
    1,
    "",
    " ",
    "/track",
    "//example.com/track",
    "http://example.com/track",
    "javascript:alert(1)",
    "data:text/html,test",
    "https://",
    "not a URL",
    "https://user@example.com/",
    "https://user:password@example.com/",
    "https://:password@example.com/",
  ]) {
    assert.equal(parseSafeHttpsUrl(value), null, String(value));
  }
});
