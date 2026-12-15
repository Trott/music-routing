"use strict";

const express = require("express");
const { search } = require("music-routes-search");
const escape = require("escape-html");
const app = express();
const fs = require("fs");
const path = require("path");
const { Worker } = require("worker_threads");

const { renderRoutes } = require("../lib/render-routes");
const allIndividuals = require("music-routes-data/data/individuals.json");
const allTracks = require("music-routes-data/data/tracks.json");

const indexHtml = fs.readFileSync(
  path.join(__dirname, "..", "views", "/index.html"),
);

app.use(express.static(path.join(__dirname, "..", "public")));

app.get("/musicians.json", function (req, res) {
  res.json(allIndividuals.map(({ _id, names }) => ({ id: _id, names })));
});

app.get("/", function (req, res) {
  return res.send(indexHtml.toString());
});

app.get("/go", function (req, res) {
  res.type("html");
  if (!req.query.start || !req.query.end) {
    return res.send("Missing start or end. Please try again.");
  }

  const start = resolveMusician(req.query.startId, req.query.start);
  if (!start) {
    return res.send(
      `Could not find <b>${escape(req.query.start)}</b>. Sorry! The data set is limited.`,
    );
  }

  const end = resolveMusician(req.query.endId, req.query.end);
  if (!end) {
    return res.send(
      `Could not find <b>${escape(req.query.end)}</b>. Sorry! The data set is limited.`,
    );
  }

  const worker = new Worker(path.join(__dirname, "..", "route-worker.js"), {
    workerData: { start: start.ref, end: end.ref },
  });
  let finished = false;
  const timeout = setTimeout(
    () => fail("The route search took too long. Please try again."),
    25000,
  );
  function cleanup() {
    finished = true;
    clearTimeout(timeout);
    worker.terminate();
  }
  function fail(message) {
    if (finished) return;
    cleanup();
    res
      .status(503)
      .send(`${escape(message)} <a href="/">Try another search</a>`);
  }
  worker.once("error", () => fail("Could not complete the route search."));
  worker.once("exit", () => {
    if (!finished) fail("The route search stopped unexpectedly.");
  });
  worker.once("message", (graph) => {
    if (finished) return;
    cleanup();
    res.send(
      renderRoutes(graph, start.ref, end.ref, allIndividuals, allTracks),
    );
  });
  res.once("close", cleanup);
});

function searchForMusician(searchString) {
  const result = search(searchString, "individual");
  return result[0];
}

function resolveMusician(id, name) {
  if (id !== undefined) {
    const individual = allIndividuals.find(
      (individual) => individual._id === id,
    );
    return individual && { ref: individual._id };
  }
  return searchForMusician(name);
}

const port = process.env.PORT || 8080;
app.listen(port, (err) => {
  // TODO: offline right now, check that `err` is even a thing here
  if (err) {
    throw err;
  }
  console.log(`Now serving at http://localhost:${port}/.`);
});
