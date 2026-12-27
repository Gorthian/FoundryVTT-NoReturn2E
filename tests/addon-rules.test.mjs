import test from "node:test";
import assert from "node:assert/strict";
import { addonBonuses, effectiveRd, recoilMalusDice, reducedAimMalus } from "../module/data/addon-rules.mjs";

const W = "weapon1";
const item = (sys) => ({ system: { attachedTo: W, equipped: true, disabled: false, addonRd: 0, addonAimReduce: 0, ...sys } });
const JUNK = [undefined, null, "", NaN, "abc", -1, -5, Infinity, [], {}];

test("addonBonuses: Summe, Zweibein + Dreibein stapeln", () => {
  assert.deepEqual(addonBonuses([item({ addonRd: 2 }), item({ addonRd: 3 }), item({ addonAimReduce: 1 })], W), { rd: 5, aimReduce: 1 });
});

test("addonBonuses: 0, negativ, \"\", NaN, undefined → 0", () => {
  assert.deepEqual(addonBonuses([item({ addonRd: 0 })], W), { rd: 0, aimReduce: 0 });
  for (const v of JUNK) {
    assert.deepEqual(addonBonuses([item({ addonRd: v, addonAimReduce: v })], W), { rd: 0, aimReduce: 0 }, String(v));
  }
});

test("addonBonuses: disabled, unequipped, fremde Waffe zählen nicht", () => {
  assert.equal(addonBonuses([item({ addonRd: 3, disabled: true })], W).rd, 0);
  assert.equal(addonBonuses([item({ addonRd: 3, equipped: false })], W).rd, 0);
  assert.equal(addonBonuses([item({ addonRd: 3, attachedTo: "other" })], W).rd, 0);
  assert.equal(addonBonuses([item({ addonRd: 3, attachedTo: "" })], W).rd, 0);
  assert.equal(addonBonuses([item({ addonRd: 3, equipped: undefined })], W).rd, 3);
});

test("addonBonuses: ungültige Eingaben", () => {
  for (const v of JUNK) {
    assert.deepEqual(addonBonuses(v, W), { rd: 0, aimReduce: 0 });
    assert.deepEqual(addonBonuses([item({ addonRd: 3 })], v), { rd: 0, aimReduce: 0 }, String(v));
    assert.deepEqual(addonBonuses([v], W), { rd: 0, aimReduce: 0 });
  }
});

test("Rechenbeispiele Rückstoß", () => {
  // Waffe rd 2, ST 10, SM recoil 3, Zweibein → rd 6 → 0; ohne → rd 4 → 0
  assert.equal(recoilMalusDice(3, effectiveRd({ weaponRd: 2, addonRd: 2, stBonus: 2 })), 0);
  assert.equal(recoilMalusDice(3, effectiveRd({ weaponRd: 2, stBonus: 2 })), 0);
  // Waffe rd 0, ST 5, VM recoil 10
  const base = { weaponRd: 0, stBonus: 1 };
  assert.equal(recoilMalusDice(10, effectiveRd(base)), 9);
  assert.equal(recoilMalusDice(10, effectiveRd({ ...base, addonRd: addonBonuses([item({ addonRd: 3 })], W).rd })), 6);
  assert.equal(recoilMalusDice(10, effectiveRd({ ...base, addonRd: addonBonuses([item({ addonRd: 3, disabled: true })], W).rd })), 9);
  assert.equal(recoilMalusDice(10, effectiveRd({ ...base, addonRd: addonBonuses([item({ addonRd: 3, attachedTo: "x" })], W).rd })), 9);
  // Stütze: max(braced, addonRd), keine Addition (eigene Auslegung)
  assert.equal(recoilMalusDice(10, effectiveRd({ ...base, braced: 2, addonRd: 3 })), 6);
});

test("effectiveRd: Stützen-RD = max(braced, addonRd)", () => {
  assert.equal(effectiveRd({ braced: 3, addonRd: 3 }), 3);
  assert.equal(effectiveRd({ braced: 2, addonRd: 3 }), 3);
  assert.equal(effectiveRd({ braced: 0, addonRd: 2 }), 2);
  assert.equal(effectiveRd({ braced: 3, addonRd: 1 }), 3);
  assert.equal(effectiveRd({ weaponRd: 1, braced: 2, addonRd: 3, stBonus: 2, styleBonus: 2 }), 8);
  // mehrere Add-Ons summieren sich, dann max mit braced
  const rd = addonBonuses([item({ addonRd: 1 }), item({ addonRd: 2 })], W).rd;
  assert.equal(effectiveRd({ braced: 2, addonRd: rd }), 3);
});

test("reducedAimMalus: nie unter 0", () => {
  assert.equal(reducedAimMalus(2, 1), 1);
  assert.equal(reducedAimMalus(0, 1), 0);
  assert.equal(reducedAimMalus(1, 5), 0);
  for (const v of JUNK) assert.equal(reducedAimMalus(2, v), 2, String(v));
  for (const v of JUNK) assert.equal(reducedAimMalus(v, 1), 0, String(v));
});
