// The Plecak's pockets and tiles (screens/character.js) for the windows that keep goods
// as it does: the Skrzynia Gildii (guild-chest.js; the author, 25.12.2026: „a cała
// reszta kategorii była możliwa do działania tak jak w Plecaku”) and "Poproś gildię"
// (guild-ask-window.js; the author, 28.12.2026: „klimatycznie karta Poproś gildię też
// powinna pasować bardziej do reszty rzeczy”). The row of pockets, each with its picture
// and how much is in it, the chosen one named under them, and a tile for each good.

import { herbSprite, materialSprite, mineralSprite, pantrySprite, potionSprite, scrollArt } from './art.js';
import { materialIcon } from './craft-table.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { rewardGoodArt } from './goods.js';
import { t } from './i18n.js';

/** The pocket's picture of each kind of goods. */
export const POCKET_ART = {
  material: () => materialSprite('material:unique'),
  part: () => materialIcon('scraps'),
  herb: () => herbSprite('nettle'),
  potion: () => potionSprite('healing'),
  mineral: () => mineralSprite('quartz'),
  scroll: () => scrollArt('ward-scroll', 32),
  pantry: () => pantrySprite('roach'),
};

/** A good's picture: its `kind` and `key`. */
export const goodArt = ({ kind, key }, size = 24) => (kind === 'material' ? materialIcon(key, size) : rewardGoodArt({ kind, id: key }, size));

/**
 * The row of `pockets` and the name of the `chosen` one under it. Each pocket: its
 * `id`, `name` and `art()`, what stands in it (`count`), the same in words (`words`),
 * and `mark`, what else is on its picture.
 */
export const pocketRow = ({ pockets, chosen, label, look = '', onPick }) => [
  h(
    'div',
    { class: `bag-pockets${look && ` ${look}`}`, role: 'group', 'aria-label': label },
    pockets.map(({ id, name, art, count, words, mark }) =>
      h(
        'button',
        { type: 'button', class: 'bag-pocket', 'aria-pressed': String(id === chosen), 'aria-label': `${name}: ${words}`, onClick: () => onPick(id) },
        h('span', { class: 'bag-pocket-art', 'aria-hidden': 'true' }, art()),
        h('span', { class: 'bag-pocket-count' }, count),
        mark,
      ),
    ),
  ),
  h('p', { class: 'bag-pocket-caption', text: pockets.find(({ id }) => id === chosen).name }),
];

/** A good's tile, as in the bag: its picture, its rarity's frame and how many. */
export const goodTile = (good, onClick) =>
  h(
    'li',
    {},
    h(
      'button',
      {
        type: 'button',
        class: `slot slot--bag${good.kind === 'pantry' ? ' slot--pantry' : ''}`,
        vars: good.color ? { '--rarity': good.color } : undefined,
        title: good.name,
        'aria-label': t('{name}, {count} szt.', { name: good.name, count: formatNumber(good.count) }),
        onClick,
      },
      goodArt(good),
      h('span', { class: 'slot-level', text: formatNumber(good.count) }),
    ),
  );

/**
 * Tiles under a title each, where there is more than one group of them. `groups`: the
 * title and the goods of each.
 */
export const tileGroups = (groups, onClick) => {
  const some = groups.filter(([, goods]) => goods.length > 0);
  return some.map(([title, goods]) => [some.length > 1 && h('h3', { class: 'bag-group-title', text: title }), h('ul', { class: 'bag-grid' }, goods.map((good) => goodTile(good, () => onClick(good))))]);
};

/** The Spiżarnia's dishes apart from its ingredients, as in the bag. */
export const dishesApart = (goods) => [
  [t('Potrawy'), goods.filter((good) => good.group === 'dish')],
  [t('Składniki'), goods.filter((good) => good.group !== 'dish')],
];
