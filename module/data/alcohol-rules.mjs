/**
 * Reine Rechenlogik für Alkohol (Corebook 2E, Kap. 2 S. 100–101, Kap. 7 S. 254–261; Issue #29, Teil 1).
 * Eigene Kurzfassung – nur Werte. Ohne Foundry-Importe, synchron; Würfelergebnisse kommen als Daten (Augenzahlen).
 * Ungültige Eingaben (NaN, "", undefined, null, negativ) → 0.
 */

/** Abbau pro Stunde. */
export const ALK_DECAY_PER_HOUR = 10;
/** Misserfolg um mindestens so viele Punkte → ohnmächtig. */
export const FAINT_MARGIN = 10;
/** Giftresistenz: Bonuswürfel je Stufe (nur Alkoholproben). */
export const GIFTRESISTENZ_DICE_PER_LEVEL = 2;
/** Leberbrand: ALK-Zuschlag und betroffene Zonen. */
export const LEBERBRAND_ALK = 10;
export const LEBERBRAND_ZONES = [7, 12];

/** Wandelt einen Wert in eine endliche, nicht negative Zahl um; sonst 0. */
function num(value) {
  let n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "") n = Number(value.trim().replace(",", "."));
  else return 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Summe der ALK-Werte; Einträge dürfen Zahlen oder Objekte mit `alk` sein. Kein Array → 0. */
export function totalAlk(drinks) {
  if (!Array.isArray(drinks)) return 0;
  return drinks.reduce((sum, d) => sum + num(d !== null && typeof d === "object" ? d.alk : d), 0);
}

/** Wirksamer ALK-Wert nach Abbau: max(0, Summe − 10 je Stunde). */
export function effectiveAlk(total, hoursElapsed) {
  return Math.max(0, num(total) - ALK_DECAY_PER_HOUR * num(hoursElapsed));
}

/**
 * Saufen-Probe gegen den ALK-Wert.
 * result = Probenergebnis (Punkte), alk = wirksamer ALK-Wert, faintDice = zwei W6-Augenzahlen (nur bei Ohnmacht genutzt).
 * Rückgabe: { success, malusDice, malusHours, margin, fainted, faintHours }
 */
export function resolveDrinkCheck({ result, alk, faintDice } = {}) {
  const r = num(result);
  const a = num(alk);
  const success = r >= a;
  const margin = success ? 0 : a - r;
  const fainted = !success && margin >= FAINT_MARGIN;
  const faintHours = fainted && Array.isArray(faintDice)
    ? faintDice.slice(0, 2).reduce((s, d) => s + Math.min(6, Math.floor(num(d))), 0)
    : 0;
  return {
    success,
    malusDice: success ? 0 : 1,
    malusHours: success ? 0 : 1,
    margin,
    fainted,
    faintHours
  };
}

/** Blackout (W6): bei 1 → −1 Organismus, sonst nichts. */
export function blackoutResult(d6) {
  return { organismus: Math.floor(num(d6)) === 1 ? -1 : 0 };
}

/** Giftresistenz: +2W je Stufe, nur auf Alkoholproben. */
export function giftresistenzBonus(level) {
  return GIFTRESISTENZ_DICE_PER_LEVEL * Math.floor(num(level));
}

/** Leberbrand: ALK +10, Schaden an Zone 7 und 12 (reine Datenstruktur; Schadenshöhe = ALK + 10). */
export function leberbrand(alk) {
  const total = num(alk) + LEBERBRAND_ALK;
  return { alk: total, damage: LEBERBRAND_ZONES.map(zone => ({ zone, amount: total })) };
}

/**
 * Alkoholmalus (Maluswürfel) aus aktiven Effekten ableiten (Anzeige; im Gesamtmalus bereits über timedMalus enthalten).
 * effects: Liste von { disabled, flags: { noreturn: { alcohol } }, changes: [{ key, value }] }.
 */
export function alcoholMalusFromEffects(effects) {
  if (!effects) return 0;
  let total = 0;
  for (const e of Array.from(effects)) {
    if (!e || e.disabled || !e.flags?.noreturn?.alcohol) continue;
    for (const c of e.changes ?? []) if (c?.key === "system.timedMalus") total += Math.floor(num(c.value));
  }
  return total;
}
