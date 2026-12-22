/**
 * Where a signed-in user without an active subscription is sent. The backend
 * refuses such a user on every authenticated request and flags the response
 * with `x-subscription-required` (thunderbird-accounts#1443); Accounts is the
 * only place the subscription can be started or repaired.
 */
export function subscribeUrl(accountsUrl: string): string {
  // Trim trailing slashes without a regular expression.
  let end = accountsUrl.length;
  while (end > 0 && accountsUrl[end - 1] === '/') {
    end--;
  }
  return `${accountsUrl.slice(0, end)}/subscribe`;
}

// A page redirects at most once at a time, however many requests are refused.
// The web app navigates away, so that is once per page load. An add-on page
// stays loaded (the background script for the whole session), so there the
// latch is released when the tab it opened is closed.
let redirectStarted = false;

function releaseWhenTabCloses(tabId: number | undefined) {
  if (tabId === undefined) {
    return;
  }
  const onRemoved = (removedTabId: number) => {
    if (removedTabId !== tabId) {
      return;
    }
    browser.tabs.onRemoved.removeListener(onRemoved);
    redirectStarted = false;
  };
  browser.tabs.onRemoved.addListener(onRemoved);
}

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
  try {
    if (window.location.protocol === 'moz-extension:') {
      const tab = await browser.tabs.create({ url });
      releaseWhenTabCloses(tab?.id);
    } else {
      window.location.assign(url);
    }
  } catch (error) {
    // Nothing opened, so let the next refused request try again.
    redirectStarted = false;
    throw error;
  }
  return true;
}

let listening = false;

/**
 * Answer the auth store's `tbpro:subscription-required` event by sending the
 * user to Accounts. Every context that makes authenticated requests calls
 * this once: the web app and the add-on pages through `setupApp`, and the
 * add-on background script directly. The event stays inside one window, so
 * each context needs its own listener.
 */
export function listenForSubscriptionRequired(accountsUrl: string) {
  if (listening || typeof window === 'undefined') {
    return;
  }
  listening = true;
  window.addEventListener('tbpro:subscription-required', () => {
    goToSubscribe(accountsUrl).catch((error) => {
      console.error('Could not open the subscribe page:', error);
    });
  });
}

/** Test hook: forget that a redirect was started and a listener installed. */
export function resetSubscribeRedirect() {
  redirectStarted = false;
  listening = false;
}
