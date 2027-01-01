// MAKIETA (?makieta=kolo): the Koło Fortuny by the proposal of 1.01.2027 (DECISIONS.md, „Koło
// Fortuny: jedna pula na dzień…”; tools/proposals/wheel.mjs), at #/osada/casino/wheel. The game's
// own page of the Wheel fed with a made-up day (wheel-fixture.js): of the server it takes the
// stakes and the chances as they are, tells it nothing, and spins nothing. Without the query the
// page is as it was (casino.js). `&stan=` picks the state:
//
// - pula: the day begins: the free spin with the horseshoes it may bring beside the Wheel, the
//   stake under them, and the pool in tiles, the larger the better the prize;
// - wybor: ten horseshoes: one takes a prize of the pool;
// - przedmiot, kolacz: the same page with the window of the great prize, of the cake, open;
// - zasady: no screen of the game, but the four changes in words and pictures for the author.

import { dishSprite, iconArt, itemSprite, materialSprite, potionSprite, resourceArt, salonArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatDecimal, formatNumber } from './format.js';
import { itemEntry } from './screens/market.js';
import { sharp } from './sharp.js';
import { held } from './threads.js';
import { closeSheet, howItWorks, openSheet } from './ui.js';
import { POOL, SHOES, WEAKEST } from './wheel-fixture.js';

const query = new URLSearchParams(globalThis.location?.search ?? '');
/** Whether the address asks for the mock-up. */
export const WHEEL_MOCK = query.get('makieta') === 'kolo';
const STATE = query.get('stan') ?? 'pula';

const gold = (amount) => `${formatNumber(amount)}\u00a0zł`;
const percent = (chance) => `${formatDecimal(Math.round(chance * 1000) / 10)}%`;
// A short word never ends a line, nor does a number leave its noun.
const tidy = (text) => held(text).replace(/(\d+\.?) (?=\p{Ll}|zł)/gu, '$1\u00a0');
const line = (text, look = null) => h('p', { class: look, text: tidy(text) });

// --- A prize ----------------------------------------------------------------------

const PICTURES = {
  item: ({ item }) => itemSprite(item),
  dish: ({ key }) => dishSprite(key),
  potion: ({ key }) => potionSprite(key),
  material: ({ key }) => materialSprite(key),
  resource: ({ key }) => resourceArt(key, 32),
  time: () => timePointsArt(32),
  shards: () => h('img', { class: 'sprite', src: '/art/labyrinth/shards.png', alt: '', width: 32, height: 32, draggable: 'false' }),
};
const pictureOf = (prize) => sharp(PICTURES[prize.kind](prize));
const nameOf = (prize) => prize.item?.name ?? prize.name;
const counted = (prize) => (['time', 'shards'].includes(prize.kind) ? `+${prize.count}` : prize.count > 1 ? `×${prize.count}` : null);
// „Złoty róg”, the thing itself without the creatures that name it.
const plainName = ({ item, name }) => (item ? item.name.split(' ').slice(1, -1).join(' ') : name);
// The cake's two words each in a line of its own, the longer parted where a tile is narrow.
const parted = (name) => name.replace('Kołacz Szczęściarza', 'Kołacz\nSzczę\u00adścia\u00adrza');
const better = () => h('span', { class: 'slot-verdict verdict verdict--better', 'aria-hidden': 'true' });
const framed = (prize, look = '') =>
  h('span', { class: `slot wheel-slot ${look}`, vars: { '--rarity': prize.item?.color ?? prize.color ?? null }, 'aria-hidden': 'true' }, pictureOf(prize), counted(prize) && h('span', { class: 'slot-level', text: counted(prize) }), prize.item && better());

/** A prize's window: an item's card beside the one worn, or what a good gives. `take`: what its button does, where one may take it. */
function openPrize(prize, take = null) {
  const color = prize.item?.color ?? prize.color ?? null;
  const whole = (words) => words.replaceAll(' ', '\u00a0');
  const meta = prize.item
    ? [prize.item.rarityName, prize.item.slotName, `poz. ${prize.item.level}`, prize.item.tier, prize.item.bound && 'przypisany do konta'].filter(Boolean).map(whole).join('\u00a0· ')
    : prize.cake
      ? 'potrawa tylko z Koła Fortuny'
      : null;
  openSheet(
    h(
      'div',
      { class: 'item-details wheel-window' },
      h('div', { class: 'item-head' }, h('span', { class: 'item-art', vars: { '--rarity': color } }, pictureOf(prize)), h('div', {}, h('h2', { class: 'item-title', vars: { '--rarity': color }, text: `${nameOf(prize)}${prize.count > 1 ? ` ×${prize.count}` : ''}` }), meta && h('p', { class: 'item-meta', text: meta }))),
      prize.tier === 'great' && h('p', { class: 'wheel-for' }, h('span', { class: 'verdict verdict--better', 'aria-hidden': 'true' }), h('span', { text: tidy(`Na Twoje najsłabsze miejsce: ${WEAKEST.toLowerCase()}`) })),
      prize.item ? itemEntry(prize.item, 'kolo', new Set(), { fold: false }) : prize.facts.map((fact) => line(fact, 'sheet-text')),
      prize.cake && line('Trzy porcje zjedzone naraz działają trzy razy mocniej.', 'sheet-text'),
      prize.cake && line('Kołacza nie ugotujesz, nie sprzedasz i nikomu nie oddasz.', 'sheet-text'),
    ),
    take && h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', text: 'Biorę tę nagrodę', onClick: take }), h('button', { type: 'button', class: 'button button--world', text: 'Wróć do puli', onClick: closeSheet })),
  );
}

// --- The Wheel, the free spin and the horseshoes -------------------------------------

const wheel = () =>
  h('div', { class: 'wheel-stand', 'aria-hidden': 'true' }, h('img', { class: 'wheel-disc', src: salonArt('fortune-wheel'), alt: '', draggable: 'false' }), h('img', { class: 'wheel-pointer', src: salonArt('wheel-pointer'), alt: '', draggable: 'false' }));

const shoe = (lit) => h('span', { class: `wheel-shoe${lit ? ' is-lit' : ''}` }, iconArt('lucky-horseshoe', 32, 'star'));
const shoesRow = (have, need = SHOES.need) => h('span', { class: 'wheel-shoes-row', 'aria-hidden': 'true' }, Array.from({ length: need }, (_, index) => shoe(index < have)));

const openShoes = () =>
  openSheet(
    h('h2', { class: 'sheet-title', text: 'Podkowy' }),
    line('Gdy darmowe zakręcenie nic nie da, dostajesz podkowę.', 'sheet-text'),
    line(`Za ${SHOES.need} podków bierzesz z dzisiejszej puli jedną nagrodę, którą chcesz. Mityczny przedmiot trzeba wygrać.`, 'sheet-text'),
    line('Podkowy nie przepadają o północy.', 'sheet-text'),
  );

function freeSide(choosing) {
  const have = choosing ? SHOES.need : SHOES.have;
  return h(
    'div',
    { class: 'wheel-free' },
    choosing ? h('p', { class: 'wheel-choose', text: 'Wybierz z\u00a0puli jedną nagrodę' }) : h('button', { type: 'button', class: 'button button--system', text: 'Zakręć za\u00a0darmo' }),
    h(
      'button',
      { type: 'button', class: `wheel-shoes${choosing ? ' wheel-shoes--whole' : ''}`, 'aria-label': `Podkowy: ${have} z ${SHOES.need}`, onClick: openShoes },
      shoesRow(have),
      h('span', { class: 'wheel-shoes-words' }, h('b', { text: `${have} z\u00a0${SHOES.need} podków` }), h('small', { text: choosing ? 'bierzesz, co\u00a0chcesz' : `za\u00a0${SHOES.need} bierzesz, co\u00a0chcesz` })),
    ),
  );
}

// --- The stake ------------------------------------------------------------------------

// The slider of today with a step either way; the chances by the tiles follow it under the
// finger (`follow`).
function stakeSide({ stakes, odds }, start, follow) {
  let at = start;
  const words = h('b', {});
  const chance = h('small', {});
  const slider = h('input', { type: 'range', class: 'duration-slider', min: 0, max: stakes.length - 1, step: 1, 'aria-label': 'Stawka w Kole Fortuny', onInput: () => show(Number(slider.value)) });
  const step = (sign, label) => h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => show(at + sign) });
  function show(next) {
    at = Math.min(stakes.length - 1, Math.max(0, next));
    slider.value = at;
    slider.style.setProperty('--fill', `${(at / Math.max(1, stakes.length - 1)) * 100}%`);
    words.textContent = `Zakręć za\u00a0${gold(stakes[at])}`;
    chance.textContent = `nagroda w\u00a0${percent(1 - odds[at].none)} zakręceń`;
    follow(odds[at]);
  }
  show(at);
  return h('div', { class: 'wheel-stake' }, h('div', { class: 'duration-row' }, step(-1, 'Mniejsza stawka'), slider, step(1, 'Większa stawka')), h('button', { type: 'button', class: 'button button--world wheel-spin' }, words, chance));
}

// --- The pool ---------------------------------------------------------------------------

const TIERS = { great: 'Świetna', good: 'Dobra', fair: 'Niezłe', weak: 'Słabe' };

function pool(open) {
  const chances = {};
  const caption = (tier) => h('span', { class: `wheel-tier wheel-tier--${tier}` }, TIERS[tier], ' ', (chances[tier] = h('span', { class: 'wheel-tier-chance' })));
  const of = (tier) => POOL.filter((prize) => prize.tier === tier);
  const tile = (prize, look, ...words) => h('button', { type: 'button', class: `wheel-prize wheel-prize--${look}`, 'aria-label': [nameOf(prize), prize.count > 1 && prize.count].filter(Boolean).join(', '), onClick: () => open(prize) }, framed(prize), words);
  const [great] = of('great');
  const mid = (prize) => tile(prize, 'mid', h('span', { class: 'wheel-prize-name', text: parted(plainName(prize)) }));
  const element = h(
    'div',
    { class: 'wheel-pool' },
    h('div', { class: 'wheel-row' }, h('p', { class: 'wheel-day-title' }, h('b', { text: 'Pula na dziś' }), caption('great')), tile(great, 'great', h('span', { class: 'wheel-prize-words' }, h('b', { class: 'wheel-prize-title', vars: { '--rarity': great.item.color }, text: nameOf(great) }), h('span', { class: 'wheel-prize-meta', text: tidy(`${great.item.slotName}, ${great.item.tier}`) }), h('span', { class: 'wheel-prize-for', text: 'na\u00a0Twoje najsłabsze miejsce' })))),
    h('div', { class: 'wheel-row wheel-row--mid' }, caption('good'), caption('fair'), [...of('good'), ...of('fair')].map(mid)),
    h('div', { class: 'wheel-row' }, caption('weak'), h('div', { class: 'wheel-weak' }, of('weak').map((prize) => tile(prize, 'weak')))),
  );
  return { element, follow: (odds) => odds.tiers.forEach(({ id, chance }) => (chances[id].textContent = percent(chance))) };
}

/** The Wheel's page: `casino` is the server's answer, of which it takes the stakes and the chances. */
export function wheelMock(casino) {
  if (STATE === 'zasady') return changesBoard();
  const choosing = STATE === 'wybor';
  const open = (prize) => openPrize(prize, choosing ? closeSheet : null);
  const shown = pool(open);
  const { stakes } = casino.wheel;
  const stake = stakeSide(casino.wheel, Math.floor((stakes.length - 1) / 2), shown.follow);
  const how = howItWorks(null, [
    `Darmowe zakręcenie ma szanse najniższej stawki: ${gold(stakes[0])}. Gdy nic nie da, dostajesz podkowę.`,
    'Wygrana nagroda znika z puli, a o północy Koło układa nową. Im wyższa stawka, tym większa szansa na wygraną i na lepszą nagrodę.',
  ]);
  if (STATE === 'przedmiot' || STATE === 'kolacz') setTimeout(() => open(POOL.find((prize) => (STATE === 'kolacz' ? prize.cake : prize.tier === 'great'))), 300);
  return h(
    'section',
    { class: `card casino-game wheel-card${choosing ? ' wheel-card--choosing' : ''}` },
    h('div', { class: 'wheel-layout' }, h('div', { class: 'wheel-side' }, h('div', { class: 'wheel-top' }, wheel(), freeSide(choosing)), stake), h('div', { class: 'wheel-day' }, shown.element, how)),
  );
}

// --- The four changes, for the author -------------------------------------------------------

const byKind = (kind) => POOL.find((prize) => prize.kind === kind);
const cake = POOL.find((prize) => prize.cake);
const [great] = POOL;
const old = (kind, key, count = 1) => ({ kind, key, count });
const common = '#9b9b9b';
// Each change: its name and picture, then today and after it an example (one thing, or a row of
// them under the sentence) with its sentence.
const CHANGES = [
  {
    name: 'Przedmiot na najsłabsze miejsce',
    picture: () => itemSprite(great.item),
    before: { things: [{ kind: 'item', item: { base: 'riding-boots', color: great.item.color }, note: 'Ranga V' }], text: 'Koło daje przedmiot na losowe miejsce, zwykle w\u00a0dużo niższej Randze niż ta, którą nosisz.' },
    after: { things: [{ ...great, note: 'Ranga IX' }], text: 'Koło daje przedmiot na miejsce, w\u00a0którym nosisz najsłabszy, zawsze w\u00a0najwyższej Randze, jaką możesz założyć. Jest przypisany do konta.' },
  },
  {
    name: 'Rzeczy, które się przydadzą',
    picture: () => timePointsArt(32),
    before: { row: [old('resource', 'wood', 750), old('material', 'material:common', 3), { kind: 'item', item: { base: 'sword', color: common } }], text: 'Większość puli to drewno, pospolite materiały i\u00a0pospolite przedmioty.' },
    after: { row: ['time', 'shards', 'potion'].map(byKind).concat(POOL.find((prize) => prize.kind === 'dish' && !prize.cake)), text: 'Od 100. poziomu leżą tam Punkty Czasu, Odłamki Rdzenia, mikstury i\u00a0potrawy.' },
  },
  {
    name: 'Kołacz Szczęściarza',
    picture: () => dishSprite(cake.key),
    before: { things: [null], text: 'W\u00a0Kole nie ma nic, czego nie zdobędziesz gdzie indziej.' },
    after: { things: [cake], text: 'W\u00a0każdej puli są 3\u00a0porcje potrawy, której nikt nie ugotuje: po niej na wyprawach częściej trafiasz na skrzynie i\u00a0rzadsze przedmioty.' },
  },
  {
    name: 'Dziesięć podków',
    picture: () => iconArt('lucky-horseshoe', 32, 'star'),
    before: { things: [null], text: 'Gdy darmowe zakręcenie nic nie da, zostajesz z\u00a0niczym.' },
    after: { shoes: true, text: 'Dostajesz wtedy podkowę, a\u00a0za dziesięć podków bierzesz z\u00a0puli, co chcesz, oprócz mitycznego przedmiotu.' },
  },
];
// What the live characters would have of it (tools/wheel-census.mjs, 1.01.2027, from level 200 on).
const CHECKED = 'Sprawdzone na postaciach graczy od 200. poziomu, bez liczenia ulepszeń i\u00a0kamieni: dziś świetna nagroda jest lepsza od noszonego przedmiotu w\u00a02\u00a0pulach na 10, a\u00a0po pierwszej zmianie byłaby w\u00a07\u00a0na 10.';

function changesBoard() {
  const thing = (prize) =>
    h(
      'span',
      { class: 'change-thing' },
      prize
        ? h('span', { class: 'slot wheel-slot', vars: { '--rarity': prize.item?.color ?? prize.color ?? null } }, pictureOf(prize), counted(prize) && h('span', { class: 'slot-level', text: counted(prize) }))
        : h('span', { class: 'slot slot--empty wheel-slot' }, icon('close', { size: 20 })),
      prize?.note && h('small', { text: prize.note }),
    );
  const side = (label, { things, row, shoes, text }, look) =>
    h(
      'div',
      { class: `change-side change-side--${look}${things ? ' change-side--beside' : ''}` },
      things && things.map(thing),
      h('div', { class: 'change-words' }, h('p', { class: 'change-label', text: label }), line(text)),
      row && h('div', { class: 'change-row' }, row.map(thing)),
      shoes && h('div', { class: 'change-shoes' }, shoesRow(SHOES.need)),
    );
  const board = h('div', { class: 'change-board' });
  fill(
    board,
    h('header', { class: 'change-head' }, h('h1', { text: 'Koło Fortuny: cztery\u00a0zmiany' }), line('Zostaje jedna pula na dzień, te same stawki i\u00a0te same szanse.')),
    CHANGES.map((change, index) => h('article', { class: 'change-card' }, h('h2', {}, h('span', { class: 'change-picture', 'aria-hidden': 'true' }, change.picture()), h('span', { text: `${index + 1}. ${change.name}` })), side('Dziś', change.before, 'before'), side('Po zmianie', change.after, 'after'))),
    h('p', { class: 'change-checked', text: CHECKED }),
  );
  return board;
}
