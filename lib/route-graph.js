"use strict";

function createRouteFinder(credits) {
  const adjacency = new Map();
  function connect(from, to) {
    if (!adjacency.has(from)) adjacency.set(from, new Set());
    adjacency.get(from).add(to);
  }
  for (const { individual_id: individual, track_id: track } of credits) {
    const person = `individual:${individual}`;
    const song = `track:${track}`;
    connect(person, song);
    connect(song, person);
  }

  function distances(start, target, limit = Infinity) {
    const result = new Map([[start, 0]]);
    const queue = [start];
    for (let i = 0; i < queue.length; i++) {
      const node = queue[i];
      const distance = result.get(node);
      if (distance >= limit) break;
      for (const next of adjacency.get(node) ?? []) {
        if (result.has(next)) continue;
        result.set(next, distance + 1);
        queue.push(next);
        if (next === target) limit = distance + 1;
      }
    }
    return result;
  }

  return function findRoutes(startId, endId) {
    const start = `individual:${startId}`;
    const end = `individual:${endId}`;
    if (start === end) {
      return { layers: [[start]], edges: [], count: "1", steps: 0 };
    }
    const fromStart = distances(start, end);
    const length = fromStart.get(end);
    if (length === undefined)
      return { layers: [], edges: [], count: "0", steps: null };
    const fromEnd = distances(end, start, length);
    const layers = Array.from({ length: length + 1 }, () => []);
    for (const [id, distance] of fromStart) {
      if (distance + fromEnd.get(id) === length) layers[distance].push(id);
    }
    const edges = [];
    const counts = new Map([[start, 1n]]);
    for (let depth = 0; depth < length; depth++) {
      for (const id of layers[depth]) {
        for (const next of adjacency.get(id) ?? []) {
          if (
            fromStart.get(next) !== depth + 1 ||
            depth + 1 + fromEnd.get(next) !== length
          )
            continue;
          edges.push({ from: id, to: next });
          counts.set(next, (counts.get(next) ?? 0n) + counts.get(id));
        }
      }
    }
    return {
      layers,
      edges,
      count: counts.get(end).toString(),
      steps: length / 2,
    };
  };
}

module.exports = { createRouteFinder };
