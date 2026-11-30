// ERROR_MESSAGES are getters, so each read follows the active locale (#1088).
import { resetL10n, setLocale } from '@send-frontend/l10n';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_FILE_SIZE } from './const';
import { ERROR_MESSAGES } from './errorMessages';
import { formatBytes } from './utils';

describe('ERROR_MESSAGES', () => {
  beforeEach(() => resetL10n());

  it('keep the English text and follow the locale on every read', async () => {
    const max = formatBytes(MAX_FILE_SIZE);
    expect(ERROR_MESSAGES.SIZE_EXCEEDED).toBe(
      `Your upload exceeds the maximum upload size (${max}). Please remove the oversized files and try again.`
    );
    await setLocale(['de']);
    expect(ERROR_MESSAGES.SIZE_EXCEEDED).toBe(
      `Ihr Upload überschreitet die maximale Upload-Größe (${max}). Bitte entfernen Sie die zu großen Dateien und versuchen Sie es erneut.`
    );
    expect(ERROR_MESSAGES.STORAGE_LIMIT_EXCEEDED).toMatch(
      /^Sie haben Ihr Speicherlimit überschritten\./
    );
  });
});
