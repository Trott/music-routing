const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { test } = require("node:test");
const vm = require("node:vm");

class Element {
  constructor() {
    this.children = [];
    this.attributes = {};
    this.listeners = {};
    this.value = "";
    this.labels = [{ textContent: "Start point" }];
  }
  setAttribute(key, value) {
    this.attributes[key] = value;
  }
  removeAttribute(key) {
    delete this.attributes[key];
  }
  addEventListener(name, listener) {
    (this.listeners[name] ??= []).push(listener);
  }
  dispatch(name, values = {}) {
    const event = {
      prevented: false,
      preventDefault() {
        this.prevented = true;
      },
      ...values,
    };
    for (const listener of this.listeners[name] ?? []) listener(event);
    return event;
  }
  after(...elements) {
    this.siblings = elements;
  }
  append(element) {
    this.children.push(element);
  }
  replaceChildren() {
    this.children = [];
  }
  setCustomValidity(message) {
    this.validationMessage = message;
  }
  reportValidity() {}
  scrollIntoView() {}
}

async function setup(ok = true, musicians, beforeLoad = () => {}) {
  const form = new Element();
  const inputs = ["start", "end"].map((name) =>
    Object.assign(new Element(), { id: name, name, form }),
  );
  const document = {
    querySelectorAll: () => inputs,
    createElement: () => new Element(),
  };
  let resolveResponse;
  const response = new Promise((resolve) => {
    resolveResponse = resolve;
  });
  const context = vm.createContext({
    document,
    fetch: () => response,
  });
  vm.runInContext(readFileSync("public/search.js", "utf8"), context);
  beforeLoad(inputs, document);
  resolveResponse({
    ok,
    json: async () =>
      musicians ?? [
        { id: "elvis", names: ["Elvis Presley", "The King"] },
        { id: "beyonce", names: ["Beyoncé"] },
        { id: "scotty", names: ["Scotty Moore"] },
      ],
  });
  await new Promise(setImmediate);
  return { inputs, form };
}

test("shows suggestions for text entered while musician data is loading", async () => {
  const { inputs } = await setup(true, undefined, (inputs, document) => {
    inputs[0].value = "elv";
    inputs[1].value = "scot";
    document.activeElement = inputs[0];
    inputs[0].dispatch("input");
    assert.equal(inputs[0].siblings, undefined);
  });
  const [list, id] = inputs[0].siblings;
  assert.equal(list.hidden, false);
  assert.equal(list.children[0].textContent, "Elvis Presley / The King");
  assert.equal(inputs[0].attributes["aria-expanded"], "true");
  assert.equal(inputs[1].siblings[0].hidden, true);
  inputs[0].dispatch("keydown", { key: "ArrowDown" });
  inputs[0].dispatch("keydown", { key: "Enter" });
  assert.equal(id.value, "elvis");
  assert.equal(id.disabled, false);
});

test("matches partial names, aliases and accents, and handles empty results", async () => {
  const {
    inputs: [input],
  } = await setup();
  const [list] = input.siblings;
  for (const [query, expected] of [
    ["elv", "Elvis Presley / The King"],
    ["the ki", "Elvis Presley / The King"],
    ["beyonce", "Beyoncé"],
  ]) {
    input.value = query;
    input.dispatch("input");
    assert.equal(list.children[0].textContent, expected);
    assert.equal(list.hidden, false);
  }
  input.value = "zzzz";
  input.dispatch("input");
  assert.equal(list.hidden, true);
  for (const query of ["presley", "king", "moore", "elvis presley extra"]) {
    input.value = query;
    input.dispatch("input");
    assert.equal(list.children.length, 0);
    assert.equal(list.hidden, true);
  }
  input.value = " ";
  input.dispatch("input");
  assert.equal(list.children.length, 0);
});

test("sorts suggestions alphabetically by primary name", async () => {
  const {
    inputs: [input],
  } = await setup(true, [
    { id: "stevie", names: ["Stevie Wonder"] },
    { id: "scotty", names: ["Scotty Moore"] },
    { id: "sting", names: ["Sting"] },
  ]);
  input.value = "s";
  input.dispatch("input");
  assert.deepEqual(
    input.siblings[0].children.map((option) => option.textContent),
    ["Scotty Moore", "Stevie Wonder", "Sting"],
  );
});

test("keyboard and mouse select IDs; edits invalidate selections", async () => {
  const { inputs, form } = await setup();
  for (const input of inputs) {
    input.value = "elv";
    input.dispatch("input");
    const [list, id] = input.siblings;
    input.dispatch("keydown", { key: "ArrowDown" });
    assert.equal(
      input.attributes["aria-activedescendant"],
      list.children[0].id,
    );
    assert.equal(input.dispatch("keydown", { key: "Enter" }).prevented, true);
    assert.equal(input.value, "Elvis Presley");
    assert.equal(id.value, "elvis");
    assert.equal(id.disabled, false);
  }
  assert.equal(form.dispatch("submit").prevented, false);
  const input = inputs[0];
  const [list, id] = input.siblings;
  input.value = "scot";
  input.dispatch("input");
  assert.equal(id.disabled, true);
  assert.equal(form.dispatch("submit").prevented, true);
  list.children[0].dispatch("click");
  assert.equal(input.value, "Scotty Moore");
  assert.equal(id.value, "scotty");
  assert.equal(form.dispatch("submit").prevented, false);
  input.dispatch("focus");
  input.dispatch("keydown", { key: "Escape" });
  assert.equal(list.hidden, true);
});

test("failed loading keeps name-only submission available", async () => {
  const { form, inputs } = await setup(false);
  assert.equal(inputs[0].siblings, undefined);
  assert.equal(form.dispatch("submit").prevented, false);
});
