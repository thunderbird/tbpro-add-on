// Where each locale's .ftl files come from. en-US is not here: it is bundled
// statically (bundles.ts) and this repo's copy is the source of truth, so the
// l10n repo's en-US is ignored. Translations come from the
// thundermail-add-on-l10n submodule; without it the app is English-only.
type Loader = () => Promise<string>;

/** Groups `…/<locale>/<file>.ftl` loaders by locale, skipping en-US. */
export function byLocale(
  files: Record<string, Loader>
): Record<string, Loader[]> {
  const locales: Record<string, Loader[]> = {};
  for (const [path, load] of Object.entries(files)) {
    const parts = path.split('/');
    const locale = parts[parts.length - 2];
    if (!locale || locale === 'en-US') continue;
    (locales[locale] ??= []).push(load);
  }
  return locales;
}

export const LAZY_LOADERS: Readonly<Record<string, Loader[]>> = {
  ...byLocale(
    import.meta.glob<string>(
      ['./locales/translations/*/*.ftl', '!./locales/translations/en-US/*'],
      { query: '?raw', import: 'default' }
    )
  ),
  // Unit tests use a frozen German (replacing the submodule's) so they do not
  // depend on what the submodule pins, or on it being checked out.
  ...(import.meta.env.MODE === 'test'
    ? byLocale(
        import.meta.glob<string>('./test-fixtures/*/*.ftl', {
          query: '?raw',
          import: 'default',
        })
      )
    : {}),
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
