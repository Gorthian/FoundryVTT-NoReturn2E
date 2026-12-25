/**
 * Reine Rechenlogik für Schutzkleidung-Komfort (Corebook 2E, Kap. 7, S. 262) und EMP-Schutz (S. 245); Issue #37, Teil 1.
 * Eigene Kurzfassung – nur Werte und Seitenverweise. Ohne Foundry-Importe, synchron.
 * Ungültige Eingaben (NaN, "", undefined, null, negativ) → 0.
 */

/**
 * Fertigkeiten, die als Bewegungsaktion gelten (Komfort-Malus, S. 262). Bewusst konservativ.
 * Eigene Auslegung: „springen“ ist bewusst enthalten (Bewegungsaktion), auch wenn die Fertigkeit defensive:true ist.
 */
export const MOVEMENT_SKILLS = Object.freeze(["rennen", "springen", "klettern", "schwimmen", "zeroG"]);

/** Ergebnis-Konstanten für EMP-Schaden. */
export const EMP_OUTCOME = Object.freeze({ UNAFFECTED: "unaffected", DISABLED: "disabled", DESTROYED: "destroyed" });

/** Wandelt einen Wert in eine endliche, nicht negative Zahl um; sonst 0. */
function num(value) {
  let n;
  if (typeof value === "number") n = value;
  else if (typeof value === "string" && value.trim() !== "") n = Number(value.trim().replace(",", "."));
  else return 0;
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Ob die Fertigkeit eine Bewegungsaktion ist. */
export function isMovementSkill(skillKey) {
  return typeof skillKey === "string" && MOVEMENT_SKILLS.includes(skillKey);
}

/**
 * Gesamtkomfort der getragenen (equipped) Rüstungslagen.
 * Einträge: Items ({ system: { komfort, equipped } }) oder flache Objekte ({ komfort, equipped }); `equipped: false` zählt nicht.
 * Kein Array → 0.
 */
export function totalComfort(armorItems) {
  if (!Array.isArray(armorItems)) return 0;
  return armorItems.reduce((sum, a) => {
    if (a === null || typeof a !== "object") return sum;
    const s = a.system !== null && typeof a.system === "object" ? a.system : a;
    if (s.equipped === false || s.equipped === undefined || s.equipped === null) return sum;
    return sum + Math.floor(num(s.komfort));
  }, 0);
}

/** Malus auf Bewegungsaktionen: −1W je Punkt, um den der Komfort die Konstitution übersteigt (max(0, Komfort − KO)). */
export function comfortMovementPenalty(comfort, ko) {
  return Math.max(0, Math.floor(num(comfort)) - Math.floor(num(ko)));
}

/**
 * Wirkung von EMP-Schaden auf ein Gerät mit EMP-Schutz.
 * Schutz ≤ 0 → zerstört; Schaden ≤ Schutz → unbeeinträchtigt; Schaden ≥ 2× Schutz → zerstört; sonst Gerät aus.
 * Schaden ≤ 0/ungültig → unbeeinträchtigt. Schaden wird ganzzahlig (abgerundet) ausgewertet.
 */
export function empDamageOutcome(damage, protection) {
  const d = Math.floor(num(damage));
  const p = num(protection);
  if (d <= 0) return EMP_OUTCOME.UNAFFECTED;
  if (p <= 0) return EMP_OUTCOME.DESTROYED;
  if (d <= p) return EMP_OUTCOME.UNAFFECTED;
  if (d >= 2 * p) return EMP_OUTCOME.DESTROYED;
  return EMP_OUTCOME.DISABLED;
}
