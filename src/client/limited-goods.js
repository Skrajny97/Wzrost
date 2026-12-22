// What the Sklep Systemu sells only until some day (the author, 22.12.2026:
// „osobna zakładka, wyświetlana na samej górze "Limitowane"”): the goods the
// server names in the character's view (limitedGoods, src/server/
// limited-goods.js: each cosmetic's id, its price and the Polish midnight it
// leaves the shop at, the soonest first), for the shop's tab „Limitowane”
// (screens/shop.js), the label on the cards wherever the shop shows them,
// and the dot on the shop's stall in the top bar while some of them are new
// to the player.

import { h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { language, t } from './i18n.js';
import { serverNow, state } from './state.js';

const ZONE = 'Europe/Warsaw';
const DAY = 86400000;
// The last days, when the label counts them down after the date.
const COUNTED_DAYS = 3;

// The goods on sale now, those past their midnight left out before the
// server's next word.
const goodsNow = () => {
  const now = serverNow();
  return (state.character?.limitedGoods ?? []).filter((good) => good.endsAt > now);
};

// The limited sale of the cosmetic `id`, or null.
export const limitedGood = (id) => goodsNow().find((good) => good.id === id) ?? null;

// Whether the shop has the item for the character: an outfit only for its
// own class; an item of an event, of a season or with days of its own on
// sale only while the server sells it (the winter goods in December, the
// winter set in its days), and after it where the character has it, to wear
// it and take it off.
export function inShop(item, character) {
  if (item.kind === 'outfit' && item.classId && item.classId !== character.classId) return false;
  if (character.cosmetics.owned.includes(item.id)) return true;
  return item.event || item.season || item.sale ? limitedGood(item.id) !== null : true;
}

// The limited items the shop has for the character, the owned ones too, in
// the server's order.
export function limitedItems(character) {
  const items = state.content?.cosmetics?.items ?? [];
  return goodsNow()
    .map((good) => items.find((item) => item.id === good.id))
    .filter((item) => item && inShop(item, character));
}

// What is cheaper now and the character does not have yet (the author,
// 22.12.2026: „poza kategorią Limitowane zrobić jeszcze kategorię
// "Przecenione"”), for the shop's tab of that name: the greatest discount
// first, then the server's order.
export const loweredItems = (character) =>
  limitedItems(character)
    .filter((item) => limitedGood(item.id).was && !character.cosmetics.owned.includes(item.id))
    .sort((a, b) => limitedGood(b.id).percent - limitedGood(a.id).percent);

// A lowered price (discounts.js) in one short line: the full one crossed
// out, the one now and by how much it is lowered; nothing where `good` has
// no discount.
export const priceWas = (good) =>
  good?.was ? h('span', { class: 'price-was' }, h('span', { class: 'visually-hidden', text: t('Cena przed obniżką:') }), h('s', { text: formatNumber(good.was) })) : null;
export const priceNow = (good) => (good?.was ? h('span', { text: t('{count} PS', { count: formatNumber(good.price) }) }) : null);
export const priceCut = (good) => (good?.was ? h('span', { class: 'chip price-cut', text: `−${good.percent}%` }) : null);

// The lowest price of the thirty days before the discount, which the law on
// prices wants beside a lowered one.
export const priceLowest = (good) =>
  good?.was ? h('p', { class: 'price-lowest', text: t('Najniższa cena z 30 dni przed obniżką: {count} PS', { count: formatNumber(good.lowest) }) }) : null;

// The Polish day of a moment, as a number of days.
function dayNumber(at) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: ZONE })
      .formatToParts(new Date(at))
      .map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day) / DAY;
}

// Until when a good can be bought, always with its last day (the author,
// 22.12.2026: „wraz z datą oczywiście (tak jak wszystkich produktów)”):
// „Do 31 grudnia”, in the last three days with how many are left after
// today, and on the last one that it is the last. An owned one, which stays
// with the character for good, says only how long the shop sells it.
export function limitedWords(endsAt, { owned = false, now = serverNow() } = {}) {
  const date = new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'long', timeZone: ZONE }).format(new Date(endsAt - 1));
  if (owned) return t('W sprzedaży do {date}', { date });
  const count = dayNumber(endsAt - 1) - dayNumber(now);
  if (count <= 0) return t('Do {date}, ostatni dzień', { date });
  if (count === 1) return t('Do {date}, został 1 dzień', { date });
  if (count <= COUNTED_DAYS) return t('Do {date}, zostały {count} dni', { date, count });
  return t('Do {date}', { date });
}

// The label with those words on the card of a limited item: gold, red in
// the last days, quiet on an owned one; none on what is always sold.
export function limitedLabel(item, owned) {
  const good = limitedGood(item.id);
  if (!good) return null;
  const soon = dayNumber(good.endsAt - 1) - dayNumber(serverNow()) <= COUNTED_DAYS;
  const look = owned ? ' shop-until--owned' : soon ? ' shop-until--soon' : '';
  return h('span', { class: `chip shop-until${look}` }, icon('hourglass', { size: 14 }), h('span', { text: limitedWords(good.endsAt, { owned }) }));
}

// The goods the player has seen in the tab, kept on this device by the id
// and the day they leave on, so those of next year are new again.
const SEEN_KEY = 'insight-limited-seen';
// A lowered price is news again.
const markOf = (good) => `${good.id}@${good.endsAt}${good.was ? `@${good.price}` : ''}`;
let seen = new Set();
try {
  seen = new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'));
} catch {
  // Without storage the dot comes back with the next visit.
}

// Whether a limited good the character does not have waits, not seen yet in
// the tab.
export function limitedNews() {
  const { character } = state;
  if (!character) return false;
  const owned = character.cosmetics?.owned ?? [];
  const fresh = new Set(goodsNow().filter((good) => !owned.includes(good.id) && !seen.has(markOf(good))).map((good) => good.id));
  return fresh.size > 0 && limitedItems(character).some((item) => fresh.has(item.id));
}

// The tab shows its goods: all of them are seen. Those another character of
// the player's saw (another class's outfit) stay marked while on sale.
export function limitedSeen(items) {
  const goods = goodsNow();
  const shown = new Set(items.map((item) => item.id));
  const next = goods.filter((good) => shown.has(good.id) || seen.has(markOf(good))).map(markOf);
  if (next.length === seen.size && next.every((mark) => seen.has(mark))) return;
  seen = new Set(next);
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(next));
  } catch {
    // Kept for this visit alone.
  }
}
