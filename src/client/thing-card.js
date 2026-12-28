// What a thing kept in stacks gives (a dish's meal, a potion's effect, a gem's bonus,
// what an ingredient goes into), for every window that takes it out or puts it in: the
// Skrzynia Konta, the Skrzynia Gildii, a Wymiana, the Prośby Gildii (the author,
// 28.12.2026: „wszędzie tam gdzie się coś wyciąga czy wkłada to powinna być jakby karta
// przedmiotu jak w większości miejsc, która informuje o uzyskiwanych dzięki przedmiotowi
// bonusach”). The facts are those of its card on the Targowisko (goodsFacts); the server
// tells them by its kind and id (src/server/chest.js, getGoodsCard), once for each thing
// in each language.

import { fill, h } from './dom.js';
import { language, t } from './i18n.js';
import { goodsFacts } from './screens/market.js';
import { call } from './state.js';
import { closeSheet, openSheet } from './ui.js';

const told = new Map();
function tell(kind, id) {
  const key = `${language()}:${kind}:${id}`;
  if (!told.has(key)) {
    const asked = call('GET', `/api/goods/card?${new URLSearchParams({ kind, id })}`).then(({ goods }) => goods);
    told.set(key, asked);
    asked.then(
      (goods) => told.set(key, goods),
      () => told.delete(key),
    );
  }
  return told.get(key);
}

/**
 * The facts of a thing, there at once if the page knows them; how many of it
 * there are the window says itself. Nothing for a card of Talia Systemu, which
 * its face tells.
 * @param {string} kind
 * @param {string} id
 */
export function thingFacts(kind, id) {
  if (kind === 'card' || kind === 'effect-card') return null;
  const box = h('div', { class: 'thing-facts' });
  const show = (goods) => fill(box, goodsFacts(goods, { held: false }));
  const known = tell(kind, id);
  if (known instanceof Promise) {
    fill(box, h('p', { class: 'muted', text: t('Wczytywanie…') }));
    known.then(show, (error) => fill(box, h('p', { class: 'muted', text: error.message })));
  } else show(known);
  return box;
}

/**
 * A thing's card, under a tap on it: its picture, its name and its facts, and `under`
 * them what one does with it there, or "Zamknij" alone.
 * @param {{ kind: string, key: string, name: string }} thing
 * @param {Node} art
 * @param {unknown} [under]
 */
export const openThing = ({ kind, key, name }, art, under = null) =>
  openSheet(
    h('h2', { class: 'sheet-title chest-sheet-title' }, h('span', { class: 'potion-pick-art' }, art), h('span', { text: name })),
    thingFacts(kind, key),
    under ?? h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
  );
