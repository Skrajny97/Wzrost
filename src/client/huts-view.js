// The Teren Bractw's own screen (brotherhood-place.js and
// brotherhood-work.js in the engine, src/server/brotherhood-place.js;
// DECISIONS.md, „Bractwa: zarządzanie na co dzień” and „Teren Bractw po
// przejściu autora”): the four huts cut open and everybody in them, drawn by
// huts-draw.js. The author, 25.12.2026, on his phone: „bardzo to
// nieintuicyjne i zbyt rozciągnięte, trzeba przewijać na telefonie i mało
// widać”. So a phone shows the whole glade at once, however much of it is
// built (huts-plan.js), and round it, from the top:
// - the house's stores and the acorns with their names, the magnifier, that
//   takes the same picture closer to be moved under the finger, „Przewiń
//   czas” (huts-time.js) and „Jak to działa?”;
// - what waits now, in one sentence with what a tap does (huts-now.js): over
//   the picture, so it is in sight however high the huts have grown;
// - under the picture the four Bractwa, each under its hut, with the
//   standing the player has with it, and its card behind it (huts-guild.js);
// - and the rest of what waits.
// On a computer the stores stand beside the title and three things that wait
// over the picture.
//
// In the picture a tap on a room gathers what waits over it, or opens its
// window (huts-room.js): what goes on there, whom it works for and who works
// there. A tap on the wagon does the same for the wagon (huts-wagon.js), one
// on a roof opens its Bractwo's card, one on the oak its boughs (huts-oak.js).
// A person held for a moment comes up in the hand and can be carried to
// another room or to bed, the rooms marked by how they would do there. What
// people want of the player stands over their heads, and a tap on them opens
// it: what they say, ask for or would like, a gift, a moment with a choice.
// What has gone wrong is marked in red where it is, with its two ways out,
// and those who would like to live here wait under the oak. The first visit
// has a window of its own (huts-arrival.js), and every window begins with
// what goes on now.
//
// Over the canvas lies a button for each room, unseen, so the place can be
// used with a keyboard and read by a screen reader too.

import { brotherhoodPlaceArt, eventFigure, goldArt, hutsArt, hutsSprite, landArt, placeArt, resourceArt, timePointsArt } from './art.js';
import { showChapter, taleSeals } from './brotherhood-tale.js';
import { screenPixels } from './crest.js';
import { eventPicture } from './event.js';
import { materialIcon } from './craft-table.js';
import { clear, fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { rewardGoodArt } from './goods.js';
import { pushView } from './history.js';
import { HutsPicture } from './huts-draw.js';
import { arrivalSheets } from './huts-arrival.js';
import { fold, guildSheets } from './huts-guild.js';
import { amountOf, counted, hintOf, listed, mattersOf, whenIs, whoIsBack } from './huts-now.js';
import { oakSheets } from './huts-oak.js';
import { ACROSS, NARROW, ROOM, ROW_LEAST, WIDE, WIDE_LEAST, hutsPlan } from './huts-plan.js';
import { roomSheets } from './huts-room.js';
import { timeSheets } from './huts-time.js';
import { wagonSheets } from './huts-wagon.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { troubleAt } from './huts-life.js';
import { motionOn } from './motion.js';
import { dayPart } from './scenes.js';
import { call, state, testModeOn } from './state.js';
import { closeSheet, openSheet, pageHeading, systemPanel, toast } from './ui.js';

const HOUR = 3600000;
// The least time between two frames: the figures' small moves need no more.
// A phone that cannot keep up with it gets fewer: at most a third of its
// time goes to the picture.
const FRAME = 1000 / 20;
const SLOWEST = 1000 / 5;
const STORES = ['food', 'tools', 'medicine'];
// How long a finger rests on a person before they come up in the hand, and
// how far it may slip meanwhile; a mouse carries as soon as it moves.
const HOLD = 260;
const SLIP = 9;
// Near the picture's edge the picture goes along with the hand.
const EDGE = 56;
// The page's narrow board is no wider than this, whatever the screen.
const NARROW_MOST = 540;
// From afar a pixel of the drawings is about half a pixel of the page or
// more, and at most one.
const AFAR = { least: 0.44, most: 1.001 };
// Whether the player looks at the glade from close by, kept on the device.
const NEAR_KEY = 'insight.glade-near';
// The looks the author chooses from (3500-1, 25.12.2026: „teraz aż zbyt
// kompaktowa, coś pomiędzy powinno być”), kept on the device till he has:
// `side`, the four huts in one row a quarter larger, moved sideways by a
// finger; `square`, two and two round the oak in the same size, one under the
// other; none, today's, the whole glade at once.
const LOOK_KEY = 'insight.glade-look';
const LOOKS = {
  side: { kind: 'row', scale: 0.8889, across: 568 },
  square: { kind: 'square', scale: 0.8889 },
};
function lookNow() {
  try {
    const [name, scale, across] = (localStorage.getItem(LOOK_KEY) ?? '').split(':');
    return LOOKS[name] ? { name, ...LOOKS[name], ...(scale && { scale: Number(scale) }), ...(across && { across: Number(across) }) } : null;
  } catch {
    return null;
  }
}
function nearBefore() {
  try {
    return localStorage.getItem(NEAR_KEY) === '1';
  } catch {
    return false;
  }
}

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
const storeArt = (store, size = 32) => hutsSprite(`store-${store}`, size, 'huts-store-art');
const aimName = (aim) => ({ house: t('Dla domu'), you: t('Dla Ciebie'), wagon: t('Na wóz') })[aim];
const tradeText = (trade) =>
  ({
    cooking: t('Dobrze gotuje.'),
    hunting: t('Zna się na łowach.'),
    fishing: t('Łowi ryby.'),
    trading: t('Umie handlować.'),
    brewing: t('Warzy piwo i mikstury.'),
    herbs: t('Zna się na ziołach.'),
    farming: t('Zna się na roli.'),
    forging: t('Kuje żelazo.'),
    digging: t('Kopie w sztolni.'),
  })[trade];
// Where the roads lead, as the game shows it elsewhere.
const ROAD_ART = { forest: landArt('fir-forest'), lake: placeArt('system-pond'), mine: placeArt('system-mine'), tunnel: hutsArt('room-gallery-3') };
// A trade in one word.
const tradeName = (trade) => ({ cooking: t('gotowanie'), hunting: t('łowy'), fishing: t('rybołówstwo'), trading: t('handel'), brewing: t('warzenie'), herbs: t('zielarstwo'), farming: t('uprawa roli'), forging: t('kowalstwo'), digging: t('kopanie') })[trade];
// How somebody took a gift.
const tasteText = (taste) => ({ wished: t('Właśnie o tym dziś myśli.'), loved: t('Bardzo to lubi.'), liked: t('Lubi to.'), other: t('Miły podarunek.'), disliked: t('Tego nie lubi.') })[taste];

// What a room gives, in words.
const gives = (room) =>
  ({
    dish: t('Tu powstają potrawy.'),
    material: t('Tu trafiają materiały ze stworów, a ludzi wyślesz stąd w drogę po drewno, kamień i ryby.'),
    fish: t('Tu wędzą się ryby.'),
    gold: t('Tu przybywa złota.'),
    herb: t('Tu schną zioła.'),
    crop: t('Tu suszą się plony.'),
    potion: t('Tu warzą się mikstury.'),
    part: t('Tu powstają części do Rzemiosła.'),
    mineral: t('Stąd pochodzą kamienie i kruszce.'),
    beds: t('Tu śpią mieszkańcy.'),
    mood: t('Dzięki Browarowi wszyscy mają lepszy nastrój.'),
    storeHours: t('Dzięki Spichlerzowi w izbach mieści się więcej towaru.'),
    cheaper: t('Dzięki Warsztatowi budowa jest tańsza.'),
  })[room.gives] ?? '';

export function mountHuts(container, { title, back }) {
  let place = null;
  let plan = null;
  // How the glade is seen now (measure): the scale, and the columns and rows
  // of the plan in the board.
  let view = null;
  let near = nearBefore();
  // In a look to choose from the magnifier shows the whole glade and takes
  // the look back.
  let look = lookNow();
  let away = false;
  const lookInUse = () => (look && !away && !desktopLayout() && scene.clientWidth < 560 ? look : null);
  let failure = null;
  let gone = false;
  let busy = false;
  let picture = null;
  let raf = 0;
  let last = 0;
  let ending = 0;
  // The part of the picture in the sheet open now, and whether the picture
  // has gone to what went wrong once.
  let staged = null;
  let shown = false;
  let pace = FRAME;
  let cost = 0;
  let late = 0;
  let ticked = 0;
  // Everybody's hearts as the player has last seen them.
  const felt = new Map();
  const canvas = h('canvas', { class: 'huts-canvas', 'aria-hidden': 'true' });
  const over = h('div', { class: 'huts-over' });
  const frame = h('div', { class: 'huts-frame' }, canvas);
  const world = h('div', { class: 'huts-world' }, frame, over);
  const board = h('section', { class: 'huts-board', 'aria-label': title }, world);
  const belt = h('div', { class: 'huts-belt', role: 'group', 'aria-label': t('Zapasy domu') });
  const guilds = h('div', { class: 'huts-guilds', role: 'group', 'aria-label': t('Bractwa') });
  const scene = h('div', { class: 'huts-scene' }, board, guilds);
  const first = h('section', { class: 'huts-now', 'aria-label': t('Co teraz') });
  const rest = h('section', { class: 'huts-rest', 'aria-label': t('Co jeszcze czeka') });
  const trial = h('div', { class: 'test-tools' });
  const heading = pageHeading(title, null, { back });
  heading.classList.add('huts-heading');

  const nameOf = (id) => place.people.find((one) => one.id === id)?.name ?? id;
  const roomsNow = () => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);
  const roomNow = (id) => roomsNow().find((room) => room.id === id);

  async function load() {
    try {
      const answer = await call('GET', '/api/brotherhoods/place');
      if (gone) return;
      ({ place } = answer);
      for (const one of place.people) if (!felt.has(one.id)) felt.set(one.id, one.hearts);
      failure = null;
      // The narrator leaves the word to the first visit's window (narrator.js).
      state.glade = { arrives: place.arrives };
    } catch (error) {
      // What is shown already stays: a phone just woken has no network yet.
      if (gone || place) return;
      failure = error;
    }
    render();
  }

  // The whole glade as large as the screen shows it: always a whole number of
  // the screen's pixels for one of the drawings', the most that fits. Null
  // where even one is too many (a narrow window on a plain monitor).
  function afar(across, room, ratio) {
    const { huts } = place;
    if (desktopLayout() && across >= WIDE * 0.92) {
      const wide = hutsPlan(huts, { kind: 'wide' });
      const most = Math.min(across / WIDE, room / wide.height);
      // Where whole pixels would leave much of the screen empty, the browser
      // brings the picture to its place.
      const px = Math.floor(most * ratio + 0.01);
      return px / ratio >= most * 0.85 ? { plan: wide, scale: px / ratio, px } : { plan: wide, scale: most, px: null };
    }
    let found = null;
    for (let px = Math.floor(ratio * AFAR.most); px >= 1 && px / ratio >= AFAR.least; px -= 1) {
      const wide = Math.floor((across * ratio) / px + 0.02);
      if (wide < ROW_LEAST) continue;
      found = { plan: hutsPlan(huts, { kind: wide >= WIDE_LEAST ? 'wide' : 'row', across: wide, tall: Math.floor((room * ratio) / px) }), scale: px / ratio, px };
      if (found.plan.height * found.scale <= room + 1) break;
    }
    return found;
  }

  // A look to choose from: as large as it is made, as high as its huts, so
  // the page itself goes down along them, and no wider than the screen.
  function looked({ kind, scale: size, across: columns }, across, room, ratio) {
    const px = Math.abs(size * ratio - Math.round(size * ratio)) < 0.02 ? Math.round(size * ratio) : null;
    const scale = px ? px / ratio : size;
    const drawn = hutsPlan(place.huts, { kind, across: columns ?? Math.ceil(across / scale), tall: Math.floor(room / scale) });
    const width = Math.min(across, drawn.width * scale);
    return { plan: drawn, width, height: drawn.height * scale, scale, px, wide: Math.min(drawn.width, Math.ceil(width / scale - 0.01)), high: drawn.height, closer: true, look: true, key: [Math.round(width), scale, drawn.width, drawn.height].join() };
  }

  // The plan, the scale and the part of it in sight that fit the screen now.
  // `closer`: the pixels of the magnifier, null where the glade is close
  // already.
  function measure() {
    const across = scene.clientWidth;
    const ratio = screenPixels();
    // Down to the menu at the foot of a phone, or to the foot of the window,
    // with the four Bractwa under the picture.
    const menu = document.getElementById('nav-main')?.getBoundingClientRect();
    const foot = menu && menu.width > window.innerWidth * 0.9 ? menu.top : window.innerHeight - 10;
    const room = Math.max(170, foot - (board.getBoundingClientRect().top + window.scrollY) - guilds.offsetHeight - 6);
    if (lookInUse()) return looked(look, across, room, ratio);
    const whole = afar(across, room, ratio);
    const closer = whole?.px && whole.scale < 0.95 ? Math.max(Math.ceil(ratio * 0.98), whole.px + 1) : null;
    const narrow = Math.min(across, NARROW_MOST) / NARROW;
    // Under the last huts of the narrow board some ground is left for the
    // chat's round button.
    const fit = whole ?? { plan: hutsPlan(place.huts, { foot: document.querySelector('.with-chat-bubble') ? 52 : 0 }), scale: narrow, px: null };
    const width = fit.plan.width * fit.scale;
    const height = whole ? fit.plan.height * fit.scale : Math.min(fit.plan.height * fit.scale, room);
    const px = near && !look && closer ? closer : fit.px;
    const scale = px ? px / ratio : fit.scale;
    const wide = Math.min(fit.plan.width, Math.ceil(width / scale - 0.01));
    const high = Math.min(fit.plan.height, Math.ceil(height / scale - 0.01));
    return { plan: fit.plan, width, height, scale, px, wide, high, closer, key: [Math.round(width), Math.round(height), scale, fit.plan.width, fit.plan.height].join() };
  }

  async function lay() {
    if (!place || gone || !board.isConnected) return;
    round();
    guilds.hidden = Boolean(lookInUse());
    const middle = view && { x: (board.scrollLeft + board.clientWidth / 2) / view.scale, y: (board.scrollTop + board.clientHeight / 2) / view.scale };
    const before = view?.scale;
    view = measure();
    ({ plan } = view);
    const long = (pixels) => `${Math.ceil(pixels * 64) / 64}px`;
    board.style.width = long(view.width);
    board.style.height = long(view.height);
    world.style.width = long(plan.width * view.scale);
    world.style.height = long(plan.height * view.scale);
    frame.style.width = long(view.wide * view.scale);
    frame.style.height = long(view.high * view.scale);
    // In whole pixels of the screen the canvas is as large as it has pixels,
    // and all of it is brought down at once: given its size in the page's own
    // the browser rounds that, and one row of the drawing somewhere in the
    // middle comes out higher or lower than the others.
    Object.assign(canvas.style, view.px ? { width: `${view.wide * view.px}px`, height: `${view.high * view.px}px`, transform: `scale(${view.scale / view.px})` } : { width: '100%', height: '100%', transform: '' });
    canvas.classList.toggle('huts-canvas--whole', view.px !== null);
    // The finger moves the picture where not all of it is in sight.
    board.classList.toggle('huts-board--moves', moves());
    if (!moves()) board.scrollTo(0, 0);
    board.dataset.plan = plan.kind;
    magnifier();
    rooms();
    besideChat();
    if (middle && before !== view.scale) board.scrollTo(middle.x * view.scale - board.clientWidth / 2, middle.y * view.scale - board.clientHeight / 2);
    picture ??= new HutsPicture(canvas, { goodSrc });
    await picture.show(plan, place, dayPart(), Boolean(state.character?.winterLook));
    if (gone) return;
    // The larger one opens at its middle, with the oak, or where something has
    // gone wrong.
    board.classList.toggle('huts-board--look', Boolean(view.look));
    if (view.look && (!shown || before !== view.scale)) board.scrollLeft = ((place.trouble ? troubleAt(place.trouble, plan).x : plan.width / 2) - view.wide / 2) * view.scale;
    if (!view.look && !shown && place.trouble && view.high < plan.height) board.scrollTop = Math.max(0, (troubleAt(place.trouble, plan).y - view.high * 0.55) * view.scale);
    shown = true;
    draw(performance.now(), true);
    // A work that ends while the page is open shows itself.
    clearTimeout(ending);
    const next = [...place.sites.map((site) => site.until), ...place.people.flatMap((one) => [one.asleep, one.sick, one.busy]), place.wagon.away].filter(Boolean);
    if (next.length > 0) ending = setTimeout(load, Math.min(2 ** 31 - 1, Math.max(1000, Math.min(...next) - place.now + 1500)));
    // What stands above the picture may have moved it since it was measured.
    relay();
  }

  // The four Bractwa make room for the chat's round button where it would
  // stand on the last of them before the page is scrolled.
  function besideChat() {
    const bubble = document.querySelector('.chat-bubble')?.getBoundingClientRect();
    const row = guilds.getBoundingClientRect();
    const [top, bottom] = [row.top + window.scrollY, row.bottom + window.scrollY];
    guilds.classList.toggle('huts-guilds--beside', Boolean(bubble?.width) && bubble.right > window.innerWidth - 60 && row.right > bubble.left && bubble.top < bottom - 12 && bubble.bottom > top);
  }

  // What stands under the eye of the clock now, as the picture draws it.
  const moment = () => (motionOn() ? performance.now() / 1000 : 1);
  // Whether the people are too small to be meant by a tap.
  const isFar = () => view.scale < 0.95;

  // A point of the screen in the plan's own pixels.
  function pointOf(event) {
    const box = board.getBoundingClientRect();
    return { x: (event.clientX - box.left - board.clientLeft + board.scrollLeft) / view.scale, y: (event.clientY - box.top - board.clientTop + board.scrollTop) / view.scale };
  }

  // A Bractwo's name on its roof, with its seal, and a dot while something of
  // its own waits.
  function roofName(hut) {
    const { guild, wrong, waits } = guildNow(hut);
    return h('span', { class: `huts-plate huts-roof-name${wrong ? ' is-wrong' : waits ? ' is-waiting' : ''}`, 'aria-hidden': 'true' }, hutsSprite(`seal-${hut.id}`, 20), guild.short);
  }
  const plate = (text, gold = false) => h('span', { class: `huts-plate${gold ? ' is-gold' : ''}`, 'aria-hidden': 'true', text });

  // The unseen buttons over the roofs, for the Bractwo's card, over the wagon,
  // the oak and the signpost with their names, and over the rooms. The oak's
  // name hangs over the heads of whoever stands under it, and is away on a
  // feast's evening, when everybody sits there.
  function rooms() {
    const focused = document.activeElement?.dataset?.room;
    const at = (x, y, width, height) => ({ left: `${(x / plan.width) * 100}%`, top: `${(y / plan.height) * 100}%`, width: `${(width / plan.width) * 100}%`, height: `${(height / plan.height) * 100}%` });
    const { wagon, mare, oak, signpost } = plan;
    const cart = { x: Math.min(wagon.x, mare.x) - 4, y: Math.min(wagon.y - 68, mare.y - 42) };
    const { left } = place.oak;
    fill(
      over,
      h('button', { type: 'button', class: 'huts-room', tabindex: '-1', 'aria-hidden': 'true', style: at(plan.middle - 140, plan.stand - 60, 280, 66), onClick: (event) => { const point = pointOf(event); const who = !carriedJustNow && picture?.under(point.x, point.y, moment(), isFar() ? { reach: 20, asking: true } : {}); if (who) personTapped(who); else if (isFar() && !carriedJustNow) oakSheet(); } }),
      h('button', { type: 'button', class: 'huts-room', 'data-oak': '', 'data-guide': 'bractwa-dab', 'aria-label': [t('Dąb Bractw'), left > 0 && counted(left, 'Czeka na nim żołądź.', 'Czekają na nim {count} żołędzie.', 'Czeka na nim {count} żołędzi.'), place.feast?.in === 0 && t('Dziś: {name}', { name: place.feast.name })].filter(Boolean).join('. '), style: at(oak.x + 14, Math.max(0, oak.y), 132, Math.min(plan.kind === 'row' ? 66 : 88, plan.stand - Math.max(0, oak.y))), onClick: () => !carriedJustNow && oakSheet() }, !place.evening && plate(left > 0 ? counted(left, '{count} żołądź', '{count} żołędzie', '{count} żołędzi') : t('Dąb'), left > 0)),
      h('button', { type: 'button', class: 'huts-room', 'data-wagon': '', 'aria-label': place.wagon.ready ? t('Wóz. Do zebrania: {goods}', { goods: goodsText(place.wagon.ready) }) : place.wagon.away ? t('Wóz w drodze') : t('Wóz'), style: at(cart.x, cart.y, Math.max(wagon.x + 76, mare.x + 60) - cart.x, Math.max(wagon.y, mare.y) + 4 - cart.y), onClick: () => !carriedJustNow && wagonTapped() }, plate(place.wagon.away ? t('Wóz w drodze') : t('Wóz'), Boolean(place.wagon.ready))),
      h('button', { type: 'button', class: 'huts-room', 'data-signpost': '', 'aria-label': place.roads.ready ? t('Drogowskaz. Ktoś wrócił z drogi.') : t('Drogowskaz'), style: at(signpost.x - 14, signpost.y - 48, 56, 54), onClick: () => !carriedJustNow && signpostTapped() }, plate(t('Drogi'), Boolean(place.roads.ready))),
      plan.huts.map((hut) => { const { name, brotherhood } = place.huts.find((one) => one.id === hut.id); return h('button', { type: 'button', class: 'huts-room', 'data-hut-roof': hut.id, 'aria-label': name, style: at(hut.x, hut.roof.y, ROOM.width, 66), onClick: () => !carriedJustNow && guildSheet(brotherhood) }, view.look && roofName(place.huts.find((one) => one.id === hut.id))); }),
      plan.huts.filter((hut) => plan.terraces.length > 0 && !hut.rooms.some((room) => room.floor < 0) && place.builds.some((one) => one.hut === hut.id && one.at === 'cellar')).map((hut) => h('button', { type: 'button', class: 'huts-room', tabindex: '-1', 'aria-hidden': 'true', style: at(hut.x, hut.base + 18, ROOM.width, ROOM.height), onClick: () => !carriedJustNow && guildSheet(place.huts.find((one) => one.id === hut.id).brotherhood) })),
      place.trouble && !place.trouble.room && !place.trouble.person && h('button', { type: 'button', class: 'huts-room', 'data-trouble': place.trouble.id, 'aria-label': place.trouble.says, style: at(troubleAt(place.trouble, plan).x - 34, troubleAt(place.trouble, plan).top - 26, 68, troubleAt(place.trouble, plan).y - troubleAt(place.trouble, plan).top + 32), onClick: () => !carriedJustNow && troubleSheet() }),
      plan.rooms.map((room) => {
        const { view: here } = room;
        const people = here.people.map(nameOf).join(', ');
        const label = [t('{name}, poziom {level}', { name: here.name, level: here.level }), place.trouble?.room === room.id && place.trouble.says, here.aim && aimName(here.aim), people, here.ready && t('Do zebrania: {good}', { good: here.ready.name ?? t('Złoto') })].filter(Boolean).join('. ');
        return h('button', {
          type: 'button',
          class: 'huts-room',
          'data-room': room.id,
          'data-guide': `bractwa-${room.id}`,
          'aria-label': label,
          style: at(room.x + room.side, room.y, ROOM.width - room.side * 2, ROOM.height),
          onClick: (event) => tapped(room, event),
        });
      }),
    );
    if (focused) over.querySelector(`[data-room="${focused}"]`)?.focus({ preventScroll: true });
  }

  // Everything round the picture: what waits, the stores, the four Bractwa.
  function round() {
    const waiting = mattersOf(place, state.content.resources);
    // With little that waits, what comes next is the last of those shown: on
    // a phone one over the picture and two under it, on a computer as many
    // over it as there is room for.
    const wide = desktopLayout();
    const most = !wide ? 3 : container.clientWidth >= 1000 ? 3 : 2;
    const some = waiting.length < most ? [...waiting, hintOf(place, state.content.resources)] : waiting.slice(0, most);
    const over = wide ? most : 1;
    const more = waiting.length > most && h('button', { type: 'button', class: 'quiet-button huts-more', text: t('Pokaż wszystko ({count})', { count: waiting.length }), onClick: () => openSheet(h('h2', { class: 'sheet-title', text: t('Co na Ciebie czeka') }), h('div', { class: 'huts-lines' }, waiting.map(matterLine))) });
    fill(first, h('span', { class: 'huts-now-title', 'aria-hidden': 'true', text: t('Co teraz') }), some.slice(0, over).map(matterLine), wide && more);
    fill(rest, some.slice(over).map(matterLine), !wide && more);
    rest.hidden = wide || some.length <= over;
    stores();
    looksToTry();
    fill(guilds, ACROSS.map((id) => guildSquare(place.huts.find((hut) => hut.id === id))));
  }

  // In the test mode the looks to choose from can be tried on the spot.
  function looksToTry() {
    trial.hidden = !state.user?.testMode || !testModeOn() || desktopLayout();
    const take = (name) => {
      try {
        if (name) localStorage.setItem(LOOK_KEY, name);
        else localStorage.removeItem(LOOK_KEY);
      } catch {
        // Tried for as long as the page is open.
      }
      look = name ? { name, ...LOOKS[name] } : null;
      [away, shown] = [false, false];
      lay();
      window.scrollTo(0, 0);
    };
    fill(trial, h('p', { class: 'test-tools-text', text: t('Tryb testowy: wypróbuj inny widok polany.') }), [[null, t('Dzisiejszy')], ['side', t('Rząd chat')], ['square', t('Wokół dębu')]].map(([name, text]) => h('button', { type: 'button', class: 'quiet-button', 'aria-pressed': String((look?.name ?? null) === name), text, onClick: () => take(name) })));
  }

  // What a tap on a line of „Co teraz” does.
  const DOES = {
    trouble: () => troubleSheet(),
    gather: (what) => (closeSheet(), gather(what)),
    guild: (id) => guildSheet(id),
    oak: () => oakSheet(),
    feast: () => feastSheet(),
    person: (id) => personTapped(id),
    guests: () => guestSheet(),
    room: (id) => roomSheet(id),
    time: () => timeSheet(),
    house: () => houseSheet(),
    camp: () => {
      closeSheet();
      location.hash = '#/oboz';
    },
  };

  // A line: a picture, a sentence and what a tap does.
  function matterLine({ id, tone, pic, text, act, go }) {
    const [does, ...of] = go;
    const art = pic.folk ? bust(pic.folk) : pic.good ? goodArt(pic.good) : pic.seal ? seal(place.huts.find((hut) => hut.brotherhood === pic.seal).id) : pic.huts ? hutsSprite(pic.huts, 32) : icon(pic.sign === 'hammer' ? 'hammer' : 'bell', { size: 24 });
    return h('button', { type: 'button', class: `huts-line huts-line--${tone}`, 'data-matter': id, onClick: () => DOES[does](...of) }, h('span', { class: `huts-line-art${pic.folk ? ' huts-line-art--folk' : ''}`, 'aria-hidden': 'true' }, pic.sign === 'alarm' ? h('span', { class: 'huts-alarm', text: '!' }) : art), h('span', { class: 'huts-line-text', text }), h('span', { class: 'huts-line-act', text: act }), icon('chevron', { size: 18, className: 'huts-line-chevron' }));
  }

  // The house's stores and the acorns, each with its name and red where there
  // is less than a day's worth, and three things to do with the whole glade.
  function stores() {
    const names = { food: t('jedzenie'), tools: t('narzędzia'), medicine: t('leki') };
    const { left } = place.oak;
    fill(
      belt,
      STORES.map((store) => {
        const { have, aDay } = place.house[store];
        return h('button', { type: 'button', class: `huts-store${aDay > 0 && have < aDay ? ' is-low' : ''}`, 'data-store': store, 'aria-label': `${storeName(store)}: ${have}`, onClick: () => houseSheet() }, storeArt(store), h('strong', { text: formatNumber(have) }), h('small', { text: names[store] }));
      }),
      h('button', { type: 'button', class: `huts-store${left > 0 ? ' is-gold' : ''}`, 'data-store': 'acorns', 'aria-label': `${t('Żołędzie')}: ${left}`, onClick: () => oakSheet() }, hutsSprite('oak-acorn', 32, 'huts-store-art'), h('strong', { text: formatNumber(left) }), h('small', { text: t('żołędzie') })),
      h('span', { class: 'huts-belt-gap' }),
      glass,
      h('button', { type: 'button', class: 'huts-tool', 'data-tool': 'time', 'aria-label': t('Przewiń czas'), onClick: () => timeSheet() }, h('span', { class: 'huts-tool-art' }, timePointsArt(24)), h('small', { text: t('przewiń') })),
      h('button', { type: 'button', class: 'huts-tool', 'data-tool': 'help', 'aria-label': t('Jak to działa?'), onClick: () => rulesSheet() }, h('span', { class: 'huts-tool-art' }, icon('help', { size: 24 })), h('small', { text: t('pomoc') })),
    );
  }
  // The magnifier: the same picture closer, or whole again.
  const glass = h('button', { type: 'button', class: 'huts-tool', 'data-tool': 'near', hidden: true, onClick: () => nearer(look ? away : !near) });
  function magnifier() {
    const close = view.look || (!look && near);
    glass.hidden = !view.closer && !(look && away);
    glass.setAttribute('aria-pressed', String(close));
    glass.setAttribute('aria-label', close ? t('Oddal polanę') : t('Przybliż polanę'));
    fill(glass, h('span', { class: 'huts-tool-art' }, icon('search', { size: 24 })), h('small', { text: close ? t('oddal') : t('przybliż') }));
  }
  function nearer(on) {
    if (look) {
      away = !on;
      lay();
      return;
    }
    near = on;
    try {
      localStorage.setItem(NEAR_KEY, on ? '1' : '0');
    } catch {
      // Kept while the page is open.
    }
    lay();
  }

  const seal = (hutId) => hutsSprite(`seal-${hutId}`, 40, 'huts-seal');

  // A Bractwo's square under its hut: its seal, its name and the player's
  // standing with it, with a dot while something of its own waits: a reward,
  // an acorn, a building there is everything for, or a way to choose.
  function guildNow(hut) {
    const guild = place.guilds.find((one) => one.id === hut.brotherhood);
    const inside = [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])];
    const wrong = Boolean(place.trouble) && inside.some((room) => room.id === place.trouble.room);
    const waits = guild.reward || place.oak.of[guild.id] > 0 || hut.ways.length > 0 || (place.builders.length > 0 && place.builds.some((build) => build.hut === hut.id && build.enough));
    return { guild, wrong, waits };
  }
  function guildSquare(hut) {
    const { guild, wrong, waits } = guildNow(hut);
    return h('button', { type: 'button', class: `huts-guild${wrong ? ' is-wrong' : waits ? ' is-waiting' : ''}`, 'data-guild': guild.id, 'aria-label': `${guild.name}: ${guild.standing.name}${wrong || waits ? `, ${t('coś czeka')}` : ''}`, onClick: () => guildSheet(guild.id) }, h('span', { class: 'huts-guild-seal' }, seal(hut.id)), h('span', { class: 'huts-guild-words' }, h('strong', { text: guild.short }), h('small', { text: guild.standing.name })));
  }

  // The acorns ripened just now and not told yet.
  let ripe = 0;
  const ripeSays = (count) => counted(count, 'Na dębie dojrzał nowy żołądź.', 'Na dębie dojrzały {count} nowe żołędzie.', 'Na dębie dojrzało {count} nowych żołędzi.');
  function ripeCard() {
    if (ripe === 0) return null;
    const text = ripeSays(ripe);
    ripe = 0;
    return h('section', { class: 'huts-build huts-ask huts-ripe' }, hutsSprite('oak-acorn', 32), h('p', { text }), h('button', { type: 'button', class: 'quiet-button', text: t('Do dębu'), onClick: () => oakSheet() }));
  }

  // The place after something has been asked of the server; the sheet open
  // is drawn anew by `then`, or closed. Null where it was refused. `what`:
  // something done on the glade, or a whole address.
  async function change(what, body, then = closeSheet) {
    if (busy) return null;
    busy = true;
    try {
      const answer = await call('POST', what.startsWith('/') ? what : `/api/brotherhoods/place/${what}`, body);
      if (gone) return null;
      if (answer.character) state.character = answer.character;
      // Whatever it was, an acorn it has brought is said at once: in the window
      // that opens now (ripeCard), or in the game's message where none does.
      const acorns = what.includes('skip') ? 0 : answer.place.oak.left - place.oak.left;
      if (acorns > 0) ripe += acorns;
      ({ place } = answer);
      await lay();
      then?.();
      if (ripe > 0) {
        setTimeout(() => {
          if (ripe === 0 || document.querySelector('.tale-show')) return;
          toast(ripeSays(ripe));
          ripe = 0;
        }, 900);
      }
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
    // Where something has gone wrong, that comes first.
    if (place.trouble && (place.trouble.room === room.id || room.view.asleep.includes(place.trouble.person))) return troubleSheet();
    // From afar a tap means the room, but for whoever has something for the
    // player; from close by one low in the room, on somebody standing there,
    // is for them.
    const point = event?.detail > 0 ? pointOf(event) : null;
    const who = point && (isFar() ? picture?.under(point.x, point.y, moment(), { reach: 16, asking: true }) : !room.view.ready || point.y > room.y + ROOM.height * 0.48 ? picture?.under(point.x, point.y, moment()) : null);
    if (who) return personTapped(who);
    return room.view.ready ? gather(room.id) : roomSheet(room.id);
  }
  const { oakSheet, feastSheet } = oakSheets({ now: () => place, change, nameOf, face: (id) => face(id), facesRow: (...of) => facesRow(...of), storeArt, stage: (...of) => stage(...of), says: (text) => says(text), goodsRow: (goods) => goodsRow(goods), ripeCard: () => ripeCard(), go: ([does, ...of]) => DOES[does](...of) });
  const { timeSheet } = timeSheets({ now: () => place, change, around: (...of) => around(...of) });
  const { arrive, stop: stopArrival } = arrivalSheets({ now: () => place, seen: () => change('arrive', {}, null) });
  const { roomSheet } = roomSheets({
    now: () => place,
    roomNow: (id) => roomNow(id),
    change,
    nameOf,
    personNow: (id) => personNow(id),
    personTapped: (id) => personTapped(id),
    bust: (id) => bust(id),
    goodArt,
    goodName: (good) => goodName(good),
    gives,
    outlook: (look) => outlook(look),
    buildCard: (...of) => buildCard(...of),
    siteCard: (site) => siteCard(site),
    careCard: (room) => careCard(room),
  });
  const { wagonSheet } = wagonSheets({ now: () => place, change, personNow: (id) => personNow(id), facesRow: (...of) => facesRow(...of), goodArt });
  const { guildSheet } = guildSheets({
    now: () => place,
    standings: (rows) => {
      place = { ...place, guilds: rows };
      lay();
    },
    hearts: (id) => hearts(id),
    personTapped: (id) => personTapped(id),
    roomSheet: (id) => roomSheet(id),
    buildCard: (...of) => buildCard(...of),
    siteCard: (site) => siteCard(site),
    wayChoice: (hut) => wayChoice(hut),
    waySign: (...of) => waySign(...of),
    oakSheet: () => oakSheet(),
  });
  const signpostTapped = () => (place.roads.ready ? gather('roads') : roadSheet());
  const wagonTapped = () => (place.wagon.ready ? gather('wagon') : wagonSheet());

  // „Jak to działa?”: the glade at a glance, each part with its picture, its
  // name and a sentence, as the Najazdy have it.
  function rulesSheet() {
    const pictures = { rooms: () => hutsSprite('sign-house', 32), people: () => bust('stronislawa'), stores: () => storeArt('food'), wagon: () => hutsSprite('sign-wagon', 32), oak: () => hutsSprite('oak-acorn', 32), standing: () => seal('hunters') };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Jak to działa?') }),
      h('ul', { class: 'rift-rules huts-rules' }, state.content.brotherhoodsGlade.rules.map((rule) => h('li', {}, h('span', { class: 'rift-rule-art', 'aria-hidden': 'true' }, pictures[rule.id]?.()), h('div', {}, h('strong', { text: rule.title }), h('p', { text: rule.text }))))),
    );
  }

  // The larger row goes sideways to what has just been done on it.
  function glide(id) {
    const room = plan.rooms.find((one) => one.id === id);
    if (!view.look || !room || view.wide >= plan.width) return;
    const [from, to] = [board.scrollLeft / view.scale, board.scrollLeft / view.scale + view.wide];
    if (room.x < from || room.x + ROOM.width > to) board.scrollTo({ left: (room.x + ROOM.width / 2 - view.wide / 2) * view.scale, behavior: motionOn() ? 'smooth' : 'auto' });
  }

  // „Zbierz”: a room's goods, the wagon's, or everything (null).
  async function gather(id) {
    const from = new Map([...roomsNow().filter((room) => room.ready).map((room) => [room.id, goodSrc(room.ready)]), ...(place.wagon.ready ? [['wagon', goodSrc(place.wagon.ready[0])]] : []), ...(place.roads.ready ? [['roads', place.roads.ready.kind === 'store' ? hutsArt(`store-${place.roads.ready.key}`) : goodSrc(place.roads.ready)]] : [])]);
    const answer = await change('gather', id ? { room: id } : { all: true }, null);
    if (!answer) return;
    if (answer.gathered.length > 0) glide(answer.gathered[0].room);
    const seen = {};
    for (const good of answer.gathered) {
      const line = seen[good.room] ?? 0;
      if (line === 0) picture.take(good.room, from.get(good.room), performance.now() / 1000);
      plus(good, line);
      seen[good.room] = line + 1;
    }
    if (answer.roads.length > 0) returnSheet(answer.roads);
  }

  // „+5” over the room, going up; a second good of the same room under it.
  function plus(good, line) {
    const room = plan.rooms.find((one) => one.id === good.room);
    const [x, y] = room ? [room.x + ROOM.width / 2 + 22, room.y + 24] : good.room === 'roads' ? [plan.signpost.x + 40, plan.signpost.y - 60] : [plan.wagon.x + 34, plan.wagon.y - 84];
    const mark = h('span', { class: 'huts-plus', role: 'status', style: { left: `${(x / plan.width) * 100}%`, top: `${(Math.max(8, y + line * 13) / plan.height) * 100}%` }, text: `+${formatNumber(good.count)}` });
    world.append(mark);
    setTimeout(() => mark.remove(), motionOn() ? 1100 : 1600);
  }

  const goodName = (good) => good.name ?? t('Złoto');
  const goodsText = (goods) => goods.map((good) => `${goodName(good)} ${formatNumber(good.count)}`).join(', ');
  const goodsRow = (goods) => h('div', { class: 'huts-goods' }, goods.map((good) => h('span', { class: 'huts-good' }, good.kind === 'resource' ? resourceArt(good.key, 24) : goodArt(good), h('span', { text: formatNumber(good.count) }))));
  const line = (text) => h('p', { class: 'muted', text });

  // A room in somebody's care, or who could take it.
  function careCard(room) {
    if (room.care) return h('section', { class: 'huts-build huts-care' }, face(room.care), h('div', {}, h('h3', { class: 'section-title', text: t('Pod opieką: {name}', { name: nameOf(room.care) }) }), line(t('Zmęczeni od razu idą stąd spać, a gdy w domu kończą się zapasy, izba pracuje dla domu.')), h('button', { type: 'button', class: 'quiet-button', text: t('Zakończ opiekę'), onClick: () => change('care', { room: room.id, person: null }, () => roomSheet(room.id)) })));
    return room.carers?.length > 0 && fold(t('Oddaj izbę pod opiekę'), false, h('p', { text: t('Ktoś, kto ma dziesięć serc, może zająć się tą izbą za Ciebie. Dopilnuje, żeby zmęczeni szli spać, a w domu nie zabrakło zapasów.') }), room.carers.map((id) => h('button', { type: 'button', class: 'button button--world', text: t('Oddaj pod opiekę: {name}', { name: nameOf(id) }), onClick: () => inCare(room.id, id) })));
  }

  async function inCare(room, person) {
    const answer = await change('care', { room, person }, null);
    if (answer) personSheet(person, answer.care.text);
  }

  // How somebody would do in a room, in words.
  const outlook = ({ own, friend, quarrel, leaves, bed, afraid }) =>
    bed
      ? t('Pośpi do jutra i wstanie z nowymi siłami.')
      : [
          own ? t('Zna się na tej pracy.') : afraid ? t('Boi się ognia, więc będzie pracować o połowę wolniej.') : t('Poradzi sobie, ale wolniej.'),
          friend && t('Lubi pracować obok {of}.', { of: personNow(friend).of }),
          quarrel && t('Nie lubi pracować obok {of}.', { of: personNow(quarrel).of }),
          leaves && t('Zajmie miejsce {of}.', { of: personNow(leaves).of }),
        ].filter(Boolean).join(' ');

  const personNow = (id) => place.people.find((one) => one.id === id);

  // A part of the picture in a sheet, alive while the sheet is open: a room,
  // or what is under the oak; for a moment with `alone` only they stand in
  // it, at a spot of the glade when it is outside, and it may be dark. With
  // `table` everybody at the feast under the oak.
  function stage(roomId, { alone = null, glade = null, dark = 0, cold = false, table = false } = {}) {
    const room = plan.rooms.find((one) => one.id === roomId);
    const at = place.trouble && !room && !alone ? troubleAt(place.trouble, plan) : null;
    const wide = table ? 208 : 160;
    const tall = room ? ROOM.height + 4 : table ? 112 : 96;
    const [spot, floor] = room ? [room.x + 70, room.y + ROOM.height - 5] : { mare: [plan.mare.x - 14, plan.mare.y], well: [plan.well.x + 48, plan.well.y + 4], path: [plan.path.x + 4, plan.path.y] }[glade] ?? [at?.x ?? plan.oak.x + (table ? 80 : 40), at?.y ?? (table ? plan.table + 6 : plan.stand)];
    const middle = room ? room.x + ROOM.width / 2 : glade === 'mare' ? spot + 24 : glade === 'well' ? spot - 10 : spot;
    const box = { x: Math.round(Math.max(0, Math.min(plan.width - wide, middle - wide / 2))), y: Math.round(room ? room.y - 1 : Math.max(0, floor - tall + 14)), wide, tall, dark, cold, table, walls: room && [room.x + room.side - 2, room.x + ROOM.width - room.side + 2], cast: alone && [{ id: alone, seed: 3, still: true, inside: Boolean(room), spot, floor }] };
    const part = h('canvas', { class: 'huts-stage', width: wide * 4, height: tall * 4, 'aria-hidden': 'true' });
    picture.stage(part, box, moment());
    staged = { part, box };
    return part;
  }
  // The living glade round its oak in another light than now (huts-draw.js,
  // `stage`), for a look of „Przewiń czas” (3500-5), and `low` as a strip;
  // `turn` takes the next light.
  function around(light, low = false) {
    const [wide, tall] = low ? [264, 156] : [264, 264];
    const box = { x: Math.round(plan.oak.x + 80 - wide / 2), y: Math.max(0, Math.round(plan.oak.y - (low ? 12 : 34))), wide, tall, light };
    const part = h('canvas', { class: 'huts-stage', width: wide * 4, height: tall * 4, 'aria-hidden': 'true' });
    picture.stage(part, box, moment());
    staged = { part, box };
    return { part, turn: (next) => (box.light = next) };
  }

  const says = (text) => h('blockquote', { class: 'huts-says', text });
  // Somebody's hearts, the next one as full as it is; what has been done for
  // them since the player last saw them fills it before the player's eyes.
  function hearts(id) {
    const { hearts: now } = personNow(id);
    const before = Math.min(now, felt.get(id) ?? now);
    felt.set(id, now);
    const share = (count, at) => `${Math.round(Math.max(0, Math.min(1, count - at)) * 100)}%`;
    const row = Array.from({ length: 10 }, (_, at) => h('span', {}, icon('heart', { size: 18 }), h('span', { class: 'huts-heart-full' }, icon('heart', { size: 18 }))));
    row.forEach((heart, at) => heart.style.setProperty('--full', share(before, at)));
    if (now > before) setTimeout(() => row.forEach((heart, at) => { heart.style.setProperty('--full', share(now, at)); heart.classList.toggle('is-growing', now > at && before < at + 1); }), 250);
    return h('span', { class: 'huts-hearts', role: 'img', 'aria-label': t('Serca: {count} z 10', { count: Math.floor(now) }) }, row);
  }
  const face = (id) => hutsSprite(`folk-${id}`);
  // Somebody's head and shoulders in a list: the figure twice as large, its
  // upper part in sight.
  function bust(id) {
    const image = face(id);
    const grow = () => (image.style.height = `${image.naturalHeight * 2}px`);
    if (image.complete && image.naturalHeight > 0) grow();
    else image.addEventListener('load', grow, { once: true });
    return image;
  }
  const faces = (ids) => h('span', { class: 'huts-faces' }, ids.map(face));
  // Any herb, dish or stone, as the first of its kind.
  const ANY = { herb: { kind: 'herb', key: 'comfrey' }, dish: { kind: 'dish', key: 'pea-soup' }, mineral: { kind: 'mineral', key: 'quartz' } };
  const costName = (cost) => (cost.kind === 'store' ? storeName(cost.key) : cost.kind === 'any' ? { herb: t('Dowolne zioła'), dish: t('Dowolna potrawa'), mineral: t('Dowolny kamień') }[cost.key] : cost.kind === 'gold' ? t('Złoto') : cost.name);
  const costArt = (cost) => (cost.kind === 'store' ? storeArt(cost.key) : cost.kind === 'resource' ? resourceArt(cost.key, 32) : goodArt(cost.kind === 'any' ? ANY[cost.key] : cost));
  // What something takes: how much of each, and how much of it there is or
  // still has to come.
  const costList = (costs) =>
    costs.length > 0 &&
    h(
      'ul',
      { class: 'huts-costs' },
      costs.map((cost) => {
        const lacks = cost.count - cost.held;
        return h('li', { class: lacks > 0 ? 'is-short' : '' }, costArt(cost), h('span', { class: 'huts-cost-name', text: `${costName(cost)}: ${formatNumber(cost.count)}` }), h('span', { class: 'huts-cost-count', text: lacks > 0 ? t('brakuje {count}', { count: formatNumber(lacks) }) : t('masz {count}', { count: formatNumber(cost.held) }) }));
      }),
    );

  // A tap on somebody, or on what has gone wrong on the glade: whatever
  // stands over their head first.
  async function personTapped(id) {
    if (id === 'trouble') return troubleSheet();
    if (place.guests.some((guest) => guest.id === id)) return guestSheet();
    const one = personNow(id);
    if (!one) return undefined;
    if (place.trouble?.person === id) return troubleSheet();
    if (one.taught) return taught(id);
    if (one.ask?.done) return thanked(id);
    if (one.scene) return sceneSheet(id);
    if (one.dots && !one.ask) {
      const answer = await change('talk', { person: id }, null);
      return answer && personSheet(id, answer.said.text);
    }
    return personSheet(id);
  }

  // A master tells that somebody knows the trade now.
  async function taught(id) {
    const answer = await change('teach', { master: id }, null);
    if (answer) personSheet(id, answer.taught.text, h('p', { class: 'huts-asks huts-wish' }, face(answer.taught.person), h('span', { text: t('{name} zna teraz dwa fachy: {trades}.', { name: nameOf(answer.taught.person), trades: listed(personNow(answer.taught.person).trades.map(tradeName)) }) })));
  }

  const daysLeft = (days) => counted(days, 'został {count} dzień pracy', 'zostały {count} dni pracy', 'zostało {count} dni pracy');

  // Learning beside a master: who learns now and for how long yet, or who
  // could begin.
  function schoolCard(one) {
    const trade = tradeName(one.teachesTrade);
    if (one.teaches) {
      const pupil = personNow(one.teaches);
      return h('section', { class: 'huts-build huts-care' }, face(one.teaches), h('div', {}, h('h3', { class: 'section-title', text: t('Uczy się tu {name}', { name: pupil.name }) }), h('p', { text: t('Fach: {trade}. Do końca nauki {left}.', { trade, left: daysLeft(pupil.learns.left) }) }), !one.teachesNow && line(t('Teraz nauka stoi, bo mistrz i uczeń muszą pracować razem w tej izbie.'))));
    }
    if (one.pupils.length === 0) return null;
    let who = one.pupils[0];
    const row = h('div', { class: 'huts-builders' });
    const show = () => fill(row, one.pupils.map((id) => h('button', { type: 'button', class: `huts-builder${id === who ? ' is-on' : ''}`, 'aria-pressed': String(id === who), 'aria-label': nameOf(id), title: nameOf(id), onClick: () => { who = id; show(); } }, face(id))));
    show();
    return fold(t('Nauka fachu: {trade}', { trade }), false, h('p', { text: t('Kto przepracuje obok mistrza trzydzieści dni, będzie znać dwa fachy. Mistrz pracuje w tym czasie o połowę wolniej.') }), row, h('button', { type: 'button', class: 'button button--world', text: t('Zacznij naukę'), onClick: () => learn(one.id, who) }));
  }

  // A master's tale: its seven seals, the next one broken once their hearts
  // are there, one a day; a broken one reads its chapter again.
  function taleCard({ id, name, hut, tale }) {
    const { brotherhood } = place.huts.find((one) => one.id === hut);
    const master = { id, name, brotherhood: { id: brotherhood }, done: tale.done, chapters: tale.of, chapter: tale.hearts !== null && { index: tale.done, scene: tale.opened, ready: tale.ready } };
    const next = tale.ready
      ? h('button', { type: 'button', class: 'button button--world', text: t('Posłuchaj'), onClick: () => hear(master) })
      : line(
          tale.hearts === null
            ? t('Opowieść skończona. Stuknij pieczęć, żeby przeczytać rozdział jeszcze raz.')
            : !tale.opened
              ? tale.hearts === 1
                ? t('Pierwszy rozdział usłyszysz, gdy zdobędziesz pierwsze serce.')
                : t('Następny rozdział usłyszysz przy {count} sercach.', { count: tale.hearts })
              : personNow(id).busy
                ? t('{name} opowie Ci dalej po powrocie.', { name })
                : t('Na dziś to koniec. Następny rozdział usłyszysz jutro.'),
        );
    return h('section', { class: `huts-build huts-tale tale--${brotherhood}` }, h('h3', { class: 'section-title', text: t('Opowieść') }), taleSeals(master, { read: (chapter) => hear(master, chapter), claim: () => hear(master) }), next);
  }

  // The Księga Bractw in the master's window: the events of the brotherhood
  // met on explorations, each a line that opens on its picture, what
  // happened, what the player chose and what came of it.
  function bookCard({ book }) {
    if (book.pages.length === 0) return fold(t('Księga Bractw'), false, line(t('Tu zapiszą się zdarzenia z Twoich wypraw związane z tym Bractwem.')));
    const page = (one) => {
      const opened = h('div', { class: 'huts-book-page' });
      return h(
        'details',
        // The picture comes with the first look, as a page may hold six.
        { class: 'huts-book-meeting', onToggle: (event) => event.currentTarget.open && !opened.firstChild && opened.append(eventPicture(one) ?? '', h('p', { class: 'huts-book-text', text: one.text }), h('p', { class: 'huts-book-choice' }, h('span', { text: t('Twój wybór:') }), ` ${one.choice}`), h('p', { class: 'huts-book-outcome', text: one.outcome })) },
        h('summary', {}, h('span', { class: 'huts-book-art', 'aria-hidden': 'true' }, eventFigure(one.art)), h('span', { class: 'huts-book-title', text: one.title }), icon('chevron', { size: 18, className: 'huts-book-chevron' })),
        opened,
      );
    };
    return fold(t('Księga Bractw: {count} z {of} zdarzeń', { count: book.pages.length, of: book.of }), false, h('div', { class: 'huts-book-pages' }, book.pages.map(page)));
  }

  async function hear(master, chapter) {
    const answer = await change('tale', { person: master.id, chapter }, null);
    if (!answer) return;
    closeSheet();
    await showChapter(master, answer.told, { claim: chapter === undefined });
    if (!gone) personSheet(master.id);
  }

  async function learn(master, person) {
    const answer = await change('teach', { master, person }, null);
    if (answer) personSheet(master, answer.learns.text);
  }

  // What somebody asked for is done: their thanks, and what their hearts are
  // now.
  async function thanked(id) {
    const answer = await change('ask', { person: id }, null);
    if (!answer) return;
    if (!answer.met.thanks) {
      closeSheet();
      toast(t('{name} wróci {when}.', { name: nameOf(id), when: whenIs(personNow(id).busy, place.now) }));
    } else personSheet(id, answer.met.thanks, answer.met.gold ? h('p', { class: 'huts-good' }, goldArt(24), h('span', { text: `+${formatNumber(answer.met.gold)}` })) : null);
  }

  // What somebody asks of the player: what it takes, or how it is to be and
  // for how long yet.
  function askCard(id, ask) {
    const left = ask.of - ask.hours;
    return h(
      'section',
      { class: 'huts-build huts-ask' },
      ask.need && h('p', { text: ask.need }),
      costList(ask.costs),
      ask.tap
        ? h('button', { type: 'button', class: 'button button--world', disabled: !ask.enough, text: ask.button ?? t('Daj'), onClick: () => thanked(id) })
        : ask.of > 1 && (ask.now || ask.hours > 0) && line(t('Do końca: {time}.', { time: counted(left, '{count} godzina', '{count} godziny', '{count} godzin') })),
    );
  }

  // What somebody is doing now, in a sentence.
  function doingNow(one) {
    const at = roomNow(one.room);
    const look = one.prospects[one.room];
    const site = place.sites.find((each) => each.by === one.id);
    if (one.sick) return t('Leży z gorączką. Wstanie {when}.', { when: whenIs(one.sick, place.now) });
    if (one.asleep) return t('Teraz śpi. Wstanie {when}.', { when: whenIs(one.asleep, place.now) });
    if (one.busy) return t(one.out === 'wagon' ? 'Jest z wozem na targu. Wróci {when}.' : one.out ? 'Jest w drodze. Wróci {when}.' : 'Ma teraz coś do załatwienia. Wróci do pracy {when}.', { when: whenIs(one.busy, place.now) });
    if (site) return t(site.level > 1 ? 'Zajmuje się rozbudową {of}. Skończy {when}.' : 'Zajmuje się budową {of}. Skończy {when}.', { of: site.of, when: whenIs(site.until, place.now) });
    if (!at) return t('Nie ma tu jeszcze pracy.');
    if (one.master) return t('Prowadzi tę chatę i zawsze pracuje {place}.', { place: at.in });
    if (look?.own) return t('Pracuje {place} i zna się na tym.', { place: at.in });
    if (look?.afraid) return t('Pracuje {place}, ale boi się ognia, więc robi wszystko o połowę wolniej.', { place: at.in });
    return t('Pracuje {place}, choć lepiej zna się na czym innym.', { place: at.in });
  }

  // What their hearts are for.
  const heartsFor = (one) =>
    line(
      {
        hunters: t('Serca zdobywasz rozmowami, podarunkami i spełnianiem próśb. Dzięki temu dojrzewają też żołędzie na konarze Łowców.'),
        merchants: t('Serca zdobywasz rozmowami, podarunkami i spełnianiem próśb. Dzięki temu dojrzewają też żołędzie na konarze Kupców.'),
        herbalists: t('Serca zdobywasz rozmowami, podarunkami i spełnianiem próśb. Dzięki temu dojrzewają też żołędzie na konarze Zielarzy.'),
        smiths: t('Serca zdobywasz rozmowami, podarunkami i spełnianiem próśb. Dzięki temu dojrzewają też żołędzie na konarze Kowali.'),
      }[place.huts.find((hut) => hut.id === one.hut).brotherhood],
    );

  // The day's gift: what would please them, and once it is given when the
  // next one can be.
  function giftCard(one) {
    if (one.busy) return null;
    if (!place.bag) return line(t('Dziś ktoś już dostał od Ciebie podarunek. Następny możesz dać jutro.'));
    const loved = one.tastes.filter((each) => each.taste === 'loved').map(({ name }) => name);
    return h(
      'section',
      { class: 'huts-build huts-gift' },
      one.birthday && h('p', { class: 'huts-asks', text: t('Dziś ma urodziny, więc każdy podarunek liczy się podwójnie.') }),
      one.wish && h('p', { class: 'huts-wish' }, goodArt(one.wish), h('span', { text: t('Najlepszy podarunek na dziś: {good}.', { good: goodName(one.wish) }) })),
      loved.length > 0 && line(t('Najbardziej lubi: {goods}.', { goods: listed(loved) })),
      place.bag.length === 0 ? line(t('Nie masz teraz nic na podarunek. Zioła, plony, ryby i potrawy zdobędziesz w Profesjach.')) : h('button', { type: 'button', class: 'button button--world', text: t('Daj podarunek'), onClick: () => giftSheet(one.id) }),
    );
  }

  // The rooms somebody can go to, the best for them first: the same as
  // carrying them there, for a keyboard, a screen reader and whoever prefers
  // a tap.
  function placesCard(one, places) {
    if (places.length === 0) return null;
    const list = h('div', { class: 'huts-places' }, places.map(({ room, look }) => h('button', { type: 'button', class: `huts-place-choice${look.mark > 0 ? ' is-good' : look.mark < 0 ? ' is-bad' : ''}`, onClick: () => send(one.id, room.id, true) }, h('strong', { text: room.name }), h('span', { text: outlook(look) }))));
    return one.room
      ? fold(t('Przenieś do innej izby'), false, line(t('Możesz też przytrzymać tę osobę na polanie i przeciągnąć ją do innej izby.')), list)
      : [h('h3', { class: 'section-title', text: t('Gdzie ma pracować') }), list];
  }

  // A person: what they are doing now, what they say or ask for, a gift, and
  // under a line each what one looks for more seldom. `words` is what they
  // have just said, `more` what came of it.
  function personSheet(id, words = null, more = null) {
    const one = personNow(id);
    if (!one) return;
    const here = one.prospects[one.room];
    // One bed is choice enough: their own hut's, or any other.
    const own = place.huts.find((hut) => hut.id === one.hut).floors;
    const beds = [...own, ...roomsNow()].find((room) => one.prospects[room.id]?.bed);
    const places = roomsNow().map((room) => ({ room, look: one.prospects[room.id] })).filter(({ room, look }) => look && room.id !== one.room && (!look.bed || room.id === beds.id)).sort((a, b) => b.look.mark - a.look.mark);
    const up = !one.asleep && !one.sick && !one.busy;
    const beside = here && !here.bed && [here.friend && t('Lubi pracować obok {of}.', { of: personNow(here.friend).of }), here.quarrel && t('Nie lubi pracować obok {of}.', { of: personNow(here.quarrel).of })].filter(Boolean).join(' ');
    openSheet(
      h('div', { class: 'huts-person-head' }, face(id), h('div', {}, h('h2', { class: 'sheet-title', text: one.name }), hearts(id), h('p', { class: 'huts-doing', text: doingNow(one) }), beside && line(beside), one.standsIn && line(t('Zastępuje tu kogoś, kto śpi albo buduje.')))),
      (words ?? (one.ask && !one.ask.now ? one.ask.says : null)) && says(words ?? one.ask.says),
      more,
      ripeCard(),
      !words && one.ask && askCard(id, one.ask),
      one.unwell && h('section', { class: 'huts-build huts-ask' }, h('p', { text: t('Źle się dziś czuje. Bez leku albo łóżka jutro dostanie gorączki.') }), h('button', { type: 'button', class: 'button button--world', disabled: place.house.medicine.have < 1, text: t('Podaj lek'), onClick: () => change('medicine', { person: id }, () => personSheet(id, null, h('p', { class: 'huts-asks', text: t('Lek pomógł i wszystko już dobrze.') }))) }), beds && h('button', { type: 'button', class: 'button button--world', text: t('Połóż do łóżka'), onClick: () => send(id, beds.id, true) })),
      one.tired && up && h('section', { class: 'huts-build' }, h('p', { text: one.she ? t('Jest zmęczona i pracuje o połowę wolniej. W nocy sama pójdzie spać.') : t('Jest zmęczony i pracuje o połowę wolniej. W nocy sam pójdzie spać.') }), beds && !one.unwell && h('button', { type: 'button', class: 'button button--world', text: t('Połóż spać już teraz'), onClick: () => send(id, beds.id, true) }), !one.builds && place.brew?.ready && h('button', { type: 'button', class: 'button button--world', text: t('Podaj napar z Warzelni'), onClick: () => change('brew', { person: id }, () => personSheet(id)) })),
      !one.room && placesCard(one, places),
      one.tale && taleCard(one),
      giftCard(one),
      one.trades.length > 1 && line(t('Zna dwa fachy: {trades}.', { trades: listed(one.trades.map(tradeName)) })),
      one.learns && line(t('Uczy się nowego fachu: {trade}. Do końca nauki {left}.', { trade: tradeName(personNow(one.learns.master).teachesTrade), left: daysLeft(one.learns.left) })),
      one.room && placesCard(one, places),
      one.master && schoolCard(one),
      one.book && bookCard(one),
      heartsFor(one),
    );
  }

  // The day's gift, of what the player carries: what they dream of today and
  // what they are known to love first, what they do not like last.
  function giftSheet(id) {
    const one = personNow(id);
    const tastes = Object.fromEntries(one.tastes.map(({ key, taste }) => [key, taste]));
    const rank = (good) => (good.key === one.wish?.key ? 0 : { loved: 1, liked: 2, disliked: 5 }[tastes[good.key]] ?? 3);
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Podarunek: {name}', { name: one.name }) }),
      line(t('Raz dziennie możesz podarować komuś jedną rzecz. Im lepiej trafisz w gust, tym bardziej Cię polubi.')),
      h(
        'div',
        { class: 'huts-pot-goods' },
        [...place.bag].sort((a, b) => rank(a) - rank(b)).map((good) =>
          h('button', { type: 'button', class: `huts-pot-good${rank(good) < 2 ? ' is-loved' : tastes[good.key] === 'disliked' ? ' is-disliked' : ''}`, onClick: () => give(id, good) }, good.kind === 'resource' ? resourceArt(good.key, 32) : goodArt(good), h('span', { class: 'huts-pot-name', text: good.name }), h('span', { class: 'huts-pot-count', text: tastes[good.key] ? tasteText(tastes[good.key]) : t('masz {count}', { count: formatNumber(good.count) }) })),
        ),
      ),
    );
  }

  async function give(id, good) {
    const answer = await change('gift', { person: id, kind: good.kind, key: good.key }, null);
    if (answer) personSheet(id, null, h('p', { class: 'huts-asks huts-wish' }, good.kind === 'resource' ? resourceArt(good.key, 32) : goodArt(good), h('span', { text: tasteText(answer.given.taste) })));
  }

  // A moment with somebody, with three things the player can do, for good.
  function sceneSheet(id) {
    const one = personNow(id);
    const { when, says: lines, choices, glade, dark, cold } = one.scene;
    openSheet(
      stage(glade ? null : one.room, { alone: id, glade, dark, cold }),
      h('h2', { class: 'sheet-title', text: one.name }),
      h('p', { class: 'huts-happened', text: when }),
      lines.map(says),
      h('div', { class: 'huts-choices' }, choices.map((choice, nth) => h('button', { type: 'button', class: 'huts-place-choice', onClick: () => chosen(id, nth) }, h('strong', { text: choice })))),
    );
  }

  async function chosen(id, choice) {
    const answer = await change('scene', { person: id, choice }, null);
    if (!answer) return;
    const { speaker, then, after } = answer.chose;
    openSheet(h('div', { class: 'huts-person-head' }, face(speaker), h('div', {}, h('h2', { class: 'sheet-title', text: nameOf(speaker) }), speaker === id && hearts(id))), says(then), h('p', { class: 'huts-happened', text: after }), ripeCard(), h('button', { type: 'button', class: 'button button--world', text: t('Dobrze'), onClick: closeSheet }));
  }

  // What has gone wrong, and its two ways out: what each takes, who goes and
  // for how long.
  function troubleSheet() {
    const { trouble } = place;
    if (!trouble) return;
    const ill = trouble.person && personNow(trouble.person);
    openSheet(stage(trouble.room ?? (ill ? (ill.bed ?? ill.room) : null)), h('p', { class: 'huts-happened', text: trouble.says }), h('div', { class: 'huts-ways' }, trouble.ways.map((way, nth) => wayCard(way, nth))));
  }

  function wayCard(way, nth) {
    let sent = way.free.slice(0, way.hands);
    const row = h('div', { class: 'huts-builders' });
    // One more takes the place of the first chosen.
    const pick = (id) => {
      if (!sent.includes(id)) sent = [...sent, id].slice(-way.hands);
      choose();
    };
    const choose = () => fill(row, way.free.map((id) => h('button', { type: 'button', class: `huts-builder${sent.includes(id) ? ' is-on' : ''}`, 'aria-pressed': String(sent.includes(id)), 'aria-label': nameOf(id), title: nameOf(id), onClick: () => pick(id) }, face(id))));
    if (way.hands) choose();
    const quick = way.free.filter((id) => way.quick.includes(id)).map(nameOf);
    const facts = [
      way.who.length > 0 && (way.who.length > 1 ? t('Zajmą się tym {names} i wrócą do pracy jutro.', { names: listed(way.who.map(nameOf)) }) : t('Zajmie się tym {name} i wróci do pracy jutro.', { name: nameOf(way.who[0]) })),
      way.shut && t('{room} nie będzie pracować do jutra.', { room: way.shut }),
      way.tires > 0 && t('Dwie osoby będą potem zmęczone.'),
      way.sleeps > 0 && t('Dwie osoby pójdą teraz spać.'),
      way.rests && t('Dziś wszyscy pracują wolniej, ale nikt nie jest zmęczony.'),
      way.potion && t('Zyskasz jedną miksturę.'),
      place.trouble.id === 'fever' && (way.cures ? t('Jutro wstanie z łóżka.') : t('Bez leku choroba potrwa trzy dni.')),
      quick.length > 0 && t('Najszybciej wróci do pracy: {names}.', { names: listed(quick) }),
    ].filter(Boolean);
    return h(
      'section',
      { class: 'huts-build huts-way' },
      h('h3', { class: 'section-title', text: way.do }),
      way.hands > 0 && [h('p', { class: 'huts-label', text: way.hands > 1 ? t('Wybierz dwie osoby. Wrócą do swojej pracy dopiero jutro.') : t('Wybierz, kto się tym zajmie. Ta osoba wróci do swojej pracy dopiero jutro.') }), way.free.length > 0 ? row : line(t('Teraz wszyscy są zajęci albo śpią.'))],
      way.who.length > 0 && faces(way.who),
      costList(way.costs),
      way.gains.length > 0 && h('div', { class: 'huts-goods' }, way.gains.map((gain) => h('span', { class: 'huts-good' }, storeArt(gain.key, 24), h('span', { text: `+${formatNumber(gain.count)}` })))),
      facts.map(line),
      facts.length === 0 && way.costs.length === 0 && way.hands === 0 && line(t('To nic nie kosztuje.')),
      h('button', { type: 'button', class: 'button button--world', disabled: !way.enough, text: t('Tak zrobimy'), onClick: () => settle(nth, sent) }),
    );
  }

  async function settle(way, sent) {
    const { room } = place.trouble;
    const answer = await change('trouble', { way, sent }, null);
    if (answer) openSheet(stage(room), h('p', { class: 'huts-happened', text: answer.settled.after }), h('button', { type: 'button', class: 'button button--world', text: t('Dobrze'), onClick: closeSheet }));
  }

  // Those who would like to live here: what they can do and with whom, one
  // of them to take in.
  const roomNames = (guest) => guest.rooms.map((room) => (room.stands ? room.name : t('{name} (jeszcze nie stoi)', { name: room.name }))).join(', ');
  function guestSheet() {
    const { guests } = place;
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Kogo przyjąć') }),
      h('p', { class: 'huts-happened', text: guests.length > 1 ? t('Pod dębem czekają dwie osoby, a wolne łóżko jest jedno. Wybierz jedną, a druga wróci za dwa tygodnie.') : t('Pod dębem ktoś czeka. Masz wolne łóżko, więc może tu zamieszkać.') }),
      h('div', { class: 'huts-ways' }, guests.map((guest) =>
        h(
          'section',
          { class: 'huts-build huts-guest' },
          face(guest.id),
          h(
            'div',
            {},
            h('h3', { class: 'section-title', text: guest.name }),
            h('p', { text: tradeText(guest.trade) }),
            line(t('Gdzie najlepiej sobie poradzi: {rooms}.', { rooms: roomNames(guest) })),
            guest.friends.length > 0 && line(t('Z kim lubi pracować: {names}.', { names: listed(guest.friends) })),
            guest.quarrels.length > 0 && line(t('Z kim nie lubi pracować: {names}.', { names: listed(guest.quarrels) })),
          ),
          h('button', { type: 'button', class: 'button button--world', text: t('Przyjmij'), onClick: () => change('welcome', { person: guest.id }, () => personSheet(guest.id)) }),
        ),
      )),
    );
  }

  const send = (id, roomId, fromSheet = false) => change('send', { person: id, room: roomId }, fromSheet ? closeSheet : null);

  // One thing to build: what it gives, what it takes and where what is short
  // comes from, who builds and how long that lasts, and the button.
  function buildCard(build, { bare = false } = {}) {
    let by = place.builders[0] ?? null;
    const works = roomNow(build.room)?.aim;
    const first = build.level === 1;
    const more = first ? null : works ? (build.level > 2 ? t('Będzie dawać jeszcze więcej, a do pracy zmieści się trzecia osoba.') : t('Będzie dawać o 40% więcej.')) : { mood: t('Wszyscy będą mieli jeszcze lepszy nastrój.'), cheaper: t('Budowa będzie jeszcze tańsza.') }[build.gives];
    const short = build.costs.filter((cost) => cost.held < cost.count);
    const givers = (store) => listed(roomsNow().filter((room) => room.house === store).map((room) => room.name));
    const from = {
      food: () => t('Jedzenie dają izby, które pracują dla domu: {names}.', { names: givers('food') }),
      tools: () => t('Narzędzia dają izby, które pracują dla domu: {names}.', { names: givers('tools') }),
      wood: () => t('Drewno i kamień zbierzesz w Obozie. Może je też przywieźć wóz.'),
    };
    const lacks = [...new Set(short.map((cost) => (cost.kind === 'store' ? cost.key : 'wood')))];
    const row = h('div', { class: 'huts-builders' });
    const lasts = h('p', { class: 'muted' });
    const choose = () => {
      fill(
        row,
        place.builders.map((id) => h('button', { type: 'button', class: `huts-builder${id === by ? ' is-on' : ''}`, 'aria-pressed': String(id === by), 'aria-label': nameOf(id), title: nameOf(id), onClick: () => { by = id; choose(); } }, face(id))),
      );
      const time = counted(build.hours, '{count} godzinę', '{count} godziny', '{count} godzin');
      lasts.textContent = by ? t('{name} będzie budować przez {time}, a potem wróci do swojej pracy.', { name: nameOf(by), time }) : t('Teraz wszyscy są zajęci albo śpią, więc nie ma kto budować.');
    };
    choose();
    return h(
      'section',
      { class: bare ? 'huts-build huts-build--bare' : 'huts-build' },
      !bare && h('h3', { class: 'section-title', text: first ? build.name : t('Rozbudowa do poziomu {level}', { level: build.level }) }),
      h('p', { text: first ? (build.gives === 'beds' ? (build.opens ?? t('Będą tu dwa łóżka dla nowych mieszkańców.')) : gives(build)) : [build.opens, more].filter(Boolean).join(' ') }),
      costList(build.costs),
      lacks.map((what) => line(from[what]())),
      lacks.includes('wood') && h('button', { type: 'button', class: 'quiet-button', text: t('Do Obozu'), onClick: () => { closeSheet(); location.hash = '#/oboz'; } }),
      by && row,
      lasts,
      h('button', { type: 'button', class: 'button button--world', disabled: !build.enough || !by, text: first ? t('Zbuduj') : t('Rozbuduj'), onClick: () => change('build', { room: build.room, by }) }),
    );
  }

  // A work under way: when it ends and who does it, and the time to skip.
  const siteCard = (site) =>
    h(
      'section',
      { class: 'huts-build huts-site' },
      h('p', { text: t(site.level > 1 ? 'Trwa rozbudowa {of}. Skończy się {when}, a zajmuje się nią {who}.' : 'Trwa budowa {of}. Skończy się {when}, a zajmuje się nią {who}.', { of: site.of, when: whenIs(site.until, place.now), who: nameOf(site.by) }) }),
      h('button', { type: 'button', class: 'quiet-button', text: t('Przewiń czas'), onClick: () => timeSheet() }),
    );

  const waySign = (id, size) => hutsSprite(`way-${id}`, size);

  // What the hut is to become: two ways side by side, and one tap more to
  // choose, as it is for good.
  function wayChoice(hut) {
    let way = null;
    const body = h('div', { class: 'huts-road' });
    const show = () => fill(
      body,
      h('p', { class: 'huts-happened', text: t('Stoją tu już wszystkie izby. Czym ma być ta chata? Wybierzesz tylko raz.') }),
      h('div', { class: 'huts-two' }, hut.ways.map((one) => h('button', { type: 'button', class: `huts-aim huts-hut-way${way?.id === one.id ? ' is-on' : ''}`, 'aria-pressed': String(way?.id === one.id), onClick: () => { way = one; show(); } }, waySign(one.id, 64), h('strong', { text: one.name }), h('span', { text: one.gives })))),
      h('button', { type: 'button', class: 'button button--world', disabled: !way, text: way ? t('Wybierz na zawsze: {name}', { name: way.name }) : t('Wybierz jedną z dwóch'), onClick: () => change('way', { hut: hut.id, way: way.id }, () => guildSheet(hut.brotherhood)) }),
    );
    show();
    return body;
  }

  // The house's stores: how much there is, for how long and where it comes
  // from; a supper for everybody; and food from the Spiżarnia, each tap about
  // a day's for everybody.
  function houseSheet() {
    const { house, pantry, portions, supper } = place;
    const full = house.food.have >= house.food.most;
    const aDay = (good) => Math.min(good.count, Math.max(1, Math.ceil(place.people.length / portions[good.kind])));
    const lasts = (store) => {
      const { have, aDay: need } = house[store];
      if (need <= 0) return t('Przydadzą się, gdy ktoś zachoruje.');
      if (have < need) return store === 'food' ? t('Nie starczy na cały dzień, a głodni pracują o 20% wolniej.') : t('Nie starczą na cały dzień, a bez nich wszyscy pracują o 20% wolniej.');
      const days = counted(Math.floor(have / need), '{count} dzień', '{count} dni', '{count} dni');
      return store === 'food' ? t('Starczy na {days}.', { days }) : t('Starczą na {days}.', { days });
    };
    const givers = (store) => roomsNow().filter((room) => room.aim === 'house' && Object.hasOwn(room.aDay.house, store)).map((room) => room.name);
    const could = (store) => roomsNow().filter((room) => room.aim && Object.hasOwn(room.aDay.house, store)).map((room) => room.in);
    const source = (store) => {
      const from = givers(store);
      if (from.length > 0) return t(from.length > 1 ? 'Dbają o to {rooms}.' : 'Dba o to {rooms}.', { rooms: listed(from) });
      return could(store).length > 0 ? t('Teraz nikt o to nie dba. Wybierz „Dla domu” {places}.', { places: could(store).join(t(' albo ')) }) : t('Żadna izba jeszcze tego nie daje.');
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Zapasy domu') }),
      h('p', { class: 'huts-lead', text: t('Z tych zapasów żyją wszyscy na polanie. Każdy zjada jedną porcję na dobę, a w pracy zużywają się narzędzia.') }),
      h('div', { class: 'huts-house' }, STORES.map((store) =>
        h('section', { class: `huts-house-row${house[store].aDay > 0 && house[store].have < house[store].aDay ? ' is-low' : ''}` }, storeArt(store, 48), h('div', {}, h('h3', { class: 'section-title', text: t('{name}: {have} z {most}', { name: storeName(store), have: formatNumber(house[store].have), most: formatNumber(house[store].most) }) }), h('p', { text: lasts(store) }), line(source(store)))),
      )),
      supper && h('section', { class: 'huts-build' }, h('h3', { class: 'section-title', text: t('Kolacja dla wszystkich') }), h('p', { text: supper.ready ? t('Na kolację pójdzie {count} jedzenia, a jutro nikt nie będzie zmęczony.', { count: supper.food }) : t('W tym tygodniu już była. Następną zrobicie w poniedziałek.') }), supper.ready && h('button', { type: 'button', class: 'button button--world', disabled: house.food.have < supper.food, text: t('Zróbcie kolację'), onClick: () => change('supper', {}, houseSheet) })),
      h('h3', { class: 'section-title', text: t('Dołóż jedzenie ze Spiżarni') }),
      pantry.length === 0
        ? line(t('W Spiżarni nie masz teraz nic do jedzenia. Plony, ryby i potrawy zdobędziesz w Profesjach.'))
        : [
            line(full ? t('Zapas jedzenia jest pełny.') : t('Stuknij, żeby dołożyć jedzenia mniej więcej na jeden dzień.')),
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

  // A row of faces to choose from; `best` do it best and have a gold mark.
  function facesRow(ids, on, pick, best = []) {
    return h('div', { class: 'huts-builders' }, ids.map((id) => h('button', { type: 'button', class: `huts-builder${on().includes(id) ? ' is-on' : ''}${best.includes(id) ? ' is-best' : ''}`, 'aria-pressed': String(on().includes(id)), 'aria-label': nameOf(id), title: nameOf(id), onClick: () => pick(id) }, face(id))));
  }

  // A thing and how much of it, in words beside its picture: „168 drewna”.
  const amount = (good, count, of = false) => amountOf(good, count, state.content.resources, { of });
  const sum = (good, count, text = amount(good, count)) => h('li', {}, good.kind === 'store' ? storeArt(good.key, 24) : good.kind === 'resource' ? resourceArt(good.key, 24) : goodArt(good), h('span', { text }));

  // What the glade goes without while somebody is away for a day: what their
  // room makes less of, and why.
  function lost(id) {
    const missed = place.missed[id];
    if (!missed) return [];
    const { of } = personNow(id);
    const { room, good, wagon, house } = missed;
    const why = (what) => t('{what}, bo {room} zostanie bez {of}', { what, room, of });
    if (good) return good.count > 0 ? [sum(good, good.count, why(amount(good, good.count, true)))] : [];
    if (wagon !== undefined) return wagon > 0 ? [sum({ kind: 'gold' }, wagon, why(t('towaru na wóz za {gold} złota', { gold: formatNumber(wagon) })))] : [];
    if (house) return Object.entries(house).filter(([, count]) => count > 0).map(([key, count]) => sum({ kind: 'store', key }, count, why(amount({ kind: 'store', key }, count, true))));
    return missed.idle ? [h('li', {}, h('span', { text: t('{room} nie będzie pracować bez {of}', { room, of }) }))] : [];
  }

  // The one road nobody goes but the player: the Łowisko (3381), whose
  // screen lies one view below the glade.
  function ownRoad() {
    const ground = state.content.brotherhoodsGlade.huntingGround;
    const go = () => {
      closeSheet();
      pushView('#/bractwa/hunting-ground', 'bractwa');
    };
    return h('section', { class: 'huts-build huts-care huts-own-road' }, brotherhoodPlaceArt('hunting-ground'), h('div', {}, h('h3', { class: 'section-title', text: ground.name }), h('p', { text: t('Tą drogą idziesz tylko Ty. Zapolujesz tam na stwora, którego trofeum jeszcze nie masz.') }), h('button', { type: 'button', class: 'button button--world', text: t('Idź na Łowisko'), onClick: go })));
  }

  // The roads: who is out and till when; where to go, who goes, and on one
  // card what they will bring against what the glade goes without for the day.
  // `first` was carried to the signpost.
  function roadSheet(first = null, picked = null) {
    const { roads } = place;
    if (roads.most === 0) return openSheet(h('h2', { class: 'sheet-title', text: t('W drogę') }), h('p', { class: 'huts-happened', text: t('Gdy stanie tu {name}, będziesz wysyłać stąd ludzi po drewno, kamień i ryby. Każda droga zajmuje im jeden dzień.', { name: roads.opens }) }), !first && ownRoad());
    let way = picked ?? roads.ways.find((one) => one.own.includes(first))?.id ?? roads.ways[0].id;
    let who = first ? [first] : [];
    const body = h('div', { class: 'huts-road' });
    const show = () => {
      const chosen = roads.ways.find((one) => one.id === way);
      if (who.length === 0 && roads.who.length > 0) who = [chosen.own[0] ?? roads.who[0].id];
      const people = who.map((id) => roads.who.find((one) => one.id === id));
      const pair = people.length > 1;
      const friends = pair && people[0].friends.includes(who[1]);
      const quarrel = pair && people[0].quarrels.includes(who[1]);
      const hands = who.reduce((all, id) => all + (chosen.own.includes(id) ? 1 : roads.other), 0) * (1 + (friends ? roads.together : 0) - (quarrel ? roads.together : 0));
      const food = roads.food * who.length;
      const names = listed(who.map(nameOf));
      const know = who.filter((id) => chosen.own.includes(id));
      const choose = (id) => {
        who = who.includes(id) ? (who.length > 1 ? who.filter((one) => one !== id) : who) : [...who, id].slice(-roads.party);
        show();
      };
      const less = [food > 0 && sum({ kind: 'store', key: 'food' }, food, t('{food} na drogę', { food: amount({ kind: 'store', key: 'food' }, food) })), ...who.flatMap(lost)].filter(Boolean);
      const says = [
        know.length === who.length ? t(pair ? '{names} dobrze znają tę drogę.' : '{names} dobrze zna tę drogę.', { names }) : know.length > 0 ? t('Tę drogę dobrze zna tylko {name}.', { name: nameOf(know[0]) }) : t(pair ? '{names} nie znają tej drogi, więc przyniosą mniej.' : '{names} nie zna tej drogi, więc przyniesie mniej.', { names }),
        friends && t('Lubią się, więc przyniosą trochę więcej.'),
        quarrel && t('Są pokłóceni, więc przyniosą trochę mniej.'),
        chosen.rests && t(pair ? 'Nad wodą odpoczną i wrócą z nowymi siłami.' : 'Nad wodą odpocznie i wróci z nowymi siłami.'),
      ];
      fill(
        body,
        h('div', { class: `huts-ways-out${roads.ways.length > 3 ? ' huts-ways-out--four' : ''}` }, roads.ways.map((one) => h('button', { type: 'button', class: `huts-way-out${one.id === way ? ' is-on' : ''}`, 'aria-pressed': String(one.id === way), onClick: () => { way = one.id; if (!first && who.length === 1) who = []; show(); } }, h('img', { src: ROAD_ART[one.id], alt: '', class: 'sprite', draggable: 'false' }), h('strong', { text: one.name })))),
        line(chosen.gives),
        h('h3', { class: 'section-title', text: roads.party > 1 ? t('Kto pójdzie: jedna osoba albo dwie') : t('Kto pójdzie') }),
        facesRow([...chosen.own, ...roads.who.map((one) => one.id).filter((id) => !chosen.own.includes(id))], () => who, choose, chosen.own),
        h('p', { text: says.filter(Boolean).join(' ') }),
        h(
          'section',
          { class: 'huts-build huts-road-sum' },
          h('h3', { class: 'section-title', text: pair ? t('Co przyniosą') : t('Co przyniesie') }),
          h('ul', { class: 'huts-sums' }, chosen.brings.map((good) => { const count = Math.max(1, Math.round(good.count * hands)); return sum(good, count, t('około {what}', { what: amount(good, count, true) })); })),
          h('h3', { class: 'section-title', text: t('Czego w domu ubędzie') }),
          less.length > 0 ? h('ul', { class: 'huts-sums' }, less) : line(t('Niczego, reszta sobie poradzi.')),
        ),
        place.house.food.have < food && h('p', { class: 'huts-asks', text: t('W domu jest za mało jedzenia na drogę.') }),
        h('button', { type: 'button', class: 'button button--world', disabled: who.length === 0 || place.house.food.have < food, text: t('Wyślij w drogę na jeden dzień'), onClick: () => change('road', { way, who }) }),
      );
    };
    if (roads.free > 0) show();
    else fill(body, line(t('Następną osobę wyślesz, gdy ktoś wróci.')));
    openSheet(
      h('h2', { class: 'sheet-title', text: t('W drogę') }),
      roads.going.length > 0
        ? roads.going.map((one) => h('p', { class: 'huts-gone' }, faces(one.who), h('span', { text: t(one.who.length > 1 ? '{names} są w drodze {toward}. Wrócą {when}.' : '{names} jest w drodze {toward}. Wróci {when}.', { names: listed(one.who.map(nameOf)), toward: one.toward, when: whenIs(one.until, place.now) }) })))
        : h('p', { class: 'huts-lead', text: t('Wyślij kogoś na cały dzień. Jutro wróci z tym, co znajdzie po drodze.') }),
      roads.who.length > 0 ? body : line(t('Teraz wszyscy są zajęci albo śpią.')),
      !first && ownRoad(),
    );
    return undefined;
  }

  // Somebody is back: one sentence about the road, and what they have brought.
  function returnSheet(roads) {
    openSheet(
      roads.map((road) =>
        h(
          'section',
          { class: 'huts-return' },
          h('h2', { class: 'sheet-title', text: whoIsBack(road.who.map(personNow).filter(Boolean)) }),
          road.says && h('p', { class: 'huts-happened', text: road.says }),
          h('div', { class: 'huts-return-row' }, faces(road.who), h('ul', { class: 'huts-sums' }, road.goods.map((good) => sum(good, good.count)), Object.entries(road.stores).map(([key, count]) => sum({ kind: 'store', key }, count, t('{what} do domu', { what: amount({ kind: 'store', key }, count) }))))),
        ),
      ),
      h('button', { type: 'button', class: 'button button--world', text: t('Dobrze'), onClick: closeSheet }),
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
    // Its end comes here also when a mouse lets go outside the window.
    try {
      board.setPointerCapture(press.pointer);
    } catch {
      // Let go already.
    }
    navigator.vibrate?.(12);
    picture.held = { id: one.id, from: one.room, prospects: one.prospects, road: place.roads.most > 0 && place.roads.free > 0 && !one.master && place.roads.who.some((other) => other.id === one.id), over: null, ...pointOf(event) };
    board.classList.add('huts-board--carrying');
    if (!raf) raf = requestAnimationFrame(loop);
    carry(event);
  }

  function carry(event) {
    press.last = { clientX: event.clientX, clientY: event.clientY };
    const { held } = picture;
    const point = pointOf(event);
    // A little above the finger, so the hand does not hide them, from afar
    // wholly above it.
    held.x = point.x;
    held.y = point.y + (press.touch ? (isFar() ? -14 / view.scale : -4) : 20);
    const over = plan.rooms.find((room) => point.x >= room.x && point.x <= room.x + ROOM.width && point.y >= room.y && point.y <= room.y + ROOM.height);
    const sign = plan.signpost;
    const road = held.road && point.x >= sign.x - 10 && point.x <= sign.x + 38 && point.y >= sign.y - 52 && point.y <= sign.y + 12;
    held.over = road ? 'road' : over && held.prospects[over.id] ? over.id : null;
  }

  // Whether the picture is larger than its board, so a finger moves it.
  const moves = () => view.wide < plan.width || view.high < plan.height;

  // The picture goes along when the hand is near one of its edges; a look to
  // choose from goes up and down with the page.
  function drift() {
    if (!press?.lifted || !(moves() || view.look)) return;
    const box = board.getBoundingClientRect();
    const { clientX, clientY } = press.last;
    const by = (at, from, to) => Math.max(-9, Math.min(9, (at < from + EDGE ? at - from - EDGE : at > to - EDGE ? at - to + EDGE : 0) / 5));
    const menu = document.getElementById('nav-main')?.getBoundingClientRect().top ?? window.innerHeight;
    const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    const [x, y] = [by(clientX, box.left, box.right), view.look ? by(clientY, Math.max(bar, box.top), Math.min(menu, box.bottom)) : by(clientY, box.top, box.bottom)];
    if (x !== 0 || y !== 0) {
      board.scrollLeft += x;
      if (view.look) window.scrollBy(0, y);
      else board.scrollTop += y;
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
    if (event.type === 'pointerup' && held.over === 'road') roadSheet(id);
    else if (event.type === 'pointerup' && held.over && held.over !== held.from) send(id, held.over);
  }

  board.addEventListener('pointerdown', (event) => {
    if (press || busy || !plan || event.button > 0) return;
    const point = pointOf(event);
    const id = picture?.under(point.x, point.y, moment(), isFar() ? { reach: 24 } : {});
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
  // Safari's engine calls a finger off just before it ends, when that is over
  // another room than it was put down on: with somebody in the hand only one
  // called off for good drops them.
  const ended = (event) => {
    if (!press || event.pointerId !== press.pointer) return;
    clearTimeout(press.off);
    if (event.type === 'pointercancel' && press.lifted) press.off = setTimeout(() => letGo(event), 60);
    else letGo(event);
  };
  window.addEventListener('pointermove', moved);
  window.addEventListener('pointerup', ended);
  window.addEventListener('pointercancel', ended);
  // With somebody in the hand the finger carries and does not scroll.
  board.addEventListener('touchmove', (event) => press?.lifted && event.preventDefault(), { passive: false });
  board.addEventListener('contextmenu', (event) => press && event.preventDefault());

  function draw(now, must = false) {
    if (!picture || !plan) return;
    if (!must && now - last < (press?.lifted ? 0 : pace)) return;
    last = now;
    const began = performance.now();
    drift();
    picture.cam = Math.max(0, Math.min(plan.height - view.high, board.scrollTop / view.scale));
    picture.left = Math.max(0, Math.min(plan.width - view.wide, board.scrollLeft / view.scale));
    // Under an open window it stands still, and only the scene in the window
    // goes on: a phone draws no more than the player looks at.
    if (must || !document.querySelector('dialog[open]')) picture.frame(moment(), view.high, { wide: view.wide, px: view.px });
    if (staged?.part.isConnected) picture.stage(staged.part, staged.box, moment());
    else staged = null;
    // What the picture has cost lately, the browser's own part guessed by how
    // late its next frame comes.
    cost += (Math.max(performance.now() - began, late) - cost) * 0.15;
    pace = Math.min(SLOWEST, Math.max(FRAME, cost * 3));
  }

  function loop(now) {
    raf = 0;
    if (gone) return;
    // A frame of the browser takes 17 ms at 60 a second; what is over it, the
    // last picture took.
    late = Math.max(0, Math.min(400, now - ticked - 20));
    ticked = now;
    if (!document.hidden && board.isConnected) draw(now);
    if (motionOn() || press?.lifted) raf = requestAnimationFrame(loop);
  }

  // The stores beside the title on a computer, under it on a phone.
  function arrange() {
    if (desktopLayout()) heading.insertBefore(belt, heading.lastElementChild);
    else heading.after(belt);
  }

  function render() {
    if (failure) return fill(container, heading, systemPanel(failure.message));
    if (!place) return fill(container, heading, h('p', { class: 'muted', text: t('Wczytywanie…') }));
    if (!board.isConnected) {
      fill(container, heading, first, scene, rest, trial);
      arrange();
    }
    lay();
    if (!raf && motionOn()) raf = requestAnimationFrame(loop);
    arrive();
  }

  function relay() {
    if (gone || !place || !board.isConnected || !view) return;
    if (measure().key !== view.key) lay();
  }
  function relayout() {
    if (gone || !place || !board.isConnected) return;
    arrange();
    lay();
  }
  board.addEventListener('scroll', () => draw(performance.now(), true), { passive: true });
  window.addEventListener('resize', relay);
  const stopLayout = onLayoutChange(relayout);
  // What has filled meanwhile shows without leaving the screen, and at once
  // when the player is back at the page.
  const fresh = () => !document.hidden && !busy && !press && load();
  const again = setInterval(fresh, 5 * 60000);
  const returned = () => {
    if (!document.hidden && picture?.back()) lay();
    fresh();
  };
  document.addEventListener('visibilitychange', returned);

  render();
  load();
  return {
    update() {},
    unmount() {
      gone = true;
      state.glade = null;
      stopArrival();
      clearInterval(again);
      document.removeEventListener('visibilitychange', returned);
      clearTimeout(ending);
      clearTimeout(press?.timer);
      clearTimeout(press?.off);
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
