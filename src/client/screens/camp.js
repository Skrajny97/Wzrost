// The camp: a board with a plot for each building, like a village in a
// browser strategy game, and a screen for each building. Buildings are
// upgraded alongside the character's activity, paid with gold and the
// materials, one at a time, with a few more waiting in the queue; an upgrade
// counts once its time has passed.
// Production buildings fill a store the player collects, from a bubble on the
// board or on the building's screen, or the Zbieracz Systemu, once bought by
// the Skrzynia Konta, collects as it fills; at the Ognisko the fire spirit
// trades gold for resources a few times a day, at the Skup złomu the scrap
// dealer sells crafting parts, and with the Osada the Duch budowniczego at
// the Kamień węgielny buys resources for gold. Opened with the camp button in
// the top bar, on a computer with the camp's tab in the menu (508 A). Its
// texts are written in Polish and shown in the page's language (t(),
// i18n.js); the buildings' own words come from the server in it.

import { campIcon, goldArt, materialSprite, resourceArt } from '../art.js';
import { boardFireworks } from '../board-fireworks.js';
import { spiritPart, spiritSaleSheet } from '../builder-spirit.js';
import { BOARD_WIDTH, PLOT_HEIGHT, PLOT_WIDTH, boardArt, boardHeight, buildingTier, campPlots, campTouchesArt, cornerstoneArt, courtyardY, plotArt, stretchY, withHome } from '../camp-art.js';
import { cancelButton, constructionPanel, levelOf, moment, nextLevel, resourceName, runningBuild, underWay, waitingNote } from '../camp-builds.js';
import { campDecorationsPart } from '../camp-decorations.js';
import { costUse, haveText, inChest, withChest } from '../chest-goods.js';
import { craftTableSection, materialIcon, piecesPicker } from '../craft-table.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { countOf, formatCountdown, formatNumber } from '../format.js';
import { fxCampStore } from '../game-fx.js';
import { glideIntoSight } from '../fx-kit.js';
import { SYSTEM_POINTS_ICON } from '../icons.js';
import { storeEffect } from '../game-fx-plan.js';
import { leaveView, openView } from '../history.js';
import { t } from '../i18n.js';
import { oldBoards } from '../old-boards.js';
import { simpleMode } from '../power.js';
import { playSound } from '../sound.js';
import { systemPoints } from '../quests.js';
import { call, fullBeds, serverNow, state, storeAmount, storeFullAt, testModeOn, walletEntries } from '../state.js';
import { closeSheet, confirmAction, guided, meter, openSheet, toast, withButton } from '../ui.js';
import { desktopLayout, onLayoutChange } from '../layout-mode.js';
import { scrapperSheet } from '../scrapper.js';
import { blessingSection, claimTraining, collectBeds, fortressPart, gearSetsSection, greenhouseSection, trainingSection } from '../fortress.js';
import { byTiers, itemOrder, itemSheet, itemSummary, salvagePicker, sortButtons } from './character.js';
import { mountChest } from './chest.js';
// [Chata]
import { enterHouse } from './house.js';
import { houseWaits } from '../state.js';
// [/Chata]
// [Nowy Obóz]
import { boxOf, buildingAlone, campScene, raisedOver, thingOn } from '../camp-board.js';
// [/Nowy Obóz]
import { mountQuarters } from '../companions.js';
import { dayPart } from '../scenes.js';

const CAMP = '#/oboz';
const HISTORY_KEY = 'oboz'; // a building's screen lies one view below the board
// The Skrzynia Konta stands on the board by the road out, across it from the
// Stół rozbiórki, with a screen of its own like a building's
// (screens/chest.js). On the taller board it moves down with the plots below
// the Osada's band. It stands on the open grass at the end of its path in
// every look of the ground: further right, the forest of the first look
// reaches the glade (the author: "Tu gdzie Skrzynia Konta jest to brzydko
// wygląda jeszcze").
const CHEST = 'skrzynia-konta';
const CHEST_SPOT = { x: 238, y: 406 };
// In the Warownia (camp-art.js) the Kapliczka stands there, so the chest
// stands by the road between it and the Strażnica, in the board's units.
const FORTRESS_CHEST_SPOT = { x: 206, y: 662 };
// The Zbieracz Systemu, until he is bought, stands right beside the chest,
// as big as it, on its left, between it and the road, on every board: on
// the Warownia's the names of the Szklarnia and of the chest leave no room
// on its right. In the board's units.
const COLLECTOR_GAP = 36;
// The Kamień węgielny Warowni on the board with the Osada, in its band across
// the road from the Kwatery (the author's "435 A").
const CORNERSTONE_SPOT = { x: 266, y: 418 };
// [Nowy Obóz]
// The same three on the new board, which stand there but are no buildings.
const CHEST_THING = { id: 'chest' };
const COLLECTOR_THING = { id: 'collector' };
const STONE_THING = { id: 'cornerstone' };
// [/Nowy Obóz]
// The pieces last picked on the fire spirit's slider, while its building's
// screen stays open: a newly opened screen starts at one piece (the author:
// "suwak był ustawiony na najniższą wartość").
let fireChoice = null;
// The resource last given at the Stół rozbiórki's exchange and the pieces
// last picked there, the same way.
const exchangeChoice = { from: null, amount: null };
// The part open at the scrap dealer's counter and the pieces picked of it
// (#351), the same way.
const shopChoice = { partId: null, count: null };
// The order of the Kowadło's items (a player's idea the author wants,
// 19.11.2026: „Można by dodać sortowanie itemów np. w kowadle”), kept on the
// device as the bag's: one of the Kowadło's `sort` in data/buildings.json,
// the game's own at first (the worn ones first, then the bag's newest).
const ANVIL_SORT_KEY = 'insight-anvil-sort';
let anvilSort = 'worn';
try {
  anvilSort = localStorage.getItem(ANVIL_SORT_KEY) ?? 'worn';
} catch {
  // Without storage the game's order.
}

export function mountCamp(container, { params, backHash = '#/walka' }) {
  // An unknown building in the address leads back to the board. The camp's
  // own level has a screen like a building's.
  const { building: id } = params;
  if (id && id !== CHEST && !buildingOf(id)) {
    location.replace(CAMP);
    return {};
  }
  let at = id;
  const mount = () => {
    // [Nowy Obóz]
    if (drawnAnew() && desktopLayout() && window.matchMedia(BESIDE).matches) return mountBeside(container, at, backHash);
    // [/Nowy Obóz]
    return at ? mountPlace(container, at) : mountBoard(container, backHash);
  };
  let anew = drawnAnew();
  let shown = mount();
  return {
    follow(next) {
      if (!shown.follow?.(next)) return false;
      at = next.building ?? null;
      return true;
    },
    update() {
      if (drawnAnew() === anew) return void shown.update?.();
      // „Stary Obóz” put on or taken off under the board, in „Wygląd Obozu”: the
      // other board, laid out its own way, takes the place of this one.
      anew = !anew;
      shown.unmount?.();
      shown = mount();
    },
    tick: (now) => shown.tick?.(now),
    unmount: () => shown.unmount?.(),
  };
}
// The screen of a building, or of the Skrzynia Konta.
const mountPlace = (container, id) => (id === CHEST ? mountChest(container, () => leaveView(CAMP, 1, HISTORY_KEY)) : mountBuilding(container, id));

// [Nowy Obóz]
// On a computer with room for both the new board stays at the left, and beside it
// is what the camp's page has over and under it, or the screen of the building
// tapped on it (the author's 3672).
const BESIDE = '(min-width: 1700px)';
function mountBeside(container, id, backHash) {
  const [board, side] = [h('div', { class: 'camp-beside-board' }), h('div', { class: 'camp-beside-side' })];
  fill(container, h('div', { class: 'camp-beside' }, board, side));
  const camp = mountBoard(side, backHash, board);
  let place = null;
  function follow({ building = null }) {
    if (building && building !== CHEST && !buildingOf(building)) return false;
    place?.unmount?.();
    camp.beside(building);
    place = building ? mountPlace(side, building) : null;
    return true;
  }
  follow({ building: id });
  return {
    follow,
    update() {
      camp.update();
      place?.update?.();
    },
    tick(now) {
      camp.tick(now);
      place?.tick?.(now);
    },
    unmount() {
      camp.unmount();
      place?.unmount?.();
    },
  };
}
// [/Nowy Obóz]

// The camp's own level, which grows like a building but stands on no plot.
const campOf = () => state.character.camp.level;
// A building by its id: the camp's own level and the Chata among them, though
// they are not of its plots.
const buildingOf = (id) =>
  [
    campOf(),
    // [Chata]
    state.character.camp.house,
    // [/Chata]
    ...state.character.camp.buildings,
  ].find((building) => building?.id === id);
// The taller board, with room for the Osada's buildings (the Kwatery), once
// the character has the Osada, and the Warownia's ("fortress", camp-art.js)
// once the camp has turned into one.
const tall = () => (state.character.camp.cornerstone?.fortress?.stands ? 'fortress' : Boolean(state.character.settlementOpen));
// The look of the whole camp the character wears (#292), drawn over every
// board and every look of the buildings (camp-art.js), or none: „Stary Obóz” is the
// camp's own, on the old boards.
const campStyle = () => (oldBoards() ? null : (state.character.campStyle ?? null));
// Whether the camp has its new board, where CAMP_BOARD is on: not for a character
// that wears „Stary Obóz”.
// [Nowy Obóz]
const drawnAnew = () => Boolean(state.content.campBoard) && !oldBoards();
// [Nowy Obóz: else]
// const drawnAnew = () => false;
// [/Nowy Obóz]
// The old board's shape: with the band for the Chata (camp-art.js), once the
// character has reached it, but not in the look of the camp of the future, whose old
// board has no place for it.
const shape = () => {
  const board = tall();
  // [Chata]
  if (state.character.camp.house && !campStyle()) return withHome(board);
  // [/Chata]
  return board;
};

// The Kamień węgielny Warowni's window: what it is and how many buildings
// stand at their highest level, and the camp's level, out of all; below,
// the Duch budowniczego, who buys the camp's resources (builder-spirit.js).
// It shows the character as it is now, so a sale's window comes back to it
// with the new numbers.
function cornerstoneSheet() {
  const stone = state.character.camp.cornerstone;
  openSheet(
    h('h2', { class: 'sheet-title', text: stone.name }),
    h('p', { class: 'muted cornerstone-text', text: stone.text }),
    h(
      'div',
      { class: 'cornerstone-rows' },
      stone.rows.map((row) => meter({ label: row.label, value: row.done, max: row.of, kind: 'cornerstone' }).element),
    ),
    // Where the Warownia is in the game, its own part says what comes next.
    stone.ready && !stone.fortress && h('p', { class: 'system-hint', text: stone.ready }),
    // The camp's transformation into a Warownia (fortress.js).
    stone.fortress && fortressPart(stone.fortress, cornerstoneSheet),
    stone.spirit && spiritPart(stone.spirit, (good) => spiritSaleSheet(stone.spirit, good, cornerstoneSheet)),
  );
}

// The Zbieracz Systemu's offer: his name, what he does, his price in
// Punkty Systemu and "Kup", or the points missing. He first cost gold (the
// author: „po kliknięciu w niego wyświetlać się będzie opcja zakupu za sporą
// ilość złota”), then the author (16.12.2026): „Zbieracz Systemu niech od tej
// pory zamiast złota kosztuje 200 Punktów Systemu. Niech ci co go kupili
// zawczasu mają go nadal.” Once bought he leaves the board, and the game
// collects the full stores by itself (the server's settleCollector).
function collectorSheet() {
  const collector = state.character.camp.collector;
  const short = collector.price - state.character.systemPoints;
  openSheet(
    h('div', { class: 'collector-head' }, h('span', { class: 'collector-art' }, campIcon(collector.art)), h('h2', { class: 'sheet-title', text: collector.name })),
    h('p', { class: 'sheet-text', text: collector.texts.offer }),
    h('p', { class: 'sheet-text avatar-price' }, icon(SYSTEM_POINTS_ICON, { size: 20 }), t(' {points}, jednorazowo i na zawsze', { points: systemPoints(collector.price) })),
    h('button', {
      type: 'button',
      class: 'button button--system',
      text: short > 0 ? t('Brakuje: {missing}', { missing: systemPoints(short) }) : t('Kup'),
      disabled: short > 0,
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const { character } = await call('POST', '/api/camp/collector');
          closeSheet();
          playSound('chest');
          toast(character.camp.collector.texts.bought);
        }),
    }),
  );
}

// The builds waiting after the one under way, each with the time it starts
// and "Anuluj".
function queuePanel() {
  const { queue, queueSize } = state.character.camp;
  if (queue.length === 0) return null;
  return h(
    'section',
    { class: 'card build-queue', 'aria-labelledby': 'build-queue-title' },
    h('h2', { class: 'card-title', id: 'build-queue-title', text: t('Kolejka budowy: {count} z {size}', { count: underWay(), size: queueSize }) }),
    h(
      'ol',
      { class: 'build-queue-list' },
      queue.map((entry) =>
        h(
          'li',
          { class: 'build-queue-item' },
          h('span', { class: 'build-queue-what' }, h('span', { text: levelOf(entry.name, entry.level) }), h('span', { class: 'build-queue-time', text: t('start {when}', { when: moment(entry.startsAt) }) })),
          cancelButton(entry),
        ),
      ),
    ),
  );
}

// `from`: where its bubble stood on the screen, for the effect of the store
// collected from there (GAME_FX, game-fx.js).
async function collectStore(building, from = null) {
  const had = walletEntries().find((entry) => entry.id === building.production?.resource)?.amount ?? 0;
  const { collected } = await call('POST', '/api/camp/collect', { buildingId: building.id });
  playSound('collect');
  toast(t('Zebrano: {resource} +{amount}.', { resource: resourceName(collected.resource).toLowerCase(), amount: formatNumber(collected.amount) }));
  fxCampStore(storeEffect(collected, had), from);
}

// Asked first (the author: "Wymiana złota na zasoby w ognisku potrzebuje
// dodatkowego okna potwierdzenia").
async function tradeAtFire(resource, amount, gold) {
  const sure = await confirmAction({
    title: t('Wymiana u ducha ognia'),
    text: t('Duch ognia weźmie {gold} złota i odda: {resource} +{amount}.', { gold: formatNumber(gold), resource: resourceName(resource).toLowerCase(), amount: formatNumber(amount) }),
    confirmLabel: t('Wymień'),
  });
  if (!sure) return;
  const { traded } = await call('POST', '/api/camp/trade', { resource, amount });
  playSound('collect');
  toast(
    t('Duch ognia przyjął {gold} złota i oddał: {resource} +{amount}.', {
      gold: formatNumber(traded.gold),
      resource: resourceName(traded.resource).toLowerCase(),
      amount: formatNumber(traded.amount),
    }),
  );
}

async function exchangeResources(from, to, amount, given) {
  const sure = await confirmAction({
    title: t('Wymiana zasobów'),
    text: t('Oddasz {given} × {from} i dostaniesz {amount} × {to}.', { given: formatNumber(given), from: resourceName(from), amount: formatNumber(amount), to: resourceName(to) }),
    confirmLabel: t('Wymień'),
  });
  if (!sure) return;
  const { exchanged } = await call('POST', '/api/camp/exchange', { from, to, amount });
  playSound('collect');
  toast(
    t('Wymieniono {given} × {from} na {amount} × {to}.', {
      given: formatNumber(exchanged.given),
      from: resourceName(exchanged.from),
      amount: formatNumber(exchanged.amount),
      to: resourceName(exchanged.to),
    }),
  );
}

async function buyParts(partId, count) {
  const { bought } = await call('POST', '/api/camp/buy', { partId, count });
  playSound('chest');
  const name = state.character.crafting.parts.find((part) => part.id === bought.partId)?.name ?? bought.partId;
  toast(t('Kupiono: {name} +{count} za {gold} złota.', { name, count: formatNumber(bought.count), gold: formatNumber(bought.gold) }));
}

// "Na poziomie 3 dojdą Okucia, a ceny spadną o 6%."
function shopNextText(next) {
  const cut = t('ceny spadną o {percent}%', { percent: Math.round(next.discount * 100) });
  if (next.added.length === 0) return t('Na poziomie {level} {cut}.', { level: next.level, cut });
  const parts = next.added.map((part) => part.name).join(t(' i '));
  // The verb agrees with the parts in Polish; English has one sentence.
  return next.added.length > 1 || next.added[0].gender === 'pl'
    ? t('Na poziomie {level} dojdą {parts}, a {cut}.', { level: next.level, parts, cut })
    : t('Na poziomie {level} dojdzie {parts}, a {cut}.', { level: next.level, parts, cut });
}

function heading(title, subtitle, back, badge = null) {
  return h(
    'div',
    { class: 'page-heading page-heading--back' },
    h(
      'div',
      { class: 'page-heading-text' },
      h('div', { class: 'page-title-row' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), badge),
      h('p', { class: 'page-subtitle', text: subtitle }),
    ),
    back,
  );
}

// Test mode only: the building being upgraded is ready at once, and with
// nothing being built the stores fill at once.
function testTools(building) {
  const producing = state.character.camp.buildings.some((candidate) => candidate.production);
  if (!state.user.testMode || !testModeOn() || (!building && !producing)) return null;
  return h(
    'div',
    { class: 'test-tools' },
    h('p', {
      class: 'test-tools-text',
      text: building ? t('Tryb testowy: budowa skończy się od razu.') : t('Tryb testowy: magazyny zapełnią się od razu.'),
    }),
    h('button', {
      type: 'button',
      class: 'button button--test',
      text: t('Pomiń czas'),
      onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/test/skip-build')),
    }),
  );
}

// The board: the glade with a plot for each building. A plot shows the
// building at its level, or an empty plot; scaffolding and a timer while it
// is being built, and a bubble to collect a production building's store.
// `apart`: where the new board stands by itself, beside the rest of the page.
function mountBoard(container, backHash, apart = null) {
  let ticks = [];
  let shownBuild = null;
  // The building whose screen stands beside the new board, in place of the rest.
  let open = null;
  // [Nowy Obóz]
  let scene = null;
  // [/Nowy Obóz]

  function render() {
    const character = state.character;
    const running = runningBuild();
    shownBuild = running?.endsAt ?? null;
    ticks = [];
    const nothingBuilt = !running && character.camp.buildings.every((building) => building.level === 0);
    // [Nowy Obóz]
    if (drawnAnew()) scene ??= campScene({ label: tall() === 'fortress' ? t('Plansza Warowni') : t('Plansza obozu'), over: overScene, again: render });
    if (apart && !scene.element.isConnected) fill(apart, scene.element);
    if (open) {
      scene.draw(campNow(running));
      return tick(serverNow());
    }
    // [/Nowy Obóz]
    fill(
      container,
      heading(
        t('Obóz'),
        t('Polana na skraju puszczy'),
        h('a', { class: 'button button--system back-button', href: backHash }, icon('back', { size: 20 }), t('Powrót')),
        h('span', { class: 'camp-level-badge', text: t('Poziom {level}', { level: campOf().level }) }),
      ),
      testTools(running),
      guided(materials(), 'camp-stock'),
      // [Nowy Obóz]
      !apart && scene?.element,
      // [/Nowy Obóz]
      !drawnAnew() && campBoard(character, running),
      nothingBuilt &&
        h('p', { class: 'system-hint camp-hint', text: t('Wybierz pusty plac, żeby zobaczyć koszt budowy. Zasoby znajdziesz na eksploracjach.') }),
      // [Chata]
      state.character.camp.house && !drawnAnew() && campStyle() && houseWay(running),
      // [/Chata]
      running && constructionPanel(running, ticks),
      queuePanel(),
      // „Ozdoby Obozu”, once the character owns a decoration (camp-decorations.js).
      campDecorationsPart(),
    );
    // [Nowy Obóz]
    scene?.draw(campNow(running));
    // [/Nowy Obóz]
    fitBoard();
    tick(serverNow());
  }

  // [Nowy Obóz]
  // The camp as its new board shows it (camp-board.js): all that stands on it, the
  // Chata at its level and in the look bought for it, and the decorations kept on.
  function campNow(running) {
    const { camp, winterLook, campDecorations = [] } = state.character;
    const standing = [...camp.buildings];
    // [Chata]
    if (camp.house) standing.push(asSeen(camp.house));
    // [/Chata]
    return {
      level: campOf().level,
      fortress: tall() === 'fortress',
      winter: Boolean(winterLook),
      style: campStyle(),
      hour: dayPart(),
      buildings: [...standing.map((building) => ({ ...building, underway: running?.buildingId === building.id })), CHEST_THING, ...(tall() ? [STONE_THING] : [])],
      decorations: campDecorations.filter((decoration) => decoration.on).map(({ art }) => art),
    };
  }

  // What is read and tapped on it, each thing at its own drawing.
  function overScene(camp, { box, px, times }) {
    const running = runningBuild();
    const site = (building, ...content) => h('div', { class: 'camp-site', vars: { ...box(boxOf(camp, building)), '--raised': `${raisedOver(camp, building) * px}px` } }, content);
    const collector = state.character.camp.collector;
    return [
      camp.buildings.filter(({ name }) => name).map((building) => site(building, plotLink(building, running), h('div', { class: 'camp-signs' }, plotSigns(building, running)))),
      site(CHEST_THING, chestLink({ drawn: true })),
      collector && !collector.owned && site(COLLECTOR_THING, collectorLink({ drawn: thingOn(camp, COLLECTOR_THING, { times, px }) })),
      tall() && site(STONE_THING, cornerstoneButton()),
      campLevelButton(running),
      boardFireworks(),
    ];
  }
  // [/Nowy Obóz]

  // The glade in the light of the hour in Poland, its palisade growing with
  // the camp's level, taller once the character has the Osada, with walls
  // once it is a Warownia. Under snow in the winter look (December, or the
  // switch in the Ustawienia), with the decorations kept on all year.
  function campBoard(character, running) {
    const winter = Boolean(character.winterLook);
    const shown = (character.campDecorations ?? []).filter((decoration) => decoration.on).map(({ spot, art }) => ({ spot, art }));
    const standing = [...character.camp.buildings];
    // [Chata]
    if (shape() !== tall()) standing.push(asSeen(character.camp.house));
    // [/Chata]
    return h(
      'div',
      {
        class: `camp-board camp-board--${dayPart()}${tall() ? ' camp-board--tall' : ''}${tall() === 'fortress' ? ' camp-board--fortress' : ''}${shape() === tall() ? '' : ' camp-board--home'}${campStyle() ? ` camp-board--style-${campStyle()}` : ''}`,
        role: 'group',
        'aria-label': tall() === 'fortress' ? t('Plansza Warowni') : t('Plansza obozu'),
      },
      boardArt(campOf().level, shape(), null, winter, campStyle()),
      standing.map((building) => plot(building, running)),
      campTouchesArt(shape(), shown, null, winter, campStyle()),
      chestLink(),
      collectorLink(),
      tall() && cornerstone(),
      campLevelButton(running),
      // Fireworks on New Year's Eve and New Year's Day (board-fireworks.js).
      boardFireworks(),
    );
  }

  // On a computer the board fits the screen's height, shrunk evenly (506 A;
  // the player: "muszę scrollować widok obozu po 20 lvl, jak się
  // wydłużył"): as wide as its shape allows in the room from its top down
  // to the screen's bottom, past the page's own margin there. styles.css
  // keeps it between the narrowest phone's board and its usual width. The
  // Warownia's board is one, its lower part scrolling with the page (#467;
  // the author: „Nie powinno tak być to już lepiej scrollować Warownię”),
  // where until 0.8.12 it stood in two parts side by side: as wide as each
  // of those parts was, so its buildings keep their size, with the top
  // FORTRESS_FIT units of its height on the screen. The Chata's band makes no
  // board narrower either.
  const FORTRESS_FIT = 474;
  function fitBoard() {
    const board = container.querySelector('.camp-board');
    if (!board || !desktopLayout()) return;
    const page = container.closest('.screen--game');
    const below = page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0;
    const room = window.innerHeight - (board.getBoundingClientRect().top + window.scrollY) - below;
    board.style.setProperty('--board-fit', `${Math.floor((room * BOARD_WIDTH) / (tall() === 'fortress' ? FORTRESS_FIT : boardHeight(tall())))}px`);
  }
  window.addEventListener('resize', fitBoard);
  const stopLayout = onLayoutChange(fitBoard);
  // The page's letters, loaded after the first look, may move the board.
  document.fonts?.ready.then(fitBoard);

  // The materials for building: gold and Punkty Systemu are in the top bar.
  // With the Zbieracz Systemu he flies to and fro over them, and their
  // frames pulse with the System's blue (753 A; styles.css).
  function materials() {
    const [, ...entries] = walletEntries();
    const collector = state.character.camp.collector?.owned ? state.character.camp.collector : null;
    return h(
      'ul',
      { class: `camp-materials${collector ? ' camp-materials--collector' : ''}`, 'aria-label': t('Zasoby') },
      entries.map((entry) =>
        h(
          'li',
          { class: 'camp-material', 'data-resource': entry.id },
          resourceArt(entry.id, 24),
          h('span', { text: entry.name }),
          h('strong', { text: formatNumber(entry.amount) }),
        ),
      ),
      collector && h('li', { class: 'camp-collector-flyer', 'aria-hidden': 'true' }, h('span', { class: 'camp-collector-flyer-art' }, campIcon(collector.art))),
    );
  }

  // "Rozwiń poziom obozu" in the board's very top left corner leads to the
  // camp's own screen (the author: "daj przycisk w lewy górny róg planszy
  // obozu"). It is small, on two lines, and while the camp grows its time
  // left follows "obozu", so nothing of it hangs over the plots or the
  // Tartak's bubble.
  function campLevelButton(running) {
    const hash = `${CAMP}/${campOf().id}`;
    return h(
      'a',
      {
        class: 'button button--system camp-level-button',
        href: hash,
        'data-guide': 'camp-level',
        onClick: (event) => openView(event, hash, HISTORY_KEY),
      },
      t('Rozwiń poziom'),
      h('br'),
      t('obozu'),
      running?.buildingId === campOf().id && timer(running),
    );
  }

  // Where the Skrzynia Konta stands on the old board, in its units.
  const chestSpot = () =>
    tall() === 'fortress' ? { x: FORTRESS_CHEST_SPOT.x, y: courtyardY(FORTRESS_CHEST_SPOT.y, shape()) } : { x: CHEST_SPOT.x, y: stretchY(CHEST_SPOT.y, shape()) };

  // The Skrzynia Konta: the chest's picture with its name, like a plot.
  // Below the level it opens at (`chestLock`, the author: „miec kłódkę i
  // być zablokowana do 20 poziomu postaci”, 843) it has a padlock, and a
  // tap only says when it opens. `drawn`: on the new board, which has its
  // picture and its place.
  function chestLink({ drawn = false } = {}) {
    const hash = `${CAMP}/${CHEST}`;
    const lock = state.character.chestLock ?? null;
    const lockText = lock && t('Skrzynia Konta otworzy się na {level}. poziomie postaci.', { level: lock.level });
    return h(
      'a',
      {
        class: [drawn ? 'camp-plot' : 'camp-chest', lock && 'camp-chest--locked', open === CHEST && 'camp-plot--open'].filter(Boolean).join(' '),
        href: hash,
        'aria-label': lock ? t('Skrzynia Konta, zablokowana do {level}. poziomu postaci', { level: lock.level }) : t('Skrzynia Konta'),
        // Beside the Magazyn on either board, at the top of the taller one's band.
        style: drawn
          ? {}
          : {
              left: `${(chestSpot().x / BOARD_WIDTH) * 100}%`,
              top: `${(chestSpot().y / boardHeight(shape())) * 100}%`,
            },
        onClick: (event) => {
          if (!lock) return openView(event, hash, HISTORY_KEY);
          event.preventDefault();
          toast(lockText);
        },
      },
      !drawn && h('span', { class: 'camp-chest-art' }, materialSprite('chest')),
      lock && h('span', { class: 'camp-chest-lock', 'aria-hidden': 'true' }, icon('lock', { size: 15 })),
      h('span', { class: 'camp-plot-label' }, h('span', { text: t('Skrzynia Konta') })),
    );
  }

  // The Zbieracz Systemu right beside the Skrzynia Konta, as big as the
  // chest and with no name under it (the author: „bez opisu”), until he is
  // bought: a tap shows his offer. `drawn`: his picture of the new board, which
  // has his place.
  function collectorLink({ drawn = null } = {}) {
    const collector = state.character.camp.collector;
    if (!collector || collector.owned) return null;
    const chest = chestSpot();
    return h(
      'button',
      {
        type: 'button',
        class: `camp-collector${drawn ? ' camp-collector--drawn' : ''}`,
        'aria-label': collector.name,
        style: drawn ? {} : { left: `${((chest.x - COLLECTOR_GAP) / BOARD_WIDTH) * 100}%`, top: `${(chest.y / boardHeight(shape())) * 100}%` },
        onClick: () => collectorSheet(),
      },
      h('span', { class: 'camp-collector-art' }, drawn ?? campIcon(collector.art)),
    );
  }

  // [Chata]
  // Shown while something waits in the Chata.
  function houseDot(kind = 'camp-house-dot') {
    const dot = h('span', { class: kind, role: 'img', 'aria-label': t('coś czeka w Chacie') });
    ticks.push((now) => {
      dot.hidden = !houseWaits(now);
    });
    return dot;
  }

  // The Chata (screens/house.js) under a board with no place for it: the way into
  // it once it stands, with a dot while something waits there, else to where it is
  // raised as the camp's buildings are; and the time its build has left.
  function houseWay(running) {
    const { level, name } = state.character.camp.house;
    const dot = houseDot('fold-part-dot');
    const hash = level > 0 ? '#/chata' : `${CAMP}/house`;
    return h('a', { class: 'way-row house-way', href: hash, onClick: (event) => openView(event, hash, HISTORY_KEY) }, h('span', {}, name, level > 0 && h('strong', { class: 'camp-plot-level', text: String(level) })), running?.buildingId === 'house' && timer(running), dot, icon('chevron', { size: 18 }));
  }

  // [/Chata]
  // The Kamień węgielny Warowni, like a plot: a tap shows how far the camp
  // is from the Warownia.
  function cornerstone() {
    return h(
      'div',
      {
        class: 'camp-plot-wrap',
        style: {
          left: `${((CORNERSTONE_SPOT.x - PLOT_WIDTH / 2) / BOARD_WIDTH) * 100}%`,
          top: `${((CORNERSTONE_SPOT.y - PLOT_HEIGHT / 2) / boardHeight(shape())) * 100}%`,
          width: `${(PLOT_WIDTH / BOARD_WIDTH) * 100}%`,
        },
      },
      cornerstoneButton(cornerstoneArt(campStyle())),
    );
  }
  function cornerstoneButton(art = null) {
    const stone = state.character.camp.cornerstone;
    return h(
      'button',
      { type: 'button', class: 'camp-plot camp-cornerstone', 'data-guide': 'plot-cornerstone', 'aria-label': stone.name, onClick: () => cornerstoneSheet() },
      art,
      h('span', { class: 'camp-plot-label' }, h('span', { text: stone.label })),
    );
  }

  // A plot's place on the board in its units, and how much larger than the others it is.
  const spotOf = (id) => ({ scale: 1, ...(campPlots(shape())[id] ?? { x: BOARD_WIDTH / 2, y: boardHeight(shape()) / 2 }) });

  function plot(building, running) {
    const spot = spotOf(building.id);
    const [width, height] = [PLOT_WIDTH * spot.scale, PLOT_HEIGHT * spot.scale];
    const underway = running?.buildingId === building.id;
    const empty = building.level === 0;
    return h(
      'div',
      {
        class: 'camp-plot-wrap',
        style: {
          left: `${((spot.x - width / 2) / BOARD_WIDTH) * 100}%`,
          top: `${((spot.y - height / 2) / boardHeight(shape())) * 100}%`,
          width: `${(width / BOARD_WIDTH) * 100}%`,
        },
      },
      plotLink(building, running, [
        plotArt(building.id, { level: building.level, building: underway, tier: building.look, style: campStyle(), outside: building.outside }),
        building.id === 'campfire' && !empty && campfireLight(buildingTier(building.level)),
      ]),
      plotSigns(building, running, spot.bubble),
    );
  }

  // The way to a building's own screen, with its name and level: on the old board
  // with its picture (`art`), on the new one over it.
  function plotLink(building, running, art = null) {
    const empty = building.level === 0;
    const underway = running?.buildingId === building.id;
    const waiting = !underway && building.queued.length > 0;
    let hash = `${CAMP}/${building.id}`;
    // [Chata]
    // A house that stands opens itself.
    if (building.id === 'house' && !empty) hash = '#/chata';
    // [/Chata]
    const said = [empty ? t('Pusty plac: {name}', { name: building.name }) : levelOf(building.name, building.level), underway && t('trwa budowa'), waiting && t('w kolejce')];
    return h(
      'a',
      {
        class: ['camp-plot', empty && 'camp-plot--empty', building.id === open && 'camp-plot--open'].filter(Boolean).join(' '),
        href: hash,
        'data-guide': `plot-${building.id}`,
        'aria-label': said.filter(Boolean).join(', '),
        onClick: (event) => openView(event, hash, HISTORY_KEY),
      },
      art,
      h(
        'span',
        { class: 'camp-plot-label' },
        h('span', { text: building.name }),
        !empty && h('strong', { class: 'camp-plot-level', text: String(building.level) }),
      ),
    );
  }

  // Over a building: the time its build has left, or that it waits in the queue,
  // and the bubble of its store or of a training that has ended.
  function plotSigns(building, running, place = null) {
    const underway = running?.buildingId === building.id;
    return [
      underway && timer(running),
      !underway && building.queued.length > 0 && h('span', { class: 'camp-plot-timer camp-plot-timer--queued', 'aria-hidden': 'true' }, icon('hourglass', { size: 12 }), t('w kolejce')),
      building.production && !building.production.paused && !state.character.camp.collector?.owned && bubble(building, place),
      building.training?.current && trainedBubble(building.training.current, place),
      building.greenhouse && !state.character.camp.collector?.owned && bedsBubble(place),
      // [Chata]
      building.id === 'house' && houseDot(),
      // [/Chata]
    ];
  }

  // The campfire's flickering glow and its smoke over its picture, at the
  // fire of each of its looks (styles.css); still with the animations off.
  function campfireLight(tier) {
    return h(
      'span',
      { class: `camp-fire camp-fire--${tier}`, 'aria-hidden': 'true' },
      h('span', { class: 'camp-fire-glow' }),
      h('span', { class: 'camp-smoke' }),
      h('span', { class: 'camp-smoke camp-smoke--late' }),
    );
  }

  function timer(running) {
    const time = h('span', {});
    ticks.push((now) => {
      setTimer(time, formatCountdown(running.endsAt - now));
    });
    return h('span', { class: 'camp-plot-timer', 'aria-hidden': 'true' }, icon('hourglass', { size: 12 }), time);
  }

  // What the store holds, counted up every second; a tap collects it.
  // `place` 'side' puts it at the plot's side instead of its corner. None
  // with the Zbieracz Systemu, who collects as it goes (753 A).
  function bubble(building, place) {
    const store = building.production;
    const amount = h('span', {});
    const button = h(
      'button',
      {
        type: 'button',
        class: `camp-bubble${place === 'side' ? ' camp-bubble--side' : ''}`,
        onClick: (event) => {
          const box = event.currentTarget.getBoundingClientRect();
          return withButton(event.currentTarget, () => collectStore(building, { x: box.left + box.width / 2, y: box.top + box.height / 2 }));
        },
      },
      resourceArt(store.resource, 14),
      amount,
    );
    ticks.push((now) => {
      const held = storeAmount(store, now);
      const full = held >= store.capacity;
      button.hidden = held < 1;
      amount.textContent = `+${formatNumber(held)}`;
      button.classList.toggle('camp-bubble--full', full);
      const what = { resource: resourceName(store.resource).toLowerCase(), amount: held };
      button.setAttribute('aria-label', full ? t('Zbierz: {resource} +{amount}, magazyn pełny', what) : t('Zbierz: {resource} +{amount}', what));
    });
    return button;
  }

  // "Odbierz" over the Plac treningowy once its training has ended, claimed
  // with a tap, also while the character explores (a player, 26.12.2026:
  // whenever they thought of it, the character was out).
  function trainedBubble(training, place) {
    const button = h('button', {
      type: 'button',
      class: `camp-bubble camp-bubble--full${place === 'side' ? ' camp-bubble--side' : ''}`,
      text: t('Odbierz'),
      'aria-label': t('Odbierz trening'),
      onClick: (event) => withButton(event.currentTarget, claimTraining),
    });
    ticks.push((now) => {
      button.hidden = training.endsAt > now;
    });
    return button;
  }

  // „Zbierz” over the Szklarnia the same way, once its herbs are full.
  function bedsBubble(place) {
    const button = h('button', {
      type: 'button',
      class: `camp-bubble camp-bubble--full${place === 'side' ? ' camp-bubble--side' : ''}`,
      text: t('Zbierz'),
      'aria-label': t('Zbierz zioła'),
      onClick: (event) => withButton(event.currentTarget, collectBeds),
    });
    ticks.push((now) => {
      button.hidden = fullBeds(state.character, now).length === 0;
    });
    return button;
  }

  function tick(now) {
    // The upgrade ended: the board draws it again (app.js asks for the character).
    if ((runningBuild(now)?.endsAt ?? null) !== shownBuild) {
      render();
      return;
    }
    for (const update of ticks) update(now);
  }

  render();
  return {
    update: render,
    tick,
    // [Nowy Obóz]
    beside(id) {
      open = id;
      render();
    },
    // [/Nowy Obóz]
    unmount() {
      window.removeEventListener('resize', fitBoard);
      stopLayout();
    },
  };
}

// A building as it is seen in the camp, on every board of it and on its own screen:
// the Chata in the look it has from outside.
function asSeen(building) {
  // [Chata]
  if (building.id === 'house') return { ...building, outside: state.houseNews?.look };
  // [/Chata]
  return building;
}

// [Nowy Obóz]
// A building on its own screen as the new board draws it, one not built yet as it
// will stand first, faint.
const asDrawn = (building, underway) =>
  buildingAlone({ style: campStyle(), winter: Boolean(state.character.winterLook) }, { ...asSeen(building), level: Math.max(1, building.level), underway });
// [/Nowy Obóz]

// A building's screen. Building comes first, at the top, so nobody scrolls
// down for it (the author's wish): the build under way, the levels waiting
// and the next level with the cost and "Zbuduj" or "Ulepsz". Below them the
// Stół rozbiórki's own work, its materials, queue and parts (the author:
// its basic function higher up), then the picture, what the building gives
// now and its store, trade or exchange.
function mountBuilding(container, id) {
  let ticks = [];
  let shownBuild = null;
  fireChoice = null;
  exchangeChoice.amount = null;
  shopChoice.partId = null;
  shopChoice.count = null;
  // The Kwatery's companions (companions.js), mounted once and kept while
  // the screen redraws itself, so a redraw does not load them again.
  let quarters = null;
  const quartersPanel = () => {
    if (!quarters) {
      const holder = h('div', { class: 'quarters-companions', 'data-guide': 'quarters-companions' });
      quarters = { holder, ...mountQuarters(holder) };
    } else quarters.refresh();
    return quarters.holder;
  };

  function render() {
    const own = id === campOf().id;
    const building = buildingOf(id);
    const running = runningBuild();
    shownBuild = running?.endsAt ?? null;
    ticks = [];
    const underway = running?.buildingId === id;
    fill(
      container,
      heading(
        building.name,
        building.level === 0 ? t('Pusty plac') : t('Poziom {level} z {max}', { level: building.level, max: building.maxLevel }),
        h(
          'button',
          { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(CAMP, 1, HISTORY_KEY) },
          icon('back', { size: 20 }),
          t('Powrót'),
        ),
      ),
      testTools(running),
      // [Chata]
      id === 'house' && building.level > 0 && h('a', { class: 'button button--system', href: '#/chata', onClick: enterHouse }, t('Wejdź do Chaty')),
      // [/Chata]
      underway && constructionPanel(running, ticks),
      waitingNote(id),
      withChest(['resource'], () => nextLevel(building)),
      // At the camp's top with more to come in the Warownia (618).
      building.beyond && h('p', { class: 'muted small', text: building.beyond }),
      building.crafts && craftTableSection(ticks, salvagePicker),
      building.upgrades && upgradeList(building),
      // The Warownia's buildings (fortress.js).
      building.training && trainingSection(building.training, ticks),
      building.blessing && blessingSection(building.blessing),
      building.greenhouse && greenhouseSection(building.greenhouse, ticks),
      building.gearSets && gearSetsSection(building.gearSets),
      // The companions live in the Kwatery once they stand (the author: "Po
      // zwerbowaniu postac powinna [...] pojawić się w Kwaterach").
      id === 'quarters' && building.level > 0 && quartersPanel(),
      h(
        'article',
        { class: 'card building-view', 'aria-label': building.name },
        // [Nowy Obóz]
        !own && drawnAnew() && h('div', { class: `building-art${building.level < 1 ? ' building-art--ahead' : ''}` }, asDrawn(building, underway)),
        // [/Nowy Obóz]
        !own && !drawnAnew() && (id !== 'house' || !campStyle()) && h('div', { class: 'building-art' }, plotArt(id, { level: building.level, building: underway, tier: building.look, style: campStyle(), outside: asSeen(building).outside })),
        // In the simplified mode only what the building gives, in one line:
        // its description is short already, so a fold would not save room
        // (#299).
        h('p', { class: 'region-description', text: (simpleMode() && building.brief) || building.description }),
        building.effect && h('p', { class: 'building-effect' }, h('strong', { text: t('Teraz: ') }), building.effect),
        building.production && storeView(building),
        building.trade && tradeView(building.trade),
        building.shop && saleView(),
        building.shop && shopView(building.shop),
        building.exchange && withChest(['resource'], () => exchangeView(building.exchange)),
      ),
    );
    tick(serverNow());
  }

  // The Kowadło's work: the character's items, worn first, each opening its
  // card with the upgrade, as from the backpack (character.js). The author:
  // items are upgraded "nie tylko na Kowadle, ale i z pozycji samego
  // przedmiotu". "Sortuj:" over them, as over the bag, orders the worn and
  // the bag's together (anvilSort); the worn keep their "założony".
  function upgradeList(building) {
    const character = state.character;
    const worn = Object.values(character.equipment).filter(Boolean);
    const wornIds = new Set(worn.map((item) => item.id));
    const sort = state.content.anvilSort;
    const orders = sort?.orders ?? [];
    const chosen = orders.some((one) => one.id === anvilSort) ? anvilSort : orders[0]?.id;
    const order = itemOrder(chosen);
    const items = [...worn, ...character.bag].map((item) => ({ item, equipped: wornIds.has(item.id) }));
    if (order) items.sort((a, b) => order(a.item, b.item));
    // By Tier every Tier's under its name.
    const placed = (row) => (chosen === 'tier' ? byTiers(items.map(({ item, equipped }) => ({ tier: item.tier, item, equipped })), row) : items.map(row));
    return h(
      'section',
      { class: 'card anvil-items', 'aria-labelledby': 'anvil-items' },
      h('h2', { class: 'card-title', id: 'anvil-items', text: t('Ulepszanie przedmiotów') }),
      h('p', {
        class: 'muted',
        text:
          building.level > 0
            ? t('Wybierz przedmiot, żeby go ulepszyć. Kowadło ulepsza do +{level}.', { level: building.level })
            : t('Zbuduj Kowadło, żeby ulepszać przedmioty. Ulepszysz je tu albo z karty przedmiotu w plecaku.'),
      }),
      items.length > 1 &&
        orders.length > 1 &&
        sortButtons({
          orders: orders.map(({ id: orderId, name }) => ({ id: orderId, label: name })),
          chosen,
          label: sort.label,
          onPick: (orderId) => {
            anvilSort = orderId;
            try {
              localStorage.setItem(ANVIL_SORT_KEY, orderId);
            } catch {
              // Kept while the page is open.
            }
            render();
          },
        }),
      items.length === 0
        ? h('p', { class: 'muted', text: t('Nie masz jeszcze przedmiotów.') })
        : h(
            'ul',
            { class: 'item-list' },
            placed(({ item, equipped }) =>
              h(
                'li',
                {},
                h(
                  'button',
                  // Tapped here to be upgraded: the card opens with the Kowadło unfolded.
                  { type: 'button', class: 'item-row', onClick: () => itemSheet(item, { equipped, anvil: true }) },
                  itemSummary(item),
                  equipped && h('span', { class: 'chip', text: t('założony') }),
                ),
              ),
            ),
          ),
    );
  }

  // The store of a production building: how full it is, when it fills up,
  // and "Zbierz"; with the Zbieracz Systemu, that he collects it as it goes
  // (753 A), with no "Zbierz": what is made waits only for the server's next
  // answer, at most about a minute (app.js: watchStores).
  function storeView(building) {
    const store = building.production;
    const collector = state.character.camp.collector?.owned ? state.character.camp.collector : null;
    const amount = h('strong', {});
    const fillBar = h('div', { class: 'bar-fill bar-fill--gold' });
    const hint = h('p', { class: 'store-hint' });
    let collecting = false; // the tick must not enable the button mid-request
    const button = h('button', {
      type: 'button',
      class: 'button button--world',
      text: t('Zbierz'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          collecting = true;
          try {
            await collectStore(building);
          } finally {
            collecting = false;
          }
        }),
    });
    ticks.push((now) => {
      const held = storeAmount(store, now);
      amount.textContent = `${formatNumber(held)} / ${formatNumber(store.capacity)}`;
      growBar(fillBar, held / store.capacity);
      hint.textContent = store.paused
        ? t('Rozbudowa: produkcja ruszy po jej końcu.')
        : held >= store.capacity
          ? t('Magazyn pełny: produkcja stoi do zebrania.')
          : t('Pełny za {time}.', { time: formatCountdown(storeFullAt(store) - now) });
      hint.hidden = Boolean(collector) && !store.paused;
      button.disabled = collecting || held < 1;
    });
    return h(
      'div',
      { class: 'store' },
      h(
        'p',
        { class: 'store-head' },
        resourceArt(store.resource, 18),
        h('span', { text: t('Magazyn: {resource}', { resource: resourceName(store.resource) }) }),
        amount,
      ),
      h('div', { class: 'bar' }, fillBar),
      hint,
      collector && h('p', { class: 'store-hint', text: collector.texts.hint }),
      !collector && button,
    );
  }

  // The fire spirit: gold for a resource at a tap, up to the pieces left
  // today, and the price and the pieces a day of the next level. The slider,
  // with a button for one piece more or less, picks how many (the author:
  // "Limit wymian u ducha ognia ustal na jednostki, nie na liczby wymian").
  function tradeView(trade) {
    const pieces = (count) => countOf(count, 'sztuka', 'sztuki', 'sztuk');
    const head = [
      h('h2', { class: 'fire-trade-title', text: trade.title }),
      h('p', { class: 'fire-trade-text', text: trade.text }),
      h('p', { class: 'store-head' }, h('span', { text: t('Cena') }), h('strong', { text: t('{gold} złota za sztukę', { gold: formatNumber(trade.unitGold) }) })),
    ];
    const next =
      trade.next &&
      h('p', {
        class: 'store-hint',
        text: t('Na poziomie {level}: {gold} złota za sztukę, do {pieces} dziennie.', { level: trade.next.level, gold: formatNumber(trade.next.unitGold), pieces: pieces(trade.next.perDay) }),
      });
    if (trade.left < 1) {
      return h(
        'section',
        { class: 'fire-trade', 'aria-label': trade.title },
        ...head,
        h('p', { class: 'store-hint', text: t('Na dziś duch ognia nie przyjmie już złota. Wróć po północy.') }),
        next,
      );
    }
    // One piece, or the last choice while the screen is open.
    let amount = Math.max(1, Math.min(trade.left, fireChoice ?? 1));
    const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider fire-trade-slider',
      min: 1,
      max: trade.left,
      step: 1,
      value: amount,
      'aria-label': t('Ile sztuk wymienić'),
      disabled: trade.left < 2,
      onInput: () => choose(Number(slider.value)),
    });
    const stepButton = (sign, label) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': label,
        text: sign < 0 ? '−' : '+',
        onClick: () => choose(amount + sign),
      });
    const less = stepButton(-1, t('O sztukę mniej'));
    const more = stepButton(1, t('O sztukę więcej'));
    const hint = h('p', { class: 'store-hint' });
    const buttons = trade.resources.map((id) => {
      const label = h('span', {});
      const button = h(
        'button',
        {
          type: 'button',
          class: 'button button--world fire-trade-button',
          onClick: (event) => withButton(event.currentTarget, () => tradeAtFire(id, amount, amount * trade.unitGold)),
        },
        resourceArt(id, 18),
        label,
      );
      return { id, button, label };
    });
    function choose(next) {
      set(next);
      fireChoice = amount;
    }
    function set(next) {
      amount = Math.max(1, Math.min(trade.left, next));
      const gold = amount * trade.unitGold;
      const short = state.character.gold < gold;
      slider.value = String(amount);
      const price = t('{pieces} za {gold} złota', { pieces: pieces(amount), gold: formatNumber(gold) });
      slider.setAttribute('aria-valuetext', price);
      slider.style.setProperty('--fill', `${((amount - 1) / Math.max(1, trade.left - 1)) * 100}%`);
      value.textContent = price;
      less.disabled = amount <= 1;
      more.disabled = amount >= trade.left;
      for (const { id, button, label } of buttons) {
        label.textContent = `${resourceName(id)} +${formatNumber(amount)}`;
        button.disabled = short;
        button.setAttribute('aria-label', t('Wymień {gold} złota na: {resource} +{amount}', { gold: formatNumber(gold), resource: resourceName(id).toLowerCase(), amount: formatNumber(amount) }));
      }
      const left = t('Na dziś zostało: {left} z {pieces}.', { left: formatNumber(trade.left), pieces: pieces(trade.perDay) });
      hint.textContent = short ? t('{left} Brakuje złota na tę wymianę.', { left }) : left;
    }
    set(amount);
    return h(
      'section',
      { class: 'fire-trade', 'aria-label': trade.title },
      ...head,
      h('p', { class: 'fire-trade-pick' }, value),
      h('div', { class: 'duration-row' }, less, slider, more),
      h('div', { class: 'fire-trade-buttons' }, buttons.map(({ button }) => button)),
      hint,
      next,
    );
  }

  // The Stół rozbiórki's exchange: the resource that goes, then how many
  // pieces of another come for it, by the slider with a button for one more
  // or less, and a button for each of the other resources; the rate now and
  // at the next level (the author: "wymiany zasobów typu kamień na drewno w
  // stosunku 1 za 10 i aż do 1 do 1 przy poziomie 10-tym").
  function exchangeView(exchange) {
    const section = h('section', { class: 'fire-trade resource-exchange', 'aria-label': exchange.title });
    const have = (id) => (state.character.resources[id] ?? 0) + inChest('resource', id);
    const pieces = (count) => countOf(count, 'sztuka', 'sztuki', 'sztuk');
    function draw() {
      // The last resource given, or the one there is most of.
      const from = exchange.resources.includes(exchangeChoice.from)
        ? exchangeChoice.from
        : exchange.resources.reduce((best, id) => (have(id) > have(best) ? id : best));
      const most = Math.floor(have(from) / exchange.rate);
      const picker = h(
        'div',
        { class: 'segmented segmented--three', role: 'group', 'aria-label': t('Oddajesz') },
        exchange.resources.map((id) =>
          h(
            'button',
            {
              type: 'button',
              class: 'segmented-option exchange-option',
              'aria-pressed': String(id === from),
              onClick: () => {
                exchangeChoice.from = id;
                draw();
              },
            },
            h('span', { class: 'exchange-option-name' }, resourceArt(id, 16), resourceName(id)),
            h('small', { text: t('masz {count}', { count: haveText(have(id), inChest('resource', id)) }) }),
          ),
        ),
      );
      const head = [
        h('h2', { class: 'fire-trade-title', text: exchange.title }),
        h('p', { class: 'fire-trade-text', text: exchange.text }),
        h('p', { class: 'store-head' }, h('span', { text: t('Stawka') }), h('strong', { text: t('{pieces} za 1', { pieces: pieces(exchange.rate) }) })),
        h('p', { class: 'exchange-label', text: t('Oddajesz') }),
        picker,
      ];
      const next = exchange.next && h('p', { class: 'store-hint', text: t('Na poziomie {level}: {pieces} za 1.', { level: exchange.next.level, pieces: pieces(exchange.next.rate) }) });
      if (most < 1) {
        fill(
          section,
          ...head,
          h('p', { class: 'store-hint', text: t('Za mało: {resource}. Jedna sztuka innego zasobu to {pieces}.', { resource: resourceName(from).toLowerCase(), pieces: pieces(exchange.rate) }) }),
          next,
        );
        return;
      }
      let amount = Math.max(1, Math.min(most, exchangeChoice.amount ?? 1));
      const value = h('output', { class: 'fire-trade-amount', 'aria-live': 'off' });
      const slider = h('input', {
        type: 'range',
        class: 'duration-slider fire-trade-slider',
        min: 1,
        max: most,
        step: 1,
        value: amount,
        'aria-label': t('Ile sztuk wziąć'),
        disabled: most < 2,
        onInput: () => choose(Number(slider.value)),
      });
      const stepButton = (sign, label) =>
        h('button', {
          type: 'button',
          class: 'button button--world duration-step',
          'aria-label': label,
          text: sign < 0 ? '−' : '+',
          onClick: () => choose(amount + sign),
        });
      const less = stepButton(-1, t('O sztukę mniej'));
      const more = stepButton(1, t('O sztukę więcej'));
      const fromChest = h('p', { class: 'store-hint' });
      const buttons = exchange.resources
        .filter((id) => id !== from)
        .map((id) => {
          const label = h('span', {});
          const button = h(
            'button',
            {
              type: 'button',
              class: 'button button--world fire-trade-button',
              onClick: (event) => withButton(event.currentTarget, () => exchangeResources(from, id, amount, amount * exchange.rate)),
            },
            resourceArt(id, 18),
            label,
          );
          return { id, button, label };
        });
      function choose(nextAmount) {
        amount = Math.max(1, Math.min(most, nextAmount));
        exchangeChoice.amount = amount;
        const given = amount * exchange.rate;
        slider.value = String(amount);
        const price = t('{pieces} za {given} × {resource}', { pieces: pieces(amount), given: formatNumber(given), resource: resourceName(from) });
        slider.setAttribute('aria-valuetext', price);
        slider.style.setProperty('--fill', `${((amount - 1) / Math.max(1, most - 1)) * 100}%`);
        value.textContent = price;
        fromChest.textContent = costUse({ [from]: given });
        fromChest.hidden = !fromChest.textContent;
        less.disabled = amount <= 1;
        more.disabled = amount >= most;
        for (const { id, button, label } of buttons) {
          label.textContent = `${resourceName(id)} +${formatNumber(amount)}`;
          button.setAttribute(
            'aria-label',
            t('Wymień {given} × {from} na {amount} × {to}', { given: formatNumber(given), from: resourceName(from), amount: formatNumber(amount), to: resourceName(id) }),
          );
        }
      }
      choose(amount);
      fill(
        section,
        ...head,
        h('p', { class: 'fire-trade-pick' }, value),
        h('div', { class: 'duration-row' }, less, slider, more),
        fromChest,
        h('div', { class: 'fire-trade-buttons' }, buttons.map(({ button }) => button)),
        next,
      );
    }
    draw();
    return section;
  }

  // The scrap dealer buys the bag's items too: all up to a rarity at once
  // here, or one, an upgraded one too, from its card in the bag (the
  // author's words).
  function saleView() {
    return h(
      'section',
      { class: 'fire-trade scrap-sale', 'aria-label': t('Skup przedmiotów') },
      h('h2', { class: 'fire-trade-title', text: t('Skup przedmiotów') }),
      h('p', { class: 'fire-trade-text', text: t('Złomiarz kupi zbędne przedmioty z plecaka. Sprzedasz u niego przedmioty także bezpośrednio z pozycji plecaka.') }),
      h('button', { type: 'button', class: 'button button--world', onClick: scrapperSheet, text: t('Sprzedaj zbędne przedmioty') }),
    );
  }

  // The scrap dealer's counter (#351, the author, 15.12.2026: „lada
  // złomiarza powinna po prostu wyświetlać ikony konkretnych części i po
  // kliknięciu danej pojawiać powinien się suwak który pozwala wybrać ile
  // chce się kupić danych części, żeby mniej miejsca to zajmowało”): a tile
  // for each part he has, framed in its rarity's colour as in the bag, with
  // its price under it by a coin, as the gold at the top of the screen, so
  // it takes no word in any language. A tap opens under the tiles that
  // part: its price,
  // how many the character has and he still sells today, and the slider of
  // how many with "Kup za" (#330); a second tap folds it. The part stays
  // open while the screen redraws after a purchase. What the next level
  // adds stays below.
  function shopView(shop) {
    const section = h('section', { class: 'fire-trade scrap-shop', 'aria-label': shop.title });
    const parts = shop.parts.map((offer) => ({ ...offer, part: state.character.crafting.parts.find((own) => own.id === offer.id) }));
    function draw(glide = false) {
      const picked = parts.find((entry) => entry.id === shopChoice.partId) ?? null;
      const panel = picked ? shopPanel(picked) : h('p', { class: 'store-hint', text: t('Stuknij część, żeby wybrać, ile kupić.') });
      fill(
        section,
        h('h2', { class: 'fire-trade-title', text: shop.title }),
        h('p', { class: 'fire-trade-text', text: shop.text }),
        h('ul', { class: 'shop-tiles' }, parts.map((entry) => shopTile(entry, entry === picked))),
        panel,
        shop.next && h('p', { class: 'store-hint', text: shopNextText(shop.next) }),
      );
      // A part opened low on the screen comes up into sight.
      if (glide && picked) glideIntoSight(panel);
    }
    function shopTile({ id, price, daily, left, part }, open) {
      return h(
        'li',
        { class: 'shop-tile' },
        h(
          'button',
          {
            type: 'button',
            class: `slot slot--bag shop-tile-pick${left === 0 ? ' slot--locked' : ''}`,
            vars: { '--rarity': part.color },
            'data-shop-pick': id,
            'aria-pressed': String(open),
            'aria-label': t('{name}: {gold} złota za sztukę, masz {count}, dziś zostało {left} z {all}', {
              name: part.name,
              gold: formatNumber(price),
              count: formatNumber(part.count),
              left: formatNumber(left),
              all: formatNumber(daily),
            }),
            onClick: () => {
              shopChoice.partId = open ? null : id;
              shopChoice.count = null;
              draw(!open);
            },
          },
          materialIcon(id, 32),
        ),
        h('span', { class: 'shop-tile-price', 'aria-hidden': 'true' }, goldArt(12), formatNumber(price)),
      );
    }
    // The part opened: on the Stół rozbiórki's slider (piecesPicker), from
    // one up to as many as he still sells today and the gold allows,
    // "najwięcej" for the most, and one "Kup za" with the gold they take.
    function shopPanel({ id, price, daily, left, part }) {
      const most = Math.min(left, Math.floor(state.character.gold / price));
      const head = h(
        'div',
        { class: 'item-head' },
        h('span', { class: 'item-art', vars: { '--rarity': part.color } }, materialIcon(id, 32)),
        h(
          'div',
          {},
          h('h3', { class: 'item-title', vars: { '--rarity': part.color }, text: part.name }),
          h(
            'p',
            { class: 'item-meta shop-meta' },
            h('strong', { class: 'shop-price', text: t('{gold} złota za sztukę', { gold: formatNumber(price) }) }),
            h('span', { text: t('masz {count}', { count: formatNumber(part.count) }) }),
          ),
        ),
      );
      const leftLine = h('p', { class: 'item-meta', text: t('Dziś zostało: {left} z {all}', { left: formatNumber(left), all: formatNumber(daily) }) });
      if (most < 1) {
        const why = left === 0 ? t('Na dziś złomiarz nie ma już tych części. Wróć jutro.') : t('Brakuje złota: jedna sztuka kosztuje {gold} złota.', { gold: formatNumber(price) });
        return h('div', { class: 'shop-pick', 'data-shop-panel': id }, head, leftLine, h('p', { class: 'store-hint', text: why }));
      }
      let count = 1;
      const pieces = piecesPicker(most, t('Ile części'), (next) => set(next), t('najwięcej'));
      const go = h('button', {
        type: 'button',
        class: 'button button--system',
        'data-shop-go': id,
        onClick: (event) => withButton(event.currentTarget, () => buyParts(id, count)),
      });
      function set(next) {
        count = Math.min(most, Math.max(1, next));
        shopChoice.count = count;
        pieces.show(count);
        go.textContent = t('Kup za {gold} zł', { gold: formatNumber(count * price) });
      }
      set(shopChoice.count ?? 1);
      return h('div', { class: 'shop-pick', 'data-shop-panel': id }, head, leftLine, pieces.node, go);
    }
    draw();
    return section;
  }

  function tick(now) {
    // The upgrade ended: the screen draws it again (app.js asks for the character).
    if ((runningBuild(now)?.endsAt ?? null) !== shownBuild) {
      render();
      return;
    }
    for (const update of ticks) update(now);
  }

  render();
  return {
    update: render,
    tick,
    unmount() {
      quarters?.unmount();
    },
  };
}
