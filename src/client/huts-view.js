// The Teren Bractw's own screen (brotherhood-place.js in the engine,
// src/server/brotherhood-place.js): the four huts cut open and everybody in
// them, drawn by huts-draw.js. On a phone the picture scrolls under the
// finger and the four brotherhoods' seals under the title take the player
// to a hut; on a computer all of it stands on the screen at once. A tap on
// a room gathers what waits over it; on the kitchen without anything
// waiting it opens the pot; on any other it says what the room is and what
// its next level takes. A person held for a moment comes up in the hand and
// can be carried to another room, the rooms marked by how they would do
// there; a tap on a person says the same in words. A roof opens what the hut
// can build next.
//
// Over the canvas lies a button for each room, unseen, so the place can be
// used with a keyboard and read by a screen reader too.

import { goldArt, hutsArt, resourceArt } from './art.js';
import { materialIcon } from './craft-table.js';
import { clear, fill, h, icon } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { rewardGoodArt } from './goods.js';
import { HutsPicture } from './huts-draw.js';
import { NARROW, ROOM, WIDE, hutsPlan } from './huts-plan.js';
import { t } from './i18n.js';
import { onLayoutChange } from './layout-mode.js';
import { motionOn } from './motion.js';
import { dayPart } from './scenes.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, pageHeading, systemPanel, toast, withButton } from './ui.js';

const HOUR = 3600000;
// The least time between two frames: the figures' small moves need no more.
const FRAME = 1000 / 20;
const SEALS = ['hunters', 'merchants', 'herbalists', 'smiths'];
// How long a finger rests on a person before they come up in the hand, and
// how far it may slip meanwhile; a mouse carries as soon as it moves.
const HOLD = 260;
const SLIP = 9;
// Near the picture's edge the picture goes along with the hand.
const EDGE = 56;
// The page's narrow board is no wider than this, whatever the screen.
const NARROW_MOST = 540;

const goodArt = (good) => (good.kind === 'gold' ? goldArt(32) : good.kind === 'material' ? materialIcon(good.material, 32) : rewardGoodArt({ kind: good.kind, id: good.key }, 32));
const goodSources = new Map();
// The file of a good's picture, for the canvas.
function goodSrc(good) {
  const key = `${good.kind}:${good.key}`;
  if (!goodSources.has(key)) {
    const art = goodArt(good);
    const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
    goodSources.set(key, image?.getAttribute('src') ?? null);
  }
  return goodSources.get(key);
}

// What a room gives, in words.
const gives = (room) =>
  ({
    dish: t('Tu powstają potrawy.'),
    material: t('Tu trafiają materiały ze stworów.'),
    fish: t('Tu wędzą się ryby.'),
    gold: t('Tu przybywa złota.'),
    herb: t('Tu schną zioła.'),
    crop: t('Tu suszą się plony.'),
    potion: t('Tu warzą się mikstury.'),
    part: t('Tu powstają części do Rzemiosła.'),
    mineral: t('Stąd pochodzą kamienie i kruszce.'),
    beds: t('Tu śpią mieszkańcy.'),
    mood: t('Z browarem wszyscy mają lepszy nastrój.'),
    storeHours: t('Dzięki spichlerzowi izby mieszczą więcej.'),
    cheaper: t('Dzięki warsztatowi budowa jest tańsza.'),
  })[room.gives] ?? '';

export function mountHuts(container, { title, back }) {
  let place = null;
  let plan = null;
  let failure = null;
  let gone = false;
  let busy = false;
  let picture = null;
  let raf = 0;
  let last = 0;
  let sized = '';
  let ending = 0;
  const canvas = h('canvas', { class: 'huts-canvas', 'aria-hidden': 'true' });
  const over = h('div', { class: 'huts-over' });
  const world = h('div', { class: 'huts-world' }, canvas, over);
  const board = h('section', { class: 'huts-board', 'aria-label': title }, world);
  const seals = h('div', { class: 'huts-seals', role: 'group', 'aria-label': t('Chaty Bractw') });

  const nameOf = (id) => place.people.find((one) => one.id === id)?.name ?? id;

  async function load() {
    try {
      const answer = await call('GET', '/api/brotherhoods/place');
      if (gone) return;
      ({ place } = answer);
      failure = null;
    } catch (error) {
      if (gone) return;
      failure = error;
    }
    render();
  }

  // The width and the rows of the picture that fit the screen now.
  function measure() {
    const across = container.clientWidth;
    const wide = across >= WIDE * 0.92;
    seals.hidden = wide;
    // Under the last huts some ground is left for the chat's round button.
    const fit = hutsPlan(place.huts, { wide, foot: document.querySelector('.with-chat-bubble') ? 52 : 0 });
    // Down to the menu at the foot of a phone, or to the foot of the window.
    const menu = document.getElementById('nav-main')?.getBoundingClientRect();
    const foot = menu && menu.width > window.innerWidth * 0.9 ? menu.top - 6 : window.innerHeight - 14;
    const room = Math.max(280, foot - (board.getBoundingClientRect().top + window.scrollY) - 2);
    const width = (wide ? Math.min(across, (room * WIDE) / fit.height) : Math.min(across, NARROW_MOST)) - 2;
    const scale = width / (wide ? WIDE : NARROW);
    return { fit, width: Math.floor(width), scale, high: Math.min(fit.height, Math.floor(room / scale)) };
  }

  async function lay() {
    if (!place || gone || !board.isConnected) return;
    const { fit, width, scale, high } = measure();
    plan = fit;
    board.style.width = `${width}px`;
    board.style.height = `${Math.round(high * scale)}px`;
    world.style.height = `${Math.round(plan.height * scale)}px`;
    canvas.style.height = `${Math.round(high * scale)}px`;
    board.classList.toggle('huts-board--wide', plan.wide);
    sized = `${width}:${high}`;
    board.dataset.high = String(high);
    board.dataset.scale = String(scale);
    rooms();
    picture ??= new HutsPicture(canvas, { goodSrc });
    await picture.show(plan, place, dayPart());
    if (gone) return;
    draw(performance.now(), true);
    // A work that ends while the page is open shows itself.
    clearTimeout(ending);
    if (place.site) ending = setTimeout(load, Math.min(2 ** 31 - 1, Math.max(1000, place.site.until - place.now + 1500)));
    // What stands above the picture may have moved it since it was measured.
    relay();
  }

  // What stands under the eye of the clock now, as the picture draws it.
  const moment = () => (motionOn() ? performance.now() / 1000 : 1);

  // A point of the screen in the plan's own pixels.
  function pointOf(event) {
    const box = board.getBoundingClientRect();
    const scale = Number(board.dataset.scale);
    return { x: (event.clientX - box.left - 1) / scale, y: (event.clientY - box.top - 1 + board.scrollTop) / scale };
  }

  // The unseen buttons over the roofs, for what a hut can build next, and
  // over the rooms.
  function rooms() {
    const focused = document.activeElement?.dataset?.room;
    const at = (x, y, width, height) => ({ left: `${(x / plan.width) * 100}%`, top: `${(y / plan.height) * 100}%`, width: `${(width / plan.width) * 100}%`, height: `${(height / plan.height) * 100}%` });
    fill(
      over,
      h('button', { type: 'button', class: 'huts-room huts-glade', tabindex: '-1', 'aria-hidden': 'true', style: at(plan.oak.x - 60, plan.oak.y + 90, 280, 66), onClick: (event) => { const point = pointOf(event); const who = !carriedJustNow && picture?.under(point.x, point.y, moment()); if (who) personSheet(who); } }),
      plan.huts.map((hut) => h('button', { type: 'button', class: 'huts-room', 'data-hut-roof': hut.id, 'aria-label': t('{name}: rozbudowa', { name: place.huts.find((one) => one.id === hut.id).name }), style: at(hut.x, hut.roof.y, ROOM.width, 66), onClick: () => !carriedJustNow && hutSheet(hut.id) })),
      plan.huts.filter((hut) => plan.terraces.length > 0 && !hut.rooms.some((room) => room.floor < 0) && place.builds.some((one) => one.hut === hut.id && one.at === 'cellar')).map((hut) => h('button', { type: 'button', class: 'huts-room', tabindex: '-1', 'aria-hidden': 'true', style: at(hut.x, hut.base + 18, ROOM.width, ROOM.height), onClick: () => !carriedJustNow && hutSheet(hut.id) })),
      plan.rooms.map((room) => {
        const { view } = room;
        const people = view.people.map(nameOf).join(', ');
        const label = [t('{name}, poziom {level}', { name: view.name, level: view.level }), people, view.ready && t('Do zebrania: {good}', { good: view.ready.name ?? t('Złoto') })].filter(Boolean).join('. ');
        return h('button', {
          type: 'button',
          class: 'huts-room',
          'data-room': room.id,
          'data-guide': `bractwa-${room.id}`,
          'aria-label': label,
          style: { left: `${(room.x / plan.width) * 100}%`, top: `${(room.y / plan.height) * 100}%`, width: `${(ROOM.width / plan.width) * 100}%`, height: `${(ROOM.height / plan.height) * 100}%` },
          onClick: (event) => tapped(room, event),
        });
      }),
    );
    if (focused) over.querySelector(`[data-room="${focused}"]`)?.focus({ preventScroll: true });
  }

  function tapped(room, event = null) {
    if (carriedJustNow) return undefined;
    // A tap low in the room, on somebody standing there, is for them.
    const point = event?.detail > 0 ? pointOf(event) : null;
    const who = point && (!room.view.ready || point.y > room.y + ROOM.height * 0.48) ? picture?.under(point.x, point.y, moment()) : null;
    if (who) return personSheet(who);
    if (room.view.ready) return gather(room);
    if (room.id === 'kitchen') return potSheet();
    return roomSheet(room);
  }

  async function gather(room) {
    if (busy) return;
    busy = true;
    const src = goodSrc(room.view.ready);
    try {
      const answer = await call('POST', '/api/brotherhoods/place/gather', { room: room.id });
      if (gone) return;
      state.character = answer.character;
      ({ place } = answer);
      picture.take(room.id, src, performance.now() / 1000);
      const got = answer.gathered.filter((good) => good.room === room.id);
      for (const good of got) plus(room, good);
      await lay();
    } catch (error) {
      if (!gone) {
        toast(error.message);
        load();
      }
    } finally {
      busy = false;
    }
  }

  // „+5” over the room, going up.
  function plus(room, good) {
    const mark = h('span', {
      class: 'huts-plus',
      role: 'status',
      style: { left: `${((room.x + ROOM.width / 2 + 22) / plan.width) * 100}%`, top: `${((room.y + 24) / plan.height) * 100}%` },
      text: `+${formatNumber(good.count)}`,
    });
    world.append(mark);
    setTimeout(() => mark.remove(), motionOn() ? 1100 : 1600);
  }

  function roomSheet(room) {
    const { view } = room;
    const next = place.builds.find((one) => one.room === room.id);
    openSheet(
      h('h2', { class: 'sheet-title', text: view.name }),
      h('p', { class: 'huts-room-level', text: t('Poziom {level}', { level: view.level }) }),
      h('p', { text: gives(view) }),
      view.people.length > 0
        ? h('div', { class: 'huts-people' }, view.people.map((id) => personButton(id)))
        : !['beds', 'storeHours'].includes(view.gives) && h('p', { class: 'muted', text: t('Nikt tu teraz nie pracuje.') }),
      next && buildCard(next),
      place.site?.room === room.id && siteCard(),
    );
  }

  const personButton = (id) => h('button', { type: 'button', class: 'huts-person', onClick: () => personSheet(id) }, h('img', { src: hutsArt(`folk-${id}`), alt: '', class: 'sprite' }), h('span', { text: nameOf(id) }));

  // How somebody would do in a room, in words.
  const outlook = ({ own, friend, quarrel, leaves }) =>
    [
      own ? t('Zna się na tej pracy.') : t('Da sobie radę, ale wolniej.'),
      friend && t('Pracuje tu {name}, lubią się.', { name: nameOf(friend) }),
      quarrel && t('Pracuje tu {name}, są pokłóceni.', { name: nameOf(quarrel) }),
      leaves && t('W zamian wyjdzie stąd {name}.', { name: nameOf(leaves) }),
    ].filter(Boolean).join(' ');

  // A person, for now with the rooms they can go to: the same as carrying
  // them there, for a keyboard, a screen reader and whoever prefers a tap.
  function personSheet(id) {
    const one = place.people.find((person) => person.id === id);
    if (!one) return;
    const now = plan.rooms.find((room) => room.id === one.room);
    const here = one.prospects[one.room];
    const places = plan.rooms.map((room) => ({ room, look: one.prospects[room.id] })).filter(({ room, look }) => look && room.id !== one.room).sort((a, b) => b.look.mark - a.look.mark);
    openSheet(
      h('div', { class: 'huts-person-head' }, h('img', { src: hutsArt(`folk-${id}`), alt: '', class: 'sprite' }), h('div', {}, h('h2', { class: 'sheet-title', text: one.name }), h('p', { class: 'huts-room-level', text: now ? now.view.name : t('Szuka tu swojego miejsca.') }), here && h('p', { class: 'muted', text: outlook(here) }))),
      one.master
        ? h('p', { text: t('Mistrz zawsze pracuje w pierwszej izbie swojej chaty.') })
        : [
            h('p', { class: 'muted', text: t('Wybierz izbę albo przytrzymaj postać na polanie i przenieś ją do innej izby.') }),
            h('div', { class: 'huts-places' }, places.map(({ room, look }) => h('button', { type: 'button', class: `huts-place-choice${look.mark > 0 ? ' is-good' : look.mark < 0 ? ' is-bad' : ''}`, onClick: (event) => withButton(event.currentTarget, () => send(id, room.id, true)) }, h('strong', { text: room.view.name }), h('span', { text: outlook(look) })))),
          ],
    );
  }

  async function send(id, roomId, fromSheet = false) {
    if (busy) return;
    busy = true;
    try {
      const answer = await call('POST', '/api/brotherhoods/place/send', { person: id, room: roomId });
      if (gone) return;
      ({ place } = answer);
      if (fromSheet) closeSheet();
      await lay();
    } catch (error) {
      if (!gone) {
        toast(error.message);
        load();
      }
    } finally {
      busy = false;
    }
  }

  // What a room's next level changes, in words.
  const better = ({ gives: what, level }) =>
    ({
      beds: t('Przybędzie jedno łóżko dla nowego mieszkańca.'),
      mood: t('Nastrój wszystkich jeszcze się poprawi.'),
      storeHours: t('Izby pomieszczą jeszcze więcej.'),
      cheaper: t('Budowa będzie jeszcze tańsza.'),
    })[what] ?? (level > 2 ? t('Izba będzie dawać więcej i zmieści się w niej trzecia osoba.') : t('Izba będzie dawać więcej.'));

  // One thing to build: what it takes against what the character has, how
  // long it lasts, and the button.
  function buildCard(build) {
    const art = (cost) => (cost.kind === 'resource' ? resourceArt(cost.key, 24) : goodArt(cost));
    return h(
      'section',
      { class: 'huts-build' },
      h('h3', { class: 'section-title', text: build.level > 1 ? t('Rozbudowa do poziomu {level}', { level: build.level }) : build.name }),
      h('p', { text: build.level > 1 ? better(build) : build.gives === 'beds' ? t('Będą tu dwa łóżka dla nowych mieszkańców.') : gives(build) }),
      h('ul', { class: 'huts-costs' }, build.costs.map((cost) => h('li', { class: cost.held >= cost.count ? '' : 'is-short' }, art(cost), h('span', { class: 'huts-cost-name', text: cost.name }), h('span', { class: 'huts-cost-count', text: `${formatNumber(cost.held)} / ${formatNumber(cost.count)}` })))),
      h('p', { class: 'muted', text: t('Budowa potrwa {time}.', { time: formatMinutes(build.minutes) }) }),
      h('button', { type: 'button', class: 'button button--world', disabled: !build.enough, text: t('Buduj'), onClick: (event) => withButton(event.currentTarget, () => startBuild(build)) }),
    );
  }

  // How long till the work under way ends.
  function siteCard() {
    const left = Math.max(1, Math.ceil((place.site.until - place.now) / 60000));
    return h('p', { class: 'huts-site', text: t('Trwa budowa: {name}. Koniec za {time}.', { name: place.site.name, time: formatMinutes(left) }) });
  }

  async function startBuild(build) {
    const answer = await call('POST', '/api/brotherhoods/place/build', { room: build.room });
    if (gone) return;
    state.character = answer.character;
    ({ place } = answer);
    closeSheet();
    await lay();
  }

  // What a hut can build next: a floor, a cellar, or the levels its rooms
  // still have.
  function hutSheet(id) {
    const hut = place.huts.find((one) => one.id === id);
    const builds = place.builds.filter((one) => one.hut === id && one.level === 1);
    openSheet(
      h('h2', { class: 'sheet-title', text: hut.name }),
      place.site
        ? siteCard()
        : builds.length > 0
          ? builds.map(buildCard)
          : h('p', { text: hut.floors.length + (hut.cellar ? 1 : 0) >= 4 ? t('Ta chata ma już wszystkie izby. Możesz jeszcze rozbudować każdą z nich: stuknij ją na polanie.') : t('Najpierw postaw jeszcze kilka izb albo rozbuduj te, które już stoją. Potem wykopiesz tu piwnicę.') }),
    );
  }

  // How long the food lasts, in words.
  function potWords() {
    const { pot, now } = place;
    if (!pot.until) return t('Garnek jest pusty. Głodni ludzie pracują wolniej.');
    const hours = Math.round((pot.until - now) / HOUR);
    if (hours < 24) return t('Jedzenia starczy do jutra.');
    const days = Math.floor(hours / 24);
    return days === 1 ? t('Jedzenia starczy na jeden dzień.') : t('Jedzenia starczy na {days} dni.', { days });
  }

  // The pot: how long the food lasts and what of the Spiżarnia can go in,
  // each tap about a day's food for everybody.
  function potSheet() {
    const { pot } = place;
    const body = h('div', { class: 'huts-pot' });
    const words = h('p', { class: 'huts-pot-words', role: 'status', text: potWords() });
    const full = pot.portions >= pot.most - 1;
    const aDay = (good) => Math.min(good.count, Math.max(1, Math.ceil(pot.people / good.portions)));
    fill(
      body,
      words,
      pot.food.length === 0
        ? h('p', { class: 'muted', text: t('W Spiżarni nie masz teraz nic do jedzenia. Plony, ryby i potrawy zdobędziesz w Profesjach.') })
        : [
            h('p', { class: 'muted', text: full ? t('Garnek jest pełny.') : t('Stuknij, co dołożyć do garnka.') }),
            h(
              'div',
              { class: 'huts-pot-goods' },
              pot.food.map((good) =>
                h(
                  'button',
                  { type: 'button', class: 'huts-pot-good', disabled: full, 'aria-label': t('Dołóż: {name}, {count} szt.', { name: good.name, count: aDay(good) }), onClick: (event) => feed(event.currentTarget, good.id, aDay(good)) },
                  rewardGoodArt({ kind: good.kind, id: good.id }, 32),
                  h('span', { class: 'huts-pot-name', text: good.name }),
                  h('span', { class: 'huts-pot-count', text: t('masz {count}', { count: formatNumber(good.count) }) }),
                ),
              ),
            ),
          ],
    );
    openSheet(h('h2', { class: 'sheet-title', text: t('Garnek') }), body);
  }

  async function feed(button, id, count) {
    if (busy) return;
    busy = true;
    button.disabled = true;
    try {
      const answer = await call('POST', '/api/brotherhoods/place/feed', { id, count });
      if (gone) return;
      state.character = answer.character;
      ({ place } = answer);
      potSheet();
      await lay();
    } catch (error) {
      if (!gone) {
        closeSheet();
        toast(error.message);
        load();
      }
    } finally {
      busy = false;
    }
  }

  // Carrying somebody. A finger rests on a person (HOLD) and they come up in
  // the hand; a mouse takes them as it moves. Let go over a room they can go
  // to, they stay there; anywhere else they go back.
  let press = null;
  let carriedJustNow = false;

  function lift(event) {
    const one = place.people.find((person) => person.id === press.id);
    press.lifted = true;
    navigator.vibrate?.(12);
    picture.held = { id: one.id, from: one.room, prospects: one.prospects, over: null, ...pointOf(event) };
    board.classList.add('huts-board--carrying');
    if (!raf) raf = requestAnimationFrame(loop);
    carry(event);
  }

  function carry(event) {
    press.last = { clientX: event.clientX, clientY: event.clientY };
    const { held } = picture;
    const point = pointOf(event);
    // A little above the finger, so the hand does not hide them.
    held.x = point.x;
    held.y = point.y + (press.touch ? -4 : 20);
    const over = plan.rooms.find((room) => point.x >= room.x && point.x <= room.x + ROOM.width && point.y >= room.y && point.y <= room.y + ROOM.height);
    held.over = over && held.prospects[over.id] ? over.id : null;
  }

  // The picture goes along when the hand is near its upper or lower edge.
  function drift() {
    if (!press?.lifted) return;
    const box = board.getBoundingClientRect();
    const { clientY } = press.last;
    const by = clientY < box.top + EDGE ? -(box.top + EDGE - clientY) : clientY > box.bottom - EDGE ? clientY - (box.bottom - EDGE) : 0;
    if (by !== 0) {
      board.scrollTop += Math.max(-9, Math.min(9, by / 5));
      carry(press.last);
    }
  }

  function letGo(event) {
    if (!press) return;
    clearTimeout(press.timer);
    const { lifted, id } = press;
    press = null;
    if (!lifted) return;
    const { held } = picture;
    picture.held = null;
    board.classList.remove('huts-board--carrying');
    // The click the browser sends after it opens nothing.
    carriedJustNow = true;
    setTimeout(() => (carriedJustNow = false), 60);
    if (event.type === 'pointerup' && held.over && held.over !== held.from) send(id, held.over);
  }

  board.addEventListener('pointerdown', (event) => {
    if (press || busy || !plan || event.button > 0) return;
    const point = pointOf(event);
    const id = picture?.under(point.x, point.y, moment());
    const one = id && place.people.find((person) => person.id === id);
    if (!one || one.master) return;
    press = { id, pointer: event.pointerId, touch: event.pointerType !== 'mouse', x: event.clientX, y: event.clientY, last: event, lifted: false };
    if (press.touch) press.timer = setTimeout(() => press && lift(press.last), HOLD);
  });
  const moved = (event) => {
    if (!press || event.pointerId !== press.pointer) return;
    if (press.lifted) return carry(event);
    press.last = event;
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) < SLIP) return;
    if (press.touch) {
      // The finger scrolls.
      clearTimeout(press.timer);
      press = null;
    } else lift(event);
  };
  const ended = (event) => press && event.pointerId === press.pointer && letGo(event);
  window.addEventListener('pointermove', moved);
  window.addEventListener('pointerup', ended);
  window.addEventListener('pointercancel', ended);
  // With somebody in the hand the finger carries and does not scroll.
  board.addEventListener('touchmove', (event) => press?.lifted && event.preventDefault(), { passive: false });
  board.addEventListener('contextmenu', (event) => press && event.preventDefault());

  // The picture's moment: when a seal is tapped, its hut comes into view.
  function goTo(id) {
    const hut = plan.huts.find((one) => one.id === id);
    const scale = Number(board.dataset.scale);
    const high = Number(board.dataset.high);
    const middle = (hut.roof.y + hut.base + (hut.rooms.some((room) => room.floor < 0) ? 100 : 0)) / 2;
    board.scrollTo({ top: Math.max(0, (middle - high / 2) * scale), behavior: motionOn() ? 'smooth' : 'auto' });
  }

  function draw(now, must = false) {
    if (!picture || !plan) return;
    if (!must && now - last < (press?.lifted ? 0 : FRAME)) return;
    last = now;
    drift();
    const scale = Number(board.dataset.scale);
    const high = Number(board.dataset.high);
    picture.cam = Math.max(0, Math.min(plan.height - high, board.scrollTop / scale));
    picture.frame(motionOn() ? now / 1000 : 1, high);
    for (const button of seals.children) {
      const hut = plan.huts.find((one) => one.id === button.dataset.hut);
      const middle = hut.base - 40;
      button.classList.toggle('is-on', middle > picture.cam && middle < picture.cam + high);
    }
  }

  function loop(now) {
    raf = 0;
    if (gone) return;
    if (!document.hidden && board.isConnected) draw(now);
    if (motionOn() || press?.lifted) raf = requestAnimationFrame(loop);
  }

  function render() {
    const heading = pageHeading(title, null, { back });
    if (failure) return fill(container, heading, systemPanel(failure.message));
    if (!place) return fill(container, heading, h('p', { class: 'muted', text: t('Wczytywanie…') }));
    if (!board.isConnected) {
      fill(
        seals,
        SEALS.map((id) => h('button', { type: 'button', class: 'huts-seal', 'data-hut': id, 'aria-label': place.huts.find((hut) => hut.id === id).name, onClick: () => goTo(id) }, hutsArt(`seal-${id}`) ? h('img', { src: hutsArt(`seal-${id}`), alt: '', width: 40, height: 40, class: 'sprite', draggable: 'false' }) : icon('banner', { size: 24 }))),
      );
      heading.querySelector('.page-heading-text')?.append(seals);
      heading.classList.add('huts-heading');
      fill(container, heading, board);
      board.addEventListener('scroll', () => draw(performance.now(), true), { passive: true });
    }
    lay();
    if (!raf && motionOn()) raf = requestAnimationFrame(loop);
  }

  function relay() {
    if (gone || !place || !board.isConnected) return;
    const { width, high } = measure();
    if (`${width}:${high}` !== sized) lay();
  }
  window.addEventListener('resize', relay);
  const stopLayout = onLayoutChange(relay);
  // What has filled meanwhile shows without leaving the screen.
  const again = setInterval(() => !document.hidden && !busy && !press && load(), 5 * 60000);

  render();
  load();
  return {
    update() {},
    unmount() {
      gone = true;
      clearInterval(again);
      clearTimeout(ending);
      clearTimeout(press?.timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', relay);
      window.removeEventListener('pointermove', moved);
      window.removeEventListener('pointerup', ended);
      window.removeEventListener('pointercancel', ended);
      stopLayout();
      clear(over);
    },
  };
}
