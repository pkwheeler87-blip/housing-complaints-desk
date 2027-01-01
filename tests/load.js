// Loads the rule, date, case-state and letter functions straight out of index.html,
// so the tests run against the code that is actually served.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const start = html.indexOf("/* ---------- Rules from the Housing Ombudsman");
const end = html.indexOf("/* ---------- Small DOM helper");
if (start < 0 || end < 0 || end < start) throw new Error("Could not find the rules section in index.html");

const names = ["RULES", "BANK", "iso", "parse", "isWD", "addWD", "wdBetween", "stateOf", "timing",
  "ackLetter", "responseLetter", "extLetter", "refuseLetter", "pointsOf", "overall", "remedyText",
  "findingsText", "needFor", "canSend"];
const code = '"use strict";\n' + html.slice(start, end) + "\n({" + names.join(",") + "})";
module.exports = vm.runInNewContext(code, { Date, JSON, Math, Set, String, Number, Object, Array });
