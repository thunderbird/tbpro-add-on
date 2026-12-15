// Where each locale's .ftl files come from. en-US is not here: it is bundled
// statically (bundles.ts) and this repo's copy is the source of truth, so the
// l10n repo's en-US is ignored. Translations come from the
// thundermail-add-on-l10n submodule, limited to SHIPPED_LOCALES; without it
// the app is English-only.
import { SHIPPED_LOCALES } from './shipped.mjs';

type Loader = () => Promise<string>;

/** Groups `…/<locale>/<file>.ftl` loaders by locale, skipping en-US. */
export function byLocale(
  files: Record<string, Loader>,
  only?: readonly string[]
): Record<string, Loader[]> {
  const locales: Record<string, Loader[]> = {};
  for (const [path, load] of Object.entries(files)) {
    const parts = path.split('/');
    const locale = parts[parts.length - 2];
    if (!locale || locale === 'en-US') continue;
    if (only && !only.includes(locale)) continue;
    const loaders = locales[locale] ?? [];
    loaders.push(load);
    locales[locale] = loaders;
  }
  return locales;
}

// Literal paths for each shipped locale's files (the ones l10n.toml
// declares; brands.ftl may be missing, as English terms fill in): Vite emits a
// chunk for every glob match, so a broader glob would bundle unshipped
// locales, and Vite reads a `?` in a matched file name as a query
// (`x.js?worker&.ftl` would bundle `x.js`). A test keeps the locales here in
// step with shipped.mjs.
export const TRANSLATIONS = import.meta.glob<string>(
  [
    './locales/translations/de/brands.ftl',
    './locales/translations/de/send.ftl',
    './locales/translations/de/addon.ftl',
  ],
  { query: '?raw', import: 'default' }
);

export const LAZY_LOADERS: Readonly<Record<string, Loader[]>> = {
  // Unit tests use a frozen German instead of the submodule, so they do not
  // depend on what the submodule pins, or on it being checked out.
  ...(import.meta.env.MODE === 'test'
    ? byLocale(
        import.meta.glob<string>('./test-fixtures/*/*.ftl', {
          query: '?raw',
          import: 'default',
        }),
        SHIPPED_LOCALES
      )
    : byLocale(TRANSLATIONS, SHIPPED_LOCALES)),
  // Generated from en-US; dev servers (incl. the e2e stack) and tests only.
  ...(import.meta.env.DEV || import.meta.env.VITE_TESTING
    ? byLocale(
        import.meta.glob<string>('./locales/en-XA/*.ftl', {
          query: '?raw',
          import: 'default',
        })
      )
    : {}),
};
