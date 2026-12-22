// The Teren Bractw's own screen (brotherhood-place.js and
// brotherhood-work.js in the engine, src/server/brotherhood-place.js;
// DECISIONS.md, „Bractwa: zarządzanie na co dzień”): the four huts cut open
// and everybody in them, drawn by huts-draw.js. On a phone the picture
// scrolls under the finger and the four brotherhoods' seals under the title
// take the player to a hut; on a computer all of it stands on the screen at
// once. Under the title stand the house's stores. A tap on a room gathers
// what waits over it, or says whom the room works for, what it makes and
// what its next level takes; a tap on the wagon does the same for the
// wagon. A person held for a moment comes up in the hand and can be carried
// to another room or to bed, the rooms marked by how they would do there; a
// tap on a person says the same in words. A roof opens what the hut can
// build next.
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
import { closeSheet, openSheet, pageHeading, systemPanel, toast } from './ui.js';

const HOUR = 3600000;
// The least time between two frames: the figures' small moves need no more.
const FRAME = 1000 / 20;
const SEALS = ['hunters', 'merchants', 'herbalists', 'smiths'];
const STORES = ['food', 'tools', 'medicine'];
const AIMS = ['house', 'you', 'wagon'];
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

const storeName = (store) => ({ food: t('Jedzenie'), tools: t('Narzędzia'), medicine: t('Leki') })[store];
const storeArt = (store, size = 32) => h('img', { src: hutsArt(`store-${store}`), alt: '', width: size, height: size, class: 'sprite huts-store-art', draggable: 'false' });
const aimName = (aim) => ({ house: t('Dla domu'), you: t('Dla Ciebie'), wagon: t('Na wóz') })[aim];
const hoursLeft = (until, now) => {
  const hours = Math.max(1, Math.ceil((until - now) / HOUR));
  return hours > 47 ? t('{days} dni', { days: Math.round(hours / 24) }) : formatMinutes(hours * 60);
};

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
  // One tap for everything that is ready, over the foot of the picture.
  const all = h('button', { type: 'button', class: 'button button--world huts-all', 'data-guide': 'bractwa-zbierz', hidden: true, text: t('Zbierz wszystko'), onClick: () => gather(null) });
  const frame = h('div', { class: 'huts-frame' }, board, all);
  const seals = h('div', { class: 'huts-seals', role: 'group', 'aria-label': t('Chaty Bractw') });
  const stores = h('div', { class: 'huts-stores', role: 'group', 'aria-label': t('Zapasy domu') });

  const nameOf = (id) => place.people.find((one) => one.id === id)?.name ?? id;
  const roomsNow = () => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);
  const roomNow = (id) => roomsNow().find((room) => room.id === id);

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
    household();
    picture ??= new HutsPicture(canvas, { goodSrc });
    await picture.show(plan, place, dayPart());
    if (gone) return;
    draw(performance.now(), true);
    // A work that ends while the page is open shows itself.
    clearTimeout(ending);
    const next = [...place.sites.map((site) => site.until), ...place.people.map((one) => one.asleep), place.wagon.away].filter(Boolean);
    if (next.length > 0) ending = setTimeout(load, Math.min(2 ** 31 - 1, Math.max(1000, Math.min(...next) - place.now + 1500)));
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

  // The unseen buttons over the roofs, for what a hut can build next, over
  // the wagon and over the rooms.
  function rooms() {
    const focused = document.activeElement?.dataset?.room;
    const at = (x, y, width, height) => ({ left: `${(x / plan.width) * 100}%`, top: `${(y / plan.height) * 100}%`, width: `${(width / plan.width) * 100}%`, height: `${(height / plan.height) * 100}%` });
    fill(
      over,
      h('button', { type: 'button', class: 'huts-room huts-glade', tabindex: '-1', 'aria-hidden': 'true', style: at(plan.oak.x - 60, plan.oak.y + 90, 280, 66), onClick: (event) => { const point = pointOf(event); const who = !carriedJustNow && picture?.under(point.x, point.y, moment()); if (who) personSheet(who); } }),
      !place.wagon.away && h('button', { type: 'button', class: 'huts-room', 'data-wagon': '', 'aria-label': place.wagon.ready ? t('Wóz. Do zebrania: {goods}', { goods: goodsText(place.wagon.ready) }) : t('Wóz'), style: at(plan.wagon.x - 4, plan.wagon.y - 78, 82, 82), onClick: () => !carriedJustNow && wagonTapped() }),
      plan.huts.map((hut) => h('button', { type: 'button', class: 'huts-room', 'data-hut-roof': hut.id, 'aria-label': t('{name}: rozbudowa', { name: place.huts.find((one) => one.id === hut.id).name }), style: at(hut.x, hut.roof.y, ROOM.width, 66), onClick: () => !carriedJustNow && hutSheet(hut.id) })),
      plan.huts.filter((hut) => plan.terraces.length > 0 && !hut.rooms.some((room) => room.floor < 0) && place.builds.some((one) => one.hut === hut.id && one.at === 'cellar')).map((hut) => h('button', { type: 'button', class: 'huts-room', tabindex: '-1', 'aria-hidden': 'true', style: at(hut.x, hut.base + 18, ROOM.width, ROOM.height), onClick: () => !carriedJustNow && hutSheet(hut.id) })),
      plan.rooms.map((room) => {
        const { view } = room;
        const people = view.people.map(nameOf).join(', ');
        const label = [t('{name}, poziom {level}', { name: view.name, level: view.level }), view.aim && aimName(view.aim), people, view.ready && t('Do zebrania: {good}', { good: view.ready.name ?? t('Złoto') })].filter(Boolean).join('. ');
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

  // The house's stores under the title, red where there is less than a day's
  // worth, and one tap for everything that is ready.
  function household() {
    const waiting = roomsNow().filter((room) => room.ready).length + (place.wagon.ready ? 1 : 0);
    fill(
      stores,
      STORES.map((store) => {
        const { have, aDay } = place.house[store];
        return h('button', { type: 'button', class: `huts-store${aDay > 0 && have < aDay ? ' is-low' : ''}`, 'data-store': store, 'aria-label': `${storeName(store)}: ${have}`, onClick: () => houseSheet() }, storeArt(store), h('span', { text: formatNumber(have) }));
      }),
      seals,
    );
    all.hidden = waiting < 2;
  }

  // The place after something has been asked of the server; the sheet open
  // is drawn anew by `then`, or closed. Null where it was refused.
  async function change(what, body, then = closeSheet) {
    if (busy) return null;
    busy = true;
    try {
      const answer = await call('POST', `/api/brotherhoods/place/${what}`, body);
      if (gone) return null;
      if (answer.character) state.character = answer.character;
      ({ place } = answer);
      await lay();
      then?.();
      return answer;
    } catch (error) {
      if (!gone) {
        toast(error.message);
        load();
      }
      return null;
    } finally {
      busy = false;
    }
  }

  function tapped(room, event = null) {
    if (carriedJustNow) return undefined;
    // A tap low in the room, on somebody standing there, is for them.
    const point = event?.detail > 0 ? pointOf(event) : null;
    const who = point && (!room.view.ready || point.y > room.y + ROOM.height * 0.48) ? picture?.under(point.x, point.y, moment()) : null;
    if (who) return personSheet(who);
    return room.view.ready ? gather(room.id) : roomSheet(room.id);
  }
  const wagonTapped = () => (place.wagon.ready ? gather('wagon') : wagonSheet());

  // „Zbierz”: a room's goods, the wagon's, or everything (null).
  async function gather(id) {
    const from = new Map([...roomsNow().filter((room) => room.ready).map((room) => [room.id, goodSrc(room.ready)]), ...(place.wagon.ready ? [['wagon', goodSrc(place.wagon.ready[0])]] : [])]);
    const answer = await change('gather', id ? { room: id } : { all: true }, null);
    if (!answer) return;
    const seen = {};
    for (const good of answer.gathered) {
      const line = seen[good.room] ?? 0;
      if (line === 0) picture.take(good.room, from.get(good.room), performance.now() / 1000);
      plus(good, line);
      seen[good.room] = line + 1;
    }
  }

  // „+5” over the room, going up; a second good of the same room under it.
  function plus(good, line) {
    const room = plan.rooms.find((one) => one.id === good.room);
    const [x, y] = room ? [room.x + ROOM.width / 2 + 22, room.y + 24] : [plan.wagon.x + 34, plan.wagon.y - 84];
    const mark = h('span', { class: 'huts-plus', role: 'status', style: { left: `${(x / plan.width) * 100}%`, top: `${((y + line * 13) / plan.height) * 100}%` }, text: `+${formatNumber(good.count)}` });
    world.append(mark);
    setTimeout(() => mark.remove(), motionOn() ? 1100 : 1600);
  }

  const goodName = (good) => good.name ?? t('Złoto');
  const goodsText = (goods) => goods.map((good) => `${goodName(good)} ${formatNumber(good.count)}`).join(', ');
  const goodsRow = (goods) => h('div', { class: 'huts-goods' }, goods.map((good) => h('span', { class: 'huts-good' }, good.kind === 'resource' ? resourceArt(good.key, 24) : goodArt(good), h('span', { text: formatNumber(good.count) }))));
  const line = (text) => h('p', { class: 'muted', text });

  // A room: whom it works for and what it makes for the player; who works
  // there; what its levels have opened and what the next one takes.
  function roomSheet(id) {
    const room = roomNow(id);
    if (!room) return;
    const next = place.builds.find((one) => one.room === id);
    const site = place.sites.find((one) => one.room === id);
    openSheet(
      h('h2', { class: 'sheet-title', text: room.name }),
      h('p', { class: 'huts-room-level', text: t('Poziom {level}', { level: room.level }) }),
      room.aim ? aimChoice(room) : h('p', { text: gives(room) }),
      room.gives === 'beds'
        ? room.asleep.length > 0
          ? h('div', { class: 'huts-people' }, room.asleep.map((one) => personButton(one)))
          : line(t('Nikt teraz nie śpi. Przenieś tu palcem kogoś zmęczonego.'))
        : room.people.length > 0
          ? h('div', { class: 'huts-people' }, room.people.map((one) => personButton(one)))
          : room.gives !== 'storeHours' && line(t('Nikt tu teraz nie pracuje.')),
      room.opened.length > 0 && h('ul', { class: 'huts-opened' }, room.opened.map((text) => h('li', { text }))),
      site ? siteCard(site) : next && buildCard(next),
    );
  }

  // For the house, for the player, on the wagon: each with what it would
  // bring in a day, and for the player the goods to choose from.
  function aimChoice(room) {
    const say = (aim, make) => change('aim', { room: room.id, aim, ...(make && { make }) }, () => roomSheet(room.id));
    const brings = {
      house: () => Object.entries(room.aDay.house).map(([store, count]) => h('span', { class: 'huts-aim-gives' }, storeArt(store, 20), h('span', { text: t('{count} na dobę', { count: formatNumber(Math.round(count)) }) }))),
      you: () => h('span', { class: 'huts-aim-gives' }, h('span', { text: room.makes ? goodName(room.makes) : t('wybierz towar') })),
      wagon: () => h('span', { class: 'huts-aim-gives' }, h('span', { text: t('{percent}% wozu na dobę', { percent: room.aDay.wagon }) })),
    };
    const short = { food: t('W domu zabrakło jedzenia, więc ta izba pracuje teraz dla domu.'), tools: t('W domu zabrakło narzędzi, więc ta izba pracuje teraz dla domu.') };
    return h(
      'section',
      { class: 'huts-work' },
      !room.told && h('p', { class: 'huts-asks', text: t('To nowa izba. Powiedz, dla kogo ma pracować.') }),
      h('h3', { class: 'section-title', text: t('Dla kogo pracuje') }),
      h(
        'div',
        { class: 'huts-aims' },
        AIMS.map((aim) => {
          const on = room.told && room.aim === aim;
          return h('button', { type: 'button', class: `huts-aim${on ? ' is-on' : ''}`, 'data-aim': aim, 'aria-pressed': String(on), onClick: () => say(aim, aim === 'you' && !room.makes ? room.offers[0]?.key : null) }, h('img', { src: hutsArt(`sign-${aim}`), alt: '', width: 40, height: 40, class: 'sprite', draggable: 'false' }), h('strong', { text: aimName(aim) }), brings[aim]());
        }),
      ),
      room.helps && h('p', { class: 'huts-asks', text: short[Object.keys(room.aDay.house).find((store) => place.house[store].helps)] ?? short.food }),
      room.aim === 'you' &&
        room.told && [
          room.gives !== 'gold' && h('h3', { class: 'section-title', text: t('Co robi dla Ciebie') }),
          h(
            'div',
            { class: 'huts-offers' },
            room.offers.map((good) => {
              const on = good.key === room.makes?.key;
              return h('button', { type: 'button', class: `huts-offer${on ? ' is-on' : ''}`, 'aria-pressed': String(on), disabled: on && room.offers.length === 1, onClick: () => !on && say('you', good.key) }, goodArt(good), h('span', { class: 'huts-offer-name', text: goodName(good) }), h('span', { class: 'huts-offer-count', text: t('{count} na dobę', { count: formatNumber(good.count) }) }));
            }),
          ),
          line(t('Gdy izba się zapełni, pracuje dalej dla domu, aż zbierzesz towar.')),
        ],
    );
  }

  const personButton = (id) => h('button', { type: 'button', class: 'huts-person', onClick: () => personSheet(id) }, h('img', { src: hutsArt(`folk-${id}`), alt: '', class: 'sprite' }), h('span', { text: nameOf(id) }));

  // How somebody would do in a room, in words.
  const outlook = ({ own, friend, quarrel, leaves, bed }) =>
    bed
      ? t('Pośpi do jutra i wstanie z nowymi siłami.')
      : [
          own ? t('Zna się na tej pracy.') : t('Da sobie radę, ale wolniej.'),
          friend && t('Pracuje tu {name}, lubią się.', { name: nameOf(friend) }),
          quarrel && t('Pracuje tu {name}, są pokłóceni.', { name: nameOf(quarrel) }),
          leaves && t('W zamian wyjdzie stąd {name}.', { name: nameOf(leaves) }),
        ].filter(Boolean).join(' ');

  // A person: what they are doing now, and the rooms they can go to, the
  // same as carrying them there, for a keyboard, a screen reader and whoever
  // prefers a tap.
  function personSheet(id) {
    const one = place.people.find((person) => person.id === id);
    if (!one) return;
    const now = roomNow(one.room);
    const here = one.prospects[one.room];
    // One bed is choice enough: their own hut's, or any other.
    const own = place.huts.find((hut) => hut.id === one.hut).floors;
    const beds = [...own, ...roomsNow()].find((room) => one.prospects[room.id]?.bed);
    const places = roomsNow().map((room) => ({ room, look: one.prospects[room.id] })).filter(({ room, look }) => look && room.id !== one.room && (!look.bed || room.id === beds.id)).sort((a, b) => b.look.mark - a.look.mark);
    const doing = one.asleep
      ? t('Śpi. Wstanie za {time}.', { time: hoursLeft(one.asleep, place.now) })
      : one.builds
        ? t('Buduje: {name}.', { name: place.sites.find((site) => site.by === id).name })
        : now
          ? now.name
          : t('Szuka tu swojego miejsca.');
    openSheet(
      h('div', { class: 'huts-person-head' }, h('img', { src: hutsArt(`folk-${id}`), alt: '', class: 'sprite' }), h('div', {}, h('h2', { class: 'sheet-title', text: one.name }), h('p', { class: 'huts-room-level', text: doing }), here && !here.bed && line(outlook(here)), one.standsIn && line(t('Zastępuje kogoś, kto śpi albo buduje.')))),
      one.tired && !one.asleep && h('p', { class: 'huts-asks', text: t('Ze zmęczenia robi teraz tylko połowę. W nocy pójdzie spać, ale możesz przenieść tę postać do łóżka już teraz.') }),
      one.tired && !one.asleep && !one.builds && place.brew?.ready && h('button', { type: 'button', class: 'button button--world', text: t('Podaj napar z Warzelni'), onClick: () => change('brew', { person: id }, () => personSheet(id)) }),
      one.master
        ? h('p', { text: t('Mistrz zawsze pracuje w pierwszej izbie swojej chaty.') })
        : places.length > 0 && [
            line(t('Wybierz izbę albo przytrzymaj postać na polanie i przenieś ją do innej izby.')),
            h('div', { class: 'huts-places' }, places.map(({ room, look }) => h('button', { type: 'button', class: `huts-place-choice${look.mark > 0 ? ' is-good' : look.mark < 0 ? ' is-bad' : ''}`, onClick: () => send(id, room.id, true) }, h('strong', { text: room.name }), h('span', { text: outlook(look) })))),
          ],
    );
  }

  const send = (id, roomId, fromSheet = false) => change('send', { person: id, room: roomId }, fromSheet ? closeSheet : null);

  // One thing to build: what it opens, what it takes against what there is,
  // who builds and how long it lasts, and the button.
  function buildCard(build) {
    let by = place.builders[0] ?? null;
    const works = place.huts && roomNow(build.room)?.aim;
    const more = build.level < 2 ? null : works ? (build.level > 2 ? t('Izba będzie dawać jeszcze więcej i zmieści się w niej trzecia osoba.') : t('Izba będzie dawać o dwie piąte więcej.')) : { mood: t('Nastrój wszystkich jeszcze się poprawi.'), cheaper: t('Budowa będzie jeszcze tańsza.') }[build.gives];
    const short = build.costs.filter((cost) => cost.kind === 'store' && cost.held < cost.count);
    const givers = (store) => roomsNow().filter((room) => room.house === store).map((room) => room.name).join(', ');
    const faces = h('div', { class: 'huts-builders' });
    const choose = () =>
      fill(
        faces,
        place.builders.map((id) => h('button', { type: 'button', class: `huts-builder${id === by ? ' is-on' : ''}`, 'aria-pressed': String(id === by), 'aria-label': nameOf(id), title: nameOf(id), onClick: () => { by = id; choose(); } }, h('img', { src: hutsArt(`folk-${id}`), alt: '', class: 'sprite' }))),
      );
    choose();
    return h(
      'section',
      { class: 'huts-build' },
      h('h3', { class: 'section-title', text: build.level > 1 ? t('Rozbudowa do poziomu {level}', { level: build.level }) : build.name }),
      h('p', { text: build.level === 1 ? (build.gives === 'beds' ? t('Będą tu dwa łóżka dla nowych mieszkańców.') : gives(build)) : build.opens }),
      more && h('p', { text: more }),
      h('ul', { class: 'huts-costs' }, build.costs.map((cost) => h('li', { class: cost.held >= cost.count ? '' : 'is-short' }, cost.kind === 'store' ? storeArt(cost.key) : resourceArt(cost.key, 24), h('span', { class: 'huts-cost-name', text: cost.kind === 'store' ? storeName(cost.key) : cost.name }), h('span', { class: 'huts-cost-count', text: `${formatNumber(cost.held)} / ${formatNumber(cost.count)}` })))),
      short.map((cost) => line(cost.key === 'food' ? t('Jedzenie dają izby, które pracują dla domu: {names}.', { names: givers('food') }) : t('Narzędzia dają izby, które pracują dla domu: {names}.', { names: givers('tools') }))),
      by ? [h('p', { class: 'huts-label', text: t('Kto buduje') }), faces] : line(t('Nikt nie ma teraz wolnych rąk.')),
      line(t('Budowa potrwa {time}.', { time: formatMinutes(build.hours * 60) })),
      h('button', { type: 'button', class: 'button button--world', disabled: !build.enough || !by, text: t('Buduj'), onClick: () => change('build', { room: build.room, by }) }),
    );
  }

  // How long till a work under way ends, and who does it.
  const siteCard = (site) => h('p', { class: 'huts-site', text: t('Trwa budowa: {name}. Koniec za {time}. Buduje: {who}.', { name: site.name, time: hoursLeft(site.until, place.now), who: nameOf(site.by) }) });

  // What a hut can build next: a floor, a cellar, or the levels its rooms
  // still have.
  function hutSheet(id) {
    const hut = place.huts.find((one) => one.id === id);
    const builds = place.builds.filter((one) => one.hut === id && one.level === 1);
    openSheet(
      h('h2', { class: 'sheet-title', text: hut.name }),
      place.sites.map(siteCard),
      place.builds.length === 0
        ? place.sites.length === 0 && h('p', { text: t('Na polanie stoi już wszystko, co da się zbudować.') })
        : builds.length > 0
          ? builds.map(buildCard)
          : h('p', { text: hut.floors.length + (hut.cellar ? 1 : 0) >= 4 ? t('Ta chata ma już wszystkie izby. Możesz jeszcze rozbudować każdą z nich: stuknij ją na polanie.') : t('Najpierw postaw jeszcze kilka izb albo rozbuduj te, które już stoją. Potem wykopiesz tu piwnicę.') }),
    );
  }

  // The house's stores: how much there is, how fast it goes and which rooms
  // give it; a supper for everybody; and food from the Spiżarnia, each tap
  // about a day's for everybody.
  function houseSheet() {
    const { house, pantry, portions, supper } = place;
    const days = ({ have, aDay }) => (aDay <= 0 ? null : have < aDay ? t('Nie starczy na cały dzień.') : Math.floor(have / aDay) === 1 ? t('Starczy na jeden dzień.') : t('Starczy na {days} dni.', { days: Math.floor(have / aDay) }));
    const full = house.food.have >= house.food.most;
    const aDay = (good) => Math.min(good.count, Math.max(1, Math.ceil(place.people.length / portions[good.kind])));
    const about = {
      food: t('Każdy zjada jedną porcję na dobę. Bez jedzenia wszyscy pracują o jedną piątą wolniej.'),
      tools: t('Zużywają się w izbach, w których ktoś pracuje. Bez narzędzi wszyscy pracują o jedną piątą wolniej.'),
      medicine: t('Przydadzą się, gdy ktoś zachoruje.'),
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Zapasy domu') }),
      h('div', { class: 'huts-house' }, STORES.map((store) => {
        const givers = roomsNow().filter((room) => room.aim === 'house' && Object.hasOwn(room.aDay.house, store)).map((room) => room.name);
        return h('section', { class: `huts-house-row${house[store].aDay > 0 && house[store].have < house[store].aDay ? ' is-low' : ''}` }, storeArt(store, 48), h('div', {}, h('h3', { class: 'section-title', text: t('{name}: {have} z {most}', { name: storeName(store), have: formatNumber(house[store].have), most: formatNumber(house[store].most) }) }), days(house[store]) && h('p', { text: days(house[store]) }), line(about[store]), line(givers.length > 0 ? t('Pracuje na to: {names}.', { names: givers.join(', ') }) : t('Żadna izba teraz na to nie pracuje.'))));
      })),
      supper && h('section', { class: 'huts-build' }, h('h3', { class: 'section-title', text: t('Kolacja dla wszystkich') }), h('p', { text: supper.ready ? t('Zużyje {count} jedzenia, a jutro nikt nie będzie zmęczony.', { count: supper.food }) : t('W tym tygodniu już była. Następna od poniedziałku.') }), supper.ready && h('button', { type: 'button', class: 'button button--world', disabled: house.food.have < supper.food, text: t('Zróbcie kolację'), onClick: () => change('supper', {}, houseSheet) })),
      h('h3', { class: 'section-title', text: t('Dołóż jedzenie ze Spiżarni') }),
      pantry.length === 0
        ? line(t('W Spiżarni nie masz teraz nic do jedzenia. Plony, ryby i potrawy zdobędziesz w Profesjach.'))
        : [
            full && line(t('Zapas jedzenia jest pełny.')),
            h(
              'div',
              { class: 'huts-pot-goods' },
              pantry.map((good) =>
                h(
                  'button',
                  { type: 'button', class: 'huts-pot-good', disabled: full, 'aria-label': t('Dołóż: {name}, {count} szt.', { name: good.name, count: aDay(good) }), onClick: () => change('feed', { id: good.id, count: aDay(good) }, houseSheet) },
                  rewardGoodArt({ kind: good.kind, id: good.id }, 32),
                  h('span', { class: 'huts-pot-name', text: good.name }),
                  h('span', { class: 'huts-pot-count', text: t('masz {count}', { count: formatNumber(good.count) }) }),
                ),
              ),
            ),
          ],
    );
  }

  // The wagon: how full it is, when it leaves and what it is to bring.
  function wagonSheet() {
    const { wagon } = place;
    const names = { timber: t('Drewno i kamień'), gold: t('Złoto'), gem: t('Klejnot') };
    const givers = roomsNow().filter((room) => room.aim === 'wagon').map((room) => room.name);
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Wóz') }),
      h('p', { text: wagon.load > 0 ? t('Załadowany w {percent}%. Rusza za {time}, w poniedziałek rano.', { percent: Math.round(wagon.load * 100), time: hoursLeft(wagon.leaves, place.now) }) : t('Pusty. W poniedziałek rano rusza, jeśli coś na nim leży.') }),
      line(givers.length > 0 ? t('Pracuje na to: {names}.', { names: givers.join(', ') }) : t('Żadna izba nie pracuje teraz na wóz. Stuknij izbę na polanie i wybierz „Na wóz”.')),
      h('h3', { class: 'section-title', text: t('Z czym ma wrócić') }),
      h(
        'div',
        { class: 'huts-cargo' },
        ['timber', 'gold', 'gem'].map((back) =>
          h('button', { type: 'button', class: `huts-aim huts-aim--row${wagon.back === back ? ' is-on' : ''}`, 'aria-pressed': String(wagon.back === back), onClick: () => wagon.back !== back && change('wagon', { back }, wagonSheet) }, h('strong', { text: names[back] }), wagon.brings[back].length > 0 ? goodsRow(wagon.brings[back]) : h('span', { class: 'huts-aim-gives', text: t('zależy od ładunku') })),
        ),
      ),
      wagon.back === 'gem' && line(t('Po klejnot wóz musi jechać załadowany w {percent}%. Inaczej wróci złoto. Na całe konto przypada jeden klejnot tygodniowo.', { percent: Math.round(wagon.gemFrom * 100) })),
    );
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
    if (!one || Object.keys(one.prospects).length === 0) return;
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
      heading.classList.add('huts-heading');
      fill(container, heading, stores, frame);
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
