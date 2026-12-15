/**
 * Where a signed-in user without an active subscription is sent. The backend
 * refuses such a user on every authenticated request and flags the response
 * with `x-subscription-required` (thunderbird-accounts#1443); Accounts is the
 * only place the subscription can be started or repaired.
 */
export function subscribeUrl(accountsUrl: string): string {
  return `${accountsUrl.replace(/\/+$/, '')}/subscribe`;
}

// One page load redirects at most once, however many requests are refused.
let redirectStarted = false;

/**
 * Send the user to the Accounts subscribe page: a top-level navigation in the
 * web app, a new tab from an add-on page (navigating a moz-extension:// popup
 * to a web page would strand it).
 *
 * @returns `true` if this call started the redirect.
 */
export async function goToSubscribe(accountsUrl: string): Promise<boolean> {
  if (redirectStarted || !accountsUrl) {
    return false;
  }
  redirectStarted = true;

  const url = subscribeUrl(accountsUrl);
  if (window.location.protocol === 'moz-extension:') {
    await browser.tabs.create({ url });
  } else {
    window.location.assign(url);
  }
  return true;
}

/** Test hook: forget that a redirect was started. */
export function resetSubscribeRedirect() {
  redirectStarted = false;
}
