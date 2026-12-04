import { expect, type Locator, type Page } from '@playwright/test';

import {
  TB_ACCTS_EMAIL,
  TIMEOUT_1_SECOND,
  TIMEOUT_30_SECONDS,
  TIMEOUT_5_SECONDS,
  TIMEOUT_60_SECONDS,
} from '../const/const';
import {
  dragAndDropUploadFile,
  type UploadFixture,
} from '../utils/upload-files';
import {
  expectDownloadMatchesFixture,
  expectGeneratedDownloadIsTriggered,
} from '../utils/download-files';

export class EncryptedFilesPage {
  readonly page: Page;
  readonly sendHdrLogoLink: Locator;
  readonly signedInUsername: Locator;
  readonly yourFilesHeading: Locator;
  readonly userAvatar: Locator;
  readonly userAvatarMenuBtn: Locator;
  readonly userMenuButton: Locator;
  readonly uploadDropZone: Locator;
  readonly dropZone: Locator;
  readonly uploadButton: Locator;
  readonly noFilesMessage: Locator;
  readonly fileListRows: Locator;
  readonly fileListTable: Locator;

  constructor(page: Page) {
    this.page = page;
    this.sendHdrLogoLink = this.page.locator('header').getByRole('img', { name: 'Send', exact: true });
    // NewFolder renders a sibling span while the folder route is loading.
    this.signedInUsername = this.page
      .locator('#send-page main > header')
      .getByText(TB_ACCTS_EMAIL, { exact: true });
    this.yourFilesHeading = this.page.getByRole('heading', { name: 'Your Files' });
    this.userAvatar = this.page.getByTestId('avatar-default');
    this.userAvatarMenuBtn = this.page.locator('aside.avatar.regular');
    this.userMenuButton = this.page.locator('button.user-menu');
    this.uploadDropZone = this.page.getByRole('button', {
      name: 'Drag and drop files here to upload, or click to select files',
    });
    this.dropZone = this.page.getByTestId('drop-zone');
    this.uploadButton = this.page.getByTestId('upload-button');
    this.noFilesMessage = this.page.getByText('No files', { exact: true });
    this.fileListRows = this.page.locator(
      '[data-testid="folder-row"], tr[data-testid^="file-"]'
    );
    this.fileListTable = this.page.locator('table');
  }

  async expectVisible() {
    await expect(this.yourFilesHeading).toBeVisible();
  }

  async expectBasicUiVisible() {
    await expect(this.sendHdrLogoLink).toBeVisible();
    await expect(this.signedInUsername).toBeVisible({
      timeout: TIMEOUT_30_SECONDS,
    });
    await expect(this.yourFilesHeading).toBeVisible();
    await this.expectUserMenuVisible();
    await expect(this.uploadDropZone).toBeVisible();
    await this.expectEmptyOrPopulatedFileState();
  }

  async expectUserMenuVisible() {
    const avatarLocators = [
      this.userAvatar,
      this.userAvatarMenuBtn,
      this.userMenuButton,
    ];

    for (const avatarLocator of avatarLocators) {
      try {
        const locator = avatarLocator.first();
        if ((await locator.count()) === 0) {
          continue;
        }

        await expect(locator).toBeVisible({ timeout: TIMEOUT_5_SECONDS });
        return;
      } catch {
        // The avatar markup comes from services-ui and can differ by platform.
      }
    }

    throw new Error('Unable to find any known user menu avatar locator');
  }

  async expectEmptyOrPopulatedFileState() {
    await expect
      .poll(
        async () =>
          (await this.noFilesMessage.isVisible()) ||
          (await this.fileListRows.first().isVisible()),
        { timeout: TIMEOUT_30_SECONDS }
      )
      .toBe(true);

    if (await this.noFilesMessage.isVisible()) {
      return;
    }

    await expect(this.fileListTable).toBeVisible();
    await expect(this.fileListRows.first()).toBeVisible();
  }

  async uploadFileWithFilePicker(uploadFixture: UploadFixture) {
    const fileChooserPromise = this.page.waitForEvent('filechooser');
    await expect(this.dropZone).toBeVisible();
    await this.dropZone.click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles(uploadFixture.filePath);

    await this.uploadSelectedFileAndExpectVisible(uploadFixture.fileName);
  }

  async uploadFileWithDragAndDrop(uploadFixture: UploadFixture) {
    await expect(this.dropZone).toBeVisible();
    await dragAndDropUploadFile(this.page, '[data-testid="drop-zone"]', uploadFixture);

    await this.uploadSelectedFileAndExpectVisible(uploadFixture.fileName);
  }

  async uploadSelectedFileAndExpectVisible(fileName: string) {
    await expect(this.page.getByText(fileName, { exact: true }).first()).toBeVisible();
    await expect(this.uploadButton).toBeVisible();
    await expect(this.uploadButton).toBeEnabled();
    await this.uploadButton.click();

    await expect(this.completedUploadListItem(fileName)).toBeVisible({
      timeout: TIMEOUT_60_SECONDS,
    });
    await expect(this.fileRow(fileName)).toBeVisible({
      timeout: TIMEOUT_60_SECONDS,
    });
  }

  async downloadFileAndExpectDownload(
    uploadFixture: UploadFixture,
    useBrowserStackAndroidSignal = false
  ) {
    const fileRow = this.fileRow(uploadFixture.fileName);

    await expect(fileRow).toBeVisible();
    await fileRow.scrollIntoViewIfNeeded();
    // Click the row's Download button directly. A preliminary click on the row
    // can already open the confirmation dialog on the Galaxy Tab.
    await fileRow.getByRole('button').first().click({ force: true });

    await this.page.waitForTimeout(TIMEOUT_1_SECOND); // mostly so captured on browserstack video
    await expect(this.page.getByRole('heading', { name: 'Before you download' })).toBeVisible();

    await this.expectDownloadFromButton(
      uploadFixture,
      this.page.getByTestId('confirm-download'),
      useBrowserStackAndroidSignal
    );
  }

  async downloadFileFromInfoPanelAndExpectDownload(
    uploadFixture: UploadFixture,
    useBrowserStackAndroidSignal = false
  ) {
    const { fileName } = uploadFixture;
    const fileRow = this.fileRow(fileName);

    await expect(fileRow).toBeVisible();
    // MOBILE PATH: the upload area is fixed to the bottom of narrow viewports.
    // Playwright's scrollIntoViewIfNeeded() treats a row behind that overlay as
    // visible, so always move it to the unobscured center before tapping it.
    await this.scrollFileRowClearOfUploadBar(fileRow);
    // Click the filename to open file info without triggering a row action.
    // A normal click also reports any overlap with the upload area.
    await fileRow.getByText(fileName, { exact: true }).click();

    const fileInfoPanel = this.fileInfoPanel();
    await expect(fileInfoPanel.getByText(fileName, { exact: true })).toBeVisible({
      timeout: TIMEOUT_30_SECONDS,
    });

    // The deployed app does not expose a test ID or accessible name for this
    // control. Download is the first footer icon and Delete is the last.
    const downloadButton = fileInfoPanel.locator('footer button svg').first();
    await expect(downloadButton).toBeVisible();

    await this.expectDownloadFromButton(uploadFixture, downloadButton, useBrowserStackAndroidSignal);

    // Close the info panel so the file list is available to cleanup.
    await this.closeFileInfoPanelIfOpen();
  }

  private async expectDownloadFromButton(
    uploadFixture: UploadFixture,
    downloadButton: Locator,
    useBrowserStackAndroidSignal: boolean
  ) {
    if (useBrowserStackAndroidSignal) {
      // BROWSERSTACK ANDROID PATH: real Android Chrome downloads the file, but
      // BrowserStack does not forward that device download as Playwright's
      // `download` event. Android's native "File downloaded" notification is
      // outside the web page and cannot be located by Playwright, so observe
      // Send clicking its generated <a download> link instead. That is the
      // page-side action which immediately hands the file to Android Chrome.
      await expectGeneratedDownloadIsTriggered(this.page, downloadButton);
      return;
    }

    // Send must fetch and decrypt the complete file before the download event.
    const [download] = await Promise.all([
      this.page.waitForEvent('download', { timeout: TIMEOUT_60_SECONDS }),
      downloadButton.click(),
    ]);

    await expectDownloadMatchesFixture(download, uploadFixture);
  }

  async deleteUploadedFiles(fileNames: string[], useInfoPanel = false) {
    // If "Before you download" is still open, dismiss it first. Its overlay
    // intercepts clicks on the file info panel's Close button.
    const closeDownloadDialog = this.page.getByRole('dialog').getByRole('button', {
      name: 'Close',
      exact: true,
    });
    if (await closeDownloadDialog.isVisible()) {
      await closeDownloadDialog.click();
    }
    await this.closeFileInfoPanelIfOpen();

    for (const fileName of fileNames) {
      if (useInfoPanel) {
        // MOBILE PATH: row action buttons are intentionally not rendered on
        // narrow viewports, so delete from the full-screen file info panel.
        await this.deleteUploadedFileFromInfoPanelIfVisible(fileName);
      } else {
        // DESKTOP PATH: retain the existing direct row-action workflow.
        await this.deleteUploadedFileIfVisible(fileName);
      }
    }
  }

  async deleteUploadedFileIfVisible(fileName: string) {
    const fileRow = this.fileRow(fileName);

    if (!(await fileRow.isVisible())) {
      return;
    }

    await fileRow.scrollIntoViewIfNeeded();
    await fileRow.getByTestId('delete-file').click({ force: true });

    await this.confirmFileDeletion(fileRow);
  }

  async deleteUploadedFileFromInfoPanelIfVisible(fileName: string) {
    const fileRow = this.fileRow(fileName);

    // Cleanup may begin after a failed assertion left another file's mobile
    // info panel open. Dismiss it first so it cannot intercept the row click.
    await this.closeFileInfoPanelIfOpen();

    if (!(await fileRow.isVisible())) {
      return;
    }

    // MOBILE PATH: explicitly position the row above the fixed upload area,
    // then open the info panel where mobile file actions are exposed.
    await this.scrollFileRowClearOfUploadBar(fileRow);
    // Click the filename to open file info for deletion. The row center can
    // hit Download on the Galaxy Tab and leave the confirmation in the way.
    await fileRow.getByText(fileName, { exact: true }).click();

    const fileInfoPanel = this.fileInfoPanel();
    await expect(fileInfoPanel.getByText(fileName, { exact: true })).toBeVisible({
      timeout: TIMEOUT_30_SECONDS,
    });
    await fileInfoPanel.getByTestId('delete-file-info').click();

    await this.confirmFileDeletion(fileRow);
  }

  private async confirmFileDeletion(fileRow: Locator) {
    await this.page.waitForTimeout(TIMEOUT_1_SECOND); // mostly so captured on browserstack video
    const deleteModal = this.page.getByTestId('delete-modal');
    await expect(deleteModal).toBeVisible();
    const confirmDeleteButton = deleteModal.getByRole('button', { name: 'Yes, Delete' });
    await expect(confirmDeleteButton).toBeVisible();
    await expect(confirmDeleteButton).toBeEnabled();
    await confirmDeleteButton.click();

    await expect(fileRow).not.toBeVisible({ timeout: TIMEOUT_60_SECONDS });
  }

  private async scrollFileRowClearOfUploadBar(fileRow: Locator) {
    // The mobile upload bar is fixed and therefore does not affect whether
    // Playwright considers the row in the viewport. scrollIntoViewIfNeeded()
    // can consequently do nothing while the bar still intercepts the click.
    // The page reserves bottom padding equal to the bar's measured height, so
    // explicitly centering the row moves it into the usable part of the screen.
    await fileRow.evaluate((element) => {
      element.scrollIntoView({ block: 'center', inline: 'nearest' });
    });
    await expect(fileRow).toBeVisible();
  }

  async createPasswordProtectedShareLink(
    fileName: string,
    password: string,
    isMobile: boolean
  ) {
    // Capture the app's copy action without depending on device clipboard permissions.
    await this.page.evaluate(() => {
      const captureWindow = window as typeof window & { __tbSendShareUrl?: string };
      captureWindow.__tbSendShareUrl = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async (value: string) => {
            captureWindow.__tbSendShareUrl = value;
          },
        },
      });
    });

    const row = this.fileRow(fileName);
    if (isMobile) {
      await this.scrollFileRowClearOfUploadBar(row);
    } else {
      await row.scrollIntoViewIfNeeded();
    }
    // On the Galaxy Tab, the row center can hit Download and open a dialog
    // over the share form. Clicking the filename opens the file info panel.
    await row.getByText(fileName, { exact: true }).click();
    const panel = this.fileInfoPanel();
    await expect(panel.getByText(fileName, { exact: true })).toBeVisible();
    await panel.getByTestId('password-input').fill(password);
    await panel.getByTestId('create-share-link').click();

    let shareUrl = '';
    await expect
      .poll(
        async () => {
          shareUrl = await this.page.evaluate(
            () =>
              (window as typeof window & { __tbSendShareUrl?: string })
                .__tbSendShareUrl ?? ''
          );
          try {
            const url = new URL(shareUrl);
            return (
              /^https?:$/.test(url.protocol) &&
              /^\/share\/[^/]+$/.test(url.pathname)
            );
          } catch {
            return false;
          }
        },
        {
          timeout: TIMEOUT_30_SECONDS,
          message: 'The app must copy a new share URL',
        }
      )
      .toBe(true);
    // The app shows the full URL exactly once, at creation.
    await expect(panel.getByTestId('new-access-link-url')).toHaveValue(shareUrl);
    return shareUrl;
  }

  async deleteShareLink(shareUrl: string) {
    const linkId = new URL(shareUrl).pathname.split('/').pop()!;
    const rows = this.fileInfoPanel().locator(
      '[data-testid^="access-link-item-"]'
    );
    let index = -1;
    // Rows carry the link id in `data-link-id` (the list renders no share
    // URLs), which identifies links even when a refetch changes their order.
    await expect
      .poll(
        async () => {
          index = await rows.evaluateAll(
            (elements, wantedId) =>
              elements.findIndex(
                (element) => element.getAttribute('data-link-id') === wantedId
              ),
            linkId
          );
          return index;
        },
        {
          timeout: TIMEOUT_30_SECONDS,
          message: `The access-link list must show ${shareUrl}`,
        }
      )
      .toBeGreaterThanOrEqual(0);

    const row = rows.nth(index);
    await expect(row).toBeVisible({ timeout: TIMEOUT_30_SECONDS });
    await expect(row).toHaveAttribute('data-link-id', linkId);
    await row.getByTestId(/^delete-link-button-/).click();
    await expect
      .poll(
        () =>
          rows.evaluateAll(
            (elements, deletedId) =>
              elements.some(
                (element) => element.getAttribute('data-link-id') === deletedId
              ),
            linkId
          ),
        {
          timeout: TIMEOUT_30_SECONDS,
          message: `The deleted access link must disappear: ${shareUrl}`,
        }
      )
      .toBe(false);
  }

  async closeFileInfoPanelIfOpen() {
    const panel = this.fileInfoPanel();
    if (await panel.isVisible()) {
      await panel.getByTestId('close-file-info').click();
      await expect(panel).not.toBeVisible();
    }
  }

  private fileInfoPanel() {
    // Select by panel content instead of using `#send-page > aside:last-child`.
    // Once the mobile panel closes, the upload bar becomes the last aside and a
    // dynamic `.last()` locator would unexpectedly start pointing at that bar.
    return this.page.locator('#send-page > aside').filter({
      has: this.page.getByTestId('close-file-info'),
    });
  }

  completedUploadListItem(fileName: string) {
    return this.page.getByRole('listitem', {
      name: new RegExp(`^Completed upload: ${this.escapeRegExp(fileName)},`),
    });
  }

  fileRow(fileName: string) {
    return this.page.locator('tbody tr').filter({ hasText: fileName });
  }

  escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
