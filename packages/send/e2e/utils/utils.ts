import { expect, type Page } from '@playwright/test';
import { TBAcctsPage } from "../pages/tb-accts-page";
import { DashboardPage } from '../pages/dashboard-page';
import { SettingsPage } from '../pages/settings-page';

import { 
  TB_SEND_TARGET_ENV,
  TB_SEND_BASE_URL,
  TIMEOUT_5_SECONDS,
  TIMEOUT_30_SECONDS,
} from "../const/const";

const BROWSERSTACK_ANDROID_PROJECT_NAMES = new Set([
  'android-chrome',
  'android-galaxy-tab',
]);

export const isBrowserStackAndroidProject = (projectName: string) =>
  BROWSERSTACK_ANDROID_PROJECT_NAMES.has(projectName);

export const isMobileProject = (projectName: string) =>
  projectName === 'Google-Pixel-7-View' || isBrowserStackAndroidProject(projectName);

/**
 * Navigate to TB Send (at the TB_SEND_BASE_URL in the test/e2e/.env file). If already signed in
 * then just exit; otherwise if not currently signed in then sign in using the credentials
 * provided in the .env file. When signing into Send on production or stage you provide
 * the TB Accounts username (email) and password; when signing in on the local dev environment
 * you provide a username (email) and password already created for your local dev stack. After
 * sign-in we expect to arrive on the TB Send dashboard. After we are signed in, restore the send
 * encryption key using the values provided in the e2e/.env file.
 */
export const signInAndRestoreSendKey = async (page: Page) => {
  console.log(`navigating to send ${TB_SEND_TARGET_ENV} (${TB_SEND_BASE_URL})`);
  const tbAcctsSignInPage = new TBAcctsPage(page);
  
  // ios has intermittent errors on this page.goto call so we must catch
  await page.goto(`${TB_SEND_BASE_URL}`, { waitUntil: 'commit', timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(TIMEOUT_5_SECONDS);

  // local dev can use local 'password' auth only or tb accts
  if (TB_SEND_TARGET_ENV == 'dev') {
    if (await tbAcctsSignInPage.localDevEmailInput.isVisible()) {
      // sing-in using local password auth
      await tbAcctsSignInPage.localSendSignIn();
    }
  } else {
    // when navigate to TB Send it now automatically goes directly to TB Pro sign-in dialog
    await tbAcctsSignInPage.signIn();
  }

  const dashboardPage = new DashboardPage(page);
  const settingsPage = new SettingsPage(page);

  // verify we're now on the tb send dashboard, give lots of time as BrowserStack can be slow
  await expect(dashboardPage.sendHdrLogoLink).toBeVisible({ timeout: TIMEOUT_30_SECONDS });

  // restore the access key
  await settingsPage.restoreAccessKey();
}

/**
 * Login-only variant of signInAndRestoreSendKey: navigate to TB Send, sign in via TB Pro
 * OIDC (deployed) or local password (dev), and assert we land on the authenticated Send app
 * shell -- WITHOUT restoring the encryption key. This is the Kargo freight-verification gate
 * (@deployment-analysis): it proves OIDC sign-in works against the freshly-promoted deploy
 * without needing TB_SEND_ENCRYPTION_KEY_CODE or a key-provisioned user. A signed-in user may
 * land on the dashboard or, if they have never created a key, the first-time key-setup screen;
 * either way the Send header logo renders, so that is the landing signal (same checkpoint
 * signInAndRestoreSendKey asserts before it restores the key).
 */
export const signInOnly = async (page: Page) => {
  console.log(`navigating to send ${TB_SEND_TARGET_ENV} (${TB_SEND_BASE_URL})`);
  const tbAcctsSignInPage = new TBAcctsPage(page);

  // ios has intermittent errors on this page.goto call so we must catch
  await page.goto(`${TB_SEND_BASE_URL}`, { waitUntil: 'commit', timeout: 30_000 }).catch(() => {});
  await page.waitForTimeout(TIMEOUT_5_SECONDS);

  // local dev can use local 'password' auth only or tb accts
  if (TB_SEND_TARGET_ENV == 'dev') {
    if (await tbAcctsSignInPage.localDevEmailInput.isVisible()) {
      await tbAcctsSignInPage.localSendSignIn();
    }
  } else {
    await tbAcctsSignInPage.signIn();
  }

  const dashboardPage = new DashboardPage(page);

  // authenticated app shell rendered -> OIDC sign-in succeeded (no key restore)
  await expect(dashboardPage.sendHdrLogoLink).toBeVisible({ timeout: TIMEOUT_30_SECONDS });
}
