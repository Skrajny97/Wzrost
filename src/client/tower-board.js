// The Wieże as a board (TOWER_BOARD, the server's features.js; DECISIONS.md,
// "Nowe Wieże: przebudowa", 4; the author, 2.12.2026: „i tez niech ta Wieza
// bedzie osobną planszą”): the mock-up of the new climb, in place of the
// towers' cards (screens/towers.js) where the switch is on. One tall tower
// from PixelLab (tower-board-art.js), floor 1 at the bottom and the top
// floor (data/towers.json, board: 1000) high above, over it the floors to
// come in the mist with the words that new ones come every month. Each
// floor is one tile of the tower with its place (a window, or a landing's
// seal) and its plate: its number, a check once won, and the marks of an
// elite (a star), a champion with its guard (a crown), champions at once
// (a crown with their number) and the chest (a coffer). The character
// stands at its next floor, lit, and the board opens on it; "Twoje
// piętro" brings it back once it is out of sight.
//
// The floors are many, so only those in sight and a few past it are on the
// page, drawn anew as the board scrolls; the tower itself is one picture
// repeated down the board. A floor's lineup (src/engine/tower-board-fixture.js,
// the server's tower-board.js) comes with its neighbours' at the first tap,
// CHUNK floors at a time. A tap on a floor shows what waits on it: its
// level, its creatures with their sprites, names, levels and ranks, what a
// win brings and the way in, in a sheet on a phone and in the panel beside
// the board on a computer, which stays in sight as the page scrolls. The
// way in only says it is a mock-up: the new floors are not built yet.
//
// The switch over the board shows the Wieża Solo or the Wieża Przymierzy:
// the same floors, each with its own progress. On a computer the Walka's
// heading and its parts stand beside the board, so the board takes the
// screen's whole height; on a phone they stand over it, and the board is as
// tall as the screen between its bars. The narrator's Wieże chapter points
// at the board, the character's floor of the Wieża Solo and the Wieża
// Przymierzy's switch (narrator.js). The words are in the page's language.

import { portraitFace, monsterSprite, walkerSheet } from './art.js';
import { fill, h, icon } from './dom.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { motionOn } from './motion.js';
import { activityFinished, call, state } from './state.js';
import { TOWER_LOOKS, towerLook } from './tower-board-art.js';
import { howItWorks, openSheet, systemLink, toast } from './ui.js';

// Tiles over the top floor: the floors to come, fading into the mist; one,
// so that the top floor's plate shows under the words on a short phone.
const CAP = 1;
// The tile under floor 1: the tower's foot, fading into the dark.
const BASE = 1;
// Floors asked for at once (the server gives at most 60).
const CHUNK = 50;
// Floors drawn past each edge of the board's view.
const AROUND = 2;
// The character on its floor: its walk's first frame (128 px in the sheet)
// this many board pixels a side, its feet at this share of the frame down.
const FIGURE = 64;
const FEET = 0.95;
// The board's lowest height (so that on the smallest phone it still fits
// between the bars), and the gap kept under it.
const LOWEST = 240;
const BELOW = 16;

export function mountTowerBoard(container, { heading }) {
  const rules = state.content.towerBoard;
  const lookId = towerLook();
  const look = TOWER_LOOKS[lookId];
  let board = null;
  let towerId = 'solo';
  // The floor shown in the panel beside the board (a computer's).
  let selected = null;
  // The tower's pixels to the tile's: 2 on a big computer screen, else 1,
  // so that the pixels stay sharp.
  let scale = 1;
  let gone = false;
  let queued = false;
  // The window's width when a phone's board was last made as tall as the
  // screen (fit).
  let fittedWidth = null;
  // The lineups by the first floor of their chunk, as the server gives them.
  const lineups = new Map();
  // The floors on the page now, by number.
  const drawn = new Map();

  const tower = () => board.towers.find((one) => one.id === towerId) ?? board.towers[0];
  const tileHeight = () => look.height * scale;
  const floorTop = (floor) => (CAP + rules.floors - floor) * tileHeight();
  const floorAt = (y) => rules.floors - (Math.floor(y / tileHeight()) - CAP);
  // The character's floor: the next one, or the top once all are won.
  const ownFloor = () => tower().next ?? tower().best;
  const statusOf = (floor) => (floor <= tower().best ? 'cleared' : floor === tower().next ? 'next' : 'ahead');
  const marksOf = (floor) => ({
    champions: floor % rules.championsEvery === 0 ? rules.champions : floor % rules.championEvery === 0 ? 1 : 0,
    elite: floor % rules.eliteEvery === 0,
    chest: floor % rules.chestEvery === 0,
  });
  // What waits on a floor, in words: the chips of its panel and the names
  // its button gives a screen reader.
  const kindsOf = (marks) =>
    [
      marks.champions > 1 && { id: 'champions', text: t('{count} czempionów', { count: marks.champions }) },
      marks.champions === 1 && { id: 'champion', text: t('czempion z obstawą') },
      marks.elite && { id: 'elite', text: t('elita') },
      marks.chest && { id: 'chest', text: t('skrzynia Wieży') },
    ].filter(Boolean);
  const topNote = () => t('Piętro {floor} to na razie szczyt. Co miesiąc dochodzi {count} nowych pięter, trudniejszych i z lepszymi nagrodami.', { floor: rules.floors, count: rules.monthly });

  // Why the character may not go in now: an exploration under way or its
  // report to claim (as on the towers' cards), or the tower's own reason.
  function exploring() {
    const activity = state.character.activity;
    if (activity?.kind !== 'hunt') return null;
    return activityFinished(activity)
      ? t('Wyprawa się skończyła. Odbierz raport w Walce, a potem wejdź do Wieży.')
      : t('Postać jest na wyprawie. Wejdziesz do Wież po jej powrocie.');
  }

  // --- The page -----------------------------------------------------------

  const shaft = h('div', { class: 'tower-board-shaft' });
  // The narrator's first line of the chapter points at the board.
  const stage = h('div', { class: 'tower-board-stage', 'data-guide': 'towers-entries' }, shaft);
  const hint = h('p', { class: 'tower-board-hint', text: t('Stuknij piętro, żeby zobaczyć, kto na nim czeka.') });
  const home = h(
    'button',
    { type: 'button', class: 'tower-board-home', hidden: true, onClick: () => centre(ownFloor(), true) },
    h('span', { class: 'tower-board-home-arrow', 'aria-hidden': 'true' }, icon('chevron', { size: 16 })),
    h('span', { text: t('Twoje piętro') }),
  );
  const wrap = h('div', { class: 'tower-board-wrap' }, stage, hint, home);
  const switcher = h('div', { class: 'segmented tower-board-switch', role: 'group', 'aria-label': t('Wieże') });
  const frame = h('section', { class: `tower-board tower-board--${lookId}`, 'aria-label': t('Plansza Wież') }, h('div', { class: 'tower-board-bar' }, switcher), wrap);
  const summary = h('section', { class: 'card tower-board-summary' });
  const panel = h('section', { class: 'card tower-board-panel', 'aria-live': 'polite' });
  // On a computer the floor's panel first, then the tower's summary; a
  // phone has the floor in a sheet and the summary under the board.
  const side = h('div', { class: 'tower-board-side' }, panel, summary);
  const view = h('div', { class: 'tower-board-view' }, h('div', { class: 'tower-board-head' }, heading()), frame, side);
  frame.style.setProperty('--tower-sky', look.sky);

  function drawSwitch() {
    fill(
      switcher,
      board.towers.map((one) =>
        h('button', {
          type: 'button',
          class: 'segmented-option',
          'aria-pressed': String(one.id === towerId),
          'data-tower': one.id,
          // The narrator's line on the Wieża Przymierzy points here.
          'data-guide': `tower-${one.id}`,
          text: one.name,
          onClick: () => {
            if (one.id === towerId) return;
            towerId = one.id;
            selected = ownFloor();
            drawAll();
            centre(ownFloor());
          },
        }),
      ),
    );
  }

  // --- The tower ----------------------------------------------------------

  // The tower's sizes at the scale of the screen: its height, the tile
  // repeated down it, the board's width round it.
  function shape() {
    const width = look.width * scale;
    shaft.style.height = `${(CAP + rules.floors + BASE) * tileHeight()}px`;
    shaft.style.backgroundImage = `url("/art/tower-board/${lookId}.png")`;
    shaft.style.backgroundSize = `${width}px ${tileHeight()}px`;
    view.style.setProperty('--tower-tile-width', `${width}px`);
    view.style.setProperty('--tower-scale', String(scale));
    view.classList.toggle('tower-board-view--x2', scale === 2);
    fill(
      shaft,
      // The floors to come in the mist over the top floor, with the words
      // that they come each month; the tower's foot in the dark.
      h('div', { class: 'tower-board-top', style: { height: `${CAP * tileHeight()}px` } }, h('p', { class: 'tower-board-note', text: topNote() })),
      h('div', { class: 'tower-board-foot', style: { top: `${floorTop(0)}px`, height: `${BASE * tileHeight()}px` } }),
    );
    drawn.clear();
  }

  // A floor: its tile's band of the board, a button with its plate, the
  // light of an elite or champions in its window, and the character on its
  // next floor.
  function floorButton(floor) {
    const status = statusOf(floor);
    const marks = marksOf(floor);
    const kinds = kindsOf(marks);
    const at = (x, y) => ({ left: `calc(50% + ${(x - look.width / 2) * scale}px)`, top: `${y * scale}px` });
    const plate = h(
      'span',
      { class: 'tower-board-plate', style: at(...look.plate) },
      status === 'cleared' && h('span', { class: 'tower-board-plate-check' }, icon('check', { size: 12 })),
      h('span', { class: 'tower-board-plate-number', text: String(floor) }),
      marks.champions > 0 && h('span', { class: 'tower-board-mark tower-board-mark--champion' }, icon('crown', { size: 15 }), marks.champions > 1 && h('span', { text: `×${marks.champions}` })),
      marks.elite && h('span', { class: 'tower-board-mark tower-board-mark--elite' }, icon('star', { size: 14 })),
      marks.chest && h('span', { class: 'tower-board-mark tower-board-mark--chest' }, icon('coffer', { size: 14 })),
    );
    // The narrator's line on the floors points at the character's floor of
    // the Wieża Solo.
    if (status === 'next' && towerId === 'solo') plate.dataset.guide = 'tower-solo-floor';
    const glow = (marks.champions > 0 || marks.elite) && h('span', { class: `tower-board-glow tower-board-glow--${marks.champions > 0 ? 'champion' : 'elite'}`, style: at(...look.glow) });
    const label = [t('Piętro {floor}', { floor }), ...kinds.map((kind) => kind.text), status === 'cleared' ? t('zdobyte') : status === 'next' ? t('Twoje piętro') : null].filter(Boolean).join(', ');
    const button = h(
      'button',
      {
        type: 'button',
        class: `tower-board-floor tower-board-floor--${status}`,
        style: { top: `${floorTop(floor)}px`, height: `${tileHeight()}px` },
        'aria-label': label,
        'data-floor': String(floor),
        onClick: () => pick(floor),
      },
      glow,
      status === 'next' && figure(at(...look.place)),
      plate,
    );
    if (desktopLayout()) button.setAttribute('aria-pressed', String(floor === selected));
    return button;
  }

  // The character standing on its floor: its walk's first frame in its look
  // and skin tone, or its face in a ring for a look without a walk.
  function figure(place) {
    const character = state.character;
    const sheet = walkerSheet(character.classId, character.appearance, character.skin, character.evolution?.current?.id, character.cosmetics?.outfit);
    const size = FIGURE * scale;
    const box = h('span', { class: `tower-board-hero${sheet ? '' : ' tower-board-hero--face'}`, 'aria-hidden': 'true' });
    Object.assign(box.style, { left: `calc(${place.left} - ${size / 2}px)`, top: `calc(${place.top} - ${size * FEET}px)`, width: `${size}px`, height: `${size}px` });
    if (sheet) box.style.backgroundImage = `url("/${sheet}")`;
    else box.append(h('span', { class: 'tower-board-hero-face' }, portraitFace(character.classId, character.appearance, { skin: character.skin, evolution: character.evolution?.current?.id, outfit: character.cosmetics?.outfit })));
    return box;
  }

  // The floors in sight and AROUND past each edge on the page, the others
  // gone, and "Twoje piętro" while the character's floor is out of sight.
  function draw() {
    queued = false;
    if (gone || !board) return;
    const top = stage.scrollTop;
    const bottom = top + stage.clientHeight;
    const highest = Math.min(rules.floors, floorAt(top) + AROUND);
    const lowest = Math.max(1, floorAt(bottom) - AROUND);
    for (const [floor, element] of drawn) {
      if (floor < lowest || floor > highest) {
        element.remove();
        drawn.delete(floor);
      }
    }
    for (let floor = lowest; floor <= highest; floor++) {
      if (drawn.has(floor)) continue;
      const element = floorButton(floor);
      drawn.set(floor, element);
      shaft.append(element);
    }
    const place = floorTop(ownFloor()) + look.place[1] * scale;
    const away = place < top + 24 ? 'up' : place > bottom - 24 ? 'down' : null;
    home.hidden = !away;
    hint.hidden = Boolean(away);
    home.dataset.way = away ?? '';
  }

  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };
  stage.addEventListener('scroll', queue, { passive: true });

  // The floors drawn anew, after the switch of the tower or the scale.
  function redraw() {
    for (const element of drawn.values()) element.remove();
    drawn.clear();
    draw();
  }

  // The character's floor (or another) in the middle of the part of the
  // board in sight: on a phone the bottom bar may hide the board's foot
  // until the page scrolls.
  function centre(floor, smooth = false) {
    const place = floorTop(floor) + look.place[1] * scale;
    const box = stage.getBoundingClientRect();
    const over = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
    const under = window.innerHeight - (desktopLayout() ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0);
    const seenTop = Math.max(box.top, over);
    const seenBottom = Math.min(box.bottom, under);
    const middle = seenBottom - seenTop > tileHeight() ? (seenTop + seenBottom) / 2 - box.top : stage.clientHeight / 2;
    stage.scrollTo({ top: Math.max(0, place - middle), behavior: smooth && motionOn() ? 'smooth' : 'auto' });
    queue();
  }

  // --- What waits on a floor ----------------------------------------------

  // A floor's lineup, with those of its chunk, asked for once.
  async function lineupOf(floor) {
    const start = Math.floor((floor - 1) / CHUNK) * CHUNK + 1;
    if (!lineups.has(start)) {
      const end = Math.min(rules.floors, start + CHUNK - 1);
      const asked = call('GET', `/api/towers/board/floors?from=${start}&to=${end}`).then(({ floors }) => new Map(floors.map((one) => [one.floor, one])));
      asked.catch(() => lineups.delete(start));
      lineups.set(start, asked);
    }
    return (await lineups.get(start)).get(floor) ?? null;
  }

  // A floor's title, its chips, its creatures, what a win brings and the way
  // in (`sheet`: in a phone's sheet, else in the panel).
  function floorParts(floor, lineup, sheet) {
    const status = statusOf(floor);
    const marks = marksOf(floor);
    const own = tower();
    const chips = kindsOf(marks).map((kind) => h('span', { class: `chip tower-board-chip tower-board-chip--${kind.id}`, text: kind.text }));
    if (status === 'next') chips.unshift(h('span', { class: 'chip tower-board-chip tower-board-chip--own', text: t('Twoje piętro') }));
    if (status === 'cleared') chips.unshift(h('span', { class: 'chip tower-board-chip tower-board-chip--cleared', text: t('zdobyte') }));
    const creatures = lineup.creatures.map((creature) =>
      h(
        'li',
        { class: 'danger-row', 'aria-label': [creature.name, t('poz. {level}', { level: creature.level }), creature.rank === 'champion' ? t('czempion') : creature.rank === 'elite' ? t('elita') : null].filter(Boolean).join(', ') },
        h('span', { class: 'danger-art' }, monsterSprite(creature.monsterId) ?? icon('beast', { size: 28 })),
        h(
          'span',
          { class: 'danger-text' },
          h('span', { class: 'danger-name', text: creature.name }),
          h('span', { class: `danger-meta${creature.rank === 'champion' ? ' danger-meta--champion' : creature.rank === 'elite' ? ' tower-board-meta--elite' : ''}`, text: [t('poz. {level}', { level: creature.level }), creature.rank === 'champion' ? t('czempion') : creature.rank === 'elite' ? t('elita') : null].filter(Boolean).join(' · ') }),
        ),
      ),
    );
    const rewards =
      status !== 'cleared' &&
      h(
        'ul',
        { class: 'tower-board-rewards' },
        h('li', {}, icon('coin', { size: 16 }), h('span', { text: t('Za wygraną zgarniesz doświadczenie, złoto i materiały stworów z tego piętra.') })),
        marks.chest && h('li', { class: 'tower-board-reward--chest' }, icon('coffer', { size: 16 }), h('span', { text: t('Skrzynia Wieży za pierwszą wygraną.') })),
        marks.champions > 0 &&
          h('li', { class: 'tower-board-reward--trophy' }, icon('trophy', { size: 16 }), h('span', { text: marks.champions > 1 ? t('Trofea czempionów za pierwszą wygraną.') : t('Trofeum czempiona za pierwszą wygraną.') })),
      );
    return [
      h('h2', { class: sheet ? 'sheet-title' : 'card-title', text: t('Piętro {floor} · poz. {level}', { floor, level: lineup.level }) }),
      chips.length > 0 && h('p', { class: 'tower-board-chips' }, chips),
      h('h3', { class: 'tower-board-subtitle', text: t('Przeciwnicy') }),
      h('ul', { class: 'danger-list tower-board-creatures' }, creatures),
      rewards && [h('h3', { class: 'tower-board-subtitle', text: t('Nagrody') }), rewards],
      status === 'cleared' ? h('p', { class: 'muted tower-board-done', text: t('To piętro masz już za sobą.') }) : enterPart(floor, status, own),
    ];
  }

  // The way in: on the next floor "Wejdź", which only says it is a
  // mock-up, unless the tower or an exploration keeps the character out;
  // on a floor above it the same button shut, with the floor to win first.
  function enterPart(floor, status, own) {
    const away = exploring();
    const blocked = status === 'ahead' ? t('Najpierw zdobądź piętro {floor}.', { floor: own.next }) : (own.missing ?? away);
    return h(
      'div',
      { class: 'tower-board-enter' },
      h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: Boolean(blocked),
        text: t('Wejdź na piętro {floor}', { floor }),
        onClick: () => toast(t('To tylko makieta. Na nowe piętra wejdziesz, gdy nowe Wieże trafią do gry.')),
      }),
      blocked && h('p', { class: status === 'ahead' ? 'muted' : 'tower-missing', text: blocked }),
      status === 'next' && !own.missing && away && activityFinished(state.character.activity) && systemLink('#/walka', t('Odbierz raport')),
    );
  }

  // A tap on a floor: its panel beside the board on a computer, its sheet
  // on a phone.
  function pick(floor) {
    if (desktopLayout()) {
      selected = floor;
      for (const [number, element] of drawn) element.setAttribute('aria-pressed', String(number === floor));
      drawPanel();
      return;
    }
    lineupOf(floor)
      .then((lineup) => {
        if (!gone && lineup) openSheet(h('div', { class: 'tower-board-sheet' }, floorParts(floor, lineup, true)));
      })
      .catch((error) => toast(error.message ?? t('Nie udało się wczytać Wież.')));
  }

  function drawPanel() {
    const floor = selected ?? ownFloor();
    lineupOf(floor)
      .then((lineup) => {
        if (!gone && lineup && floor === (selected ?? ownFloor())) fill(panel, floorParts(floor, lineup, false));
      })
      .catch((error) => fill(panel, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Wież.') })));
  }

  // The tower's name, the character's floor and its best, who climbs beside
  // it, the top and the rules.
  function drawSummary() {
    const own = tower();
    const climbers = [...own.partners.map((partner) => t('{name} (poz. {level})', { name: partner.name, level: partner.level })), ...own.companions];
    fill(
      summary,
      h('h2', { class: 'card-title', text: own.name }),
      own.next && h('p', { class: 'tower-board-next', text: t('Przed Tobą piętro {floor} z {floors}.', { floor: own.next, floors: rules.floors }) }),
      h('p', { class: 'muted', text: t('Najwyżej zdobyte: {best}.', { best: own.best > 0 ? t('piętro {floor}', { floor: own.best }) : t('jeszcze żadne') }) }),
      climbers.length > 0 && h('p', { class: 'muted', text: t('Z Tobą: {climbers}.', { climbers: climbers.join(', ') }) }),
      h('p', { class: 'muted', text: topNote() }),
      howItWorks(t('Wejście to jedna walka na pierwszym niezdobytym piętrze, z wynikiem od razu.'), [
        t('Każde piętro ma stały skład, ten sam dla wszystkich: od {least} do {most} stworów z różnych krain. Co {elite}. piętro czeka elita, co {champion}. czempion z obstawą, a co {champions}. kilku czempionów naraz. Co {chest}. piętro daje też skrzynię Wieży, a za pierwszą wygraną z czempionem zgarniesz jego trofeum. Po przegranej czeka ten sam skład.', {
          least: rules.creatures[0],
          most: rules.creatures[1],
          elite: rules.eliteEvery,
          chest: rules.chestEvery,
          champion: rules.championEvery,
          champions: rules.championsEvery,
        }),
        t('Wieża Przymierzy ma te same piętra, ale własny postęp, a jej stwory rosną w siłę z każdym walczącym po Twojej stronie.'),
      ]),
    );
  }

  function drawAll() {
    drawSwitch();
    drawSummary();
    redraw();
    if (desktopLayout()) drawPanel();
  }

  // --- The board's size ---------------------------------------------------

  // The board as tall as the screen leaves room for: on a phone between the
  // top bar and the bottom one, on a computer under the top bar, where it
  // stays as the page scrolls; twice the pixels on a big computer screen.
  function fit() {
    if (gone) return;
    const desktop = desktopLayout();
    const topbar = document.getElementById('topbar')?.offsetHeight ?? 0;
    const bar = frame.querySelector('.tower-board-bar')?.offsetHeight ?? 0;
    const nav = desktop ? 0 : parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0;
    const page = container.closest('.screen--game');
    const padding = desktop && page ? parseFloat(getComputedStyle(page).paddingTop) || 0 : 0;
    // A phone's board keeps its height while only the window's height
    // changes, as the browser's bar hides and shows again on a scroll.
    if (desktop || fittedWidth !== window.innerWidth) {
      const height = Math.max(LOWEST, Math.floor(window.innerHeight - topbar - nav - bar - padding - BELOW - 2));
      view.style.setProperty('--tower-stage-height', `${height}px`);
      fittedWidth = desktop ? null : window.innerWidth;
    }
    // On a computer the column beside the board ends where the board does,
    // and what does not fit in it scrolls inside it.
    if (desktop) {
      const sideTop = side.getBoundingClientRect().top + window.scrollY;
      view.style.setProperty('--tower-side-height', `${Math.max(LOWEST, Math.floor(window.innerHeight - sideTop - BELOW))}px`);
    }
    const next = desktop && window.innerHeight >= 900 && window.innerWidth >= 1600 ? 2 : 1;
    if (board && next !== scale) {
      const floor = floorAt(stage.scrollTop + stage.clientHeight / 2);
      scale = next;
      shape();
      centre(Math.max(1, Math.min(rules.floors, floor)));
    } else scale = next;
    if (board) {
      for (const [number, element] of drawn) {
        if (desktop) element.setAttribute('aria-pressed', String(number === selected));
        else element.removeAttribute('aria-pressed');
      }
      if (desktop) drawPanel();
      queue();
    }
  }

  window.addEventListener('resize', fit);
  const stopLayout = onLayoutChange(fit);
  // The page's letters, loaded after the first look, may move the board.
  document.fonts?.ready.then(() => {
    fittedWidth = null;
    fit();
  });

  fill(container, view);
  fill(summary, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fit();
  call('GET', '/api/towers/board')
    .then((answer) => {
      if (gone) return;
      board = answer.board;
      selected = ownFloor();
      shape();
      drawSwitch();
      drawSummary();
      // Measured anew with the switch in its bar.
      fittedWidth = null;
      fit();
      centre(ownFloor());
      if (desktopLayout()) drawPanel();
    })
    .catch((error) => fill(summary, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Wież.') })));

  return {
    // The character changed (an exploration began or its report was
    // claimed): its way in, as it is now.
    update() {
      if (!board) return;
      drawSummary();
      if (desktopLayout()) drawPanel();
    },
    unmount() {
      gone = true;
      window.removeEventListener('resize', fit);
      stopLayout();
    },
  };
}
