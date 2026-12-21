import test from "node:test";
import assert from "node:assert/strict";
import {
  anlaufBonusDice, jumpDistance, zeroGMovement, negotiationPriceFactor,
  inspirationBonusDice, canInspire, skillRuleNote
} from "../module/data/skill-rules.mjs";

const BAD = [0, -3, NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];

test("Anlauf: +1 Bonuswürfel je 10 Punkte", () => {
  assert.equal(anlaufBonusDice(27), 2);
  assert.equal(anlaufBonusDice(9), 0);
  assert.equal(anlaufBonusDice(10), 1);
  assert.equal(anlaufBonusDice("30"), 3);
  for (const v of BAD) assert.equal(anlaufBonusDice(v), 0, String(v));
});

test("Springen: Ergebnis ÷ 5 m", () => {
  assert.equal(jumpDistance(23), 4);
  assert.equal(jumpDistance(4), 0);
  assert.equal(jumpDistance(5), 1);
  for (const v of BAD) assert.equal(jumpDistance(v), 0, String(v));
});

test("Zero-G: (BE + Zero-G) ÷ 2", () => {
  assert.equal(zeroGMovement(5, 4), 4);
  assert.equal(zeroGMovement(5, 0), 2);
  assert.equal(zeroGMovement(4, 4), 4);
  assert.equal(zeroGMovement(5, undefined), 2);
  assert.equal(zeroGMovement(-5, 4), 2);
  assert.equal(zeroGMovement(NaN, ""), 0);
  assert.equal(zeroGMovement(), 0);
});

test("Verhandeln: Preisfaktor 1 ∓ 0,01 je Punkt", () => {
  assert.equal(negotiationPriceFactor(12), 0.88);
  assert.equal(negotiationPriceFactor(-5), 1.05);
  assert.equal(negotiationPriceFactor(0), 1);
  assert.equal(negotiationPriceFactor(150), 0);
  for (const v of [NaN, "", undefined, null, "abc"]) assert.equal(negotiationPriceFactor(v), 1, String(v));
});

test("Verhandeln: negative Differenz → Faktor > 1 ist gewollt (Aufpreis)", () => {
  assert.equal(negotiationPriceFactor(-5), 1.05);
  assert.ok(negotiationPriceFactor(-1) > 1);
});

test("Inspirieren: +1 Bonuswürfel je 20 Punkte", () => {
  assert.equal(inspirationBonusDice(45), 2);
  assert.equal(inspirationBonusDice(19), 0);
  assert.equal(inspirationBonusDice(20), 1);
  for (const v of BAD) assert.equal(inspirationBonusDice(v), 0, String(v));
});

test("canInspire: nur eine Inspiration je Ziel", () => {
  assert.equal(canInspire(true), false);
  assert.equal(canInspire(1), false);
  for (const v of [false, undefined, null, 0, ""]) assert.equal(canInspire(v), true, String(v));
});

test("skillRuleNote: Hinweise je Fertigkeit", () => {
  assert.deepEqual(skillRuleNote("rennen", 27), { key: "anlauf", value: 2 });
  assert.equal(skillRuleNote("rennen", 9), null);
  assert.deepEqual(skillRuleNote("springen", 23), { key: "jump", value: 4 });
  assert.deepEqual(skillRuleNote("inspirieren", 45), { key: "inspire", value: 2 });
  assert.equal(skillRuleNote("inspirieren", 10), null);
  assert.equal(skillRuleNote("schiessen", 50), null);
  assert.equal(skillRuleNote(undefined, NaN), null);
  // pool.mjs übergibt das Endergebnis (nach Multiplikator/Leiden-Halbierung), nicht den Rohwert:
  assert.equal(skillRuleNote("springen", Math.floor(46 / 2)).value, 4);
  // Unterstützende Aktion erzeugt keinen Hinweis (nur ±Wert):
  assert.equal(skillRuleNote("unterstuetzen", 50), null);
  assert.deepEqual(skillRuleNote("springen", NaN), { key: "jump", value: 0 });
});
