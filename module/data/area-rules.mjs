/**
 * Reine Rechenlogik für Flächenwaffen (Corebook 2E, Kap. 2, S. 96–97; Kap. 6, S. 241–242; Issue #27, Teil 1):
 * Sprühwaffen (Kegel/Kugel), Explosiv-Radius und Gatling-Munitionsstufe.
 *
 * Ohne Foundry-Importe, damit alle Funktionen direkt per Node-ESM testbar sind.
 * Alle Entfernungen/Maße in Metern. Ungültige Eingaben (NaN, "", undefined, negativ) → 0 bzw. "out".
 */

/** Reihenfolge der Panzerbrechung (entspricht den Schlüsseln von NR.armorPiercing). */
export const PIERCE_ORDER = Object.freeze(["", "A", "B", "C", "all"]);

/** Wandelt einen Wert in eine endliche Zahl > 0 um; sonst 0. Akzeptiert „3,5“ als Dezimalkomma und „m“-Suffix. */
export function toMeters(value) {
  if (typeof value === "number") return Number.isFinite(value) && value > 0 ? value : 0;
  if (typeof value !== "string") return 0;
  const s = value.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?(\s*m)?$/i.test(s)) return 0;
  const n = Number.parseFloat(s);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Radius-Text („3“, „3 m“, „3,5“) → Meter; ungültig → 0. */
export function parseRadius(text) {
  return toMeters(text);
}

/** Liegt das Ziel im Radius? (Abstand ≤ Radius; ungültiger Radius → 0, dann nur Abstand 0.) */
export function isInRadius(distance, radius) {
  if (distance === null || distance === undefined || (typeof distance === "string" && distance.trim() === "")) return false;
  const d = Number(distance);
  if (!Number.isFinite(d) || d < 0) return false;
  return d <= toMeters(radius);
}

/** Sprüh-Kegel: Ziel liegt in der Kegellänge `spray.range` (Abstand ≤ range). → "in" | "out" */
export function sprayCone(distance, spray) {
  if (!toMeters(spray?.range)) return "out";
  return isInRadius(distance, spray.range) ? "in" : "out";
}

/** Sprüh-Kugel Ø `spray.diameter`: Abstand zum Kugelmittelpunkt ≤ Durchmesser/2. → "in" | "out" */
export function spraySphere(distanceFromCenter, spray) {
  const diameter = toMeters(spray?.diameter);
  if (!diameter) return "out";
  return isInRadius(distanceFromCenter, diameter / 2) ? "in" : "out";
}

/**
 * Hebt eine Panzerbrechungsstufe um eine Kategorie (Gatling, S. 97). Oberste Stufe bleibt; unbekannt → "".
 * Eine leere Stufe wird nur zu „A“, wenn die Munition panzerbrechend ist (`armorPiercing`).
 */
export function raisePierceCategory(pierce, { armorPiercing = false, order = PIERCE_ORDER } = {}) {
  const idx = order.indexOf(typeof pierce === "string" ? pierce : "");
  const cur = idx < 0 ? 0 : idx;
  if (cur === 0) return armorPiercing && order.length > 1 ? order[1] : order[0];
  return order[Math.min(cur + 1, order.length - 1)];
}
