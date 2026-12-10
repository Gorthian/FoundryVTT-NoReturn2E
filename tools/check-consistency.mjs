/**
 * Prüft projektweite Konsistenzregeln ohne laufendes Foundry:
 *  1. DE/EN-i18n-Parität zwischen lang/de.json und lang/en.json (Schlüssel & Strukturtypen)
 *  2. Vollständigkeit des TEMPLATES-Arrays in noreturn.mjs gegenüber templates/**\/*.hbs
 *  3. Abgleich der Actor-/Item-Typen zwischen system.json (documentTypes) und noreturn.mjs (CONFIG.*.dataModels)
 *
 * Aufruf: npm run check:consistency   (Exit-Code 1 bei Fehlern)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const errors = [];
const fail = msg => errors.push(msg);

function collectKeys(obj, prefix = "", map = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v !== null && typeof v === "object" && !Array.isArray(v)) {
      map.set(key, "object");
      collectKeys(v, key, map);
    } else {
      map.set(key, Array.isArray(v) ? "array" : typeof v);
    }
  }
  return map;
}

function walkHbs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHbs(full, out);
    else if (entry.name.endsWith(".hbs")) out.push(path.relative(root, full).replaceAll(path.sep, "/"));
  }
  return out;
}

// 1. i18n-Parität (lang/de.json vs. lang/en.json)
const de = JSON.parse(fs.readFileSync(path.join(root, "lang/de.json"), "utf8"));
const en = JSON.parse(fs.readFileSync(path.join(root, "lang/en.json"), "utf8"));
const deKeys = collectKeys(de);
const enKeys = collectKeys(en);

for (const [key, type] of deKeys) {
  if (!enKeys.has(key)) fail(`i18n: Schlüssel "${key}" fehlt in lang/en.json`);
  else if (enKeys.get(key) !== type) fail(`i18n: Typkonflikt bei "${key}" (de=${type}, en=${enKeys.get(key)})`);
}
for (const key of enKeys.keys()) {
  if (!deKeys.has(key)) fail(`i18n: Schlüssel "${key}" fehlt in lang/de.json`);
}

// 2. TEMPLATES-Array in noreturn.mjs vs. templates/**/*.hbs
const mainSrc = fs.readFileSync(path.join(root, "noreturn.mjs"), "utf8");
const system = JSON.parse(fs.readFileSync(path.join(root, "system.json"), "utf8"));
const sysPrefix = `systems/${system.id}/`;

const stripComments = src => src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

const templatesMatch = mainSrc.match(/const TEMPLATES\s*=\s*\[([\s\S]*?)\];/);
let templateCount = 0;
if (!templatesMatch) {
  fail("noreturn.mjs: const TEMPLATES = [...] nicht gefunden");
} else {
  const listed = [...stripComments(templatesMatch[1]).matchAll(/["']([^"']+)["']/g)].map(m => m[1]);
  const seen = new Set();
  for (const tpl of listed) {
    if (seen.has(tpl)) fail(`noreturn.mjs: doppelter Eintrag in TEMPLATES: "${tpl}"`);
    seen.add(tpl);
  }
  const diskTemplates = new Set(walkHbs(path.join(root, "templates")).map(rel => `${sysPrefix}${rel}`));
  templateCount = diskTemplates.size;
  for (const tpl of diskTemplates) {
    if (!seen.has(tpl)) fail(`Templates: "${tpl}" existiert auf Disk, fehlt aber in TEMPLATES (noreturn.mjs)`);
  }
  for (const tpl of seen) {
    if (!diskTemplates.has(tpl)) fail(`Templates: "${tpl}" steht in TEMPLATES (noreturn.mjs), Datei fehlt aber unter templates/`);
  }
}

// 3. Actor-/Item-Typen: system.json vs. noreturn.mjs
function extractDataModelKeys(docName) {
  const rx = new RegExp(`CONFIG\\.${docName}\\.dataModels\\s*=\\s*\\{([\\s\\S]*?)\\};`);
  const match = mainSrc.match(rx);
  if (!match) {
    fail(`noreturn.mjs: CONFIG.${docName}.dataModels nicht gefunden`);
    return new Set();
  }
  return new Set([...stripComments(match[1]).matchAll(/(?:^|[,{])\s*(\w+)\s*:/gm)].map(m => m[1]));
}

for (const docName of ["Actor", "Item"]) {
  const sysTypes = new Set(Object.keys(system.documentTypes?.[docName] ?? {}));
  const codeTypes = extractDataModelKeys(docName);
  for (const t of sysTypes) {
    if (!codeTypes.has(t)) fail(`${docName}-Typ "${t}" steht in system.json, fehlt aber in CONFIG.${docName}.dataModels (noreturn.mjs)`);
  }
  for (const t of codeTypes) {
    if (!sysTypes.has(t)) fail(`${docName}-Typ "${t}" steht in CONFIG.${docName}.dataModels (noreturn.mjs), fehlt aber in system.json`);
  }
}

if (errors.length) {
  console.error(`${errors.length} Konsistenzfehler gefunden:\n` + errors.slice(0, 200).map(e => `  - ${e}`).join("\n"));
  process.exit(1);
}

const leafCount = [...deKeys.values()].filter(t => t !== "object").length;
console.log(`OK: ${leafCount} i18n-Schlüssel (DE/EN synchron), ${templateCount} Templates, Actor-/Item-Typen konsistent.`);
