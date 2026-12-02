/// <reference types="thunderbird-webext-browser" />
// Side-effect import: installs the level-gated, version-prefixed console logger
// for the background script. The extension and management pages get their logger
// via send-frontend's setup.js; the background entry is standalone, so it must
// import the logger itself (this must run before other modules log).
import './lib/logger';
import { useExtensionStore } from '@send-frontend/apps/send/stores/extension-store';
import useFolderStore from '@send-frontend/apps/send/stores/folder-store';
import { useApiStore } from '@send-frontend/stores';
import useKeychainStore from '@send-frontend/stores/keychain-store';
import useUserStore from '@send-frontend/stores/user-store';

import { BASE_URL } from '@send-frontend/apps/common/constants';
import {
  ALL_UPLOADS_ABORTED,
  ALL_UPLOADS_COMPLETE,
  CLIENT_GATE_UNBLOCKED,
  FILE_LIST,
  FORCE_CLOSE_WINDOW,
  GET_LOGIN_STATE,
  GET_PENDING_ADDON_TOKEN,
  GET_TELEMETRY_STATE,
  LOGIN_STATE_RESPONSE,
  OIDC_TOKEN,
  OIDC_USER,
  OPEN_MANAGEMENT_PAGE,
  PENDING_ADDON_TOKEN,
  PENDING_ADDON_TOKEN_RESPONSE,
  PING,
  POPUP_READY,
  SEND_MESSAGE_TO_BRIDGE,
  SIGN_IN,
  SIGN_IN_COMPLETE,
  SIGN_OUT,
  STORAGE_KEY_AUTH,
  TELEMETRY_STATE_CHANGED,
  TELEMETRY_STATE_RESPONSE,
} from '@send-frontend/lib/const';

import init from '@send-frontend/lib/init';
import { restoreKeysUsingLocalStorage } from '@send-frontend/lib/keychain';

import { initSharedPinia } from '@send-frontend/lib/shared-pinia';
import { requestedLocales, setLocale } from '@send-frontend/l10n';
import { useConfigStore } from '@send-frontend/stores/index.js';
import {
  closeLoginTab,
  getLoginState,
  init as initMenu,
  menuLoggedIn,
  menuLogout,
} from './menu';
import { cloudFileStartupAction } from './cloudFileGate';
import { checkAndUninstallIfDeprecated } from './selfUninstall';
import { gateSentryOnTelemetry } from './sentryGate';

// Initialize the shared Pinia instance that will be used by both
// background and extension contexts
initSharedPinia();

// Once we have an active Pinia instance, we can get references
// to our stores. We initialize everything in the cloud init
// function below.
const folderStore = useFolderStore();
const userStore = useUserStore();
const { keychain } = useKeychainStore();
const { api } = useApiStore();
const { configureExtension } = useExtensionStore();
const { isProd, getAddonId } = useConfigStore();

console.log('hello from the background.js!', new Date().getTime());

async function setupCloudFileAccountWorkaround() {
  try {
    const allAccounts = await browser.cloudFile.getAllAccounts();
    if (allAccounts.length > 0) {
      for (const { id } of allAccounts) {
        console.log(`[background.td] passing ${id} to configureExtension()`);
        await configureExtension(id);
      }
    } else {
      for (let i = 0; i < 100; i++) {
        await configureExtension(`account${i}`);
      }
    }
  } catch (error) {
    console.warn('Error configuring cloudFile:', error);
  }
}

// ==============================================
// Log the result of cloud file account creation
function logAccountCreationResult(result: {
  success: boolean;
  error?: string;
  alreadyExists?: boolean;
  accountId?: string;
}) {
  if (!result.success) {
    console.error(
      `[extension-store] Failed to create cloud file account: ${result.error}`
    );
  } else if (result.alreadyExists) {
    console.log(
      `[extension-store] Cloud file account already exists: ${result.accountId}`
    );
  } else {
    console.log(
      `[extension-store] Cloud file account created: ${result.accountId}`
    );
  }
}

// ==============================================
// Initialize the cloudFile accounts, keychain, and stores.
async function initCloudFile() {
  // Make sure the Send provider is registered before creating an account. While
  // signed out we unregister it (see main()), so a sign-in must re-register the
  // provider first; createAccount fails otherwise. This is a no-op when the
  // provider is already registered.
  try {
    await browser.CloudFileAccounts.registerProvider();
  } catch (error) {
    console.warn('Error registering cloud file provider:', error);
  }

  try {
    const result = await browser.CloudFileAccounts.createAccount(
      getAddonId(),
      true
    );

    logAccountCreationResult(result);

    if (result?.accountId) {
      await configureExtension(result.accountId);
    } else {
      await setupCloudFileAccountWorkaround();
    }
  } catch (error) {
    console.error(
      `[extension-store] Error creating cloud file account:`,
      error
    );
  }

  try {
    await restoreKeysUsingLocalStorage(keychain, api);
  } catch (error) {
    console.warn(
      'Error restoring keys from local storage on background.js:',
      error
    );
  }
  try {
    await init(userStore, keychain, folderStore);
  } catch (error) {
    console.warn(
      'Error during initialization of userStore, keychain, folderStore:',
      error
    );
  }
}

browser.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    const origin = browser.runtime.getURL('').slice(0, -1);

    // Remove our origin header from requests to backblazeb2.
    const requestHeaders = details.requestHeaders.filter(
      ({ name, value }) =>
        !(name.toLowerCase() === 'origin' && value === origin)
    );

    const hostName = requestHeaders.find(({ name }) => name === 'Host')?.value;

    console.log(`altered a request for host ${hostName}`, {
      requestHeaders,
      origin,
    });

    return { requestHeaders };
  },
  { urls: ['https://*.backblazeb2.com/*'] },
  ['blocking', 'requestHeaders']
);

// ==============================================

// ==============================================
// Stores info for each file that need uploading.
let uploadInfoQueue = [];

// We'll store a promise for each file to upload.
const uploadPromiseMap = new Map();

// When the timer expires, we show the popup.
// This gives us a window for multiple uploads to queue.
let popupTimer = null;

// ID of the current popup window.
// Prevents multiple popups from opening.
let popupWindowId = null;

// The open popup shows the update screen and can't upload; reject new files
// instead of queueing them for it. Cleared when that popup closes.
let popupBlocked = false;

browser.cloudFile.onFileUpload.addListener(
  // We disregard the third (tab) arg, and aren't following the cb return type.
  //@ts-expect-error
  async (_, fileInfo) => {
    const { id, name, data } = fileInfo;
    console.log(`[onFileUpload] Received file: ${name} (ID: ${id})`);

    if (popupBlocked && popupWindowId) {
      throw new Error('Send must be updated before uploading.');
    }

    // Clear the timer
    if (popupTimer) {
      clearTimeout(popupTimer);
    }

    // If we need to, we can use this to tell TB
    // that the upload is aborted.
    const abortController = new AbortController();

    // Add the file info to the queue.
    uploadInfoQueue.push({
      id,
      name,
      data,
    });

    // Create a new Promise for this upload.
    // This is the one we'll return from this callback.
    // Store the resolve/reject functions as well
    // as a means to signal that the upload is aborted.
    // Later on, when the upload is either finished or has failed,
    // we'll either call:
    // - resolve()
    // - reject() and abortController.abort()
    const uploadPromise = new Promise((resolve, reject) => {
      uploadPromiseMap.set(id, {
        resolve,
        reject,
        abortController,
      });
    });

    // Since we just got a new upload, we need to start a new
    // popupTimer.
    popupTimer = setTimeout(openUnifiedPopup, 250);

    // Return the promise for this upload;
    return uploadPromise;
  }
);

/**
 * Opens a single popup window for all queued files.
 */
async function openUnifiedPopup() {
  // If there's nothing to upload or the popup is already open, exit early.
  if (uploadInfoQueue.length === 0 || popupWindowId) {
    console.log(`[openUnifiedPopup] Aborting: Queue is empty or popup exists.`);
    return;
  }

  console.log(
    `[openUnifiedPopup] Timer expired. Opening popup for ${uploadInfoQueue.length} files.`
  );

  try {
    const popup = await browser.windows.create({
      url: browser.runtime.getURL('index.extension.html'),
      type: 'popup',
      width: 480,
      height: 600,
      allowScriptsToClose: true,
    });

    popupWindowId = popup.id;
    popupBlocked = false;
  } catch (error) {
    console.error(`[openUnifiedPopup] Error creating popup:`, error);

    // If popup creation fails, we must reject all waiting promises.
    rejectAllInQueue(new Error('Popup window could not be opened.'));
  }
}

// Metadata about the last accepted OIDC_USER write, stored alongside
// STORAGE_KEY_AUTH so the handler can tell a concurrent duplicate-login race
// (drop, see #1025) from a genuine later token refresh for the same account
// (accept, see #1053). Shape: { subject: string, writtenAt: number }.
const STORAGE_KEY_AUTH_META = 'STORAGE_KEY_AUTH_META';

// Two OIDC_USER writes for the SAME subject landing within this window are
// treated as the concurrent AccountHub-vs-web login race from #1025 and the
// second is dropped. A same-subject write arriving AFTER this window is a
// genuine token refresh / intentional re-auth and is accepted (#1053).
const OIDC_USER_RACE_WINDOW_MS = 10_000;

// Derive a stable per-account subject from an oidc-client-ts User object.
// Prefer the OIDC subject; fall back to the identifiers menu.ts already uses.
function oidcSubject(user): string | undefined {
  return (
    user?.profile?.sub ||
    user?.profile?.preferred_username ||
    user?.profile?.email ||
    undefined
  );
}

const THUNDERMAIL_HOST = `mail.${!isProd ? 'stage-' : ''}thundermail.com`;
// Brand term persisted as the account name in the user's profile: never localize it (#1089).
const THUNDERMAIL_DISPLAY_NAME = 'Thundermail';

// Handle all messages from popup.
browser.runtime.onMessage.addListener(async (message, sender) => {
  let ftueResponse = null;

  const { email, name, token } = message;
  switch (message.type) {
    case PING:
      console.log('[background] got the ping from the bridge');
      break;

    // ----- Web to add-on: Step 7a — persist the full OIDC User object -----
    // Forwarded from token-bridge.js after handleOIDCCallback() posts OIDC_USER
    // (Step 6c in auth-store.ts). The entire oidc-client-ts User object is
    // stored under STORAGE_KEY_AUTH so that:
    //   • The extension popup can call loadUser() to restore the session without
    //     going through accounts.tb.pro again.
    //   • Scenario B's authenticateWithAddonToken() can call signinSilent() when
    //     it only has a refresh token and needs a fresh access_token.
    case OIDC_USER: {
      // Mutual exclusion: if STORAGE_KEY_AUTH already holds a session,
      // this OIDC_USER may be a concurrent login flow (e.g. an AccountHub
      // login racing a hamburger-menu web login for the same account)
      // and silently overwriting would clobber the in-flight session.
      // See https://github.com/thunderbird/tbpro-add-on/issues/1025.
      //
      // However, a same-subject write arriving well AFTER the stored
      // session (outside OIDC_USER_RACE_WINDOW_MS) is a genuine token
      // refresh / intentional re-auth and must be accepted, or the add-on
      // is left holding a stale token.
      // See https://github.com/thunderbird/tbpro-add-on/issues/1053.
      const existing = await browser.storage.local.get([
        STORAGE_KEY_AUTH,
        STORAGE_KEY_AUTH_META,
      ]);
      if (existing[STORAGE_KEY_AUTH]) {
        const incomingSubject = oidcSubject(message.user);
        const storedSubject =
          existing[STORAGE_KEY_AUTH_META]?.subject ??
          oidcSubject(existing[STORAGE_KEY_AUTH]);

        if (!incomingSubject || !storedSubject) {
          // Can't compare identities; keep the conservative #1025 behavior.
          console.warn(
            '[onMessage] Dropping OIDC_USER: existing session present and no subject to compare'
          );
          break;
        }

        if (incomingSubject !== storedSubject) {
          console.warn(
            '[onMessage] Dropping OIDC_USER: different subject than the in-flight session'
          );
          break;
        }

        const writtenAt = existing[STORAGE_KEY_AUTH_META]?.writtenAt ?? 0;
        if (Date.now() - writtenAt < OIDC_USER_RACE_WINDOW_MS) {
          console.warn(
            '[onMessage] Dropping OIDC_USER: same-subject write within the race window (concurrent duplicate login)'
          );
          break;
        }
        // Same subject, outside the race window: fall through and accept
        // the write as a genuine refresh/replacement (#1053).
      }

      await browser.storage.local.set({
        [STORAGE_KEY_AUTH]: message.user,
        [STORAGE_KEY_AUTH_META]: {
          subject: oidcSubject(message.user),
          writtenAt: Date.now(),
        },
      });

      console.log(`🎯 user auth stored in add-on context.`);
      console.log(`updating the 🍔 menu.`);
      menuLoggedIn({ username: email });

      break;
    }

    // ----- Web to add-on: Step 7b — provision the Thundermail account -----
    // Forwarded from token-bridge.js after handleOIDCCallback() posts OIDC_TOKEN
    // (Step 6b in auth-store.ts). The refresh_token is used as an OAuth2
    // password-grant credential to either:
    //   • createThundermailAccount — register the mail account for the first time.
    //   • addThundermailToken      — update the stored credential if the account
    //                                already exists (idempotent).
    // Both calls are wrapped in individual try/catch so that a Thundermail
    // failure doesn’t block the rest of the login flow.
    case OIDC_TOKEN:
      if (!email || !token) {
        console.log(`Did not get info back from login`);
        return;
      }

      console.log(`Attempting to create with token as password`);

      try {
        await createThundermailAccount(
          email,
          name,
          THUNDERMAIL_HOST,
          THUNDERMAIL_DISPLAY_NAME
        );
      } catch (e) {
        console.log(e);
      }

      try {
        await addThundermailToken(token, email, THUNDERMAIL_HOST);
      } catch (e) {
        console.log(e);
      }

      menuLoggedIn({ username: email });

      break;

    case SIGN_OUT:
      // Abort any in-flight uploads immediately so they don't complete
      // using the now-invalid session. See
      // https://github.com/thunderbird/tbpro-add-on/issues/1019.
      rejectAllInQueue(new Error('User signed out.'));
      // Close the upload popup if it's open so the user isn't left with
      // a dead UI. Best-effort: the window may already be gone.
      if (popupWindowId) {
        try {
          await browser.windows.remove(popupWindowId);
        } catch (e) {
          console.warn('Error closing popup on sign-out:', e);
        }
        popupWindowId = null;
      }
      // Broadcast SIGN_OUT to other contexts (the popup if still alive,
      // and any open Send web tabs) so they can flip their UI state to
      // the logged-out view. See #1019.
      try {
        browser.runtime.sendMessage({ type: SIGN_OUT });
      } catch {
        // broadcast is best-effort
      }
      menuLogout();
      // Hide the Send provider again so a signed-out profile matches the
      // fresh-install baseline (provider only exists while signed in).
      try {
        await browser.CloudFileAccounts.unregisterProvider();
      } catch (e) {
        console.warn('Error unregistering cloud file provider on sign-out:', e);
      }
      break;

    case SIGN_IN:
      console.log(`[onMessage] background.ts received sign-in message.`);
      await browser.windows.create({
        url: `${BASE_URL}/login?isExtension=true`,
        type: 'popup',
        allowScriptsToClose: true,
        height: 750,
        width: 980,
        linkHandler: 'relaxed',
      });
      break;

    case SIGN_IN_COMPLETE:
      console.log(
        `[onMessage] background.ts received SIGN_IN_COMPLETE. Telling menu.ts to close tab.`
      );

      // Check if the user is logging in for the first time
      try {
        ftueResponse = await api.call<{ isFTUEComplete: boolean }>(
          'users/ftue'
        );
      } catch {
        console.error('Error fetching FTUE status');
      }

      // If FTUE is not complete, open the FTUE page and break out of the flow
      if (!ftueResponse?.isFTUEComplete) {
        browser.tabs.create({
          url: `${BASE_URL}/ftue`,
        });
        await initCloudFile();
        break;
      }

      // If the user has logged in previously, close the login tab and init cloud file (register send)
      try {
        await closeLoginTab();
        await initCloudFile();
      } catch (e) {
        console.error('Error during SIGN_IN_COMPLETE handling:', e);
      }
      // The system add-on no longer relies on the options page, so there is
      // nothing to open after a successful login.
      break;

    case SEND_MESSAGE_TO_BRIDGE: {
      await browser.storage.local.set({
        SEND_MESSAGE_TO_BRIDGE: message.value,
      });
      console.log(`✅ SEND_MESSAGE_TO_BRIDGE value stored in browser storage`);

      // Notify all tabs to transfer the message to localStorage
      const tabs = await browser.tabs.query({});
      tabs.forEach((tab) => {
        if (tab.id) {
          browser.tabs
            .sendMessage(tab.id, { type: 'TRANSFER_BRIDGE_MESSAGE' })
            .catch(() => {
              // Ignore errors for tabs that can't receive messages
            });
        }
      });
      // The system add-on no longer relies on the options page.
      break;
    }

    case GET_LOGIN_STATE: {
      const loginState = await getLoginState();
      console.log(`[onMessage] Login state:`, loginState);

      // Send response back to the requesting tab
      const tabs = await browser.tabs.query({});
      tabs.forEach((tab) => {
        if (tab.id) {
          browser.tabs
            .sendMessage(tab.id, {
              type: LOGIN_STATE_RESPONSE,
              isLoggedIn: loginState.isLoggedIn,
              username: loginState.username,
              // Forwarded so the Send app can tell "signed out" apart from "we
              // could not read storage" and avoid bouncing a signed-in user to
              // the login flow. See LoginState in menu.ts.
              storageUnavailable: loginState.storageUnavailable ?? false,
            })
            .catch(() => {
              // Ignore errors for tabs that can't receive messages
            });
        }
      });
      break;
    }

    case GET_TELEMETRY_STATE: {
      // The hosted Send dashboard (send.js) runs as a web page and cannot call
      // the browser.thundermailTelemetry experiment API directly, so it
      // requests the telemetry state here via the token-bridge (issue #952).
      //
      // The token-bridge content script is injected on <all_urls>, so only
      // answer requests originating from our own Send tabs — don't hand the
      // state to arbitrary web pages that happen to post the same message.
      if (!sender?.tab?.url?.startsWith(BASE_URL)) {
        break;
      }
      // isTelemetryEnabled() already fails closed to false on error. Return the
      // value so the requesting content script gets it as the sendMessage
      // response (no separate broadcast needed — the reply reaches only the
      // caller's tab).
      let enabled = false;
      try {
        enabled = await browser.thundermailTelemetry.isTelemetryEnabled();
      } catch (e) {
        console.warn('[onMessage] Failed to read telemetry state:', e);
      }
      return { type: TELEMETRY_STATE_RESPONSE, enabled };
    }

    // ----- Add-On to Web — Step 6: Read staged token and respond to tab -----
    // The /addon-auth page (running as a normal web tab) cannot call
    // browser.storage.local directly. It sends GET_PENDING_ADDON_TOKEN via
    // the token-bridge, which lands here. We:
    //  a) read the staged token set that triggerAddonLogin() stored,
    //  b) send it back to the requesting tab as PENDING_ADDON_TOKEN_RESPONSE,
    //  c) remove the staging key so it can only be consumed once.
    case GET_PENDING_ADDON_TOKEN: {
      const pendingToken = await browser.storage.local.get(PENDING_ADDON_TOKEN);
      if (sender?.tab?.id) {
        browser.tabs
          .sendMessage(sender.tab.id, {
            type: PENDING_ADDON_TOKEN_RESPONSE,
            tokenSet: pendingToken[PENDING_ADDON_TOKEN] ?? null,
          })
          .catch(() => {});
      }
      // Clean up the staging key now that it has been consumed.
      await browser.storage.local.remove(PENDING_ADDON_TOKEN);
      break;
    }

    case FORCE_CLOSE_WINDOW: {
      console.log(`[onMessage] Received FORCE_CLOSE_WINDOW request`);
      // Close the tab that sent the request
      if (sender?.tab?.id) {
        console.log(`[onMessage] Closing tab ${sender.tab.id}`);
        await browser.tabs.remove(sender.tab.id);
      }
      break;
    }

    case OPEN_MANAGEMENT_PAGE: {
      console.log(`[onMessage] Received OPEN_MANAGEMENT_PAGE request`);
      // The system add-on no longer relies on the options page, so there is
      // no management page to open here.
      break;
    }

    // Popup is ready and is requesting the file list.
    case POPUP_READY:
      console.log(`[onMessage] Popup is ready. Sending file list.`);

      browser.runtime.sendMessage({
        type: FILE_LIST,
        files: uploadInfoQueue, // Send the entire queue
      });

      // Clear the queue now that we've sent it.
      uploadInfoQueue = [];
      break;

    // Popup reports that all uploads are complete.
    case ALL_UPLOADS_COMPLETE: {
      console.log(`[onMessage] Received message that files were uploaded.`);
      const { url } = message;

      message.results.forEach(({ originalId: id }) => {
        if (uploadPromiseMap.has(id)) {
          uploadPromiseMap.get(id).resolve({ aborted: false, url });
          uploadPromiseMap.delete(id);
        }
      });

      // We add the password hash (if it exists) to the database so it can be retrieved by the sharing links list
      const isPasswordProtected = !url.includes('#');

      try {
        if (!isPasswordProtected) {
          const [_url, hash] = url.split('share/')[1].split('#');
          await api.call(
            `sharing/${_url}/add-password`,
            {
              linkId: _url,
              password: hash,
            },
            'POST'
          );
        }
      } catch (error) {
        console.error(
          `[onMessage] Error handling ALL_UPLOADS_COMPLETE:`,
          error
        );
      }

      break;
    }

    // Popup reports that the user cancelled the entire process.
    case ALL_UPLOADS_ABORTED:
      console.log(`[onMessage] User aborted all uploads.`);
      popupBlocked = Boolean(message.blocked);
      rejectAllInQueue(new Error('User aborted the operation.'));
      break;

    // The popup's update screen cleared and its upload page is back.
    case CLIENT_GATE_UNBLOCKED:
      popupBlocked = false;
      break;
  }

  // Not returning a value or returning `true` causes this error to show:
  // Error: Promised response from onMessage listener went out of scope
  return new Promise((resolve) => {
    resolve(true);
  });
});

// Listen for when our popup window is closed.
browser.windows.onRemoved.addListener((windowId) => {
  if (windowId === popupWindowId) {
    console.log(`[onRemoved] Popup window closed.`);
    popupWindowId = null;
    popupBlocked = false;
    // If the window is closed before uploads complete, we consider it an abort.
    rejectAllInQueue(new Error('Popup window was closed prematurely.'));
  }
});

// Listen for upload abort.
browser.cloudFile.onFileUploadAbort.addListener((_, id) => {
  const uploadInfo = uploadPromiseMap.get(id);
  if (uploadInfo && uploadInfo.abortController) {
    console.log(`aborting upload:`);
    console.log(uploadInfo);
    // TODO: investigate whether it should also do the following:
    // uploadPromiseMap.get(id).reject(reason);
    // uploadPromiseMap.delete(id);
    uploadInfo.abortController.abort();
  }
});

/**
 * Add-On to Web — Step 1: Initiate an add-on-driven login.
 *
 * ┌─────────────────── Add-On to Web flow ───────────────────────────────┐
 * │ 1. add-on obtains a full OIDC token set from accounts.tb.pro      │
 * │    (e.g. via AccountHub.onAccountAdded).                          │
 * │ 2. triggerAddonLogin() stages the token set in                    │
 * │    browser.storage.local[PENDING_ADDON_TOKEN] and opens a new     │
 * │    browser tab pointing at BASE_URL/addon-auth.                   │
 * │ 3. The /addon-auth page loads and AddonAuthPage.vue calls         │
 * │    authenticateWithAddonToken() in the auth store.                │
 * │ 4. auth-store posts GET_PENDING_ADDON_TOKEN via window.postMessage.│
 * │ 5. token-bridge.js (content script) receives it and forwards it   │
 * │    to background via browser.runtime.sendMessage.                 │
 * │ 6. Background reads PENDING_ADDON_TOKEN from storage, sends       │
 * │    PENDING_ADDON_TOKEN_RESPONSE back to the tab, then cleans up.  │
 * │ 7. token-bridge.js relays the response to the page.               │
 * │ 8. auth-store reconstructs the User, hits POST auth/oidc/auth-    │
 * │    enticate, and marks the user as logged in.                     │
 * │ 9. AddonAuthPage posts SIGN_IN_COMPLETE → background closes the   │
 * │    tab, runs initCloudFile, and opens the options page.           │
 * └───────────────────────────────────────────────────────────────────┘
 *
 * @param tokenSet - OIDC token set received from accounts.tb.pro.
 * @param tokenSet.access_token - Access token for the account, if available.
 * @param tokenSet.expires_at - Token expiration timestamp, if available.
 * @param tokenSet.id_token - ID token for the account, if available.
 * @param tokenSet.refresh_token - Refresh token for the account.
 * @param tokenSet.scope - Token scope, if available.
 *   access_token and id_token are optional: when only a refresh_token is
 *   available (AccountHub case), auth-store will call signinSilent() to
 *   exchange it for a full token set before hitting the backend.
 */
export async function triggerAddonLogin(tokenSet: {
  refresh_token: string;
  access_token?: string;
  id_token?: string;
  expires_at?: number;
  scope?: string;
}) {
  await browser.storage.local.set({ [PENDING_ADDON_TOKEN]: tokenSet });
  await browser.tabs.create({ url: `${BASE_URL}/addon-auth` });
}

/**
 * Helper function to clean up pending uploads if something goes wrong.
 * Calls the reject() and abort() functions for each file id.
 * This is used for cleanup on errors or cancellations.
 * @param {Error} reason - The reason for the rejection.
 */
function rejectAllInQueue(reason: Error) {
  const remainingIds = Array.from(uploadPromiseMap.keys());
  if (remainingIds.length > 0) {
    console.log(
      `[rejectAllInQueue] Rejecting ${remainingIds.length} pending promises.`
    );
    remainingIds.forEach((id) => {
      uploadPromiseMap.get(id).abortController.abort();
      uploadPromiseMap.get(id).reject(reason);
      uploadPromiseMap.delete(id);
    });
  }
  // Also clear any remaining items in the queue.
  uploadInfoQueue = [];
}

async function createThundermailAccount(
  email: string,
  realname: string,
  hostname: string,
  displayName: string
) {
  try {
    const result = await browser.MailAccounts.createAccount(
      email,
      realname,
      hostname,
      displayName
    );

    if (result.success) {
      if (result.alreadyExists) {
        return {
          success: true,
          message: `Account already exists for ${email}`,
          alreadyExists: true,
        };
      } else {
        return {
          success: true,
          message: `Account created successfully for ${email}`,
          alreadyExists: false,
        };
      }
    } else {
      return {
        success: false,
        message: `Creation failed: ${result.error || 'Unknown error'}`,
      };
    }
  } catch (e) {
    return {
      success: false,
      message: `Creation failed with error: ${e.message}`,
    };
  }
}

async function addThundermailToken(
  token: string,
  email: string,
  hostname: string
) {
  console.log(`[addThundermailToken] Setting token for ${email}`);

  try {
    console.log(`[addThundermailToken] Calling setToken API`);
    const result = await browser.MailAccounts.setToken(token, email, hostname);

    if (result.success) {
      return {
        success: true,
        message: `Token saved successfully for ${email}`,
      };
    } else {
      return {
        success: false,
        message: `Saving token failed: ${result.error || 'Unknown error'}`,
      };
    }
  } catch (e) {
    console.log(`[addThundermailToken] Caught an error:`, e);
    return {
      success: false,
      message: `Saving token failed with error: ${e.message}`,
    };
  }
}

function initStorageWatcher() {
  browser.storage.onChanged.addListener(async (changes) => {
    if (changes[STORAGE_KEY_AUTH]) {
      if (changes[STORAGE_KEY_AUTH].newValue === undefined) {
        try {
          await browser.storage.local.remove(STORAGE_KEY_AUTH);
          browser.runtime.sendMessage({
            type: SIGN_OUT,
          });
        } catch {
          console.error(`Error during sign-out cleanup in background.js`);
        }
      }
      // Optionally, we can check if they've just logged in:
      // typeof changes[STORAGE_KEY_AUTH].newValue === 'object'
      // In which case, we could shift some logic from the onMessage handler
      // to this function.
    }
  });
}

// ==============================================
// Listen for accounts added via Thunderbird's Accounts Hub.
// When a Thundermail account is created through the Hub, the experiment API
// fires onAccountAdded with the OIDC token so we can log the add-on in
// automatically without requiring a second login through the web UI.
function initAccountHubListener() {
  // The experiment API may be unavailable in some builds/contexts. Degrade
  // gracefully (Accounts Hub auto-login is simply disabled) instead of
  // throwing -- this now runs before the cloud file gate in main(), so a
  // throw here would abort startup and skip that gate entirely.
  if (!browser.AccountHub?.onAccountAdded?.addListener) {
    console.warn(
      '[AccountHub] browser.AccountHub.onAccountAdded unavailable; ' +
        'Accounts Hub auto-login disabled.'
    );
    return;
  }

  browser.AccountHub.onAccountAdded.addListener(async ({ token, email }) => {
    console.log(
      `[AccountHub] onAccountAdded fired for ${email}. Logging in add-on.`
    );

    // Ensure the OAuth2 token is registered against the TB mail account.
    try {
      await addThundermailToken(token, email, THUNDERMAIL_HOST);
    } catch (e) {
      console.error('[AccountHub] Failed to store OIDC token:', e);
    }

    // Update the add-on menu to reflect the logged-in state.
    menuLoggedIn({ username: email });

    // Trigger Add-On to Web: stage the token in storage and open /addon-auth.
    // AccountHub provides a refresh token only; authenticateWithAddonToken
    // will exchange it for a full token set via signinSilent.
    try {
      await triggerAddonLogin({ refresh_token: token });
    } catch (e) {
      console.error('[AccountHub] Failed to trigger addon login:', e);
    }
  });
}

// ==============================================
// Broadcast Thunderbird telemetry pref changes to hosted Send pages (issue
// #952). The dashboard (send.js) runs as a web page without the
// browser.thundermailTelemetry experiment API, so it can't observe the pref itself. We
// watch it here and push changes through the token-bridge so telemetry can
// start/stop at runtime without a reload.
function initTelemetryListener() {
  // The experiment API may be unavailable in some builds/contexts. Degrade
  // gracefully (runtime pref-change broadcast is simply disabled) instead of
  // throwing and aborting the rest of background initialization.
  if (!browser.thundermailTelemetry?.onChanged?.addListener) {
    console.warn(
      '[Telemetry] browser.thundermailTelemetry.onChanged unavailable; ' +
        'runtime telemetry pref-change broadcast disabled.'
    );
    return;
  }

  browser.thundermailTelemetry.onChanged.addListener(async (enabled) => {
    // Only notify our own Send dashboard tabs — the token-bridge is injected on
    // <all_urls>, so broadcasting to every tab would leak the change to
    // unrelated web pages.
    const tabs = await browser.tabs.query({});
    tabs.forEach((tab) => {
      if (tab.id && tab.url?.startsWith(BASE_URL)) {
        browser.tabs
          .sendMessage(tab.id, {
            type: TELEMETRY_STATE_CHANGED,
            enabled,
          })
          .catch(() => {
            // Ignore tabs that can't receive messages.
          });
      }
    });
  });
}

(async function main() {
  // Not awaited: Sentry must never delay startup (#1278).
  void gateSentryOnTelemetry();
  await checkAndUninstallIfDeprecated();
  // These three only register listeners and don't depend on the login state.
  // They go before anything that awaits: the getLoginState() read below can
  // spend ~1.25s retrying while storage is slow to come up (see readStoredAuth
  // in menu.ts), and an Accounts Hub sign-in landing in that window must not
  // be missed.
  initStorageWatcher();
  initAccountHubListener();
  initTelemetryListener();
  // The menu is labelled once, so the locale has to be settled first. The
  // bundles are files inside the extension, so this is a local read, and a
  // failure leaves the en-US bundle in place.
  await setLocale(requestedLocales('thunderbird')).catch((error) => {
    console.warn('Could not load the UI language, using en-US:', error);
  });
  initMenu();
  // Decide what to do with the Send cloudfile setup. cloudFileStartupAction()
  // carries the full rationale (Bug 2036665, Bug 2064203 comment 4).
  const loginState = await getLoginState();
  switch (cloudFileStartupAction(loginState)) {
    case 'register':
      initCloudFile();
      break;
    case 'unregister':
      // The manifest `cloud_file` key re-registers the Send provider on every
      // startup, so a signed-out profile must actively unregister it here;
      // initCloudFile() re-registers it on sign-in.
      try {
        await browser.CloudFileAccounts.unregisterProvider();
      } catch (error) {
        console.warn('Error unregistering cloud file provider:', error);
      }
      break;
    case 'leave-as-is':
      // Storage could not be read, so we do not know whether anyone is signed
      // in. Registering or unregistering on a guess is what took Send away from
      // signed-in users during a Thunderbird storage failure (Bug 2064203
      // comment 4), so leave the cloud file setup exactly as Thunderbird left it.
      console.warn(
        'Login state unknown (storage unavailable) — leaving the Send cloud ' +
          'file provider registration untouched.'
      );
      break;
  }
})().catch((error) => {
  console.error('Error initializing background.js', error);
});
