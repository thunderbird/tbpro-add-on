import { FluentBundle, FluentResource } from '@fluent/bundle';
import enUSAddon from './locales/en-US/addon.ftl?raw';
import enUSSend from './locales/en-US/send.ftl?raw';
import { DEFAULT_LOCALE } from './negotiate';
import { LAZY_LOADERS } from './sources';

const cache = new Map<string, Promise<FluentBundle>>();

export function makeBundle(
  locale: string,
  sources: readonly string[]
): FluentBundle {
  const bundle = new FluentBundle(locale, { useIsolating: false });
  for (const source of sources) {
    const errors = bundle.addResource(new FluentResource(source));
    if (errors.length && import.meta.env.DEV) {
      console.warn(`[l10n] ${locale}: ${errors.length} parse error(s)`, errors);
    }
  }
  return bundle;
}

// en-US is part of the main bundle so the fallback can never be missing; every
// other locale loads on demand (sources.ts).
export const defaultBundle = makeBundle(DEFAULT_LOCALE, [enUSSend, enUSAddon]);

export function loadBundle(locale: string): Promise<FluentBundle> {
  if (locale === DEFAULT_LOCALE) return Promise.resolve(defaultBundle);
  let pending = cache.get(locale);
  if (!pending) {
    const loaders = (LAZY_LOADERS[locale] ?? []).map((load) => load());
    pending = (
      loaders.length
        ? Promise.all(loaders).then((sources) => makeBundle(locale, sources))
        : Promise.reject(new Error(`[l10n] no resource for locale ${locale}`))
    ).catch((error: unknown) => {
      // A failed load (chunk error, offline) must not be cached, or the
      // locale would stay unavailable until reload; the next call retries.
      cache.delete(locale);
      throw error;
    });
    cache.set(locale, pending);
  }
  return pending;
}

/** Test seam: forget lazily loaded bundles. */
export function resetBundleCache() {
  cache.clear();
}
