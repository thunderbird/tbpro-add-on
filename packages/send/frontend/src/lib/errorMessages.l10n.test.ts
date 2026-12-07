// ERROR_MESSAGES are getters, so each read follows the active locale (#1088).
import { resetL10n, setLocale } from '@send-frontend/l10n';
import { beforeEach, describe, expect, it } from 'vitest';
import { ERROR_MESSAGES } from './errorMessages';

describe('ERROR_MESSAGES', () => {
  beforeEach(() => resetL10n());

  // $max is a localized size: the decimal separator follows the locale.
  it('keep the English text and follow the locale on every read', async () => {
    expect(ERROR_MESSAGES.SIZE_EXCEEDED).toBe(
      'Your upload exceeds the maximum upload size (18.63 GB). Please remove the oversized files and try again.'
    );
    await setLocale(['de']);
    expect(ERROR_MESSAGES.SIZE_EXCEEDED).toBe(
      'Ihr Upload überschreitet die maximale Upload-Größe (18,63 GB). Bitte entfernen Sie die zu großen Dateien und versuchen Sie es erneut.'
    );
    expect(ERROR_MESSAGES.STORAGE_LIMIT_EXCEEDED).toMatch(
      /^Sie haben Ihr Speicherlimit überschritten\./
    );
  });
});
