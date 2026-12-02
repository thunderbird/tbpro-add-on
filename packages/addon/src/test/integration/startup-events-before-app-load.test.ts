/**
 * Bug 2099513: background-entry.ts registers its listeners before the app
 * chunk loads. Events that arrive in that window must wait for the app, and
 * their replies must still reach the caller.
 */
import { BASE_URL } from '@send-frontend/apps/common/constants';
import {
  GET_TELEMETRY_STATE,
  TELEMETRY_STATE_RESPONSE,
} from '@send-frontend/lib/const';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveNextWindowCreate, type FakeHost } from './fakeThunderbirdHost';
import {
  createDeferred,
  setupHost,
  stubContext,
  teardownHost,
} from './testHelpers';

describe('events that arrive before the background app has loaded', () => {
  let host: FakeHost;
  let release: () => void;

  beforeEach(() => {
    host = setupHost({ fakeTimers: true });
    const gate = createDeferred<void>();
    release = () => gate.resolve();
    vi.doMock('../../background-app', async (importOriginal) => {
      await gate.promise;
      return importOriginal();
    });
  });

  afterEach(() => {
    vi.doUnmock('../../background-app');
    teardownHost({ fakeTimers: true });
  });

  it('answers a runtime.onMessage that arrived first', async () => {
    const bg = stubContext(host);
    bg.browser.thundermailTelemetry.isTelemetryEnabled.mockResolvedValue(true);
    const { appReady } = await import('../../background-entry');

    let reply: unknown;
    const [pending] = bg.onMessageListeners.map((fn) =>
      fn({ type: GET_TELEMETRY_STATE }, { tab: { id: 1, url: `${BASE_URL}/` } })
    );
    void Promise.resolve(pending).then((r) => (reply = r));
    await vi.advanceTimersByTimeAsync(0);
    expect(reply).toBeUndefined();

    release();
    await appReady;
    await vi.waitFor(() =>
      expect(reply).toEqual({ type: TELEMETRY_STATE_RESPONSE, enabled: true })
    );
  });

  it('settles a cloudFile upload that arrived first', async () => {
    const bg = stubContext(host);
    const { appReady } = await import('../../background-entry');

    const upload = bg.triggerFileUpload({
      id: 3,
      name: 'early.txt',
      data: new Blob(['x']),
    });

    release();
    await appReady;
    await vi.advanceTimersByTimeAsync(250);
    resolveNextWindowCreate(host);
    await vi.advanceTimersByTimeAsync(0);
    await bg.deliverMessage({ type: 'POPUP_READY' });
    await bg.deliverMessage({
      type: 'ALL_UPLOADS_COMPLETE',
      url: 'https://send.example/share/abc',
      results: [{ originalId: 3 }],
    });

    await expect(upload).resolves.toEqual({
      aborted: false,
      url: 'https://send.example/share/abc',
    });
  });
});
