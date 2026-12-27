const assert = require("node:assert/strict");
const { test } = require("node:test");
const { createRouteFinder } = require("../lib/route-graph");
const { renderRoutes } = require("../lib/render-routes");

function credits(songs) {
  return Object.entries(songs).flatMap(([track_id, people]) =>
    people.map((individual_id) => ({ track_id, individual_id })),
  );
}

test("links track titles only for valid HTTPS URLs without credentials and escapes both URL and title", () => {
  const graph = createRouteFinder(credits({ song: ["A", "B"] }))("A", "B");
  const individuals = ["A", "B"].map((_id) => ({ _id, names: [_id] }));
  for (const url of [
    undefined,
    "",
    "/relative",
    "not a URL",
    "javascript:alert(1)",
    "data:text/html,test",
    "https://",
    "https://example.com/watch?v=1&t=30",
    'https://example.com/?name="test"',
    "http://example.com/track",
    "https://user:password@example.com/track",
  ]) {
    const html = renderRoutes(graph, "A", "B", individuals, [
      {
        _id: "song",
        names: ["Song <title>"],
        artists: [],
        releases: [],
        url,
      },
    ]);
    const title = html.match(/<li><strong>(.*?)<\/strong>/)[1];
    if (url?.startsWith("https://example.com/")) {
      assert.match(title, /^<a href="/);
      assert.match(title, /target="_blank" rel="noopener noreferrer"/);
      assert.match(title, />Song &lt;title&gt;<\/a>$/);
      if (url.includes("&")) assert.ok(title.includes("&amp;"));
      if (url.includes('"')) assert.ok(title.includes("&quot;"));
    } else {
      assert.equal(title, "Song &lt;title&gt;");
    }
  }
});

test("includes every shortest branch and shared song, excluding detours and cycles", () => {
  const find = createRouteFinder(
    credits({
      first: ["A", "B", "C"],
      alternate: ["A", "B"],
      last: ["B", "C", "D"],
      detour: ["A", "E"],
      longer: ["E", "F"],
      end: ["F", "D"],
    }),
  );
  const graph = find("A", "D");
  assert.equal(graph.count, "3");
  assert.equal(graph.steps, 2);
  assert.deepEqual(
    graph.layers.map((layer) => [...layer].sort()),
    [
      ["individual:A"],
      ["track:alternate", "track:first"],
      ["individual:B", "individual:C"],
      ["track:last"],
      ["individual:D"],
    ],
  );
  assert.equal(graph.edges.length, 8);
  assert.deepEqual(find("A", "D"), graph);
});

test("includes all direct shared tracks, deduplicates credits, and excludes longer routes", () => {
  const data = credits({
    one: ["A", "B"],
    two: ["A", "B"],
    longer: ["A", "C"],
    last: ["C", "B"],
  });
  data.push(data[0]);
  const graph = createRouteFinder(data)("A", "B");
  assert.equal(graph.count, "2");
  assert.equal(graph.steps, 1);
  assert.deepEqual(graph.layers[1].sort(), ["track:one", "track:two"]);
  assert.equal(graph.edges.length, 4);
});

test("terminates for disconnected musicians and handles identical endpoints", () => {
  const find = createRouteFinder(credits({ one: ["A", "B"], two: ["C", "D"] }));
  assert.deepEqual(find("A", "D"), {
    layers: [],
    edges: [],
    count: "0",
    steps: null,
  });
  assert.deepEqual(find("A", "A"), {
    layers: [["individual:A"]],
    edges: [],
    count: "1",
    steps: 0,
  });
});

test("counts large branching graphs without enumerating routes or losing precision", () => {
  const songs = {};
  for (let i = 0; i < 60; i++) {
    songs[`a${i}`] = [`p${i}`, `p${i + 1}`];
    songs[`b${i}`] = [`p${i}`, `p${i + 1}`];
  }
  const graph = createRouteFinder(credits(songs))("p0", "p60");
  assert.equal(graph.count, (2n ** 60n).toString());
  assert.equal(graph.steps, 60);
  assert.equal(graph.edges.length, 240);
});

test("rendering escapes names and metadata and includes arrows, all tracks and italic releases", () => {
  const graph = createRouteFinder(
    credits({ one: ["A", "B"], two: ["A", "B"] }),
  )("A", "B");
  const html = renderRoutes(
    graph,
    "A",
    "B",
    [
      { _id: "A", names: ["A <script>"] },
      { _id: "B", names: ["B"] },
    ],
    ["one", "two"].map((id) => ({
      _id: id,
      names: [`${id} <song>`],
      artists: [{ names: ["Artist & Co"] }],
      releases: [{ names: ["Release <title>"] }],
    })),
  );
  assert.ok(!html.includes("<script>"));
  assert.match(html, /2 shortest routes/);
  assert.match(html, /one &lt;song&gt;/);
  assert.match(html, /two &lt;song&gt;/);
  assert.match(html, /Artist &amp; Co/);
  assert.match(html, /<i>Release &lt;title&gt;<\/i>/);
  assert.match(html, /data-next=/);
  assert.match(html, /routes.js/);
  assert.ok(!html.includes('class="show-player"'));
  assert.ok(html.includes('src="/player.js"'));
  assert.equal((html.match(/data-node=/g) ?? []).length, 2);
  assert.ok(!html.includes('data-node="track:'));
  assert.match(html, /<h3>To B · 2 songs<\/h3>/);
  assert.ok(!html.includes('<details class="song-details" open'));
});

test("groups songs under their source musician and the correct destination", () => {
  const graph = createRouteFinder(
    credits({
      shared: ["A", "B", "C"],
      alternative: ["A", "B"],
      finishB: ["B", "D"],
      finishC: ["C", "D"],
    }),
  )("A", "D");
  const html = renderRoutes(
    graph,
    "A",
    "D",
    ["A", "B", "C", "D"].map((_id) => ({ _id, names: [_id] })),
    ["shared", "alternative", "finishB", "finishC"].map((_id) => ({
      _id,
      names: [_id],
      artists: [],
      releases: [],
    })),
  );
  const groups = [
    ...html.matchAll(
      /<section class="song-connection"><h3>(.*?)<\/h3>(.*?)<\/section>/g,
    ),
  ];
  assert.deepEqual(
    groups.map((group) => group[1]),
    ["To B · 2 songs", "To C · 1 song", "To D · 1 song", "To D · 1 song"],
  );
  assert.equal(
    (html.match(/<summary>Connecting songs<\/summary>/g) ?? []).length,
    3,
  );
  assert.match(groups[0][2], /alternative/);
  assert.match(groups[0][2], /shared/);
  assert.match(groups[1][2], /shared/);
  assert.ok(!groups[1][2].includes("alternative"));
  assert.match(groups[2][2], /finishB/);
  assert.match(groups[3][2], /finishC/);
  assert.match(
    html,
    /data-next="\[&quot;individual:B&quot;,&quot;individual:C&quot;\]"/,
  );
});
