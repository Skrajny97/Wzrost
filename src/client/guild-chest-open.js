// A chest of the Gildia opened: the Brama Wypraw's (guild-gate.js), a
// threshold's of the Próby Gildii (guild-trials.js), the Skrzynia Sławy
// (guild-fame-chest.js), the Bestia Gildii's (guild-beast.js) and those of
// the Podbój's holds (guild-conquest.js). The server has already given what
// it held; here is the sheet with it under the open chest, its item and
// materials to tap, and the opening over the sheet (gate-chest-fx.js), which
// only shows it: a page closed in the middle of it loses nothing. A great
// chest of the Mapa za Bramą of a round number (guild-map.js) has a card of
// its own under it all: which one it was, the item it brought, the ornaments
// and the title.

import { goldArt } from './art.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { fitGateChest, fxGateChest, gateChestPicture } from './gate-chest-fx.js';
import { chestLoot, cosmeticSwatch } from './guild-loot.js';
import { titleMark } from './guild-map-gifts.js';
import { t } from './i18n.js';
import { itemPower, simpleMode } from './power.js';
import { openSheet } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// Where the chest comes from when it stands in no niche: the button tapped,
// as small as a chest on a button is. Read before the page is drawn anew.
export function chestSpot(button) {
  const box = button?.getBoundingClientRect();
  if (!(box?.width > 0)) return null;
  const size = 28;
  return { left: box.left + (box.width - size) / 2, top: box.top + (box.height - size) / 2, width: size, height: size };
}

/**
 * @param {{
 *   line: string, held: { gold: number, timePoints?: number, systemPoints?: number, item?: { id: number } | null, materials: Record<string, any>[], goods?: Record<string, any>[], more?: { id: number }[], gifts?: { id: string, kind: string, name: string }[], round?: { chests: number, item: number | null, titles: string[] } | null },
 *   character: Record<string, any>, empty?: string | null, chest?: import('./gate-chest-fx.js').ChestKind, quiet?: boolean, from?: { left: number, top: number, width: number, height: number } | null,
 *   words?: { opened: string, gold: string, notInBag: string, gift?: string, gifts?: Record<string, string>, round?: string, title?: string },
 * }} chest `line`: which chest it was; `held`: what the server says it held;
 * `character`: as it is with it; `empty`: what to say when it held nothing;
 * `chest`: which one it is drawn as; `quiet`: opened as quietly as an empty
 * one; `from`: where it stood on the screen; `words`: the place's own
 * @returns {Promise<void>} the opening over
 */
export function openGuildChest({ line, held, character, empty = null, chest = 'day', quiet = false, from = null, words = { opened: t('Skrzynia otwarta'), gold: t('{gold} złota'), notInBag: t('Tego nie ma już w plecaku.') } }) {
  const item = held.item && character.bag.find((one) => one.id === held.item.id);
  const amount = (value) => filled(words.gold, { gold: formatNumber(value) });
  const picture = gateChestPicture(chest);
  const gold = held.gold > 0 ? h('span', { class: 'gate-gold-count', text: amount(held.gold) }) : null;
  const nameOf = (one) => h('p', { class: 'gate-item', vars: { '--rarity': one.color }, text: one.name });
  // In the simplified mode its Moc too, and by how much it is better or
  // worse than what is worn there (power.js).
  const powerOf = (one) => simpleMode() && one.power && itemPower(one.power);
  const name = item && nameOf(item);
  // The items beside the first (two chests of the Mapa opened at once).
  const more = (held.more ?? []).map((other) => character.bag.find((one) => one.id === other.id)).filter(Boolean);
  const loot = chestLoot({ ...held, item, more }, words.notInBag);
  const slots = [...loot.querySelectorAll('.slot')];
  const round = held.round ? roundCard(held, character, words, { nameOf, powerOf }) : null;
  const nothing = !gold && slots.length === 0;
  const dusk = !document.querySelector('#sheet')?.open;
  const sheet = openSheet(
    picture,
    h('h2', { class: 'sheet-title', text: words.opened }),
    h('p', { class: 'sheet-text', text: line }),
    gold && h('p', { class: 'gate-gold' }, goldArt(24), gold),
    name,
    item && powerOf(item),
    more.flatMap((one) => [nameOf(one), powerOf(one)]),
    nothing ? h('p', { text: empty }) : loot,
    round?.card,
  );
  sheet.scrollTop = 0;
  const scale = fitGateChest(sheet, picture, chest);
  return fxGateChest({
    sheet,
    picture,
    scale,
    chest,
    empty: quiet || nothing,
    from: from?.width > 0 ? from : null,
    dusk,
    gold: { element: gold, value: held.gold, format: amount },
    name,
    item,
    slots,
    label: words.opened,
    round,
  });
}

// The card of a round number, and its parts for the opening: the item's slot
// and name, and the lines of the ornaments and titles.
function roundCard({ round, gifts = [] }, character, words, { nameOf, powerOf }) {
  const item = round.item === null ? null : (character.bag.find((one) => one.id === round.item) ?? null);
  const loot = item && chestLoot({ item, materials: [], goods: [] }, words.notInBag);
  const name = item && nameOf(item);
  const rows = [
    ...gifts.map((gift) => h('p', { class: 'gate-gift' }, cosmeticSwatch(gift, 'gate-gift-art'), h('span', { text: filled(words.gifts?.[gift.kind] ?? words.gift, { name: gift.name }) }))),
    ...round.titles.map((title) => h('p', { class: 'gate-gift' }, titleMark('gate-gift-art'), h('span', { text: filled(words.title, { title }) }))),
  ];
  const card = h(
    'section',
    { class: 'gate-round' },
    h('h3', { class: 'gate-round-title', text: filled(words.round, { chests: round.chests }) }),
    item && h('div', { class: 'gate-round-item' }, loot, h('div', { class: 'gate-round-words' }, name, powerOf(item))),
    rows,
  );
  return { card, item, slot: loot?.querySelector('.slot') ?? null, name, rows };
}
