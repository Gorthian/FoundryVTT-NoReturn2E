/**
 * Reine Rechenlogik für Waffen-Add-Ons (Corebook 2E, Kap. 7, S. 242); Issue #37, Teil 2b.
 * Eigene Kurzfassung – nur Werte und Seitenverweise. Ohne Foundry-Importe, synchron.
 * Eigene Auslegung: mehrere angelegte Add-Ons derselben Waffe summieren sich (kein Stapelverbot spezifiziert).
 * Ungültige Werte (NaN, "", undefined, null, negativ) zählen als 0.
 */
import { isItemActive } from "./armor-rules.mjs";

/** Ganzzahl ≥ 0; alles Ungültige → 0. */
function nonNegInt(value) {
  let n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "") n = Number(value.trim().replace(",", "."));
  else return 0;
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Summiert Add-On-Boni einer Waffe.
 * Zählt nur Items mit attachedTo === weaponId (nicht leer), equipped !== false und aktiv (disabled !== true).
 * @param {Array<object>} items Items ({ system: {...} }) oder flache Objekte
 * @param {string} weaponId ID der Waffe
 * @returns {{rd: number, aimReduce: number}}
 */
export function addonBonuses(items, weaponId) {
  const out = { rd: 0, aimReduce: 0 };
  if (!Array.isArray(items) || typeof weaponId !== "string" || weaponId === "") return out;
  for (const i of items) {
    if (i === null || typeof i !== "object") continue;
    const s = i.system !== null && typeof i.system === "object" ? i.system : i;
    if (s.attachedTo !== weaponId || s.equipped === false || !isItemActive(i)) continue;
    out.rd += nonNegInt(s.addonRd);
    out.aimReduce += nonNegInt(s.addonAimReduce);
  }
  return out;
}

/**
 * Effektive Rückstoßdämpfung: Waffen-RD + Stützen-RD + ST/5 + Stil-Bonus (je ≥ 0).
 * Stützen-RD = max(manuelles Dropdown „braced“, Add-On-RD). Eigene Auslegung (Stakeholder-Entscheidung):
 * Dropdown (Auflage/Zweibein/Dreibein) und Add-On-RD beschreiben dieselbe physische Stütze und werden NICHT addiert;
 * der höhere Wert gilt. Mehrere Add-Ons summieren sich vorher untereinander (addonBonuses().rd).
 */
export function effectiveRd({ weaponRd = 0, braced = 0, addonRd = 0, stBonus = 0, styleBonus = 0 } = {}) {
  return nonNegInt(weaponRd) + Math.max(nonNegInt(braced), nonNegInt(addonRd)) + nonNegInt(stBonus) + nonNegInt(styleBonus);
}

/** Rückstoß-Malus in Würfeln (nie negativ). */
export function recoilMalusDice(recoil, rd) {
  return Math.max(0, nonNegInt(recoil) - nonNegInt(rd));
}

/** Zielen-Malus nach Add-On-Reduktion, nie unter 0. */
export function reducedAimMalus(aimMalus, aimReduce) {
  return Math.max(0, nonNegInt(aimMalus) - nonNegInt(aimReduce));
}
