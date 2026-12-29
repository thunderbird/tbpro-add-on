import SharePage from '@send-frontend/apps/send/pages/SharePage.vue';
import { mount } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';

const { store } = vi.hoisted(() => ({
  store: { forgetUnstoredKeys: vi.fn() },
}));

vi.mock('@send-frontend/apps/send/stores/sharing-store', () => ({
  default: () => store,
}));

describe('SharePage', () => {
  it('forgets keys that are only in memory when it closes', () => {
    const wrapper = mount(SharePage, {
      global: { stubs: { AcceptAccessLink: true, ViewShare: true } },
    });
    expect(store.forgetUnstoredKeys).not.toHaveBeenCalled();

    wrapper.unmount();

    expect(store.forgetUnstoredKeys).toHaveBeenCalledOnce();
  });
});
