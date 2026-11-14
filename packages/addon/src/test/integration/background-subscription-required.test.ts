/**
 * A request made by the background script can be refused for lack of an active
 * subscription. The app router is not loaded here, so the background script
 * itself must send the user to the Accounts subscribe page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type FakeHost } from './fakeThunderbirdHost';
import { setupHost, stubContext, teardownHost } from './testHelpers';

const subscription = vi.hoisted(() => ({
  listenForSubscriptionRequired: vi.fn(),
}));
vi.mock('@send-frontend/lib/subscriptionRequired', () => subscription);

describe('Background: subscription-required refusal', () => {
  let host: FakeHost;

  beforeEach(() => {
    host = setupHost();
    vi.clearAllMocks();
  });

  afterEach(() => {
    teardownHost();
  });

  it('listens for refusals so it can open the Accounts subscribe page', async () => {
    stubContext(host);
    await import('../../background');
    const { ACCOUNTS_URL } =
      await import('@send-frontend/apps/common/constants');

    expect(subscription.listenForSubscriptionRequired).toHaveBeenCalledWith(
      ACCOUNTS_URL
    );
  });
});
