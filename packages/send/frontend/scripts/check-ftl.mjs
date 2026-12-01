// Checks the Fluent files (#1090). en-US must parse, have no empty or
// duplicate messages, and reference only terms and messages it defines.
// Shipped translations (submodule, when checked out) and the unit-test German
// must parse and use only the variables en-US has and the terms/messages they
// define; ids they lack or add are warnings (per-message English fallback).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, Visitor } from '@fluent/syntax';
import { SHIPPED_LOCALES } from '../src/l10n/shipped.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOCALES_DIR = path.resolve(here, '../src/l10n/locales');
const TRANSLATIONS_DIR = path.join(LOCALES_DIR, 'translations');
const FIXTURES_DIR = path.resolve(here, '../src/l10n/test-fixtures');
const SOURCE = 'en-US';

class References extends Visitor {
  vars = new Set();
  terms = new Set();
  messages = new Set();
  visitVariableReference(node) {
    this.vars.add(node.id.name);
  }
  visitTermReference(node) {
    this.terms.add(node.id.name);
    this.genericVisit(node);
  }
  visitMessageReference(node) {
    this.messages.add(node.id.name);
  }
}

const isEmpty = (pattern) =>
  pattern.elements.every((el) =>
    el.type === 'TextElement'
      ? el.value.trim() === ''
      : el.expression.type === 'StringLiteral' && el.expression.value === ''
  );

const lineOf = (text, span) => text.slice(0, span.start).split('\n').length;

/** References and emptiness of one message or term (incl. term bodies). */
function toEntry(entry, at) {
  const refs = new References();
  refs.visit(entry);
  const patterns = [entry.value, ...entry.attributes.map((a) => a.value)];
  return { at, refs, empty: patterns.some((p) => p && isEmpty(p)) };
}

/** Adds one parsed entry to `entries`, recording parse problems. */
function addEntry(entries, entry, at, errors) {
  if (entry.type === 'Junk') {
    const why = entry.annotations.map((a) => a.message).join('; ');
    errors.push(`${at}: syntax error: ${why}`);
    return;
  }
  if (entry.type !== 'Message' && entry.type !== 'Term') return;
  const id = (entry.type === 'Term' ? '-' : '') + entry.id.name;
  if (entries.has(id)) errors.push(`${at}: duplicate id ${id}`);
  else entries.set(id, toEntry(entry, at));
}

/** Parses one locale's files into id → entry, recording parse problems. */
function collect(locale, files, errors) {
  const entries = new Map();
  for (const [file, text] of Object.entries(files)) {
    for (const entry of parse(text).body) {
      addEntry(
        entries,
        entry,
        `${locale}/${file}:${lineOf(text, entry.span)}`,
        errors
      );
    }
  }
  return entries;
}

// References resolve in the entry's own bundle, so a translation must define
// the terms and messages it uses.
function unknownRefs(id, entry, defined, errors) {
  for (const term of entry.refs.terms) {
    if (!defined.has(`-${term}`)) {
      errors.push(`${entry.at}: ${id} references unknown term -${term}`);
    }
  }
  for (const ref of entry.refs.messages) {
    if (!defined.has(ref)) {
      errors.push(`${entry.at}: ${id} references unknown message ${ref}`);
    }
  }
}

function compareToSource(id, entry, source, errors, warnings) {
  if (entry.empty) {
    warnings.push(`${entry.at}: empty value in ${id} (falls back)`);
  }
  // A term sees only the arguments its callers pass (e.g. German `$case`),
  // never the message's variables, so only messages are compared.
  if (id.startsWith('-')) return;
  for (const name of entry.refs.vars) {
    if (!source.refs.vars.has(name)) {
      errors.push(`${entry.at}: ${id} uses $${name}, which ${SOURCE} lacks`);
    }
  }
}

function missingWarning(locale, en, translated) {
  const missing = [...en.keys()].filter(
    (id) => !id.startsWith('-') && !translated.has(id)
  );
  if (!missing.length) return null;
  const sample =
    missing.slice(0, 3).join(', ') + (missing.length > 3 ? ', …' : '');
  return `${locale}: ${missing.length} ${SOURCE} message(s) missing, shown in English (${sample})`;
}

/**
 * `source` is en-US's files (name → text), `locales` the translations
 * (locale → name → text). Returns error and warning lines.
 */
export function check(source, locales = {}) {
  const errors = [];
  const warnings = [];
  const en = collect(SOURCE, source, errors);
  for (const [id, entry] of en) {
    if (entry.empty) errors.push(`${entry.at}: empty value in ${id}`);
    unknownRefs(id, entry, en, errors);
  }
  for (const [locale, files] of Object.entries(locales)) {
    const translated = collect(locale, files, errors);
    for (const [id, entry] of translated) {
      const sourceEntry = en.get(id);
      if (sourceEntry) {
        compareToSource(id, entry, sourceEntry, errors, warnings);
      } else if (!id.startsWith('-')) {
        // Translations may define their own terms; stray messages are unused.
        warnings.push(`${entry.at}: ${id} is not in ${SOURCE} (unused)`);
      }
      unknownRefs(id, entry, translated, errors);
    }
    const missing = missingWarning(locale, en, translated);
    if (missing) warnings.push(missing);
  }
  return { errors, warnings };
}

const readDir = (dir) =>
  Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.ftl'))
      .sort()
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')])
  );

/** `<locale>` → files for each shipped locale folder in `dir`. */
function readLocales(dir, label = (name) => name) {
  const locales = {};
  if (!fs.existsSync(dir)) return locales;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory() || !SHIPPED_LOCALES.includes(d.name)) continue;
    const files = readDir(path.join(dir, d.name));
    if (Object.keys(files).length) locales[label(d.name)] = files;
  }
  return locales;
}

function main() {
  // The unit-test German is checked too, so it cannot drift from en-US.
  const locales = {
    ...readLocales(TRANSLATIONS_DIR),
    ...readLocales(FIXTURES_DIR, (name) => `test-fixtures/${name}`),
  };
  const { errors, warnings } = check(
    readDir(path.join(LOCALES_DIR, SOURCE)),
    locales
  );
  const gha = Boolean(process.env.GITHUB_ACTIONS);
  for (const w of warnings)
    console.log(gha ? `::warning::${w}` : `warning: ${w}`);
  for (const e of errors) console.error(gha ? `::error::${e}` : `error: ${e}`);
  const checked = [SOURCE, ...Object.keys(locales)].join(', ');
  console.log(
    `check-ftl: ${checked}: ${errors.length} error(s), ${warnings.length} warning(s)`
  );
  return errors.length ? 1 : 0;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  process.exitCode = main();
}
