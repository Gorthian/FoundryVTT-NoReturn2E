import test from "node:test";
import assert from "node:assert/strict";
import { resolveAim } from "../module/data/creature-rules.mjs";

const JUNK = [undefined, null, "", 0, NaN, "abc", -1, [], {}];

test("resolveAim: Nahkampf-Beispiel – random + half → half", () => {
  assert.equal(resolveAim("random", "half"), "half");
});

test("resolveAim: random + zone → zone; half + zone → zone", () => {
  assert.equal(resolveAim("random", "zone"), "zone");
  assert.equal(resolveAim("half", "zone"), "zone");
});

test("resolveAim: Maximum statt Summe – zone + half bleibt zone, exact bleibt exact", () => {
  assert.equal(resolveAim("zone", "half"), "zone");
  assert.equal(resolveAim("zone", "zone"), "zone");
  assert.equal(resolveAim("half", "half"), "half");
  assert.equal(resolveAim("exact", "half"), "exact");
  assert.equal(resolveAim("exact", "zone"), "exact");
});

test("resolveAim: ohne Feld / flat / unbekannte Stufe → Wahl unverändert", () => {
  for (const t of ["", "flat", ...JUNK]) {
    assert.equal(resolveAim("random", t), "random", String(t));
    assert.equal(resolveAim("half", t), "half", String(t));
    assert.equal(resolveAim("exact", t), "exact", String(t));
  }
});

test("resolveAim: ungültige manuelle Wahl gilt als random", () => {
  for (const m of JUNK) {
    assert.equal(resolveAim(m, ""), "random", String(m));
    assert.equal(resolveAim(m, "half"), "half", String(m));
    assert.equal(resolveAim(m, "zone"), "zone", String(m));
  }
  assert.equal(resolveAim("toString", "half"), "half");
});
