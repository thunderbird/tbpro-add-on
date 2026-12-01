// Without the translations submodule (an empty glob) the app is English-only
// and asking for German is not an error (#1090).
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('./sources', () => ({ LAZY_LOADERS: {} }));
vi.mock('@sentry/vue', () => ({ captureMessage: vi.fn() }));

import { AVAILABLE_LOCALES, negotiate, setLocale, t } from './index';

describe('without translations', () => {
  afterEach(() => vi.restoreAllMocks());

  it('offers only en-US and negotiates German down to it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect([...AVAILABLE_LOCALES]).toEqual(['en-US']);
    expect(negotiate(['de'])).toEqual(['en-US']);
    expect(await setLocale(['de'])).toBe('en-US');
    expect(t('send-copy-link')).toBe('Copy link');
    expect(warn).not.toHaveBeenCalled();
  });
});
