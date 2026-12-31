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

import { portraitFace, resourceArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber, formatShort } from './format.js';
import { cardOf, GIFTS, GUILD, NOW, OWN_RANKS, PEOPLE, RANKS, RIGHTS, SEALS, SINCE, TILES } from './guild-people-fixture.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { lastSeen } from './last-seen.js';
import { emptyPlace, noteCard, noteWindow, wayButton } from './note-board.js';
import { sharp } from './sharp.js';
import { held, together } from './threads.js';
import { closeSheet, howItWorks, openSheet } from './ui.js';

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

// --- Small parts --------------------------------------------------------------

// A picture of the game by its folder and name, sharp at the size it is shown at.
const art = (path, size) => sharp(h('img', { class: 'sprite people-art', src: `/art/${path}.png`, alt: '', width: size, height: size, vars: { '--w': size, '--h': size }, decoding: 'async', draggable: 'false' }));
const rankOf = (one) => RANKS.find(({ id }) => id === one.rank);
// A rank with something of its own to show: a seal or the crown.
const ranked = (rank) => Boolean(rank.seal) || rank.id === 'leader';
const holders = (rank) => PEOPLE.filter((one) => one.rank === rank.id);
const sealArt = (id, size = 40) => art(SEALS.find((seal) => seal.id === id).art, size);
const face = (one) => h('span', { class: 'people-face' }, portraitFace(one.classId, one.appearance, { skin: one.skin, evolution: one.evolution, span: 50 }));

// The mark of a rank: the leader's crown, a wax seal, or the small sign of a rank that
// has neither.
const SIGNS = { leader: 'crown', member: 'person', novice: 'sprout' };
const rankMark = (rank, size) => (rank.seal ? h('span', { class: 'people-seal' }, sealArt(rank.seal, size)) : h('span', { class: `people-sign people-sign--${rank.id}` }, icon(SIGNS[rank.id] ?? 'person', { size: Math.round(size * 0.6) })));

// A name too long for a line under its portrait breaks before the last word it is made of
// („Wszechświęto|sławomir”), else after the vowel nearest to its middle.
function breaking(name) {
  if (name.length <= 12) return name;
  const middle = name.length / 2;
  const word = name.search(/(?<=.{5})(?:sław|mysł|gost|bor|mir|wit)/i);
  const vowels = [...name].flatMap((letter, index) => (/[aeiouyąęó]/i.test(letter) ? [index + 1] : []));
  const at = word > 0 ? word : (vowels.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? middle);
  return `${name.slice(0, at)}\u200b${name.slice(at)}`;
}

const AGO = { now: () => 'teraz', minutes: (count) => `${count} min temu`, hours: (count) => `${count} godz. temu`, yesterday: () => 'wczoraj', days: (count) => `${count} dni temu` };
function agoOf(one) {
  const { unit, count } = lastSeen(one.seen, NOW, one.online);
  return AGO[unit](count);
}
const longAway = (one) => !one.online && NOW - one.seen > 4 * 86400000;
const dayText = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' });
const hourText = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', minute: '2-digit', timeZone: 'Europe/Warsaw' });
const dayOf = (ms) => dayText.format(new Date(ms));
// „17:52” today, „wczoraj”, else the day.
function whenOf(ms) {
  const days = Math.round((Date.parse(new Date(NOW).toISOString().slice(0, 10)) - Date.parse(new Date(ms).toISOString().slice(0, 10))) / 86400000);
  return days < 1 ? hourText.format(new Date(ms)) : days === 1 ? 'wczoraj' : dayOf(ms);
}

// Two or more choices in a row, the one shown pressed.
const switcher = (options, chosen, label, onPick) =>
  h(
    'div',
    { class: `segmented${options.length === 3 ? ' segmented--three' : ''}`, role: 'group', 'aria-label': label },
    options.map(({ id, name }) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': String(id === chosen), text: name, onClick: () => id !== chosen && onPick(id) })),
  );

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
        !one.own && h('button', { type: 'button', class: 'button button--system button--small', text: 'Zmień rangę', onClick: () => openGiving(one) }),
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

// --- The ranks --------------------------------------------------------------------

// The faces of who has a rank on its note, at most.
const FACES = 4;
const rightOf = (id) => RIGHTS.find((right) => right.id === id);

function ranksBoard() {
  const own = RANKS.filter((rank) => !rank.standing).length;
  const note = (rank) => {
    const people = holders(rank);
    return noteCard(
      { id: rank.id, look: `people-note${rank.id === 'leader' ? ' order-note--day' : ''}`, label: `${rank.name}. ${rank.sum}`, open: () => openRank(rank) },
      [
        h('div', { class: 'people-note-head' }, rankMark(rank, 40), h('div', {}, h('b', { class: 'order-name', text: rank.name }), h('span', { class: 'people-note-who' }, people.slice(0, people.length > FACES ? FACES - 1 : FACES).map((one) => h('span', { class: 'people-small' }, face(one))), people.length > FACES && h('span', { class: 'order-count', text: `+${people.length - FACES + 1}` })))),
        h('p', { class: 'people-note-may', text: held(rank.sum) }),
      ],
    );
  };
  const fresh = emptyPlace('people-new', h('button', { type: 'button', class: 'order-open', 'aria-label': 'Nowa ranga', onClick: () => openRank(null) }), icon('plus', { size: 26 }), h('p', {}, h('b', { text: 'Nowa ranga' }), h('span', { text: `masz ${own} z ${OWN_RANKS}` })));
  return [
    h('div', { class: 'orders-board people-board' }, RANKS.map(note), fresh),
    howItWorks(null, [
      'Rangi tworzy, zmienia i nadaje tylko Lider. Każdy w gildii widzi, co która ranga może.',
      'Lider, Zastępca, Członek i Nowicjusz są w każdej gildii i nie da się ich usunąć. Lider może jednak zmienić, co wolno trzem ostatnim.',
      'Kto usuwa z gildii, usunie tylko Członków i Nowicjuszy. Osób z rangą nadaną przez Lidera nie ruszy.',
      'Gdy Lider nie zagląda do gry przez 4 dni, gildię przejmuje Zastępca, który grał ostatnio, a Lider zostaje Zastępcą.',
      'Gdy usuniesz rangę, osoby, które ją miały, zostają Członkami.',
    ]),
  ];
}

// A rank opened: its name and its seal, then a tick for each thing it may do. A new one
// begins with what a Członek may.
function openRank(rank) {
  const locked = rank?.id === 'leader';
  const free = SEALS.find((seal) => !RANKS.some((one) => one.seal === seal.id));
  let seal = rank ? rank.seal : free.id;
  const may = new Set(rank ? rank.may : ['chest', 'forum']);
  const mark = h('div', { class: 'people-charter-seal' });
  const seals = h('div', { class: 'people-seals', role: 'group', 'aria-label': 'Pieczęć' });
  const rights = h('div', { class: 'people-rights', role: 'group', 'aria-label': 'Co może' });
  const draw = () => {
    mark.classList.toggle('people-charter-seal--wax', Boolean(seal));
    fill(mark, seal ? sealArt(seal, 80) : rankMark(rank, 56));
    fill(
      seals,
      SEALS.map((one) => {
        const taken = one.id !== seal && RANKS.some((other) => other !== rank && other.seal === one.id);
        return h('button', { type: 'button', class: 'people-seal-pick', 'aria-pressed': String(one.id === seal), 'aria-label': one.name, disabled: taken, onClick: () => ((seal = one.id), draw()) }, sealArt(one.id));
      }),
    );
    fill(
      rights,
      RIGHTS.map((right) =>
        h(
          'button',
          { type: 'button', class: 'people-right', 'aria-pressed': String(may.has(right.id)), disabled: locked, onClick: () => (may.delete(right.id) || may.add(right.id), draw()) },
          h('span', { class: 'people-right-art', 'aria-hidden': 'true' }, art(right.art, 32), may.has(right.id) && h('span', { class: 'order-mark order-mark--whole' }, icon('check', { size: 12 }))),
          h('span', { class: 'people-right-text' }, h('b', { text: right.name }), h('small', { text: held(right.line) })),
        ),
      ),
    );
  };
  draw();
  const name = rank?.name ?? 'Rada starszych';
  noteWindow(
    { look: 'list people-charter', title: '' },
    h(
      'div',
      { class: 'people-charter-head' },
      mark,
      h('div', {}, h('p', { class: 'order-label', text: rank ? 'Ranga' : 'Nowa ranga' }), rank?.standing ? h('p', { class: 'people-charter-name', text: name }) : h('label', { class: 'people-charter-field' }, h('input', { type: 'text', class: 'people-charter-name', value: name, maxlength: '16', 'aria-label': 'Nazwa rangi', autocomplete: 'off' }), icon('pencil', { size: 18 })), rank && h('p', { class: 'order-fact', text: held(holders(rank).map((one) => one.name).join(', ')) })),
    ),
    !rank?.standing && seals,
    h('h3', { class: 'order-gives-title', text: rank ? `Co może ${rank.name}?` : 'Co może ta ranga?' }),
    rights,
    !locked && h('div', { class: 'people-charter-foot' }, h('button', { type: 'button', class: 'order-button', text: rank ? 'Zapisz' : 'Dodaj rangę', onClick: closeSheet }), rank && !rank.standing && h('button', { type: 'button', class: 'order-button order-button--quiet', text: 'Usuń rangę' })),
  );
}

// Another rank for a member: the ranks as on the board, the one chosen lit. The leader's
// is the way to hand the guild over.
function openGiving(one) {
  let chosen = rankOf(one);
  const list = h('div', { class: 'people-giving' });
  const may = h('div', { class: 'people-giving-may' });
  const give = h('button', { type: 'button', class: 'order-button', onClick: () => openCard(one) });
  const draw = () => {
    const over = chosen.id === 'leader';
    fill(
      list,
      RANKS.filter(({ id }) => id !== 'novice').map((rank) =>
        h('button', { type: 'button', class: 'people-give', 'aria-pressed': String(rank === chosen), onClick: () => ((chosen = rank), draw()) }, rankMark(rank, 40), h('span', {}, h('b', { text: rank.name }), rank.id === one.rank && h('small', { text: 'teraz' }))),
      ),
    );
    fill(
      may,
      h('h3', { class: 'order-gives-title', text: `Co może ${chosen.name}?` }),
      over || chosen.id === 'deputy'
        ? h('p', { class: 'order-fact', text: held(over ? `Wszystko. ${one.name} poprowadzi gildię, a Ty zostaniesz Zastępcą.` : 'Wszystko poza nadawaniem rang.') })
        : h('ul', { class: 'people-may' }, chosen.may.map((id) => h('li', {}, h('span', { class: 'people-right-art', 'aria-hidden': 'true' }, art(rightOf(id).art, 32)), h('span', { text: rightOf(id).name })))),
    );
    give.textContent = chosen.id === one.rank ? 'Zostaw bez zmian' : over ? 'Przekaż przywództwo' : `Nadaj rangę: ${chosen.name}`;
  };
  draw();
  noteWindow({ look: 'list people-charter', title: '' }, h('div', { class: 'people-charter-head' }, h('span', { class: 'people-charter-face' }, face(one)), h('div', {}, h('p', { class: 'order-label', text: 'Nowa ranga' }), h('p', { class: 'people-charter-name', text: one.name }))), list, may, give);
}
