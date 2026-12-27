# music-routing

This is a solver for Six Degrees Of Kevin Bacon, but for music.

But really, it's just a way to demonstrate Node.js
[worker_threads](https://nodejs.org/api/worker_threads.html).

An early version of this was used as the demo code in
[a post I wrote](https://medium.com/@Trott/using-worker-threads-in-node-js-part-2-a9405c72a6f0).

I'll probably inch along into something more generally fun/usable. Or not? I
don't know. Pull requests to do that are, of course, welcome.

Run `npm start` (after you've done `npm install` one time) to run a webserver (default localhost port 8080).

Track links and route choices require valid, absolute HTTPS URLs without
credentials. An HTTP-only track remains visible as text but cannot be selected
unless it has a valid HTTPS `embedUrl` fallback. URLs are not automatically
upgraded or rewritten in the source dataset. The app shares this URL policy
between server rendering and browser controls in `public/url-policy.js`.

On a results page, use the radio controls to select one linked song per column.
Each choice specifies the next musician. Later columns enable only connected
choices; changing a branch clears incompatible later choices. The selected-route
cards display track metadata and load supported embedded players when a track is
selected. Other tracks offer an external link when available.

`public/route-selection.js` dispatches `route-selection-change` on `document`
after each update. Its `detail` contains `complete` and an ordered `tracks` array.
Each track includes `trackId`, `title`, `from`, `to`, `fromName`, `toName`, and a
zero-based `step`. Clearing selections emits an empty array with `complete: false`.

`public/player.js` listens for `route-selection-change` before selection is
initialized. It displays the current selection in the shared `#track-player`
panel as ordered, side-by-side track cards with validated external links. Tracks
with an accepted Bandcamp `embedUrl` create an embedded player on selection;
other tracks display a placeholder. Creating an iframe can contact the provider
before the user presses Play. `loading="lazy"` can defer loading based on
visibility, but does not require a separate playback action.

Unchanged cards remain mounted across selection updates. Changed or removed
cards are replaced or removed; closing clears the panel contents, and “Show
selected tracks” recreates the current selection, including supported players.
