/**
 * Reine Rechenlogik für Crafting (Corebook 2E, Kap. 2, S. 112–114; Issue #33, Teil 1).
 * Eigene Kurzfassung – nur Werte. Ohne Foundry-Importe, direkt per Node-ESM testbar.
 * Ungültige Eingaben (NaN, "", undefined, null, negativ) → sicherer Default (0).
 *
 * Bewusst nicht enthalten: Preisfaktoren der Werkzeugqualität (nicht belegt).
 */

export const TOOL_QUALITY_MIN = -2;
export const TOOL_QUALITY_MAX = 3;
/** Maximale Reduktion der Crafting-Dauer in Prozent (Dauer nie unter 10 % der Basisdauer). */
export const MAX_DURATION_REDUCTION_PCT = 90;

/** Wandelt einen Wert in eine endliche Zahl um; Nicht-Zahlen und leere Strings → 0. */
function num(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value !== "string" || value.trim() === "") return 0;
  const n = Number(value.trim().replace(",", "."));
  return Number.isFinite(n) ? n : 0;
}

/** Orientierungs-MW: 10 × Trainingsstufe (ts < 0 bzw. ungültig → 0). */
export function craftingMwOrientation(ts) {
  return 10 * Math.max(0, Math.floor(num(ts)));
}

/** Reguläre MW: 10 × Trainingsstufe + 20. */
export function craftingRegularMw(ts) {
  return craftingMwOrientation(ts) + 20;
}

/**
 * Überschuss-Bonus: je volle 10 Punkte über dem MW eine Stufe.
 * Je Stufe +1 Würfel, +5 Schaden/Stabilität, −10 % Dauer (max. −90 %).
 */
export function craftingExcessBonus(excess) {
  const steps = Math.max(0, Math.floor(num(excess) / 10));
  return {
    steps,
    bonusDice: steps,
    bonusDamageOrStability: 5 * steps,
    durationReductionPct: Math.min(MAX_DURATION_REDUCTION_PCT, 10 * steps)
  };
}

/**
 * Darf eine Probe per Adrenalin/Meditation wiederholt werden (S. 83)?
 * Crafting-Proben (S. 112–114) nie – Adrenalin/Meditation zählen dort nicht.
 */
export function canRerollPool({ hasRerollData = false, crafting = false, adrenalinLeft = 0, meditationLeft = 0 } = {}) {
  if (!hasRerollData || crafting) return false;
  return num(adrenalinLeft) > 0 || num(meditationLeft) > 0;
}

/** Werkzeugqualität −2…+3 → Bonus-/Malus-Würfel (Klemmen auf den Bereich, ungültig → 0). */
export function toolQualityDice(q) {
  return Math.min(TOOL_QUALITY_MAX, Math.max(TOOL_QUALITY_MIN, Math.trunc(num(q))));
}
