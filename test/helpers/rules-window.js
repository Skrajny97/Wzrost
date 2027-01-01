// „Jak to działa?” on the page of helpers/narrator-page.js (src/client/how.js): `rulesOf(page,
// root)` taps its button in `root` and gives back what the window says, a string for each rule,
// its name and its words together, or for a group its heading. Every {…} of them has to be
// filled in by then.

import assert from 'node:assert/strict';

export function rulesOf(page, root) {
  if (!page.places.has('#sheet')) page.places.set('#sheet', [globalThis.document.createElement('dialog')]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  const [button] = root.find((node) => node.classList.contains('how-button'));
  assert.ok(button, 'no „Jak to działa?” there');
  button.click();
  const rules = page.places.get('#sheet')[0].find((node) => node.tagName === 'LI').map((node) => node.textContent.replaceAll('\u00a0', ' '));
  for (const rule of rules) assert.doesNotMatch(rule, /[{}]|undefined|NaN/, rule);
  return rules;
}
