// Before an item not bound yet is put on, by the character or a companion:
// it will bind to the account (#418, #453), so the player says yes first
// (the author, 22.12.2026: „Przedmiot nieprzypisany do konta przed
// założeniem powinien ostrzegać, że zostanie przypisany do konta”). „Załóż
// najlepsze”, which asks already, names the items in its own sheet
// (bindingNote).

import { h } from './dom.js';
import { t } from './i18n.js';
import { itemTitle } from './screens/character.js';
import { confirmAction } from './ui.js';

// Whether to put `item` on: at once when it is bound already.
export const sureToBind = async (item) =>
  Boolean(item.bound) ||
  Boolean(
    await confirmAction({
      title: t('Przypisać do konta?'),
      text: t('„{item}” po założeniu przypisze się do Twojego konta. Nie trafi już do Wymiany, na Targowisko ani do Skrzyni Gildii.', { item: itemTitle(item) }),
      confirmLabel: t('Załóż'),
    }),
  );

// The same said of the items of a sheet that puts several on, or null when
// all are bound.
export function bindingNote(items) {
  const loose = items.filter((item) => !item.bound);
  if (loose.length === 0) return null;
  return h('p', { class: 'binding-note', text: t('Po założeniu przypiszą się do Twojego konta: {items}. Nie trafią już do Wymiany, na Targowisko ani do Skrzyni Gildii.', { items: loose.map(itemTitle).join(', ') }) });
}
