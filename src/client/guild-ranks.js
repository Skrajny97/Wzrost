// The ranks of a guild (#/gildia/ranks; src/server/guild-ranks.js; DECISIONS.md, „Gildia:
// członkowie, karta członka i własne rangi”, 4010; the look the author accepted on
// 31.12.2026), where GUILD_PEOPLE is on: a board of notes, as the Osada's Tablica zleceń,
// with a note for each rank: its seal, those who have it and what it may do in a few words.
// A tap opens the rank with a tile for each thing one may do in a guild, ticked where this
// rank may. The leader names it there, seals it and ticks, makes another one on the empty
// place and takes one away; the others see the same without the buttons.
//
// Another rank is given on a member's card (guild-people.js), in openGiving: the ranks as on
// the board, what the one chosen may do, and the leader's as the way to hand the guild over.
//
// The rights, the seals and the words come with the game's content (`guildPeople`), the
// ranks with who has them from the server, each time anew.

import { fill, h, icon } from './dom.js';
import { art, breaking, face, rankMark, sealArt } from './guild-people-parts.js';
import { hermitHeading } from './hermit.js';
import { leaveView } from './history.js';
import { howButton } from './how.js';
import { emptyPlace, noteCard, noteWindow } from './note-board.js';
import { call, state } from './state.js';
import { held, loading } from './threads.js';
import { closeSheet, confirmAction, toast, withButton } from './ui.js';

const RANKS = '/api/guild/ranks';
const MEMBERS_PAGE = '#/gildia/members';
// The views' depth in the browser's history, the gród's (guild-board.js).
const HISTORY_KEY = 'gildia';
// The faces of who has a rank on its note, at most, and their names in its window.
const FACES = 4;
const NAMES = 6;
// The names of what it may do on its note, at most.
const TOLD = 4;

const rules = () => state.content.guildPeople;
const words = () => rules().texts;
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
// A long word of a rank's name breaks where it can, with a hyphen, as words do.
const broken = (name) => name.split(' ').map((word) => breaking(word).replace('\u200b', '\u00ad')).join(' ');
const long = (name) => name.length > 12;

// --- What a rank may do, in words ----------------------------------------------

// The things that every member usually may, told only of a rank that may nothing else.
const USUAL = ['chest', 'forum'];
const joined = (first, second) => {
  // A name of its own keeps its capital; „Herb i opis” has its „i” already.
  const next = second.proper ? second.name : `${second.name.charAt(0).toLowerCase()}${second.name.slice(1)}`;
  return [first.name, second.name].some((name) => name.includes(words().pair.replace(/\{\w+\}/g, ''))) ? `${first.name}, ${next}` : filled(words().pair, { first: first.name, second: next });
};
function listed(rights) {
  const names = rights.map(({ name }) => name);
  if (names.length === 0) return words().none;
  if (names.length === 2) return joined(...rights);
  if (names.length <= TOLD) return names.join(', ');
  return filled(words().more, { names: names.slice(0, TOLD - 1).join(', '), count: names.length - TOLD + 1 });
}
// The line of a rank's note.
export function sumOf(rank) {
  const { rights, texts, noviceDays } = rules();
  if (rank.id === 'leader') return texts.leader;
  if (rank.may.length === rights.length) return texts.all;
  const may = rights.filter(({ id }) => rank.may.includes(id));
  const more = may.filter(({ id }) => !USUAL.includes(id));
  if (more.length > 0 && rank.id !== 'member' && rank.id !== 'novice') return listed(more);
  const sum = may.length === 1 ? filled(texts.only, { name: may[0].name }) : listed(may);
  // „przez 3 dni” stays together.
  return rank.id === 'novice' ? filled(texts.days, { sum, days: noviceDays }).replace(/ (\d+) /, '\u00a0$1\u00a0') : sum;
}

// --- The board -------------------------------------------------------------------

export function mountGuildRanks(container) {
  const back = (hash) => leaveView(hash, 1, HISTORY_KEY);
  const board = ranksBoard();
  fill(container, hermitHeading(words().title, state.content.guildBoard.partNames.members, MEMBERS_PAGE, back), h('div', { class: 'people-page' }, board));
  return { unmount: () => board.remove() };
}

// The board as the last look had it, so that the next one is drawn at once; `of`: whose, and
// in which guild.
let told = { of: null, view: null };

// The board of the ranks, which asks the server for them by itself.
function ranksBoard() {
  const element = h('div', { class: 'stack' });
  if (!rules()) return element;
  const of = `${state.character.id} ${state.character.guildTag}`;
  if (told.of !== of) told = { of, view: null };
  // An answer with the ranks anew, after a change too.
  const show = (view) => {
    told.view = view;
    draw();
  };
  const load = async () => show(await call('GET', RANKS));
  const open = (rank) => openRank(rank, { view: told.view, show, load });

  function note(rank) {
    const { people } = rank;
    const more = people.length > FACES;
    const sum = sumOf(rank);
    return noteCard({ id: rank.id, look: `people-note${rank.id === 'leader' ? ' order-note--day' : ''}`, label: `${rank.name}. ${sum}`, open: () => open(rank) }, [
      h(
        'div',
        { class: 'people-note-head' },
        rankMark(rank, 40),
        h(
          'div',
          {},
          h('b', { class: `order-name${long(rank.name) ? ' people-note-name--long' : ''}`, text: broken(rank.name) }),
          h('span', { class: 'people-note-who' }, people.slice(0, more ? FACES - 1 : FACES).map((one) => h('span', { class: 'people-small' }, face(one))), more && h('span', { class: 'order-count', text: `+${people.length - FACES + 1}` })),
        ),
      ),
      h('p', { class: 'people-note-may', text: held(sum) }),
    ]);
  }

  function draw() {
    const { leads, ranks } = told.view;
    const { most } = rules().own;
    const own = ranks.filter((rank) => !rank.standing).length;
    const fresh = () =>
      emptyPlace(
        'people-new',
        h('button', { type: 'button', class: 'order-open', 'aria-haspopup': 'dialog', 'aria-label': words().fresh, onClick: () => open(null) }),
        icon('plus', { size: 26 }),
        h('p', {}, h('b', { text: words().fresh }), h('span', { text: filled(words().count, { count: own, most }) })),
      );
    fill(element, h('div', { class: 'orders-board people-board' }, ranks.map(note), leads && own < most && fresh()), howButton({ label: words().title, rules: words().how }));
  }

  if (told.view) draw();
  else fill(element, loading());
  load().catch((error) => {
    if (told.view) toast(error.message);
    else fill(element, h('p', { class: 'muted', role: 'status', text: error.message }));
  });
  return element;
}

// --- A rank opened -----------------------------------------------------------------

const label = (text) => h('p', { class: 'order-label', text });
const nameLine = (name, shown) => h('p', { class: `people-charter-name${long(name) ? ' people-charter-name--long' : ''}`, text: shown });

// Those who have it, the first of them by name.
function whoHas({ people }) {
  const names = people.map((one) => one.name);
  if (names.length === 0) return words().nobody;
  return names.length > NAMES ? filled(words().more, { names: names.slice(0, NAMES - 1).join(', '), count: names.length - NAMES + 1 }) : names.join(', ');
}

// A tile for each thing one may do, those of `may` ticked, under the question of them all
// (`asked`); a tap ticks where `onTick` is there to hear of it.
const tiles = (may, asked, onTick) =>
  h(
    'div',
    { class: 'people-rights', role: 'group', 'aria-label': asked },
    rules().rights.map((right) =>
      h(
        'button',
        { type: 'button', class: 'people-right', 'aria-pressed': String(may.has(right.id)), disabled: !onTick, onClick: onTick ? () => onTick(right.id) : null },
        h('span', { class: 'people-right-art', 'aria-hidden': 'true' }, art(right.art, 32), may.has(right.id) && h('span', { class: 'order-mark order-mark--whole' }, icon('check', { size: 12 }))),
        h('span', { class: 'people-right-text' }, h('b', { text: right.name }), h('small', { text: held(right.line) })),
      ),
    ),
  );

// `rank`: one of the board's, or null for a new one, which begins with what every member
// usually may. `board`: its answer, how it takes another and how it asks for it anew.
// `kept`: what the leader had there before the question whether to take the rank away.
function openRank(rank, board, kept = {}) {
  const { leads, ranks } = board.view;
  const changes = leads && rank?.id !== 'leader';
  const own = !rank?.standing;
  const { seals: all } = rules();
  const asked = rank ? filled(words().may, { name: rank.name }) : words().mayFresh;
  const takenBy = (id) => ranks.some((other) => other.id !== rank?.id && other.seal === id);
  let seal = kept.seal ?? (rank ? rank.seal : all.find(({ id }) => !takenBy(id))?.id);
  const may = new Set(kept.may ?? rank?.may ?? USUAL);

  const mark = h('div', { class: 'people-charter-seal' });
  const seals = h('div', { class: 'people-seals', role: 'group', 'aria-label': words().seal });
  const rights = h('div', {});
  const name =
    own && changes &&
    h('input', { type: 'text', class: 'people-charter-name', value: kept.name ?? rank?.name ?? '', maxlength: String(rules().own.name.max), placeholder: words().example, 'aria-label': words().name, autocomplete: 'off', autocapitalize: 'sentences', enterkeyhint: 'done', onInput: () => fit() });
  const fit = () => name && name.classList.toggle('people-charter-name--long', long(name.value));

  const draw = () => {
    mark.classList.toggle('people-charter-seal--wax', Boolean(seal));
    fill(mark, seal ? sealArt(seal, 80) : rankMark(rank, 56));
    fill(
      seals,
      all.map((one) => h('button', { type: 'button', class: 'people-seal-pick', 'aria-pressed': String(one.id === seal), 'aria-label': one.name, disabled: takenBy(one.id), onClick: () => ((seal = one.id), draw()) }, sealArt(one.id))),
    );
    fill(rights, tiles(may, asked, changes && ((id) => (may.delete(id) || may.add(id), draw()))));
  };
  draw();
  fit();

  // What the window says of the rank, to the server; the board is drawn anew with the
  // answer, and also where something there has changed meanwhile.
  const said = () => ({ ...(rank && { rank: rank.id }), ...(own && { name: name.value, seal }), rights: [...may] });
  const send = (path, body) => async () => {
    let answer;
    try {
      answer = await call('POST', path, body());
    } catch (error) {
      if ([403, 404, 409].includes(error.status)) await board.load().catch(() => {});
      if (['no_rank', 'not_allowed', 'no_guild'].includes(error.code)) closeSheet();
      throw error;
    }
    board.show(answer);
    closeSheet();
    toast(answer.text);
  };
  const save = send(rank ? `${RANKS}/change` : RANKS, said);
  async function remove() {
    const sure = await confirmAction({ title: filled(words().removeAsk, { name: rank.name }), text: rank.people.length > 0 ? words().removeText : words().removeNobody, confirmLabel: words().remove, danger: true });
    if (!sure) return openRank(rank, board, { name: name.value, seal, may: [...may] });
    return send(`${RANKS}/remove`, () => ({ rank: rank.id }))();
  }
  const button = (text, run, look = '') => h('button', { type: 'button', class: `order-button${look}`, text, onClick: (event) => withButton(event.currentTarget, run) });

  noteWindow(
    { look: 'list people-charter', title: '' },
    h(
      'div',
      { class: 'people-charter-head' },
      mark,
      h('div', {}, label(rank ? words().rank : words().fresh), name ? h('label', { class: 'people-charter-field' }, name, icon('pencil', { size: 18 })) : nameLine(rank.name, broken(rank.name)), rank && h('p', { class: 'order-fact', text: held(whoHas(rank)) })),
    ),
    own && changes && seals,
    h('h3', { class: 'order-gives-title', text: asked }),
    rights,
    changes && h('div', { class: 'people-charter-foot' }, button(rank ? words().save : words().add, save), rank && own && button(words().remove, remove, ' order-button--quiet')),
  );
}

// --- Another rank for a member -------------------------------------------------------

// What the rank chosen may do: in a word where that is everything, else each with its
// picture.
function mayList(rank, name) {
  const { rights, texts } = rules();
  if (rank.id === 'leader') return h('p', { class: 'order-fact', text: held(filled(texts.handMay, { name })) });
  if (rank.may.length === rights.length || rank.may.length === 0) return h('p', { class: 'order-fact', text: held(`${rank.may.length === 0 ? texts.none : texts.all}.`) });
  return h(
    'ul',
    { class: 'people-may' },
    rights.filter(({ id }) => rank.may.includes(id)).map((right) => h('li', {}, h('span', { class: 'people-right-art', 'aria-hidden': 'true' }, art(right.art, 32)), h('span', { text: right.name }))),
  );
}

/**
 * The window in which the leader gives a member another rank: the ranks as on the board but
 * the Nowicjusz's, the one chosen lit. `member`: one of the guild's as its page has them
 * (`id`, `name`, `rankId` and how it looks). `done(answer)`: after it, with the Gildia anew,
 * or without an answer where the rank stays as it was; without `done` the window closes.
 */
export async function openGiving(member, done = null) {
  const over = (answer) => (done ? done(answer) : closeSheet());
  const now = member.rankId ?? member.rank;
  let ranks;
  let chosen;
  const load = async () => {
    ({ ranks } = await call('GET', RANKS));
    chosen = ranks.find(({ id }) => id === (chosen?.id ?? now)) ?? ranks.find(({ id }) => id === 'member');
  };
  try {
    await load();
  } catch (error) {
    toast(error.message);
    return;
  }

  const list = h('div', { class: 'people-giving' });
  const may = h('div', { class: 'people-giving-may' });
  const give = h('button', { type: 'button', class: 'order-button', onClick: (event) => withButton(event.currentTarget, given) });
  const draw = () => {
    fill(
      list,
      ranks
        .filter(({ id }) => id !== 'novice')
        .map((rank) =>
          h(
            'button',
            { type: 'button', class: 'people-give', 'aria-pressed': String(rank === chosen), onClick: () => ((chosen = rank), draw()) },
            rankMark(rank, 40),
            h('span', {}, h('b', { class: long(rank.name) ? 'people-give-name--long' : null, text: broken(rank.name) }), rank.id === now && h('small', { text: words().now })),
          ),
        ),
    );
    fill(may, h('h3', { class: 'order-gives-title', text: filled(words().may, { name: chosen.name }) }), mayList(chosen, member.name));
    give.textContent = chosen.id === now ? words().keep : chosen.id === 'leader' ? words().hand : filled(words().give, { name: chosen.name });
  };
  const open = () =>
    noteWindow(
      { look: 'list people-charter', title: '' },
      h('div', { class: 'people-charter-head' }, h('span', { class: 'people-charter-face' }, face(member)), h('div', {}, label(words().fresh), nameLine(member.name, breaking(member.name)))),
      list,
      may,
      give,
    );

  async function given() {
    if (chosen.id === now) return over();
    const lead = chosen.id === 'leader';
    // The lead is asked about once more, as only the other one can give it back.
    if (lead && !(await confirmAction({ title: words().handAsk, text: held(filled(words().handText, { name: member.name })), confirmLabel: words().handSure, danger: true }))) return void open();
    try {
      const answer = await call('POST', lead ? '/api/guild/lead' : `${RANKS}/give`, { characterId: member.id, ...(!lead && { rank: chosen.id }) });
      toast(answer.text);
      return over(answer);
    } catch (error) {
      // The ranks as they are now, where they have changed meanwhile.
      if (error.status === 404 || error.status === 409) await load().then(draw, () => {});
      throw error;
    }
  }
  draw();
  open();
}
