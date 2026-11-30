import { ProgressTracker } from '@send-frontend/apps/send/stores/status-store';
import { t } from '@send-frontend/l10n';
import { ANALYTICS_EVENTS } from '@send-frontend/lib/analytics/events';
import { ApiConnection } from '@send-frontend/lib/api';
import { getBlob } from '@send-frontend/lib/filesync';
import { Keychain } from '@send-frontend/lib/keychain';
import useMetricsStore from '@send-frontend/stores/metrics';

export default class Downloader {
  keychain: Keychain;
  api: ApiConnection;
  constructor(keychain: Keychain, api: ApiConnection) {
    this.keychain = keychain;
    this.api = api;
  }

  async doDownload(
    id: string,
    folderId: string,
    wrappedKeyStr: string,
    filename: string,
    metrics: ReturnType<typeof useMetricsStore>['metrics'],
    progressTracker: ProgressTracker
  ): Promise<boolean> {
    if (!id) {
      return false;
    }
    if (!folderId) {
      return false;
    }

    // Check if this file has not been reported as suspicious
    // check fileHash against suspicious files
    const { isSuspicious } = await this.api.call<{ isSuspicious: boolean }>(
      `download/check-upload-id/${id}`
    );

    if (isSuspicious) {
      throw new Error(t('send-download-error-suspicious'));
    }

    const wrappingKey = await this.keychain.get(folderId);

    if (!wrappingKey) {
      return false;
    }

    // Get necessary metadata
    const { size, type } = await this.api.call<{
      size: number;
      type: string;
    }>(`uploads/${id}/metadata`);
    if (!size) {
      return false;
    }

    const contentKey: CryptoKey =
      await this.keychain.container.unwrapContentKey(
        wrappedKeyStr,
        wrappingKey
      );

    try {
      // Set the filename for progress tracking before starting download
      progressTracker.setFileName(filename);
      progressTracker.setProcessStage('downloading');

      await getBlob(
        id,
        size,
        contentKey,
        filename,
        type,
        this.api,
        progressTracker
      );

      metrics.capture(ANALYTICS_EVENTS.FILE_DOWNLOADED, { size, type });
      return true;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (e) {
      return false;
    }
  }
}
