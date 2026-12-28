// The Gildia as a board, like the Osada and the Obóz (1348 A; GUILD_BOARD,
// the server's features.js; data/guilds.json, board): the page's tabs give
// way to the guild's gród (guild-board-art.js), each place on it opening
// what the tabs opened, the same parts as before (screens/guild.js,
// TAB_MOUNTS): the Sala Narad the Gildia's members, announcements and
// ranking and the Kram, the Laboratorium its technologies, which take over
// the Siedziba's buildings (1349 A, 1387.2), the Kącina its card, the Tablica
// the Próby and the Prośby, the Plac Wymiany the Wymiana and the Skrzynia,
// the Leże Bestii the Bestia, the Namiot Wojenny the Oblężenie Grodu
// (guild-siege.js, 1376–1382) and the Wojna: its league while the one
// drawn before the Oblężenia is still fought, then the Krainy pod
// sztandarem alone, as the Oblężenia replace the league (1382 A), and,
// where CONQUEST is on, Podbój's Ziemie Niczyje (guild-conquest.js, 1434 A),
// and the Brama Wypraw the Wyprawa. A place of several parts has them in its tabs, in the
// look of the Osada's places' tabs. Over the board the Sława tygodnia with
// the Skrzynia Sławy (guild-fame-chest.js, 1385 A), and each place has the
// dot of a tab of before while something waits in one of its parts.
//
// The address names the part shown (#/gildia/<part>, the tabs' ids of
// before, so their links and the narrator's lines keep working), the board
// none; a place opens one view below the board, so "Powrót" and the phone's
// back button lead back to it. On a computer the board fits the screen's
// height, with the guild's name, the Sława and the list of the places
// beside it, as the Osada's board has its title beside it. Under the crest and
// the name stands what the guild says of itself (descriptions.js), where every
// member comes by it, and its newest announcement (guild-notice.js).

import { guildBoardArt } from './art.js';
import { checkGuildTodo, guildTodoNews, noticeNews, onChatNews } from './chat-news.js';
import { crestMark } from './crest.js';
import { courtCrest } from './crest-window.js';
import { described, openDescription } from './descriptions.js';
import { fill, h, icon } from './dom.js';
import { guildFameStrip } from './guild-fame-chest.js';
import { noticeCard, offerNotice } from './guild-notice.js';
import { lookAtWarLeague, warLeagueRunning } from './guild-war.js';
import { BOARD_HEIGHT, BOARD_WIDTH, placeBox, placeDot, placeLabel } from './guild-board-art.js';
import { leaveView, openView } from './history.js';
import { partRow } from './part-row.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { narrate } from './narrator.js';
import { dayPart } from './scenes.js';
import { state } from './state.js';
import { guildTag } from './ui.js';
// [Nowy Gród]
import { COURT } from './guild-court-plan.js';
import { oldBoards } from './old-boards.js';
import { placeBoard, placeOver } from './place-board.js';
// [/Nowy Gród]

const PAGE = '#/gildia';
const HISTORY_KEY = 'gildia';
// Whether the gród has its new board, where COURT_BOARD is on: not in the eyes of a
// character that wears „Stary Obóz”.
// [Nowy Gród]
const drawnAnew = () => Boolean(state.content.courtBoard) && !oldBoards();
// [Nowy Gród: else]
// const drawnAnew = () => false;
// [/Nowy Gród]
// On a computer: the room left beside the board for the guild's name, the
// Sława and the places, and the gap between (styles.css, .guild-board-view).
const SIDE_MIN = 260;
const SIDE_GAP = 20;

// The place holding a part of the page, or null.
const placeOf = (board, part) => board.places.find((place) => place.parts.includes(part)) ?? null;
// A part's name: the board's own (the Oblężenie, the Kącina, and the
// Krainy where the Wojna's league was, 1382 A), or its tab's of before:
// the Wojna's own while the league drawn before the Oblężenia is still
// fought this week (guild-war.js).
const partName = (board, part) =>
  (part === 'war' && warLeagueRunning() ? null : board.partNames[part]) ?? state.content.guildTabs.find((tab) => tab.id === part)?.name ?? part;
// Something waits in a part (the dots of the tabs of before, chat-news.js):
// a trial's chest, an attack, a gift to thank for, an item in the Skrzynia,
// a new announcement on the Gildia's. The Siedziba's dot was the Kącina's
// vote (guild-shrine.js), so it lights the Kącina, and the Laboratorium has
// none, as its buildings had none.
const NEWS_OF = { shrine: 'seat', seat: null };
export const partNews = (part) => {
  const news = Object.hasOwn(NEWS_OF, part) ? NEWS_OF[part] : part;
  return Boolean(news) && (guildTodoNews(news) || (news === 'guild' && noticeNews()));
};

// `mounts`: the parts' mounts by id (screens/guild.js), each mounting into
// a container and giving { unmount() }. `asked`: the part the address
// names, or none for the board.
export function mountGuildBoard(container, { board, mounts, asked }) {
  const place = asked ? placeOf(board, asked) : null;
  if (place) return mountPlace(container, board, place, asked, mounts);
  // A part the board has not (the Wojna where the wars are off): the board.
  if (asked) history.replaceState(history.state, '', PAGE);
  return mountCourt(container, board);
}

// The guild as the last look at the board told of it, so that the next one has
// its name, its description and its newest announcement at once and the court under
// them stays in place.
let told = null;

// The board: the guild's name, its description, its newest announcement and the
// Sława tygodnia over the court with its places, and on a computer the places' list
// beside it.
function mountCourt(container, board) {
  const { texts } = board;
  const title = h('h1', { class: 'page-title', tabindex: '-1', text: t('Gildia') });
  // Beside the name the guild's crest (3460), over it where a computer's
  // screen has room (styles.css); its leader and deputies change it there.
  const { guildTag: tag, guildCrest } = state.character;
  const named = h('div', { class: 'crest-heading' }, tag && crestMark(guildCrest, { look: 'court', guild: tag }), title);
  const lead = h('p', { class: 'page-subtitle', text: texts.lead });
  const words = h('div', { class: 'page-heading-text' }, named, lead);
  const heading = h(
    'div',
    { class: 'page-heading page-heading--back guild-board-heading' },
    words,
    h('a', { class: 'button button--system back-button', href: '#/spolecznosc' }, icon('back', { size: 20 }), t('Powrót')),
  );
  // The guild's own words take the place of the board's lead; its leader and
  // deputies, who change the crest, write them here.
  const about = h('div', { class: 'guild-description' });
  const drawAbout = (guild) => {
    const { description } = guild;
    const write = () =>
      openDescription('guild', description, (next) => {
        guild.description = next;
        drawAbout(guild);
      });
    const change = guild.canCrest && h('button', { type: 'button', class: 'quiet-button', text: description ? t('Zmień opis') : t('Dodaj opis gildii'), onClick: write });
    lead.hidden = Boolean(description);
    fill(about, description ? described(description, change) : change);
  };
  const newest = h('div', { class: 'guild-newest' });
  const drawGuild = (guild) => {
    fill(title, `${guild.name} `, guildTag(guild.tag));
    fill(named, courtCrest(guild), title);
    drawAbout(guild);
    fill(newest, guild.notice && noticeCard(guild.notice));
  };
  if (told && told.tag === tag) drawGuild(told);
  const strip = guildFameStrip((guild) => {
    told = guild;
    drawGuild(guild);
    offerNotice(guild.notice, () => newest.isConnected);
    // Its leader has its name to change (rename.js).
    if (guild.renaming) words.append(h('p', { class: 'page-subtitle', text: guild.renaming }));
  });
  // The narrator's first line of the Gildia points at the board, where the
  // tabs were (narrator.js).
  const GUIDE = { 'data-guide': 'guild-tabs' };
  let draw = null;
  let map = null;
  let shape = '';
  // [Nowy Gród]
  // The new one (place-board.js), from edge to edge of a phone, as the camp's and
  // the Osada's.
  if (drawnAnew()) {
    const places = board.places.filter(({ id }) => COURT.places[id]);
    const scene = placeBoard({
      plan: COURT,
      label: texts.board,
      over: (at) => places.map((place) => placeOver(at, COURT.places[place.id], { ...placeWay(place), name: place.name, waits: place.parts.some(partNews) })),
      again: () => draw(),
    });
    draw = () => scene.draw({ winter: Boolean(state.character.winterLook), hour: dayPart(), places }).catch(() => {});
    map = h('div', { class: 'board-map', ...GUIDE }, scene.element);
    shape = ' guild-board-view--drawn';
  }
  // [/Nowy Gród]
  const court = guildBoardArt(board.art);
  map ??= h(
    'div',
    { class: `guild-court guild-court--${dayPart()}`, role: 'group', 'aria-label': texts.board, ...GUIDE },
    court && h('img', { class: 'guild-court-ground', src: court, alt: '', decoding: 'async', draggable: 'false' }),
    board.places.map((place) => placeLink(place)),
  );
  const list = h('nav', { class: 'guild-board-list', 'aria-label': texts.places }, h('h2', { class: 'guild-board-list-title', text: texts.places }), h('ul', {}, board.places.map((place) => placeRow(board, place))));
  fill(container, h('div', { class: `guild-board-view${shape}` }, h('div', { class: 'guild-board-side' }, heading, about, newest, strip, list), map));

  // The dots follow what waits in the guild, asked for at once here.
  const redraw = () => {
    for (const element of container.querySelectorAll('[data-place]')) {
      const one = board.places.find((candidate) => candidate.id === element.getAttribute('data-place'));
      const dots = [element.querySelector('.guild-place-dot')];
      // [Nowy Gród]
      dots.push(element.querySelector('.board-place-dot'));
      // [/Nowy Gród]
      for (const dot of dots) dot?.toggleAttribute('hidden', !one?.parts.some(partNews));
    }
  };
  const stopNews = onChatNews(redraw);
  checkGuildTodo({ now: true });

  // On a computer the board fits the screen's height, shrunk evenly, with
  // SIDE_MIN beside it, as the Osada's (screens/settlement.js, fitMap); the
  // drawn one keeps its size.
  function fitBoard() {
    if (draw) return void draw();
    const view = container.querySelector('.guild-board-view');
    if (!view || !desktopLayout()) return;
    const page = container.closest('.screen--game');
    const below = (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + (parseFloat(getComputedStyle(map).marginBottom) || 0);
    const room = window.innerHeight - (map.getBoundingClientRect().top + window.scrollY) - below;
    const beside = view.clientWidth - SIDE_GAP - SIDE_MIN;
    view.style.setProperty('--board-fit', `${Math.floor(Math.min((room * BOARD_WIDTH) / BOARD_HEIGHT, beside))}px`);
  }
  window.addEventListener('resize', fitBoard);
  const stopLayout = onLayoutChange(fitBoard);
  document.fonts?.ready.then(fitBoard);
  fitBoard();
  return {
    unmount() {
      stopNews();
      stopLayout();
      window.removeEventListener('resize', fitBoard);
    },
  };
}

// The way to a place from the board, as its link takes it.
function placeWay(place) {
  const hash = `${PAGE}/${place.parts[0]}`;
  return {
    href: hash,
    'aria-label': place.name,
    'data-place': place.id,
    'data-guide': `guild-place-${place.id}`,
    onClick: (event) => openView(event, hash, HISTORY_KEY),
  };
}

// A place on the board: its picture at its spot and scale, its name on the
// side of the picture it has there (guild-board-art.js, placeLabel), and
// the dot while something waits in one of its parts.
function placeLink(place) {
  const art = guildBoardArt(place.art);
  const box = placeBox(place.id);
  const label = placeLabel(place.id, place.art);
  const dot = placeDot(place.art);
  return h(
    'a',
    { ...placeWay(place), class: 'guild-place', style: { left: box.left, top: box.top, width: box.width } },
    h('span', { class: 'guild-place-art-box' }, art ? h('img', { class: 'guild-place-art', src: art, alt: '', decoding: 'async', draggable: 'false' }) : h('span', { class: 'guild-place-empty' })),
    h('span', { class: `guild-place-label guild-place-label--${label.side}`, style: { left: label.left, top: label.top }, text: place.name }),
    h('span', { class: 'guild-place-dot', style: { left: dot.left, top: dot.top }, 'aria-hidden': 'true', hidden: !place.parts.some(partNews) }),
  );
}

// A place on the computer's list beside the board: its name, what it holds
// and its dot.
function placeRow(board, place) {
  const hash = `${PAGE}/${place.parts[0]}`;
  return h(
    'li',
    {},
    h(
      'a',
      { class: 'guild-board-row', href: hash, 'data-place': place.id, onClick: (event) => openView(event, hash, HISTORY_KEY) },
      h('span', { class: 'guild-board-row-name', text: place.name }),
      h('span', { class: 'guild-board-row-line', text: place.line }),
      h('span', { class: 'guild-place-dot', 'aria-hidden': 'true', hidden: !place.parts.some(partNews) }),
    ),
  );
}

// The scenes of the parts of a place, in its row of pictures (part-row.js).
const PART_ART = {
  exchange: { art: 'market-sell' },
  chest: { wide: '/art/guild/guild-treasury.png', whole: true },
  siege: { wide: '/art/places/guild-keep.png', at: '72% 50%' },
  war: { wide: '/art/guild/guild-banner.png', whole: true },
  conquest: { wide: '/art/conquest/no-mans-land.png', at: '50% 30%' },
};

// A place: its name and what it holds over "Powrót", its parts as a row of pictures when
// it has more than one, and the part shown.
function mountPlace(container, board, place, asked, mounts) {
  const body = h('div', { class: 'guild-body' });
  const tabs = place.parts.length > 1 && h('div', { class: 'guild-place-tabs' });
  fill(
    container,
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: place.name }), !tabs && h('p', { class: 'page-subtitle', text: place.line })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(PAGE, 1, HISTORY_KEY) }, icon('back', { size: 20 }), t('Powrót')),
    ),
    tabs,
    body,
  );
  let current = null;
  let part = null;
  let gone = false;
  function drawTabs() {
    if (!tabs || gone) return;
    fill(
      tabs,
      partRow(
        place.parts.map((id) => ({ id, name: partName(board, id), ...PART_ART[id], guide: `guild-tab-${id}`, dot: partNews(id) ? t('do zrobienia') : null })),
        { open: current, label: place.name, onPick: show },
      ),
    );
  }
  function show(id) {
    current = id;
    history.replaceState(history.state, '', `${PAGE}/${id}`);
    part?.unmount();
    fill(body);
    part = mounts[id](body, { redrawTabs: drawTabs });
    drawTabs();
    // The new address changes no route, so the narrator is told of it, as
    // the tabs of before told it (screens/guild.js).
    narrate(location.hash);
  }
  show(asked);
  // The Wojna's name, told by a look at its league once a week, before its
  // part is opened (opened, it looks itself and redraws the tabs).
  if (asked !== 'war' && place.parts.includes('war') && warLeagueRunning() === null) lookAtWarLeague().then(drawTabs);
  const stopNews = onChatNews(drawTabs);
  checkGuildTodo({ now: true });
  return {
    unmount() {
      gone = true;
      part?.unmount();
      stopNews();
    },
  };
}
