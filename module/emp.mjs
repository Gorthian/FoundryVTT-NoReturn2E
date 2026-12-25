import { esc } from "./util.mjs";
import { empDamageOutcome, EMP_OUTCOME } from "./data/armor-rules.mjs";
import { applyChatMode } from "./dice/pool.mjs";

const { DialogV2 } = foundry.applications.api;

/**
 * Aktion „EMP-Schaden“ an einem Gerät (S. 245): Schaden eingeben, Wirkung als Chatnachricht ausgeben.
 * Guards (Rechte, Eingabe) laufen vor Chat und Ressourcenänderung.
 * @param {Item} item  Gerät (Typ gear)
 */
export async function empDamageDialog(item) {
  if (!item || item.type !== "gear") return null;
  if (!(item.isOwner || game.user.isGM)) {
    ui.notifications.warn(game.i18n.localize("NR.Emp.NoPermission"));
    return null;
  }
  const result = await DialogV2.prompt({
    window: { title: game.i18n.format("NR.Emp.Title", { name: item.name }), icon: "fa-solid fa-bolt" },
    classes: ["noreturn"],
    content: `<div class="form-group"><label>${esc(game.i18n.localize("NR.Emp.Damage"))}</label><input type="number" name="damage" value="1" min="1" step="1" autofocus></div>`,
    ok: {
      label: game.i18n.localize("NR.Emp.Apply"),
      icon: "fa-solid fa-bolt",
      callback: (event, button) => Number(button.form.elements.damage.value)
    },
    rejectClose: false
  }).catch(() => null);
  if (result === null || result === undefined) return null;
  const damage = Number.isFinite(result) ? Math.floor(result) : 0;
  if (damage <= 0) {
    ui.notifications.warn(game.i18n.localize("NR.Emp.InvalidDamage"));
    return null;
  }
  return applyEmpDamage(item, damage);
}

/** Wendet EMP-Schaden an: Ergebnis im Chat; bei „Gerät aus“/„zerstört“ wird das Flag `system.disabled` gesetzt. */
export async function applyEmpDamage(item, rawDamage) {
  if (!(item.isOwner || game.user.isGM)) return null;
  const damage = Number.isFinite(Number(rawDamage)) ? Math.floor(Number(rawDamage)) : 0;
  if (damage <= 0) return null;
  const protection = item.system.empSchutz;
  const outcome = empDamageOutcome(damage, protection);
  if (outcome !== EMP_OUTCOME.UNAFFECTED && !item.system.disabled) await item.update({ "system.disabled": true });
  const cls = outcome === EMP_OUTCOME.UNAFFECTED ? "good" : "bad";
  const msgData = {
    speaker: ChatMessage.getSpeaker({ actor: item.actor }),
    content: `<div class="nr-card"><header class="nr-card-head"><h3>${esc(item.name)}</h3></header>`
      + `<p>${esc(game.i18n.format("NR.Emp.Result", { damage, protection }))}</p>`
      + `<p class="nr-result ${cls}">${esc(game.i18n.localize(`NR.Emp.Outcome.${outcome}`))}</p></div>`
  };
  applyChatMode(msgData);
  return ChatMessage.create(msgData);
}
