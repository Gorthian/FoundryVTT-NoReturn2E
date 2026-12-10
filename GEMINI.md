# FoundryVTT-NoReturn2E – Projekt- & Entwicklungsleitfaden

Inoffizielles Foundry-VTT-Spielsystem (**v13 und v14**) für **NoReturn 2. Edition** (Vario-D6 2.0, Mannifest Games).

## Architektur & Dateistruktur
- `noreturn.mjs`: Einstiegspunkt (Hooks, `CONFIG.*`, `TEMPLATES`-Liste, Handlebars-Helper, Makros, Szenensteuerung).
- `module/data/`: Foundry `TypeDataModel`-Schemata (`actor-models.mjs`, `item-models.mjs`, `fields.mjs`).
- `module/documents/`: Dokumentklassen (`actor.mjs`, `item.mjs`).
- `module/sheets/`: Bögen auf Basis von `ApplicationV2` + `HandlebarsApplicationMixin` (`actor-sheet.mjs`, `vehicle-sheet.mjs`, `item-sheet.mjs`).
- `module/apps/`: Eigenständige Anwendungen (`character-generator.mjs`, `time-hud.mjs`, `mannifest.mjs`).
- `module/dice/`: Würfelpool mit Hazard-Di, Roll-Dialog, Unterstützungsaktionen.
- `module/`: Spielmechaniken & Dienste (`combat.mjs`, `psi.mjs`, `disease.mjs`, `status.mjs`, `time.mjs`, `timed.mjs`, `elapsed.mjs`, `styles.mjs`, `style-actions.mjs`, `socket.mjs`, `sync.mjs`, `migrate.mjs`, `chat.mjs`, `config.mjs`, `notice.mjs`, `util.mjs`).
- `templates/`: Handlebars-Templates (`actor/`, `apps/`, `chat/`, `dialog/`, `item/`).
- `lang/`: Übersetzungen (`de.json`, `en.json`).
- `packs-src/`: JSON-Quellen der 20 Compendien (Single Source of Truth). Die LevelDB-Dateien unter `packs/` sind ein Build-Artefakt (`.gitignore`) und werden nie eingecheckt.
- `tools/`: Build- und Prüfskripte (`validate-packs.mjs`, `check-consistency.mjs`, `build-packs.mjs`, `foundry-shim.mjs`, `build_sources.py`).

## Foundry-VTT-Konventionen (v13/v14)
- **UI & Sheets:** `ApplicationV2` + `HandlebarsApplicationMixin` (`PARTS`, `_prepareContext`, `_onRender`, `actions`), Dialoge über `DialogV2`, Text-Enrichment über `foundry.applications.ux.TextEditor.implementation`.
- **Reaktivität:** Formulareingaben dürfen bei Re-Renders nicht unerwartet verloren gehen; offene HUDs/Sheets bei relevanten Settings/Hooks konsistent aktualisieren; keine doppelten Event-Listener auf persistenten Wrappern anlegen.
- **Multi-Client & Rechte:** Weltweite Automatismen in Hooks genau einmal ausführen (`game.users.activeGM?.id === game.user.id`). Spieleraktionen auf fremde Dokumente sauber über `module/socket.mjs` delegieren und Berechtigungen (`actor.isOwner`, `game.user.isGM`) prüfen. Keine GM-/NSC-Daten an Spieler leaken.
- **Eingabe-Robustheit:** Randfälle wie `""` (`Number("") === 0`), `NaN` (`Number.isFinite`), `null`/`undefined`, Division durch `0` und negative Werte absichern. Nutzereingaben vor HTML-Ausgabe escapen (`foundry.utils.escapeHTML`).

## Konsistenzregeln bei Änderungen
1. **i18n-Parität:** Keine hartkodierten UI-Strings in `.mjs` oder `.hbs`. Neue Schlüssel immer synchron in `lang/de.json` **und** `lang/en.json` pflegen.
2. **Templates:** Jede neue `.hbs`-Datei unter `templates/` muss im `TEMPLATES`-Array in `noreturn.mjs` eingetragen werden (und entfernte Dateien wieder austragen).
3. **Dokumenttypen:** Neue Actor-/Item-Typen konsistent in `system.json` (`documentTypes`), `noreturn.mjs` (`CONFIG.*.dataModels`), `module/data/*-models.mjs` und `tools/validate-packs.mjs` pflegen.
4. **Migration & Rückwärtskompatibilität:** Bestehende Charaktere/Items/Welten dürfen durch Schema-Änderungen nicht brechen (sichere Defaults oder Migration in `module/migrate.mjs`).

## Pflicht-Checks vor Commit / PR
Vor jedem Commit bzw. Pull Request ausführen:
```bash
find noreturn.mjs module tools -name '*.mjs' -print0 | xargs -0 -n1 node --check
npm run check
```
(`npm run check` führt `node tools/check-consistency.mjs` und `node tools/validate-packs.mjs` aus.)

## Urheberrecht & Sicherheit
- **Urheberrecht (Mannifest Games):** Niemals wörtliche Regelwerk-Textpassagen, längere Zitate oder vollständige Tabellen aus dem Corebook in Code, Compendien (`packs-src/`), Commits oder PR-Kommentare übernehmen. Nur Spielwerte, eigene knappe Kurzfassungen und Seitenverweise verwenden.
- **Sicherheit:** Niemals Tokens, Passwörter, API-Keys, Private Keys, `.env`-Dateien oder private lokale Dateipfade committen oder im Klartext ausgeben.

## Git- & PR-Workflow
- `main` ist über das GitHub-Ruleset `Basics` geschützt (keine direkten Pushes). Änderungen immer auf einem sprechenden Branch (`feat/...`, `fix/...`, `chore/...`) entwickeln und als Pull Request gegen `main` einreichen.
- Bei PRs laufen automatisch CI (`.github/workflows/ci.yml`), das Antigravity PR Review (`.github/workflows/antigravity-review.yml` mit Regeln aus `.github/review-instructions.md`) und bei Änderungsbedarf der Antigravity Auto-Fix-Workflow (`.github/workflows/antigravity-fix.yml`, max. 3 Runden).
