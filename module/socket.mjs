/**
 * Socket-Anbindung: Aktionen, für die Spieler keine Rechte haben (z. B. Schaden an fremden
 * Zielen bei Flächenangriffen), werden an eine aktive Spielleitung delegiert.
 */
import { addTimedEffect } from "./timed.mjs";
import { TIME } from "./time.mjs";
import { addChange } from "./util.mjs";

const CHANNEL = "system.noreturn";

export function registerSocket() {
  game.socket.on(CHANNEL, onMessage);
}

/** Die Spielleitung, die Delegationen ausführt (stabil: erste aktive GM-ID). */
function executingGM() {
  return game.users.activeGM ?? null;
}

/**
 * Wendet Schaden auf ein Ziel an – direkt bei ausreichenden Rechten, sonst über die Spielleitung.
 * @param {string} targetUuid  UUID von Actor oder Token
 * @param {object} payload     { amount, zones, attack, label }
 * @returns {Promise<"applied"|"delegated"|"unavailable">}
 */
export async function applyDamageTo(targetUuid, payload) {
  const doc = await fromUuid(targetUuid);
  const actor = doc?.actor ?? doc;
  if (!actor) return "unavailable";
  if (actor.isOwner) {
    await actor.resistDamage({ amount: payload.amount, zones: payload.zones, attack: payload.attack, label: payload.label, skipDialog: !!payload.skipDialog });
    return "applied";
  }
  const gm = executingGM();
  if (!gm) return "unavailable";
  game.socket.emit(CHANNEL, { type: "applyDamage", gmId: gm.id, userId: game.user.id, targetUuid, payload });
  return "delegated";
}

/**
 * Wendet eine Bonus-/Malus-Wirkung (Der Doktor, Mixology, Sterne-Küche) auf ein Ziel an – direkt oder über die Spielleitung.
 * @param {string} targetUuid  UUID des Actors
 * @param {{kind: string, n: number}} payload  kind: bonus | malus | adrenalin
 * @returns {Promise<"applied"|"delegated"|"unavailable">}
 */
export async function applyBuffTo(targetUuid, payload) {
  const doc = await fromUuid(targetUuid);
  const actor = doc?.actor ?? doc;
  if (!actor || actor.type === "vehicle") return "unavailable";
  if (actor.isOwner) {
    await applyBuff(actor, payload);
    return "applied";
  }
  const gm = executingGM();
  if (!gm) return "unavailable";
  game.socket.emit(CHANNEL, { type: "applyBuff", gmId: gm.id, userId: game.user.id, targetUuid, payload });
  return "delegated";
}

const BUFF_KINDS = new Set(["bonus", "malus", "adrenalin", "clinch", "clinchEnd", "timed"]);

async function applyBuff(actor, payload) {
  // Fahrzeuge haben weder Bonus-/Malus-Felder noch Adrenalin; unbekannte Arten ignorieren
  if (actor.type === "vehicle" || !BUFF_KINDS.has(payload.kind)) return;
  if (["bonus", "malus"].includes(payload.kind) && !(Number(payload.n) > 0)) return;
  if (payload.kind === "clinch" || payload.kind === "clinchEnd") return applyClinch(actor, payload);
  if (payload.kind === "timed") {
    const spec = sanitizeTimedSpec(payload.spec);
    return spec ? addTimedEffect(actor, spec) : undefined;
  }
  const { kind, hours, source } = payload;
  const n = Number(payload.n);
  if ((kind === "bonus" || kind === "malus") && hours > 0 && n > 0) {
    // Zeitlich begrenzt (Der Doktor 4 h/12 h, Mixology/Sterne-Küche 2 h): ActiveEffect, der von selbst abläuft
    const field = kind === "bonus" ? "system.timedBonus" : "system.timedMalus";
    return addTimedEffect(actor, {
      name: `${source || game.i18n.localize("NR.Timed.Buff")}: ${kind === "bonus" ? "+" : "−"}${n}W`,
      img: kind === "bonus" ? "icons/svg/upgrade.svg" : "icons/svg/downgrade.svg",
      value: hours, unit: "hour", source, changes: [addChange(field, n)]
    });
  }
  if (kind === "bonus") return actor.update({ "system.tempBonus": actor.system.tempBonus + n });
  if (kind === "malus") return actor.update({ "system.tempMalus": actor.system.tempMalus + n });
  if (kind === "adrenalin") return actor.update({ "system.special.adrenalin.used": 0 });
}

/** Prüft die Spezifikation eines zeitlichen Effekts aus einer Socket-Nachricht; ungültige Angaben werden verworfen. */
function sanitizeTimedSpec(spec) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return null;
  if (typeof spec.name !== "string" || !spec.name.trim()) return null;
  const value = spec.value === null || spec.value === undefined ? null : Number(spec.value);
  if (value !== null && !(Number.isFinite(value) && value > 0)) return null;
  if (spec.unit !== undefined && !(typeof spec.unit === "string" && spec.unit in TIME.units)) return null;
  const changes = Array.isArray(spec.changes) ? spec.changes.filter(c => c && typeof c.key === "string") : [];
  const statuses = Array.isArray(spec.statuses) ? spec.statuses.filter(s => typeof s === "string") : [];
  return { ...spec, name: spec.name.trim(), value, changes, statuses };
}

/** Clinch (Ringen): Zustand am Akteur setzen oder beenden. */
async function applyClinch(actor, { kind, partnerUuid, holder }) {
  if (kind === "clinch") return actor.setFlag("noreturn", "clinch", { partnerUuid, holder: !!holder });
  if (kind === "clinchEnd") return actor.unsetFlag("noreturn", "clinch");
}

async function onMessage(msg) {
  if (msg?.gmId !== game.user.id || !game.user.isGM) return;
  // Nur Nachrichten bekannter, aktiver Benutzer*innen und mit sinnvollem Inhalt ausführen
  if (!game.users.get(msg.userId)?.active) return;
  if (msg.type === "applyDamage") {
    const doc = await fromUuid(msg.targetUuid);
    const actor = doc?.actor ?? doc;
    if (!actor) return;
    const { amount, zones, attack, label } = msg.payload ?? {};
    if (!(Number(amount) > 0) || !Number.isFinite(Number(amount))) return;
    if (zones !== undefined && !Array.isArray(zones)) return;
    // Ohne Dialog, da Spielleitung statt Besitzer*in würfelt
    await actor.resistDamage({ amount, zones, attack, label, skipDialog: true });
  }
  if (msg.type === "applyBuff") {
    const doc = await fromUuid(msg.targetUuid);
    const actor = doc?.actor ?? doc;
    if (actor) await applyBuff(actor, msg.payload ?? {});
  }
}
