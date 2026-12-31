// MAKIETA (?makieta=ludzie): the guild's Członkowie as portraits, a member's card with
// all it did, and the guild's own ranks (DECISIONS.md, „Lista na później”, 8 and 9; the
// author, 31.12.2026: „zróbmy dodatkowo możliwość tworzenia rang w gildii” and „zacznij
// od makiet”). Real screens of the page fed with a made-up guild
// (guild-people-fixture.js): the server is asked for nothing and told nothing, and
// without the query the page is as it was (screens/guild.js).
//
// - #/gildia/members: a portrait for each member with the seal of its rank, its name and
//   one line of what the members are sorted by; a tap opens its card;
// - the card: who it is, its Sława and a square for each part of the guild with how much
//   it did there, this week or from the start; a square tapped says more, and without
//   one the last things it did stand there;
// - #/gildia/ranks: the ranks as notes on a board, each with its wax seal; a tap opens
//   the rank to name it, seal it and tick what it may do;
// - „Zmień rangę” on the card gives the member another one.

import { resourceArt } from './art.js';
import { fill, h } from './dom.js';
import { countOf, formatNumber, formatShort } from './format.js';
import { cardOf, GIFTS, GUILD, NOW, PEOPLE, RANKS, SINCE, TILES } from './guild-people-fixture.js';
import { agoOf, art, breaking, dayOf, face, longAway, rankMark, rankOf, ranked, switcher, whenOf } from './guild-people-parts.js';
import { openGiving, ranksBoard } from './guild-ranks.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { wayButton } from './note-board.js';
import { held, together } from './threads.js';
import { openSheet } from './ui.js';

const GUILD_PAGE = '#/gildia';
const RANKS_PAGE = `${GUILD_PAGE}/ranks`;
const HISTORY_KEY = 'gildia';

/** The parts of the guild's page this draws, where the address asks for the mock-up. */
export const PEOPLE_PARTS = new URLSearchParams(globalThis.location?.search ?? '').get('makieta') === 'ludzie' ? ['members', 'ranks'] : [];

export function mountPeople(container, part) {
  const back = (hash) => leaveView(hash, 1, HISTORY_KEY);
  const body = h('div', { class: 'stack people' });
  if (part === 'ranks') {
    fill(container, hermitHeading('Rangi', 'Członkowie', `${GUILD_PAGE}/members`, back), body);
    fill(body, ranksBoard());
  } else {
    fill(container, hermitHeading('Członkowie', 'Sala Narad', `${GUILD_PAGE}/hall`, back), body);
    drawMembers(body);
  }
  return { unmount: () => body.remove() };
}

// --- The members --------------------------------------------------------------

const ORDERS = [
  { id: 'rank', name: 'Ranga', by: (a, b) => PEOPLE.indexOf(a) - PEOPLE.indexOf(b), line: (one) => rankOf(one).name },
  { id: 'seen', name: 'W grze', by: (a, b) => Number(b.online) - Number(a.online) || b.seen - a.seen, line: agoOf },
  { id: 'fame', name: 'Sława', by: (a, b) => b.fame - a.fame, line: (one) => `${formatNumber(one.fame)} Sławy` },
];
let sortedBy = 'rank';

function drawMembers(body) {
  const draw = () => drawMembers(body);
  const order = ORDERS.find(({ id }) => id === sortedBy);
  const people = [...PEOPLE].sort(order.by);
  const own = RANKS.filter((rank) => !rank.standing).length;
  const tile = (one) => {
    const rank = rankOf(one);
    return h(
      'li',
      {},
      h(
        'button',
        { type: 'button', class: `people-tile${one.own ? ' people-tile--own' : ''}`, 'aria-haspopup': 'dialog', onClick: () => openCard(one) },
        h(
          'span',
          { class: 'people-frame' },
          face(one),
          one.online ? h('span', { class: 'friend-status friend-status--online', role: 'img', 'aria-label': 'w grze' }) : longAway(one) && h('span', { class: 'people-away', text: together(agoOf(one).replace(' temu', '')) }),
          ranked(rank) && rankMark(rank, 40),
        ),
        h('b', { class: `people-name${one.name.length > 12 ? ' people-name--long' : ''}`, text: breaking(one.name) }),
        h('span', { class: `people-line${ranked(rank) ? ' people-line--ranked' : ''}`, text: order.line(one) }),
      ),
    );
  };
  fill(
    body,
    h(
      'div',
      { class: 'people-ways' },
      wayButton('crown', 'Rangi', `${own} własne`, (event) => openView(event, RANKS_PAGE, HISTORY_KEY)),
      h('div', { class: 'people-way' }, wayButton('mail', 'Zgłoszenia', `czekają ${countOf(GUILD.waiting, 'osoba', 'osoby', 'osób')}`, () => {}), h('span', { class: 'community-dot', role: 'img', 'aria-label': 'do zrobienia' })),
    ),
    h(
      'section',
      { class: 'card people-card', 'aria-label': 'Członkowie' },
      h(
        'div',
        { class: 'people-head' },
        h('p', { class: 'people-count' }, h('b', { text: `${PEOPLE.length} z ${GUILD.size}` }), ` w grze: ${PEOPLE.filter((one) => one.online).length}`),
        switcher(ORDERS, sortedBy, 'Kolejność członków', (id) => {
          sortedBy = id;
          draw();
        }),
      ),
      h('ul', { class: 'people-grid' }, people.map(tile)),
    ),
    h(
      'div',
      { class: 'people-ways' },
      wayButton('plus', 'Zaproś', `wolne miejsca: ${GUILD.size - PEOPLE.length}`, () => {}),
      wayButton('back', 'Opuść gildię', null, () => {}),
    ),
  );
}

// --- A member's card ------------------------------------------------------------

const PERIODS = [
  { id: 'week', name: 'Ten tydzień' },
  { id: 'all', name: 'Od początku' },
];
const LATELY = 4;

function openCard(one, { period = 'week', tile = null } = {}) {
  const card = cardOf(one);
  const body = h('div', { class: 'people-sheet' });
  const again = (next) => {
    ({ period = period, tile = tile } = next);
    draw();
  };
  function draw() {
    const made = card[period];
    fill(
      body,
      headOf(one),
      h(
        'div',
        { class: 'people-fame' },
        h('p', {}, h('span', { class: 'people-fame-line' }, h('b', { text: formatNumber(made.fame) }), ' Sławy'), h('span', { text: held(`${made.place}. miejsce z ${PEOPLE.length}`) })),
        switcher(PERIODS, period, 'Okres', (id) => again({ period: id })),
      ),
      h(
        'div',
        { class: 'people-tiles', role: 'group', 'aria-label': 'Co zrobił dla gildii' },
        TILES.map((part) =>
          h(
            'button',
            { type: 'button', class: 'seat-pocket people-pocket', 'aria-pressed': String(part.id === tile), 'aria-selected': String(part.id === tile), 'data-tile': part.id, onClick: () => again({ tile: part.id === tile ? null : part.id }) },
            h('span', { class: 'people-pocket-art', 'aria-hidden': 'true' }, art(part.art, 32)),
            h('span', { class: 'people-pocket-count', text: countText(part.id, made) }),
            h('span', { class: 'seat-pocket-name', text: part.name }),
          ),
        ),
      ),
      h('div', { class: 'people-more' }, tile ? partOf(tile, card, period) : latelyOf(one, card)),
      h(
        'div',
        { class: 'people-does' },
        !one.own && h('button', { type: 'button', class: 'button button--system button--small', text: 'Zmień rangę', onClick: () => openGiving(one, () => openCard(one)) }),
        h('button', { type: 'button', class: 'button button--world button--small', text: 'Karta postaci' }),
        !one.own && h('button', { type: 'button', class: 'button button--world button--small', text: 'Usuń z gildii' }),
      ),
    );
  }
  draw();
  openSheet(body);
}

// Who it is: its portrait with its rank's seal, its rank, since when it is here and when
// it played last.
function headOf(one) {
  const rank = rankOf(one);
  const days = Math.floor((NOW - one.joined) / 86400000);
  return h(
    'div',
    { class: 'people-who' },
    h('span', { class: 'people-frame' }, face(one), ranked(rank) && rankMark(rank, 40)),
    h(
      'div',
      { class: 'people-who-text' },
      h('h2', { class: `sheet-title${one.name.length > 12 ? ' people-title--long' : ''}`, text: one.name }),
      h('p', { class: `people-rank${ranked(rank) ? '' : ' people-rank--plain'}`, text: rank.name }),
      h('p', {}, held(`${one.className}, ${together(`poziom ${one.level}`)}`)),
      h('p', {}, held(`W gildii od ${together(dayOf(one.joined))}, ${together(countOf(days, 'dzień', 'dni', 'dni'))}`)),
      h('p', { class: 'people-seen' }, one.online && h('span', { class: 'friend-status friend-status--online' }), one.online ? 'Teraz w grze' : `W grze ${together(agoOf(one))}`),
    ),
  );
}

function countText(id, made) {
  if (id === 'gifts') return formatShort(made.gifts.gold);
  if (id === 'chest') return `+${made.chest.put} −${made.chest.took}`;
  if (id === 'help') return formatNumber(made.help);
  const [count, most] = made[id];
  return most ? `${count}/${most}` : formatNumber(count);
}

// One of the last things it did.
const lineOf = ({ kind, at, text, name, color, art: path }) => {
  const part = TILES.find(({ id }) => id === kind);
  return h(
    'li',
    { class: 'people-did' },
    h('span', { class: 'people-did-art', 'aria-hidden': 'true' }, art(path ?? part?.art ?? 'icons/poster-seal', 32)),
    h('p', {}, text, name && [' ', h('b', { style: color ? { color } : {}, text: name })]),
    h('time', { text: whenOf(at) }),
  );
};

function latelyOf(one, { lines }) {
  return [h('h3', { class: 'people-label' }, 'Ostatnio', h('button', { type: 'button', class: 'people-earlier', text: 'Wcześniejsze' })), h('ul', { class: 'people-dids' }, lines.slice(0, LATELY).map(lineOf))];
}

// A square tapped: the number in words, then the last things from there.
function partOf(id, card, period) {
  const made = card[period];
  const part = TILES.find((one) => one.id === id);
  const lines = card.lines.filter(({ kind }) => kind === id);
  const [count, most] = Array.isArray(made[id]) ? made[id] : [];
  const counted = (one, few, many) => (most ? `${count} z ${most} ${many}` : countOf(count, one, few, many));
  const words = {
    den: () => [counted('atak', 'ataki', 'ataków'), `${formatShort(made.damage)} obrażeń`],
    trials: () => [counted('próba', 'próby', 'prób')],
    conquest: () => [counted('atak', 'ataki', 'ataków')],
    gate: () => [counted('wyprawa', 'wyprawy', 'wypraw')],
    siege: () => [counted('rozkaz', 'rozkazy', 'rozkazów')],
    help: () => [`${countOf(made.help, 'pomoc', 'pomoce', 'pomocy')} przy budowach i pracy`],
    chest: () => [`Włożone: ${made.chest.put}`, `wzięte: ${made.chest.took}`],
  };
  return [
    h('h3', { class: 'people-label' }, part.name, period === 'all' && h('span', { text: `od ${SINCE[id]}` })),
    id === 'gifts'
      ? h('ul', { class: 'people-dids' }, Object.entries(GIFTS).map(([goods, name]) => h('li', { class: 'people-did' }, resourceArt(goods, 32), h('p', { text: name }), h('b', { class: 'people-given', text: formatNumber(made.gifts[goods]) }))))
      : h('p', { class: 'people-sum', text: words[id]().join(', ') }),
    lines.length > 0 && h('ul', { class: 'people-dids' }, lines.slice(0, LATELY - 1).map(lineOf)),
  ];
}
