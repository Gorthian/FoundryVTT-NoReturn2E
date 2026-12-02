/**
 * Einmalige Datenkorrekturen beim Start (nur SL), versioniert über die Weltoption „migrationVersion“.
 * v1: ActiveEffects mit Änderung auf system.tempMalus (Temperatur-/Krankheitsmalus) auf system.timedMalus umstellen
 * und bereits eingebrannte Werte in system.tempMalus auf Wunsch zurücksetzen.
 */
const SYSTEM_ID = "noreturn";
const MIGRATION_VERSION = 1;
const L = key => game.i18n.localize(key);
const F = (key, data) => game.i18n.format(key, data);

export function registerMigrationSettings() {
  game.settings.register(SYSTEM_ID, "migrationVersion", { scope: "world", config: false, type: Number, default: 0 });
}

/** Änderungen eines Effekts, die noch auf system.tempMalus zeigen, auf timedMalus umschreiben. */
function fixedChanges(effect) {
  const src = effect._source?.changes ?? [];
  if (!src.some(c => c.key === "system.tempMalus")) return null;
  return src.map(c => (c.key === "system.tempMalus" ? { ...foundry.utils.deepClone(c), key: "system.timedMalus" } : foundry.utils.deepClone(c)));
}

/** Welt-Actors plus Token-Actors aller Szenen (ohne Verknüpfung). */
function migrationActors() {
  const set = new Set(game.actors.contents);
  for (const scene of game.scenes) for (const t of scene.tokens) if (t.actor && !t.actorLink) set.add(t.actor);
  return [...set];
}

async function migrateTempMalus() {
  let fixed = 0;
  const actors = migrationActors();
  for (const actor of actors) {
    const updates = [];
    for (const e of actor.effects) {
      const changes = fixedChanges(e);
      if (changes) updates.push({ _id: e.id, changes });
    }
    if (updates.length) { await actor.updateEmbeddedDocuments("ActiveEffect", updates); fixed += updates.length; }
    for (const item of actor.items) {
      const iu = [];
      for (const e of item.effects) {
        const changes = fixedChanges(e);
        if (changes) iu.push({ _id: e.id, changes });
      }
      if (iu.length) { await item.updateEmbeddedDocuments("ActiveEffect", iu); fixed += iu.length; }
    }
  }
  if (fixed) ui.notifications.info(F("NR.Migrate.Fixed", { n: fixed }));

  // Eingebrannte Werte: Actors mit eingetragenem „Temporärer Malus“ anzeigen und auf Wunsch zurücksetzen
  const dirty = actors.filter(a => a._source.system?.tempMalus);
  if (!dirty.length) return;
  const list = dirty.map(a => `${foundry.utils.escapeHTML(a.name)} (${a._source.system.tempMalus})`).join(", ");
  const ok = await foundry.applications.api.DialogV2.confirm({
    window: { title: L("NR.Migrate.Title") },
    content: `<p>${F("NR.Migrate.Prompt", { list })}</p>`,
    yes: { label: L("NR.Migrate.Reset") },
    no: { label: L("NR.Migrate.Keep") }
  });
  if (!ok) return;
  for (const a of dirty) await a.update({ "system.tempMalus": 0 });
  ui.notifications.info(F("NR.Migrate.Done", { n: dirty.length }));
}

/** Ausstehende Migrationen ausführen (nur aktiver SL). */
export async function runMigrations() {
  if (game.users.activeGM?.id !== game.user.id) return;
  const done = game.settings.get(SYSTEM_ID, "migrationVersion");
  if (done >= MIGRATION_VERSION) return;
  if (done < 1) await migrateTempMalus();
  await game.settings.set(SYSTEM_ID, "migrationVersion", MIGRATION_VERSION);
}
