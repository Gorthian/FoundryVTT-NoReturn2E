import { NR } from "../config.mjs";
import { manualDamageDialog } from "../combat.mjs";
import { collectPower, rollPsiFail, togglePsiActive, useBloodPower } from "../psi.mjs";
import { rollHitZone } from "../dice/pool.mjs";
import { downloadMannifest, promptImport } from "../apps/mannifest.mjs";
import { openCharacterGenerator } from "../apps/character-generator.mjs";
import { timedEffects, endTimedEffect } from "../timed.mjs";
import { openCompendiumSync } from "../sync.mjs";
import { esc, enrichHTML } from "../util.mjs";
import { clampNonNegativeInt } from "../data/training.mjs";
import { computeSkillPool } from "../data/creature-rules.mjs";
import { highestZoneDamage } from "../data/damage-rules.mjs";
import { totalComfort, comfortMovementPenalty } from "../data/armor-rules.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ActorSheetV2 } = foundry.applications.sheets;

/**
 * Charakterbogen für Charaktere und NSC/Kreaturen.
 */
export class NRActorSheet extends HandlebarsApplicationMixin(ActorSheetV2) {

  static DEFAULT_OPTIONS = {
    classes: ["noreturn", "sheet", "actor"],
    position: { width: 900, height: 820 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      rollAttribute: NRActorSheet.#onRollAttribute,
      mannifestExport: NRActorSheet.#onMannifestExport,
      mannifestImport: NRActorSheet.#onMannifestImport,
      openGenerator: NRActorSheet.#onOpenGenerator,
      syncCompendium: NRActorSheet.#onSyncCompendium,
      rollSkill: NRActorSheet.#onRollSkill,
      trainCreature: NRActorSheet.#onTrainCreature,
      useItem: NRActorSheet.#onUseItem,
      consumeItem: NRActorSheet.#onConsumeItem,
      editItem: NRActorSheet.#onEditItem,
      deleteItem: NRActorSheet.#onDeleteItem,
      createItem: NRActorSheet.#onCreateItem,
      toggleEquip: NRActorSheet.#onToggleEquip,
      toggleHeld: NRActorSheet.#onToggleHeld,
      toggleActive: NRActorSheet.#onTogglePsiActive,
      bloodPower: NRActorSheet.#onBloodPower,
      toggleDescription: NRActorSheet.#onToggleDescription,
      adrenalin: NRActorSheet.#onAdrenalin,
      rest: NRActorSheet.#onRest,
      collectPower: NRActorSheet.#onCollectPower,
      psiFail: NRActorSheet.#onPsiFail,
      manualDamage: NRActorSheet.#onManualDamage,
      heal: NRActorSheet.#onHeal,
      regenerate: NRActorSheet.#onRegenerate,
      rollInfection: NRActorSheet.#onRollInfection,
      diseaseAdvance: NRActorSheet.#onDiseaseAdvance,
      diseaseCure: NRActorSheet.#onDiseaseCure,
      degeneration: NRActorSheet.#onDegeneration,
      advance: NRActorSheet.#onAdvance,
      buyTrait: NRActorSheet.#onBuyTrait,
      reload: NRActorSheet.#onReload,
      resetDefenses: NRActorSheet.#onResetDefenses,
      hitZone: NRActorSheet.#onHitZone,
      itemQuantity: NRActorSheet.#onItemQuantity,
      overdrive: NRActorSheet.#onOverdrive,
      empHit: NRActorSheet.#onEmpHit,
      switchPersonality: NRActorSheet.#onSwitchPersonality,
      breakClinch: NRActorSheet.#onBreakClinch,
      endTimed: NRActorSheet.#onEndTimed
    }
  };

  static PARTS = {
    header: { template: "systems/noreturn/templates/actor/header.hbs" },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    stats: { template: "systems/noreturn/templates/actor/tab-stats.hbs", scrollable: [""] },
    combat: { template: "systems/noreturn/templates/actor/tab-combat.hbs", scrollable: [""] },
    psi: { template: "systems/noreturn/templates/actor/tab-psi.hbs", scrollable: [""] },
    traits: { template: "systems/noreturn/templates/actor/tab-traits.hbs", scrollable: [""] },
    inventory: { template: "systems/noreturn/templates/actor/tab-inventory.hbs", scrollable: [""] },
    bio: { template: "systems/noreturn/templates/actor/tab-bio.hbs", scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "stats", icon: "fa-solid fa-dice-six" },
        { id: "combat", icon: "fa-solid fa-crosshairs" },
        { id: "psi", icon: "fa-solid fa-brain" },
        { id: "traits", icon: "fa-solid fa-dna" },
        { id: "inventory", icon: "fa-solid fa-suitcase" },
        { id: "bio", icon: "fa-solid fa-address-card" }
      ],
      initial: "stats",
      labelPrefix: "NR.Tab"
    }
  };

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const actor = this.actor;
    const sys = actor.system;
    const items = actor.items.contents.sort((a, b) => (a.sort || 0) - (b.sort || 0));
    const byType = type => items.filter(i => i.type === type);
    const rows = (type, filter = () => true) => byType(type).filter(filter).map(item => ({ item, stats: item.chatStats() }));

    // Fertigkeiten nach Attribut gruppieren
    const skillGroups = Object.entries(NR.attributes).map(([key, a]) => ({
      key, label: a.label, attr: sys.attr[key],
      skills: Object.values(sys.skillList).filter(s => s.attr === key).map(s => ({
        ...s, cost: actor.type === "character" ? actor.advancementCost("skill", sys.skills[s.key].value, { skillKey: s.key }) : null
      }))
    }));

    const noUntrainedMalus = actor.type === "npc" && sys.noUntrainedMalus === true;
    const customSkills = byType("skill").map(i => {
      const a = i.system.attribute ? sys.attr[i.system.attribute] : null;
      return { item: i, attrAbbr: a?.abbr ?? "–", pool: a ? computeSkillPool(a.total, i.system.value, { noUntrainedMalus }) : i.system.value, category: NR.customSkillCategories[i.system.category],
        cost: actor.type === "character" ? actor.advancementCost("custom", i.system.value, { item: i }) : null };
    });

    const weapons = byType("weapon").map(i => ({
      item: i, skill: sys.skillList[i.system.skillKey], damage: i.system.damageLabel,
      category: NR.weaponCategories[i.system.category]?.label, modes: i.system.modes.join(", ")
    }));
    const armor = byType("armor").map(i => ({ item: i, mk: NR.materialCategories[i.system.mk], zones: i.system.zones.join(", ") }));
    const komfort = totalComfort(byType("armor"));

    // PSI
    const powers = byType("psiPower").map(p => ({
      item: p, tier: p.system.tier, hmo: p.system.key === "kategorieB",
      cost: actor.type === "character" ? actor.advancementCost("psi", p.system.value) : null,
      apps: items.filter(i => i.type === "psiApp" && i.system.power === p.system.key).map(a => ({
        item: a, diff: NR.psiDifficulties[a.system.difficulty]?.label, hold: sys.psiHold(a)
      }))
    }));
    const knownKeys = new Set(powers.map(p => p.item.system.key));
    const orphanApps = byType("psiApp").filter(a => !knownKeys.has(a.system.power)).map(a => ({ item: a, diff: NR.psiDifficulties[a.system.difficulty]?.label, power: NR.psiPowers[a.system.power]?.label }));

    // Körperzonen-Layout (Sicht von vorne)
    const z = sys.zoneData;
    const body = {
      head: z["12"], armR: z["5"], torsoR: z["6"], torsoL: z["8"], armL: z["9"], belly: z["7"], pelvis: z["2"],
      thighR: z["4"], thighL: z["10"], legR: z["3"], legL: z["11"]
    };

    Object.assign(context, {
      actor, system: sys,
      isCharacter: actor.type === "character", isNpc: actor.type === "npc",
      awakened: sys.awakened, upgradeOnly: sys.awakened ? { ge: true, st: true, ko: true, be: true, wa: true } : {},
      skillGroups, customSkills, weapons, armor, komfort, komfortMalus: comfortMovementPenalty(komfort, sys.attr.ko.total),
      body,
      powers, orphanApps, psiAllowed: sys.speciesItem ? sys.speciesItem.system.psi : true,
      species: byType("species")[0] ?? null,
      abnormalities: rows("abnormality"), bioTraits: rows("bioTrait"),
      advantages: rows("advantage", i => i.system.kind === "vorteil"),
      disadvantages: rows("advantage", i => i.system.kind === "nachteil"),
      traitsJustice: rows("trait", i => i.system.kind === "justice"),
      traitsChaos: rows("trait", i => i.system.kind === "chaos"),
      hasSplit: actor.styleLevel("split") > 0, clinch: actor.getFlag("noreturn", "clinch") ?? null, styleSkills: rows("styleSkill"), augments: rows("augment"), diseases: rows("disease"),
      gear: rows("gear"), ammo: rows("ammo"), timedEffects: timedEffects(actor),
      adrenalinPips: Array.from({ length: sys.adrenalinMax }, (_, i) => ({ used: i >= sys.adrenalinLeft })),
      enrichedBiography: await enrichHTML(sys.biography, actor),
      enrichedNotes: await enrichHTML(sys.notes, actor),
      enrichedWanted: await enrichHTML(sys.wanted, actor),
      fields: actor.system.schema.fields,
      powerLevels: Object.fromEntries(Object.entries(NR.powerLevels).map(([k, v]) => [k, `${v.label} (${v.gp} GP, 1 GP = ${v.money} N$)`])),
      butterflyOptions: Object.fromEntries(Object.entries(NR.butterflyEffects).map(([k, v]) => [k, v.label])),
      reputationOptions: NR.reputation,
      leidenOptions: { 0: "–", 1: "L1", 2: "L2", 3: "L3" },
      attrCosts: Object.fromEntries(Object.keys(NR.attributes).map(k => [k, actor.type === "character" ? actor.advancementCost("attribute", sys.attributes[k].value, { skillKey: k }) : null])),
      specialCosts: actor.type === "character" ? {
        adrenalin: actor.advancementCost("special", sys.special.adrenalin.value),
        schmerztoleranz: actor.advancementCost("special", sys.special.schmerztoleranz.value),
        meditation: actor.advancementCost("special", sys.special.meditation.value)
      } : {}
    });
    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) context.tab = context.tabs[partId];
    return context;
  }

  /* -------------------------------------------- */
  /*  Aktionen                                     */
  /* -------------------------------------------- */

  /** Kopfzeilen-Menü: Im-/Export im Format des Verlags-Charaktergenerators. */
  _getHeaderControls() {
    const controls = super._getHeaderControls();
    if (this.document.type !== "character") return controls;
    controls.push(
      { icon: "fa-solid fa-user-pen", label: "NR.Gen.Edit", action: "openGenerator", visible: () => this.document.isOwner },
      { icon: "fa-solid fa-arrows-rotate", label: "NR.Sync.Open", action: "syncCompendium", visible: () => this.document.isOwner },
      { icon: "fa-solid fa-file-export", label: "NR.Mannifest.Export", action: "mannifestExport" },
      { icon: "fa-solid fa-file-import", label: "NR.Mannifest.Import", action: "mannifestImport", visible: () => this.document.isOwner && game.user.can("ACTOR_CREATE") }
    );
    return controls;
  }

  static #onMannifestExport() {
    downloadMannifest(this.document);
  }

  /** Charaktergenerator mit den Werten dieses Actors öffnen (Umbau). */
  static async #onOpenGenerator() {
    await openCharacterGenerator(this.document);
  }

  /** Items dieses Actors mit dem Kompendium abgleichen (Vorschau). */
  static #onSyncCompendium() {
    return openCompendiumSync(this.document);
  }

  static async #onMannifestImport() {
    await promptImport(this.document);
  }

  static async #onRollAttribute(event, target) {
    return this.actor.rollAttribute(target.dataset.attr);
  }

  static async #onRollSkill(event, target) {
    return this.actor.rollSkill(target.dataset.skill);
  }

  /**
   * Dressurversuch gegen diese Kreatur (eigene Auslegung #128): Der Trainer (markiertes/ausgewähltes
   * Token ungleich dieser Kreatur, sonst der zugewiesene Spielercharakter) würfelt die normale
   * Dressieren-Probe; das Ergebnis geht in `applyTrainingAttempt` (Sturheit-Fortschritt, Beastmaster).
   */
  static async #onTrainCreature() {
    if (!this.isEditable) return;
    const actor = this.actor;
    const trainer = (canvas?.tokens?.controlled ?? []).map(t => t.actor).find(a => a && a !== actor)
      ?? (game.user.character && game.user.character !== actor ? game.user.character : null);
    if (!trainer) return ui.notifications.warn(game.i18n.localize("NR.Notify.NoActor"));
    const result = await trainer.rollSkill("dressieren");
    if (!result) return null;
    return actor.applyTrainingAttempt({ success: result.success, trainer });
  }

  _getItem(target) {
    const id = target.closest("[data-item-id]")?.dataset.itemId;
    return this.actor.items.get(id);
  }

  static async #onBreakClinch() {
    if (!this.isEditable) return;
    const { breakClinch } = await import("../style-actions.mjs");
    return breakClinch(this.actor);
  }

  static async #onSwitchPersonality() {
    if (!this.isEditable) return;
    const { useSplit } = await import("../style-actions.mjs");
    return useSplit(this.actor);
  }

  static async #onUseItem(event, target) {
    return this._getItem(target)?.use();
  }

  static async #onConsumeItem(event, target) {
    return this._getItem(target)?.consume();
  }

  static async #onDiseaseAdvance(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (item) return game.noreturn.advanceDisease(this.actor, item, Number(target.dataset.days) || 1);
  }

  static async #onDiseaseCure(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (item) return game.noreturn.cure(this.actor, item);
  }

  static async #onEditItem(event, target) {
    return this._getItem(target)?.sheet.render(true);
  }

  static async #onDeleteItem(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (!item) return;
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: { title: game.i18n.localize("NR.Sheet.DeleteTitle") },
      content: `<p>${game.i18n.format("NR.Sheet.DeleteConfirm", { name: item.name })}</p>`
    });
    if (ok) return item.delete();
  }

  static async #onCreateItem(event, target) {
    if (!this.isEditable) return;
    const type = target.dataset.type;
    const data = { name: game.i18n.format("NR.Sheet.NewItem", { type: game.i18n.localize(`TYPES.Item.${type}`) }), type, system: {} };
    if (target.dataset.kind) data.system.kind = target.dataset.kind;
    if (target.dataset.category) data.system.category = target.dataset.category;
    if (target.dataset.power) data.system.power = target.dataset.power;
    const [item] = await this.actor.createEmbeddedDocuments("Item", [data]);
    item?.sheet.render(true);
  }

  static async #onToggleEquip(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (!item) return;
    const path = item.type === "augment" ? "system.installed" : "system.equipped";
    return item.update({ [path]: !foundry.utils.getProperty(item, path) });
  }

  static async #onTogglePsiActive(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    return item ? togglePsiActive(this.actor, item) : null;
  }

  static async #onBloodPower(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    return item ? useBloodPower(this.actor, item) : null;
  }

  static async #onToggleHeld(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    return item?.update({ "system.held": !item.system.held });
  }

  static #onToggleDescription(event, target) {
    target.closest(".nr-item-row")?.classList.toggle("expanded");
  }

  static async #onAdrenalin(event, target) {
    if (!this.isEditable) return;
    const kind = target.dataset.kind ?? "adrenalin";
    const delta = Number(target.dataset.delta) || 0;
    const path = `system.special.${kind}.used`;
    const cur = foundry.utils.getProperty(this.actor, path);
    const max = kind === "adrenalin" ? this.actor.system.adrenalinMax : this.actor.system.meditationMax;
    return this.actor.update({ [path]: Math.max(0, Math.min(max, cur + delta)) });
  }

  static async #onRest() {
    if (!this.isEditable) return;
    return this.actor.rest();
  }

  static async #onCollectPower() {
    if (!this.isEditable) return;
    return collectPower(this.actor);
  }

  static async #onPsiFail() {
    const ks = Math.max(1, this.actor.system.combat.psiCollected || 1);
    return rollPsiFail(ks, { actor: this.actor });
  }

  static async #onManualDamage() {
    if (!this.isEditable) return;
    return manualDamageDialog(this.actor);
  }

  static async #onHeal() {
    if (!this.isEditable) return;
    if (this.actor.system.awakened) return ui.notifications.warn(game.i18n.localize("NR.Awakened.NoHealing"));
    const mw = highestZoneDamage(this.actor.system.zones);
    const healerMap = new Map();
    for (const a of game.actors ?? []) {
      if (a.type !== "vehicle" && a.isOwner) healerMap.set(a.uuid, a);
    }
    for (const t of canvas?.tokens?.controlled ?? []) {
      const a = t.actor;
      if (a && a.type !== "vehicle" && a.isOwner) healerMap.set(a.uuid, a);
    }
    if (this.actor.type !== "vehicle" && this.actor.isOwner) healerMap.set(this.actor.uuid, this.actor);
    const healers = [...healerMap.values()];
    const controlledOther = (canvas?.tokens?.controlled ?? []).map(t => t.actor).find(a => a && a.type !== "vehicle" && a.isOwner && a.uuid !== this.actor.uuid);
    const defaultHealerUuid = controlledOther?.uuid ?? this.actor.uuid;
    const healerOptions = healers.map(a => {
      const pool = a.system.skillList?.medizin?.pool ?? 0;
      const poolText = game.i18n.format("NR.Heal.MedizinPool", { pool });
      return `<option value="${esc(a.uuid)}" ${a.uuid === defaultHealerUuid ? "selected" : ""}>${esc(a.name)} (${esc(poolText)})</option>`;
    }).join("");
    const readForm = (button, mode) => {
      const f = button.form.elements;
      return {
        mode,
        days: clampNonNegativeInt(f.days.value),
        healerUuid: f.healerUuid?.value ?? this.actor.uuid,
        hasGear: f.hasGear?.checked ?? false,
        doubled: f.doubled?.checked ?? false
      };
    };
    const res = await foundry.applications.api.DialogV2.wait({
      window: { title: game.i18n.localize("NR.Heal.Title"), icon: "fa-solid fa-kit-medical" },
      classes: ["noreturn", "nr-roll-dialog"],
      content: `<div class="form-group"><label>${esc(game.i18n.localize("NR.Heal.Days"))}</label><input type="number" name="days" value="1" min="1"></div>
        <p class="nr-hint">${esc(game.i18n.format("NR.Heal.MedicineMw", { mw }))}</p>
        <div class="form-group"><label>${esc(game.i18n.localize("NR.Heal.Healer"))}</label><select name="healerUuid">${healerOptions}</select></div>
        <div class="form-group"><label>${esc(game.i18n.localize("NR.Heal.HasGear"))}</label><input type="checkbox" name="hasGear" checked></div>
        <div class="form-group"><label>${esc(game.i18n.localize("NR.Heal.Medical"))}</label><input type="checkbox" name="doubled"></div>
        <p class="nr-hint">${esc(game.i18n.localize("NR.Heal.Hint"))}</p>`,
      buttons: [
        { action: "roll", label: game.i18n.localize("NR.Heal.RollAndHeal"), icon: "fa-solid fa-dice", callback: (e, b) => readForm(b, "roll") },
        { action: "ok", label: game.i18n.localize("NR.Heal.Apply"), icon: "fa-solid fa-kit-medical", default: true, callback: (e, b) => readForm(b, "ok") },
        { action: "cancel", label: game.i18n.localize("Cancel") }
      ]
    }).catch(() => null);
    if (!res || res === "cancel" || res.days < 1) return null;
    if (res.mode === "roll") {
      if (mw <= 0) return ui.notifications.info(game.i18n.localize("NR.Heal.NoZoneDamage"));
      if (!res.hasGear) return ui.notifications.warn(game.i18n.localize("NR.Heal.NeedsGear"));
      const healer = healers.find(a => a.uuid === res.healerUuid) ?? this.actor;
      if (!healer?.isOwner) return ui.notifications.warn(game.i18n.localize("NR.Notify.NotOwner"));
      const check = await healer.rollSkill("medizin", { mw });
      if (!check) return null;
      return this.actor.healNatural({ days: res.days, doubled: !!check.success });
    }
    return this.actor.healNatural({ days: res.days, doubled: res.doubled });
  }

  static async #onEndTimed(event, target) {
    if (!this.isEditable) return;
    return endTimedEffect(this.actor, target.dataset.effectId);
  }

  static async #onRegenerate() {
    if (!this.isEditable) return;
    return this.actor.regenerate();
  }

  static async #onRollInfection() {
    if (!this.isEditable) return;
    return this.actor.rollInfection();
  }

  static async #onDegeneration(event, target) {
    if (!this.isEditable) return;
    return this.actor.rollDegeneration(target.dataset.table);
  }

  static async #onAdvance(event, target) {
    if (!this.isEditable) return;
    return this.actor.advance(target.dataset.type, target.dataset.key ?? this._getItem(target)?.id);
  }

  static async #onBuyTrait(event, target) {
    if (!this.isEditable || !this.actor.isOwner) return;
    return this.actor.buyTrait(target.dataset.pool);
  }

  static async #onReload(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (!item) return;
    return item.update({ "system.ammo.value": item.system.ammo.max });
  }

  static async #onResetDefenses() {
    if (!this.isEditable) return;
    return this.actor.update({ "system.combat.defenses": 0, "system.combat.psiCollected": 0 });
  }

  static async #onHitZone() {
    const { zone, roll } = await rollHitZone();
    return ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: this.actor }), rolls: roll ? [roll] : [],
      content: `<div class="nr-card"><h3>${game.i18n.localize("NR.Combat.HitZone")}</h3><p class="nr-big">${zone}: ${NR.zones[zone].label}${NR.zones[zone].lethal ? " ☠" : ""}</p></div>`
    });
  }

  static async #onItemQuantity(event, target) {
    if (!this.isEditable) return;
    const item = this._getItem(target);
    if (!item) return;
    const delta = Number(target.dataset.delta) || 0;
    return item.update({ "system.quantity": Math.max(0, item.system.quantity + delta) });
  }

  static async #onOverdrive() {
    if (!this.isEditable) return;
    return this.actor.overdrive();
  }

  static async #onEmpHit() {
    if (!this.isEditable) return;
    return this.actor.empHit();
  }

  /* -------------------------------------------- */
  /*  Eingaben in eingebetteten Items             */
  /* -------------------------------------------- */

  /** @override */
  _onChangeForm(formConfig, event) {
    const input = event.target;
    if (input?.dataset?.itemField) {
      event.stopPropagation();
      if (!this.isEditable) return;
      const item = this._getItem(input);
      if (!item) return;
      let value = input.type === "checkbox" ? input.checked : input.value;
      if (input.type === "number") value = Number(value);
      item.update({ [input.dataset.itemField]: value });
      return;
    }
    if (input?.dataset?.actorField) {
      event.stopPropagation();
      if (!this.isEditable) return;
      let value = input.type === "checkbox" ? input.checked : input.value;
      if (input.type === "number") {
        const n = Number(value);
        const step = input.step;
        const allowDecimal = step === "any" || (step !== "" && Number.isFinite(Number(step)) && !Number.isInteger(Number(step)));
        const min = input.min !== "" && Number.isFinite(Number(input.min)) ? Number(input.min) : null;
        if (Number.isFinite(n)) {
          const normalized = allowDecimal ? n : Math.floor(n);
          value = min !== null ? Math.max(min, normalized) : normalized;
        } else {
          value = min !== null ? min : 0;
        }
        input.value = String(value);
      }
      return this.actor.update({ [input.dataset.actorField]: value });
    }
    return super._onChangeForm(formConfig, event);
  }
}
