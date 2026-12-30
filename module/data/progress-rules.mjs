/**
 * Reine Logik für Moral & Entwicklung (Corebook 2E, Kap. 2 S. 117–130; Issue #32, Teil 1).
 * Eigene Kurzfassung – nur Werte. Ohne Foundry-Importe, synchron.
 *
 * Enthalten: Copy Cat / Skill Master (EP-Rabatt), Merkmal-Obergrenze, „Merkmal kaufen“ (JP/CP).
 * Ungültige Eingaben (NaN, "", undefined, null, negativ, Objekte) ergeben sichere Defaults und werfen nie.
 */

/** Butterfly-Effects mit EP-Rabatt nach Beobachtung bzw. Unterricht (S. 130). */
export const OBSERVATION_EFFECTS = ["copycat", "skillmaster"];
/** Rabatt in EP je Steigerung. */
export const OBSERVATION_DISCOUNT = 2;
/** Maximale Anzahl Merkmale (S. 117–128). */
export const MAX_TRAITS = 6;
/** Kosten „Merkmal kaufen“ in aktuellen JP bzw. CP. */
export const TRAIT_COST = 15;

/** Ganze Zahl ≥ 0 oder Fallback. Strings sind erlaubt, wenn sie rein numerisch sind. */
function wholeNumber(value, fallback = 0) {
  if (typeof value === "string" && value.trim() === "") return fallback;
  if (typeof value !== "number" && typeof value !== "string") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.floor(n) : fallback;
}

/** Gibt es unter den Butterfly-Effects (Set 1/2) Copy Cat oder Skill Master? */
export function hasObservationEffect(...effects) {
  return effects.flat().some(e => OBSERVATION_EFFECTS.includes(e));
}

/**
 * Wendet Copy Cat / Skill Master auf bereits berechnete EP-Kosten an.
 *
 * Reihenfolge (eigene Auslegung, Corebook nennt keine): Basiskosten → Butterfly-Halbierung (aufgerundet)
 * → PNS −2 (min. 1) → Copy Cat/Skill Master −2 (min. 1). Der Rabatt wirkt nur, wenn der Spieler
 * „beobachtet/gelehrt“ bestätigt UND der Charakter Copy Cat oder Skill Master besitzt.
 * Der Schüler-Rabatt des Skill Masters (Lehrer-Schüler-Beziehung) wird NICHT automatisiert.
 *
 * @param {number} cost bisherige Kosten
 * @param {{observed?: boolean, effects?: string[]}} [opts]
 * @returns {number} Kosten, mindestens 1 (bei ungültiger Eingabe 1)
 */
export function observationCost(cost, opts) {
  const { observed = false, effects = [] } = opts ?? {};
  const base = Math.max(1, wholeNumber(cost, 1));
  if (observed !== true) return base;
  if (!hasObservationEffect(Array.isArray(effects) ? effects : [])) return base;
  return Math.max(1, base - OBSERVATION_DISCOUNT);
}

/**
 * Prüft die Merkmal-Obergrenze.
 * @param {number} count Anzahl Merkmale nach dem Hinzufügen (oder aktuell)
 * @returns {{ok: boolean, over: number}} ok = Limit nicht überschritten; over = Anzahl über dem Limit
 */
export function traitLimitCheck(count, max = MAX_TRAITS) {
  const n = Math.max(0, wholeNumber(count, 0));
  const m = Math.max(0, wholeNumber(max, MAX_TRAITS));
  const over = Math.max(0, n - m);
  return { ok: over === 0, over };
}

/**
 * „Merkmal kaufen“: kostet 15 aktuelle Punkte; aktuelle sinken, Gesamtpunkte steigen um den gleichen Betrag.
 * Bei Fehler bleiben die Werte unverändert (newCurrent/newTotal = Eingabe, bereinigt).
 *
 * @param {{current?: number, total?: number}} pool aktuelle und Gesamtpunkte von JP oder CP
 * @returns {{ok: boolean, newCurrent: number, newTotal: number, error: string|null}}
 *   error: "invalid" | "notEnough" | null
 */
export function buyTrait(pool, cost = TRAIT_COST) {
  const { current, total } = pool ?? {};
  const cur = Math.max(0, wholeNumber(current, 0));
  const tot = Math.max(0, wholeNumber(total, 0));
  const price = wholeNumber(cost, TRAIT_COST);
  if (price <= 0) return { ok: false, newCurrent: cur, newTotal: tot, error: "invalid" };
  if (cur < price) return { ok: false, newCurrent: cur, newTotal: tot, error: "notEnough" };
  return { ok: true, newCurrent: cur - price, newTotal: tot + price, error: null };
}
