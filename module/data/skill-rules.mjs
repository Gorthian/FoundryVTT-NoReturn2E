/**
 * Reine Rechenlogik für Fertigkeits-Sonderregeln (Corebook 2E, Kap. 2, S. 107–112; Issue #31, Teil 1):
 * Rennen/Anlauf, Springen, Zero-G-Bewegung, Verhandeln, Inspirieren. Eigene Kurzfassung – nur Werte.
 *
 * Ohne Foundry-Importe, damit alle Funktionen direkt per Node-ESM testbar sind.
 * Ungültige Eingaben (NaN, "", undefined, null, negativ) → 0 (Preisfaktor: 1).
 */

/** Wandelt einen Wert in eine endliche Zahl um; Nicht-Zahlen und leere Strings → 0. */
function num(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string" || value.trim() === "") return 0;
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** Abgerundete Division eines Probenergebnisses (nie negativ). */
function floorDiv(value, divisor) {
  return Math.max(0, Math.floor(num(value) / divisor));
}

/** Anlauf (Rennen): +1 Bonuswürfel je 10 Punkte der Rennenprobe. */
export function anlaufBonusDice(rennenResult) {
  return floorDiv(rennenResult, 10);
}

/** Springen: Sprungweite in Metern = Ergebnis ÷ 5 (abgerundet). */
export function jumpDistance(result) {
  return floorDiv(result, 5);
}

/** Zero-G-Bewegung in m/KR = (BE + Zero-G) ÷ 2 (abgerundet); negative/ungültige Operanden zählen 0. */
export function zeroGMovement(be, zeroG) {
  return Math.floor((Math.max(0, num(be)) + Math.max(0, num(zeroG))) / 2);
}

/**
 * Verhandeln: Preisfaktor = 1 − 0,01 je Punkt Differenz (positiv = günstiger für den Verhandler).
 * Keine Kappung außer „nicht negativ“; ungültig → 1.
 * Negative Differenz ergibt bewusst einen Faktor > 1 (z. B. diff −5 → 1,05 = Aufpreis).
 * Helper bereit, UI-/Flag-Anbindung folgt in Teil 2 von #31 (noch keine Produktiv-Anbindung).
 */
export function negotiationPriceFactor(diff) {
  const f = 1 - 0.01 * num(diff);
  return Math.max(0, Math.round(f * 10000) / 10000);
}

/** Inspirieren: +1 Bonuswürfel (Szene) je 20 Punkte der Probe. */
export function inspirationBonusDice(result) {
  return floorDiv(result, 20);
}

/**
 * Nur eine Inspiration je Ziel: erlaubt, solange keine bestehende Inspiration vermerkt ist.
 * Helper bereit, UI-/Flag-Anbindung folgt in Teil 2 von #31 (noch keine Produktiv-Anbindung).
 */
export function canInspire(existingInspirationFlag) {
  return !(existingInspirationFlag === true || existingInspirationFlag === 1 || existingInspirationFlag === "true");
}

/**
 * Chat-Hinweis zu einer Fertigkeitsprobe → `{ key, value }` (i18n-Suffix + Wert) oder null.
 * `total` ist das Endergebnis der Probe. Die unterstützende Aktion erzeugt keinen Hinweis (nur ±Wert).
 */
export function skillRuleNote(skillKey, total) {
  switch (skillKey) {
    case "rennen": {
      const n = anlaufBonusDice(total);
      return n > 0 ? { key: "anlauf", value: n } : null;
    }
    case "springen": return { key: "jump", value: jumpDistance(total) };
    case "inspirieren": {
      const n = inspirationBonusDice(total);
      return n > 0 ? { key: "inspire", value: n } : null;
    }
    default: return null;
  }
}
