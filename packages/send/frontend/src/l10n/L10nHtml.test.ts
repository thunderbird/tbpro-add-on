// The overlay is the only place translated text becomes markup: these cases
// pin the allowlist (strong, em, br, template-named links) and the escaping.
import { FluentResource } from '@fluent/bundle';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick } from 'vue';

vi.mock('@sentry/vue', () => ({ captureMessage: vi.fn() }));

import { resetBundleCache } from './bundles';
import { fallbackChain, resetL10n, setLocale } from './index';
import L10nHtml from './L10nHtml';

enableAutoUnmount(afterEach);

/** Adds a test-only message to the first bundle in the chain. */
function translate(source: string) {
  fallbackChain.value[0].addResource(new FluentResource(source), {
    allowOverrides: true,
  });
}

const render = (props: Record<string, unknown>) =>
  mount(L10nHtml, { props: props as never });

describe('L10nHtml', () => {
  beforeEach(() => {
    resetL10n();
    resetBundleCache();
  });

  it('renders <strong> from the translation', () => {
    const wrapper = render({ id: 'send-keys-backup-save' });
    expect(wrapper.find('strong').text()).toBe(
      'It’s never stored on our servers and cannot be recovered if lost.'
    );
    expect(wrapper.text()).toBe(
      'Save a copy in a safe place. It’s never stored on our servers and cannot be recovered if lost.'
    );
  });

  it('takes the link attributes and listener from the template', async () => {
    const onClick = vi.fn((e: Event) => e.preventDefault());
    const wrapper = render({
      id: 'send-login-or-register',
      links: { register: { href: '#register', class: 'link', onClick } },
    });
    const link = wrapper.find('a');
    expect(link.text()).toBe('register');
    expect(link.attributes('href')).toBe('#register');
    expect(link.classes()).toContain('link');
    expect(link.attributes('data-l10n-name')).toBeUndefined();
    await link.trigger('click');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('ignores attributes written in the translation', () => {
    translate(
      'send-test-link = <a data-l10n-name="go" href="javascript:alert(1)" onclick="alert(2)" style="color:red">Go</a>'
    );
    const wrapper = render({
      id: 'send-test-link',
      links: { go: { href: '/safe' } },
    });
    const link = wrapper.find('a');
    expect(link.attributes()).toEqual({ href: '/safe' });
  });

  it('renders <script> and <img onerror> as text, never as elements', () => {
    translate(
      'send-test-xss = A<script>window.pwned = 1</script><img src=x onerror="window.pwned = 2">B<iframe src="https://example.com">C</iframe>'
    );
    const wrapper = render({ id: 'send-test-xss' });
    expect(wrapper.html()).not.toMatch(/<(script|img|iframe)/);
    expect(wrapper.text()).toBe('Awindow.pwned = 1BC');
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined();
  });

  it('keeps an attribute on an allowed tag out of the output', () => {
    translate(
      'send-test-attr = <strong onclick="alert(1)" class="x">Hi</strong>'
    );
    const wrapper = render({ id: 'send-test-attr' });
    expect(wrapper.find('strong').attributes()).toEqual({});
  });

  it('renders a link the template does not provide as text', () => {
    translate(
      'send-test-unknown = Click <a data-l10n-name="evil" href="https://evil.example">here</a>'
    );
    const wrapper = render({ id: 'send-test-unknown', links: {} });
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.text()).toBe('Click here');
  });

  it('still renders when a translation drops the link', async () => {
    await setLocale(['de']);
    translate('send-test-dropped = Bitte bestätigen Sie Ihre Meldung.');
    const wrapper = render({
      id: 'send-test-dropped',
      links: { report: { href: '#' } },
    });
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.text()).toBe('Bitte bestätigen Sie Ihre Meldung.');
  });

  it('escapes arguments, so a name is never parsed as markup', () => {
    const wrapper = render({
      id: 'send-confirm-delete-file',
      args: { name: '<img src=x onerror=alert(1)>&amp;.txt' },
    });
    expect(wrapper.find('img').exists()).toBe(false);
    expect(wrapper.find('strong').text()).toBe(
      '<img src=x onerror=alert(1)>&amp;.txt'
    );
  });

  it('follows a locale change', async () => {
    const wrapper = render({ id: 'send-keys-reset-stays-active' });
    expect(wrapper.find('strong').text()).toBe('Download key and reset');
    await setLocale(['de']);
    await nextTick();
    expect(wrapper.find('strong').text()).toBe(
      'Schlüssel herunterladen und zurücksetzen'
    );
  });

  it('renders <br> and <em>', () => {
    translate('send-test-br = One<br>Two <em>three</em>');
    const wrapper = render({ id: 'send-test-br', tag: 'p' });
    expect(wrapper.element.tagName).toBe('P');
    expect(wrapper.html()).toContain('<br>');
    expect(wrapper.find('em').text()).toBe('three');
  });
});
