---
name: noreturn-dev
description: Standard development workflow for implementing features, bugfixes, compendium updates, and refactors in Gorthian/FoundryVTT-NoReturn2E with Antigravity. Covers issue analysis, branching, Foundry v13/v14 conventions, i18n/template/pack consistency, local verification, and PR creation. Use whenever implementing or modifying code/data in FoundryVTT-NoReturn2E.
---
# NoReturn 2E – Antigravity Entwicklungs-Workflow

Dieser Skill definiert den verbindlichen Ablauf für Implementierungen, Bugfixes und Compendium-Änderungen im Foundry-VTT-Spielsystem **FoundryVTT-NoReturn2E** (`Gorthian/FoundryVTT-NoReturn2E`).

## Schritt 1: Aufgabe & Kontext erfassen

1. Falls ein GitHub-Issue genannt ist, zuerst vollständig lesen:
   ```bash
   gh issue view <nr> --json number,title,body,labels,comments
   ```
2. Relevante Module, DataModels (`module/data/`), Templates (`templates/`), Übersetzungen (`lang/de.json`, `lang/en.json`) und ggf. `packs-src/*.json` lesen, bevor Änderungen geplant werden.
3. Bei Foundry-v13/v14-APIs im Zweifel nicht raten, sondern bestehende Nutzung im Repo oder Foundry-Typdefinitionen gegenprüfen.

## Schritt 2: Branch anlegen

- `main` ist geschützt (Ruleset `Basics`). **Nie direkt auf `main` committen oder pushen.**
- Ausgangsstand aktualisieren (`git fetch origin`) und einen sprechenden Branch anlegen:
  - `feat/<kurzname>` für neue Funktionen
  - `fix/<kurzname>` für Bugfixes
  - `chore/<kurzname>` für Wartung/Tooling/CI

## Schritt 3: Sauber implementieren

Beachte die Projektregeln aus `GEMINI.md`:

- **Foundry v13/v14:** `ApplicationV2` + `HandlebarsApplicationMixin`, `DialogV2`, `TypeDataModel`, `foundry.applications.ux.TextEditor.implementation`.
- **Multi-Client & Rechte:** Welt-Hooks einmalig auf `game.users.activeGM?.id === game.user.id` ausführen; Spieler-Delegation über `module/socket.mjs`; Berechtigungen (`actor.isOwner`, `game.user.isGM`) sauber prüfen.
- **i18n-Parität:** Alle sichtbaren Texte lokalisieren und exakt schlüsselgleich in `lang/de.json` und `lang/en.json` pflegen.
- **Templates:** Jede neue `.hbs`-Datei in `TEMPLATES` in `noreturn.mjs` eintragen.
- **Compendien:** Nur `packs-src/*.json` (oder `tools/src/*.py`) bearbeiten – niemals Binärdateien unter `packs/` einchecken.
- **Urheberrecht (Mannifest Games):** Keine wörtlichen Regelwerk-Texte oder vollständigen Tabellen übernehmen; nur Spielwerte, eigene knappe Kurzfassungen und Seitenverweise.
- **Sicherheit:** Keine Secrets, Tokens, Passwörter oder privaten lokalen Dateipfade committen.

## Schritt 4: Verifizieren (Pflicht vor Commit/PR)

Alle Checks müssen fehlerfrei durchlaufen:

```bash
find noreturn.mjs module tools -name '*.mjs' -print0 | xargs -0 -n1 node --check
npm run check
```

Bei Änderungen an reiner Spiel- oder Rechenlogik (Würfelpool, Zeit/Krankheiten, Diff, Parser, Schaden) zusätzlich gezielte Randfall-Tests per `node --input-type=module -e "..."` ausführen (`0`, negative Werte, `""`, `NaN`, `undefined`).

Falls `packs-src/*.json` geändert wurde und `@foundryvtt/foundryvtt-cli` installiert ist, optional `npm run build:packs` testen (ohne `packs/` zu committen).

## Schritt 5: Commit & Pull Request

1. `git status` und `git diff` prüfen (keine versehentlichen Änderungen, keine Secrets, keine Temp-Dateien).
2. Klare, knappe Commit-Messages auf Deutsch oder Englisch (konsistent zum Projektstil, mit Issue-Referenz wie `(#123)` falls passend).
3. Branch pushen und Pull Request gegen `main` erstellen (`gh pr create`), mit kurzer Beschreibung der Änderungen, verlinktem Issue (`Fixes #...`) und den ausgeführten Checks.
4. Nach Erstellung laufen automatisch `CI`, `Antigravity PR Review` (inkl. lokaler Regelreferenz auf dem Runner) und bei Bedarf `Antigravity Auto-Fix` (max. 3 Runden).
