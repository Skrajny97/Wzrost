// The Chata, the character's own house in the Obóz (src/server/house.js;
// DECISIONS.md, „Chata: zasady, dane i serwer” and „Chata: ekran”): the house
// cut open over the whole width of the screen, as the author accepted it
// (3683–3687, 27.12.2026). A tap on a room opens its window: what it gives,
// what the next level takes, and the way to its looks or to its wall
// (house-wall.js); the guest at the door has a window of his own. #/chata is
// the player's own house, #/chata/<name> somebody else's, from a character's
// card or the Ranking.
//
// The rooms, their words and their prices come from the server, and where each
// of them is drawn from house-plan.js: a new room needs nothing here.

import { resourceArt } from '../art.js';
import { atHand, chestTold, costUse } from '../chest-goods.js';
import { screenPixels } from '../crest.js';
import { fill, growBar, h, icon, setTimer } from '../dom.js';
import { dateTimeFormat, formatCountdown, formatMinutes, formatNumber, timeFormat } from '../format.js';
import { rewardGoodArt } from '../goods.js';
import { leaveView } from '../history.js';
import { HOUSE, paintLook } from '../house-art.js';
import { housePicture, houseScene } from '../house-scene.js';
import { wallParts } from '../house-wall.js';
import { t } from '../i18n.js';
import { onLayoutChange } from '../layout-mode.js';
import { playSound } from '../sound.js';
import { call, costShortfall, serverNow, state, walletEntries } from '../state.js';
import { closeSheet, confirmAction, openSheet, systemPanel, toast, withButton } from '../ui.js';

const CAMP = '#/oboz';
const HISTORY_KEY = 'oboz'; // the house lies one view below the camp's board
const VISIT_KEY = 'chata'; // somebody else's, below wherever one came from
// The button that gives a guest what he asks for.
const GIVE = { wood: () => t('Daj drewno'), stone: () => t('Daj kamień'), 'iron-ore': () => t('Daj rudę') };

// The way to somebody's house; „Powrót” there leads back where one came from.
export function visitHouse(name) {
  closeSheet();
  history.pushState({ [VISIT_KEY]: 1 }, '', `#/chata/${encodeURIComponent(name)}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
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
  return name ? mountVisit(container, name) : mountOwn(container);
}

// "o 21:10" today, "26 paź, 01:10" on another day.
function moment(ms) {
  const date = new Date(ms);
  return date.toDateString() === new Date(serverNow()).toDateString() ? t('o {time}', { time: timeFormat.format(date) }) : dateTimeFormat.format(date);
}
const resourceNamed = (id) => walletEntries().find((entry) => entry.id === id);
const amount = (resource, count, missing = false) =>
  h('span', { class: `house-amount${missing ? ' house-amount--missing' : ''}`, title: resourceNamed(resource)?.name }, resourceArt(resource, 16), h('strong', { text: formatNumber(count) }));
const levelsOf = (rooms) => Object.fromEntries(rooms.map((room) => [room.id, room.level]));
const title = (text) => h('h2', { class: 'sheet-title', text });
const missingText = (lacking) => t('Brakuje: {missing}', { missing: lacking.join(', ') });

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

// ---- the player's own house ----

// The house as last told, to show at once while it is asked for anew.
let last = null;

function mountOwn(container) {
  let house = last?.character === state.character.id ? last.house : null;
  let gone = false;
  // What counts time down and what is drawn on the page, each while it is
  // there: { element, step } and { element, draw }.
  let clocks = [];
  let pictures = [];
  const page = h('div', { class: 'house' });
  const view = houseScene({ label: t('Chata w przekroju'), over: overScene });
  fill(container, page);
  const leave = () => leaveView(CAMP, 1, HISTORY_KEY);
  const subtitle = t('Twój dom w\u00a0Obozie');

  const roomOf = (id) => house.rooms.find((room) => room.id === id);
  // The build whose time has not passed yet.
  const running = () => (house.build && house.build.endsAt > serverNow() ? house.build : null);
  // The house as house-art.js paints it, `more` over it: a look being tried on.
  const drawn = (more) => ({ levels: levelsOf(house.rooms), looks: house.looks, wall: house.trophies.wall, guest: house.guests[0] ?? null, ...more });

  // What an answer of the server says of the house, kept and shown.
  function take(answer) {
    house = answer.house;
    last = { character: state.character.id, house };
    if (!gone) render();
    return answer;
  }
  const act = (path, body = {}) => call('POST', `/api/house/${path}`, body).then(take);
  let asked = null;
  function load() {
    asked ??= call('GET', '/api/house')
      .then(take)
      .catch((error) => {
        if (gone) return;
        if (house) toast(error.message);
        else fill(page, heading(t('Chata'), subtitle, leave), h('p', { class: 'chat-error', role: 'status', text: error.message }));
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
        [subtitle, house.likes > 0 && [' · ', h('span', { class: 'house-likes', title: t('Podoba mi się: {count}', { count: likes }) }, icon('heart', { size: 15 }), likes)]],
        leave,
        h('span', { class: 'house-badge' }, t('Wystrój'), ' ', h('strong', { text: formatNumber(house.decor) })),
      ),
      house.rooms.every((room) => room.level === 0) && !running() && h('p', { class: 'system-hint house-hint', text: t('Stuknij izbę główną, żeby zacząć budowę.') }),
      view.element,
    );
    view.draw(drawn());
  }

  function clock(element, step) {
    clocks.push({ element, step });
    step(serverNow());
    return element;
  }

  // The rooms under the finger, the guest, and the plates with the names on
  // the beams under the rooms: a room's level, or the time its build has left.
  function overScene(_, { at, box }) {
    const build = running();
    const rooms = house.rooms.filter((room) => HOUSE.rooms[room.id]);
    const [guest] = house.guests;
    const plate = (room) => {
      const place = { 'aria-hidden': 'true', vars: at(HOUSE.rooms[room.id].plate) };
      if (build?.room === room.id) {
        const time = h('span', {});
        return clock(h('span', { class: 'house-plate house-plate--building', ...place }, room.name, h('span', { class: 'house-plate-time' }, icon('hourglass', { size: 11 }), time)), (now) => setTimer(time, formatCountdown(build.endsAt - now)));
      }
      return h('span', { class: `house-plate${room.level > 0 ? '' : ' house-plate--empty'}`, ...place }, room.name, room.level > 0 && [' ', h('strong', { text: String(room.level) })]);
    };
    return [
      rooms.map((room) =>
        h('button', {
          type: 'button',
          class: 'house-room',
          'data-room': room.id,
          'aria-label': room.level > 0 ? t('{name}, poziom {level}', { name: room.name, level: room.level }) : room.name,
          vars: box(HOUSE.rooms[room.id].box),
          onClick: () => roomSheet(room.id),
        }),
      ),
      guest && h('button', { type: 'button', class: 'house-room house-room--guest', 'aria-label': guest.name, vars: box(HOUSE.guest.box), onClick: guestSheet }),
      rooms.map(plate),
    ];
  }

  // A piece of the house in a window, drawn anew with the browser's window.
  function pictureOf(id, options) {
    const piece = housePicture(id, options);
    let more = {};
    const draw = (next = more) => {
      more = next;
      return piece.draw(drawn(more));
    };
    pictures.push({ element: piece.element, draw: () => draw() });
    return { element: piece.element, draw };
  }

  // ---- a room ----

  function roomSheet(id) {
    const room = roomOf(id);
    const { next } = room;
    const build = running();
    const piece = pictureOf(id);
    const furnish = room.level > 0 && (id === 'hunter' ? [t('Powieś trofea'), () => wallSheet()] : house.slots.some((slot) => slot.room === id) && [t('Zmień wygląd'), () => looksSheet(id)]);
    const more = furnish && h('button', { type: 'button', class: 'button button--world house-furnish', text: furnish[0], onClick: furnish[1] });
    const steps = [
      room.effect && h('li', {}, t('Teraz: '), h('strong', { text: room.effect })),
      next && h('li', { class: 'is-next' }, t('Na {level}. poziomie: ', { level: next.level }), h('strong', { text: [next.effect, t('+{decor} Wystroju', { decor: next.decor })].filter(Boolean).join(', ') })),
    ].filter(Boolean);
    openSheet(
      h('div', { class: 'house-head' }, title(room.name), room.level > 0 && h('span', { class: 'house-level', text: t('Poziom {level}', { level: room.level }) })),
      piece.element,
      h('p', { class: 'sheet-text', text: room.description }),
      steps.length > 0 && h('ul', { class: 'house-steps' }, steps),
      build?.room === id && buildPanel(build, room),
      build && build.room !== id && h('p', { class: 'system-hint', text: t('Trwa budowa: {name}. Gotowe {when}.', { name: roomOf(build.room).name, when: moment(build.endsAt) }) }),
      !build && room.shut && h('p', { class: 'system-hint', text: room.shut }),
      !build && !room.shut && !next && h('p', { class: 'muted', text: t('Najwyższy poziom.') }),
      !build && !room.shut && next ? buildPart(room, more) : more && h('div', { class: 'sheet-actions' }, more),
    );
    piece.draw();
  }

  // What the next level takes and the button that begins it, beside the way to
  // the room's looks (`more`). The Skrzynia Konta adds what the character lacks.
  function buildPart(room, more) {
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
        text: lacking.length > 0 ? missingText(lacking) : room.level === 0 ? t('Zbuduj') : t('Rozbuduj'),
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
        h('div', { class: `sheet-actions${lacking.length > 0 && more ? ' house-actions--long' : ''}` }, button, more),
      );
    };
    drawPart();
    chestTold(['resource'], () => part.isConnected && drawPart());
    return part;
  }

  // The build under way: its time, a bar and the way to call it off.
  function buildPanel(build, room) {
    const countdown = h('p', { class: 'countdown', 'aria-live': 'off' });
    const progress = h('div', { class: 'bar-fill bar-fill--system' });
    const panel = systemPanel(t('Budowa: {name}, poziom {level}.', { name: room.name, level: build.level }), countdown, h('div', { class: 'bar bar--system' }, progress), h('p', { class: 'system-hint', text: t('Gotowe {when}.', { when: moment(build.endsAt) }) }));
    clock(panel, (now) => {
      setTimer(countdown, formatCountdown(build.endsAt - now));
      growBar(progress, (now - build.startedAt) / (build.endsAt - build.startedAt));
    });
    return h('div', { class: 'stack' }, panel, h('button', { type: 'button', class: 'button button--world button--small', text: t('Przerwij budowę'), onClick: (event) => withButton(event.currentTarget, () => stopBuild(build, room)) }));
  }

  async function stopBuild(build, room) {
    const cost = Object.entries(build.cost).map(([id, count]) => `${(resourceNamed(id)?.name ?? id).toLowerCase()} ${formatNumber(count)}`).join(', ');
    const said = { name: room.name, level: build.level };
    const sure = await confirmAction({ title: t('Przerwać budowę?'), text: t('{name}, poziom {level}: koszt wróci w całości ({cost}).', { ...said, cost }), confirmLabel: t('Przerwij budowę'), cancelLabel: t('Buduj dalej') });
    if (sure) {
      await act('cancel');
      toast(t('Przerwano budowę: {name}, poziom {level}. Koszt wrócił.', said));
    }
    roomSheet(room.id);
  }

  // ---- the looks ----

  // A tap on a tile puts its look into the room above, beside what was tried in
  // the other tabs; one that is the player's stays on. The price is the button
  // that buys a look.
  function looksSheet(roomId, startAt = null) {
    const slotsNow = () => house.slots.filter((slot) => slot.room === roomId);
    let slotId = startAt ?? slotsNow()[0].id;
    const slotNow = () => slotsNow().find((slot) => slot.id === slotId);
    const tried = { ...house.looks };
    const piece = pictureOf(roomId);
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
    // What a look costs, or that it is the player's.
    function offer(slot, look, mine) {
      if (look.worn) return h('span', { class: 'house-look-own', text: slot.worn });
      if (look.owned) return h('button', { type: 'button', class: 'house-look-put', text: t('Wybierz'), 'aria-label': t('Wybierz: {name}', { name: look.name }), onClick: () => choose(look) });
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
      list.className = `house-looks house-looks--${slot.looks.length}`;
      list.style.setProperty('--tiles', slot.looks.length);
      const arts = slot.looks.map(() => h('canvas', { 'aria-hidden': 'true' }));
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
      const [width, height] = HOUSE.tiles[id];
      const ratio = screenPixels();
      const [wide, high] = [(list.firstElementChild.clientWidth - 6) * ratio, list.querySelector('.house-look-art').clientHeight * ratio];
      const times = Math.max(1, Math.min(Math.floor(wide / width), Math.floor(high / height)));
      arts.forEach((canvas, at) => paintLook(canvas, id, slot.looks[at].id, times).catch(() => {}));
      light();
    }
    fill(tabs, slotsNow().map((slot) => h('button', { type: 'button', role: 'tab', class: 'house-tab', dataset: { slot: slot.id }, text: slot.name, onClick: () => slot.id !== slotId && showSlot(slot.id) })));
    openSheet(title(roomOf(roomId).name), piece.element, tabs, list, h('p', { class: 'house-note', text: t('Każdy nowy wygląd na stałe podnosi Wystrój.') }));
    showSlot(slotId);
  }

  // Asked first, as what is spent does not come back; then the looks again.
  async function buyLook(roomId, slot, look) {
    const lacking = costShortfall(look.cost, atHand(state.character));
    if (lacking.length > 0) return toast(missingText(lacking));
    const price = Object.entries(look.cost).map(([id, count]) => `${formatNumber(count)} ${resourceNamed(id)?.genitive ?? id}`).join(t(' i '));
    const fromChest = costUse(look.cost);
    const piece = pictureOf(roomId);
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
      picture: (over) => pictureOf('hunter', { over, most: 0.36 }),
      save: (trophies) => act('wall', { trophies }).then(() => house.trophies.wall),
    });
    openSheet(title(t('Powieś trofea')), parts.elements);
    parts.draw();
  }

  // ---- the guest ----

  function guestSheet() {
    const [guest] = house.guests;
    if (!guest) return;
    const piece = pictureOf('guest');
    const { asks, leaves } = guest;
    const lacking = costShortfall({ [asks.resource]: asks.amount });
    const answer = (accept) => (event) =>
      withButton(event.currentTarget, async () => {
        const { left } = await act('guest', { key: guest.key, accept });
        if (left) {
          playSound('collect');
          toast(t('{guest} zostawia: {name} ×{count}.', { guest: guest.name, name: left.name, count: formatNumber(left.count) }));
        }
        if (house.guests.length > 0) guestSheet();
        else closeSheet();
      });
    openSheet(
      title(guest.name),
      piece.element,
      h('blockquote', { class: 'house-says', text: guest.says }),
      h(
        'div',
        { class: 'house-deal' },
        h('div', {}, h('small', { text: t('Prosi o') }), h('span', {}, resourceArt(asks.resource, 32), h('strong', { text: `${formatNumber(asks.amount)} ${resourceNamed(asks.resource)?.genitive ?? ''}` }))),
        h('div', {}, h('small', { text: t('Zostawi Ci') }), h('span', {}, rewardGoodArt({ ...leaves, id: leaves.key }, 32), h('strong', { text: `${formatNumber(leaves.count)}\u00a0× ${leaves.name}` }))),
      ),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--system', disabled: lacking.length > 0, text: lacking.length > 0 ? missingText(lacking) : GIVE[asks.resource]?.() ?? t('Zgoda'), onClick: answer(true) }),
        h('button', { type: 'button', class: 'button button--world', text: t('Nie tym razem'), onClick: answer(false) }),
      ),
      h('p', { class: 'house-note', text: t('Jutro zajrzy ktoś inny.') }),
    );
    piece.draw();
  }

  // Once a build has ended the server says what it brought; asked a moment too
  // early, it is asked again.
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
    clocks = clocks.filter(({ element }) => element.isConnected);
    for (const { step } of clocks) step(now);
  }

  const stop = onResize(() => {
    if (house) view.draw(drawn());
    pictures = pictures.filter(({ element }) => element.isConnected);
    for (const { draw } of pictures) draw();
  });
  if (house) render();
  else fill(page, heading(t('Chata'), subtitle, leave), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  load();
  return {
    tick,
    unmount() {
      gone = true;
      stop();
    },
  };
}

// ---- somebody else's house ----

function mountVisit(container, name) {
  let visit = null;
  let gone = false;
  const page = h('div', { class: 'house' });
  const view = houseScene({ label: t('Chata w przekroju'), whole: true });
  fill(container, page);
  const leave = () => ((history.state?.[VISIT_KEY] ?? 0) > 0 ? history.back() : location.replace(CAMP));
  const draw = () => visit && view.draw({ levels: levelsOf(visit.rooms), looks: visit.looks, wall: visit.wall, guest: null });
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
  function render() {
    const decor = t('Wystrój {decor}', { decor: formatNumber(visit.decor) });
    const subtitle = visit.place ? t('{decor} · {place}.\u00a0miejsce w\u00a0rankingu', { decor, place: formatNumber(visit.place) }) : decor;
    fill(page, h('div', { class: 'house-visit-head' }, heading(t('Chata: {name}', { name: visit.name }), subtitle, leave), likePart()), view.element);
    draw();
  }

  alone('muted', t('Wczytywanie…'));
  call('GET', `/api/house/visit/${encodeURIComponent(name)}`).then(
    (answer) => {
      visit = answer.visit;
      if (!gone) render();
    },
    (error) => !gone && alone('chat-error', error.message),
  );
  const stop = onResize(draw);
  return {
    unmount() {
      gone = true;
      stop();
    },
  };
}
