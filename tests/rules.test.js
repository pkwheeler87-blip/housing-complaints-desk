const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("./load.js");

/* ---------- 1. Bank holiday list ---------- */
test("every bank holiday in the list falls on a weekday", () => {
  for (const d of T.BANK) { const g = T.parse(d).getDay(); assert.ok(g !== 0 && g !== 6, d + " is a weekend"); }
});
test("each listed year has the eight England bank holidays", () => {
  const by = {}; for (const d of T.BANK) by[d.slice(0, 4)] = (by[d.slice(0, 4)] || 0) + 1;
  for (const y of Object.keys(by)) assert.equal(by[y], 8, y + " has " + by[y]);
});
test("the bank holiday list reaches at least 12 months ahead", () => {
  const last = [...T.BANK].sort().pop();
  const ahead = new Date(); ahead.setFullYear(ahead.getFullYear() + 1);
  assert.ok(last >= T.iso(ahead), "Add next year's bank holidays: the list ends " + last);
});

/* ---------- 2. Working-day sums, each worked out by hand ---------- */
const sums = [
  ["plain week", "2026-03-02", 5, "2026-03-09"],
  ["from a Friday", "2026-03-06", 5, "2026-03-13"],
  ["received on a Saturday", "2026-03-07", 5, "2026-03-13"],
  ["received on a Sunday", "2026-03-08", 5, "2026-03-13"],
  ["across Easter 2026", "2026-04-02", 5, "2026-04-13"],
  ["across the clock change and Good Friday", "2026-03-27", 5, "2026-04-07"],
  ["across early May bank holiday", "2026-05-01", 10, "2026-05-18"],
  ["across Christmas 2026", "2026-12-21", 5, "2026-12-30"],
  ["across New Year 2027", "2026-12-31", 10, "2027-01-15"],
  ["across August bank holiday 2027", "2027-08-27", 5, "2027-09-06"],
  ["across Christmas 2027 into 2028", "2027-12-23", 5, "2028-01-04"],
  ["across 29 February 2028", "2028-02-25", 5, "2028-03-03"],
  ["stage 2, twenty days", "2026-06-01", 20, "2026-06-29"],
  ["stage 2 with the full extension", "2026-06-01", 40, "2026-07-27"],
  ["one day before a bank holiday", "2026-05-22", 1, "2026-05-26"],
];
for (const [name, from, n, want] of sums)
  test("working days: " + name, () => assert.equal(T.addWD(from, n), want));

test("a deadline never lands on a weekend or bank holiday (every start date, 2026 to 2028)", () => {
  for (let d = T.parse("2026-01-01"); T.iso(d) <= "2028-10-31"; d.setDate(d.getDate() + 1))
    for (const n of [1, 5, 10, 20, 40]) assert.ok(T.isWD(T.addWD(T.iso(d), n)), T.iso(d) + " +" + n);
});
test("counting back the days to a deadline gives the same number (every start date)", () => {
  for (let d = T.parse("2026-01-01"); T.iso(d) <= "2028-10-31"; d.setDate(d.getDate() + 1))
    for (const n of [1, 5, 10, 20, 40]) assert.equal(T.wdBetween(T.iso(d), T.addWD(T.iso(d), n)), n, T.iso(d) + " +" + n);
});
test("a later start never gives an earlier deadline", () => {
  let prev = "";
  for (let d = T.parse("2026-01-01"); T.iso(d) <= "2028-10-31"; d.setDate(d.getDate() + 1)) {
    const due = T.addWD(T.iso(d), 10); assert.ok(due >= prev, T.iso(d)); prev = due;
  }
});
test("no working days are counted backwards", () => {
  assert.equal(T.wdBetween("2026-03-10", "2026-03-10"), 0);
  assert.equal(T.wdBetween("2026-03-10", "2026-03-02"), 0);
});

/* ---------- 3. The Code's time limits ---------- */
test("the limits match the Code: 5, 10 (+10), 20 (+20)", () => {
  assert.deepEqual({ ...T.RULES }, { ack: 5, s1: 10, s1ext: 10, s2: 20, s2ext: 20 });
});
test("new complaint: acknowledgement due 5 working days from receipt", () => {
  const s = T.stateOf({ received: "2026-03-02" }, "2026-03-03");
  assert.equal(s.label, "Acknowledge"); assert.equal(s.due, "2026-03-09"); assert.equal(s.stage, 1);
});
test("stage 1 clock runs from the acknowledgement, not from receipt", () => {
  const s = T.stateOf({ received: "2026-03-02", ack1: "2026-03-04" }, "2026-03-05");
  assert.equal(s.label, "Stage 1 response"); assert.equal(s.due, "2026-03-18");
});
test("an extension moves the stage 1 deadline by exactly that many working days", () => {
  const s = T.stateOf({ received: "2026-03-02", ack1: "2026-03-04", ext1: { days: 10 } }, "2026-03-05");
  assert.equal(s.due, "2026-04-01");
});
test("stage 2: acknowledgement due 5 working days from the request", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-04", r1: { sent: "2026-03-18" }, esc: "2026-06-01" };
  const s = T.stateOf(c, "2026-06-02");
  assert.equal(s.label, "Acknowledge stage 2"); assert.equal(s.due, "2026-06-08"); assert.equal(s.stage, 2);
});
test("stage 2 clock runs from its own acknowledgement: 20 working days, 40 with extension", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-04", r1: { sent: "2026-03-18" }, esc: "2026-05-28", ack2: "2026-06-01" };
  assert.equal(T.stateOf(c, "2026-06-02").due, "2026-06-29");
  assert.equal(T.stateOf({ ...c, ext2: { days: 20 } }, "2026-06-02").due, "2026-07-27");
});
test("on the deadline day a case is not late; the next day it is", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-04" };
  assert.notEqual(T.stateOf(c, "2026-03-18").tone, "late");
  assert.equal(T.stateOf(c, "2026-03-19").tone, "late");
});
test("a case is flagged as due soon in its last two working days", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-04" };
  assert.equal(T.stateOf(c, "2026-03-13").tone, "ok");
  assert.equal(T.stateOf(c, "2026-03-16").tone, "soon");
  assert.equal(T.stateOf(c, "2026-03-18").tone, "soon");
});
test("an answered or declined case has no running clock", () => {
  assert.equal(T.stateOf({ received: "2026-03-02", ack1: "2026-03-04", r1: { sent: "2026-03-10" } }, "2026-09-01").open, false);
  assert.equal(T.stateOf({ received: "2026-03-02", refused: "Already decided by a court" }, "2026-09-01").open, false);
});

/* ---------- 4. On-time record for the yearly report ---------- */
test("sent on the deadline counts as on time, a day after counts as late", () => {
  const base = { received: "2026-03-02", ack1: "2026-03-09" };
  assert.equal(T.timing(base).ack1, true);
  assert.equal(T.timing({ ...base, ack1: "2026-03-10" }).ack1, false);
  assert.equal(T.timing({ ...base, r1: { sent: "2026-03-23" } }).r1, true);
  assert.equal(T.timing({ ...base, r1: { sent: "2026-03-24" } }).r1, false);
});
test("an agreed extension is honoured in the on-time record", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-09", ext1: { days: 10 }, r1: { sent: "2026-04-08" } };
  assert.equal(T.timing(c).r1, true);
  assert.equal(T.timing({ ...c, r1: { sent: "2026-04-09" } }).r1, false);
});
test("stage 2 on-time record uses the stage 2 dates", () => {
  const c = { received: "2026-03-02", ack1: "2026-03-04", r1: { sent: "2026-03-18" }, esc: "2026-06-01", ack2: "2026-06-08", r2: { sent: "2026-07-06" } };
  assert.deepEqual({ ...T.timing(c) }, { ack1: true, r1: true, ack2: true, r2: true });
  assert.equal(T.timing({ ...c, ack2: "2026-06-09" }).ack2, false);
  assert.equal(T.timing({ ...c, r2: { sent: "2026-07-07" } }).r2, false);
});

/* ---------- 5. Decisions on each point ---------- */
const pt = (finding, reasons = "Because of the repair log.", remedy = "") => ({ issue: "The boiler repair", finding, reasons, remedy });
test("overall decision follows the points", () => {
  assert.equal(T.overall({ points: [pt("upheld"), pt("upheld")] }), "upheld");
  assert.equal(T.overall({ points: [pt("not upheld"), pt("not upheld")] }), "not upheld");
  assert.equal(T.overall({ points: [pt("upheld"), pt("not upheld")] }), "partly upheld");
  assert.equal(T.overall({ points: [pt("partly upheld")] }), "partly upheld");
});
test("no overall decision until every point has a finding", () => {
  assert.equal(T.overall({ points: [pt("upheld"), pt("")] }), "");
  assert.equal(T.overall({}), "");
});

/* ---------- 6. Nothing goes out until the response is complete ---------- */
const full = () => ({
  c: { ref: "C-1", resident: "Ms Example Resident", received: "2026-03-02", ack1: "2026-03-04", definition: "The boiler was not repaired for three weeks.", outcome: "A repair and an apology", handler1: "A Officer" },
  r: { points: [pt("upheld", "The log shows three missed visits.", "We apologise and will pay £50 for the delay.")], outstanding: "Engineer booked for 12 March 2026." },
});
test("a complete response can be marked as sent", () => { const { c, r } = full(); assert.equal(T.canSend(c, r, 1), true); });
const gaps = [
  ["no description of the complaint", (c, r) => { c.definition = "  "; }],
  ["no points decided", (c, r) => { r.points = []; }],
  ["a point without a finding", (c, r) => { r.points.push(pt("")); }],
  ["a point without reasons", (c, r) => { r.points[0].reasons = " "; }],
  ["no remedy", (c, r) => { r.points[0].remedy = ""; }],
  ["nothing about outstanding actions", (c, r) => { r.outstanding = ""; }],
];
for (const [name, breakIt] of gaps)
  for (const stage of [1, 2])
    test("cannot be marked as sent with " + name + " (stage " + stage + ")", () => {
      const { c, r } = full(); breakIt(c, r); assert.equal(T.canSend(c, r, stage), false);
    });
test("an empty response cannot be marked as sent", () => {
  assert.equal(T.canSend({}, {}, 1), false); assert.equal(T.canSend({}, undefined, 2), false);
});

/* ---------- 7. What the letters must say ---------- */
const cfg = { landlord: "Example Almshouse Charity", officer: "A Officer", contact: "01234 567890", ombPhone: "0300 111 3000", ombEmail: "info@example.org", ombPost: "PO Box 1, Example" };
test("a complete stage 1 response has every part the Code requires and no gaps", () => {
  const { c, r } = full(); r.sent = "2026-03-10"; c.r1 = r;
  const L = T.responseLetter(c, cfg, 1);
  for (const part of ["stage 1 response", c.definition, "Your complaint is upheld", "three missed visits", "£50", "12 March 2026", "stage 2", "You do not need to give a reason", "Ms Example Resident", "C-1"])
    assert.ok(L.includes(part), "missing: " + part);
  assert.ok(!L.includes("[missing]") && !L.includes("[reasons missing]"));
});
test("a stage 2 response says it is final and gives the Ombudsman's details", () => {
  const { c, r } = full(); r.sent = "2026-07-01"; c.r2 = r; c.handler2 = "B Reviewer";
  const L = T.responseLetter(c, cfg, 2);
  for (const part of ["final response", "Housing Ombudsman", cfg.ombPhone, cfg.ombEmail, cfg.ombPost, "B Reviewer"]) assert.ok(L.includes(part), "missing: " + part);
  assert.ok(!L.includes("ask us to look at your complaint again at stage 2"));
});
test("an incomplete response shows its gaps in the letter", () => {
  assert.ok(T.responseLetter({ ref: "C-2", resident: "Mr Example" }, cfg, 1).includes("[missing]"));
});
test("the acknowledgement gives the response date the Code sets", () => {
  const { c } = full();
  assert.ok(T.ackLetter(c, cfg, 1).includes("18 Mar 2026"));
  const c2 = { ...c, esc: "2026-05-28", ack2: "2026-06-01", handler2: "B Reviewer" };
  const L = T.ackLetter(c2, cfg, 2);
  assert.ok(L.includes("29 Jun 2026")); assert.ok(L.includes("not involved at stage 1"));
});
test("an extension notice gives the new date, the reason and the Ombudsman's details", () => {
  const { c } = full(); c.ext1 = { days: 10, reason: "Waiting for the surveyor's report.", update: "2026-03-25" };
  const L = T.extLetter(c, cfg, 1);
  for (const part of ["1 Apr 2026", "surveyor", "25 Mar 2026", cfg.ombPhone, cfg.ombEmail]) assert.ok(L.includes(part), "missing: " + part);
});
test("a decline letter gives the reason and the route to the Ombudsman", () => {
  const L = T.refuseLetter({ ref: "C-3", resident: "Mr Example", received: "2026-03-02", refused: "The matter is more than 12 months old." }, cfg);
  for (const part of ["12 months old", "Housing Ombudsman", cfg.ombPhone]) assert.ok(L.includes(part), "missing: " + part);
});
