// German render check for the shared pieces migrated in #1088 batch 4: logo,
// sign-in banner, loading text, close button, share-page empty state.
import { resetL10n, setLocale } from '@send-frontend/l10n';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

vi.mock('vue-final-modal', () => ({
  VueFinalModal: { template: '<div><slot /></div>' },
  useModal: () => ({ open: vi.fn(), close: vi.fn() }),
  useModalSlot: (slot: unknown) => slot,
}));
vi.mock('@send-frontend/apps/send/stores/folder-store', () => ({
  default: () => ({}),
}));
vi.mock('@send-frontend/apps/send/stores/status-store', () => ({
  useStatusStore: () => ({ progress: {} }),
}));
vi.mock('@send-frontend/stores', () => ({
  useApiStore: () => ({ api: {} }),
  useKeychainStore: () => ({ keychain: {} }),
}));
vi.mock('../stores/config-store', () => ({
  useConfigStore: () => ({ isProd: true }),
}));

import TBBanner from '../../common/TBBanner.vue';
import DownloadModal from '../../common/modals/DownloadModal.vue';
import AuthLoader from './AuthLoader.vue';
import FolderTree from './FolderTree.vue';
import SendLogo from './SendLogo.vue';

async function toGerman() {
  await setLocale(['de']);
  await nextTick();
}

describe('shared strings', () => {
  enableAutoUnmount(afterEach);
  beforeEach(() => resetL10n());

  it('AuthLoader', async () => {
    const wrapper = mount(AuthLoader);
    expect(wrapper.attributes('aria-label')).toBe('Completing authentication');
    await toGerman();
    expect(wrapper.attributes('aria-label')).toBe(
      'Anmeldung wird abgeschlossen'
    );
  });

  it('DownloadModal, SendLogo and TBBanner labels', async () => {
    const modal = mount(DownloadModal);
    const logo = mount(SendLogo);
    const banner = mount(TBBanner);
    await toGerman();
    expect(modal.find('button').attributes('aria-label')).toBe('Schließen');
    expect(logo.attributes('aria-label')).toBe('Send');
    expect(banner.find('img').attributes('alt')).toBe(
      'Symbol von Thunderbird Send'
    );
  });

  it('FolderTree empty share link', async () => {
    const wrapper = mount(FolderTree, {
      props: { folder: { items: [] }, containerId: 'c' },
    });
    expect(wrapper.find('[data-testid="not_found"]').text()).toContain(
      'This link is no longer active'
    );
    await toGerman();
    expect(wrapper.find('[data-testid="not_found"]').text()).toContain(
      'Dieser Link ist nicht mehr aktiv'
    );
  });
});
