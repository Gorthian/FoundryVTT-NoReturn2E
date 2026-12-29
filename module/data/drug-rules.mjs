/**
 * Reine Logik für Drogen & Pharmazeutika (Corebook 2E, Kap. 7 S. 254–261; Issue #30, Teil 1).
 * Eigene Kurzfassung – nur Werte. Ohne Foundry-Importe, synchron.
 *
 * Ein Präparat trägt Wirkungen ({target, value} auf NR.modifierTargets), eine Dauer ({value, unit}) und Hinweistexte.
 * Beim Konsumieren entsteht ein zeitlich begrenzter ActiveEffect (siehe `addTimedEffect` in module/timed.mjs).
 * Die Modifikatoren stehen im Flag `noreturn.timedMods` des Effekts; der Actor addiert sie in `_collectModifiers`
 * (module/data/actor-models.mjs) zu den Item-Modifikatoren, solange der Effekt existiert und nicht deaktiviert ist.
 *
 * Ungültige Eingaben (NaN, "", undefined, null, negativ, 0, unbekannte Einheit) ergeben nie einen (halben) Effekt.
 */

/** Erlaubte Dauer-Einheiten (Schlüssel von TIME.units in module/time.mjs). */
export const DRUG_UNITS = ["minute", "hour", "day"];
/** Flag-Name (unter `flags.noreturn`) mit den Modifikatoren eines Präparat-Effekts. */
export const DRUG_MODS_FLAG = "timedMods";

/** Wandelt einen Wert in eine endliche Zahl > 0 um; sonst 0. */
function positive(value) {
  let n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "") n = Number(value.trim().replace(",", "."));
  else return 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Dauer prüfen.
 * @returns {{value:number, unit:string}|null}  null bei ungültiger oder fehlender Dauer
 */
export function parseDuration(duration) {
  if (!duration || typeof duration !== "object" || Array.isArray(duration)) return null;
  const value = positive(duration.value);
  if (!value || !DRUG_UNITS.includes(duration.unit)) return null;
  return { value, unit: duration.unit };
}

/**
 * Wirkungen prüfen: nur Einträge mit nichtleerem Ziel und Wert > 0 bleiben übrig.
 * @param {unknown} list
 * @param {Iterable<string>} [allowedTargets]  wenn angegeben, werden unbekannte Ziele verworfen
 * @returns {{target:string, value:number}[]}
 */
export function normalizeEffects(list, allowedTargets = null) {
  if (!Array.isArray(list)) return [];
  const allowed = allowedTargets ? new Set(allowedTargets) : null;
  const sum = new Map();
  for (const e of list) {
    if (!e || typeof e !== "object") continue;
    const target = typeof e.target === "string" ? e.target.trim() : "";
    const value = positive(e.value);
    if (!target || !value || (allowed && !allowed.has(target))) continue;
    sum.set(target, (sum.get(target) ?? 0) + value);
  }
  return [...sum].map(([target, value]) => ({ target, value }));
}

/** Modifikatoren aller aktiven (nicht deaktivierten) Präparat-Effekte eines Actors aufsummieren. */
export function drugModifiers(effects) {
  const mods = {};
  if (!effects || typeof effects[Symbol.iterator] !== "function") return mods;
  for (const e of effects) {
    if (!e || e.disabled) continue;
    const list = e.flags?.noreturn?.[DRUG_MODS_FLAG];
    for (const m of normalizeEffects(list)) mods[m.target] = (mods[m.target] ?? 0) + m.value;
  }
  return mods;
}

const text = v => (typeof v === "string" ? v.trim() : "");

/**
 * Konsum planen. Alle Prüfungen laufen vor jeder Änderung – bei `ok: false` darf nichts passieren
 * (keine Mengenänderung, kein Effekt, keine Chat-Nachricht).
 *
 * @param {object} p
 * @param {string} p.name
 * @param {string} [p.img]
 * @param {number} p.quantity                        aktuelle Menge
 * @param {{effects:Array, duration:object, sideEffect?:string, overdose?:string, note?:string}} p.drug
 * @param {Iterable<string>} [p.allowedTargets]
 * @returns {{ok:false, reason:"noStock"|"noDrug"|"invalidDuration"|"invalidEffects"}
 *   | {ok:true, nextQuantity:number, spec:object|null, notes:{sideEffect:string, overdose:string, note:string}}}
 */
export function planConsumption({ name, img, quantity, drug, allowedTargets = null } = {}) {
  const qty = positive(quantity);
  if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: "noStock" };
  if (!drug || typeof drug !== "object") return { ok: false, reason: "noDrug" };

  const notes = { sideEffect: text(drug.sideEffect), overdose: text(drug.overdose), note: text(drug.note) };
  const rawEffects = Array.isArray(drug.effects) ? drug.effects : [];
  const effects = normalizeEffects(rawEffects, allowedTargets);
  // Wirkungen eingetragen, aber keine davon gültig: nichts anwenden
  if (rawEffects.length && !effects.length) return { ok: false, reason: "invalidEffects" };

  const d = parseDuration(drug.duration);
  // „Nicht angegeben“ sind nur null/undefined/""/0; alles andere (auch NaN, negativ) gilt als angegeben
  const raw = drug.duration?.value;
  const durationSet = !(raw == null || (typeof raw === "string" && (raw.trim() === "" || Number(raw.trim()) === 0)) || raw === 0);
  // Dauer angegeben, aber ungültig (z. B. unbekannte Einheit) → abbrechen
  if (durationSet && !d) return { ok: false, reason: "invalidDuration" };
  // Wirkungen ohne Dauer würden unbegrenzt laufen → abbrechen, bis die Dauer am Item eingetragen ist
  if (effects.length && !d) return { ok: false, reason: "invalidDuration" };

  let spec = null;
  if (d && (effects.length || notes.note || notes.sideEffect)) {
    spec = {
      name: text(name) || "Präparat", img: img || undefined, value: d.value, unit: d.unit, source: text(name) || undefined,
      changes: [], flags: { [DRUG_MODS_FLAG]: effects, drug: true }
    };
  }
  return { ok: true, nextQuantity: qty - 1, spec, notes };
}
