"use strict";

const embeddableDomains = ["bandcamp.com"];

const parseSafeHttpsUrl = (url) => {
  try {
    const candidate = new URL(url);
    if (
      ["https:"].includes(candidate.protocol) &&
      !candidate.username &&
      !candidate.password
    ) {
      return candidate;
    }
  } catch {
    // Invalid URLs are ignored.
  }
  return null;
};

const trackPlayer = document.querySelector("#track-player");
if (trackPlayer) {
  const title = trackPlayer.querySelector("#player-track-title");
  const metadata = trackPlayer.querySelector(".player-track-meta");
  const link = trackPlayer.querySelector(".player-track-link");
  let selectedButton;

  for (const button of document.querySelectorAll(".show-player")) {
    button.disabled =
      !button.dataset.url?.trim() && !button.dataset.embedUrl?.trim();
    button.hidden = false;
    button.addEventListener("click", () => {
      selectedButton?.setAttribute("aria-expanded", "false");
      selectedButton = button;
      button.setAttribute("aria-expanded", "true");
      trackPlayer.dataset.url =
        parseSafeHttpsUrl(button.dataset.url)?.href ?? "";
      const embedUrl = parseSafeHttpsUrl(button.dataset.embedUrl);
      if (embeddableDomains.includes(embedUrl?.hostname)) {
        trackPlayer.dataset.embedUrl = embedUrl.href;
      } else {
        trackPlayer.dataset.embedUrl = "";
      }

      const song = button.closest("li");
      title.textContent = song.querySelector("strong").textContent;
      metadata.replaceChildren(
        song.querySelector(".track-meta").cloneNode(true),
      );
      const trackLink = song.querySelector("strong a");
      link.hidden = !trackLink;
      if (trackLink) link.href = trackLink.href;
      else link.removeAttribute("href");
      const content = trackPlayer.querySelector(".player-placeholder");
      content.replaceChildren();
      if (trackPlayer.dataset.embedUrl) {
        const iframe = document.createElement("iframe");
        iframe.src = trackPlayer.dataset.embedUrl;
        iframe.title = title.textContent;
        iframe.loading = "lazy";
        iframe.allow =
          "autoplay; encrypted-media; fullscreen; picture-in-picture";
        iframe.allowFullscreen = true;
        content.appendChild(iframe);
      } else {
        if (trackPlayer.dataset.url) {
          const anchor = document.createElement("a");
          anchor.href = trackPlayer.dataset.url;
          anchor.target = "_blank";
          anchor.rel = "noopener noreferrer";
          anchor.textContent = title.textContent;
          content.append(anchor);
        } else {
          content.textContent = title.textContent;
        }
      }
      trackPlayer.hidden = false;
      title.focus();
    });
  }

  function closePlayer() {
    // Remove child content so embedded documents do not remain active when hidden.
    trackPlayer.querySelector(".player-placeholder").replaceChildren();
    trackPlayer.hidden = true;
    selectedButton?.setAttribute("aria-expanded", "false");
    if (selectedButton) {
      const details = selectedButton.closest("details");
      (details.open
        ? selectedButton
        : details.querySelector("summary")
      ).focus();
    }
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
}
