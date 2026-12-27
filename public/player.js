"use strict";

const embeddableDomains = [
  "bandcamp.com",
  "open.spotify.com",
  "www.youtube.com",
];

const { parseSafeHttpsUrl, isDirectMp3Url } = globalThis.musicRoutesUrls;

// Availability metadata for selection prompts; this check loads no media.
globalThis.musicRoutesPlayer = {
  hasEmbed: (value) =>
    embeddableDomains.includes(parseSafeHttpsUrl(value)?.hostname),
};

const trackPlayer = document.querySelector("#track-player");
if (trackPlayer) {
  const items = trackPlayer.querySelector(".player-items");
  const heading = trackPlayer.querySelector("#track-player-heading");
  const status = trackPlayer.querySelector(".player-status");
  const reopen = document.querySelector(".show-route-player");
  let selection = { tracks: [], complete: false };
  let selectionControl;

  function disposeCard(item) {
    // Detached audio can keep playing, so stop and release it explicitly.
    for (const audio of item.querySelectorAll("audio")) {
      audio.pause();
      audio.removeAttribute("src");
      audio.querySelectorAll("source").forEach((source) => source.remove());
      audio.load();
    }
    item.remove();
  }

  function renderSelection() {
    const inputs = Array.from(document.querySelectorAll(".route-choice input"));
    const entries = selection.tracks.map((track) => {
      const input = inputs.find(
        (input) =>
          input.dataset.trackId === track.trackId &&
          Number(input.dataset.step) === track.step &&
          input.dataset.from === `individual:${track.from}` &&
          input.dataset.to === `individual:${track.to}`,
      );
      const key = JSON.stringify([
        track.trackId,
        track.step,
        track.from,
        track.to,
        track.title,
        track.fromName,
        track.toName,
        input?.dataset.url,
        input?.dataset.embedUrl,
        input?.closest("li").querySelector(".track-meta")?.textContent,
      ]);
      return { track, input, key };
    });
    const existing = new Map(
      Array.from(items.children, (item) => [item.dataset.selectionKey, item]),
    );
    const wanted = new Set(entries.map((entry) => entry.key));
    for (const item of Array.from(items.children)) {
      if (!wanted.has(item.dataset.selectionKey)) disposeCard(item);
    }
    for (const [index, { track, input, key }] of entries.entries()) {
      const retained = existing.get(key);
      if (retained) {
        // Leave unchanged cards connected: detaching them resets child documents.
        if (items.children[index] !== retained)
          items.insertBefore(retained, items.children[index] ?? null);
        continue;
      }
      const item = document.createElement("li");
      item.dataset.selectionKey = key;
      item.dataset.trackId = track.trackId;
      item.dataset.step = track.step;
      const title = document.createElement("h3");
      title.textContent = `${track.step + 1}. ${track.title}`;
      const connection = document.createElement("p");
      connection.textContent = `${track.fromName} → ${track.toName}`;
      item.append(title, connection);

      const song = input?.closest("li");
      const metadata = song?.querySelector(".track-meta");
      if (metadata) item.append(metadata.cloneNode(true));
      const slot = document.createElement("div");
      slot.className = "player-placeholder";
      const embedUrl = parseSafeHttpsUrl(input?.dataset.embedUrl);
      if (embeddableDomains.includes(embedUrl?.hostname)) {
        trackPlayer.dataset.embedUrl = embedUrl.href;
      } else {
        trackPlayer.dataset.embedUrl = "";
      }
      if (trackPlayer.dataset.embedUrl) {
        const iframe = document.createElement("iframe");
        iframe.src = trackPlayer.dataset.embedUrl;
        iframe.title = title.textContent;
        iframe.loading = "lazy";
        iframe.allow =
          "autoplay; encrypted-media; fullscreen; picture-in-picture";
        iframe.allowFullscreen = true;
        slot.appendChild(iframe);
      } else if (isDirectMp3Url(input?.dataset.url)) {
        const audio = document.createElement("audio");
        audio.controls = true;
        audio.preload = "none";
        audio.setAttribute("aria-label", track.title);
        audio.src = input.dataset.url;
        const message = document.createElement("p");
        message.textContent =
          "Use the audio controls to listen, or open the track in a new tab.";
        audio.addEventListener("error", () => {
          message.textContent =
            "Audio could not be loaded. Use the track link instead.";
        });
        slot.append(audio, message);
      } else {
        slot.textContent = "No player loaded.";
      }
      item.append(slot);
      const url =
        parseSafeHttpsUrl(input?.dataset.url) ??
        parseSafeHttpsUrl(input?.dataset.embedUrl);
      if (url) {
        const link = document.createElement("a");
        link.href = url.href;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = "Open track in a new tab";
        item.append(link);
      }
      items.insertBefore(item, items.children[index] ?? null);
    }
    reopen.disabled = selection.tracks.length === 0;
    trackPlayer.hidden = selection.tracks.length === 0;
    reopen.setAttribute("aria-expanded", String(!trackPlayer.hidden));
    status.textContent = `${selection.tracks.length} ${selection.tracks.length === 1 ? "track" : "tracks"} selected${selection.complete ? " · Route complete" : ""}.`;
  }

  document.addEventListener("route-selection-change", (event) => {
    selection = event.detail;
    const active = document.activeElement;
    if (active?.matches(".route-choice input")) selectionControl = active;
    renderSelection();
  });

  function closePlayer() {
    // Removing child content also tears down any documents added to these slots.
    for (const item of Array.from(items.children)) disposeCard(item);
    trackPlayer.hidden = true;
    reopen.setAttribute("aria-expanded", "false");
    const details = selectionControl?.closest("details");
    if (selectionControl && !selectionControl.disabled && details?.open)
      selectionControl.focus();
    else reopen.focus();
  }

  trackPlayer
    .querySelector(".close-player")
    .addEventListener("click", closePlayer);
  trackPlayer.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closePlayer();
    }
  });
  reopen.addEventListener("click", () => {
    renderSelection();
    heading.focus();
  });
}
