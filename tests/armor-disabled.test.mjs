import test from "node:test";
import assert from "node:assert/strict";
import { isItemActive, skyrunnerBonus, totalComfort } from "../module/data/armor-rules.mjs";

const JUNK = [undefined, null, "", NaN, "abc", "true", 0, 1, [], {}];

test("isItemActive: nur disabled === true schaltet ab", () => {
  assert.equal(isItemActive({ system: { disabled: false } }), true);
  assert.equal(isItemActive({ system: { disabled: true } }), false);
  assert.equal(isItemActive({ disabled: true }), false);
  assert.equal(isItemActive({ disabled: false }), true);
  for (const v of JUNK) assert.equal(isItemActive(v), true, String(v));
  for (const v of JUNK) assert.equal(isItemActive({ system: { disabled: v } }), true, String(v));
});

test("Komfort-Summe: ausgeschaltete Rüstung zählt nicht", () => {
  const layers = [
    { system: { komfort: 2, equipped: true, disabled: false } },
    { system: { komfort: 3, equipped: true, disabled: true } }
  ];
  assert.equal(totalComfort(layers), 2);
  assert.equal(totalComfort([{ komfort: 4, equipped: true, disabled: true }]), 0);
});

test("Skyrunner: aktiv +2W auf Rennen/Springen, sonst 0", () => {
  const sky = { system: { skyrunner: true, equipped: true, disabled: false } };
  assert.equal(skyrunnerBonus([sky], "rennen"), 2);
  assert.equal(skyrunnerBonus([sky], "springen"), 2);
  assert.equal(skyrunnerBonus([sky], "klettern"), 0);
  assert.equal(skyrunnerBonus([], "rennen"), 0);
  assert.equal(skyrunnerBonus([{ system: { skyrunner: false, equipped: true } }], "rennen"), 0);
});

test("Skyrunner: disabled/nicht ausgerüstet → 0, kein Stapeln", () => {
  assert.equal(skyrunnerBonus([{ system: { skyrunner: true, equipped: true, disabled: true } }], "rennen"), 0);
  assert.equal(skyrunnerBonus([{ system: { skyrunner: true, equipped: false } }], "rennen"), 0);
  const a = { system: { skyrunner: true, equipped: true } };
  assert.equal(skyrunnerBonus([a, a], "springen"), 2);
  assert.equal(skyrunnerBonus([{ skyrunner: true }], "rennen"), 2);
});

test("Skyrunner: Randfälle ohne Exception", () => {
  for (const v of JUNK) {
    assert.equal(skyrunnerBonus(v, "rennen"), 0);
    assert.equal(skyrunnerBonus([v], "rennen"), 0);
    assert.equal(skyrunnerBonus([{ system: { skyrunner: true } }], v), 0);
    assert.equal(skyrunnerBonus([{ system: { skyrunner: v, equipped: true } }], "rennen"), 0);
  }
});
