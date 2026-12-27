"use strict";

const escape = require("escape-html");
const { parseSafeHttpsUrl } = require("../public/url-policy");

function trackTitle(track) {
  const title = escape(track.names[0]);
  return parseSafeHttpsUrl(track.url)
    ? `<a href="${escape(track.url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
    : title;
}

function renderRoutes(graph, start, end, individuals, tracks) {
  const people = new Map(individuals.map((person) => [person._id, person]));
  const songs = new Map(tracks.map((track) => [track._id, track]));
  const title = `${people.get(start).names[0]} → ${people.get(end).names[0]}`;
  let choiceId = 0;
  function trackChoice(track, from, to, step) {
    const id = `route-choice-${choiceId++}`;
    const label = `Select ${track.names[0]} to ${people.get(to.slice("individual:".length)).names[0]}`;
    return `<label class="route-choice" for="${id}" hidden><input id="${id}" type="radio" name="route-step-${step}" value="${escape(JSON.stringify([track._id, from, to]))}" data-step="${step}" data-from="${escape(from)}" data-to="${escape(to)}" data-track-id="${escape(track._id)}" data-url="${escape(track.url ?? "")}" data-embed-url="${escape(track.embedUrl ?? "")}" disabled> ${escape(label)}</label>`;
  }
  const nextNodes = new Map();
  for (const { from, to } of graph.edges) {
    if (!nextNodes.has(from)) nextNodes.set(from, []);
    nextNodes.get(from).push(to);
  }
  const person = (key) => people.get(key.slice("individual:".length));
  const comparePeople = (a, b) =>
    person(a).names[0].localeCompare(person(b).names[0], "en");
  const layers = graph.layers
    .filter((layer, depth) => depth % 2 === 0)
    .map((layer, depth, musicianLayers) => {
      const nodes = [...layer].sort(comparePeople);
      return `<section class="route-layer" aria-label="Musicians ${depth + 1}">
      <h2>${depth === 0 ? "Start" : depth === musicianLayers.length - 1 ? "Finish" : `Step ${depth}`}</h2>
      <div class="route-nodes">${nodes
        .map((key) => {
          const item = person(key);
          const connections = new Map();
          for (const trackKey of nextNodes.get(key) ?? []) {
            for (const target of nextNodes.get(trackKey) ?? []) {
              if (!connections.has(target)) connections.set(target, []);
              connections
                .get(target)
                .push(songs.get(trackKey.slice("track:".length)));
            }
          }
          const targets = [...connections.keys()].sort(comparePeople);
          const groups = targets
            .map((target) => {
              const connectingSongs = connections
                .get(target)
                .sort((a, b) => a.names[0].localeCompare(b.names[0], "en"));
              return `<section class="song-connection"><h3>To ${escape(person(target).names[0])} · ${connectingSongs.length} ${connectingSongs.length === 1 ? "song" : "songs"}</h3><ul class="connecting-songs">${connectingSongs.map((track) => `<li><strong>${trackTitle(track)}</strong><div class="track-meta">(${track.artists.map((a) => escape(a.names[0])).join(", ")}, ${track.releases.map((r) => `<i>${escape(r.names[0])}</i>`).join(", ")})</div>${trackChoice(track, key, target, depth)}</li>`).join("")}</ul></section>`;
            })
            .join("");
          const details = targets.length
            ? `<details class="song-details"><summary>Connecting songs</summary><div class="song-groups">${groups}</div></details>`
            : "";
          return `<div class="route-node person-node" data-node="${escape(key)}" data-next="${escape(JSON.stringify(targets))}"><strong class="musician-name"><a href="https://trott.github.io/music-routes-visualization/?${encodeURIComponent(item._id)}">${escape(item.names[0])}</a></strong>${details}</div>`;
        })
        .join("")}</div></section>`;
    })
    .join("");
  const summary =
    graph.steps === null
      ? "No route connects these musicians in the current dataset."
      : graph.steps === 0
        ? "These are the same musician. No songs are needed to connect them."
        : `${escape(graph.count)} shortest ${graph.count === "1" ? "route" : "routes"} · ${graph.steps} ${graph.steps === 1 ? "song" : "songs"} per route`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)} — Music Routes</title><link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/styles/main.css"><link rel="stylesheet" href="/search.css"><link rel="stylesheet" href="/routes.css"><script src="/url-policy.js" defer></script><script src="/routes.js" defer></script><script src="/player.js" defer></script><script src="/route-selection.js" defer></script></head>
<body><header class="app-bar"><div class="app-bar-container"><h1 class="logo"><a href="/"><img src="/images/logo.png" width="117" height="77" alt="Music Routes"></a><span>Route diagram</span></h1></div></header>
<main class="route-main"><a href="/">← Find another route</a><h1 class="route-title">${escape(title)}</h1><p>${summary}</p>${graph.steps > 0 ? `<p>Follow the arrows from left to right. Expand the song lists under a musician to see what connects them to the next musicians. All shortest connections are shown; shared steps merge. Scroll horizontally or vertically to explore.</p>` : ""}
${graph.steps > 0 ? `<section id="selected-route" class="selected-route" aria-labelledby="selected-route-heading" data-steps="${graph.steps}" data-start="${escape(`individual:${start}`)}" hidden><div class="selected-route-header"><h2 id="selected-route-heading">Selected route</h2><div class="route-selection-actions"><button type="button" class="show-route-player" aria-controls="track-player" aria-expanded="false" disabled>Show selected tracks</button><button type="button" class="clear-route" disabled>Clear selections</button></div></div><p>Select one song per step, starting in the first column. Each choice also selects the next musician.</p><p class="route-selection-status" role="status"></p><noscript><p>Enable JavaScript to select a route.</p></noscript></section><section id="track-player" class="track-player" aria-labelledby="track-player-heading" hidden><div class="track-player-header"><h2 id="track-player-heading" tabindex="-1">Selected tracks</h2><button type="button" class="close-player">Close player panel</button></div><p class="player-status" role="status"></p><ol class="selected-route-list player-items"></ol></section>` : ""}
${graph.steps > 0 ? `<dialog id="missing-embed-dialog" aria-labelledby="missing-embed-heading" aria-describedby="missing-embed-description"><h2 id="missing-embed-heading">No embedded player available</h2><p class="missing-embed-title"></p><p id="missing-embed-description">Keep this track in the route with an empty player slot, or choose a different track.</p><div class="missing-embed-actions"><button type="button" class="choose-another-track" autofocus>Choose another track</button><button type="button" class="keep-empty-slot">Keep empty slot</button></div></dialog>` : ""}
${layers ? `<div class="route-scroll" tabindex="0" role="region" aria-label="All shortest routes from ${escape(people.get(start).names[0])} to ${escape(people.get(end).names[0])}"><div class="route-diagram"><svg class="route-arrows" aria-hidden="true"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" /></marker></defs></svg>${layers}</div></div><noscript><p>Enable JavaScript to see connecting arrows. The song lists under each musician show their connections even without JavaScript.</p></noscript>` : ""}</main></body></html>`;
}

module.exports = { renderRoutes };
