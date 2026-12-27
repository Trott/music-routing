"use strict";

const routeSelection = document.querySelector("#selected-route");
if (routeSelection) {
  const inputs = Array.from(document.querySelectorAll(".route-choice input"));
  const nodes = new Map(
    Array.from(document.querySelectorAll("[data-node]"), (node) => [
      node.dataset.node,
      node,
    ]),
  );
  const steps = Number(routeSelection.dataset.steps);
  const status = routeSelection.querySelector(".route-selection-status");
  const clear = routeSelection.querySelector(".clear-route");
  let selected = [];

  function hasLink(input) {
    const { parseSafeHttpsUrl } = globalThis.musicRoutesUrls;
    return Boolean(
      parseSafeHttpsUrl(input.dataset.url) ||
      parseSafeHttpsUrl(input.dataset.embedUrl),
    );
  }

  function describe(input) {
    const song = input.closest("li");
    return {
      trackId: input.dataset.trackId,
      title: song.querySelector("strong").textContent,
      from: input.dataset.from.slice("individual:".length),
      to: input.dataset.to.slice("individual:".length),
      fromName: nodes.get(input.dataset.from).querySelector(".musician-name")
        .textContent,
      toName: nodes.get(input.dataset.to).querySelector(".musician-name")
        .textContent,
      step: Number(input.dataset.step),
    };
  }

  function update() {
    for (const input of inputs) {
      const step = Number(input.dataset.step);
      const from =
        step === 0
          ? routeSelection.dataset.start
          : selected[step - 1]?.dataset.to;
      input.disabled = input.dataset.from !== from || !hasLink(input);
      input.checked = selected[step] === input;
    }
    for (const [key, node] of nodes) {
      const controls = Array.from(node.querySelectorAll(".route-choice input"));
      node.classList.toggle(
        "route-unavailable",
        controls.length > 0 && controls.every((input) => input.disabled),
      );
      node.classList.toggle(
        "route-chosen",
        key === routeSelection.dataset.start ||
          selected.some((input) => input.dataset.to === key),
      );
    }
    const tracks = selected.map(describe);
    clear.disabled = selected.length === 0;
    const complete = selected.length === steps;
    const nextAvailable = inputs.some(
      (input) =>
        Number(input.dataset.step) === selected.length && !input.disabled,
    );
    status.textContent = complete
      ? `Route complete: ${steps} ${steps === 1 ? "song" : "songs"} selected.`
      : nextAvailable
        ? `${selected.length} of ${steps} songs selected. Choose a song in column ${selected.length + 1}.`
        : `${selected.length} of ${steps} songs selected. No linked songs are available for the next step; try another branch.`;
    // Metadata only: selection never invokes the player or loads media.
    document.dispatchEvent(
      new CustomEvent("route-selection-change", {
        detail: { tracks, complete },
      }),
    );
  }

  for (const input of inputs) {
    input.closest("label").hidden = false;
    input.addEventListener("change", () => {
      if (input.disabled || !input.checked) return;
      const step = Number(input.dataset.step);
      selected[step] = input;
      for (let i = step + 1; i < selected.length; i++) {
        if (selected[i].dataset.from !== selected[i - 1].dataset.to) {
          selected = selected.slice(0, i);
          break;
        }
      }
      update();
      const next = nodes.get(input.dataset.to).querySelector("details");
      if (next) next.open = true;
    });
  }
  clear.addEventListener("click", () => {
    selected = [];
    update();
    const first = inputs.find((input) => !input.disabled);
    if (first) {
      const details = first.closest("details");
      if (details) details.open = true;
      first.focus();
    } else {
      document.querySelector(".route-scroll")?.focus();
    }
  });
  routeSelection.hidden = false;
  update();
}
