import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  DRUG_UNITS, parseDuration, normalizeEffects, drugModifiers, planConsumption
} from "../module/data/drug-rules.mjs";

const BAD = [0, -3, NaN, "", "  ", undefined, null, Infinity, "abc", {}, []];
const TARGETS = ["schmerztoleranz", "attributes.ch", "adrenalin", "skills.nahkampf", "skills.inspirieren", "irPoints"];

/** Luhaven (Werte aus Issue #30): Schmerztoleranz +2, CH +2; Dauer hier 6 h als Testwert. */
const luhaven = (over = {}) => ({
  name: "Luhaven", quantity: 1, allowedTargets: TARGETS,
  drug: {
    effects: [{ target: "schmerztoleranz", value: 2 }, { target: "attributes.ch", value: 2 }],
    duration: { value: 6, unit: "hour" }, sideEffect: "", overdose: "", note: ""
  },
  ...over
});

test("Dauer: gültig, Randfälle", () => {
  assert.deepEqual(parseDuration({ value: 20, unit: "hour" }), { value: 20, unit: "hour" });
  assert.deepEqual(parseDuration({ value: "2", unit: "day" }), { value: 2, unit: "day" });
  assert.deepEqual(parseDuration({ value: 1.5, unit: "minute" }), { value: 1.5, unit: "minute" });
  for (const v of BAD) assert.equal(parseDuration({ value: v, unit: "hour" }), null, String(v));
  for (const u of ["", "round", "week", undefined, null, 5]) assert.equal(parseDuration({ value: 3, unit: u }), null, String(u));
  for (const d of [undefined, null, "", NaN, 5, [], "hour"]) assert.equal(parseDuration(d), null, String(d));
  assert.deepEqual(DRUG_UNITS, ["minute", "hour", "day"]);
});

test("Wirkungen: nur Ziel + Wert > 0, Duplikate werden addiert", () => {
  assert.deepEqual(normalizeEffects([{ target: "adrenalin", value: 3 }]), [{ target: "adrenalin", value: 3 }]);
  assert.deepEqual(normalizeEffects([{ target: "irPoints", value: 1 }, { target: "irPoints", value: "2" }]), [{ target: "irPoints", value: 3 }]);
  for (const v of BAD) assert.deepEqual(normalizeEffects([{ target: "adrenalin", value: v }]), [], String(v));
  for (const t of [undefined, null, "", "  ", 5, {}]) assert.deepEqual(normalizeEffects([{ target: t, value: 1 }]), [], String(t));
  for (const l of [undefined, null, "", NaN, 5, {}, [null, undefined, "x", 3]]) assert.deepEqual(normalizeEffects(l), [], String(l));
  assert.deepEqual(normalizeEffects([{ target: "unbekannt", value: 1 }], TARGETS), []);
});

test("Luhaven: Menge 1 → Effekt Schmerztoleranz +2 und CH +2, Menge danach 0", () => {
  const plan = planConsumption(luhaven());
  assert.equal(plan.ok, true);
  assert.equal(plan.nextQuantity, 0);
  assert.equal(plan.spec.value, 6);
  assert.equal(plan.spec.unit, "hour");
  assert.deepEqual(plan.spec.flags.timedMods, [{ target: "schmerztoleranz", value: 2 }, { target: "attributes.ch", value: 2 }]);
  // Actor wertet den Effekt aus: Modifikatoren erscheinen, solange der Effekt aktiv ist
  const fx = { disabled: false, flags: { noreturn: plan.spec.flags } };
  assert.deepEqual(drugModifiers([fx]), { schmerztoleranz: 2, "attributes.ch": 2 });
  assert.deepEqual(drugModifiers([{ ...fx, disabled: true }]), {});
  assert.deepEqual(drugModifiers([fx, fx]), { schmerztoleranz: 4, "attributes.ch": 4 });
});

test("Menge 0 (und ungültige Mengen) → kein Effekt, keine Aktion", () => {
  for (const q of [0, -1, NaN, "", undefined, null, 1.5, "abc"]) {
    const plan = planConsumption(luhaven({ quantity: q }));
    assert.deepEqual(plan, { ok: false, reason: "noStock" }, String(q));
  }
  assert.equal(planConsumption(luhaven({ quantity: 3 })).nextQuantity, 2);
});

test("Ungültige Dauer/Wirkung → Abbruch ohne halbe Aktion", () => {
  const withDuration = duration => luhaven({ drug: { ...luhaven().drug, duration } });
  for (const v of [-2, NaN, "abc", Infinity, {}, []]) {
    assert.deepEqual(planConsumption(withDuration({ value: v, unit: "hour" })), { ok: false, reason: "invalidDuration" }, String(v));
  }
  assert.equal(planConsumption(withDuration({ value: 5, unit: "round" })).reason, "invalidDuration");
  // "" ist ein ungültiger Wert (kein „unbekannt“)
  assert.equal(planConsumption(withDuration({ value: "", unit: "hour" })).reason, "invalidDuration");
  // Dauer unbekannt (0, "0", null, undefined) bei Wirkungen: Effekt ohne Ablauf (value null), Hinweis, kein Block
  for (const v of [0, "0", null, undefined]) {
    const plan = planConsumption(withDuration({ value: v, unit: "hour" }));
    assert.equal(plan.ok, true, String(v));
    assert.equal(plan.spec.value, null, String(v));
    assert.equal(plan.durationNote, true, String(v));
    assert.deepEqual(plan.spec.flags.timedMods.length, 2);
  }
  assert.equal(planConsumption(luhaven()).durationNote, false);
  const withEffects = effects => luhaven({ drug: { ...luhaven().drug, effects } });
  assert.equal(planConsumption(withEffects([{ target: "attributes.ch", value: -2 }])).reason, "invalidEffects");
  assert.equal(planConsumption(withEffects([{ target: "", value: 2 }])).reason, "invalidEffects");
  assert.equal(planConsumption(withEffects([{ target: "unbekannt", value: 2 }])).reason, "invalidEffects");
  assert.equal(planConsumption({ name: "x", quantity: 1, drug: null }).reason, "noDrug");
  assert.equal(planConsumption(undefined).reason, "noStock");
});

test("Painkiller: nur Dauer 20 h + Hinweis, keine Modifikatoren", () => {
  const plan = planConsumption({
    name: "Painkiller", quantity: 2, allowedTargets: TARGETS,
    drug: { effects: [], duration: { value: 20, unit: "hour" }, sideEffect: "", overdose: "", note: "Hinweis" }
  });
  assert.equal(plan.ok, true);
  assert.equal(plan.spec.value, 20);
  assert.deepEqual(plan.spec.flags.timedMods, []);
  assert.equal(plan.notes.note, "Hinweis");
});

test("Leader: Nebenwirkung als Hinweis; Präparat ohne Dauer und ohne Wirkung → nur Hinweis, kein Effekt", () => {
  const leader = planConsumption({
    name: "Leader", quantity: 1, allowedTargets: TARGETS,
    drug: { effects: [{ target: "skills.inspirieren", value: 3 }], duration: { value: 2, unit: "hour" }, sideEffect: "4 Schaden", overdose: "", note: "" }
  });
  assert.equal(leader.notes.sideEffect, "4 Schaden");
  const hintOnly = planConsumption({ name: "X", quantity: 1, drug: { effects: [], duration: { value: 0, unit: "hour" }, sideEffect: "", overdose: "", note: "" } });
  assert.equal(hintOnly.ok, true);
  assert.equal(hintOnly.spec, null);
});

test("drugModifiers: robust gegen Müll", () => {
  for (const v of [undefined, null, "", NaN, 5, {}]) assert.deepEqual(drugModifiers(v), {}, String(v));
  assert.deepEqual(drugModifiers([null, undefined, {}, { flags: null }, { flags: { noreturn: { timedMods: "x" } } }]), {});
});

test("Schema: Altformat (Gear ohne drug) und Pack-Quelle sind gültig", async () => {
  const { installShim } = await import("../tools/foundry-shim.mjs");
  installShim();
  const { GearData } = await import("../module/data/item-models.mjs");
  const schema = GearData.defineSchema();
  assert.ok(schema.drug, "Schemafeld drug fehlt");
  assert.deepEqual(schema.drug.fields.duration.fields.unit.options.choices, DRUG_UNITS);
  assert.equal(schema.drug.fields.duration.fields.value.options.initial, 0);
  const docs = JSON.parse(fs.readFileSync(new URL("../packs-src/pharmazeutika.json", import.meta.url), "utf8"));
  assert.equal(docs.length, 6);
  const luh = docs.find(d => d.name === "Luhaven");
  assert.deepEqual(luh.system.drug.effects, [{ target: "schmerztoleranz", value: 2 }, { target: "attributes.ch", value: 2 }]);
  const painkiller = docs.find(d => d.name === "Painkiller");
  assert.deepEqual(painkiller.system.drug.duration, { value: 20, unit: "hour" });
  for (const d of docs) for (const e of d.system.drug.effects) assert.ok(TARGETS.includes(e.target), e.target);
  // Jedes Pack-Item ist konsumierbar (keine Blockade durch unbekannte Dauer)
  for (const d of docs) {
    const plan = planConsumption({ name: d.name, quantity: 1, drug: d.system.drug, allowedTargets: TARGETS });
    assert.equal(plan.ok, true, d.name);
    assert.equal(plan.nextQuantity, 0, d.name);
    if (d.name === "Luhaven") {
      assert.deepEqual(plan.spec.flags.timedMods, [{ target: "schmerztoleranz", value: 2 }, { target: "attributes.ch", value: 2 }]);
      assert.equal(plan.spec.value, null);
      assert.equal(plan.durationNote, true);
    } else if (d.name === "Painkiller") {
      assert.deepEqual([plan.spec.value, plan.spec.unit], [20, "hour"]);
    }
  }
  // Altformat: bestehende Ausrüstung ohne drug bleibt gültig (Defaults greifen, keine Migration nötig)
  const old = JSON.parse(fs.readFileSync(new URL("../packs-src/ausruestung.json", import.meta.url), "utf8"));
  assert.ok(old.length > 0 && old.every(d => !("drug" in d.system)));
});
