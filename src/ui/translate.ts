// Shows the app's own labels in Hindi by rewriting them on the page as they appear.
// What a person typed or named is left alone, and so is anything not in the word lists.
import { t } from '../model/packs';
import { HINDI_PANELS } from './hindi';

const word = (text: string) => HINDI_PANELS[text] ?? t(text, 'hi');

export function inHindi(text: string): string {
  const core = text.trim();
  if (!core) return text;
  let out = word(core);
  if (out === core) {
    // a label followed by its value, such as a slider's "Vibrance 40"
    const valued = /^(.*\S)(\s+-?[\d.]+\s*(%|°|px)?)$/.exec(core);
    if (valued) out = word(valued[1]) + valued[2];
    if (valued && word(valued[1]) === valued[1]) out = core;
    // or one in brackets, as on "Show more (12)"
    const bracketed = /^(.*\S)( \(\d+\))$/.exec(core);
    if (bracketed && word(bracketed[1]) !== bracketed[1]) out = word(bracketed[1]) + bracketed[2];
    // or a count, such as "3 objects"
    const counted = /^(\d+) (objects?)$/.exec(core);
    if (counted) out = `${counted[1]} ${word(counted[2])}`;
  }
  return out === core ? text : text.replace(core, out);
}

/** Places that hold the person's own words. */
const THEIRS = 'textarea, [contenteditable], .layer, .pages, .projects, .title-input, .no-hi';
const ATTRIBUTES = ['aria-label', 'title', 'placeholder', 'alt'];

function change(node: Node) {
  if (node.nodeType === Node.TEXT_NODE) {
    const parent = node.parentElement;
    if (!parent || parent.closest(THEIRS) || parent.tagName === 'STYLE') return;
    // An option without a value of its own takes its words as the value, which must not change.
    if (parent instanceof HTMLOptionElement && !parent.hasAttribute('value')) parent.value = parent.value;
    const next = inHindi(node.nodeValue ?? '');
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }
  if (!(node instanceof Element)) return;
  if (!node.closest(THEIRS)) {
    for (const name of ATTRIBUTES) {
      const value = node.getAttribute(name);
      if (value) { const next = inHindi(value); if (next !== value) node.setAttribute(name, next); }
    }
  }
  node.childNodes.forEach(change);
}

export function startHindi(root: HTMLElement = document.body) {
  document.documentElement.lang = 'hi';
  change(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(change);
      else if (m.type === 'characterData') change(m.target);
      else if (m.target instanceof Element && !m.target.closest(THEIRS)) {
        const value = m.target.getAttribute(m.attributeName!);
        if (value) { const next = inHindi(value); if (next !== value) m.target.setAttribute(m.attributeName!, next); }
      }
    }
  }).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRIBUTES });
}
