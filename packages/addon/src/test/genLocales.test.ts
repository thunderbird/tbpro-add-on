import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildMessages,
  folderFor,
  keyFor,
  LOCALES_DIR,
  manifestKeys,
  sourcesFor,
  translatedLocales,
} from '../../scripts/gen-locales.mjs';

const readLocale = (locale: string) =>
  fs
    .readdirSync(path.join(LOCALES_DIR, locale))
    .filter((f) => f.endsWith('.ftl'))
    .map((f) => fs.readFileSync(path.join(LOCALES_DIR, locale, f), 'utf8'));

const manifest = fs.readFileSync(
  path.resolve(__dirname, '../../public/manifest.json'),
  'utf8'
);

describe('gen-locales', () => {
  it('turns Fluent ids into messages.json keys', () => {
    expect(keyFor('addon-menu-sign-in')).toBe('menuSignIn');
    expect(keyFor('addon-thunderbird-pro')).toBe('thunderbirdPro');
  });

  it('maps locales to _locales folder names', () => {
    expect(folderFor('en-US')).toBe('en');
    expect(folderFor('de')).toBe('de');
    expect(folderFor('pt-BR')).toBe('pt_BR');
  });

  it('formats terms, skips non-addon ids, and omits missing or empty messages', () => {
    const messages = buildMessages('de', [
      '-brand = Thundermail\n',
      'addon-a = Hallo { -brand }\naddon-empty = { "" }\naddon-var = { $x }\nsend-b = nope\n',
    ]);
    expect(messages).toEqual({ a: { message: 'Hallo Thundermail' } });
  });

  it('builds _locales only for shipped locales the submodule holds', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-locales-'));
    try {
      for (const locale of ['de', 'fr']) {
        fs.mkdirSync(path.join(dir, locale));
        fs.writeFileSync(path.join(dir, locale, 'addon.ftl'), 'addon-a = A\n');
      }
      fs.mkdirSync(path.join(dir, 'it'));
      expect(translatedLocales(dir, ['de', 'it'])).toEqual(['de']);
      expect(translatedLocales(path.join(dir, 'absent'), ['de'])).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('gives other locales the English brand terms for any they leave out', () => {
    const brands = fs.readFileSync(
      path.join(LOCALES_DIR, 'en-US', 'brands.ftl'),
      'utf8'
    );
    // A stand-in locale folder, so the test needs no submodule checkout.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gen-locales-'));
    try {
      fs.writeFileSync(
        path.join(dir, 'addon.ftl'),
        'addon-open = { -appointment-brand } öffnen\n'
      );
      const de = sourcesFor('de', dir);
      expect(de[de.length - 1]).toBe(brands);
      expect(buildMessages('de', de)).toEqual({
        open: { message: 'Appointment öffnen' },
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    expect(sourcesFor('en-US').filter((s) => s === brands)).toHaveLength(1);
    // The locale's own term wins over the appended English one.
    expect(
      buildMessages('xx', [
        '-appointment-brand = Termin\naddon-open = { -appointment-brand } öffnen',
        brands,
      ])
    ).toEqual({ open: { message: 'Termin öffnen' } });
  });

  it('gives en-US every key the manifest references', () => {
    const messages = buildMessages('en-US', readLocale('en-US'));
    const keys = manifestKeys(manifest);
    expect(keys).toEqual(
      expect.arrayContaining([
        'thunderbirdPro',
        'extensionDescription',
        'thunderbirdSend',
      ])
    );
    for (const key of keys) expect(messages[key]?.message).toBeTruthy();
    expect(messages.thunderbirdPro.message).toBe('Thundermail');
  });

  it('keeps the nine messages the hand-written en file still uses', () => {
    expect(Object.keys(buildMessages('en-US', readLocale('en-US')))).toEqual(
      expect.arrayContaining([
        'extensionDescription',
        'thunderbirdPro',
        'thunderbirdSend',
        'menuSignIn',
        'menuSignOut',
        'menuSignedInTooltip',
        'menuManageDashboard',
        'menuManageSend',
        'menuOpenAppointment',
      ])
    );
  });
});
