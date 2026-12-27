"use strict";

function normalize(value) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

async function setupSearch() {
  const response = await fetch("/musicians.json");
  if (!response.ok) throw new Error("Could not load musicians");
  const musicians = (await response.json()).map((musician) => ({
    ...musician,
    searchableNames: musician.names.map(normalize),
  }));
  for (const input of document.querySelectorAll(".musician-field > input")) {
    setupField(input, musicians);
  }
}

function setupField(input, musicians) {
  const list = document.createElement("ul");
  list.id = `${input.id}-suggestions`;
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", `${input.labels[0].textContent} suggestions`);
  list.hidden = true;
  const selectedId = document.createElement("input");
  selectedId.type = "hidden";
  selectedId.name = input.name;
  input.removeAttribute("name");
  selectedId.disabled = true;
  input.after(list, selectedId);
  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-controls", list.id);
  input.setAttribute("aria-expanded", "false");

  let matches = [];
  let active = -1;

  function close() {
    list.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    active = -1;
  }

  function choose(index) {
    const musician = matches[index];
    input.value = musician.names[0];
    selectedId.value = musician.id;
    selectedId.disabled = false;
    input.setCustomValidity("");
    close();
  }

  function update() {
    const query = normalize(input.value);
    matches = query
      ? musicians
          .filter((musician) =>
            musician.searchableNames.some((name) => name.startsWith(query)),
          )
          .sort((a, b) =>
            a.names[0].localeCompare(b.names[0], "en", { sensitivity: "base" }),
          )
          .slice(0, 10)
      : [];
    close();
    list.replaceChildren();
    matches.forEach((musician, index) => {
      const option = document.createElement("li");
      option.id = `${list.id}-${index}`;
      option.setAttribute("role", "option");
      option.setAttribute("aria-selected", "false");
      option.textContent = musician.names.join(" / ");
      if (musician.disambiguation) {
        const description = document.createElement("small");
        description.className = "musician-disambiguation";
        description.textContent = musician.disambiguation;
        option.append(description);
      }
      option.addEventListener("mousedown", (event) => event.preventDefault());
      option.addEventListener("click", () => choose(index));
      list.append(option);
    });
    list.hidden = matches.length === 0;
    input.setAttribute("aria-expanded", String(!list.hidden));
  }

  input.addEventListener("input", () => {
    selectedId.disabled = true;
    selectedId.value = "";
    input.setCustomValidity("");
    update();
  });
  input.addEventListener("focus", update);
  input.addEventListener("blur", close);
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") close();
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (list.hidden) update();
      if (!matches.length) return;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      active =
        active < 0
          ? direction === 1
            ? 0
            : matches.length - 1
          : (active + direction + matches.length) % matches.length;
      Array.from(list.children).forEach((option, index) => {
        option.setAttribute("aria-selected", String(index === active));
      });
      input.setAttribute("aria-activedescendant", list.children[active].id);
      list.children[active].scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && active >= 0 && !list.hidden) {
      event.preventDefault();
      choose(active);
    }
  });
  input.form.addEventListener("submit", (event) => {
    if (selectedId.disabled) {
      event.preventDefault();
      input.setCustomValidity("Choose a musician from the suggestions.");
      input.reportValidity();
    }
  });
  if (document.activeElement === input) {
    update();
  }
}

setupSearch().catch(() => {
  // Keep exact-ID submission available if suggestions cannot be loaded.
});
