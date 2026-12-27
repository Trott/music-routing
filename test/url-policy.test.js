const assert = require("node:assert/strict");
const { test } = require("node:test");
const { parseSafeHttpsUrl, isDirectMp3Url } = require("../public/url-policy");

test("classifies MP3 pathnames without fetching or trusting filename query parameters", () => {
  for (const url of [
    "https://example.com/song.mp3",
    "https://example.com/SONG.MP3?t=20#section",
  ]) {
    assert.equal(isDirectMp3Url(url), true);
  }
  for (const url of [
    undefined,
    "http://example.com/song.mp3",
    "https://user:pass@example.com/song.mp3",
    "https://example.com/watch?file=song.mp3",
    "https://example.com/song.mp3.html",
    "https://example.com/song.mp3/",
    "/song.mp3",
    "javascript:song.mp3",
  ]) {
    assert.equal(isDirectMp3Url(url), false, String(url));
  }
});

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
