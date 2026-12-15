"use strict";

const { parentPort, workerData } = require("node:worker_threads");
const { createRouteFinder } = require("./lib/route-graph");
const credits = require("music-routes-data/data/individual_track.json");
parentPort.postMessage(
  createRouteFinder(credits)(workerData.start, workerData.end),
);
