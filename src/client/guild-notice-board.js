// The guild's Tablica in squares and notes, as the Osada's Tablica zleceń (the
// author, 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i generyczne
// musimy je powoli zmieniać na kafelki itp. ładniejsze, przystępniejsze GUI jak w
// Tablicy zleceń w Osadzie”; DECISIONS.md, „Tablica gildii w kafelkach”), in place of
// its two tabs (guild-board.js, mountPlace) where NOTICE_TILES is on: in the game
// from version 0.8.102.
//
// Its first page (#/gildia/notice), which the gród's Tablica opens: who keeps it, the
// guild's patron of the week from the Kącina, with the guild's bar and its chests, and
// two squares, the Próby and the Prośby, each with how much there is to do today. Each
// opens a page a view deeper, at the address its tab had (#/gildia/trials,
// #/gildia/requests), so the links and the narrator's lines lead there as before.

import { godBust, godSeal } from './art.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { guildRequests } from './guild-request-notes.js';
import { guildTrials } from './guild-trial-notes.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { t } from './i18n.js';
import { squareDoors } from './square-doors.js';
import { call, state } from './state.js';
import { toast } from './ui.js';

const GUILD = '#/gildia';
const HUB = `${GUILD}/notice`;
// The views' depth in the browser's history, the gród's (guild-board.js).
const HISTORY_KEY = 'gildia';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

/** The parts of the page this draws, as the address names them. */
export const NOTICE_PARTS = ['notice', 'trials', 'requests'];

// The two answers as the last page of the Tablica had them, so that the next one is
// drawn at once and does not jump; `of`: whose they are.
let told = { of: null };

// The board itself, as on the gród's planks, for a week without a patron.
// [Nowy Gród]
const BOARD = '/art/guild-court/notice.png';
// [Nowy Gród: else]
// const BOARD = '/art/guild-board/guild-notice.png';
// [/Nowy Gród]

export function mountNoticeBoard(container, part) {
  const words = state.content.guildNotice;
  const { places, partNames } = state.content.guildBoard;
  const place = places.find(({ id }) => id === 'notice');
  const nameOf = (id) => partNames[id] ?? state.content.guildTabs.find((tab) => tab.id === id)?.name ?? id;
  const back = (hash) => leaveView(hash, 1, HISTORY_KEY);
  const body = h('div', { class: 'stack notice-page' });
  if (part === 'notice') fill(container, hermitHeading(place.name, place.line, GUILD, back), body);
  else fill(container, hermitHeading(nameOf(part), place.name, HUB, back), body);

  if (told.of !== state.character.id) told = { of: state.character.id };
  let gone = false;
  let failure = null;
  const trials = guildTrials({ words, apply: (answer) => keep('trials', answer) });
  const requests = guildRequests({ words, apply: (answer) => keep('requests', answer) });
  const ASKED = { trials: ['/api/guild/trials', trials], requests: ['/api/guild/requests', requests] };
  function keep(id, answer) {
    told[id] = answer;
    ASKED[id][1].take(answer);
    draw();
  }
  const needed = part === 'notice' ? Object.keys(ASKED) : [part];
  for (const id of needed) if (told[id]) ASKED[id][1].take(told[id]);

  function draw() {
    if (gone) return;
    if (part === 'notice') return void fill(body, keeperCard(), doors());
    if (!told[part]) return void fill(body, h('p', { class: 'muted', text: failure ?? t('Wczytywanie…') }));
    fill(body, ASKED[part][1].page());
    if (part === 'requests') requests.seen();
  }

  // Who keeps the Tablica: the week's patron, half of whose trials hang on it, as
  // Bogumił's card stands over the Osada's; under it the guild's bar of the week.
  function keeperCard() {
    if (!told.trials) return h('section', { class: 'card' }, h('p', { class: 'muted', text: failure ?? t('Wczytywanie…') }));
    const patron = trials.patron();
    return h(
      'section',
      { class: 'card settlement-resident notice-keeper' },
      h(
        'div',
        { class: 'settlement-resident-head' },
        h('span', { class: 'settlement-resident-bust' }, patron ? [godBust(patron.id), h('span', { class: 'notice-keeper-seal' }, godSeal(patron.id))] : h('img', { class: 'notice-keeper-board', src: BOARD, alt: '', draggable: 'false' })),
        h(
          'div',
          {},
          h('p', { class: 'settlement-resident-name', text: patron ? filled(words.keeper, { god: patron.name }) : place.name }),
          h('p', { class: 'muted settlement-resident-story', text: patron ? patron.text : words.keeperNone }),
        ),
      ),
      trials.strip(),
    );
  }

  // The two squares, each with how much there is to do and the dot of its tab of before:
  // a chest to open, a gift to thank for or a request not seen yet.
  function doors() {
    const count = (text, number) => filled(text, { count: formatNumber(number) });
    const toDo = told.trials && trials.toDo();
    const toFill = told.requests && requests.toFill();
    return squareDoors(
      [
        { id: 'trials', art: 'guild-trials', name: nameOf('trials'), hash: `${GUILD}/trials`, note: told.trials && (toDo > 0 ? count(words.toDo, toDo) : words.allDone), dot: told.trials && trials.chests() > 0 ? t('do odebrania') : null },
        { id: 'requests', art: 'guild-requests', name: nameOf('requests'), hash: `${GUILD}/requests`, note: told.requests && (toFill > 0 ? count(words.toFill, toFill) : words.nobody), dot: told.requests && requests.news() ? t('do zrobienia') : null },
      ],
      { label: place.name, guide: 'notice-door', open: (event, hash) => openView(event, hash, HISTORY_KEY) },
    );
  }

  async function load(id) {
    try {
      const answer = await call('GET', ASKED[id][0]);
      failure = null;
      keep(id, answer);
      // The cards of Talia Systemu the Próby finished since the last look left (903).
      if (!gone && answer.cards?.length > 0) toast(answer.cards.map((one) => one.text).join(' '));
    } catch (error) {
      failure = error.message ?? t('Nie udało się wczytać.');
      draw();
    }
  }

  draw();
  for (const id of needed) load(id);
  checkGuildTodo({ now: true });
  const stopNews = needed.includes('requests') ? requests.follow(() => load('requests'), () => part === 'notice' && draw()) : null;
  return {
    unmount() {
      gone = true;
      stopNews?.();
    },
  };
}
