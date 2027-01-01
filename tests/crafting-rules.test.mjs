import test from "node:test";
import assert from "node:assert/strict";
import {
  craftingMwOrientation, craftingRegularMw, craftingExcessBonus, toolQualityDice, canRerollPool
} from "../module/data/crafting-rules.mjs";

test("canRerollPool: Crafting nie, sonst nur mit Reroll-Daten und Adrenalin/Meditation", () => {
  assert.equal(canRerollPool({ hasRerollData: true, crafting: true, adrenalinLeft: 3, meditationLeft: 3 }), false);
  assert.equal(canRerollPool({ hasRerollData: true, adrenalinLeft: 1 }), true);
  assert.equal(canRerollPool({ hasRerollData: true, meditationLeft: 2 }), true);
  assert.equal(canRerollPool({ hasRerollData: true, adrenalinLeft: 0, meditationLeft: 0 }), false);
  assert.equal(canRerollPool({ hasRerollData: false, adrenalinLeft: 2 }), false);
  assert.equal(canRerollPool(), false);
});

const BAD = [NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];

test("MW: TS 3 → Orientierung 30, regulär 50", () => {
  assert.equal(craftingMwOrientation(3), 30);
  assert.equal(craftingRegularMw(3), 50);
  assert.equal(craftingMwOrientation("3"), 30);
});

test("MW: 0, negativ und ungültig", () => {
  assert.equal(craftingMwOrientation(0), 0);
  assert.equal(craftingRegularMw(0), 20);
  assert.equal(craftingMwOrientation(-2), 0);
  assert.equal(craftingRegularMw(-2), 20);
  for (const b of BAD) {
    assert.equal(craftingMwOrientation(b), 0, String(b));
    assert.equal(craftingRegularMw(b), 20, String(b));
  }
});

test("Überschuss: 23 → 2 Stufen, +2W, +10, −20 %", () => {
  assert.deepEqual(craftingExcessBonus(23), { steps: 2, bonusDice: 2, bonusDamageOrStability: 10, durationReductionPct: 20 });
});

test("Überschuss: 9 → 0 Stufen; 10 → 1 Stufe", () => {
  assert.equal(craftingExcessBonus(9).steps, 0);
  assert.equal(craftingExcessBonus(10).steps, 1);
});

test("Überschuss: 95 → 9 Stufen, Dauer-Reduktion max. 90 %; 120 bleibt bei 90 %", () => {
  const r = craftingExcessBonus(95);
  assert.equal(r.steps, 9);
  assert.equal(r.durationReductionPct, 90);
  const big = craftingExcessBonus(120);
  assert.equal(big.steps, 12);
  assert.equal(big.bonusDice, 12);
  assert.equal(big.durationReductionPct, 90);
});

test("Überschuss: 0, negativ und ungültig → 0 Stufen", () => {
  const zero = { steps: 0, bonusDice: 0, bonusDamageOrStability: 0, durationReductionPct: 0 };
  assert.deepEqual(craftingExcessBonus(0), zero);
  assert.deepEqual(craftingExcessBonus(-15), zero);
  for (const b of BAD) assert.deepEqual(craftingExcessBonus(b), zero, String(b));
});

test("Werkzeugqualität: Bereich −2…+3, Klemmen, ungültig → 0", () => {
  for (const q of [-2, -1, 0, 1, 2, 3]) assert.equal(toolQualityDice(q), q);
  assert.equal(toolQualityDice(4), 3);
  assert.equal(toolQualityDice(-5), -2);
  assert.equal(toolQualityDice("2"), 2);
  assert.equal(toolQualityDice("-1"), -1);
  for (const b of BAD) assert.equal(toolQualityDice(b), 0, String(b));
});
