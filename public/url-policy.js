"use strict";

(() => {
  const parseSafeHttpsUrl = (value) => {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password
        ? url
        : null;
    } catch {
      return null;
    }
  };

  const isDirectMp3Url = (value) => {
    const url = parseSafeHttpsUrl(value);
    return Boolean(url && /\.mp3$/i.test(url.pathname));
  };

  const policy = { parseSafeHttpsUrl, isDirectMp3Url };
  if (typeof module !== "undefined" && module.exports) {
    module.exports = policy;
  } else {
    globalThis.musicRoutesUrls = policy;
  }
})();
