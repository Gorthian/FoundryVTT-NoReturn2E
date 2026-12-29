import { NR } from "../config.mjs";
import { enrichHTML } from "../util.mjs";
import { empDamageDialog } from "../emp.mjs";
import { DRUG_UNITS } from "../data/drug-rules.mjs";

const { HandlebarsApplicationMixin } = foundry.applications.api;
const { ItemSheetV2 } = foundry.applications.sheets;

/**
 * Gemeinsamer Itembogen für alle NoReturn-Itemtypen.
 */
export class NRItemSheet extends HandlebarsApplicationMixin(ItemSheetV2) {
  static DEFAULT_OPTIONS = {
    classes: ["noreturn", "sheet", "item"],
    position: { width: 580, height: 640 },
    window: { resizable: true },
    form: { submitOnChange: true },
    actions: {
      addModifier: NRItemSheet.#onAddModifier,
      removeModifier: NRItemSheet.#onRemoveModifier,
      addLevel: NRItemSheet.#onAddLevel,
      removeLevel: NRItemSheet.#onRemoveLevel,
      toChat: NRItemSheet.#onToChat,
      empDamage: NRItemSheet.#onEmpDamage,
      addDrugEffect: NRItemSheet.#onAddDrugEffect,
      removeDrugEffect: NRItemSheet.#onRemoveDrugEffect,
      consumeDrug: NRItemSheet.#onConsumeDrug
    }
  };

  static PARTS = {
    header: { template: "systems/noreturn/templates/item/header.hbs" },
    tabs: { template: "templates/generic/tab-navigation.hbs" },
    details: { template: "systems/noreturn/templates/item/details.hbs", scrollable: [""] },
    description: { template: "systems/noreturn/templates/item/description.hbs", scrollable: [""] },
    modifiers: { template: "systems/noreturn/templates/item/modifiers.hbs", scrollable: [""] }
  };

  static TABS = {
    primary: {
      tabs: [
        { id: "details", icon: "fa-solid fa-sliders" },
        { id: "description", icon: "fa-solid fa-book-open" },
        { id: "modifiers", icon: "fa-solid fa-plus-minus" }
      ],
      initial: "details",
      labelPrefix: "NR.Tab"
    }
  };

  /** Typen mit Modifikator-Reiter. */
  static MODIFIER_TYPES = ["armor", "gear", "styleSkill", "species", "abnormality", "bioTrait", "advantage", "augment", "psiPower"];

  /** @override */
  _configureRenderParts(options) {
    const parts = super._configureRenderParts(options);
    if (!NRItemSheet.MODIFIER_TYPES.includes(this.item.type)) delete parts.modifiers;
    return parts;
  }

  /** @override */
  _prepareTabs(group) {
    const tabs = super._prepareTabs(group);
    if (!NRItemSheet.MODIFIER_TYPES.includes(this.item.type)) delete tabs.modifiers;
    return tabs;
  }

  /** @override */
  async _prepareContext(options) {
    const context = await super._prepareContext(options);
    const item = this.item;
    const s = item.system;
    const L = key => game.i18n.localize(`NR.Txt.Opt.${key}`);
    const opts = obj => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, typeof v === "string" ? v : v.label]));
    Object.assign(context, {
      item, system: s, isEditable: this.isEditable,
      fields: s.schema.fields, isType: Object.fromEntries([[item.type, true]]),
      typeLabel: game.i18n.localize(`TYPES.Item.${item.type}`),
      boostsText: (s.boosts ?? []).join(", "),
      enrichedHint: await enrichHTML(s.hint, item),
      enrichedDescription: await enrichHTML(s.description, item),
      options: {
        attributesOptional: { "": L("NoAttribute"), ...opts(NR.attributes) },
        skills: { "": L("DefaultSkill"), ...opts(NR.skills) },
        weaponCategories: opts(NR.weaponCategories),
        damageTypes: NR.damageTypes,
        pierce: NR.armorPiercing,
        bloodActions: { "": "–", heal: game.i18n.localize("NR.Psi.BloodHeal"), pain: game.i18n.localize("NR.Psi.BloodPain") },
        psiDefenseKinds: { "": "–", dodge: game.i18n.localize("NR.Psi.DefenseDodge"), block: game.i18n.localize("NR.Psi.DefenseBlock") },
        timedUnits: Object.fromEntries(["round", "minute", "hour", "day"].map(k => [k, game.i18n.localize(`NR.Timed.UnitName.${k}`)])),
        timedTargets: { self: game.i18n.localize("NR.Timed.TargetSelf"), target: game.i18n.localize("NR.Timed.TargetMarked") },
        tickZones: { random: game.i18n.localize("NR.Timed.ZonesRandom"), all: game.i18n.localize("NR.Timed.ZonesAll") },
        mk: NR.materialCategories,
        ranges: opts(NR.ranges),
        containers: NR.ammoContainers,
        ts: NR.techLevels,
        psiPowers: opts(NR.psiPowers),
        psiDifficulties: Object.fromEntries(Object.entries(NR.psiDifficulties).map(([k, v]) => [k, `${v.label} (${v.min}–${v.max})`])),
        customSkillCategories: NR.customSkillCategories,
        traitKinds: NR.traitKinds,
        advantageKinds: NR.advantageKinds,
        augmentKinds: NR.augmentKinds,
        bioTraitKinds: NR.bioTraitKinds,
        styleSkillKinds: NR.styleSkillKinds,
        zones: { "": "–", ...Object.fromEntries(Object.entries(NR.zones).map(([k, v]) => [k, `${k}: ${v.label}`])) },
        modifierTargets: { "": L("PickTarget"), ...NR.modifierTargets, ...Object.fromEntries(Object.entries(NR.zones).map(([k, v]) => [`armor.${k}`, game.i18n.format("NR.Txt.Opt.BodyArmor", { zone: v.label })])) },
        ammoTypes: { patrone: L("AmmoCartridge"), projektil: L("AmmoProjectile"), granate: L("AmmoGrenade"), rakete: L("AmmoRocket"), sprengstoff: L("AmmoExplosive"), liquid: L("AmmoLiquid") },
        toolQuality: NR.toolQuality,
        drugUnits: Object.fromEntries(DRUG_UNITS.map(k => [k, game.i18n.localize(`NR.Drug.Units.${k}`)])),
        actorWeapons: { "": "–", ...Object.fromEntries((item.actor?.items ?? []).filter(i => i.type === "weapon").map(i => [i.id, i.name])) }
      },
      fireModes: Object.entries(NR.fireModes).map(([k, v]) => ({ key: k, label: v.label, checked: s.modes?.includes(k) })),
      armorZones: Object.entries(NR.zones).map(([k, v]) => ({ key: k, label: v.label, checked: s.zones?.includes(Number(k)) })),
      stats: item.chatStats()
    });
    return context;
  }

  /** @override */
  async _preparePartContext(partId, context, options) {
    context = await super._preparePartContext(partId, context, options);
    if (context.tabs?.[partId]) context.tab = context.tabs[partId];
    return context;
  }

  /** @override – Checkbox-Gruppen (Feuermodi, Zonen) zu Arrays umwandeln. */
  _prepareSubmitData(event, form, formData, updateData) {
    const data = formData.object;
    const modes = [];
    const zones = [];
    for (const [k, v] of Object.entries(data)) {
      if (k.startsWith("mode.")) { if (v) modes.push(k.slice(5)); delete data[k]; }
      if (k.startsWith("zone.")) { if (v) zones.push(Number(k.slice(5))); delete data[k]; }
    }
    if ("boostsText" in data) {
      data["system.boosts"] = String(data.boostsText).split(",").map(b => b.trim()).filter(Boolean);
      delete data.boostsText;
    }
    if (this.item.type === "weapon") data["system.modes"] = modes;
    if (this.item.type === "armor") data["system.zones"] = zones;
    return super._prepareSubmitData(event, form, formData, updateData);
  }

  static async #onAddModifier() {
    if (!this.isEditable) return;
    const mods = [...(this.item.system.modifiers ?? []), { target: "", value: 1 }];
    return this.item.update({ "system.modifiers": mods });
  }

  static async #onRemoveModifier(event, target) {
    if (!this.isEditable) return;
    const idx = Number(target.dataset.index);
    const mods = this.item.system.modifiers.filter((m, i) => i !== idx);
    return this.item.update({ "system.modifiers": mods });
  }

  static async #onAddDrugEffect() {
    if (!this.isEditable) return;
    const effects = [...(this.item.system.drug?.effects ?? []).map(e => ({ target: e.target, value: e.value })), { target: "", value: 1 }];
    return this.item.update({ "system.drug.effects": effects });
  }

  static async #onRemoveDrugEffect(event, target) {
    if (!this.isEditable) return;
    const idx = Number(target.dataset.index);
    const effects = this.item.system.drug.effects.filter((e, i) => i !== idx).map(e => ({ target: e.target, value: e.value }));
    return this.item.update({ "system.drug.effects": effects });
  }

  static async #onConsumeDrug() {
    if (!this.isEditable) return;
    return this.item.consume();
  }

  static async #onAddLevel() {
    if (!this.isEditable) return;
    const levels = [...(this.item.system.levels ?? []), { prerequisites: "", effect: "" }];
    return this.item.update({ "system.levels": levels });
  }

  static async #onRemoveLevel(event, target) {
    if (!this.isEditable) return;
    const idx = Number(target.dataset.index);
    return this.item.update({ "system.levels": this.item.system.levels.filter((m, i) => i !== idx) });
  }

  static async #onEmpDamage() {
    return empDamageDialog(this.item);
  }

  static async #onToChat() {
    return this.item.toChat();
  }
}
