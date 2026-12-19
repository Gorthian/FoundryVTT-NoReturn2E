/**
 * Reine Rechen- und Entscheidungslogik für Schadensfolgen (Corebook 2E, Kap. 2,
 * S. 98–103, 109–110, 183, 186; Issue #26): andauernder/wiederkehrender Schaden,
 * Sturz/Aufprall inkl. Parkour & Aikido 2, Medizin-Heilung und Flächeneffekte.
 *
 * Ohne Foundry-Importe, damit alle Funktionen direkt per Node-ESM ohne UI-/Dokument-Stubs
 * testbar bleiben.
 */
import { clampNonNegativeInt } from "./training.mjs";

/**
 * Kumulativer Malus auf die Schadenswiderstandsprobe beim nächsten Folgetick (S. 100).
 * `ticks` = Anzahl bisheriger Folgerunden (nach dem ersten Treffer in Runde 1 = 0).
 * - mode === "recurring": kein kumulativer Malus (0).
 * - sonst ("continuous"): 1. Folgerunde = 1 (−1W), 2. Folgerunde = 2 (−2W) usw.
 */
export function nextContinuousMalus(opts = {}) {
  const { mode = "continuous", ticks = 0 } = opts ?? {};
  const nextTicks = clampNonNegativeInt(ticks) + 1;
  return mode === "recurring" ? 0 : nextTicks;
}

/**
 * Prüft, ob ein andauernder oder wiederkehrender Schadenseffekt zu Beginn des eigenen
 * Kampfzugs auslösen darf, und schützt vor Doppel-Auslösung am selben oder am Erstellungszug.
 */
export function shouldTriggerContinuousTick(opts = {}) {
  const {
    mode = "continuous",
    ticks = 0,
    combatId = "",
    round = 0,
    turn = 0,
    lastTickKey = "",
    startedKey = "",
    disabled = false,
    defeated = false,
    dead = false
  } = opts ?? {};
  const curTicks = clampNonNegativeInt(ticks);
  const r = clampNonNegativeInt(round);
  if (disabled || defeated || dead || r < 1) {
    return { trigger: false, nextTicks: curTicks, resistMalus: 0, tickKey: "" };
  }
  const t = clampNonNegativeInt(turn);
  const cid = combatId == null ? "" : String(combatId);
  const tickKey = `${cid}:${r}:${t}`;
  if (tickKey === lastTickKey || tickKey === startedKey) {
    return { trigger: false, nextTicks: curTicks, resistMalus: 0, tickKey };
  }
  const nextTicks = curTicks + 1;
  const resistMalus = nextContinuousMalus({ mode, ticks: curTicks });
  return { trigger: true, nextTicks, resistMalus, tickKey };
}

/**
 * Rohschaden für Sturz (10 je Meter, S. 100), Aufprall (1 je m/KR, S. 100) oder manuellen Schaden.
 */
export function computeFallImpactDamage(opts = {}) {
  const { kind = "manual", value = 0 } = opts ?? {};
  const v = clampNonNegativeInt(value);
  if (kind === "fall") return v * 10;
  if (kind === "impact") return v;
  return v;
}

/**
 * Parkour (S. 183): addiert die Fertigkeitsstufe Springen als Bonuswürfel auf Akrobatik
 * zur Minderung von Sprung-/Sturzschaden.
 */
export function fallAcrobaticsBonusDice(opts = {}) {
  const { hasParkour = false, springenValue = 0 } = opts ?? {};
  return hasParkour === true ? clampNonNegativeInt(springenValue) : 0;
}

/**
 * Schadensminderung bei Sturz/Aufprall durch Akrobatik-Probe (S. 100) und Aikido Stufe 2
 * (Abrollen −20 Sturzschaden, S. 186).
 */
export function applyFallMitigation(opts = {}) {
  const { rawDamage = 0, acrobaticsTotal = 0, aikidoRoll = false } = opts ?? {};
  const raw = clampNonNegativeInt(rawDamage);
  const acro = clampNonNegativeInt(acrobaticsTotal);
  const aikido = aikidoRoll === true ? 20 : 0;
  const remainingDamage = Math.max(0, raw - acro - aikido);
  return { rawDamage: raw, acrobaticsReduction: acro, aikidoReduction: aikido, remainingDamage };
}

/**
 * Höchster ganzzahliger Zonenschaden eines Actors (Medizin-MW für Heilung, S. 103).
 * Akzeptiert `actor.system.zones` (Objekt) oder ein Array von `{ damage }`.
 */
export function highestZoneDamage(zones) {
  if (!zones || typeof zones !== "object") return 0;
  const entries = Array.isArray(zones) ? zones : Object.values(zones);
  let max = 0;
  for (const z of entries) {
    const d = clampNonNegativeInt(z?.damage);
    if (d > max) max = d;
  }
  return max;
}

/**
 * Natürliche Heilung je Zone über `days` Tage (S. 103): KO je Tag (Gutes Heilfleisch: 20/Tag),
 * verdoppelt durch gelungene medizinische Versorgung und/oder Immunität (außer bei Verdorbenes Heilfleisch).
 */
export function computeNaturalHealAmount(opts = {}) {
  const {
    ko = 0,
    days = 1,
    doubled = false,
    goodHealing = false,
    badHealing = false,
    immunity = false
  } = opts ?? {};
  const d = clampNonNegativeInt(days);
  if (d === 0) return 0;
  let perDay = goodHealing === true ? 20 : clampNonNegativeInt(ko);
  if (doubled === true && badHealing !== true) perDay *= 2;
  if (immunity === true && badHealing !== true) perDay *= 2;
  return perDay * d;
}

/** Mindestwurf zum Verlassen eines Flächeneffekts: MW 10 je Meter (S. 99, 109–110). */
export function areaEscapeMw(meters) {
  return clampNonNegativeInt(meters) * 10;
}

/**
 * Wertet einen Ausweich-/Sprungversuch aus einem Flächeneffekt aus (S. 99, 109–110).
 * Mit Parkour gelingen Springen-Proben unter MW 30 automatisch (S. 183).
 */
export function evaluateAreaEscape(opts = {}) {
  const { total = 0, meters = 0, parkourAuto = false } = opts ?? {};
  const m = clampNonNegativeInt(meters);
  const mw = areaEscapeMw(m);
  if (m <= 0) return { valid: false, mw: 0, escaped: false, auto: false };
  if (parkourAuto === true && mw < 30) return { valid: true, mw, escaped: true, auto: true };
  const t = (total === "" || total === null || typeof total === "boolean") ? NaN : Number(total);
  return { valid: true, mw, escaped: Number.isFinite(t) && t >= mw, auto: false };
}

/**
 * Entfernt abgeschirmte Körperzonen (S. 99) aus einer Zonenliste (String-Vergleich).
 */
export function filterShieldedZones(zones, shieldedZones) {
  if (!Array.isArray(zones)) return [];
  const shielded = new Set(
    Array.isArray(shieldedZones)
      ? shieldedZones.filter(z => z != null && z !== "").map(String)
      : (shieldedZones != null && shieldedZones !== "" ? [String(shieldedZones)] : [])
  );
  return zones.filter(z => z != null && !shielded.has(String(z)));
}
