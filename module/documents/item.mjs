import { NR } from "../config.mjs";
import { attackWithWeapon } from "../combat.mjs";
import { castPsiApp } from "../psi.mjs";
import { infect } from "../disease.mjs";
import { useDoctor, useCraftedBuff, useHover, usePowerNap, useSplit } from "../style-actions.mjs";
import { enrichHTML, esc } from "../util.mjs";
import { addTimedEffect, durationText } from "../timed.mjs";
import { planConsumption } from "../data/drug-rules.mjs";
import { traitLimitCheck, MAX_TRAITS } from "../data/progress-rules.mjs";

const { renderTemplate } = foundry.applications.handlebars;

/** UUIDs von Items, deren Konsum-Aktion gerade läuft (Doppelklick-Sperre, Issue #30). */
const CONSUMING = new Set();

export class NRItem extends foundry.documents.Item {

  /** Standard-Icons je Typ. */
  static DEFAULT_ICONS = {
    weapon: "icons/svg/sword.svg",
    ammo: "icons/svg/target.svg",
    armor: "icons/svg/shield.svg",
    gear: "icons/svg/item-bag.svg",
    skill: "icons/svg/book.svg",
    psiPower: "icons/svg/daze.svg",
    psiApp: "icons/svg/aura.svg",
    styleSkill: "icons/svg/combat.svg",
    species: "icons/svg/mystery-man.svg",
    abnormality: "icons/svg/biohazard.svg",
    bioTrait: "icons/svg/pawprint.svg",
    advantage: "icons/svg/upgrade.svg",
    trait: "icons/svg/heal.svg",
    augment: "icons/svg/clockwork.svg",
    disease: "icons/svg/biohazard.svg",
    flora: "icons/svg/pawprint.svg"
  };

  /** @override */
  async _preCreate(data, options, user) {
    if ((await super._preCreate(data, options, user)) === false) return false;
    if (!data.img || data.img === Item.DEFAULT_ICON) this.updateSource({ img: NRItem.DEFAULT_ICONS[this.type] ?? Item.DEFAULT_ICON });
    // Merkmal-Obergrenze (S. 117–128): nur Warnung, kein Blockieren – das 7. Merkmal ersetzt ein altes
    if (this.type === "trait" && this.parent?.documentName === "Actor" && this.parent.type === "character") {
      const count = this.parent.items.filter(i => i.type === "trait").length + 1;
      if (!traitLimitCheck(count).ok) ui.notifications.warn(game.i18n.format("NR.Trait.LimitExceeded", { max: MAX_TRAITS }));
    }
  }

  /** @override – Spezies überträgt Startwerte auf den Charakter (S. 134). */
  async _onCreate(data, options, userId) {
    await super._onCreate(data, options, userId);
    if (game.user.id !== userId || !this.parent || this.parent.documentName !== "Actor") return;
    const actor = this.parent;
    if (this.type === "species" && actor.type !== "vehicle") {
      const s = this.system;
      await actor.update({
        "system.tpBase": s.tp,
        "system.infection.dice": s.irDice,
        "system.infection.points": s.irPoints,
        "system.special.adrenalin.value": s.adrenalin,
        "system.psyche.base": s.psyche,
        "system.organismus.base": s.organismus,
        "system.details.species": this.name
      });
      // Nur eine Spezies je Charakter
      const others = actor.items.filter(i => i.type === "species" && i.id !== this.id).map(i => i.id);
      if (others.length) await actor.deleteEmbeddedDocuments("Item", others);
    }
  }

  /** Hauptaktion eines Items. */
  async use() {
    const actor = this.actor;
    switch (this.type) {
      case "weapon":
        if (!actor) return this.toChat();
        return attackWithWeapon(actor, this);
      case "skill":
        if (!actor) return this.toChat();
        return actor.rollCustomSkill(this);
      case "psiApp":
        if (!actor) return this.toChat();
        return castPsiApp(actor, this);
      case "psiPower":
        if (!actor) return this.toChat();
        return actor.rollCheck({ label: this.name, dice: this.system.value, subtitle: `${this.name} ${this.system.value}`, allowPass: false });
      case "styleSkill":
        return this.useStyle();
      case "disease":
        // Nicht aktive Krankheit am Actor: Infektionsprobe; sonst Chatkarte
        if (actor && !this.system.active) return infect(actor, this);
        return this.toChat();
      default:
        return this.toChat();
    }
  }

  /**
   * Style-Skill einsetzen: Chatkarte mit Hinweistext; bei begrenzten Einsätzen (z. B. Déjà-vu einmal je Sitzung)
   * wird einer verbraucht.
   */
  async useStyle() {
    const s = this.system;
    if (!this.actor) return this.toChat({ hint: s.hint });
    // Umschaltbare Zustände (Metamorphose): Einsetzen wechselt zwischen aktiv und inaktiv
    if (s.key === "metamorphose") {
      if (!this.isOwner) return ui.notifications.warn(game.i18n.localize("NR.Notify.NotOwner"));
      const active = !s.active;
      await this.update({ "system.active": active });
      return this.toChat({ hint: s.hint, usesText: game.i18n.localize(active ? "NR.Style.StateOn" : "NR.Style.StateOff") });
    }
    // Aktive Style-Skills mit eigener Probe/Wirkung
    switch (s.key) {
      case "derDoktor": return useDoctor(this.actor);
      case "mixology": return useCraftedBuff(this.actor, { skillName: "Ambrosia", source: this.name });
      case "sterneKueche": return useCraftedBuff(this.actor, { skillName: "Kochen", source: this.name });
      case "ruettelflug": return useHover(this.actor);
      case "powerNap": return usePowerNap(this.actor);
      case "split": return useSplit(this.actor);
    }
    let usesText = null;
    if (s.uses.max > 0) {
      if (s.uses.value <= 0) {
        ui.notifications.warn(game.i18n.format("NR.Style.NoUsesLeft", { name: this.name }));
        return null;
      }
      const next = Math.max(0, s.uses.value - 1); // vor dem Update berechnen (s ist live)
      if (this.isOwner) await this.update({ "system.uses.value": next });
      usesText = game.i18n.format("NR.Style.UsesLeft", { n: next, max: s.uses.max, per: s.uses.per });
    }
    return this.toChat({ hint: s.hint, usesText });
  }

  /**
   * Präparat konsumieren (Issue #30): Menge −1, zeitlich begrenzten Effekt anlegen, knappe Chat-Notiz mit Hinweisen.
   * Alle Guards (Besitzer-Recht, Menge, gültige Wirkung/Dauer) laufen vor jeder Änderung; bei Abbruch passiert nichts.
   * @returns {Promise<{effect: ActiveEffect|null, quantity: number}|null>}
   */
  async consume() {
    const actor = this.actor;
    if (this.type !== "gear" || !actor) return null;
    if (!this.isOwner || !actor.isOwner) {
      ui.notifications.warn(game.i18n.localize("NR.Notify.NotOwner"));
      return null;
    }
    const plan = planConsumption({
      name: this.name, img: this.img, quantity: this.system.quantity, drug: this.system.drug,
      allowedTargets: Object.keys(NR.modifierTargets)
    });
    if (!plan.ok) {
      ui.notifications.warn(game.i18n.format(`NR.Drug.Blocked.${plan.reason}`, { name: this.name }));
      return null;
    }
    // Doppelklick-Sperre: pro Item läuft nur eine Konsum-Aktion
    if (CONSUMING.has(this.uuid)) return null;
    CONSUMING.add(this.uuid);
    try {
      return await this.#consumeLocked(plan);
    } finally {
      CONSUMING.delete(this.uuid);
    }
  }

  async #consumeLocked(plan) {
    const actor = this.actor;
    const prevQuantity = plan.nextQuantity + 1;
    // Re-Check direkt vor der Änderung: Menge darf sich seit der Planung nicht verändert haben
    if (Number(this.system.quantity) !== prevQuantity) {
      ui.notifications.warn(game.i18n.format("NR.Drug.Blocked.noStock", { name: this.name }));
      return null;
    }
    // Zuerst Menge reduzieren, dann Effekt anlegen; bei Fehler Menge zurücksetzen
    await this.update({ "system.quantity": plan.nextQuantity });
    const spec = plan.spec && { ...plan.spec, description: `<p>${esc(this.name)}</p>` };
    let effect = null;
    try {
      effect = spec ? await addTimedEffect(actor, spec) : null;
    } catch (err) {
      await this.update({ "system.quantity": prevQuantity });
      throw err;
    }
    const i18n = game.i18n;
    const lines = [`<p><strong>${esc(this.name)}</strong>: ${esc(i18n.format("NR.Drug.Consumed", { n: plan.nextQuantity }))}</p>`];
    if (spec && spec.value != null) lines.push(`<p>${esc(durationText(spec.value, spec.unit))}</p>`);
    if (plan.durationNote) lines.push(`<p class="nr-bad"><i class="fa-solid fa-hourglass-half"></i> ${esc(i18n.localize("NR.Drug.DurationUnknown"))}</p>`);
    if (plan.notes.note) lines.push(`<p>${esc(plan.notes.note)}</p>`);
    if (plan.notes.sideEffect) lines.push(`<p class="nr-bad"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(i18n.localize("NR.Drug.SideEffect"))}: ${esc(plan.notes.sideEffect)}</p>`);
    if (plan.notes.overdose) lines.push(`<p class="nr-bad"><i class="fa-solid fa-skull"></i> ${esc(i18n.localize("NR.Drug.Overdose"))}: ${esc(plan.notes.overdose)}</p>`);
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="nr-card"><h3><i class="fa-solid fa-pills"></i> ${esc(i18n.localize("NR.Drug.Consume"))}</h3>${lines.join("")}</div>`
    });
    return { effect, quantity: plan.nextQuantity };
  }

  /** Beschreibung als Chatkarte. */
  async toChat({ hint = "", usesText = null } = {}) {
    const description = await enrichHTML(this.system.description, this);
    const content = await renderTemplate("systems/noreturn/templates/chat/item-card.hbs", {
      item: this, system: this.system, description, stats: this.chatStats(), hint, usesText
    });
    return ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: this.actor }), content });
  }

  /** Kurze Werteliste für Chat und Tooltips. */
  chatStats() {
    const s = this.system;
    const st = [];
    const t = (key, data) => game.i18n.format(`NR.Txt.Stats.${key}`, data);
    const ts = s.ts ? NR.techLevels[s.ts] : null;
    switch (this.type) {
      case "weapon":
        st.push(NR.weaponCategories[s.category]?.label, t("Damage", { v: s.damageLabel }));
        if (s.attackDice) st.push(t("AttackDice", { n: s.attackDice }));
        if (s.parryDice) st.push(t("ParryDice", { n: s.parryDice }));
        if (s.blockDice) st.push(t("BlockDice", { n: s.blockDice }));
        if (s.modes.length) st.push(t("Mode", { v: s.modes.join(", ") }));
        if (s.modes.length || s.rd) st.push(t("Rd", { v: `${s.rd}${s.rdFolded ? `(${s.rdFolded})` : ""}` }));
        if (s.ammo.max) st.push(t("Charge", { v: s.ammo.value, max: s.ammo.max, c: s.ammo.container }));
        break;
      case "armor":
        st.push(t("Armor", { rw: s.rw, mk: NR.materialCategories[s.mk] }), t("Comfort", { v: s.komfort }), t("Zones", { v: s.zones.join(", ") }));
        break;
      case "ammo":
        if (s.damage) st.push(t("Damage", { v: s.damage }));
        if (s.damageBonus) st.push(t("BonusDamage", { v: `${s.damageBonus > 0 ? "+" : ""}${s.damageBonus}` }));
        if (s.pierce) st.push(NR.armorPiercing[s.pierce]);
        if (s.radius) st.push(t("Radius", { v: s.radius }));
        break;
      case "psiApp":
        st.push(NR.psiPowers[s.power]?.label, `${NR.psiDifficulties[s.difficulty]?.label} (${s.min}–${s.max})`);
        if (s.hold) st.push(t("Hold", { v: s.hold }));
        if (s.defensive) st.push(t("Defensive"));
        break;
      case "styleSkill":
        st.push(`${s.gp} GP / ${s.ep} EP`);
        if (s.prerequisites) st.push(t("Prerequisites", { v: s.prerequisites }));
        break;
      case "abnormality":
      case "bioTrait":
        if (s.gp) st.push(`${s.gp} GP${s.perLevel ? t("PerLevel") : ""}`);
        break;
      case "advantage":
        st.push(t("Markers", { kind: NR.advantageKinds[s.kind], n: s.markers }));
        break;
      case "species":
        st.push(`${s.gp} GP`, t("Tp", { v: s.tp }), t("Ir", { v: `${s.irDice}W6${s.irPoints ? s.irPoints : ""}` }), t("Adrenalin", { v: s.adrenalin }), t("Psyche", { v: s.psyche }));
        break;
      case "disease":
        st.push(game.i18n.format("NR.Disease.IntensityStat", { v: s.intensity }), game.i18n.format("NR.Disease.IdentStat", { v: s.identification }));
        if (s.active) st.push(game.i18n.format("NR.Disease.DaysStat", { v: s.days }));
        break;
      case "flora":
        if (s.region) st.push(s.region);
        break;
      case "augment":
        st.push(NR.augmentKinds[s.kind]);
        if (s.orgLoss) st.push(t("OrgLoss", { v: s.orgLoss }));
        if (s.psycheLoss) st.push(t("PsycheLoss", { v: s.psycheLoss }));
        break;
    }
    if (ts) st.push(ts);
    if (s.price) st.push(`${s.price.toLocaleString(game.i18n.lang)} N$`);
    return st.filter(Boolean);
  }
}
