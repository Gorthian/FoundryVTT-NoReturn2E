/**
 * Reine Rechenlogik für Kreaturen-Mechaniken (Corebook 2E, Kap. 1 Wildlife, S. 24–39;
 * Teilumsetzung von Issue #128). Ohne Foundry-Importe, damit alle Funktionen per Node-ESM
 * ohne Dokument-/UI-Stubs testbar bleiben.
 */
import { clampNonNegativeInt } from "./training.mjs";

const PSI_SHADOW_ATTRS = new Set(["ge", "st", "ko", "be", "wa"]);

/**
 * Effektiver Instinkt unter Berücksichtigung von Herdeninstinkt / Schwarm.
 * Ist die Herde aktiv und ein positiver Herdenwert hinterlegt, ersetzt er den Basiswert.
 */
export function effectiveInstinct(baseInstinct, herd) {
  if (herd?.active === true) {
    const herdVal = clampNonNegativeInt(herd.instinct);
    if (herdVal > 0) return herdVal;
  }
  return clampNonNegativeInt(baseInstinct);
}

/**
 * Effektive Basis-Sturheit (vor Beastmaster-Rabatt) unter Berücksichtigung von Herdeninstinkt / Schwarm.
 * Ist die Herde aktiv und ein positiver Herdenwert hinterlegt, ersetzt er den Basiswert.
 */
export function effectiveBaseStubbornness(baseStubbornness, herd) {
  if (herd?.active === true) {
    const herdVal = clampNonNegativeInt(herd.stubbornness);
    if (herdVal > 0) return herdVal;
  }
  return clampNonNegativeInt(baseStubbornness);
}

/**
 * Attribut-Basiswert für Schatten (PSI): Bei psiKs > 0 entsprechen GE, ST, KO, BE und WA
 * dem Doppelten der Kraftstufe des erzeugenden PSI-Anwenders; WI, CH, HA bleiben unverändert.
 */
export function psiShadowAttributeBase(psiKs, attrKey, rawValue) {
  const ks = clampNonNegativeInt(psiKs);
  if (ks > 0 && PSI_SHADOW_ATTRS.has(attrKey)) return ks * 2;
  return clampNonNegativeInt(rawValue);
}

/**
 * Schwellenwert und Verwundungsstatus einer Körperzone.
 * Bei vereinfachter Kreaturen-Schmerztoleranz gilt eine Zone ab ≥ 50 % verlorener TP als verwundet;
 * im Standardmodus erst streng über floor(max * pain * 0.1).
 */
export function zoneWoundState({ max, damage, pain, creaturePain } = {}) {
  const m = clampNonNegativeInt(max);
  const d = clampNonNegativeInt(damage);
  const p = clampNonNegativeInt(pain);
  if (creaturePain === true) {
    if (m <= 0) return { threshold: 0, wounded: false };
    return { threshold: Math.ceil(m / 2), wounded: d > 0 && d * 2 >= m };
  }
  const threshold = Math.floor(m * p * 0.1);
  return { threshold, wounded: d > threshold };
}

/**
 * Würfelpool einer Fertigkeit: geübt `attr + value`, ungeübt `max(1, attr − 2)` bzw.
 * bei `noUntrainedMalus` ohne den −2W-Abzug (`max(1, attr)`).
 */
export function computeSkillPool(attrTotal, skillValue, { noUntrainedMalus = false } = {}) {
  const a = clampNonNegativeInt(attrTotal);
  const v = clampNonNegativeInt(skillValue);
  if (v > 0) return a + v;
  return Math.max(1, noUntrainedMalus === true ? a : a - 2);
}

/**
 * Wundmalus aus der Anzahl verwundeter Zonen: −1W je Zone bei Kreaturen-Schmerztoleranz,
 * sonst −2W je Zone.
 */
export function computeWoundMalus({ woundZones, creaturePain } = {}) {
  return clampNonNegativeInt(woundZones) * (creaturePain === true ? 1 : 2);
}

/**
 * Bewegungsweite (m): BE + Rennen (bei Vierbeinern (BE + Rennen) × 2) + Modifikator, mindestens 0.
 */
export function computeMovement({ be, rennen, modMovement = 0, runDouble = false } = {}) {
  const b = clampNonNegativeInt(be);
  const r = clampNonNegativeInt(rennen);
  const m = Number(modMovement);
  const mod = Number.isFinite(m) ? m : 0;
  return Math.max(0, (b + r) * (runDouble === true ? 2 : 1) + mod);
}

const AIM_RANK = { random: 0, half: 1, zone: 2, exact: 3 };

/**
 * Effektive Zielhilfe gegen Kreaturen mit „Kleiner Zielfläche“ (Stufe `half`/`zone`):
 * max(manuell gewählt, Kreatur-Vorgabe) – keine Summe. Unbekannte Werte gelten als `random`;
 * `flat`, `""` und unbekannte Stufen lassen die Wahl unverändert (flat wirkt separat als fester −1W).
 */
export function resolveAim(manualAim, smallTargetTier) {
  const manual = Object.hasOwn(AIM_RANK, manualAim) ? manualAim : "random";
  if (smallTargetTier !== "half" && smallTargetTier !== "zone") return manual;
  return AIM_RANK[smallTargetTier] > AIM_RANK[manual] ? smallTargetTier : manual;
}
