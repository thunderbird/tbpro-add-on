// German render check for the sign-in forms, the sign-in result pages and the
// 404 page (#1088 batch 4).
import { resetL10n, setLocale } from '@send-frontend/l10n';
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';

const query = vi.hoisted(() => ({ error: null as unknown }));
vi.mock('vue-router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@send-frontend/lib/trpc', () => ({ trpc: {} }));
vi.mock('@send-frontend/stores/api-store', () => ({
  default: () => ({ api: { call: vi.fn() } }),
}));
vi.mock('@send-frontend/stores/auth-store', () => ({
  useAuthStore: () => ({}),
}));
vi.mock('@send-frontend/stores', () => ({
  useConfigStore: () => ({ isExtension: false }),
}));
vi.mock('../send/stores/extension-store', () => ({
  useExtensionStore: () => ({ configureExtension: vi.fn() }),
}));
vi.mock('../send/stores/status-store', () => ({
  useStatusStore: () => ({ validators: vi.fn() }),
}));
vi.mock('@send-frontend/composables/isRouteExtension', () => ({
  useIsRouteExtension: () => ({ isRouteExtension: ref(false) }),
}));
vi.mock('@tanstack/vue-query', () => ({
  useMutation: () => ({ mutate: vi.fn(), error: ref(null), data: ref(null) }),
  useQuery: () => ({ error: ref(query.error), isLoading: ref(false) }),
}));

import PostLoginPage from '../send/PostLoginPage.vue';
import LoginForm from './LoginForm.vue';
import NotFoundPage from './NotFoundPage.vue';
import PublicLogin from './PublicLogin.vue';

async function toGerman() {
  await setLocale(['de']);
  await nextTick();
}

describe('sign-in strings', () => {
  enableAutoUnmount(afterEach);
  beforeEach(() => {
    resetL10n();
    query.error = null;
  });

  it('LoginForm labels and validation errors', async () => {
    const wrapper = mount(LoginForm, { props: { onSuccess: vi.fn() } });
    expect(wrapper.find('label[for="email"]').text()).toBe('Email');
    await toGerman();
    expect(wrapper.find('label[for="email"]').text()).toBe('E-Mail');
    expect(wrapper.find('[data-testid="login-submit-button"]').text()).toBe(
      'Anmelden'
    );
    await wrapper.find('form').trigger('submit');
    expect(wrapper.find('.error').text()).toBe(
      'Bitte geben Sie eine gültige E-Mail-Adresse ein'
    );
  });

  it('PublicLogin switches to the registration form', async () => {
    const wrapper = mount(PublicLogin, { props: { onSuccess: vi.fn() } });
    expect(wrapper.find('p').text()).toBe('Or register');
    await toGerman();
    expect(wrapper.find('p').text()).toBe('Oder registrieren');
    await wrapper.find('[data-testid="register-button"]').trigger('click');
    expect(wrapper.find('label[for="passwordConfirm"]').text()).toBe(
      'Passwort bestätigen'
    );
    await wrapper.find('#password').setValue('first');
    await wrapper.find('#passwordConfirm').setValue('second');
    await wrapper.find('form').trigger('submit');
    expect(wrapper.text()).toContain('Die Passwörter stimmen nicht überein');
  });

  it('PostLoginPage error state', async () => {
    query.error = 'boom';
    const wrapper = mount(PostLoginPage, {
      global: { stubs: { AuthLoader: true } },
    });
    await flushPromises();
    expect(wrapper.find('h2').text()).toBe('Authentication Error');
    await toGerman();
    expect(wrapper.find('h2').text()).toBe('Anmeldefehler');
    expect(wrapper.text()).toContain('Anmeldung fehlgeschlagen');
    expect(wrapper.text()).toContain('Weiterleitung zur Anmeldeseite…');
  });

  it('NotFoundPage', async () => {
    const wrapper = mount(NotFoundPage);
    expect(wrapper.text()).toContain('Page not found');
    await toGerman();
    expect(wrapper.text()).toContain('Seite nicht gefunden');
  });
});
