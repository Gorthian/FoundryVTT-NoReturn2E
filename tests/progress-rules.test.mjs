import test from "node:test";
import assert from "node:assert/strict";
import { observationCost, hasObservationEffect, traitLimitCheck, buyTrait } from "../module/data/progress-rules.mjs";

const BAD = [0, -3, NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];
const cc = { observed: true, effects: ["copycat"] };

test("Copy Cat beobachtet: 8 -> 6, 2 -> 1 (Min 1), 1 -> 1", () => {
  assert.equal(observationCost(8, cc), 6);
  assert.equal(observationCost(2, cc), 1);
  assert.equal(observationCost(1, cc), 1);
  assert.equal(observationCost(8, { observed: true, effects: ["", "skillmaster"] }), 6);
});

test("Ohne Haken oder ohne Effekt unverändert", () => {
  assert.equal(observationCost(8), 8);
  assert.equal(observationCost(8, { observed: false, effects: ["copycat"] }), 8);
  assert.equal(observationCost(8, { observed: true, effects: ["athlete"] }), 8);
  assert.equal(observationCost(8, { observed: "true", effects: ["copycat"] }), 8);
});

test("Reihenfolge: Butterfly-Halbierung -> PNS -2 -> Copy Cat -2 (je min. 1)", () => {
  // Basis 12: Butterfly ceil(12/2)=6, PNS 4, Copy Cat 2
  const afterPns = Math.max(1, Math.ceil(12 / 2) - 2);
  assert.equal(afterPns, 4);
  assert.equal(observationCost(afterPns, cc), 2);
});

test("observationCost: Randfälle werfen nicht, Ergebnis >= 1", () => {
  for (const v of BAD) {
    assert.ok(observationCost(v, cc) >= 1, String(v));
    assert.ok(observationCost(v) >= 1, String(v));
  }
  assert.equal(observationCost(5, { observed: true, effects: null }), 5);
  assert.equal(observationCost(5, undefined), 5);
  assert.equal(observationCost(5, { observed: true, effects: "copycat" }), 5);
});

test("hasObservationEffect", () => {
  assert.equal(hasObservationEffect("copycat", ""), true);
  assert.equal(hasObservationEffect("", undefined), false);
  assert.equal(hasObservationEffect(["skillmaster"]), true);
  assert.equal(hasObservationEffect(), false);
});

test("Merkmal-Obergrenze 6", () => {
  assert.deepEqual(traitLimitCheck(5), { ok: true, over: 0 });
  assert.deepEqual(traitLimitCheck(6), { ok: true, over: 0 });
  assert.deepEqual(traitLimitCheck(7), { ok: false, over: 1 });
  assert.deepEqual(traitLimitCheck(9), { ok: false, over: 3 });
  for (const v of BAD) assert.equal(traitLimitCheck(v).ok, true, String(v));
  assert.deepEqual(traitLimitCheck(7, NaN), { ok: false, over: 1 });
});

test("Merkmal kaufen: 15 -> 0, 14 -> Fehler, 30 -> 15", () => {
  assert.deepEqual(buyTrait({ current: 15, total: 20 }), { ok: true, newCurrent: 0, newTotal: 35, error: null });
  assert.deepEqual(buyTrait({ current: 14, total: 20 }), { ok: false, newCurrent: 14, newTotal: 20, error: "notEnough" });
  assert.deepEqual(buyTrait({ current: 30, total: 0 }), { ok: true, newCurrent: 15, newTotal: 15, error: null });
});

test("Merkmal kaufen: Randfälle ändern nichts und werfen nicht", () => {
  for (const v of BAD) {
    const r = buyTrait({ current: v, total: v });
    assert.equal(r.ok, false, String(v));
    assert.equal(r.newCurrent, 0);
    assert.equal(r.newTotal, 0);
  }
  assert.equal(buyTrait().ok, false);
  assert.equal(buyTrait(null).ok, false);
  assert.equal(buyTrait({ current: 20, total: 5 }, 0).error, "invalid");
  assert.equal(buyTrait({ current: -20, total: 5 }).ok, false);
});
