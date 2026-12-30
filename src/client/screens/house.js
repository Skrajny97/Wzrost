// The Chata, the character's own house in the Obóz (src/server/house.js;
// DECISIONS.md, „Chata: ekran” and „Chata: poziom domu i siedem izb”): the house
// cut open over the whole width of the screen, as the author accepted it
// (3683–3687, 3712, 27.12.2026), in the shape of its level. Nothing is locked or
// shown grey: a room is there from the level it comes with on („te izby powinny
// się dosłownie pojawiać wraz z poziomem”), and only the button that raises the
// house says what comes next. A tap on a room opens its window: what it gives,
// what its next level takes, and what one does there: the looks, the guests, the
// wall (house-wall.js), the attic's search, the guest book (house-common.js).
// #/chata is the player's own house, #/chata/<name> somebody else's, from a
// character's card, the Znajomi or the Ranking, and #/chata/<name>/oboz that one's
// Obóz or Warownia, to look at only (camp-visit.js).
//
// The rooms, their words and their prices come from the server, and where each
// of them is drawn from house-plan.js; a room still without a drawing has a
// button under the house.

import { houseArt, materialSprite, navArt, resourceArt, timePointsArt } from '../art.js';
// [Nowy Obóz]
import { houseOnGlade } from '../camp-art.js';
import { houseInCamp } from '../camp-board.js';
// [/Nowy Obóz]
import { constructionPanel, laterOnes, levelOf as levelWords, nextLevel, queueFull, runningBuild, waitingNote } from '../camp-builds.js';
import { campTitle, visitedBoard } from '../camp-visit.js';
import { atHand, chestTold, chestUse, costUse, haveText, inChest, withChest } from '../chest-goods.js';
import { characterLook } from '../cosmetics.js';
import { materialIcon } from '../craft-table.js';
import { screenPixels } from '../crest.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatDecimal, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { rewardGoodArt } from '../goods.js';
import { leaveView, swapView } from '../history.js';
import { HOUSE, paintLook, shapeOf } from '../house-art.js';
import { commonParts, guestBook, signForm } from '../house-common.js';
import { decorWindow, giftDot } from '../house-decor.js';
import { housePicture, houseScene } from '../house-scene.js';
import { lookOf, visitorsBadge, visitorsWindow } from '../house-visitors.js';
import { houseWalk } from '../house-walk.js';
import { wallParts } from '../house-wall.js';
import { t } from '../i18n.js';
import { desktopLayout, onLayoutChange } from '../layout-mode.js';
import { acornChip } from '../oak.js';
// [Nowy Obóz]
import { drawnLook, oldBoards } from '../old-boards.js';
// [/Nowy Obóz]
import { playSound } from '../sound.js';
import { call, costShortfall, serverNow, state, walletEntries } from '../state.js';
import { skipControl } from '../time.js';
import { closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from '../ui.js';

const CAMP = '#/oboz';
const HISTORY_KEY = 'oboz'; // the house lies one view below the camp's board
const VISIT_KEY = 'chata'; // somebody else's, below wherever one came from
// The whole house among the camp's buildings, and the slot of its own look.
const WHOLE = 'house';

// The way to somebody's house, and from it to its camp; „Powrót” there leads back
// where one came from.
const houseOf = (name) => `#/chata/${encodeURIComponent(name)}`;
function goTo(hash, depth) {
  closeSheet();
  history.pushState({ [VISIT_KEY]: depth }, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
export const visitHouse = (name) => goTo(houseOf(name), 1);
const visitCamp = (name) => goTo(`${houseOf(name)}/oboz`, 2);

// „Odwiedź” with the Chata on it, the same on a character's card (profile.js) and by a
// friend (screens/friends.js; the author, 28.12.2026: „przycisk "Odwiedź" z ikonką
// Chaty na karcie postaci i taki sam w "Znajomych"”). On the card of the character in
// play it leads to one's own house. `className`: of the row it stands in.
export function visitButton(name, className = '') {
  const own = name === state.character.name;
  const home = () => {
    closeSheet();
    location.hash = '#/chata';
  };
  return h(
    'button',
    { type: 'button', class: `button button--world button--small house-visit ${className}`.trim(), 'aria-label': own ? null : t('Odwiedź: {name}', { name }), onClick: () => (own ? home() : visitHouse(name)) },
    houseArt(24),
    own ? t('Twoja Chata') : t('Odwiedź'),
  );
}

export function mountHouse(container, { params }) {
  // The game has no houses yet (HOUSE, src/server/features.js).
  if (!state.content.house) {
    location.replace(CAMP);
    return {};
  }
  let name = null;
  try {
    name = params.name ? decodeURIComponent(params.name) : null;
  } catch {
    // An address cut short leads to the player's own.
  }
  if (name) return params.camp ? mountVisitedCamp(container, name) : mountVisit(container, name);
  // Before the camp has raised it there is only its place there.
  const own = state.character.camp.house;
  if (!own || own.level < 1) {
    location.replace(own ? `${CAMP}/${WHOLE}` : CAMP);
    return {};
  }
  return mountOwn(container);
}

// "o 21:10" today, "26 paź, 01:10" on another day.
function moment(ms) {
  const date = new Date(ms);
  return date.toDateString() === new Date(serverNow()).toDateString() ? t('o {time}', { time: timeFormat.format(date) }) : dateTimeFormat.format(date);
}
const resourceNamed = (id) => walletEntries().find((entry) => entry.id === id);
const amount = (resource, count, missing = false) =>
  h('span', { class: `house-amount${missing ? ' house-amount--missing' : ''}`, title: resourceNamed(resource)?.name }, resourceArt(resource, 16), h('strong', { text: formatNumber(count) }));
const levelsOf = (rooms) => Object.fromEntries(rooms.map((room) => [room.id, room.level ?? 1]));
const title = (text) => h('h2', { class: 'sheet-title', text });
const missingText = (lacking) => t('Brakuje: {missing}', { missing: lacking.join(', ') });
const goodArt = ({ kind, key }, size) => (kind === 'material' ? materialIcon(key, size) : rewardGoodArt({ kind, id: key }, size));
// So many pieces of a good in words: "1500 drewna", "4 × Dziurawiec".
const goodWords = ({ kind, key, name, count }) => (kind === 'resource' ? `${formatNumber(count)}\u00a0${resourceNamed(key)?.genitive ?? name}` : `${formatNumber(count)}\u00a0× ${name}`);
// The goods of the Spiżarnia lie in the Skrzynia Konta as one kind.
const PANTRY = new Set(['dish', 'fish', 'crop']);
// The button that gives a guest one of the camp's resources.
const GIVE = { wood: () => t('Daj drewno'), stone: () => t('Daj kamień'), 'iron-ore': () => t('Daj rudę') };

function heading(name, subtitle, back, badge = null) {
  return h(
    'div',
    { class: 'page-heading page-heading--back' },
    h('div', { class: 'page-heading-text' }, h('div', { class: 'page-title-row' }, h('h1', { class: 'page-title', tabindex: '-1' }, name), badge), h('p', { class: 'page-subtitle' }, subtitle)),
    h('button', { type: 'button', class: 'button button--system back-button', onClick: back }, icon('back', { size: 20 }), t('Powrót')),
  );
}

// Draws again what stands on the page as the window of the browser changes.
function onResize(draw) {
  window.addEventListener('resize', draw);
  const stop = onLayoutChange(draw);
  return () => {
    window.removeEventListener('resize', draw);
    stop();
  };
}

// The guests by the places they stand at: today's first one by the door, those
// who stayed the night and the others where the guest room has a place.
function placed(guests) {
  const [first = null, ...others] = guests.filter((guest) => !guest.stayed);
  return [first, ...guests.filter((guest) => guest.stayed), ...others];
}

// ---- the player's own house ----

// The house as last told, to show at once while it is asked for anew.
let last = null;
// How many of those who came while the host was away walk through his house as he
// comes back, the last of them; the others are only on the list.
const WALKERS = 3;

function mountOwn(container) {
  let house = last?.character === state.character.id ? last.house : null;
  let gone = false;
  // What counts time down and what is drawn on the page, each while it is
  // there: { element, step } and { element, draw }.
  let clocks = [];
  let pictures = [];
  const page = h('div', { class: 'house' });
  const view = houseScene({ label: t('Chata w przekroju'), over: overScene });
  const raising = h('div', { class: 'house-raise' });
  const walk = houseWalk({ opened: view.door });
  const visited = h('div', { class: 'house-visited' });
  let news = false;
  fill(container, page);
  const leave = () => leaveView(CAMP, 1, HISTORY_KEY);

  const roomOf = (id) => house.rooms.find((room) => room.id === id);
  // The build whose time has not passed yet.
  const running = () => (house.build && house.build.endsAt > serverNow() ? house.build : null);
  // The builds of the rooms, the one under way among them, and how many there may be:
  // as many as the camp's own queue holds.
  const buildsNow = () => (running() ? 1 : 0) + house.queue.length;
  const queueHolds = () => state.character.camp.queueSize;
  const waits = (at) => at !== null && at <= serverNow();
  // The house as house-art.js paints it, `over` it: a look being tried on.
  const drawn = (over) => ({ level: house.level, levels: levelsOf(house.rooms), looks: house.looks, wall: house.trophies.wall, guests: placed(house.guests), searched: Boolean(house.attic) && !waits(house.attic.at), ...over });

  // What an answer of the server says of the house, kept and shown. Who has looked
  // in comes only with a look at the whole of it.
  function take(answer) {
    house = { visitors: house?.visitors, ...answer.house };
    last = { character: state.character.id, house };
    if (!gone) render();
    return answer;
  }
  const act = (path, body = {}) => call('POST', `/api/house/${path}`, body).then(take);
  let asked = null;
  function load() {
    asked ??= call('GET', '/api/house')
      .then(take)
      .then(() => welcome())
      .catch((error) => {
        if (gone) return;
        if (house) toast(error.message);
        else fill(page, heading(t('Chata'), '', leave), h('p', { class: 'chat-error', role: 'status', text: error.message }));
      })
      .finally(() => (asked = null));
    return asked;
  }

  function render() {
    const likes = formatNumber(house.likes);
    fill(
      page,
      heading(
        t('Chata'),
        [
          t('Poziom {level} z {max}', { level: house.level, max: state.character.camp.house?.maxLevel ?? house.level }),
          house.likes > 0 && [' ', h('span', { class: 'house-likes', title: t('Podoba mi się: {count}', { count: likes }) }, icon('heart', { size: 15 }), likes)],
        ],
        leave,
        h('button', { type: 'button', class: 'house-badge house-badge--open', 'aria-haspopup': 'dialog', onClick: () => decorSheet() }, t('Wystrój'), ' ', h('strong', { text: formatNumber(house.decor) }), giftsWait() ? giftDot() : icon('chevron', { size: 14 })),
      ),
      view.element,
      raising,
    );
    view.draw(drawn());
    drawRaising();
    drawVisited();
  }

  // Those who came since the last look walk through the house, one after another, the
  // first of them first.
  function welcome() {
    const fresh = gone ? [] : (house.visitors ?? []).filter((one) => one.fresh);
    if (fresh.length === 0) return;
    news = true;
    drawVisited();
    walk.begin(fresh.slice(0, WALKERS).reverse().map((one) => ({ look: lookOf(one), name: one.name })));
  }
  function drawVisited() {
    const open = () => {
      news = false;
      drawVisited();
      openSheet(visitorsWindow(house.visitors, { visit: (name) => visitButton(name) }));
    };
    fill(visited, house.visitors?.length > 0 && visitorsBadge(house.visitors, { news, open }));
  }

  function clock(element, step) {
    clocks.push({ element, step });
    step(serverNow());
    return element;
  }

  // The rooms under the finger, the guests, and the plates with the names on the
  // beams under the rooms: a room's level, or the time its build has left. Over
  // them the day's Punkty Czasu, until they are taken.
  function overScene(shown, places) {
    const { at, box } = places;
    const build = running();
    const guests = placed(house.guests).slice(0, shapeOf(house).places);
    // What a finger opens: a room, or something in one, with a dot when it waits.
    const spot = (name, place, onClick, { waiting = false, ...more } = {}) => h('button', { type: 'button', class: `house-room${waiting ? ' house-room--waits' : ''}`, 'aria-label': name, vars: box(place), onClick, ...more });
    const plate = (room) => {
      const place = { 'aria-hidden': 'true', vars: at(HOUSE.rooms[room.id].name) };
      if (build?.room === room.id) {
        const time = h('span', {});
        return clock(h('span', { class: 'house-plate house-plate--building', ...place }, room.name, h('span', { class: 'house-plate-time' }, icon('hourglass', { size: 11 }), time)), (now) => setTimer(time, formatCountdown(build.endsAt - now)));
      }
      if (house.queue.some((one) => one.room === room.id)) return h('span', { class: 'house-plate house-plate--building', ...place }, room.name, h('span', { class: 'house-plate-time' }, icon('hourglass', { size: 11 }), t('w kolejce')));
      return h('span', { class: 'house-plate', ...place }, room.name, room.level && [' ', h('strong', { text: String(room.level) })]);
    };
    return [
      house.rooms.map((room) => spot(room.level ? t('{name}, poziom {level}', { name: room.name, level: room.level }) : room.name, HOUSE.rooms[room.id].box, () => openRoom(room.id), { 'data-room': room.id })),
      roomOf('common') && spot(t('Księga gości'), HOUSE.rooms.common.book, () => openRoom('common'), { 'data-spot': 'book' }),
      waits(house.attic?.at ?? null) && spot(t('Przeszukaj Strych'), HOUSE.rooms.attic.chest, () => openRoom('attic'), { waiting: true, 'data-spot': 'chest' }),
      guests.map((guest, place) => guest && spot(guest.name, HOUSE.guests[place].box, () => guestSheet(guest.key), { waiting: true, 'data-spot': 'guest' })),
      house.rooms.map(plate),
      visited,
      walk.over(shown, places),
      waits(house.points.at) &&
        h('button', { type: 'button', class: 'house-corner house-points', 'aria-label': t('Odbierz: {points}', { points: countOf(house.points.count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu') }), onClick: (event) => withButton(event.currentTarget, takePoints) }, timePointsArt(20), h('strong', { text: `+${formatNumber(house.points.count)}` })),
    ];
  }

  async function takePoints() {
    const { points } = await act('points');
    playSound('collect');
    toast(t('Odebrano: {points}.', { points: countOf(points, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu') }));
  }

  // ---- the Wystrój ----

  const giftsWait = () => Boolean(house.gives?.steps.some((step) => step.gift?.waits));

  // What it gives and the road of its steps (house-decor.js), at the step `at`.
  function decorSheet(at = null) {
    if (!house.gives) return;
    const see = (slot) => looksSheet(house.slots.find((one) => one.id === slot).room, slot);
    openSheet(decorWindow({ decor: house.decor, ...house.gives, at, take: takeGift, see }));
  }

  // What goes to the counts or to the bag is told at once; a look, an ornament or
  // a title by the window, which says where it is.
  async function takeGift({ at, gift }) {
    const { gift: got } = await act('gift', { gift: gift.id });
    playSound(got.item ? 'chest' : 'collect');
    if (gift.count) toast(t('Odebrano: {points}.', { points: countOf(gift.count, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu') }));
    if (got.item) toast(t('{name}: w plecaku.', { name: got.item }));
    decorSheet(at);
  }

  // ---- the whole house ----

  // The way to the next level of the house, which the camp raises as one of its
  // buildings (camp-builds.js), and to the look of the whole of it.
  let ticks = [];
  let shownBuild = null;
  function drawRaising() {
    const building = state.character.camp.house;
    const build = runningBuild();
    shownBuild = build?.endsAt ?? null;
    ticks = [];
    const more = building && (building.next || building.queued.length > 0 || build?.buildingId === WHOLE);
    fill(
      raising,
      house.queue.length > 0 && roomQueue(),
      more && [
        build?.buildingId === WHOLE && constructionPanel(build, ticks),
        waitingNote(WHOLE),
        withChest(['resource'], () => nextLevel(building, (level) => t('Rozbuduj do {level}. poziomu', { level }))),
      ],
      house.slots.some((slot) => slot.room === null) && h('button', { type: 'button', class: 'button button--world', text: t('Zmień wygląd domu'), onClick: () => looksSheet(null) }),
    );
  }

  // The rooms' builds that wait after the one under way, each with the time it starts
  // and "Anuluj", as the camp's (queuePanel in screens/camp.js).
  const roomQueue = () =>
    h(
      'section',
      { class: 'card build-queue', 'aria-labelledby': 'room-queue-title' },
      h('h2', { class: 'card-title', id: 'room-queue-title', text: t('Kolejka izb: {count} z {size}', { count: buildsNow(), size: queueHolds() }) }),
      h(
        'ol',
        { class: 'build-queue-list' },
        house.queue.map((build) =>
          h(
            'li',
            { class: 'build-queue-item' },
            h('span', { class: 'build-queue-what' }, h('span', { text: levelWords(roomOf(build.room).name, build.level) }), h('span', { class: 'build-queue-time', text: t('start {when}', { when: moment(build.startedAt) }) })),
            callOff(build),
          ),
        ),
      ),
    );

  // A piece of the house in a window, drawn anew with the browser's window.
  function pictureOf(of, options) {
    const piece = housePicture(of, options);
    let over = {};
    const draw = (next = over) => {
      over = next;
      return piece.draw(drawn(over));
    };
    pictures.push({ element: piece.element, draw: () => draw() });
    return { element: piece.element, draw };
  }

  // What a look changes: its room or, for one of the whole house, the house where
  // it stands in the camp the character has, in the look of the camp worn and on the
  // old boards too, without the snow that would cover its roof; and without the new
  // board the whole of it cut open.
  function pictureOfLook(roomId) {
    // [Nowy Obóz]
    if (!roomId && state.content.campBoard) return pictureInCamp();
    // [/Nowy Obóz]
    return pictureOf(roomId ? { id: roomId } : {}, { most: 0.4 });
  }
  // [Nowy Obóz]
  function pictureInCamp() {
    const element = h('div', { class: 'house-picture' });
    let over = {};
    function draw(next = over) {
      over = next;
      const frame = element.parentElement;
      if (!frame) return;
      const { paddingLeft, paddingRight } = getComputedStyle(frame);
      // With the list of the looks still in sight under it.
      const room = { across: frame.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight), down: (desktopLayout() ? 0.4 : 0.36) * window.innerHeight };
      const { camp, campStyle } = state.character;
      const shown = { level: house.level, outside: drawn(over).looks[WHOLE] };
      fill(element, oldBoards() ? houseOnGlade(camp.level.level, { ...shown, style: drawnLook(campStyle) }, room) : houseInCamp({ level: camp.level.level, style: campStyle }, shown, room));
    }
    pictures.push({ element, draw: () => draw() });
    return { element, draw };
  }
  // [/Nowy Obóz]

  // ---- a room ----

  // The garden has nothing but its looks.
  const openRoom = (id) => (roomOf(id).level ? roomSheet(id) : looksSheet(id));

  // What one does in a room, over what its next level takes: { before, action,
  // after }, the parts of its window. The main room and the hunter's are for
  // furnishing, the guest room for those who wait, the attic for its search, and
  // the Świetlica for its book.
  const inRoom = {
    main: () => ({ action: [t('Zmień wygląd'), () => looksSheet('main')] }),
    hunter: () => ({ action: [t('Powieś trofea'), () => wallSheet()] }),
    guest: () => ({ before: house.guests.length > 0 ? guestList() : h('p', { class: 'muted', text: t('Nikt teraz nie czeka.') }) }),
    attic: () => ({ before: searchPart() }),
    common: () => ({ after: commonParts({ visit: visitHouse, again: () => roomSheet('common') }) }),
  };

  function roomSheet(id) {
    const room = roomOf(id);
    const { next } = room;
    const build = running();
    const piece = pictureOf({ id });
    const { before, action, after } = inRoom[id]?.() ?? {};
    const button = action && h('button', { type: 'button', class: 'button button--world house-furnish', text: action[0], onClick: action[1] });
    const steps = [
      room.effect && h('li', {}, t('Teraz: '), h('strong', { text: room.effect })),
      next && h('li', { class: 'is-next' }, t('Na {level}. poziomie: ', { level: next.level }), h('strong', { text: [next.effect, t('+{decor} Wystroju', { decor: next.decor })].filter(Boolean).join(', ') })),
    ].filter(Boolean);
    const mine = house.queue.filter((one) => one.room === id);
    const full = buildsNow() >= queueHolds();
    const can = next && !next.house && !full;
    openSheet(
      h('div', { class: 'house-head' }, title(room.name), h('span', { class: 'house-level', text: t('Poziom {level}', { level: room.level }) })),
      piece.element,
      h('p', { class: 'sheet-text', text: room.description }),
      before,
      steps.length > 0 && h('ul', { class: 'house-steps' }, steps),
      build?.room === id && buildPanel(build, room),
      mine.length > 0 && systemPanel(...mine.map((one) => h('div', { class: 'build-queue-item' }, h('p', { class: 'system-text', text: t('W kolejce: poziom {level}, start {when}.', { level: one.level, when: moment(one.startedAt) }) }), callOff(one, () => roomSheet(id))))),
      build && build.room !== id && mine.length === 0 && h('p', { class: 'system-hint', text: t('Trwa budowa: {name}. Gotowe {when}.', { name: roomOf(build.room).name, when: moment(build.endsAt) }) }),
      next && !next.house && full && queueFull(),
      next?.house && h('p', { class: 'system-hint', text: t('Izbę rozbudujesz do {level}. poziomu, gdy cała Chata też będzie miała {level}. poziom.', { level: next.house }) }),
      !next && h('p', { class: 'muted', text: build?.room === id || mine.length > 0 ? t('Najwyższy poziom jest już w kolejce.') : t('Najwyższy poziom.') }),
      can ? buildPart(room, button) : button && h('div', { class: 'sheet-actions' }, button),
      after,
    );
    piece.draw();
  }

  // What the next level takes and the button that begins it, beside what else
  // one does in the room (`other`). The Skrzynia Konta adds what the character
  // lacks.
  function buildPart(room, other) {
    const part = h('div', { class: 'house-build' });
    const { cost, minutes } = room.next;
    const drawPart = () => {
      const mine = atHand(state.character);
      const lacking = costShortfall(cost, mine);
      const have = Object.fromEntries(walletEntries(mine).map((entry) => [entry.id, entry.amount]));
      const fromChest = lacking.length === 0 && costUse(cost);
      const button = h('button', {
        type: 'button',
        class: 'button button--system',
        disabled: lacking.length > 0,
        text: lacking.length > 0 ? missingText(lacking) : buildsNow() > 0 ? t('Dodaj do kolejki: poziom {level}', { level: room.next.level }) : t('Rozbuduj'),
        onClick: () =>
          withButton(button, async () => {
            await act('build', { room: room.id });
            playSound('build');
            closeSheet();
          }),
      });
      fill(
        part,
        h('div', { class: 'house-cost' }, Object.entries(cost).map(([id, count]) => amount(id, count, (have[id] ?? 0) < count)), h('span', { class: 'house-amount house-amount--time' }, icon('hourglass', { size: 16 }), formatMinutes(minutes))),
        fromChest && h('p', { class: 'muted', text: fromChest }),
        h('div', { class: `sheet-actions${lacking.length > 0 && other ? ' house-actions--long' : ''}` }, button, other),
      );
    };
    drawPart();
    chestTold(['resource'], () => part.isConnected && drawPart());
    return part;
  }

  // The build under way: its time, a bar, "Przewiń" for Punkty Czasu and the way to
  // call it off.
  function buildPanel(build, room) {
    const countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
    const progress = h('div', { class: 'bar-fill bar-fill--system' });
    const panel = systemPanel(t('Budowa: {name}, poziom {level}.', { name: room.name, level: build.level }), countdown, h('div', { class: 'bar bar--system' }, progress), h('p', { class: 'system-hint', text: t('Gotowe {when}.', { when: moment(build.endsAt) }) }));
    const skipper = skipControl('room', (now) => build.endsAt - now, levelWords(room.name, build.level), { done: take, back: () => roomSheet(room.id) });
    clock(panel, (now) => {
      setTimer(countdown, formatCountdown(build.endsAt - now));
      growBar(progress, (now - build.startedAt) / (build.endsAt - build.startedAt));
      skipper.update(now);
    });
    return h('div', { class: 'stack' }, panel, skipper.element, h('button', { type: 'button', class: 'button button--world button--small', text: t('Przerwij budowę'), onClick: (event) => withButton(event.currentTarget, () => stopBuild(build, room)) }));
  }

  // What calling a build off gives back, and the higher levels of its room that leave
  // the queue with it.
  function backFor(build, said) {
    const later = house.queue.filter((one) => one.room === build.room && one.level > build.level);
    const cost = Object.entries(build.cost).map(([id, count]) => `${(resourceNamed(id)?.name ?? id).toLowerCase()} ${formatNumber(count)}`).join(', ');
    return [t('{name}, poziom {level}: koszt wróci w całości ({cost}).', { ...said, cost }), laterOnes(later)].filter(Boolean).join(' ');
  }
  async function stopBuild(build, room) {
    const said = { name: room.name, level: build.level };
    const sure = await confirmAction({ title: t('Przerwać budowę?'), text: backFor(build, said), confirmLabel: t('Przerwij budowę'), cancelLabel: t('Buduj dalej') });
    if (sure) {
      await act('cancel', { room: build.room, level: build.level });
      toast(t('Przerwano budowę: {name}, poziom {level}. Koszt wrócił.', said));
    }
    roomSheet(room.id);
  }

  // "Anuluj" by a build that waits; `after`: what is shown then.
  function callOff(build, after = null) {
    const said = { name: roomOf(build.room).name, level: build.level };
    return h('button', {
      type: 'button',
      class: 'build-queue-cancel',
      text: t('Anuluj'),
      'aria-label': t('Anuluj: {name}, poziom {level}', said),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const sure = await confirmAction({ title: t('Anulować budowę?'), text: backFor(build, said), confirmLabel: t('Anuluj budowę'), cancelLabel: t('Zostaw') });
          if (sure) {
            await act('cancel', { room: build.room, level: build.level });
            toast(t('Anulowano: {name}, poziom {level}. Koszt wrócił.', said));
          }
          after?.();
        }),
    });
  }

  // ---- the looks ----

  // Of a room, or of the whole house (null). A tap on a tile puts its look into
  // the picture above, beside what was tried in the other tabs; one that is the
  // player's stays on. The price is the button that buys a look.
  function looksSheet(roomId, startAt = null) {
    const slotsNow = () => house.slots.filter((slot) => slot.room === roomId);
    let slotId = startAt ?? slotsNow()[0].id;
    const slotNow = () => slotsNow().find((slot) => slot.id === slotId);
    const tried = { ...house.looks };
    const piece = roomId ? pictureOf({ id: roomId }) : pictureOfLook(null);
    const tabs = h('div', { class: 'house-tabs', role: 'tablist' });
    const list = h('ul', { class: 'house-looks' });
    let kept = Promise.resolve();

    const light = () => {
      for (const tile of list.children) tile.classList.toggle('is-on', tile.dataset.look === tried[slotId]);
      piece.draw({ looks: { ...tried } });
    };
    // The last of several quick taps in a slot is the one that stays.
    function choose(look) {
      const slot = slotId;
      tried[slot] = look.id;
      light();
      if (!look.owned) return;
      kept = kept.then(async () => {
        if (tried[slot] !== look.id || house.looks[slot] === look.id) return;
        try {
          await act('look', { slot, look: look.id });
        } catch (error) {
          toast(error.message);
          tried[slot] = house.looks[slot];
        }
        if (list.isConnected) showSlot(slotId);
      });
    }
    // What a look costs, or that it is the player's; one that is never sold leads to
    // the Wystrój that gives it.
    function offer(slot, look, mine) {
      if (look.worn) return h('span', { class: 'house-look-own', text: slot.worn });
      if (look.owned) return h('button', { type: 'button', class: 'house-look-put', text: slot.put, 'aria-label': `${slot.put}: ${look.name}`, onClick: () => choose(look) });
      if (look.gift) return h('button', { type: 'button', class: 'house-look-price house-look-gift', 'aria-haspopup': 'dialog', onClick: () => decorSheet(look.gift) }, look.gift <= house.decor ? t('Odbierz') : t('Za {decor} Wystroju', { decor: formatNumber(look.gift) }));
      return h(
        'button',
        { type: 'button', class: 'house-look-price', 'aria-label': t('Kup: {name}', { name: look.name }), onClick: () => buyLook(roomId, slot, look) },
        Object.entries(look.cost).map(([id, count]) => amount(id, count, costShortfall({ [id]: count }, mine).length > 0)),
      );
    }
    function showSlot(id) {
      slotId = id;
      const slot = slotNow();
      const mine = atHand(state.character);
      for (const tab of tabs.children) tab.setAttribute('aria-selected', String(tab.dataset.slot === id));
      list.className = `house-looks house-looks--${slot.looks.length} house-looks--${id}`;
      list.style.setProperty('--tiles', slot.looks.length);
      // Of no size until its picture comes: a canvas has 300 × 150 of its own, and
      // the window slid sideways after them.
      const arts = slot.looks.map(() => h('canvas', { width: 0, height: 0, 'aria-hidden': 'true' }));
      fill(
        list,
        slot.looks.map((look, at) =>
          h(
            'li',
            { class: 'house-look', dataset: { look: look.id } },
            h('button', { type: 'button', class: 'house-look-choose', onClick: () => choose(look) }, h('span', { class: 'house-look-art' }, arts[at]), h('strong', { text: look.name })),
            offer(slot, look, mine),
          ),
        ),
      );
      // All of a slot at one scale: as large as the tiles let the largest be.
      const [width, height] = HOUSE.tiles[id] ?? [1, 1];
      const ratio = screenPixels();
      const [wide, high] = [(list.firstElementChild.clientWidth - 6) * ratio, list.querySelector('.house-look-art').clientHeight * ratio];
      const times = Math.max(1, Math.min(Math.floor(wide / width), Math.floor(high / height)));
      arts.forEach((canvas, at) => paintLook(canvas, id, slot.looks[at].id, times).catch(() => {}));
      light();
    }
    const several = slotsNow().length > 1;
    fill(tabs, several && slotsNow().map((slot) => h('button', { type: 'button', role: 'tab', class: 'house-tab', dataset: { slot: slot.id }, text: slot.name, onClick: () => slot.id !== slotId && showSlot(slot.id) })));
    openSheet(
      title(roomId ? roomOf(roomId).name : slotNow().name),
      piece.element,
      several && tabs,
      list,
      h('p', { class: 'house-note', text: t('Każdy kupiony wygląd na stałe podnosi Wystrój.') }),
    );
    showSlot(slotId);
  }

  // Asked first, as what is spent does not come back; then the looks again.
  async function buyLook(roomId, slot, look) {
    const lacking = costShortfall(look.cost, atHand(state.character));
    if (lacking.length > 0) return toast(missingText(lacking));
    const price = Object.entries(look.cost).map(([id, count]) => `${formatNumber(count)} ${resourceNamed(id)?.genitive ?? id}`).join(t(' i '));
    const fromChest = costUse(look.cost);
    const piece = pictureOfLook(roomId);
    const answer = confirmAction({
      title: t('Kupić ten wygląd?'),
      text: t('{slot}: {look} za {price}. Ten wygląd zostaje Twój na zawsze, a Wystrój rośnie o {decor}.', { slot: slot.name, look: look.name, price, decor: look.decor }),
      details: [piece.element, fromChest && h('p', { class: 'muted', text: fromChest })],
      confirmLabel: t('Kup'),
    });
    piece.draw({ looks: { ...house.looks, [slot.id]: look.id } });
    if (await answer) {
      try {
        await act('look/buy', { slot: slot.id, look: look.id });
        playSound('build');
      } catch (error) {
        toast(error.message);
      }
    }
    if (!gone) looksSheet(roomId, slot.id);
  }

  // ---- the hunter's wall ----

  function wallSheet() {
    const parts = wallParts({
      trophies: house.trophies,
      list: call('GET', '/api/house/trophies'),
      picture: (over) => pictureOf({ id: 'hunter' }, { over, most: 0.36 }),
      save: (trophies) => act('wall', { trophies }).then(() => house.trophies.wall),
    });
    openSheet(title(t('Powieś trofea')), parts.elements);
    parts.draw();
  }

  // ---- the attic ----

  // What an item of the attic is before it is in the bag again: its rarity.
  const foundArt = ({ kind, key, rarity }, size) => (kind === 'card' || kind === 'pack' ? h('img', { class: 'house-found-card', src: '/art/cards/pack.png', alt: '', width: 24, height: 32 }) : kind === 'item' ? h('span', { class: 'house-found-item', vars: { '--rarity': state.content.rarities.find((one) => one.id === rarity)?.color } }, materialSprite('chest')) : goodArt({ kind, key }, size));
  const foundName = ({ kind, name, rarity, count }) => (kind === 'item' ? (name ?? t('Przedmiot: {rarity}', { rarity: state.content.rarities.find((one) => one.id === rarity)?.name ?? '' })) : kind === 'card' ? t('Karta: {name}', { name }) : count > 1 ? `${formatNumber(count)}\u00a0× ${name}` : name);

  function searchPart() {
    const { at, found } = house.attic;
    if (waits(at)) {
      return h('button', {
        type: 'button',
        class: 'button button--system house-search',
        text: t('Przeszukaj Strych'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            const { found: find } = await act('attic');
            playSound('chest');
            toast(t('Na Strychu: {name}.', { name: foundName(find) }));
            roomSheet('attic');
          }),
      });
    }
    return h(
      'div',
      { class: 'house-find' },
      found && h('div', {}, h('small', { text: t('W tym tygodniu') }), h('span', {}, foundArt(found, 32), h('strong', { text: foundName(found) }))),
      h('p', { class: 'muted', text: t('Znowu przeszukasz go w poniedziałek.') }),
    );
  }

  // ---- the guests ----

  // Those who wait, each leading to his window.
  const guestList = () =>
    h(
      'ul',
      { class: 'house-guests' },
      house.guests.map((guest) => h('li', {}, h('button', { type: 'button', class: 'house-guest', onClick: () => guestSheet(guest.key) }, h('span', { class: 'house-guest-name' }, h('strong', { text: guest.name }), guest.stayed && h('small', { text: t('od wczoraj') })), h('span', { class: 'house-guest-deal' }, goodArt(guest.asks, 24), icon('chevron', { size: 14 }), goodArt(guest.leaves, 24)), icon('chevron', { size: 18 })))),
    );

  function guestSheet(key) {
    const guest = house.guests.find((one) => one.key === key);
    if (!guest) return;
    const at = placed(house.guests).indexOf(guest);
    const shown = at < shapeOf(house).places;
    // Low enough for the buttons under it on a computer's low screen.
    const piece = pictureOf(shown ? { at } : { id: roomOf('guest') ? 'guest' : 'main' }, { most: 0.4 });
    const { asks, leaves, acorn } = guest;
    // What he asks for may lie in the Skrzynia Konta too (a player, 29.12.2026).
    const stock = PANTRY.has(asks.kind) ? 'pantry' : asks.kind;
    const chest = inChest(stock, asks.key);
    const have = asks.have + chest;
    const short = asks.count - have;
    const uses = short > 0 ? '' : chestUse([{ name: asks.name, count: asks.count, have, chest }]);
    const answer = (accept) => (event) =>
      withButton(event.currentTarget, async () => {
        const { left, acorn: share } = await act('guest', { key, accept });
        if (left) {
          playSound('collect');
          toast([t('{guest} zostawia: {name} ×{count}.', { guest: guest.name, name: left.name, count: formatNumber(left.count) }), share > 0 && t('+{percent}% żołędzia', { percent: formatDecimal(share) })].filter(Boolean).join(' '));
        }
        if (house.guests.length > 0) guestSheet(house.guests[0].key);
        else closeSheet();
      });
    const good = (label, one) => h('div', {}, h('small', { text: label }), h('span', {}, goodArt(one, 32), h('strong', { text: goodWords(one) })));
    openSheet(
      title(guest.name),
      piece.element,
      h('blockquote', { class: 'house-says', text: guest.says }),
      h('div', { class: 'house-deal' }, good(t('Prosi o'), asks), good(t('Zostawi Ci'), leaves)),
      h('p', { class: 'house-deal-note' }, h('span', { text: t('Masz: {count}', { count: haveText(have, chest) }) }), acorn > 0 && acornChip(acorn)),
      uses && h('p', { class: 'house-note', text: uses }),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--system', disabled: short > 0, text: short > 0 ? t('Brakuje: {missing}', { missing: goodWords({ ...asks, count: short }) }) : (GIVE[asks.key]?.() ?? t('Zgoda')), onClick: answer(true) }),
        h('button', { type: 'button', class: 'button button--world', text: t('Nie tym razem'), onClick: answer(false) }),
      ),
      h('p', { class: 'house-note', text: t('Jutro zajrzy ktoś inny.') }),
    );
    piece.draw();
    chestTold([stock], () => piece.element.isConnected && guestSheet(key));
  }

  // Once a build has ended the server says what it brought; asked a moment too
  // early, it is asked again. The camp's own builds the page asks for by itself
  // (app.js), and shows them here with `update`.
  let tryAt = 0;
  function tick(now) {
    if (!house) return;
    if (house.build && house.build.endsAt <= now) {
      if (now >= tryAt) {
        tryAt = now + 3000;
        load();
      }
      return;
    }
    if ((runningBuild(now)?.endsAt ?? null) !== shownBuild) drawRaising();
    clocks = clocks.filter(({ element }) => element.isConnected);
    for (const { step } of clocks) step(now);
    for (const step of ticks) step(now);
  }

  const stop = onResize(() => {
    if (house) view.draw(drawn());
    pictures = pictures.filter(({ element }) => element.isConnected);
    for (const { draw } of pictures) draw();
  });
  if (house) render();
  else fill(page, heading(t('Chata'), '', leave), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  load();
  return {
    // The character has changed: the house may have grown, or its next level come
    // within reach.
    update() {
      if (!house) return;
      if ((state.character.camp.house?.level ?? 0) !== house.level) load();
      else drawRaising();
    },
    tick,
    unmount() {
      gone = true;
      stop();
      walk.end();
    },
  };
}

// ---- somebody else's house ----

function mountVisit(container, name) {
  let visit = null;
  let gone = false;
  // An entry begun, kept while the chat's rules are read.
  let draft = '';
  const page = h('div', { class: 'house' });
  // The way to its camp in the corner of the picture, where one's own house has
  // the day's Punkty Czasu.
  const campWay = () =>
    h(
      'button',
      { type: 'button', class: 'house-corner', 'aria-label': visit.fortress ? t('Zobacz Warownię') : t('Zobacz Obóz'), onClick: () => visitCamp(visit.name) },
      navArt('oboz'),
      visit.fortress ? t('Warownia') : t('Obóz'),
      icon('chevron', { size: 14 }),
    );
  const view = houseScene({ label: t('Chata w przekroju'), whole: true, over: (house, places) => [walk.over(house, places), campWay()] });
  // The one who looks walks about the house himself.
  const walk = houseWalk({ opened: view.door });
  const common = h('div', { class: 'house-visit-common' });
  fill(container, page);
  const leave = () => ((history.state?.[VISIT_KEY] ?? 0) > 0 ? history.back() : location.replace(CAMP));
  const draw = () => visit && view.draw({ level: visit.level, levels: levelsOf(visit.rooms), looks: visit.looks, wall: visit.wall, guests: [], searched: false });
  const alone = (className, text) => fill(page, heading(t('Chata: {name}', { name }), '', leave), h('p', { class: className, role: 'status', text }));

  // The heart, once a day for each house; in one's own it only counts.
  function likePart() {
    const count = h('strong', { text: formatNumber(visit.likes) });
    if (visit.own) return h('p', { class: 'house-like house-like--own' }, icon('heart', { size: 20 }), t('Podoba się innym:'), count);
    const button = h(
      'button',
      {
        type: 'button',
        class: 'button button--system',
        disabled: visit.liked,
        onClick: () =>
          withButton(button, async () => {
            Object.assign(visit, await call('POST', '/api/house/like', { name: visit.name }));
            if (!gone) render();
          }),
      },
      icon('heart', { size: 20 }),
      visit.liked ? t('Podoba Ci się') : t('Podoba mi się'),
    );
    return h('div', { class: `house-like${visit.liked ? ' is-liked' : ''}` }, button, count);
  }

  // The Świetlica's book under the house, for whoever it receives.
  function drawCommon() {
    if (!visit.common) return fill(common);
    if (!visit.common.received) return fill(common, h('p', { class: 'muted', text: t('Do księgi gości wpisują się znajomi gospodarza i ludzie z jego gildii.') }));
    const { book, signs, length } = visit.common;
    return fill(
      common,
      signs &&
        signForm(visit.name, {
          length,
          draft,
          signed: (entries) => {
            draft = '';
            visit.common = { ...visit.common, book: entries, signs: false };
            drawCommon();
          },
          back: (typed) => {
            draft = typed;
            closeSheet();
            drawCommon();
          },
        }),
      guestBook(book, { host: visit.own, again: load }),
    );
  }

  function render() {
    const decor = t('Wystrój {decor}', { decor: formatNumber(visit.decor) });
    const subtitle = visit.place ? t('{decor} · {place}.\u00a0miejsce w\u00a0rankingu', { decor, place: formatNumber(visit.place) }) : decor;
    fill(page, h('div', { class: 'house-visit-head' }, heading(t('Chata: {name}', { name: visit.name }), subtitle, leave), likePart()), view.element, common);
    draw();
    drawCommon();
  }

  async function load() {
    closeSheet();
    try {
      ({ visit } = await call('GET', `/api/house/visit/${encodeURIComponent(name)}`));
    } catch (error) {
      if (!gone) alone('chat-error', error.message);
      return;
    }
    if (!gone) render();
  }

  // A visit counts by itself, once a day for each house (countVisit on the
  // server): both get a Punkt Czasu.
  async function come() {
    await load();
    if (!gone && visit) walk.begin([{ look: characterLook(state.character) }], { stays: true });
    if (gone || !visit?.common?.counts) return;
    try {
      const { counted } = await call('POST', '/api/house/visit', { name: visit.name });
      if (counted && !gone) toast(t('Za odwiedziny oboje dostajecie Punkt Czasu.'));
    } catch {
      // The house is seen all the same.
    }
  }

  alone('muted', t('Wczytywanie…'));
  come();
  const stop = onResize(draw);
  return {
    unmount() {
      gone = true;
      stop();
      walk.end();
    },
  };
}

// The way from the house's page in the camp (screens/camp.js) into the house once
// it stands, in the same place of the history.
export const enterHouse = (event) => swapView(event, '#/chata');

// Its Obóz or Warownia, a view below the house.
function mountVisitedCamp(container, name) {
  let board = null;
  let gone = false;
  const page = h('div', { class: 'camp-visit' });
  fill(container, page);
  const leave = () => ((history.state?.[VISIT_KEY] ?? 0) > 1 ? history.back() : location.replace(houseOf(name)));
  const alone = (className, text) => fill(page, heading(t('Obóz: {name}', { name }), '', leave), h('p', { class: className, role: 'status', text }));
  async function load() {
    try {
      const { camp } = await call('GET', `/api/house/camp/${encodeURIComponent(name)}`);
      if (gone) return;
      board = visitedBoard(camp);
      fill(page, heading(campTitle(camp), t('Poziom {level}', { level: camp.level }), leave), board.element);
      board.draw();
    } catch (error) {
      if (!gone) alone('chat-error', error.message);
    }
  }
  alone('muted', t('Wczytywanie…'));
  load();
  const stop = onResize(() => board?.draw());
  return {
    unmount() {
      gone = true;
      stop();
    },
  };
}
