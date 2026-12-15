"use strict";

const diagram = document.querySelector(".route-diagram");
if (diagram) {
  const svg = diagram.querySelector("svg");
  const nodes = new Map(
    Array.from(diagram.querySelectorAll("[data-node]"), (node) => [
      node.dataset.node,
      node,
    ]),
  );
  function draw() {
    svg.querySelectorAll(".connection").forEach((path) => path.remove());
    svg.setAttribute("width", diagram.offsetWidth);
    svg.setAttribute("height", diagram.offsetHeight);
    const bounds = diagram.getBoundingClientRect();
    for (const node of nodes.values()) {
      const from = node.querySelector(".musician-name").getBoundingClientRect();
      const fromCard = node.getBoundingClientRect();
      for (const id of JSON.parse(node.dataset.next)) {
        const target = nodes.get(id);
        const to = target
          .querySelector(".musician-name")
          .getBoundingClientRect();
        const x1 = fromCard.right - bounds.left;
        const y1 = from.top + from.height / 2 - bounds.top;
        const x2 = target.getBoundingClientRect().left - bounds.left;
        const y2 = to.top + to.height / 2 - bounds.top;
        const middle = (x1 + x2) / 2;
        const path = document.createElementNS(
          "http://www.w3.org/2000/svg",
          "path",
        );
        path.setAttribute("class", "connection");
        path.setAttribute(
          "d",
          `M ${x1} ${y1} C ${middle} ${y1}, ${middle} ${y2}, ${x2} ${y2}`,
        );
        path.setAttribute("marker-end", "url(#arrow)");
        svg.append(path);
      }
    }
  }
  const observer = new ResizeObserver(draw);
  observer.observe(diagram);
  for (const node of nodes.values()) observer.observe(node);
  diagram.addEventListener("toggle", draw, true);
  document.fonts.ready.then(draw);
}
