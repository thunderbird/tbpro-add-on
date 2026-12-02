/// <reference types="thunderbird-webext-browser" />
// On the first start after a Thunderbird update, Gecko waits for this page's
// DOMContentLoaded and cannot abort that wait at quit (Bug 1543354, Bug 2099513).
// So this entry only registers listeners, synchronously, and loads the app
// afterwards; events that arrive first wait for it. No static app imports here.
import type * as BackgroundApp from './background-app';

type App = typeof BackgroundApp;
type HandlerName = {
  [K in keyof App]: App[K] extends (...args: never[]) => unknown ? K : never;
}[keyof App];

const startedAt = performance.now();
// Captured before the app's logger wraps console and hides info-level output.
const mark = console.info.bind(console);
let app: App | undefined;

// Listener signatures vary per event; each forwarder takes the event's args.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function forward(name: HandlerName): (...args: any[]) => any {
  return (...args: unknown[]) => {
    const call = (loaded: App) =>
      (loaded[name] as (...a: unknown[]) => unknown)(...args);
    return app ? call(app) : appReady.then(call);
  };
}

browser.webRequest.onBeforeSendHeaders.addListener(
  forward('onBeforeSendHeaders'),
  { urls: ['https://*.backblazeb2.com/*'] },
  ['blocking', 'requestHeaders']
);
browser.cloudFile.onFileUpload.addListener(forward('onFileUpload'));
browser.cloudFile.onFileUploadAbort.addListener(forward('onFileUploadAbort'));
browser.runtime.onMessage.addListener(forward('onMessage'));
browser.runtime.onInstalled.addListener(forward('onInstalled'));
browser.windows.onRemoved.addListener(forward('onWindowRemoved'));
browser.storage.onChanged.addListener(forward('onStorageChanged'));

// Experiment APIs can be missing in some builds; degrade instead of throwing.
if (browser.AccountHub?.onAccountAdded?.addListener) {
  browser.AccountHub.onAccountAdded.addListener(forward('onAccountAdded'));
} else {
  console.warn(
    '[AccountHub] browser.AccountHub.onAccountAdded unavailable; ' +
      'Accounts Hub auto-login disabled.'
  );
}
if (browser.thundermailTelemetry?.onChanged?.addListener) {
  browser.thundermailTelemetry.onChanged.addListener(
    forward('onTelemetryChanged')
  );
} else {
  console.warn(
    '[Telemetry] browser.thundermailTelemetry.onChanged unavailable; ' +
      'runtime telemetry pref-change broadcast disabled.'
  );
}

const elapsed = () => `${Math.round(performance.now() - startedAt)} ms`;

export const appReady: Promise<App> = import('./background-app');

// Registered before any event can arrive, so main() starts ahead of the
// handlers queued on appReady.
appReady.then(
  (loaded) => {
    app = loaded;
    mark(`[background] app loaded after ${elapsed()}`);
    loaded.main().catch((error) => {
      console.error('Error initializing background.js', error);
    });
  },
  (error) => {
    console.error('[background] Could not load the background app', error);
  }
);

mark(`[background] listeners registered in ${elapsed()}`);
