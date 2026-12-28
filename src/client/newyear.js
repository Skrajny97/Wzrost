// Niebo życzeń, New Year's Eve and New Year's Day (the author, 22.12.2026:
// „zbuduj propozycję eventu na Sylwestra i Nowy Rok”; data/winter.json,
// `newyear`; src/server/newyear.js). On both days a window opens by itself
// at the first visit, after the windows of the series of days, the calendar
// and Mikołaj: the snowy Osada at night under one sky for everybody. The
// player picks one of four wishes and taps the sky, and the firework goes
// up there, with the premium of its wish for a day; the others' fireworks
// burst with their characters' names, and further taps light more, only for
// the player's own eyes. The clock over the sky counts to midnight, when
// the sky plays the show with the new year written in sparks; on 1 January
// „Pokaz z północy” plays it again. A tab on the left edge opens the window
// at any time. Nothing of it is there where NEWYEAR is off.

import { timePointsArt } from './art.js';
import { streakSettled } from './daily-streak.js';
import { fill, h, icon } from './dom.js';
import { burstPicture, createSky } from './fireworks.js';
import { formatCountdown, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { motionOn } from './motion.js';
import { narrateSoon, narratorLine } from './narrator.js';
import { playSound } from './sound.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';
import { winterSettled } from './winter-calendar.js';

const rules = () => state.content.winter.newyear;
const words = () => rules().texts;
const wishOf = (id) => rules().wishes.find((wish) => wish.id === id);

// The picture's side in its own pixels, the row the roofs begin at and the
// rows a firework may burst at.
const SIZE = 160;
const GROUND = 92;
const ROWS = [12, 62];
// How often the window asks for the others' new fireworks, in milliseconds
// (and up to half as long more, so the windows do not ask all at once), and
// the pause between their fireworks.
const ASK_MS = 20000;
const PAUSE_MS = [900, 2600];
// Rockets the player may have in the air at once.
const IN_AIR = 5;

const setText = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

let view = null;
let sky = null;
// The wish picked and not lit yet, kept while the page is open.
let picked = null;

// The window: its parts are built once and filled anew as the event moves.
let shown = null;
function openNewYear() {
  const canvas = h('canvas', { class: 'newyear-canvas', 'aria-hidden': 'true' });
  const names = h('div', { class: 'newyear-names', 'aria-hidden': 'true' });
  const world = h('div', { class: 'newyear-world', vars: { '--night': `url("${rules().scene}")` } }, canvas, names);
  const count = h('span', { class: 'newyear-count' });
  const big = h('strong', { class: 'newyear-big', hidden: true, 'aria-hidden': 'true' });
  const hint = h('span', { class: 'newyear-hint', 'aria-hidden': 'true' }, h('span', { text: words().here }));
  const stage = h('button', { type: 'button', class: 'newyear-stage', 'aria-label': words().sky }, world, count, hint, big);
  const clockLabel = h('span');
  const clockValue = h('strong');
  const clock = h('div', { class: 'newyear-clock' }, clockLabel, clockValue);
  const lower = h('div', { class: 'newyear-lower' });
  // It mostly opens by itself, so it is read from its title, without a frame
  // on the cross.
  const root = h(
    'div',
    { class: 'newyear' },
    h('header', { class: 'newyear-head' }, h('div', null, h('p', { class: 'newyear-label' }, icon('snowflake', { size: 14 }), h('span', { text: words().label })), h('h2', { class: 'sheet-title newyear-title', tabindex: '-1', autofocus: true, text: words().title })), clock),
    stage,
    lower,
  );
  const drawn = createSky(canvas, { size: SIZE, ground: GROUND, moving: motionOn });
  let inAir = 0;
  let timers = [];
  let showing = false;
  let queue = [];
  let turn = 0;
  // The others' fireworks wait while the player's own bursts.
  let quietUntil = 0;

  const later = (run, ms) => timers.push(setTimeout(run, ms));
  // The columns on the screen: a phone shows the middle of the picture.
  const columns = () => {
    const half = Math.min(SIZE / 2, (stage.clientWidth / Math.max(1, world.clientWidth)) * (SIZE / 2));
    return [SIZE / 2 - half + 9, SIZE / 2 + half - 9];
  };
  // The rows: on a low screen the top of the picture is out of sight.
  const highest = () => Math.max(ROWS[0], Math.round((-world.offsetTop / Math.max(1, world.clientWidth)) * SIZE) + 12);
  const placeOf = ({ x, y }) => {
    const [left, right] = columns();
    return { x: Math.round(Math.min(right, Math.max(left, (x / 100) * SIZE))), y: Math.max(highest(), Math.round(ROWS[0] + (y / 100) * (ROWS[1] - ROWS[0]))) };
  };

  // A name under its burst, for a moment.
  function nameAt({ x, y }, text, color) {
    const tag = h('span', { class: 'newyear-name', vars: { '--wish': color }, text });
    tag.style.left = `${(x / SIZE) * 100}%`;
    tag.style.top = `${(y / SIZE) * 100}%`;
    names.append(tag);
    later(() => tag.remove(), 2100);
  }

  function launch(place, wish, { name = null, power = 1, grand = false, delay = 0, own = false } = {}) {
    if (own) {
      inAir += 1;
      playSound('firework-up');
    }
    drawn.launch({
      ...place,
      kind: wish.burst,
      color: wish.color,
      power,
      grand,
      delay,
      done: () => {
        if (own) inAir -= 1;
        playSound(own || grand ? 'firework-burst' : 'firework-far');
        if (name) nameAt(place, name, wish.color);
      },
    });
  }

  // The others' fireworks, one after another, the newest first, round and
  // round while the window is open.
  function others() {
    const latest = sky?.latest ?? [];
    if (!showing && Date.now() >= quietUntil && motionOn() && !document.hidden && latest.length > 0) {
      const one = queue.shift() ?? latest[turn++ % latest.length];
      const wish = wishOf(one.wish);
      if (wish) launch(placeOf(one), wish, { name: one.name, power: 0.8 });
    }
    later(others, PAUSE_MS[0] + Math.random() * (PAUSE_MS[1] - PAUSE_MS[0]));
  }

  async function ask() {
    if (!document.hidden && !showing) {
      try {
        const data = await call('GET', `/api/newyear/sky?after=${sky?.last ?? 0}`);
        if (data.sky && sky) {
          queue.push(...data.sky.latest);
          sky = { count: Math.max(sky.count, data.sky.count), last: data.sky.last, latest: [...data.sky.latest, ...sky.latest].slice(0, rules().sky.latest) };
          fillCount();
        }
      } catch {
        // The next look tries again.
      }
    }
    later(ask, ASK_MS * (1 + Math.random() / 2));
  }

  const fillCount = () => count.replaceChildren(icon('firework', { size: 14 }), h('span', { text: words().count.replace('{count}', formatNumber(sky?.count ?? 0)) }));

  // The show of midnight: the year in golden sparks, the bursts about it
  // with the names of those whose fireworks went up last, and a volley of
  // willows at the end. The same for everybody, played by each page itself,
  // so midnight asks nothing of the server.
  function show() {
    if (showing) return;
    showing = true;
    root.classList.add('newyear--show');
    drawn.clear();
    names.replaceChildren();
    playSound('firework-midnight');
    // With the animations off nothing bursts: the year alone stands in the sky.
    if (!motionOn()) {
      big.textContent = String(view.year);
      big.hidden = false;
      later(() => (big.hidden = true), 6000);
    }
    const { wishes } = rules();
    const [left, right] = columns();
    const across = (share) => Math.round(left + (right - left) * share);
    const top = highest();
    const row = (y) => Math.max(top, y);
    const gold = wishes[0];
    [0.12, 0.88].forEach((share, at) => launch({ x: across(share), y: 68 }, wishes[at + 1], { power: 0.8 }));
    later(() => drawn.write(String(view.year), { x: SIZE / 2, y: Math.max(36, top + 12), color: gold.color, hold: 5, cell: right - left > 116 ? 5 : right - left > 92 ? 4 : 3 }), 500);
    const latest = sky?.latest ?? [];
    // Under the year while it hangs, then all over the sky.
    const spots = [[0.5, 72], [0.22, 66], [0.8, 70], [0.36, 74], [0.66, 66], [0.14, 72], [0.88, 66], [0.34, 26], [0.68, 28], [0.5, 40], [0.2, 32], [0.8, 34], [0.5, 20]];
    spots.forEach(([share, y], at) => {
      const one = latest[at];
      const wish = (one && wishOf(one.wish)) ?? wishes[(at + 1) % wishes.length];
      later(() => launch({ x: across(share), y: row(y) }, wish, { name: one?.name, power: 0.8 }), 1500 + at * 620);
    });
    later(() => [0.16, 0.39, 0.61, 0.84].forEach((share, at) => launch({ x: across(share), y: row(24) + (at % 2) * 8 }, gold, { power: 1.25, grand: true, delay: at * 0.14 })), 10200);
    later(() => {
      showing = false;
      root.classList.remove('newyear--show');
    }, 13500);
    // Past midnight the second day's firework waits, and the narrator says
    // his word on the new year (narrator.js), only now, not over the show.
    later(() => {
      if (view.eve) {
        turnYear();
        fillAll();
      }
      narrateSoon();
    }, 13800);
  }

  // The clock: the time left to midnight, the last ten seconds large in the
  // sky, then the show; on New Year's Day the year.
  let midnight = view.midnightAt;
  function tick() {
    if (!view.eve || showing) return;
    const left = midnight - serverNow();
    if (left <= 0) {
      big.hidden = true;
      midnight = Infinity;
      fillClock(0);
      show();
      return;
    }
    if (Number.isFinite(left)) fillClock(left);
    const seconds = Math.ceil(left / 1000);
    const last = seconds <= 10;
    if (last && big.textContent !== String(seconds)) {
      big.textContent = String(seconds);
      playSound('firework-tick');
      big.style.animation = 'none';
      void big.offsetWidth;
      big.style.animation = '';
    }
    big.hidden = !last;
  }
  function fillClock(left) {
    const eve = view.eve && left > 0;
    // Midnight is the Polish one: named so where the clock shows another hour
    // then (the test version's is none).
    const away = Number.isFinite(midnight) && new Date(midnight).getHours() !== 0 && !view.key.startsWith('test');
    setText(clockLabel, eve ? (away ? words().toMidnightPoland : words().toMidnight) : words().year);
    setText(clockValue, eve ? formatCountdown(left) : String(view.year));
  }

  // Under the sky: the four wishes, or the one given; what a firework gives;
  // the two days.
  function fillLower() {
    const { wishes, rewards, background } = rules();
    const lit = view.lit && wishOf(view.lit.wish);
    root.classList.toggle('newyear--lit', Boolean(lit));
    hint.hidden = Boolean(lit) || !picked;
    // Lit, the tiles stay where they were, so the window does not jump, with
    // the wish given lit among them.
    const chosen = lit?.id ?? picked;
    const tiles = h(
      'div',
      { class: 'newyear-wishes', role: 'radiogroup', 'aria-label': words().wishes },
      wishes.map((wish) =>
        h(
          'button',
          { type: 'button', class: 'newyear-wish', role: 'radio', 'aria-checked': String(chosen === wish.id), disabled: Boolean(lit), vars: { '--wish': wish.color }, onClick: () => pick(wish.id) },
          burstPicture(wish.burst, wish.color, 19),
          h('strong', { text: wish.name }),
          h('span', { text: wish.short }),
        ),
      ),
    );
    const got = Boolean(lit);
    const gives = h(
      'ul',
      { class: `newyear-gives${got ? ' newyear-gives--got' : ''}`, 'aria-label': words().gives },
      h('li', null, icon(SYSTEM_POINTS_ICON, { size: 22 }), h('strong', { text: formatNumber(rewards.systemPoints) })),
      h('li', null, timePointsArt(22), h('strong', { text: formatNumber(rewards.timePoints) })),
      h('li', { class: view.background && !got ? 'newyear-has' : null }, h('img', { src: `/art/cosmetics/${background.art}.png`, alt: '', width: 24, height: 32, decoding: 'async' }), h('span', null, h('strong', { text: background.name }), h('small', { text: words().background }))),
    );
    const day = (label, on, today) => h('span', { class: `newyear-day${on ? ' newyear-day--lit' : ''}${today ? ' newyear-day--today' : ''}` }, on ? icon('check', { size: 14 }) : h('i'), h('span', { text: label }), on && h('span', { class: 'visually-hidden', text: words().dayLit }));
    const eveLit = view.eve ? got : view.other;
    fill(
      lower,
      h('p', { class: 'newyear-lead', text: lit ? words().lit : words().lead }),
      tiles,
      gives,
      h('div', { class: 'newyear-days' }, day(words().eveDay, eveLit, view.eve), day(words().newDay, !view.eve && got, !view.eve), h('span', { class: 'newyear-both' }, icon('trophy', { size: 16 }), h('span', { text: words().both }))),
      !view.eve && h('button', { type: 'button', class: 'quiet-button newyear-again', onClick: show }, icon('play', { size: 16 }), words().show),
    );
  }

  function pick(id) {
    picked = id;
    for (const tile of lower.querySelectorAll('.newyear-wish')) tile.setAttribute('aria-checked', String(tile === lower.querySelectorAll('.newyear-wish')[rules().wishes.findIndex((wish) => wish.id === id)]));
    hint.hidden = false;
  }

  function fillAll() {
    fillCount();
    fillLower();
    if (view.eve && midnight !== Infinity) midnight = view.midnightAt;
    fillClock(view.eve && midnight !== Infinity ? midnight - serverNow() : 0);
  }

  // A tap in the sky: today's firework there, or, once it is lit, one more
  // for the player's own eyes. Without a wish the tiles light up instead.
  let sending = false;
  stage.addEventListener('click', async (event) => {
    if (showing || sending) return;
    const box = world.getBoundingClientRect();
    // From the keyboard, the middle of the sky.
    const x = event.detail === 0 ? 50 : ((event.clientX - box.left) / box.width) * 100;
    const row = event.detail === 0 ? 30 : ((event.clientY - box.top) / box.height) * SIZE;
    const y = Math.min(100, Math.max(0, ((row - ROWS[0]) / (ROWS[1] - ROWS[0])) * 100));
    const place = placeOf({ x, y });
    if (view.lit) {
      if (inAir < IN_AIR) launch(place, rules().wishes[Math.floor(Math.random() * rules().wishes.length)], { own: true });
      return;
    }
    if (!picked) {
      lower.classList.remove('newyear-lower--ask');
      void lower.offsetWidth;
      lower.classList.add('newyear-lower--ask');
      return;
    }
    const wish = wishOf(picked);
    sending = true;
    hint.hidden = true;
    quietUntil = Date.now() + 2800;
    launch(place, wish, { name: state.character.name, power: 1.3, grand: true, own: true });
    try {
      const data = await call('POST', '/api/newyear', { wish: picked, x, y });
      view = data.newyear;
      sky = data.sky;
      picked = null;
      showTab();
      later(() => fillAll(), motionOn() ? 900 : 0);
    } catch (error) {
      toast(error.message);
      fillLower();
    } finally {
      sending = false;
    }
  });

  fillAll();
  const dialog = openSheet(root);
  dialog.classList.add('sheet--newyear');
  const clockTimer = setInterval(tick, 200);
  later(others, 700);
  later(ask, ASK_MS);
  shown = { show };
  afterSheet(() => {
    clearInterval(clockTimer);
    for (const timer of timers) clearTimeout(timer);
    timers = [];
    drawn.clear();
    dialog.classList.remove('sheet--newyear');
    shown = null;
    // Closed in the middle of the show: the second day has come all the same,
    // and the window does not open again by itself for it.
    if (midnight === Infinity && view?.eve) turnYear();
    narrateSoon();
  });
}

// The event at its second day: its firework waits. The page knows it by
// itself, so midnight asks nothing of the server.
function turnYear() {
  view = { ...view, eve: false, other: Boolean(view.lit), lit: null, until: null };
  const mine = state.character?.newyear;
  if (mine) Object.assign(mine, { eve: false, lit: false });
  showTab();
}

// The tab on the left edge on both days, gold and glowing while today's
// firework waits.
let tab = null;
function showTab() {
  if (!tab) return;
  tab.hidden = !view;
  if (!view) return;
  tab.classList.toggle('streak-tab--waiting', !view.lit);
  tab.setAttribute('aria-label', view.lit ? words().tabLit : words().tab);
}

export function mountNewYearTab(screen) {
  if (tab) return;
  const edge = screen.querySelector('.edge-tabs--left');
  if (!edge) return;
  tab = h('button', { type: 'button', class: 'streak-tab newyear-tab', hidden: true, onClick: (event) => withButton(event.currentTarget, openFromTab) }, icon('firework', { size: 16 }));
  edge.append(tab);
}

async function load() {
  const data = await call('GET', '/api/newyear');
  view = data.newyear;
  sky = data.sky;
  // The character's own view may come from before the event began.
  if (view && state.character && !state.character.newyear?.on) state.character.newyear = { wishes: [], ...state.character.newyear, on: true, eve: view.eve, lit: Boolean(view.lit) };
  showTab();
}

async function openFromTab() {
  await load();
  offered = true;
  if (view) openNewYear();
  else closeSheet();
}

// The narrator's part before the window (narrator.js): during the
// introduction it does not open by itself at all (its tab does). It never
// opens over another line of his, on the screen or due here: over a pointer it
// hid the place lit up and the parchment, and he read on under it
// (27.12.2026). Nor right after one, as another of the same part may follow:
// only once he has been silent for QUIET seconds. The day's own card comes
// before it too, but for that one the window waits CARD_WAIT seconds, no
// longer, as another chapter may hold it back, and on a page nobody has
// touched yet it waits for a touch.
const QUIET = 3;
const CARD_WAIT = 8;
let quiet = 0;
let waited = 0;
function narratorFirst() {
  const read = state.character.tutorial;
  if (!Array.isArray(read)) return false;
  if (!read.includes('ending')) return true;
  const card = view.eve ? 'newyear-eve' : 'newyear-midnight';
  const line = narratorLine();
  if (line && line !== card) {
    quiet = 0;
    return true;
  }
  quiet += 1;
  return read.includes(card) ? quiet < QUIET : (waited += 1) <= CARD_WAIT;
}

// The event's day by the Polish calendar and the server's clock: "eve",
// "day", or null on any other; looked up once a minute.
const POLISH_DAY = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', timeZone: 'Europe/Warsaw' });
let today = null;
let todayMinute = 0;
function eventDay() {
  const minute = Math.floor(serverNow() / 60000);
  if (minute !== todayMinute) {
    todayMinute = minute;
    today = { '31/12': 'eve', '01/01': 'day' }[POLISH_DAY.format(minute * 60000)] ?? null;
  }
  return today;
}

// A page left open as the day changes. The event's first midnight asks the
// server anew, the pages spread over ASK_SPREAD so they do not all ask at
// once; the second day's firework and the end the page knows by itself.
const ASK_SPREAD = 20000;
function turnDay(day) {
  const mine = state.character.newyear;
  if (!day) {
    view = null;
    if (mine) mine.on = false;
  } else if (!view) {
    asked = false;
    offered = false;
    waited = 0;
    retryAt = Date.now() + Math.random() * ASK_SPREAD;
  } else if (day === 'day' && view.eve) {
    turnYear();
    offered = false;
    waited = 0;
  }
  showTab();
}

// The window offered by itself, once a visit, while today's firework waits:
// asked for once, and anew as its day comes (turnDay), and opened at the
// first moment with nothing else on the screen, after the windows of the
// days. Called every second (app.js).
let asked = false;
let offered = false;
let retryAt = 0;
// The event's day as the page last asked or turned it.
let known = null;
// Each character its own fireworks: another character played, asked anew.
let owner = null;
export function offerNewYear() {
  if (!state.character || !state.content?.winter?.newyear) return;
  if (state.character.name !== owner) {
    owner = state.character.name;
    asked = false;
    offered = false;
    view = null;
    picked = null;
    retryAt = 0;
    waited = 0;
    quiet = 0;
    showTab();
  }
  // Not under an open window, which counts to midnight itself, nor on the
  // test version, whose two days go round in ten minutes.
  if (asked && !shown && known !== eventDay() && !view?.key.startsWith('test')) {
    known = eventDay();
    turnDay(known);
  }
  if (offered) return;
  if (!asked) {
    if (Date.now() < retryAt) return;
    asked = true;
    known = eventDay();
    load().catch(() => {
      asked = false;
      retryAt = Date.now() + 60000;
    });
    return;
  }
  if (!view || view.lit || shown || !streakSettled() || !winterSettled()) return;
  if (narratorFirst()) return;
  if (document.querySelector('dialog[open]') || !document.querySelector('#toast')?.hidden) return;
  offered = true;
  openNewYear();
}

// The lines under the week's on the Walka screen, after Andrzejki's omens
// (andrzejki.js, omenLines): each wish still running, its premium and the
// hour it ends; none when none runs.
export function wishLines(character = state.character) {
  const wishes = character?.newyear?.wishes ?? [];
  if (!state.content?.winter?.newyear) return [];
  return wishes.map(({ id, name, short, until }) => {
    const { burst, color } = wishOf(id);
    return h(
      'p',
      { class: 'omen-line omen-line--wish' },
      h('span', { class: 'omen-line-art' }, burstPicture(burst, color, 19)),
      h(
        'span',
        { class: 'omen-line-text' },
        h('strong', { class: 'omen-line-name', text: words().running.replace('{wish}', name) }),
        ` · ${short} · ${t('do {time}', { time: timeFormat.format(new Date(until)) })}`,
      ),
    );
  });
}
