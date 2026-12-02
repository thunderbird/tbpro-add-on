// Sentry loaded on first use, so code shared with the add-on background page
// keeps the SDK out of that page's startup graph (Bug 2099513).
type Sentry = typeof import('@sentry/vue');

const load = (): Promise<Sentry> => import('@sentry/vue');

export function captureException(
  ...args: Parameters<Sentry['captureException']>
) {
  void load()
    .then((s) => s.captureException(...args))
    .catch(() => {});
}

export function captureMessage(...args: Parameters<Sentry['captureMessage']>) {
  void load()
    .then((s) => s.captureMessage(...args))
    .catch(() => {});
}
