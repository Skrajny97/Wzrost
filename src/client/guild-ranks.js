// MAKIETA (?makieta=ludzie): the guild's own ranks (guild-people.js): the board with a
// note for each rank, a rank opened to name it, seal it and tick what it may do, and
// another rank given to a member.

import { fill, h, icon } from './dom.js';
import { OWN_RANKS, RANKS, RIGHTS, SEALS } from './guild-people-fixture.js';
import { art, face, holders, rankMark, rankOf, sealArt } from './guild-people-parts.js';
import { emptyPlace, noteCard, noteWindow } from './note-board.js';
import { held } from './threads.js';
import { closeSheet, howItWorks } from './ui.js';

// The faces of who has a rank on its note, at most.
const FACES = 4;
const rightOf = (id) => RIGHTS.find((right) => right.id === id);

export function ranksBoard() {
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
export function openGiving(one, given) {
  let chosen = rankOf(one);
  const list = h('div', { class: 'people-giving' });
  const may = h('div', { class: 'people-giving-may' });
  const give = h('button', { type: 'button', class: 'order-button', onClick: () => given() });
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
