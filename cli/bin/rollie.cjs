#!/usr/bin/env node
"use strict";
// Old JavaScript on purpose: an older Node has to be able to read this far to
// be told what it needs.
var major = parseInt(process.versions.node.split(".")[0], 10);
if (major < 22) {
  process.stderr.write(
    "rollie needs Node 22 or newer. This is Node " +
      process.versions.node +
      ".\n",
  );
  process.exit(1);
}
import("../dist/main.js").then(
  function (m) {
    return m.main();
  },
  function (e) {
    process.stderr.write("rollie did not start: " + e.message + "\n");
    process.exit(1);
  },
);
