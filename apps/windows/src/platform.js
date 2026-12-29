"use strict";
// Electron remains the reference runner for the legacy regression suite.
module.exports = require("node:worker_threads").isMainThread ? require("electron") : require("../host/runtime.cjs");
