import type { initSentry } from '@send-frontend/lib/sentry';

type App = Parameters<typeof initSentry>[0];

// The SDK is loaded only once telemetry allows it, so it stays out of the
// background page's startup graph (Bug 2099513). One promise keeps the calls
// in order.
let sentry: Promise<typeof import('@send-frontend/lib/sentry')> | undefined;
const loadSentry = () => (sentry ??= import('@send-frontend/lib/sentry'));

/**
 * Runs Sentry only while Thunderbird telemetry is enabled, starting/stopping it
 * on pref changes (#1330). Fails closed: a missing or throwing telemetry API
 * leaves Sentry off. Never throws.
 */
export async function gateSentryOnTelemetry(app?: App): Promise<void> {
  const api =
    typeof browser === 'undefined' ? undefined : browser.thundermailTelemetry;
  if (!api?.isTelemetryEnabled) {
    return;
  }

  // A change event that lands while the initial read is in flight is newer
  // than the read's result, so it wins.
  let changed = false;
  try {
    api.onChanged?.addListener((enabled) => {
      changed = true;
      loadSentry()
        .then((m) => (enabled ? m.initSentry(app) : void m.closeSentry()))
        .catch((error) => console.warn('[Sentry] Could not load.', error));
    });
    const enabled = await api.isTelemetryEnabled();
    if (enabled === true && !changed) {
      (await loadSentry()).initSentry(app);
    }
  } catch (error) {
    console.warn(
      '[Sentry] Telemetry state unavailable; Sentry stays off.',
      error
    );
  }
}
