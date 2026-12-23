import test from "node:test";
import assert from "node:assert/strict";
import {
  totalAlk, effectiveAlk, resolveDrinkCheck, blackoutResult, giftresistenzBonus, leberbrand, alcoholMalusFromEffects
} from "../module/data/alcohol-rules.mjs";

const BAD = [0, -3, NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];

test("Summe der ALK-Werte", () => {
  assert.equal(totalAlk([8, 12]), 20);
  assert.equal(totalAlk([{ alk: 8 }, { alk: "12" }]), 20);
  assert.equal(totalAlk([8, -5, NaN, "", undefined, null]), 8);
  for (const v of [undefined, null, "", NaN, 5, {}]) assert.equal(totalAlk(v), 0);
  assert.equal(totalAlk([]), 0);
});

test("Abbau: −10 je Stunde, nie negativ", () => {
  assert.equal(effectiveAlk(20, 0), 20);
  assert.equal(effectiveAlk(20, 1), 10);
  assert.equal(effectiveAlk(20, 2), 0);
  assert.equal(effectiveAlk(20, 5), 0);
  assert.equal(effectiveAlk(20, 1.5), 5);
  for (const v of BAD) assert.equal(effectiveAlk(v, 1), 0, String(v));
  assert.equal(effectiveAlk(20, undefined), 20);
  assert.equal(effectiveAlk(20, -3), 20);
});

test("Saufen-Probe: Erfolg, Misslingen, Ohnmacht", () => {
  assert.deepEqual(resolveDrinkCheck({ result: 20, alk: 20 }),
    { success: true, malusDice: 0, malusHours: 0, margin: 0, fainted: false, faintHours: 0 });
  const fail = resolveDrinkCheck({ result: 15, alk: 20, faintDice: [3, 4] });
  assert.equal(fail.success, false);
  assert.equal(fail.malusDice, 1);
  assert.equal(fail.malusHours, 1);
  assert.equal(fail.fainted, false);
  assert.equal(fail.faintHours, 0);
  const edge = resolveDrinkCheck({ result: 10, alk: 20, faintDice: [3, 4] });
  assert.equal(edge.fainted, true);
  assert.equal(edge.faintHours, 7);
  assert.equal(resolveDrinkCheck({ result: 11, alk: 20, faintDice: [6, 6] }).fainted, false);
  assert.equal(resolveDrinkCheck({ result: 0, alk: 20 }).faintHours, 0);
  assert.equal(resolveDrinkCheck({ result: 0, alk: 20, faintDice: [9, 6] }).faintHours, 12);
});

test("Saufen-Probe: Randfälle", () => {
  assert.equal(resolveDrinkCheck().success, true);
  for (const v of BAD) {
    assert.equal(resolveDrinkCheck({ result: v, alk: 5 }).success, false, String(v));
    assert.equal(resolveDrinkCheck({ result: 5, alk: v }).success, true, String(v));
  }
});

test("Blackout: nur bei 1", () => {
  assert.deepEqual(blackoutResult(1), { organismus: -1 });
  for (const d of [2, 3, 4, 5, 6, ...BAD]) assert.equal(blackoutResult(d).organismus, 0, String(d));
});

test("Giftresistenz: +2W je Stufe", () => {
  assert.equal(giftresistenzBonus(3), 6);
  assert.equal(giftresistenzBonus(1), 2);
  for (const v of BAD) assert.equal(giftresistenzBonus(v), 0, String(v));
});

test("Leberbrand: ALK +10, Zone 7 und 12", () => {
  const l = leberbrand(8);
  assert.equal(l.alk, 18);
  assert.deepEqual(l.damage.map(d => d.zone), [7, 12]);
  assert.equal(leberbrand(undefined).alk, 10);
});

test("Alkoholmalus aus Effekten", () => {
  const fx = [
    { disabled: false, flags: { noreturn: { alcohol: true } }, changes: [{ key: "system.timedMalus", value: 1 }] },
    { disabled: true, flags: { noreturn: { alcohol: true } }, changes: [{ key: "system.timedMalus", value: 1 }] },
    { disabled: false, flags: {}, changes: [{ key: "system.timedMalus", value: 2 }] }
  ];
  assert.equal(alcoholMalusFromEffects(fx), 1);
  for (const v of [undefined, null, [], [null]]) assert.equal(alcoholMalusFromEffects(v), 0);
});
