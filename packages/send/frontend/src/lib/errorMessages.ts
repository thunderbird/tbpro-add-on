import { t } from '@send-frontend/l10n';
import { MAX_FILE_SIZE } from './const';
import { formatBytes } from './utils';

// Getters, so every read follows the active locale (#1088).
export const ERROR_MESSAGES = {
  get SIZE_EXCEEDED() {
    return t('send-upload-error-size-exceeded', {
      max: formatBytes(MAX_FILE_SIZE),
    });
  },
  get STORAGE_LIMIT_EXCEEDED() {
    return t('send-upload-error-storage-exceeded');
  },
};
