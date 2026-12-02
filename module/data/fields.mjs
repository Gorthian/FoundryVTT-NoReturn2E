/** Gemeinsame Schema-Hilfsfunktionen für Actor- und Item-Datenmodelle. */
const fields = foundry.data.fields;

export const int = (initial = 0, opts = {}) => new fields.NumberField({ required: true, nullable: false, integer: true, initial, ...opts });
export const num = (initial = 0, opts = {}) => new fields.NumberField({ required: true, nullable: false, initial, ...opts });
export const str = (initial = "", opts = {}) => new fields.StringField({ required: true, blank: true, initial, ...opts });
