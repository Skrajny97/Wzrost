// MAKIETA (?makieta=czart): the guild's weekly bet with the Czart in its Kącina (DECISIONS.md,
// „Lista na później”, 2). Real screens of the page fed with made-up weeks
// (guild-bet-fixture.js): the server is asked for nothing and told nothing, and without the
// query the page is as it was (screens/guild.js). `&stan=` picks the state, at #/gildia/bet:
//
// - stawki: a Tuesday. The Czart at his table, under him the week's contract to sign, and the
//   vote for the next week's out of three;
// - podpis: the same with the window of signing open: one's part, the stake on a slider, and
//   what comes of it either way;
// - zaklad: a Saturday. How far the guild has come, what each who signed has done, and the
//   vote folded to a row;
// - wygrana, przegrana: a Monday. What came of last week's bet over the new week's contract;
// - zasady: no screen of the game, but the idea in eight sentences for the author.
//
// `&scena=b` shows the other drawing of the room.

import { fill, h, icon } from './dom.js';
import { countOf, formatNumber, plural } from './format.js';
import { DEEDS, LAST, OFFERS, POT, RULES, SAYS, SIGNED, STAKE } from './guild-bet-fixture.js';
import { art, breaking, face } from './guild-people-parts.js';
import { hermitHeading } from './hermit.js';
import { leaveView } from './history.js';
import { insideScene } from './inside-scene.js';
import { fillBar, noteCard, noteWindow, wayButton } from './note-board.js';
import { held, together } from './threads.js';
import { closeSheet } from './ui.js';

const query = new URLSearchParams(globalThis.location?.search ?? '');
/** The parts of the guild's page this draws, where the address asks for the mock-up. */
export const BET_PARTS = query.get('makieta') === 'czart' ? ['bet'] : [];

const TITLE = 'Zakład z Czartem';
const NEXT = 'Zakład na przyszły tydzień';
// The faces of those who signed on the week's contract, at most.
const FACES = 7;
const own = SIGNED.find((one) => one.own);
const others = SIGNED.filter((one) => one !== own);

export function mountBet(container) {
  const shown = query.get('stan') ?? 'stawki';
  const body = h('div', { class: 'stack bet-page' });
  const unmount = () => {
    closeSheet();
    body.remove();
  };
  if (shown === 'zasady') {
    fill(container, h('div', { class: 'page-heading' }, h('h1', { class: 'page-title bet-title', tabindex: '-1', text: `${TITLE} w\u00a0ośmiu zdaniach` })), body);
    fill(body, rulesBoard());
    return { unmount };
  }
  const room = insideScene({ kind: 'bet-room', label: 'Czart przy stole w Kącinie', src: `/art/places/guild-bet${query.get('scena') === 'b' ? '-b' : ''}.png` });
  room.element.append(line(SAYS[shown] ?? SAYS.stawki, 'bet-says'));
  const top = (contract) => h('div', { class: 'inside-view' }, h('div', { class: 'bet-room' }, room.element), board(contract));
  fill(container, hermitHeading(TITLE, 'Kącina', '#/gildia/shrine', (hash) => leaveView(hash, 1, 'gildia')), body);
  const under = {
    zaklad: () => [top(runningNote()), doers(), offersRow(), how()],
    wygrana: () => [top(wonNote()), board(signingNote(DEEDS.herbs)), how()],
    przegrana: () => [top(lostNote()), board(signingNote(DEEDS.herbs)), how()],
  };
  fill(body, (under[shown] ?? (() => [top(signingNote(DEEDS.hunts, others, POT)), offers(), how()]))());
  room.draw();
  if (shown === 'podpis') openSigning(DEEDS.hunts, others.length);
  return { unmount };
}

// --- Words ------------------------------------------------------------------------

const gold = (amount) => `${formatNumber(amount)}\u00a0zł`;
// „1980 stworów”, as one word.
const goalOf = ({ forms }, count) => together(countOf(count, ...forms));
const signatures = (count) => countOf(count, 'podpis', 'podpisy', 'podpisów');
// A sum of gold stays whole in its line, and so do „150. poziomie” and „13 osób”.
const tidy = (text) => held(text).replace(/(\d) (?=\d{3}|zł)|(\d\.|(?:^|\D)\d{1,2}) (?=\p{Ll})/gu, '$1$2\u00a0');
const line = (text, look = null) => h('p', { class: look, text: tidy(text) });
const label = (text) => h('p', { class: 'order-label', text });
// A part of the page under its heading and a line.
const part = (title, under, content) => h('section', { class: 'bet-part' }, h('div', { class: 'bet-part-head' }, h('h2', { class: 'card-title', text: title }), line(under, 'muted')), content);

// --- Small parts ------------------------------------------------------------------

const board = (...notes) => h('section', { class: 'orders-board bet-board' }, notes);
const seal = () => h('span', { class: 'bet-seal', 'aria-hidden': 'true' }, art('icons/poster-seal', 32));
// A picture in its frame, under it what a bet won adds to the stake.
const framed = ([path, size], bonus = null, mine = false) =>
  h(
    'span',
    { class: 'order-pic bet-pic', 'aria-hidden': 'true' },
    h('span', { class: 'bet-pic-art' }, art(path, size)),
    mine && h('span', { class: 'order-mark order-mark--whole' }, icon('check', { size: 14 })),
    bonus && h('b', { class: 'bet-bonus', text: `+${bonus}%` }),
  );
// A note that opens nothing.
const note = (look, content, foot = null) => h('article', { class: `order-note ${look}` }, h('span', { class: 'order-nail', 'aria-hidden': 'true' }), h('div', { class: 'order-face' }, content), foot && h('div', { class: 'order-foot' }, foot));
const headOf = (picture, name, ...words) => h('div', { class: 'bet-deed-head' }, picture, h('div', { class: 'order-text' }, h('b', { class: 'order-name', text: name }), words));

// --- The week's contract ------------------------------------------------------------

// What the guild is to do. The goal is the sum of the parts of all who signed, so before the
// first of them it is told by the part of one.
function taskLine(deed, count) {
  const [how, goal, whose] = count > 0 ? ['razem', deed.part * count, ''] : ['po', deed.part, ' na osobę'];
  return h('p', { class: 'bet-task' }, tidy(`Od piątku do niedzieli ${deed.task} ${how} `), h('b', { text: goalOf(deed, goal) }), `${whose}.`);
}

// To sign, from Monday to Thursday: who has signed and what lies on the table.
function signingNote(deed, signed = [], pot = 0) {
  const more = signed.length - FACES;
  const nobody = signed.length === 0;
  const open = () => openSigning(deed, signed.length);
  const facts = h(
    'div',
    { class: 'bet-facts' },
    h('div', {}, h('span', { class: 'bet-faces' }, signed.slice(0, FACES).map((one) => h('span', { class: 'people-small' }, face(one))), more > 0 && h('span', { class: 'order-count', text: `+${more}` })), h('small', { text: signatures(signed.length) })),
    h('div', { class: 'bet-pot' }, art('icons/gold', 32), h('b', { text: gold(pot) }), h('small', { text: 'na\u00a0stole' })),
  );
  return noteCard(
    { id: 'deed', look: 'order-note--wide bet-deed', label: `Cyrograf na ten tydzień: ${deed.name}`, open },
    [label('Cyrograf na ten tydzień'), headOf(framed(deed.art, deed.bonus), deed.name, taskLine(deed, signed.length), line(deed.small, 'bet-small'))],
    [
      !nobody && facts,
      h(
        'div',
        { class: 'bet-sign' },
        h('div', {}, nobody && h('p', { text: 'nikt jeszcze nie podpisał' }), h('button', { type: 'button', class: 'order-button', text: 'Podpisz', onClick: open }), h('p', { text: 'podpisujecie do\u00a0czwartku' })),
        seal(),
      ),
    ],
  );
}

// From Friday to Sunday: how far those who signed have come together.
function runningNote() {
  const deed = DEEDS.hunts;
  const done = SIGNED.reduce((sum, one) => sum + one.done, 0);
  const goal = deed.part * SIGNED.length;
  return note(
    'order-note--wide bet-deed',
    [
      label('Cyrograf na ten tydzień'),
      headOf(framed(deed.art, deed.bonus), deed.name, h('p', { class: 'bet-score' }, h('b', { text: formatNumber(done) }), ` z\u00a0${goalOf(deed, goal)}`), fillBar(done, goal), line('został 1 dzień i 6 godzin', 'order-count')),
      line(deed.small, 'bet-small'),
    ],
    h('div', { class: 'bet-stakes' }, h('div', {}, h('p', { text: `${signatures(SIGNED.length)}, ${gold(POT + STAKE.most)} na\u00a0stole` }), h('p', {}, 'Twoja stawka: ', h('b', { text: gold(STAKE.most) }))), seal()),
  );
}

// --- Last week's ------------------------------------------------------------------

function wonNote() {
  const deed = DEEDS.hunts;
  const added = (STAKE.most * deed.bonus) / 100;
  const row = (name, amount) => h('div', {}, h('dt', { text: name }), h('dd', { text: gold(amount) }));
  return note(
    'order-note--wide order-note--day bet-deed',
    [label('Zakład z zeszłego tygodnia'), headOf(framed(['labyrinth/room-treasure', 32]), 'Czart przegrał', line(`Pokonaliście ${goalOf(deed, LAST.done)}, a wystarczyło ${formatNumber(deed.part * SIGNED.length)}.`, 'bet-task'))],
    [
      h('dl', { class: 'bet-ledger' }, row('Twoja stawka', STAKE.most), row(`Nawiązka +${deed.bonus}%`, added)),
      line(`Gildia dostaje ${LAST.fame}\u00a0Sławy.`, 'bet-task'),
      h('button', { type: 'button', class: 'order-button', text: `Odbierz ${gold(STAKE.most + added)}` }),
    ],
  );
}

const lostNote = () =>
  note('order-note--wide bet-deed bet-deed--lost', [
    label('Zakład z zeszłego tygodnia'),
    headOf(framed(['materials/cursed-coin', 32]), 'Czart wygrał', line(`Zabrakło ${LAST.missing}\u00a0${plural(LAST.missing, 'stwora', 'stworów', 'stworów')}.`, 'bet-task'), line(`Twoje ${gold(STAKE.most)} przepadło.`, 'bet-task')),
  ]);

// --- The vote for the next week's ---------------------------------------------------

const offered = OFFERS.map((id) => DEEDS[id]);
const leading = offered.reduce((most, deed) => (deed.votes > most.votes ? deed : most));
const votesFor = ({ votes }) => together(countOf(votes, 'głos', 'głosy', 'głosów'));

function offerNote(deed) {
  const words = () => [h('p', { class: 'bet-goal', text: deed.goal }), line(deed.small, 'bet-small')];
  const votes = () => h('p', { class: 'order-count', text: votesFor(deed) });
  return noteCard(
    {
      id: deed.name,
      look: `bet-offer${deed === leading ? ' order-note--day' : ''}`,
      label: [deed.name, deed.goal, `+${deed.bonus}%`, votesFor(deed), deed.mine && 'Twój głos'].filter(Boolean).join('. '),
      open: () => noteWindow({ look: 'list', label: NEXT, title: deed.name }, h('div', { class: 'bet-offer-open' }, framed(deed.art, deed.bonus, deed.mine), h('div', {}, words(), votes()))),
    },
    [framed(deed.art, deed.bonus, deed.mine), h('div', { class: 'order-text' }, h('b', { class: 'order-name', text: deed.name }), words())],
    [seal(), votes()],
  );
}
const offersBoard = () => h('div', { class: 'orders-board bet-board bet-offers' }, offered.map(offerNote));
const offers = () => part(NEXT, 'Głosujecie do niedzieli. Cel jest podany na osobę.', offersBoard());
// The same folded to a row, while the bet goes on.
const offersRow = () => wayButton('ballot', NEXT, `prowadzi: ${leading.name}`, () => noteWindow({ look: 'list', label: 'Głosujecie do niedzieli, cel na osobę', title: NEXT }, offersBoard()));

// --- What each has done ---------------------------------------------------------------

function doers() {
  const { part: most } = DEEDS.hunts;
  const tile = (one) =>
    h(
      'li',
      { class: `people-tile${one === own ? ' people-tile--own' : ''}` },
      h('span', { class: 'people-frame' }, face(one)),
      fillBar(one.done, most),
      h('b', { class: `people-name${one.name.length > 12 ? ' people-name--long' : ''}`, text: breaking(one.name) }),
      h('span', { class: `bet-done${one.done >= most ? ' is-whole' : ''}`, text: `${formatNumber(one.done)}/${formatNumber(most)}` }),
    );
  return part('Kto ile zrobił', 'Kto zrobi więcej, niż musi, nadrabia za innych.', h('ul', { class: 'people-grid bet-doers' }, SIGNED.map(tile)));
}

// --- The window of signing --------------------------------------------------------------

// `signed`: how many have signed before; the goal grows by one's own part.
function openSigning(deed, signed) {
  const [stake, won, lost] = [h('b', {}), h('b', {}), h('b', {})];
  const sign = h('button', { type: 'button', class: 'order-button', onClick: closeSheet });
  const slider = h('input', { type: 'range', class: 'duration-slider bet-slider', min: STAKE.least, max: STAKE.most, step: 100, 'aria-label': 'Twoja stawka', onInput: () => draw() });
  slider.value = STAKE.most;
  function draw() {
    const amount = Number(slider.value);
    slider.style.setProperty('--fill', `${((amount - STAKE.least) / (STAKE.most - STAKE.least)) * 100}%`);
    stake.textContent = gold(amount);
    won.textContent = gold(amount * (1 + deed.bonus / 100));
    lost.textContent = gold(amount);
    sign.textContent = `Podpisz i\u00a0postaw ${gold(amount)}`;
  }
  draw();
  const term = (name, amount) => h('p', {}, h('span', { text: name }), amount);
  const outcome = (look, picture, name, what, amount) => h('div', { class: `bet-outcome${look}` }, h('span', { class: 'bet-outcome-art', 'aria-hidden': 'true' }, art(picture, 32)), h('p', {}, h('strong', { text: name }), h('span', { text: what }), amount));
  noteWindow(
    { look: 'list bet-signing', title: '' },
    h('div', { class: 'bet-signing-head' }, seal(), h('div', {}, label('Cyrograf'), h('h2', { class: 'sheet-title', text: deed.name }))),
    h('div', {}, taskLine(deed, signed + 1), line(deed.small, 'bet-small')),
    h('div', { class: 'bet-terms' }, term('Twoja część', h('b', { text: goalOf(deed, deed.part) })), term('Twoja stawka', stake)),
    h('div', {}, slider, line(`Najwięcej ${gold(STAKE.most)}. Tyle przynosi osiem godzin wypraw na Twoim poziomie.`, 'order-fact')),
    h('div', { class: 'bet-outcomes' }, outcome('', 'labyrinth/room-treasure', 'Gdy się uda', 'zgarniesz', won), outcome(' bet-outcome--lost', 'materials/cursed-coin', 'Gdy się nie uda', 'Czart weźmie', lost)),
    sign,
    line('Podpisu nie da się cofnąć.', 'order-fact bet-signing-last'),
  );
}

// --- The idea in eight sentences --------------------------------------------------------

const rulesBoard = () =>
  h(
    'ul',
    { class: 'orders-board bet-rules' },
    RULES.map(({ name, art: picture, text }) =>
      h('li', { class: 'order-note bet-rule' }, h('span', { class: 'order-nail', 'aria-hidden': 'true' }), h('div', { class: 'bet-rule-head' }, h('span', { class: 'order-pic', 'aria-hidden': 'true' }, art(picture, 32)), h('b', { class: 'order-name', text: name })), line(text)),
    ),
  );
// The same in the game's own „Jak to działa?”.
const openHow = () =>
  noteWindow(
    { look: 'list', label: TITLE, title: 'Jak to działa?' },
    h('ul', { class: 'bet-how' }, RULES.map(({ name, art: picture, text }) => h('li', {}, h('span', { 'aria-hidden': 'true' }, art(picture, 32)), h('div', {}, h('b', { text: name }), line(text))))),
  );
const how = () => wayButton('help', 'Jak to działa?', null, openHow);
