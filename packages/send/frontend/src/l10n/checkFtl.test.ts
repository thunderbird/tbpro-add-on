import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { check, readDir, readLocales } from '../../scripts/check-ftl.mjs';

const source = {
  'send.ftl': [
    '-brand = Send',
    'greeting = Hello { $name } from { -brand }',
    'empty = { "" }',
  ].join('\n'),
};

describe('check-ftl', () => {
  it('fails on an empty en-US message', () => {
    expect(check(source).errors).toEqual([
      'en-US/send.ftl:3: empty value in empty',
    ]);
  });

  it('fails on a duplicate id, a syntax error and an unknown message reference', () => {
    expect(
      check({ 'send.ftl': 'a = A\na = B\nb = { c }\nbroken = {\n' }).errors
    ).toEqual([
      'en-US/send.ftl:2: duplicate id a',
      'en-US/send.ftl:4: syntax error: Expected an inline expression',
      'en-US/send.ftl:3: b references unknown message c',
    ]);
  });

  it('fails on an en-US message reference', () => {
    expect(
      check({ 'send.ftl': 'retry = Retry\nfailed = Upload failed. { retry }' })
        .errors
    ).toEqual([
      'en-US/send.ftl:2: failed references message retry; write the text out',
    ]);
  });

  it('fails on an en-US selector over UI state, but not over plurals', () => {
    const { errors } = check({
      'send.ftl': [
        'copy = { $state ->\n    [copied] Copied!\n   *[idle] Copy\n  }',
        'files = { $count ->\n    [0] No files\n    [one] One file\n   *[other] { $count } files\n  }',
        'place = { NUMBER($n, type: "ordinal") ->\n    [two] 2nd\n   *[other] { $n }th\n  }',
      ].join('\n'),
    });
    expect(errors).toEqual([
      "en-US/send.ftl:1: copy selects on [copied, idle], which aren't plural categories; use one message per state",
    ]);
  });

  it('lets a translation use selectors and message references en-US may not', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\nm = M\nopen = Open { -brand }' },
      {
        de: {
          'send.ftl':
            '-brand = Send\n    .gender = fem\nm = M\nopen = { -brand.gender ->\n    [fem] Die { -brand } öffnen\n   *[other] { -brand } öffnen\n  } { m }',
        },
      }
    );
    expect(errors).toEqual([]);
  });

  it('fails on a translation that drops or renames a link', () => {
    const { errors } = check(
      {
        'send.ftl': [
          'register = Or <a data-l10n-name="register">register</a>',
          'report = Confirm <a data-l10n-name="report">here</a>',
        ].join('\n'),
      },
      {
        de: {
          'send.ftl': [
            'register = Oder registrieren',
            'report = Bestätigen Sie <a data-l10n-name="melden">hier</a>',
          ].join('\n'),
        },
      }
    );
    expect(errors).toEqual([
      'de/send.ftl:1: register lacks the "register" link en-US has',
      'de/send.ftl:2: report lacks the "report" link en-US has',
      'de/send.ftl:2: report has a "melden" link en-US lacks',
    ]);
  });

  it('reads link names the way the HTML parser does, and only on <a>', () => {
    const source = {
      'send.ftl': 'reg = Or <a data-l10n-name="register">register</a>',
    };
    for (const link of [
      "<a data-l10n-name='register'>",
      '<a data-l10n-name=register>',
      '<a data-l10n-name = "register">',
      '<A DATA-L10N-NAME="register">',
    ]) {
      const de = { 'send.ftl': `reg = Oder ${link}registrieren</a>` };
      expect(check(source, { de }).errors).toEqual([]);
    }
    const span = {
      'send.ftl':
        'reg = Oder <span data-l10n-name="register">registrieren</span>',
    };
    expect(check(source, { de: span }).errors).toEqual([
      'de/send.ftl:1: reg lacks the "register" link en-US has',
    ]);
  });

  it('fails on an en-US message with only attributes, which t() cannot render', () => {
    expect(
      check({ 'send.ftl': 'search =\n    .placeholder = Search files' }).errors
    ).toEqual([
      'en-US/send.ftl:1: search has no value (t() renders only values)',
    ]);
  });

  it('reports the line of the id, not of its translator comment', () => {
    expect(
      check({ 'send.ftl': '# Comment\n# more\nempty = { "" }' }).errors
    ).toEqual(['en-US/send.ftl:3: empty value in empty']);
  });

  it('fails on a symlinked .ftl or a query-like name, which Vite would inline from anywhere', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ftl-'));
    try {
      fs.writeFileSync(path.join(dir, 'secret'), 'TOKEN=x\n');
      fs.writeFileSync(path.join(dir, 'send.ftl'), 'a = A\n');
      fs.writeFileSync(path.join(dir, 'x.js?worker&.ftl'), '# x\n');
      fs.symlinkSync(path.join(dir, 'secret'), path.join(dir, 'addon.ftl'));
      const errors: string[] = [];
      expect(Object.keys(readDir(dir, errors))).toEqual(['send.ftl']);
      expect(errors).toEqual([
        `${path.join(dir, 'addon.ftl')}: not a regular file`,
        `${path.join(dir, 'x.js?worker&.ftl')}: unusual name`,
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails on a symlinked shipped-locale folder instead of skipping it', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-ftl-'));
    try {
      fs.mkdirSync(path.join(dir, 'elsewhere'));
      fs.symlinkSync(path.join(dir, 'elsewhere'), path.join(dir, 'de'));
      const errors: string[] = [];
      expect(readLocales(dir, errors)).toEqual({});
      expect(errors).toEqual([
        `${path.join(dir, 'de')}: not a regular directory`,
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('fails on a translation using a variable en-US lacks or a term no one defines', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\ngreeting = Hello { $name } { -brand }' },
      { de: { 'send.ftl': 'greeting = Hallo { $user } von { -marke }' } }
    );
    expect(errors).toEqual([
      'de/send.ftl:1: greeting uses $user, which en-US lacks',
      'de/send.ftl:1: greeting references unknown term -marke',
    ]);
  });

  it("lets a translation use en-US's brand terms without defining them", () => {
    const { errors } = check(
      {
        'brands.ftl': '-brand = Send',
        'send.ftl': 'greeting = Hello from { -brand }',
      },
      { de: { 'send.ftl': 'greeting = Hallo von { -brand }' } }
    );
    expect(errors).toEqual([]);
  });

  it('checks references inside a translated term', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\nlogo = { -brand }' },
      { de: { 'send.ftl': '-brand = { -missing }\nlogo = { -brand }' } }
    );
    expect(errors).toEqual([
      'de/send.ftl:1: -brand references unknown term -missing',
    ]);
  });

  it('lets a translated term take its own parameters', () => {
    const { errors } = check(
      { 'send.ftl': '-brand = Send\nlogo = { -brand }' },
      {
        de: {
          'send.ftl':
            '-brand = { $case ->\n    [gen] Sends\n   *[nom] Send\n  }\nlogo = { -brand(case: "gen") }',
        },
      }
    );
    expect(errors).toEqual([]);
  });

  it('only warns about messages a translation is missing', () => {
    const { errors, warnings } = check(
      { 'send.ftl': 'a = A\nb = B' },
      { de: { 'send.ftl': 'a = A' } }
    );
    expect(errors).toEqual([]);
    expect(warnings).toHaveLength(1);
  });
});
