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
import CompatibilityBanner from './CompatibilityBanner.vue';

const { query, config } = vi.hoisted(() => ({
  query: { data: null as unknown },
  config: { isProd: true, isThunderbirdHost: false },
}));

vi.mock('@send-frontend/lib/trpc', () => ({
  trpc: { settings: { query: vi.fn() } },
}));
vi.mock('@tanstack/vue-query', () => ({
  useQuery: () => ({ data: ref(query.data), error: ref(null) }),
}));
vi.mock('../send/stores/config-store', () => ({
  useConfigStore: () => config,
}));
vi.mock('@vueuse/core', () => ({ usePreferredDark: () => ref(false) }));

function gate(
  action: string,
  message: unknown = null,
  title: unknown = 'Server title'
) {
  return { clientGate: { action, minVersion: '9.9.9', title, message } };
}

describe('CompatibilityBanner', () => {
  beforeEach(() => {
    query.data = null;
    config.isProd = true;
    config.isThunderbirdHost = false;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders nothing while settings are loading', () => {
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find('header').exists()).toBe(false);
  });

  it('keeps an empty live region mounted so the notice can be announced', () => {
    const wrapper = mount(CompatibilityBanner);
    const region = wrapper.find(getByTestId('prompt-update-announcement'));
    expect(region.exists()).toBe(true);
    expect(region.attributes('aria-live')).toBe('polite');
    expect(region.text()).toBe('');
  });

  it('announces the update notice through the live region after mounting', async () => {
    vi.useFakeTimers();
    query.data = gate('banner', 'Server message');
    const wrapper = mount(CompatibilityBanner);
    const region = () =>
      wrapper.find(getByTestId('prompt-update-announcement'));
    // Already known at mount (after the boundary's loader): the region must
    // exist empty first, or screen readers skip the notice.
    expect(region().text()).toBe('');

    await vi.advanceTimersByTimeAsync(100);
    expect(region().text()).toBe('Update available. Server message');
    expect(
      wrapper.find(getByTestId('prompt-update-banner')).attributes('aria-live')
    ).toBeUndefined();
  });

  it.each(['none', 'block'])('renders nothing for %s', (action) => {
    query.data = gate(action);
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('prompt-update-banner')).exists()).toBe(
      false
    );
  });

  it('shows the update notice for banner with default copy', () => {
    query.data = gate('banner');
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('prompt-update-message')).text()).toBe(
      'A new version of Send is available. Reload the page to get it.'
    );
  });

  it('uses add-on copy inside Thunderbird', () => {
    config.isThunderbirdHost = true;
    query.data = gate('banner');
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('prompt-update-message')).text()).toContain(
      'Update Thunderbird and its add-ons'
    );
  });

  it.each([false, true])(
    'shows the server message, not bold (Thunderbird host: %s)',
    (isThunderbirdHost) => {
      config.isThunderbirdHost = isThunderbirdHost;
      query.data = gate('banner', 'Version 3 is out.');
      const wrapper = mount(CompatibilityBanner);
      const message = wrapper.find(getByTestId('prompt-update-message'));
      expect(message.text()).toBe('Version 3 is out.');
      expect(message.classes()).not.toContain('emphasis');
    }
  );

  it('falls back to the default copy for a non-string message', () => {
    query.data = gate('banner', ['Version 3 is out.']);
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('prompt-update-message')).text()).toBe(
      'A new version of Send is available. Reload the page to get it.'
    );
  });

  it('can be dismissed', async () => {
    query.data = gate('banner');
    const wrapper = mount(CompatibilityBanner);
    await wrapper.find(getByTestId('prompt-update-close')).trigger('click');
    expect(wrapper.find(getByTestId('prompt-update-banner')).exists()).toBe(
      false
    );
  });

  it('shows the testing banner outside production', () => {
    config.isProd = false;
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('testing-banner')).exists()).toBe(true);
  });

  it('dismisses the testing banner without hiding an update notice', async () => {
    config.isProd = false;
    query.data = gate('banner');
    const wrapper = mount(CompatibilityBanner);

    await wrapper
      .find(`${getByTestId('testing-banner')} ${getByTestId('close-button')}`)
      .trigger('click');

    expect(wrapper.find(getByTestId('testing-banner')).exists()).toBe(false);
    expect(wrapper.find(getByTestId('prompt-update-banner')).exists()).toBe(
      true
    );
  });

  it('renders the banners in German', async () => {
    resetL10n();
    onTestFinished(resetL10n);
    config.isProd = false;
    query.data = gate('banner', null);
    const wrapper = mount(CompatibilityBanner);
    expect(wrapper.find(getByTestId('testing-banner')).text()).toContain(
      'You are using a testing version of Thunderbird Send.'
    );
    await setLocale(['de']);
    await nextTick();
    expect(wrapper.find(getByTestId('testing-banner')).text()).toContain(
      'Sie verwenden eine Testversion von Thunderbird Send.'
    );
    expect(wrapper.find(getByTestId('prompt-update-message')).text()).toBe(
      'Eine neue Version von Send ist verfügbar. Laden Sie die Seite neu, um sie zu erhalten.'
    );
  });
});
