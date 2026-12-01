import { resetL10n, setLocale } from '@send-frontend/l10n';
import { getByTestId } from '@send-frontend/lib/testUtils';
import { mount } from '@vue/test-utils';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';
import { nextTick, ref } from 'vue';
import CompatibilityBoundary from './CompatibilityBoundary.vue';

const { query, settingsQuery, config, prefersDark, captureException } =
  vi.hoisted(() => ({
    query: { data: null, error: null, pending: false } as {
      data: unknown;
      error: unknown;
      pending: boolean;
      options?: { queryFn: () => Promise<unknown> };
      dataRef?: { value: unknown };
      pendingRef?: { value: boolean };
    },
    captureException: vi.fn(),
    settingsQuery: vi.fn(),
    config: { isThunderbirdHost: false, isDev: false },
    prefersDark: { value: false },
  }));

vi.mock('@send-frontend/lib/trpc', () => ({
  trpc: { settings: { query: settingsQuery } },
}));
vi.mock('@tanstack/vue-query', () => ({
  useQuery: vi.fn((options) => {
    query.options = options;
    query.dataRef = ref(query.data);
    query.pendingRef = ref(query.pending);
    return {
      data: query.dataRef,
      error: ref(query.error),
      isPending: query.pendingRef,
    };
  }),
}));
vi.mock('@sentry/vue', () => ({ captureException }));
vi.mock('../send/stores/config-store', () => ({
  useConfigStore: () => config,
}));
vi.mock('@vueuse/core', () => ({
  usePreferredDark: () => ref(prefersDark.value),
}));

const stubs = { PrimaryButton: { template: '<button><slot /></button>' } };
const SLOT = '<div data-testid="app-content">App</div>';

function gate(
  action: string,
  minVersion: string | null = '9.9.9',
  message: string | null = null,
  title: string | null = null
) {
  return { clientGate: { action, minVersion, title, message } };
}

function mountBoundary() {
  return mount(CompatibilityBoundary, {
    slots: { default: SLOT },
    global: { stubs },
  });
}

describe('CompatibilityBoundary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    query.data = null;
    query.error = null;
    query.pending = false;
    config.isThunderbirdHost = false;
    config.isDev = false;
    prefersDark.value = false;
  });

  it.each([
    [false, 'browser'],
    [true, 'thunderbird'],
  ])(
    'asks the server with this build’s version, app name and runtime (Thunderbird host: %s)',
    async (isThunderbirdHost, runtime) => {
      config.isThunderbirdHost = isThunderbirdHost;
      mountBoundary();
      await query.options?.queryFn();
      expect(settingsQuery).toHaveBeenCalledWith({
        version: __APP_VERSION__,
        appName: __APP_NAME__,
        runtime,
      });
    }
  );

  it('holds the app back until the first settings response', () => {
    query.pending = true;
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('client-gate-loading')).exists()).toBe(
      true
    );
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(false);
    expect(wrapper.find(getByTestId('force-update-banner')).exists()).toBe(
      false
    );
    expect(wrapper.emitted('blocked')).toBeUndefined();
  });

  describe('a stalled first response', () => {
    beforeEach(() => {
      vi.useFakeTimers();
      query.pending = true;
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('renders the app after 5 seconds', async () => {
      const wrapper = mountBoundary();
      await vi.advanceTimersByTimeAsync(4999);
      expect(wrapper.find(getByTestId('app-content')).exists()).toBe(false);

      await vi.advanceTimersByTimeAsync(1);
      expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
      expect(wrapper.find(getByTestId('client-gate-loading')).exists()).toBe(
        false
      );
      expect(wrapper.emitted('blocked')).toBeUndefined();
    });

    it('still blocks when the response arrives late', async () => {
      const wrapper = mountBoundary();
      await vi.advanceTimersByTimeAsync(5000);

      query.dataRef!.value = gate('block');
      query.pendingRef!.value = false;
      await nextTick();
      expect(wrapper.find(getByTestId('force-update-banner')).exists()).toBe(
        true
      );
      expect(wrapper.emitted('blocked')).toHaveLength(1);
    });
  });

  it('renders the app and reports to Sentry when settings fail', async () => {
    query.error = new Error('500 from settings');
    const wrapper = mountBoundary();
    await nextTick();
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    expect(wrapper.find(getByTestId('error')).exists()).toBe(false);
    expect(captureException).toHaveBeenCalledWith(
      query.error,
      expect.objectContaining({ tags: { feature: 'client-gate' } })
    );
  });

  it('adds the local certificate hint in development without reporting it', async () => {
    config.isDev = true;
    query.error = new Error('Failed to fetch');
    const wrapper = mountBoundary();
    await nextTick();
    expect(wrapper.find(getByTestId('error')).exists()).toBe(true);
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    expect(captureException).not.toHaveBeenCalled();
  });

  it('renders the app when a refetch fails over a cached block', () => {
    query.data = gate('block');
    query.error = new Error('Failed to fetch');
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    expect(wrapper.emitted('blocked')).toBeUndefined();
  });

  it('renders the app for an old server without clientGate', () => {
    query.data = { compatibility: { result: 'FORCE_UPDATE' } };
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
  });

  it.each([
    ['an action this build does not know', gate('interstitial')],
    ['a malformed clientGate', { clientGate: 'block' }],
  ])('renders the app for %s', (_, data) => {
    query.data = data;
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    expect(wrapper.emitted('blocked')).toBeUndefined();
  });

  it.each(['none', 'banner'])('renders the app for %s', (action) => {
    query.data = gate(action);
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    expect(wrapper.find(getByTestId('force-update-banner')).exists()).toBe(
      false
    );
  });

  describe('block', () => {
    beforeEach(() => {
      query.data = gate('block');
    });

    it('emits blocked so the host can release pending work', () => {
      const wrapper = mountBoundary();
      expect(wrapper.emitted('blocked')).toHaveLength(1);
      expect(wrapper.emitted('unblocked')).toBeUndefined();
    });

    it('emits unblocked when a refetch clears the block', async () => {
      const wrapper = mountBoundary();
      query.dataRef!.value = gate('none');
      await nextTick();
      expect(wrapper.emitted('unblocked')).toHaveLength(1);
      expect(wrapper.find(getByTestId('app-content')).exists()).toBe(true);
    });

    it('replaces the app with the browser update screen', () => {
      const wrapper = mountBoundary();
      const block = wrapper.find(getByTestId('force-update-banner'));

      expect(wrapper.find(getByTestId('app-content')).exists()).toBe(false);
      expect(block.text()).toContain('Reload to continue using Send');
      expect(block.text()).toContain(
        `You are using version ${__APP_VERSION__}; version 9.9.9 or newer is required.`
      );
      expect(
        wrapper.find(getByTestId('client-gate-how-to-update')).exists()
      ).toBe(false);
      expect(wrapper.findComponent({ name: 'FeedbackBox' }).exists()).toBe(
        true
      );
      // The build version changes every release; keep the snapshot stable.
      expect(
        block.html().replaceAll(__APP_VERSION__, '<client-version>')
      ).toMatchSnapshot();
    });

    it('reloads the page from the web screen', async () => {
      const reload = vi.fn();
      vi.spyOn(window, 'location', 'get').mockReturnValue({
        ...window.location,
        reload,
      });
      const wrapper = mountBoundary();
      await wrapper.find(getByTestId('refresh-button')).trigger('click');
      expect(reload).toHaveBeenCalled();
      vi.restoreAllMocks();
    });

    it('shows the Thunderbird screen without a version line', () => {
      config.isThunderbirdHost = true;
      const wrapper = mountBoundary();
      const block = wrapper.find(getByTestId('force-update-banner'));

      expect(block.find(getByTestId('client-gate-versions')).exists()).toBe(
        false
      );
      expect(block.text()).not.toContain('You are using version');
      expect(block.find(getByTestId('refresh-button')).exists()).toBe(false);
      expect(
        block.find(getByTestId('client-gate-how-to-update')).exists()
      ).toBe(true);
      expect(wrapper.findComponent({ name: 'FeedbackBox' }).exists()).toBe(
        true
      );
      expect(
        block.html().replaceAll(__APP_VERSION__, '<client-version>')
      ).toMatchSnapshot();
    });

    it.each([false, true])(
      'renders the message bold (Thunderbird host: %s)',
      (isThunderbirdHost) => {
        config.isThunderbirdHost = isThunderbirdHost;
        const wrapper = mountBoundary();
        expect(
          wrapper.find(getByTestId('client-gate-message')).classes()
        ).toContain('emphasis');
      }
    );

    it('shows Thunderbird update instructions on demand', async () => {
      config.isThunderbirdHost = true;
      const wrapper = mountBoundary();

      expect(wrapper.text()).toContain(
        'Update Thunderbird to continue using Send'
      );
      expect(wrapper.find(getByTestId('refresh-button')).exists()).toBe(false);
      expect(
        wrapper.find(getByTestId('client-gate-instructions')).exists()
      ).toBe(false);

      await wrapper
        .find(getByTestId('client-gate-how-to-update'))
        .trigger('click');
      expect(
        wrapper.find(getByTestId('client-gate-instructions')).exists()
      ).toBe(true);
    });

    it.each([false, true])(
      'shows the server title and message instead of the default copy (Thunderbird host: %s)',
      (isThunderbirdHost) => {
        config.isThunderbirdHost = isThunderbirdHost;
        query.data = gate('block', '9.9.9', 'Please update today.', 'Stop');
        const wrapper = mountBoundary();
        expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
          'Stop'
        );
        expect(wrapper.find(getByTestId('client-gate-message')).text()).toBe(
          'Please update today.'
        );
      }
    );

    it('shows the default add-on title and message without server text', () => {
      config.isThunderbirdHost = true;
      const wrapper = mountBoundary();
      expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
        'Update Thunderbird to continue using Send'
      );
      expect(wrapper.find(getByTestId('client-gate-message')).text()).toBe(
        'This version of the Send add-on is no longer supported.'
      );
    });

    it('renders server text as text, not HTML', () => {
      query.data = gate('block', '9.9.9', '<b>x</b>', '<i>y</i>');
      const wrapper = mountBoundary();
      expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
        '<i>y</i>'
      );
      expect(wrapper.find('b').exists()).toBe(false);
    });

    it('falls back to the default copy for a non-string title or message', () => {
      query.data = {
        clientGate: { action: 'block', title: 42, message: { a: 1 } },
      };
      const wrapper = mountBoundary();
      expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
        'Reload to continue using Send'
      );
      expect(wrapper.find(getByTestId('client-gate-message')).text()).toContain(
        'This version of Send is out of date.'
      );
      expect(wrapper.find(getByTestId('client-gate-versions')).text()).toBe(
        `You are using version ${__APP_VERSION__}.`
      );
    });

    it('omits the required version when the server sends none', () => {
      query.data = gate('block', null);
      const wrapper = mountBoundary();
      expect(wrapper.find(getByTestId('client-gate-versions')).text()).toBe(
        `You are using version ${__APP_VERSION__}.`
      );
    });

    it('follows the dark-mode preference like the nav bar', () => {
      prefersDark.value = true;
      const wrapper = mountBoundary();
      expect(
        wrapper.find(getByTestId('force-update-banner')).classes()
      ).toContain('dark');
    });
  });

  it('renders the update screen in German', async () => {
    resetL10n();
    onTestFinished(resetL10n);
    config.isThunderbirdHost = true;
    query.data = gate('block');
    const wrapper = mountBoundary();
    expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
      'Update Thunderbird to continue using Send'
    );
    await setLocale(['de']);
    await nextTick();
    expect(wrapper.find(getByTestId('client-gate-title')).text()).toBe(
      'Aktualisieren Sie Thunderbird, um Send weiter zu verwenden'
    );
    expect(wrapper.find(getByTestId('client-gate-how-to-update')).text()).toBe(
      'So aktualisieren Sie'
    );
  });
});
