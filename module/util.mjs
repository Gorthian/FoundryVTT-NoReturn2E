/**
 * Gemeinsame Hilfsfunktionen (HTML-Escape, markierte Tokens, ActiveEffect-Änderungen).
 * Keine Abhängigkeiten zu anderen Systemmodulen, damit jedes Modul sie ohne Zirkelbezug importieren kann.
 */

/** HTML-Escape für Text, der in Chatkarten und Dialoge eingebettet wird. */
export const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/**
 * Eindeutige Actors der aktuell markierten Tokens (ein Actor je UUID, Reihenfolge der Markierung).
 * @param {(actor: Actor) => boolean} [filter]  zusätzliche Bedingung (Standard: Token hat einen Actor)
 * @returns {Actor[]}
 */
export function controlledActors(filter = actor => !!actor) {
  const tokens = canvas?.tokens?.controlled ?? [];
  return [...new Map(tokens.filter(t => t.actor && filter(t.actor)).map(t => [t.actor.uuid, t.actor])).values()];
}

/** Änderung „addiere n auf <key>“ (v13: mode, v14: type). */
export function addChange(key, n) {
  const base = { key, value: String(n) };
  return game.release?.generation >= 14 ? { ...base, type: "add" } : { ...base, mode: CONST.ACTIVE_EFFECT_MODES.ADD };
}
