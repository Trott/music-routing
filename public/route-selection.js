"use strict";

const routeSelection = document.querySelector(".route-diagram[data-steps]");
if (routeSelection && Number(routeSelection.dataset.steps) > 0) {
  const inputs = Array.from(document.querySelectorAll(".route-choice input"));
  const nodes = new Map(
    Array.from(document.querySelectorAll("[data-node]"), (node) => [
      node.dataset.node,
      node,
    ]),
  );
  const steps = Number(routeSelection.dataset.steps);
  const status = document.querySelector(".route-selection-status");
  const clear = document.querySelector(".clear-route");
  const restoreStatus = document.querySelector(".route-restore-status");
  let selected = [];

  function updateShareUrl() {
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    if (selected.length) {
      fragment.set(
        "playlist",
        JSON.stringify({
          v: 1,
          steps: selected.map((input) => [
            input.dataset.trackId,
            input.dataset.from.slice("individual:".length),
            input.dataset.to.slice("individual:".length),
          ]),
        }),
      );
    } else {
      fragment.delete("playlist");
    }
    url.hash = fragment.toString();
    if (url.href !== window.location.href)
      window.history.replaceState(window.history.state, "", url.href);
  }

  const missingEmbedDialog = document.querySelector("#missing-embed-dialog");
  let pendingInput;

  function syncRadios() {
    for (const input of inputs) {
      const step = Number(input.dataset.step);
      const from =
        step === 0
          ? routeSelection.dataset.start
          : selected[step - 1]?.dataset.to;
      input.disabled = input.dataset.from !== from;
      input.checked = selected[step] === input;
    }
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
    syncRadios();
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
        : `${selected.length} of ${steps} songs selected. No connected songs are available for the next step; try another branch.`;
    updateShareUrl();
    document.dispatchEvent(
      new CustomEvent("route-selection-change", {
        detail: { tracks, complete },
      }),
    );
  }

  function commitSelection(input) {
    restoreStatus.textContent = "";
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
  }

  function cancelPendingSelection() {
    const input = pendingInput;
    pendingInput = undefined;
    syncRadios();
    if (missingEmbedDialog.open) missingEmbedDialog.close();
    input?.focus();
  }

  missingEmbedDialog
    .querySelector(".choose-another-track")
    .addEventListener("click", cancelPendingSelection);
  missingEmbedDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    cancelPendingSelection();
  });
  missingEmbedDialog.addEventListener("close", () => {
    if (!missingEmbedDialog.open && pendingInput) cancelPendingSelection();
  });
  missingEmbedDialog
    .querySelector(".keep-empty-slot")
    .addEventListener("click", () => {
      const input = pendingInput;
      pendingInput = undefined;
      missingEmbedDialog.close();
      if (input) {
        commitSelection(input);
        input.focus();
      }
    });

  for (const input of inputs) {
    input.closest("label").hidden = false;
    input.addEventListener("change", () => {
      if (input.disabled || !input.checked) return;
      if (
        !globalThis.musicRoutesPlayer.hasEmbed(input.dataset.embedUrl) &&
        !globalThis.musicRoutesUrls.isDirectMp3Url(input.dataset.url)
      ) {
        pendingInput = input;
        missingEmbedDialog.querySelector(".missing-embed-title").textContent =
          describe(input).title;
        missingEmbedDialog.showModal();
      } else {
        commitSelection(input);
      }
    });
  }
  clear.addEventListener("click", () => {
    restoreStatus.textContent = "";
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
  function restoreSelections() {
    pendingInput = undefined;
    if (missingEmbedDialog.open) missingEmbedDialog.close();
    selected = [];
    restoreStatus.textContent = "";
    const saved = new URLSearchParams(window.location.hash.slice(1)).get(
      "playlist",
    );
    if (saved !== null) {
      try {
        if (saved.length > 32768) throw new Error("Route URL too long");
        const payload = JSON.parse(saved);
        if (
          payload?.v !== 1 ||
          !Array.isArray(payload.steps) ||
          payload.steps.length > 1000 ||
          !payload.steps.every(
            (step) =>
              Array.isArray(step) &&
              step.length === 3 &&
              step.every((value) => typeof value === "string"),
          )
        ) {
          throw new Error("Invalid saved route");
        }
        for (const [index, [trackId, from, to]] of payload.steps.entries()) {
          const expectedFrom =
            index === 0
              ? routeSelection.dataset.start
              : selected[index - 1].dataset.to;
          const input = inputs.find(
            (input) =>
              Number(input.dataset.step) === index &&
              input.dataset.trackId === trackId &&
              input.dataset.from === `individual:${from}` &&
              input.dataset.to === `individual:${to}` &&
              input.dataset.from === expectedFrom,
          );
          if (!input) break;
          selected.push(input);
        }
        if (selected.length !== payload.steps.length) {
          restoreStatus.textContent = `Restored ${selected.length} ${selected.length === 1 ? "selection" : "selections"}. Some saved choices are no longer available in this route; choose new songs to continue.`;
        }
      } catch {
        selected = [];
        restoreStatus.textContent =
          "Could not restore the saved playlist. You can select a new route below.";
      }
    }
    for (const input of selected) {
      const details = input.closest("details");
      if (details) details.open = true;
    }
    if (selected.length) {
      const next = nodes
        .get(selected[selected.length - 1].dataset.to)
        .querySelector("details");
      if (next) next.open = true;
    }
    // Restore only choices present in the current graph, never URLs or markup.
    update();
  }

  window.addEventListener("hashchange", restoreSelections);
  restoreSelections();
}
