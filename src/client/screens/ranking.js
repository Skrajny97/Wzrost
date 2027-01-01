// The Ranking in the Społeczność, in two tabs (the author: "381 A"):
// "Postacie", the Ranking postaci (src/server/community.js): the characters
// highest by their own level, by their class's or by their highest
// profession's, or by one profession picked from a list under "Poziom
// Profesji" (975 B), in each order all classes or the one picked from the
// list "Klasa" (24.11.2026), the levels in their columns (the profession's
// with its icon, in its own order), and the player's own place among all of
// them; a tap on a name shows that character (profile.js). "Wieże" (#531,
// the author, 20.12.2026: „ranking wieży: solo i przymierzy”): the
// characters by the highest floor won in the Wieża Solo or the Wieża
// Przymierzy, picked over the table, all classes or one, the same way.
// "Gildie"
// (src/server/guild-fame.js): the guilds by their Sława of this week or
// from the start ("Ten tydzień", "Od początku"), each with its place, its
// tag and name, its members and its Sława, the character's own guild lit
// and its place above, and how the Sława is counted under "Jak to działa?".
// Both come a page at a time (the author, 10.11.2026: „Ranking max 50
// postaci + przewijanie listy na dalsze pozycje strona po stronie”): at
// most 50 rows, "‹ Poprzednie" and "Następne ›" with the places shown
// ("Miejsca 51–100 z 1234") over and under the table, and "Moje miejsce"
// ("Moja gildia"), which opens the page with the own row lit and brings it
// into sight. The tabs have the look of the Społeczność's row of parts, and
// the one shown last on the device opens first.

import { classSprite, professionSprite } from '../art.js';
import { classArt } from '../class-art.js';
import { crestMark } from '../crest.js';
import { fill, h, icon } from '../dom.js';
import { formatNumber } from '../format.js';
import { howButton } from '../how.js';
import { t } from '../i18n.js';
import { CLASS_ICONS } from '../icons.js';
import { partRow } from '../part-row.js';
import { pickList } from '../pick-list.js';
import { openProfile } from '../profile.js';
import { rankingPage } from '../ranking-pages.js';
import { call, state } from '../state.js';
import { openGuildCard } from '../guild-apply.js';
// [Chata]
import { visitHouse } from './house.js';
// [/Chata]
import { framedName, guildTag, tagAndCrest, withButton } from '../ui.js';

// The orders and their columns, their words shown in the page's language
// (t()).
const ORDERS = [
  { id: 'level', name: 'Poziom postaci', column: 'Poziom' },
  { id: 'class', name: 'Poziom klasy', column: 'Klasa' },
  { id: 'profession', name: 'Poziom Profesji', column: 'Profesja', own: true },
];

const TAB_KEY = 'insight-ranking-tab';
// The scene of each ranking in the row of pictures (part-row.js).
const PART_ART = {
  characters: { art: 'ranking-characters' },
  towers: { art: 'ranking-towers', at: '50% 0' },
  guilds: { art: 'ranking-guilds', at: '50% 0' },
  // [Chata]
  houses: { art: 'ranking-houses' },
  // [/Chata]
};
// The Wieże wear the icon they have in the Walka (combat-modes.js).
const TAB_ICONS = { characters: 'person', towers: 'evolution', guilds: 'banner' };
// [Chata]
// The Chaty by their Wystrój, a list in one order alone, where the game has
// houses; a tap on the number opens the house (screens/house.js).
const HOUSES = { id: 'house', name: 'Wystrój', column: 'Wystrój' };
// [/Chata]
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// A profession's level with its icon beside it.
const professionLevel = (profession) =>
  profession && h('span', { class: 'ranking-profession' }, professionSprite(profession.id) ?? icon(profession.id === 'cultivation' ? 'spirit' : 'leaf', { size: 14 }), formatNumber(profession.level));

// Scrolls the page so `element` shows between the bars that stay over it
// (the top bar above, a phone's menu below): its top just below the top
// bar, or with `middle` its middle in the middle of what is left of the
// screen. An element in sight already stays where it is, unless `middle`.
function bringIntoSight(element, middle = false) {
  const bars = document.getElementById('topbar');
  const covered = Math.max(0, bars?.getBoundingClientRect().bottom ?? 0);
  // The menu runs along the bottom of a phone's screen (on a computer, down
  // its left side).
  const menu = document.getElementById('nav-main')?.getBoundingClientRect();
  const foot = menu && menu.height > 0 && menu.top > window.innerHeight / 2 ? menu.top : window.innerHeight;
  const box = element.getBoundingClientRect();
  if (!middle && box.top >= covered && box.top < foot) return;
  const shift = middle ? box.top - covered - Math.max(0, (foot - covered - box.height) / 2) : box.top - covered - 8;
  window.scrollTo({ top: Math.max(0, window.scrollY + shift) });
}

// The turns of the pages of a ranking's answer: "‹ Poprzednie", the places
// shown and "Następne ›", each asking for its page (`go`, by its offset);
// nothing while all the rows fit on one page.
function pager(answer, go) {
  const page = rankingPage(answer);
  if (page.previous === null && page.next === null) return null;
  const turn = (text, offset, className) =>
    h('button', {
      type: 'button',
      class: `button button--world button--small ranking-turn ${className}`,
      text,
      disabled: offset === null,
      onClick: (event) => withButton(event.currentTarget, () => go(offset)),
    });
  return h(
    'nav',
    { class: 'ranking-pager', 'aria-label': t('Strony rankingu') },
    turn(t('‹ Poprzednie'), page.previous, 'ranking-turn--back'),
    h('span', { class: 'ranking-range', text: t('Miejsca {from}–{to} z {total}', { from: formatNumber(page.from), to: formatNumber(page.to), total: formatNumber(answer.total) }) }),
    turn(t('Następne ›'), page.next, 'ranking-turn--on'),
  );
}

// The line over the table: the own place in words, and, when the ranking
// has more than one page, the button that opens the page holding it
// (`label`: "Moje miejsce", "Moja gildia"); nothing without a place.
function placeLine(text, answer, label, go) {
  if (!text) return null;
  const page = rankingPage(answer);
  const turns = page.previous !== null || page.next !== null;
  return h(
    'div',
    { class: 'ranking-place-line' },
    h('p', { class: 'ranking-place', text }),
    turns &&
      page.mine !== null &&
      h('button', {
        type: 'button',
        class: 'button button--system button--small ranking-mine',
        text: label,
        onClick: (event) => withButton(event.currentTarget, () => go(page.mine, { mine: true })),
      }),
  );
}

export function mountRanking(container) {
  const names = { ...state.content.guildFame.tabs };
  const icons = { ...TAB_ICONS };
  // [Chata]
  if (state.content.house) {
    names.houses = t('Chaty');
    icons.houses = 'house';
  }
  // [/Chata]
  const ids = Object.keys(icons);
  const row = h('div', { class: 'ranking-parts' });
  const body = h('div', { class: 'ranking-body' });
  fill(container, row, body);
  let current = null;
  let part = null;
  function show(id) {
    current = id;
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {
      // Remembered for this visit only.
    }
    part?.unmount();
    fill(body);
    part = id === 'guilds' ? mountGuildRanking(body) : mountCharacterRanking(body, id);
    fill(row, partRow(ids.map((tab) => ({ id: tab, name: names[tab], ...PART_ART[tab] })), { open: current, label: t('Ranking'), onPick: show }));
  }
  let kept = null;
  try {
    kept = localStorage.getItem(TAB_KEY);
  } catch {
    // The first tab, then.
  }
  show(ids.includes(kept) ? kept : ids[0]);
  return {
    unmount() {
      part?.unmount();
    },
  };
}

// One ranking's list, a page at a time: `ask(offset)` is the address of the
// page from `offset` in the order picked now (its key `key()`), and `draw`
// lays an answer out in `board` and the line over it. A page asked for
// comes only while the order is still the one it was asked in; the page
// turned brings the board's top into sight, and "Moje miejsce" its own
// row, lit, into the middle of the screen.
function pagedList({ ask, key, draw, board }) {
  let gone = false;
  async function load(offset = 0, { mine = false, turned = false } = {}) {
    const asked = key();
    let answer;
    try {
      answer = await call('GET', ask(offset));
    } catch (error) {
      if (!gone && asked === key()) fill(board, h('p', { class: 'chat-error', role: 'status', text: error.message }));
      return;
    }
    if (gone || asked !== key()) return;
    draw(answer);
    const own = mine && board.querySelector('.ranking-own');
    if (own) bringIntoSight(own, true);
    else if (turned) bringIntoSight(board);
  }
  return {
    load,
    // A page turn from the pager, or "Moje miejsce".
    go: (offset, { mine = false } = {}) => load(offset, { mine, turned: !mine }),
    unmount() {
      gone = true;
    },
  };
}

// The characters' ranking, or in the tab `towers` the Wieże's: its orders over
// the table (the levels, or the towers by the floor won), the class picked
// and the table, a page at a time.
function mountCharacterRanking(container, tab) {
  const towers = tab === 'towers';
  // A tower's name comes in the page's language already (its content).
  let orders = towers ? state.content.rankingTowers.map((tower) => ({ id: `tower-${tower.id}`, label: tower.name, column: 'Piętro' })) : ORDERS;
  // [Chata]
  if (tab === 'houses') orders = [HOUSES];
  // [/Chata]
  let by = orders[0].id;
  // Under "Poziom Profesji": one profession's ranking, or null for the
  // highest of each character's (the author, 15.11.2026: „by można było
  // wybrac podkategorie czyli konkretne Profesje”; the list of 975 B).
  let profession = null;
  // In every order: one class's characters, whatever their evolution, or
  // null for all of them (gracz poz. 45 through the author, 24.11.2026:
  // „żeby wiedzieć np. czy się jest najlepszym klerykiem”).
  let classId = null;
  const switcher = h(
    'div',
    { class: `segmented ranking-by${towers ? ' ranking-by--towers' : ''}`, role: 'group', 'aria-label': t('Kolejność rankingu') },
    orders.map((order) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        dataset: { by: order.id },
        text: order.label ?? t(order.name),
        onClick: () => {
          if (by === order.id) return;
          by = order.id;
          pressed();
          list.load(0);
        },
      }),
    ),
  );
  const choices = h('div', { class: 'ranking-choices' });
  const place = h('div', { class: 'ranking-place-box' });
  const board = h('div', { class: 'card ranking' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  // One order alone needs no choice.
  fill(container, orders.length > 1 && switcher, choices, place, board);
  const pressed = () => {
    for (const option of switcher.children) option.setAttribute('aria-pressed', String(option.dataset.by === by));
  };
  const asked = () => [by === 'profession' && profession ? `by=profession&profession=${profession}` : `by=${by}`, classId && `class=${classId}`].filter(Boolean).join('&');
  const list = pagedList({ ask: (offset) => `/api/ranking?${asked()}&offset=${offset}`, key: asked, draw: show, board });

  // A list to open as on the Targowisko (975 B), in the game's look
  // (pick-list.js), its label over it: the options ({ id, name }, the first
  // with the id null), the one picked now and what a pick does.
  const choiceList = (id, label, options, picked, choose) => pickList({ id, label, options, picked, onPick: choose });

  // The lists over the table in the page's language: the class, "Wszystkie
  // klasy" or one of the game's (its content), and under "Poziom Profesji",
  // from the answer, the profession, "Najwyższa" (the highest of each
  // character's, as before) or one of them.
  function drawChoices(professions) {
    fill(
      choices,
      h(
        'div',
        { class: 'ranking-classes', role: 'group', 'aria-label': t('Klasa') },
        [{ id: null, name: t('Wszystkie klasy') }, ...state.content.classes].map((one) =>
          h(
            'button',
            {
              type: 'button',
              class: 'ranking-class',
              'aria-pressed': String(one.id === classId),
              'aria-label': one.name,
              onClick: () => {
                if (one.id === classId) return;
                classId = one.id;
                drawChoices(professions);
                list.load(0);
              },
            },
            h('span', { class: 'ranking-class-art', 'aria-hidden': 'true' }, classSprite(one.id ?? 'every') ?? classArt(one.id)),
            h('span', { class: 'ranking-class-name', 'aria-hidden': 'true', text: one.id ? one.name : t('Wszystkie') }),
          ),
        ),
      ),
      by === 'profession' &&
        professions &&
        choiceList('ranking-profession', t('Profesja'), [{ id: null, name: t('Najwyższa') }, ...professions], profession, (id) => {
          if (id === profession) return;
          profession = id;
          list.load(0);
        }),
    );
  }

  function show(answer) {
    const { rows, place: own } = answer;
    drawChoices(answer.professions);
    fill(place, placeLine(own ? t('Twoje miejsce: {place}.', { place: formatNumber(own) }) : '', answer, t('Moje miejsce'), list.go));
    const sorted = (id) => (id === by ? 'ranking-sorted' : undefined);
    // A column of its own order shows only there; the other tabs have the
    // level and what they are ordered by: the floor of the tower picked, say.
    const columns = tab === 'characters' ? ORDERS.filter((order) => !order.own || order.id === by) : [ORDERS[0], orders.find((order) => order.id === by)];
    const cell = {
      level: (row) => formatNumber(row.level),
      class: (row) => formatNumber(row.classLevel),
      profession: (row) => professionLevel(row.profession),
      // [Chata]
      house: (row) => h('button', { type: 'button', class: 'name-button ranking-house', 'aria-label': t('Chata: {name}', { name: row.name }), text: formatNumber(row.decor), onClick: () => visitHouse(row.name) }),
      // [/Chata]
    };
    fill(
      board,
      pager(answer, list.go),
      rows.length === 0
        ? h('p', { class: 'muted', text: t('Nikogo tu jeszcze nie ma.') })
        : h(
            'table',
            { class: 'ranking-table' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                h('th', { scope: 'col', 'aria-label': t('Miejsce'), text: '#' }),
                h('th', { scope: 'col', text: t('Postać') }),
                columns.map((order) => h('th', { scope: 'col', class: sorted(order.id), 'aria-sort': order.id === by ? 'descending' : undefined, text: t(order.column) })),
              ),
            ),
            h(
              'tbody',
              {},
              rows.map((row) =>
                h(
                  'tr',
                  { class: row.own ? 'ranking-own' : undefined },
                  h('td', { class: 'ranking-number', text: formatNumber(row.place) }),
                  h(
                    'td',
                    { class: 'ranking-name' },
                    // The name keeps its room; the tag, the mark and the
                    // title go under it when the line is short (24.11.2026).
                    h(
                      'span',
                      { class: 'ranking-who ranking-who--parts' },
                      icon(CLASS_ICONS[row.classId] ?? 'person', { size: 14, className: 'chat-class' }),
                      framedName(
                        h('button', {
                          type: 'button',
                          class: 'chat-name',
                          text: row.name,
                          'aria-label': t('{name}: zobacz postać', { name: row.name }),
                          onClick: (event) => withButton(event.currentTarget, () => openProfile(row.name)),
                        }),
                        row.nameColor,
                      ),
                      tagAndCrest(row.guildTag, row.guildCrest),
                      row.role && h('span', { class: `chat-role chat-role--${row.role}`, text: `(${row.role})` }),
                      // The title of an achievement it wears (1036.3 B).
                      row.title && h('span', { class: 'ranking-title', text: row.title }),
                      // The title of a fallen World Boss it wears for a week (1224 A).
                      row.bossTitle && h('span', { class: 'ranking-title ranking-title--boss' }, icon('trophy', { size: 12 }), h('span', { text: row.bossTitle })),
                    ),
                  ),
                  columns.map((order) => h('td', { class: sorted(order.id) }, (cell[order.id] ?? ((one) => formatNumber(one.floor)))(row))),
                ),
              ),
            ),
          ),
      rows.length > 0 && pager(answer, list.go),
    );
  }

  pressed();
  // The class's list from the start, not only with the first answer.
  drawChoices(null);
  list.load(0);
  return { unmount: list.unmount };
}

// The guilds by their Sława: this week's or all of it, the place of the
// character's guild, and how the Sława is counted.
function mountGuildRanking(container) {
  const periods = state.content.guildFame.periods;
  let period = 'week';
  const switcher = h(
    'div',
    { class: 'segmented ranking-period', role: 'group', 'aria-label': t('Okres rankingu gildii') },
    Object.entries(periods).map(([id, name]) =>
      h('button', {
        type: 'button',
        class: 'segmented-option',
        dataset: { period: id },
        text: name,
        onClick: () => {
          if (period === id) return;
          period = id;
          pressed();
          list.load(0);
        },
      }),
    ),
  );
  const place = h('div', { class: 'ranking-place-box' });
  const board = h('div', { class: 'card ranking ranking-guilds' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, switcher, place, board);
  const pressed = () => {
    for (const option of switcher.children) option.setAttribute('aria-pressed', String(option.dataset.period === period));
  };
  const list = pagedList({ ask: (offset) => `/api/ranking/guilds?period=${period}&offset=${offset}`, key: () => period, draw: show, board });

  function show(answer) {
    const { rows, texts } = answer;
    const { columns } = texts;
    fill(place, placeLine(answer.place ? filled(texts.own, { place: formatNumber(answer.place) }) : '', answer, t('Moja gildia'), list.go));
    fill(
      board,
      h('p', { class: 'muted', text: texts.lead }),
      howButton({ label: t('Sława gildii'), rules: texts.how }),
      rows.length === 0
        ? h('p', { class: 'muted', text: texts.empty })
        : [
            pager(answer, list.go),
            h(
              'table',
              { class: 'ranking-table' },
              h(
                'thead',
                {},
                h(
                  'tr',
                  {},
                  h('th', { scope: 'col', 'aria-label': t('Miejsce'), text: columns.place }),
                  h('th', { scope: 'col', text: columns.guild }),
                  // On a phone an icon, so that a guild's name with its crest
                  // stays on one line.
                  h('th', { scope: 'col', class: 'ranking-members', 'aria-label': columns.members }, h('span', { text: columns.members }), icon('people', { size: 18 })),
                  h('th', { scope: 'col', class: 'ranking-sorted', 'aria-sort': 'descending', text: columns.fame }),
                ),
              ),
              h(
                'tbody',
                {},
                rows.map((row) =>
                  h(
                    'tr',
                    { class: row.own ? 'ranking-own' : undefined },
                    h('td', { class: 'ranking-number', text: formatNumber(row.place) }),
                    // The crest, the name and the tag, which goes under a long name.
                    h(
                      'td',
                      { class: 'ranking-name' },
                      h(
                        'span',
                        { class: 'ranking-who ranking-who--guild' },
                        crestMark(row.crest, { guild: row.tag }),
                        h('button', { type: 'button', class: 'chat-name ranking-guild', text: row.name, 'aria-label': t('{name}: zobacz gildię', { name: row.name }), onClick: (event) => withButton(event.currentTarget, () => openGuildCard(row.id)) }),
                        guildTag(row.tag),
                      ),
                    ),
                    h('td', { text: formatNumber(row.members) }),
                    h('td', { class: 'ranking-sorted', text: formatNumber(row.fame) }),
                  ),
                ),
              ),
            ),
            pager(answer, list.go),
          ],
    );
  }

  pressed();
  list.load(0);
  return { unmount: list.unmount };
}
