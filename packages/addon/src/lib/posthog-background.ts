// Stands in for send-frontend's plugins/posthog in the background build only
// (vite.config.background.js). PostHog is never initialised in the background
// page, so the real client only logged "uninitialized" there; this keeps
// ~430 KB out of the background bundle (Bug 2099513).
// Every method is a no-op, so a new call site can't throw here.
const inert = new Proxy({}, { get: () => () => {} });

export function setPosthogConsent() {}

export default { install() {}, rest: inert };
