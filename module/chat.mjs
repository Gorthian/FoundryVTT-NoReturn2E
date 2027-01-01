import { defendAgainst, rollDamage, resistFromMessage, applyCoupDeGrace } from "./combat.mjs";
import { applyPsiDamage } from "./psi.mjs";
import { rollPool } from "./dice/pool.mjs";
import { applyDamageTo, applyBuffTo } from "./socket.mjs";
import { startClinch } from "./style-actions.mjs";
import { targetOrControlledTokens } from "./util.mjs";

/**
 * Chat-Interaktionen: Buttons in Würfelkarten.
 */
export function registerChatHooks() {
  Hooks.on("renderChatMessageHTML", (message, html) => {
    const el = html instanceof HTMLElement ? html : html[0];
    if (!el) return;
    prepareButtons(message, el);
    el.querySelectorAll("[data-nr-action]").forEach(btn => {
      btn.addEventListener("click", ev => {
        ev.preventDefault();
        ev.stopPropagation();
        onAction(message, btn);
      });
    });
    // Einklappbare Würfeldetails
    el.querySelectorAll(".nr-dice-toggle").forEach(t => t.addEventListener("click", () => t.closest(".nr-card")?.classList.toggle("nr-show-dice")));
  });
}

/** Buttons verbergen, die der aktuelle Benutzer nicht auslösen darf. */
function prepareButtons(message, el) {
  const f = message.flags?.noreturn ?? {};
  el.querySelectorAll("[data-nr-action]").forEach(btn => {
    const action = btn.dataset.nrAction;
    let allowed = true;
    if (["defend", "noDefense", "resist", "psiDamage"].includes(action)) {
      const uuid = btn.dataset.tokenUuid || btn.dataset.actorUuid;
      // Schadenskarte ohne festes Ziel: Widerstand für markierte/ausgewählte Tokens, Rechte prüft resistFromMessage
      if (action === "resist" && !uuid) return;
      const doc = uuid ? fromUuidSync(uuid) : null;
      const actor = doc?.actor ?? doc;
      allowed = game.user.isGM || !!actor?.isOwner;
    } else if (action === "coup") {
      allowed = game.user.isGM;
    } else if (action === "damageNoTarget") {
      const actor = f.attack?.actorUuid ? fromUuidSync(f.attack.actorUuid) : null;
      allowed = game.user.isGM || !!actor?.isOwner;
    } else if (action === "damage" || action === "clinch") {
      const actor = f.defense?.attack?.actorUuid ? fromUuidSync(f.defense.attack.actorUuid) : null;
      allowed = game.user.isGM || !!actor?.isOwner;
    } else if (action === "applyTargets") {
      allowed = game.user.isGM;
    } else if (action === "styleBuff") {
      // Nur wer die Karte erzeugt hat (oder die SL) darf die Wirkung verteilen
      allowed = game.user.isGM || !!message.isAuthor;
    } else if (action === "reroll") {
      const actor = f.reroll?.actorUuid ? fromUuidSync(f.reroll.actorUuid) : null;
      allowed = !!actor?.isOwner;
    }
    if (!allowed) btn.classList.add("nr-hidden-btn");
  });
}

async function onAction(message, btn) {
  const action = btn.dataset.nrAction;
  const f = message.flags?.noreturn ?? {};
  switch (action) {
    case "defend":
      return defendAgainst(message, btn.dataset.tokenUuid, false, Number(btn.dataset.index) || 1);
    case "noDefense":
      return defendAgainst(message, btn.dataset.tokenUuid, true, Number(btn.dataset.index) || 1);
    case "damage":
      if (!f.defense) return;
      return rollDamage(f.defense);
    case "damageNoTarget":
      // Schaden ohne Ziel/Verteidigung (Objekte, vergessene Markierung, Flächenschaden): Treffer ohne Gute Treffer
      if (!f.attack || f.attack.rangeFail) return;
      return rollDamage({ attack: f.attack, defender: null, goodHits: 0, blocked: false, hit: true });
    case "coup":
      return applyCoupDeGrace(btn.dataset.tokenUuid);
    case "clinch":
      if (!f.defense) return;
      return startClinch(f.defense);
    case "resist":
      return resistFromMessage(message);
    case "psiDamage":
      return applyPsiDamage(message, btn.dataset.tokenUuid);
    case "reroll":
      return rerollWithAdrenalin(message);
    case "styleBuff": {
      if (!game.user.isGM && !message.isAuthor) return;
      const d = btn.dataset;
      const result = await applyBuffTo(d.targetUuid, { kind: d.kind, n: Number(d.n) || 0, hours: Number(d.hours) || 0, source: d.source });
      const key = result === "applied" ? "NR.Style.Buff.Applied" : result === "delegated" ? "NR.Style.Buff.Delegated" : "NR.Style.Buff.Unavailable";
      return ui.notifications.info(game.i18n.format(key, { source: d.source }));
    }
    case "applyTargets": {
      // Schaden an alle markierten Ziele (GM-Hilfe für Flächenangriffe)
      if (!game.user.isGM) return;
      const payload = f.damage;
      if (!payload) return;
      const missing = [];
      const tokens = targetOrControlledTokens();
      if (!tokens.length) return ui.notifications.warn(game.i18n.localize("NR.Notify.NoTargetsForDamage"));
      for (const t of tokens) {
        const result = await applyDamageTo(t.actor?.uuid ?? t.document.uuid, {
          amount: payload.amount, zones: payload.zones, attack: payload.attack, label: payload.weaponName
        });
        if (result === "unavailable") missing.push(t.name);
      }
      if (missing.length) ui.notifications.warn(game.i18n.format("NR.Notify.DamageSkipped", { names: missing.join(", ") }));
      return;
    }
  }
}

/** Probe mit Adrenalin (oder Meditation) wiederholen (S. 83). */
async function rerollWithAdrenalin(message) {
  const data = message.flags.noreturn?.reroll;
  if (!data) return;
  const actor = await fromUuid(data.actorUuid);
  if (!actor?.isOwner) return;
  // Guard vor jedem Verbrauch/Wurf: Crafting-Proben (S. 112–114) dürfen nicht per Adrenalin/Meditation wiederholt werden
  if (data.crafting) return ui.notifications.warn(game.i18n.localize("NR.Notify.CraftingNoReroll"));
  let kind = "adrenalin";
  if (actor.system.adrenalinLeft <= 0) {
    if (actor.system.meditationLeft > 0) kind = "meditation";
    else return ui.notifications.warn(game.i18n.localize("NR.Notify.NoAdrenalin"));
  }
  await actor.spendAdrenalin(kind);
  return rollPool({
    actor, label: `${data.label} (${kind === "adrenalin" ? "Adrenalin" : "Meditation"}: Wiederholung)`,
    subtitle: data.subtitle, dice: data.dice, bonusDice: data.bonusDice, malusDice: data.malusDice,
    points: data.points, mw: data.mw, hazard: data.hazard, leiden: data.leiden,
    multiplier: data.multiplier ?? 1, flags: data.flags, skillKey: data.skillKey, crafting: !!data.crafting
  });
}
