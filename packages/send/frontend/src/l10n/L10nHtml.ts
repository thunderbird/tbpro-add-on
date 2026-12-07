import type { FluentVariable } from '@fluent/bundle';
import { defineComponent, h, type PropType, type VNodeChild } from 'vue';
import { t, type L10nArgs } from './index';

/** Attributes and listeners for each `<a data-l10n-name="…">`, by name. */
export type L10nLinks = Record<string, Record<string, unknown>>;

// The only markup a translation may use. Text comes from the translation;
// attributes never do: a link takes all of its attributes from the template.
const INLINE = new Set(['STRONG', 'EM']);
const TEXT_NODE = 3;
const ELEMENT_NODE = 1;

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes string arguments, so a file name or email is never parsed as markup. */
export function escapeArgs(args?: L10nArgs): L10nArgs | undefined {
  if (!args) return args;
  const escape = (v: FluentVariable) =>
    typeof v === 'string' ? v.replace(/[&<>"']/g, (c) => ESCAPES[c]) : v;
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => [key, escape(value)])
  );
}

function convert(
  nodes: NodeListOf<ChildNode>,
  links: L10nLinks,
  allowLinks: boolean
): VNodeChild[] {
  const out: VNodeChild[] = [];
  for (const node of Array.from(nodes)) {
    if (node.nodeType === TEXT_NODE) {
      out.push(node.textContent ?? '');
      continue;
    }
    if (node.nodeType !== ELEMENT_NODE) continue;
    const el = node as Element;
    const name = el.getAttribute('data-l10n-name');
    const link =
      el.tagName === 'A' &&
      allowLinks &&
      name !== null &&
      Object.prototype.hasOwnProperty.call(links, name)
        ? links[name]
        : null;
    if (el.tagName === 'BR') out.push(h('br'));
    else if (INLINE.has(el.tagName))
      out.push(
        h(el.tagName.toLowerCase(), convert(el.childNodes, links, allowLinks))
      );
    else if (link)
      out.push(h('a', { ...link }, convert(el.childNodes, links, false)));
    // Anything else, incl. a link the template does not provide, is text.
    else out.push(el.textContent ?? '');
  }
  return out;
}

/**
 * Turns a formatted translation into VNodes, keeping only <strong>, <em>,
 * <br> and the template's named links. The string is parsed in an inert
 * <template>, so nothing in it runs or loads.
 */
export function overlay(markup: string, links: L10nLinks = {}): VNodeChild[] {
  const template = document.createElement('template');
  template.innerHTML = markup;
  return convert(template.content.childNodes, links, true);
}

/** Renders one message that contains inline markup (see `overlay`). */
export default defineComponent({
  name: 'L10nHtml',
  props: {
    id: { type: String, required: true },
    args: { type: Object as PropType<L10nArgs>, default: undefined },
    links: { type: Object as PropType<L10nLinks>, default: () => ({}) },
    tag: { type: String, default: 'span' },
  },
  setup(props) {
    return () =>
      h(props.tag, overlay(t(props.id, escapeArgs(props.args)), props.links));
  },
});
