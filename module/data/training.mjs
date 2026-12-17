/**
 * Reine Rechenlogik der Sturheits-/Dressurmechanik (Kreaturen). Sturheit selbst: Wildlife, S. 24.
 * Für die konkrete Fortschritts-/Schwellenmechanik nennt das Buch keine Seite – eigene Auslegung
 * aus Issue #128 (Teilumsetzung). Ohne Foundry-Importe, damit sie per Node-ESM ohne UI-/Dokument-
 * Stubs testbar bleibt (siehe module/documents/actor.mjs#applyTrainingAttempt für die Anbindung).
 */

/** Ungültige/negative Werte (NaN, undefined, "", < 0) auf 0 clampen, sonst auf eine Ganzzahl abrunden. */
export function clampNonNegativeInt(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Effektive Sturheitsschwelle unter Berücksichtigung des Beastmaster-Talents (zwei Proben weniger nötig). */
export function effectiveStubbornness(stubbornness, beastmaster = false) {
  return Math.max(0, clampNonNegativeInt(stubbornness) - (beastmaster ? 2 : 0));
}

/**
 * Dressur-Fortschritt nach einem erfolgreichen Versuch: +1 bis maximal stubbornness.
 * Liegt der bestehende Fortschritt bereits darüber (z. B. nach Deaktivieren von Herdeninstinkt),
 * bleibt er unverändert und wird nie zurückgesetzt.
 */
export function nextStubbornProgress(stubbornness, stubbornProgress) {
  const s = clampNonNegativeInt(stubbornness);
  const p = clampNonNegativeInt(stubbornProgress);
  return Math.max(p, Math.min(s, p + 1));
}

/** Ist die Kreatur (bezogen auf die effektive Schwelle) bereits dressiert? */
export function isTamed(stubbornProgress, effStubbornness) {
  return clampNonNegativeInt(stubbornProgress) >= Math.max(0, clampNonNegativeInt(effStubbornness));
}
