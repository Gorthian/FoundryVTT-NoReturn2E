/**
 * Gemeinsame Hilfsfunktionen (HTML-Escape, GM-Prüfung, Tokens, TextEditor, ActiveEffect-Änderungen).
 * Keine Abhängigkeiten zu anderen Systemmodulen, damit jedes Modul sie ohne Zirkelbezug importieren kann.
 */

/** HTML-Escape für Text, der in Chatkarten und Dialoge eingebettet wird. */
export const esc = s => foundry.utils.escapeHTML(String(s ?? ""));

/** Nur die aktive Spielleitung führt automatische Abläufe aus (verhindert Doppelausführung bei mehreren GMs). */
export const isActiveGM = () => Boolean(globalThis.game?.user?.isGM && globalThis.game.user.id && globalThis.game.users?.activeGM?.id === globalThis.game.user.id);

/** Markierte Ziele des Benutzers, oder – falls keine markiert sind – die aktuell ausgewählten Tokens. */
export function targetOrControlledTokens() {
  const targets = globalThis.game?.user?.targets;
  return targets?.size ? Array.from(targets) : (globalThis.canvas?.tokens?.controlled ?? []);
}

/** HTML-Inhalt eines Dokuments über den Foundry-TextEditor anreichern (inkl. Geheimtexte für Besitzer). */
export async function enrichHTML(html, doc) {
  return foundry.applications.ux.TextEditor.implementation.enrichHTML(html ?? "", { relativeTo: doc, secrets: !!doc?.isOwner });
}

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
