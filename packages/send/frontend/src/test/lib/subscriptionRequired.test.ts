import {
  goToSubscribe,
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

  it('does nothing without an Accounts URL', async () => {
    stubLocation('https:');

    expect(await goToSubscribe('')).toBe(false);
    expect(assign).not.toHaveBeenCalled();
  });
});
