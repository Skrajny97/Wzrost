// The road of the gifts of the Mapa za Bramą's great chests, in its Łupy
// (guild-map.js; the author, 24.12.2026: „Trzeba dodać więcej nagród po
// uzbieraniu jakiejś ilości wielkich skrzyń z bramy wypraw”). A card with the
// next gift and how far it is, and under it a strip of small tiles, one for
// each chest that brings something: an ornament as it looks, a random item
// as an outline in its rarity's colour. A tile tapped shows its chest on the
// card. The road is the server's (roadFrom in src/server/guild-map.js).

import { h, icon } from './dom.js';
import { cosmeticSwatch } from './guild-loot.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A random item: the shadow of one in its rarity's colour under a question
// mark. The achievement's title: a banner.
export const randomItem = ({ color, look }) => h('span', { class: 'great-art great-item', vars: { '--rarity': color, '--look': `url("/art/items/${look}.png")` }, 'aria-hidden': 'true' }, h('i'), h('b', { text: '?' }));
export const titleMark = (className) => h('span', { class: `${className} great-title`, 'aria-hidden': 'true' }, icon('banner', { size: 26 }));

// What a chest brings: the picture and the words of each.
const partsOf = (gift, texts) => [
  ...gift.ornaments.map((one) => ({ art: cosmeticSwatch(one, 'great-art'), name: one.name })),
  ...(gift.item ? [{ art: randomItem(gift.item), name: gift.item.name, color: gift.item.color }] : []),
  ...gift.titles.map((title) => ({ art: titleMark('great-art'), name: filled(texts.giftTitle, { title }) })),
];

/**
 * @param {{ opened: number, gifts: { chests: number, item: { rarity: string, name: string, color: string, look: string } | null, ornaments: { id: string, kind: string, name: string }[], titles: string[] }[] }} road
 * @param {Record<string, any>} texts
 */
export function giftRoad({ opened, gifts }, texts) {
  const next = gifts.find((gift) => gift.chests > opened) ?? gifts.at(-1);
  const card = h('div', { class: 'great-next', 'aria-live': 'polite' });
  const tiles = gifts.map((gift) => {
    const taken = gift.chests <= opened;
    const [first] = partsOf(gift, texts);
    const words = partsOf(gift, texts).map((part) => part.name);
    return h(
      'button',
      {
        type: 'button',
        class: `great-tile${gift === next ? ' is-next' : ''}`,
        'aria-pressed': String(gift === next),
        'aria-label': `${filled(texts.giftAt, { chests: gift.chests })}: ${words.join(', ')}${taken ? `, ${texts.giftTaken}` : ''}`,
        onClick: () => show(gift),
      },
      h(
        'span',
        { class: 'great-tile-art' },
        first.art,
        gift.item && gift.ornaments.length > 0 && h('span', { class: 'great-tile-mark', vars: { '--rarity': gift.item.color }, 'aria-hidden': 'true', text: '?' }),
        taken && h('span', { class: 'great-check' }, icon('check', { size: 12 })),
      ),
      h('span', { text: String(gift.chests) }),
    );
  });

  function show(gift) {
    const parts = partsOf(gift, texts);
    const taken = gift.chests <= opened;
    card.replaceChildren(
      h('span', { class: 'great-next-art' }, parts.map((part) => part.art)),
      h(
        'div',
        { class: 'great-next-words' },
        h('p', { class: 'great-next-title', text: filled(gift === next && !taken ? texts.giftNext : texts.giftAt, { chests: gift.chests }) }),
        parts.map((part) => h('p', { ...(part.color && { class: 'great-next-item', vars: { '--rarity': part.color } }), text: part.name })),
        taken
          ? h('p', { class: 'great-next-taken' }, icon('check', { size: 14 }), texts.giftTaken)
          : h('p', { class: 'great-next-way' }, h('span', { class: 'great-bar', 'aria-hidden': 'true' }, h('i', { style: { width: `${(100 * opened) / gift.chests}%` } })), h('span', { text: filled(texts.giftsOpened, { opened, chests: gift.chests }) })),
      ),
    );
    gifts.forEach((one, index) => tiles[index].setAttribute('aria-pressed', String(one === gift)));
  }
  show(next);
  return h('section', { class: 'great-road', 'aria-label': texts.giftsTitle }, h('h3', { class: 'gmap-sheet-title', text: texts.giftsTitle }), card, h('div', { class: 'great-tiles', vars: { '--columns': String(Math.ceil(gifts.length / 2)) } }, tiles));
}
