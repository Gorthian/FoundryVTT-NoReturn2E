import test from "node:test";
import assert from "node:assert/strict";
import {
  totalComfort, comfortMovementPenalty, empDamageOutcome, isMovementSkill, MOVEMENT_SKILLS
} from "../module/data/armor-rules.mjs";

const BAD = [0, -3, NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];

test("Gesamtkomfort: nur getragene Lagen (Items und flache Objekte)", () => {
  const layers = [
    { system: { komfort: 2, equipped: true } },
    { system: { komfort: 1, equipped: true } },
    { system: { komfort: 5, equipped: false } }
  ];
  assert.equal(totalComfort(layers), 3);
  assert.equal(totalComfort([{ komfort: 2, equipped: true }, { komfort: "1", equipped: true }]), 3);
  assert.equal(totalComfort([{ system: { komfort: NaN, equipped: true } }, { system: { komfort: -2, equipped: true } }, null, undefined, 4]), 0);
  for (const v of [undefined, null, "", NaN, 5, {}]) assert.equal(totalComfort(v), 0);
  assert.equal(totalComfort([]), 0);
});

test("Komfort-Malus: −1W je Punkt über KO", () => {
  assert.equal(comfortMovementPenalty(3, 2), 1);
  assert.equal(comfortMovementPenalty(3, 3), 0);
  assert.equal(comfortMovementPenalty(3, 1), 2);
  assert.equal(comfortMovementPenalty(3, 5), 0);
  assert.equal(comfortMovementPenalty(3, 0), 3);
  assert.equal(comfortMovementPenalty("3", "2"), 1);
});

test("Komfort-Malus: ungültige Eingaben → 0", () => {
  for (const c of BAD) assert.equal(comfortMovementPenalty(c, 2), 0, `comfort ${String(c)}`);
  // ungültige KO zählt als 0 → Malus = Komfort (konservativ nur bei gültigem Komfort)
  for (const ko of BAD) assert.equal(comfortMovementPenalty(2, ko), 2, `ko ${String(ko)}`);
  assert.equal(comfortMovementPenalty(undefined, undefined), 0);
});

test("Bewegungsfertigkeiten (konservative Liste)", () => {
  for (const k of ["rennen", "springen", "klettern", "schwimmen", "zeroG"]) assert.ok(isMovementSkill(k), k);
  for (const k of ["ausweichen", "schiessen", "", undefined, null, 5]) assert.equal(isMovementSkill(k), false);
  assert.ok(Object.isFrozen(MOVEMENT_SKILLS));
});

test("EMP-Wirkung bei Schutz 3", () => {
  assert.equal(empDamageOutcome(3, 3), "unaffected");
  assert.equal(empDamageOutcome(4, 3), "disabled");
  assert.equal(empDamageOutcome(5, 3), "disabled");
  assert.equal(empDamageOutcome(6, 3), "destroyed");
  assert.equal(empDamageOutcome(7, 3), "destroyed");
  assert.equal(empDamageOutcome(1, 3), "unaffected");
});

test("EMP-Wirkung: Schutz 0 → zerstört; ungültige Eingaben sicher", () => {
  assert.equal(empDamageOutcome(1, 0), "destroyed");
  for (const p of BAD) assert.equal(empDamageOutcome(1, p), "destroyed", `Schutz ${String(p)}`);
  for (const d of BAD) assert.equal(empDamageOutcome(d, 3), "unaffected", `Schaden ${String(d)}`);
  assert.equal(empDamageOutcome("4", "3"), "disabled");
});

test("EMP-Wirkung: Schaden wird ganzzahlig (abgerundet) ausgewertet", () => {
  assert.equal(empDamageOutcome(3.5, 3), "unaffected");
  assert.equal(empDamageOutcome(3.5, 3), empDamageOutcome(3, 3));
  assert.equal(empDamageOutcome(4.9, 3), empDamageOutcome(4, 3));
  assert.equal(empDamageOutcome(0.5, 3), "unaffected");
});
