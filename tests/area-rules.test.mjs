import test from "node:test";
import assert from "node:assert/strict";
import {
  toMeters, parseRadius, isInRadius, sprayCone, spraySphere, raisePierceCategory
} from "../module/data/area-rules.mjs";

const BAD = [NaN, "", "   ", undefined, null, false, true, [], {}, -1, "abc", "-3", Infinity];

test("parseRadius: gültige Formate", () => {
  assert.equal(parseRadius("3"), 3);
  assert.equal(parseRadius("3 m"), 3);
  assert.equal(parseRadius("3,5"), 3.5);
  assert.equal(parseRadius(4), 4);
});

test("parseRadius/toMeters: ungültig → 0", () => {
  for (const v of [...BAD, "0", 0]) {
    assert.equal(parseRadius(v), 0, String(v));
    assert.equal(toMeters(v), 0, String(v));
  }
});

test("isInRadius: Grenzfälle", () => {
  assert.equal(isInRadius(3.0, "3 m"), true);
  assert.equal(isInRadius(3.1, "3 m"), false);
  assert.equal(isInRadius("2", "3"), true);
  assert.equal(isInRadius(" 3 ", "3"), true);
  assert.equal(isInRadius(0, "abc"), true);
  assert.equal(isInRadius(0.1, "abc"), false);
  for (const d of BAD) assert.equal(isInRadius(d, "3"), false, String(d));
});

test("sprayCone: Reichweite 5", () => {
  assert.equal(sprayCone(4.9, { range: 5 }), "in");
  assert.equal(sprayCone(5, { range: 5 }), "in");
  assert.equal(sprayCone(5.1, { range: 5 }), "out");
  for (const d of BAD) assert.equal(sprayCone(d, { range: 5 }), "out", String(d));
  for (const s of [undefined, null, {}, { range: 0 }, { range: -2 }, { range: NaN }, { range: "" }]) {
    assert.equal(sprayCone(1, s), "out");
  }
});

test("spraySphere: Ø 4 → Radius 2", () => {
  assert.equal(spraySphere(2, { diameter: 4 }), "in");
  assert.equal(spraySphere(2.1, { diameter: 4 }), "out");
  for (const d of BAD) assert.equal(spraySphere(d, { diameter: 4 }), "out", String(d));
  assert.equal(spraySphere(0, { diameter: 0 }), "out");
  assert.equal(spraySphere(0, undefined), "out");
});

test("raisePierceCategory: Gatling", () => {
  assert.equal(raisePierceCategory("A"), "B");
  assert.equal(raisePierceCategory("B"), "C");
  assert.equal(raisePierceCategory("C"), "all");
  assert.equal(raisePierceCategory("all"), "all");
  assert.equal(raisePierceCategory(""), "");
  assert.equal(raisePierceCategory("", { armorPiercing: true }), "A");
  for (const v of [undefined, null, NaN, "x"]) assert.equal(raisePierceCategory(v), "", String(v));
  assert.equal(raisePierceCategory("B", { order: ["", "A", "B"] }), "B");
});
