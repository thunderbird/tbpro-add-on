// Checks the Fluent files (#1090). en-US must parse, have no empty,
// value-less or duplicate messages, reference only terms it defines, and
// follow the l10n team's rules: no message references and no selectors other
// than plurals.
// Shipped translations (submodule, when checked out) and the unit-test German
// must parse, use only the variables en-US has, the messages they define and
// the terms they or en-US's brands.ftl define, and keep en-US's links; ids
// they lack or add are warnings (per-message English fallback).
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
const PLURAL_CATEGORIES = new Set([
  'zero',
  'one',
  'two',
  'few',
  'many',
  'other',
]);
// Links L10nHtml renders: `<a data-l10n-name="…">` inside the message text,
// in any spelling the HTML parser accepts (quotes, case, spaces around `=`).
const LINK_NAME =
  /<a\b[^>]*?\bdata-l10n-name\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

class References extends Visitor {
  vars = new Set();
  terms = new Set();
  messages = new Set();
  /** Variant keys that are neither plural categories nor numbers. */
  stateKeys = new Set();
  links = new Set();
  visitTextElement(node) {
    for (const [, double, single, bare] of node.value.matchAll(LINK_NAME)) {
      this.links.add(double ?? single ?? bare);
    }
  }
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
  visitSelectExpression(node) {
    for (const { key } of node.variants) {
      if (key.type === 'Identifier' && !PLURAL_CATEGORIES.has(key.name)) {
        this.stateKeys.add(key.name);
      }
    }
    this.genericVisit(node);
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
  return {
    at,
    refs,
    empty: patterns.some((p) => p && isEmpty(p)),
    noValue: entry.type === 'Message' && !entry.value,
  };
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
      // A message's span starts at its translator comment; point at the id.
      const span = (entry.id ?? entry).span;
      addEntry(
        entries,
        entry,
        `${locale}/${file}:${lineOf(text, span)}`,
        errors
      );
    }
  }
  return entries;
}

// References resolve in the entry's own bundle, so a translation must define
// the messages it uses; terms it leaves out come from en-US (brands.ftl).
function unknownRefs(id, entry, defined, errors, fallback = new Map()) {
  for (const term of entry.refs.terms) {
    if (!defined.has(`-${term}`) && !fallback.has(`-${term}`)) {
      errors.push(`${entry.at}: ${id} references unknown term -${term}`);
    }
  }
  for (const ref of entry.refs.messages) {
    if (!defined.has(ref)) {
      errors.push(`${entry.at}: ${id} references unknown message ${ref}`);
    }
  }
}

const notIn = (items, other) => [...items].filter((x) => !other.has(x));

function compareToSource(id, entry, source, errors, warnings) {
  if (entry.empty) {
    warnings.push(`${entry.at}: empty value in ${id} (falls back)`);
  }
  // A term sees only the arguments its callers pass (e.g. German `$case`),
  // never the message's variables, so only messages are compared.
  if (id.startsWith('-')) return;
  for (const name of notIn(entry.refs.vars, source.refs.vars)) {
    errors.push(`${entry.at}: ${id} uses $${name}, which ${SOURCE} lacks`);
  }
  // L10nHtml renders a link only under a name the component provides, so a
  // dropped or renamed link removes the control from the page.
  for (const name of notIn(source.refs.links, entry.refs.links)) {
    errors.push(`${entry.at}: ${id} lacks the "${name}" link ${SOURCE} has`);
  }
  for (const name of notIn(entry.refs.links, source.refs.links)) {
    errors.push(`${entry.at}: ${id} has a "${name}" link ${SOURCE} lacks`);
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

// Rules for the English source only; translations may need selectors (e.g.
// grammatical case) that English doesn't.
function sourceRules(id, entry, en, errors) {
  if (entry.empty) errors.push(`${entry.at}: empty value in ${id}`);
  if (entry.noValue) {
    errors.push(`${entry.at}: ${id} has no value (t() renders only values)`);
  }
  for (const ref of entry.refs.messages) {
    // Unknown references are reported by unknownRefs.
    if (en.has(ref)) {
      errors.push(
        `${entry.at}: ${id} references message ${ref}; write the text out`
      );
    }
  }
  // Terms may take parameters (e.g. $capitalization); the rule is for messages.
  if (!id.startsWith('-') && entry.refs.stateKeys.size) {
    const keys = [...entry.refs.stateKeys].join(', ');
    errors.push(
      `${entry.at}: ${id} selects on [${keys}], which aren't plural categories; use one message per state`
    );
  }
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
    sourceRules(id, entry, en, errors);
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
      unknownRefs(id, entry, translated, errors, en);
    }
    const missing = missingWarning(locale, en, translated);
    if (missing) warnings.push(missing);
  }
  return { errors, warnings };
}

/**
 * `.ftl` name → text for the files in `dir`. Vite's glob follows symlinks and
 * reads a `?` in a file name as a query, so a symlinked .ftl or an unusual
 * name could inline any file on the build host: both are errors.
 */
export function readDir(dir, errors) {
  const files = {};
  const ftl = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.name.endsWith('.ftl'))
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const d of ftl) {
    const file = path.join(dir, d.name);
    if (!d.isFile()) errors.push(`${file}: not a regular file`);
    else if (!/^[\w.-]+$/.test(d.name)) errors.push(`${file}: unusual name`);
    else files[d.name] = fs.readFileSync(file, 'utf8');
  }
  return files;
}

/** `<locale>` → files for each shipped locale folder in `dir`. */
export function readLocales(dir, errors, label = (name) => name) {
  const locales = {};
  if (!fs.existsSync(dir)) return locales;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!SHIPPED_LOCALES.includes(d.name)) continue;
    if (!d.isDirectory()) {
      errors.push(`${path.join(dir, d.name)}: not a regular directory`);
      continue;
    }
    const files = readDir(path.join(dir, d.name), errors);
    if (Object.keys(files).length) locales[label(d.name)] = files;
  }
  return locales;
}

function main() {
  const readErrors = [];
  // The unit-test German is checked too, so it cannot drift from en-US.
  const locales = {
    ...readLocales(TRANSLATIONS_DIR, readErrors),
    ...readLocales(FIXTURES_DIR, readErrors, (name) => `test-fixtures/${name}`),
  };
  const result = check(
    readDir(path.join(LOCALES_DIR, SOURCE), readErrors),
    locales
  );
  const errors = [...readErrors, ...result.errors];
  const { warnings } = result;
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
