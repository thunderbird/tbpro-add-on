import {
  goToSubscribe,
  listenForSubscriptionRequired,
  resetSubscribeRedirect,
  subscribeUrl,
} from '@send-frontend/lib/subscriptionRequired';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

describe('subscribeUrl', () => {
  it('appends /subscribe to the Accounts origin', () => {
    expect(subscribeUrl('https://accounts.tb.pro')).toBe(
      'https://accounts.tb.pro/subscribe'
    );
  });

  it('tolerates a trailing slash', () => {
    expect(subscribeUrl('https://accounts.tb.pro/')).toBe(
      'https://accounts.tb.pro/subscribe'
    );
  });
});

describe('goToSubscribe', () => {
  const assign = vi.fn();
  const createTab = vi.fn(async () => ({}));

  function stubLocation(protocol: string) {
    vi.stubGlobal('window', { location: { protocol, assign } });
  }

  beforeEach(() => {
    resetSubscribeRedirect();
    vi.stubGlobal('browser', { tabs: { create: createTab } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('navigates the web app to the subscribe page', async () => {
    stubLocation('https:');

    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(true);

    expect(assign).toHaveBeenCalledWith('https://accounts.tb.pro/subscribe');
    expect(createTab).not.toHaveBeenCalled();
  });

  it('opens a tab from an add-on page instead of navigating it', async () => {
    stubLocation('moz-extension:');

    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(true);

    expect(createTab).toHaveBeenCalledWith({
      url: 'https://accounts.tb.pro/subscribe',
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it('redirects once however many requests are refused', async () => {
    stubLocation('https:');

    await goToSubscribe('https://accounts.tb.pro');
    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(false);

    expect(assign).toHaveBeenCalledTimes(1);
  });

  it('lets a later refusal retry when the tab could not be opened', async () => {
    stubLocation('moz-extension:');
    createTab.mockRejectedValueOnce(new Error('no window'));

    await expect(goToSubscribe('https://accounts.tb.pro')).rejects.toThrow(
      'no window'
    );
    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(true);

    expect(createTab).toHaveBeenCalledTimes(2);
  });

  it('opens a new tab for a later refusal once the first tab is closed', async () => {
    stubLocation('moz-extension:');
    const removedListeners = new Set<(tabId: number) => void>();
    vi.stubGlobal('browser', {
      tabs: {
        create: createTab,
        onRemoved: {
          addListener: (fn: (tabId: number) => void) =>
            removedListeners.add(fn),
          removeListener: (fn: (tabId: number) => void) =>
            removedListeners.delete(fn),
        },
      },
    });
    createTab.mockResolvedValueOnce({ id: 7 }).mockResolvedValueOnce({ id: 9 });

    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(true);
    // Still open: simultaneous and later refusals are grouped.
    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(false);

    // Another tab closing changes nothing.
    removedListeners.forEach((fn) => fn(8));
    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(false);

    removedListeners.forEach((fn) => fn(7));
    expect(removedListeners.size).toBe(0);
    expect(await goToSubscribe('https://accounts.tb.pro')).toBe(true);

    expect(createTab).toHaveBeenCalledTimes(2);
  });

  it('does nothing without an Accounts URL', async () => {
    stubLocation('https:');

    expect(await goToSubscribe('')).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('listenForSubscriptionRequired', () => {
  const assign = vi.fn();
  let listeners: Array<() => void>;

  beforeEach(() => {
    resetSubscribeRedirect();
    listeners = [];
    vi.stubGlobal('window', {
      location: { protocol: 'https:', assign },
      addEventListener: (type: string, fn: () => void) => {
        if (type === 'tbpro:subscription-required') {
          listeners.push(fn);
        }
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('sends the user to Accounts when the event fires', () => {
    listenForSubscriptionRequired('https://accounts.tb.pro');

    listeners.forEach((fn) => fn());

    expect(assign).toHaveBeenCalledWith('https://accounts.tb.pro/subscribe');
  });

  it('installs one listener per window however often it is called', () => {
    listenForSubscriptionRequired('https://accounts.tb.pro');
    listenForSubscriptionRequired('https://accounts.tb.pro');

    expect(listeners).toHaveLength(1);
  });
});
