// The Rozszerzenia of the Sklep Systemu for the character (screens/shop.js),
// each once in the game's one place: the Większa Skrzynia Konta, the Większy
// Plecak, the Dłuższa kolejka budowy in the Obóz and the Dłuższa kolejka
// zleceń in the Profesje; and the way to them from a queue they lengthen,
// one row with one look wherever it stands (a player's report, 23.12.2026:
// „dwa różne typy odnośników do kupienia kolejek”; the author: „powinno
// przenosić do sklepu systemu do rozszerzeń”).

import { h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { openView } from './history.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { systemPoints } from './quests.js';
import { state } from './state.js';

const SPACE_TAB = '#/sklep/rozszerzenia';
// The shop opened from such a row is a view below it, so its „Powrót” and
// the phone's back button lead to the queue again (history.js).
export const SHOP_VIEW = 'shop';

const pieces = (count) => countOf(count, 'miejsce', 'miejsca', 'miejsc');
const builds = (count) => countOf(count, 'budowa', 'budowy', 'budów');
const orders = (count) => countOf(count, 'zlecenie', 'zlecenia', 'zleceń');

// Each with the places now and after it, or as bought (`has`): the Skrzynia
// Konta's once it opens for the character (no chestLock), the queues' where
// the character has them. `words` counts its places; `short` names them on
// the card; `buy` is the request that buys it.
export function spaceOffers(character = state.character) {
  const { space } = state.content.cosmetics;
  const own = character.space;
  const once = (kind, now, more) => {
    const from = now - (own[kind] ? space[kind].plus : 0);
    return { kind, ...space[kind], from, to: from + space[kind].plus, has: own[kind], buy: ['/api/cosmetics/space', { kind }], ...more };
  };
  return [
    !character.chestLock && once('chest', own.chestSlots, { label: t('Skrzynia'), words: pieces, owner: t('Kupione dla całego konta.') }),
    once('bag', character.bagCapacity, { label: t('Plecak'), words: pieces, owner: t('Kupione dla tej postaci.') }),
    space.queue && once('queue', character.camp.queueSize, { label: t('Kolejka budowy'), words: builds, owner: t('Kupione dla tej postaci.') }),
    placesOffer(character, space.places),
  ].filter(Boolean);
}

// The Profesje's (3143 A): bought in steps, five places, then eight, each
// with more hours ahead; the next one on sale, or all of them as bought. Its
// words are data/cosmetics.json's, its places, hours and prices
// data/professions.json's (orders), as the server sells them.
function placesOffer(character, words) {
  const queue = character.professions?.queue;
  if (!words || !queue) return null;
  const { next, later, places, hours } = queue;
  return {
    kind: 'places',
    ...words,
    label: t('Kolejka zleceń'),
    words: orders,
    from: places,
    to: next?.places ?? places,
    hours: next ? { from: hours, to: next.hours } : { from: hours, to: hours },
    price: next?.price ?? null,
    later: next && later,
    has: !next,
    owner: t('Kupione dla tej postaci.'),
    buy: next && ['/api/professions/queue/places', { step: next.step }],
  };
}

// The way from a queue to its longer one: what it is, how much it gives and
// its price, the whole row to tap, to its card in the shop; null once
// bought, or with nothing to buy. `guide` names it for the narrator.
export function spaceRow(kind, guide = null) {
  if (!state.content.cosmetics?.space) return null;
  const offer = spaceOffers().find((one) => one.kind === kind);
  if (!offer || offer.has) return null;
  const gives = t('{next} zamiast {now}', { next: offer.words(offer.to), now: formatNumber(offer.from) });
  const hash = `${SPACE_TAB}/${kind}`;
  return h(
    'a',
    { class: 'space-row', href: hash, 'data-guide': guide, 'aria-label': `${offer.name}: ${gives}, ${systemPoints(offer.price)}`, onClick: (event) => openView(event, hash, SHOP_VIEW) },
    h('img', { src: `/${offer.art}`, alt: '', width: 32, height: 32, class: 'sprite' }),
    h('span', { class: 'space-row-text' }, h('strong', { text: offer.name }), h('span', { text: gives })),
    h('span', { class: 'space-row-price' }, icon(SYSTEM_POINTS_ICON, { size: 16 }), formatNumber(offer.price)),
    icon('chevron', { size: 18 }),
  );
}
