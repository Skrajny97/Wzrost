// What the game's moving things cost in Safari's engine (22.12.2026, the
// players: „gra się zacina, szczególnie na iOS”): the screens that stand
// still under the glows and the snow, the Walka scene alone and with a
// Drużyna, and the mounts, a horse beside the Smok, one and five of them,
// with auras and without, and five Turonie, five Biesy and both beside two
// Smoki. For each it measures the processor time the page's
// own thread and the browser's other threads use in a second of the game
// (from /proc; this WebKit draws on the processor too), then how many frames
// a second the page gets, and for the Smok whether the worker draws it
// (flight-stage.js), whether its pictures come at their pace, also after the
// page was hidden, and whether the screen shows them: in the pictures of the
// screen taken one after another, before the page is hidden and after it comes
// back, no black box stands in their place. That the mounts move is looked at
// on a screen of its own („Ruch na ekranie”, virtual-screen.mjs), as a page's
// screenshot does not always show what the graphics alone move. One picture of each moment is kept
// (seen-*.png). Mounts that are gone from the page are told as such, never as
// a number, and so is a page that fell. Faults made on purpose show in each
// run that the tool sees them. The variants take turns, several rounds, each
// in a browser of its own, and cost.md has the medians.
//
// Playwright's WebKit on Linux has Safari's way of working out styles,
// layout and what must be drawn anew, so it shows which things keep the page
// busy and in what proportion. It is not an iPhone: it draws with another
// library and without a phone's graphics chip, so it does not tell the frame
// rate, the heat or the memory of a real one.
//
// Run by the "iPhone (WebKit)" workflow with `what: measure` (and `only`: the
// parts of the screens' names, by commas), or on a Linux computer against the
// game running locally (wrangler dev), from the repo folder whose local D1 it
// uses:
//   BROWSER=chromium BASE=http://localhost:8787 node tools/webkit-cost.mjs
// Another browser or database: local-game.mjs.

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ENGINE, IPHONE, openBrowser, sql } from './local-game.mjs';
import { virtualScreen } from './virtual-screen.mjs';

const BASE = process.env.BASE ?? 'https://127.0.0.1:8787';
const OUT = process.env.OUT ?? 'checks/iphone-cost';
const ROUNDS = Number(process.env.ROUNDS || 3);
const SECONDS = Number(process.env.SECONDS || 5);
// No new page after this many minutes.
const MINUTES = Number(process.env.MINUTES || 30);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map((part) => part.trim()) : null;
mkdirSync(OUT, { recursive: true });

// ---- The processor time of the browser's threads ----

const TICKS = Number(execFileSync('getconf', ['CLK_TCK']));
const stat = (path) => {
  const text = readFileSync(path, 'utf8');
  const rest = text.slice(text.lastIndexOf(')') + 2).split(' ');
  return { parent: Number(rest[1]), name: text.slice(text.indexOf('(') + 1, text.lastIndexOf(')')), ms: ((Number(rest[11]) + Number(rest[12])) * 1000) / TICKS };
};
const numbers = (path) => readdirSync(path).filter((name) => /^\d+$/.test(name));
// The time (ms) every thread of the browser's processes has used, by its
// number, with its name; the first thread of a web process, where the page's
// scripts, styles, layout and the lists of what to draw are worked out, is
// "page".
function threads() {
  const all = new Map();
  // A Mac has no /proc: everything but these times is measured there.
  if (!existsSync('/proc/self/stat')) return all;
  for (const pid of numbers('/proc')) {
    try {
      all.set(Number(pid), stat(`/proc/${pid}/stat`));
    } catch {
      // Gone meanwhile.
    }
  }
  const under = (pid) => {
    for (let at = all.get(pid); at; at = all.get(at.parent)) if (at.parent === process.pid) return true;
    return false;
  };
  const found = new Map();
  for (const [pid, { name: own }] of all) {
    if (!under(pid) && !/webkit|minibrowser|wpe/i.test(own)) continue;
    try {
      for (const thread of numbers(`/proc/${pid}/task`)) {
        const { name, ms } = stat(`/proc/${pid}/task/${thread}/stat`);
        const first = Number(thread) === pid;
        found.set(Number(thread), { ms, name: first && /WebProc|WebKitWeb|WPEWebProcess|renderer/i.test(own) ? 'page' : first ? `(${own})` : name.replace(/[-:]?\d+$/, '') });
      }
    } catch {
      // Gone meanwhile.
    }
  }
  return found;
}
// The time a second of the game takes: { page, other, by: each thread's name }.
async function cpu(page, seconds) {
  const before = threads();
  const started = performance.now();
  await page.waitForTimeout(seconds * 1000);
  const took = (performance.now() - started) / 1000;
  const by = {};
  for (const [thread, now] of threads()) {
    const used = (now.ms - (before.get(thread)?.ms ?? 0)) / took;
    if (used >= 1) by[now.name] = (by[now.name] ?? 0) + used;
  }
  const all = Object.values(by).reduce((sum, ms) => sum + ms, 0);
  return { page: by.page ?? 0, other: all - (by.page ?? 0), by };
}

// ---- The character ----

// One pixel a point, not the phone's three: here the processor puts the
// picture of the screen together in place of a graphics chip, and at three it
// did nothing else, so the page got eight frames a second and all else less
// than its own.
const phone = { ...IPHONE, deviceScaleFactor: Number(process.env.SCALE || 1) };
const stamp = Date.now().toString(36).slice(-6);
const login = `pomiar${stamp}`;
const name = `Pomiarowa${stamp.replace(/\d/g, (digit) => 'abcdefghij'[digit])}`.slice(0, 20);
let version = '';
let signedIn;
{
  const browser = await openBrowser();
  version = browser.version();
  const context = await browser.newContext(phone);
  const first = await context.newPage();
  await first.goto(BASE);
  const api = (method, url, body) =>
    first.evaluate(
      async ({ method: how, url: where, body: what }) => {
        const response = await fetch(where, { method: how, headers: { 'Content-Type': 'application/json' }, body: what === undefined ? undefined : JSON.stringify(what) });
        return { status: response.status, answer: await response.json().catch(() => null) };
      },
      { method, url, body },
    );
  const must = async (...call) => {
    const { status, answer } = await api(...call);
    if (status >= 400) throw new Error(`${call[1]}: ${status} ${JSON.stringify(answer).slice(0, 200)}`);
    return answer;
  };
  const pass = 'pomiargry1';
  await must('POST', '/api/auth/register', { login, email: `${login}@pomiar.invalid`, password: pass, adult: true });
  await sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await must('POST', '/api/auth/login', { identifier: login, password: pass });
  await must('POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
  const worn = { owned: ['aura-wrath', 'trail-fire', 'fox', 'sabertooth'], aura: 'aura-wrath', trail: 'trail-fire', pet: 'fox', mountSkin: 'sabertooth' };
  await sql(`UPDATE characters SET level = 146, class_level = 99, tutorial = NULL, cosmetics = '${JSON.stringify(worn)}', settlement = json_set(COALESCE(settlement, '{}'), '$.mount', 3) WHERE name = '${name}'`);
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  await must('POST', '/api/hunts', { areaId: 'windfalls-edge', minutes: 480 });
  signedIn = await context.storageState();
  await browser.close();
}

// The others of a Drużyna, as the server names those on the way.
const mate = (classId, appearance, mount, mountSkin, aura, trail, pet) => ({ classId, appearance, skin: 'light', evolution: null, mount, mountSkin, aura, trail, pet, pets: [pet] });
const PARTY = [
  mate('archer', 'female', 'steed', 'bison', 'aura-ember', 'trail-light', 'fox'),
  mate('mage', 'male', 'horse', null, 'aura-spell', 'trail-frost', 'mossling'),
  mate('cleric', 'female', 'pony', null, 'aura-radiance', 'trail-forest', 'raven'),
  mate('shadow', 'male', 'steed', 'reindeer', 'aura-system', 'trail-shadow', 'cat'),
];
const PLAIN = { aura: null, trail: null, pet: null, pets: [], mountSkin: null };
// Five riding the same, with auras of their own or none.
const AURAS = ['aura-wrath', 'aura-ember', 'aura-spell', 'aura-radiance', 'aura-system'];
const five = (mountSkin, lit) => PARTY.map((one, index) => ({ ...one, ...PLAIN, mount: 'steed', mountSkin, aura: lit ? AURAS[index + 1] : null }));
// Each on another: the character's own mount first, then the others'.
const mixed = (skins, lit) => ({ snow: false, own: { ...PLAIN, mountSkin: skins[0], aura: lit ? AURAS[0] : null }, mount: { id: 'steed' }, party: five(null, lit).map((one, index) => ({ ...one, mountSkin: skins[index + 1] })) });
const TALES = ['turon', 'dragon', 'bies', 'turon', 'dragon'];
const riding = (mountSkin, lit, many) => ({ snow: false, own: { ...PLAIN, mountSkin, aura: lit ? AURAS[0] : null }, mount: { id: 'steed' }, party: many ? five(mountSkin, lit) : null });

// The older mounts, one of each of five kinds (null: the steed itself).
const KINDS = ['stag', 'reindeer', null, 'bison', 'sabertooth'];

// ---- The screens and their variants ----

// Styles of a variant go through the page's own sheet, as its policy lets
// no other in.
const styles = (...rules) => `(() => { const sheet = [...document.styleSheets].find((one) => one.href?.includes('styles.css')); for (const rule of ${JSON.stringify(rules)}) sheet.insertRule(rule, sheet.cssRules.length); })();`;
const REST = styles('.guild-help-bubble, .streak-tab--waiting, .activity--done, .guild-help-bubble::before, .guild-help-bubble::after { animation: none !important }');
const BUBBLE = "(() => { const bubble = document.querySelector('.guild-help-bubble'); bubble.hidden = false; bubble.lastElementChild.textContent = '3'; })();";
const NIGHT = "(() => { const stage = document.querySelector('.scene-walk'); stage.classList.remove('scene--dawn', 'scene--day', 'scene--dusk'); stage.classList.add('scene--night'); })();";
// The mounts drawn as they were before their new walks (strip.js): eight
// pictures in a row behind the mount's box, which the page's thread moves
// eight times a second, and the rider with them.
const OLD_WAY = `(async () => {
  const rides = await Promise.all([...document.querySelectorAll('.scene-ride')].map(async (ride) => ({
    people: ride.querySelectorAll('.scene-ride-rider'),
    rows: await Promise.all([...ride.querySelectorAll('.scene-strip')].map(async (strip) => {
      const box = strip.parentElement;
      const width = box.clientWidth;
      const [across, down] = [Math.round(parseFloat(strip.style.width) / width), Math.round(parseFloat(strip.style.height) / box.clientHeight)];
      const [wide, tall] = [strip.width / across, strip.height / down];
      const row = Object.assign(document.createElement('canvas'), { width: 8 * wide, height: tall });
      for (let at = 0; at < 8; at += 1) {
        const one = Math.floor((at * across * down) / 8);
        row.getContext('2d').drawImage(strip, (one % across) * wide, Math.floor(one / across) * tall, wide, tall, at * wide, 0, wide, tall);
      }
      const address = URL.createObjectURL(await new Promise((done) => row.toBlob(done)));
      return { box, strip, width, address };
    })),
  })));
  for (const one of document.getAnimations()) if (one.constructor.name === 'Animation' && one.effect.target?.closest?.('.scene-ride')) one.cancel();
  for (const { rows } of rides) {
    for (const { box, strip, width, address } of rows) {
      strip.remove();
      box.style.background = 'url(' + address + ') 0px 0px / ' + 8 * width + 'px 100% no-repeat';
    }
  }
  let at = 0;
  setInterval(() => {
    at = (at + 1) % 8;
    for (const { rows, people } of rides) {
      for (const { box, width } of rows) box.style.backgroundPosition = -at * width + 'px 0px';
      for (const person of people) person.style.transform = 'translate(0px, ' + (at % 4 < 2 ? 0 : 1) + 'px)';
    }
  }, 125);
})();`;
// A moment between two places of a strip, in which the screen can show halves
// of two pictures, as it was at first.
const SLIVER = `setInterval(() => {
  for (const one of document.getAnimations()) {
    if (!one.effect.target?.matches?.('.scene-strip') || one.slit) continue;
    one.slit = true;
    const steps = one.effect.getKeyframes();
    one.effect.setKeyframes(steps.map(({ transform, offset }, at) => ({ transform, offset: steps[at + 1]?.offset === offset ? offset - 0.002 : offset })));
  }
}, 200);`;
// Strips that stand empty for a moment, as after the scene was drawn anew.
const GONE_FOR_A_MOMENT = `setInterval(() => {
  for (const strip of document.querySelectorAll('.scene-strip')) {
    if (strip.width === 0) continue;
    const kept = Object.assign(document.createElement('canvas'), { width: strip.width, height: strip.height });
    kept.getContext('2d').drawImage(strip, 0, 0);
    strip.width = 0;
    setTimeout(() => {
      Object.assign(strip, { width: kept.width, height: kept.height });
      strip.getContext('2d').drawImage(kept, 0, 0);
    }, 50);
  }
}, 1500);`;
// The steps of the graphics made to stand.
const STOPPED = "for (const one of document.getAnimations()) if (one.effect.target?.matches?.('.scene-strip')) one.pause();";
// Before the page's own scripts: no worker for the flight.
const NO_WORKER = 'delete window.Worker;';

// Each variant: how the character and its Drużyna look (`look`, over the
// screen's), what is done to the page before its scripts (`init`) and once it
// stands (`run`), and whether a flight is looked at (`flight`) or a walk that
// the graphics step (`walk`). A screen looked at as such (`onScreen`) is not
// measured; there `stands` is a variant that must not move, and `changed` one
// that a page drawn anew undoes, so it is not looked at after its return. Nor is
// one looked at all along (`whole`), where `finds` is a fault it must find.
const SCREENS = {
  Dziennik: {
    hash: '#/dziennik',
    look: { snow: false },
    variants: { 'nic się nie rusza': { run: REST }, 'bąbelek pomocy': { run: BUBBLE }, śnieg: { run: REST, look: { snow: true } } },
  },
  Walka: {
    hash: '#/walka',
    look: { snow: false },
    variants: {
      'sam, pieszo': { run: REST, look: { own: PLAIN, mount: null } },
      'sam, pieszo, noc': { run: REST + NIGHT, look: { own: PLAIN, mount: null } },
      'drużyna pięciu z ozdobami': { run: REST, look: { party: PARTY } },
    },
  },
  Wierzchowce: {
    hash: '#/walka',
    look: { snow: false },
    variants: {
      koń: { run: REST, look: riding(null, false, false) },
      Smok: { run: REST, look: riding('dragon', false, false), flight: true, beside: 'koń' },
      'Smok bez wątku': { run: REST, look: riding('dragon', false, false), init: NO_WORKER, flight: true, beside: 'koń' },
      'koń z aurą': { run: REST, look: riding(null, true, false) },
      'Smok z aurą': { run: REST, look: riding('dragon', true, false), flight: true, beside: 'koń z aurą' },
      'pięć koni': { run: REST, look: riding(null, false, true) },
      'pięć Smoków': { run: REST, look: riding('dragon', false, true), flight: true, beside: 'pięć koni' },
      'pięć Smoków bez wątku': { run: REST, look: riding('dragon', false, true), init: NO_WORKER, flight: true, beside: 'pięć koni' },
      'pięć koni z aurami': { run: REST, look: riding(null, true, true) },
      'pięć Smoków z aurami': { run: REST, look: riding('dragon', true, true), flight: true, beside: 'pięć koni z aurami' },
    },
  },
  // The same mounts drawn as before and with their new walks.
  'Nowe kroki': {
    hash: '#/walka',
    look: { snow: false },
    variants: {
      'pięć koni po staremu': { run: REST + OLD_WAY, look: riding(null, false, true) },
      'pięć koni po nowemu': { run: REST, look: riding(null, false, true), walk: true, beside: 'pięć koni po staremu' },
      'pięć różnych po staremu': { run: REST + OLD_WAY, look: mixed(KINDS, false) },
      'pięć różnych po nowemu': { run: REST, look: mixed(KINDS, false), walk: true, beside: 'pięć różnych po staremu' },
      'pięć koni z aurami po staremu': { run: REST + OLD_WAY, look: riding(null, true, true) },
      'pięć koni z aurami po nowemu': { run: REST, look: riding(null, true, true), walk: true, beside: 'pięć koni z aurami po staremu' },
      'pięć różnych z aurami po staremu': { run: REST + OLD_WAY, look: mixed(KINDS, true) },
      'pięć różnych z aurami po nowemu': { run: REST, look: mixed(KINDS, true), walk: true, beside: 'pięć różnych z aurami po staremu' },
    },
  },
  // Whether the screen shows the mounts move: those the page's thread moves
  // must be seen to, those made to stand must not, or the rest means nothing.
  'Ruch na ekranie': {
    hash: '#/walka',
    look: { snow: false },
    onScreen: true,
    variants: {
      'pięć koni po staremu': { run: REST + OLD_WAY, look: riding(null, false, true), changed: true },
      'pięć koni zatrzymanych': { run: REST, fault: STOPPED, look: riding(null, false, true), changed: true, stands: true },
      'pięć koni po nowemu': { run: REST, look: riding(null, false, true) },
      'pięć różnych po nowemu': { run: REST, look: mixed(KINDS, false) },
      'pięć różnych z aurami po nowemu': { run: REST, look: mixed(KINDS, true) },
      'pięć Smoków': { run: REST, look: riding('dragon', false, true) },
      'pięć Turoni': { run: REST, look: riding('turon', false, true) },
      'pięć Biesów': { run: REST, look: riding('bies', false, true) },
    },
  },
  // Whether the screen shows a whole mount at every moment, also when the game
  // draws the scene anew, as it does whenever the character is fetched again.
  'Całe obrazki': {
    hash: '#/walka',
    look: { snow: false },
    whole: true,
    variants: {
      'Rumak z przerwą między obrazkami': { run: REST, look: riding(null, false, false), fault: SLIVER, finds: 'torn' },
      'Rumak pusty przez chwilę': { run: REST, look: riding(null, false, false), fault: GONE_FOR_A_MOMENT, finds: 'empty' },
      Rumak: { run: REST, look: riding(null, false, false) },
      Renifer: { run: REST, look: riding('reindeer', false, false) },
      'Jeleń z aurą': { run: REST, look: riding('stag', true, false) },
      Smok: { run: REST, look: riding('dragon', false, false), flight: true },
      'Turoń': { run: REST, look: riding('turon', false, false), flight: true },
      Bies: { run: REST, look: riding('bies', false, false), flight: true },
    },
  },
  // The Turoń and the Bies walk on canvases as the Smok flies.
  'Wierzchowce z podań': {
    hash: '#/walka',
    look: { snow: false },
    variants: {
      'pięć koni obok': { run: REST, look: riding(null, false, true) },
      'pięć Turoni': { run: REST, look: riding('turon', false, true), flight: true, beside: 'pięć koni obok' },
      'pięć Biesów': { run: REST, look: riding('bies', false, true), flight: true, beside: 'pięć koni obok' },
      'dwa Turonie, Bies i dwa Smoki': { run: REST, look: mixed(TALES, false), flight: true, beside: 'pięć koni obok' },
      'pięć koni z aurami obok': { run: REST, look: riding(null, true, true) },
      'pięć Turoni z aurami': { run: REST, look: riding('turon', true, true), flight: true, beside: 'pięć koni z aurami obok' },
      'pięć Biesów z aurami': { run: REST, look: riding('bies', true, true), flight: true, beside: 'pięć koni z aurami obok' },
      'dwa Turonie, Bies i dwa Smoki z aurami': { run: REST, look: mixed(TALES, true), flight: true, beside: 'pięć koni z aurami obok' },
    },
  },
};

// What the canvases of the flights show, looked at in each frame of the page
// for `ms`: who draws them, how many pictures a second come and how long one
// stood at the longest.
const flights = (ms) =>
  new Promise((resolve) => {
    const seen = [...document.querySelectorAll('canvas.scene-ride-mount')].map((canvas) => {
      let worker = false;
      try {
        // A canvas handed over to a worker gives the page no context.
        worker = canvas.getContext('2d') === null;
      } catch {
        worker = true;
      }
      const probe = document.createElement('canvas');
      probe.width = Math.ceil(canvas.width / 4);
      probe.height = Math.ceil(canvas.height / 4);
      return { canvas, worker, look: probe.getContext('2d', { willReadFrequently: true }), last: null, since: 0, changes: 0, longest: 0 };
    });
    const begun = performance.now();
    const step = (time) => {
      for (const one of seen) {
        const { width, height } = one.look.canvas;
        one.look.clearRect(0, 0, width, height);
        one.look.drawImage(one.canvas, 0, 0, width, height);
        const { data } = one.look.getImageData(0, 0, width, height);
        let sum = 0;
        for (let at = 0; at < data.length; at += 4) sum = (Math.imul(sum, 31) + data[at] + data[at + 1] * 7 + data[at + 3] * 13) | 0;
        if (one.last === null) one.since = time;
        else if (sum !== one.last) one.changes += 1;
        one.longest = Math.max(one.longest, time - one.since);
        if (sum !== one.last) one.since = time;
        one.last = sum;
      }
      if (time - begun < ms) requestAnimationFrame(step);
      else resolve(seen.map(({ worker, changes, longest }) => ({ worker, pictures: (changes * 1000) / ms, longest })));
    };
    requestAnimationFrame(step);
  });
// Faults made on purpose, to see that the tool tells them: a black box under
// each mount, as canvases came in WebKit, and all the mounts taken away.
const BLACK_BOX = "for (const one of document.querySelectorAll('canvas.scene-ride-mount, .scene-strip')) one.style.background = '#000';";
const TAKEN_AWAY = "for (const one of document.querySelectorAll('.scene-ride')) one.remove();";
// The mounts drawn on canvases of their own.
const FLOWN = ['dragon', 'turon', 'bies'];
// What the strips of the walks do, looked at in each frame of the page for
// `ms`: how many hold their pictures and how many of these go by in a second.
const walks = (ms) =>
  new Promise((resolve) => {
    const seen = [...document.querySelectorAll('.scene-strip')].map((strip) => ({ strip, last: null, changes: 0 }));
    const begun = performance.now();
    const step = (time) => {
      for (const one of seen) {
        const now = getComputedStyle(one.strip).transform;
        if (one.last !== null && now !== one.last) one.changes += 1;
        one.last = now;
      }
      if (time - begun < ms) requestAnimationFrame(step);
      else resolve(seen.map(({ strip, changes }) => ({ full: strip.width > 0, pictures: (changes * 1000) / ms })));
    };
    requestAnimationFrame(step);
  });
// The mounts alone on the screen, or all of it again: one picture unlike the
// one before then shows that it is the mounts that move.
const alone = (on) => {
  const sheet = [...document.styleSheets].find((one) => one.href?.includes('styles.css'));
  // It stays in one place of the window, whatever comes above it. The page
  // does not scroll meanwhile: WebKit shows what is fixed for one frame where
  // the page was before, a whole mount thirty pixels too low (23.12.2026).
  const width = document.querySelector('.scene-walk').clientWidth;
  if (on) for (const rule of [`body .scene-walk { position: fixed !important; top: 150px !important; left: 10px !important; width: ${width}px !important }`, 'html, body { overflow: hidden !important; height: 100% !important }', 'html, body { background: #101810 !important }', 'body * { visibility: hidden !important }', 'body .scene-ride-mount, body .scene-ride-mount * { visibility: visible !important }']) sheet.insertRule(rule, sheet.cssRules.length);
  else for (let last = 0; last < 5; last += 1) sheet.deleteRule(sheet.cssRules.length - 1);
  if (on) scrollTo(0, 0);
};
// How much of a picture of the scene (base64) is quite black.
const blackness = async (base64) => {
  const image = new Image();
  image.src = `data:image/png;base64,${base64}`;
  await image.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  let black = 0;
  for (let at = 0; at < data.length; at += 4) if (data[at] + data[at + 1] + data[at + 2] === 0) black += 1;
  return black / (data.length / 4);
};
// Where more of the scene is black than this, a flight's canvas came as a
// black box (it is a third of the scene; the pictures' own black under 0.05).
const BLACK = 0.2;
const LOOKS = 12;
// A variant's name as a file's.
const plain = (name) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
// The page as hidden, or in view again, for its own scripts.
const hide = (hidden) => {
  Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
  Object.defineProperty(document, 'visibilityState', { value: hidden ? 'hidden' : 'visible', configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
};

// The `wanted` flights or walks of a page: their pictures, and the scene on
// the screen before the page is hidden and after it comes back.
async function lookAt(browser, page, variant, wanted, { walk, fault, faultAfter }) {
  const look = walk ? walks : flights;
  const eye = await browser.newPage();
  const most = (list, key) => Math.max(0, ...list.map((one) => one[key]));
  const least = (list, key) => Math.min(...list.map((one) => one[key]));
  const there = (list, when) => {
    if (list.length < wanted) throw new Error(`wierzchowców nie ma na stronie (${when} jest ich ${list.length}, a powinno być ${wanted})`);
    return list;
  };
  const boxes = async (when) => {
    const clip = await page.locator('.scene-walk').boundingBox();
    let black = 0;
    for (let taken = 0; taken < LOOKS; taken += 1) {
      const picture = await page.screenshot({ clip });
      const dark = (await eye.evaluate(blackness, picture.toString('base64'))) > BLACK;
      if (dark) black += 1;
      // The first one is kept, or the first with a black box.
      if (taken === 0 || (dark && black === 1)) writeFileSync(join(OUT, `seen-${plain(variant)}-${when}.png`), picture);
      await page.waitForTimeout(170);
    }
    return black;
  };
  if (fault) await page.evaluate(fault);
  const first = there(await page.evaluate(look, 4000), 'przed ukryciem strony');
  const before = await boxes('przed');
  await page.evaluate(hide, true);
  await page.waitForTimeout(600);
  const hidden = await page.evaluate(look, 1500);
  await page.evaluate(hide, false);
  // The page asks how things stand and may draw the scene anew.
  await page.waitForTimeout(1500);
  if (faultAfter) await page.evaluate(faultAfter);
  const after = await boxes('po');
  const again = there(await page.evaluate(look, 2000), 'po powrocie na stronę');
  const seen = { of: first.length, pictures: least(first, 'pictures'), blackBefore: before, hidden: most(hidden, 'pictures'), again: least(again, 'pictures'), blackAfter: after };
  if (walk) return { ...seen, full: first.filter((one) => one.full).length, held: hidden.filter((one) => one.full).length, back: again.filter((one) => one.full).length };
  return { ...seen, worker: first.filter((one) => one.worker).length, longest: most(first, 'longest') };
}

// The character's answers from the server with another look on them.
async function dress(page, look, count = () => {}) {
  await page.route(/\/api\/character$/, async (route) => {
    count();
    const response = await route.fetch();
    const answer = await response.json().catch(() => null);
    const character = answer?.character;
    if (character) {
      character.winterLook = Boolean(look.snow);
      if (look.own) Object.assign(character.cosmetics, look.own);
      if (look.mount !== undefined) character.mount = look.mount;
      if (character.activity) {
        character.activity.companions = [];
        character.activity.party = look.party ? { walkers: look.party } : null;
      }
    }
    await route.fulfill({ response, json: answer });
  });
}

// Whether a look put on so stays on once the page was hidden and came back:
// with the game's service worker and without it, how many answers of the
// server came to the page, how many of them went through `dress` and how many
// the service worker gave.
async function whoAnswers(serviceWorkers) {
  const browser = await openBrowser();
  try {
    const context = await browser.newContext({ ...phone, storageState: signedIn, serviceWorkers });
    const page = await context.newPage();
    let seen = { came: 0, dressed: 0, worker: 0 };
    page.on('response', (response) => {
      if (!/\/api\/character$/.test(response.url())) return;
      seen.came += 1;
      if (response.fromServiceWorker()) seen.worker += 1;
    });
    await dress(page, riding('dragon', false, false), () => (seen.dressed += 1));
    await page.goto(`${BASE}/#/walka`);
    await page.waitForSelector('.scene-walk', { timeout: 60000 });
    await page.waitForTimeout(4000);
    // It takes the page over once it is installed, on a busy computer not at once.
    const cared = serviceWorkers === 'allow' && (await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 30000 }).then(() => true, () => false));
    const before = { ...seen, flown: await page.locator('canvas.scene-ride-mount').count() };
    seen = { came: 0, dressed: 0, worker: 0 };
    await page.evaluate(hide, true);
    await page.waitForTimeout(600);
    await page.evaluate(hide, false);
    await page.waitForTimeout(4000);
    return { serviceWorkers, cared, before, after: { ...seen, flown: await page.locator('canvas.scene-ride-mount').count() } };
  } finally {
    await browser.close().catch(() => {});
  }
}
const answers = [];

// A screen of the game in a browser, with the look put on, its dialogs closed
// and its scene in the middle.
async function openPage(browser, setting, look, { init = null, run = '' }, crashed) {
  // Without the game's service worker, as Playwright advises where requests
  // are answered in the server's place. Whether it was what took the look
  // off after the page came back (22.12.2026), whoAnswers tells.
  const context = await browser.newContext({ ...phone, storageState: signedIn, serviceWorkers: 'block' });
  const page = await context.newPage();
  page.on('crash', crashed);
  if (init) await page.addInitScript(init);
  await dress(page, look);
  await page.goto(`${BASE}/${setting.hash}`);
  await page.waitForSelector(setting.hash === '#/walka' ? '.scene-walk' : '#view-game:not([hidden]) .page-title', { timeout: 60000 });
  await page.waitForTimeout(4000);
  await page.evaluate(() => {
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    document.querySelector('.scene')?.scrollIntoView({ block: 'center' });
  });
  await page.evaluate(run);
  await page.waitForTimeout(3000);
  return page;
}

const results = [];
const failures = [];
async function measure(screen, setting, variant) {
  const { run = '', init = null, flight = false, walk = false, fault = null, faultAfter = null } = setting.variants[variant];
  const look = { ...setting.look, ...setting.variants[variant].look };
  const browser = await openBrowser();
  let fell = false;
  try {
    const page = await openPage(browser, setting, look, { init, run }, () => (fell = true));
    const used = await cpu(page, SECONDS);
    const frames = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const times = [];
          const step = (time) => {
            times.push(time);
            if (time - times[0] < 3000) requestAnimationFrame(step);
            else {
              const gaps = times.slice(1).map((at, index) => at - times[index]).sort((a, b) => a - b);
              resolve({ fps: (gaps.length * 1000) / (times.at(-1) - times[0]), slow: gaps[Math.floor(gaps.length * 0.95)] });
            }
          };
          requestAnimationFrame(step);
        }),
    );
    const row = { screen, variant, ...used, ...frames };
    if (flight || walk) {
      try {
        const wanted = [look.own, ...(look.party ?? [])].filter((one) => walk || FLOWN.includes(one?.mountSkin)).length;
        row[walk ? 'walk' : 'flight'] = await lookAt(browser, page, variant, wanted, { walk, fault, faultAfter });
      } catch (error) {
        if (fell) throw error;
        failures.push({ screen, variant, why: String(error.message).split('\n')[0] });
      }
    }
    results.push(row);
    const by = Object.entries(used.by).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([thread, ms]) => `${thread} ${ms.toFixed(0)}`);
    console.log(`${screen} | ${variant}: strona ${used.page.toFixed(0)} ms/s, reszta ${used.other.toFixed(0)} ms/s, ${frames.fps.toFixed(0)} kl./s (${by.join(', ')})${row.flight ?? row.walk ? ` ${JSON.stringify(row.flight ?? row.walk)}` : ''}`);
    if (!shots.has(`${screen}${variant}`)) {
      shots.add(`${screen}${variant}`);
      await page.screenshot({ path: join(OUT, `cost-${shots.size}.png`) }).catch(() => {});
    }
  } catch (error) {
    const why = fell ? 'strona padła' : String(error.message).split('\n')[0];
    failures.push({ screen, variant, why });
    console.log(`✖ ${screen} | ${variant}: ${why}`);
  } finally {
    await browser.close().catch(() => {});
  }
}
const shots = new Set();

// Where the page begins on the screen.
async function cornerOf(screen, page) {
  await page.evaluate(() => {
    const strip = Object.assign(document.createElement('div'), { id: 'corner' });
    strip.style.cssText = 'position:fixed;inset:0 0 auto 0;height:12px;background:#f0f;z-index:99999';
    document.body.append(strip);
  });
  await page.waitForTimeout(500);
  const corner = screen.corner();
  await page.evaluate(() => document.querySelector('#corner').remove());
  if (!corner) throw new Error('strony nie widać na ekranie');
  return corner;
}

// What the screen shows of a variant, the mounts alone on it: how many of its
// grabs, an eighth of a second apart, are unlike the one before.
const GRABS = 24;
const motions = [];
async function watch(screen, setting, variant) {
  const { run = '', fault = '', stands = false, changed = false } = setting.variants[variant];
  let browser = null;
  try {
    browser = await openBrowser(screen.display);
    const page = await openPage(browser, setting, { ...setting.look, ...setting.variants[variant].look }, { run }, () => {});
    const grabs = async () => {
      const corner = await cornerOf(screen, page);
      await page.evaluate(alone, true);
      await page.waitForTimeout(500);
      const scene = await page.locator('.scene-walk').boundingBox();
      const box = { x: Math.round(corner.x + scene.x), y: Math.round(corner.y + scene.y), width: Math.floor(scene.width), height: Math.floor(scene.height) };
      let [moved, most, last] = [0, 0, screen.grab(box)];
      for (let taken = 0; taken < GRABS; taken += 1) {
        await page.waitForTimeout(125);
        const now = screen.grab(box);
        let other = 0;
        for (let at = 0; at < now.length; at += 3) if (now[at] !== last[at] || now[at + 1] !== last[at + 1] || now[at + 2] !== last[at + 2]) other += 1;
        if (other > 0) moved += 1;
        most = Math.max(most, other);
        last = now;
      }
      // An empty screen does not move either.
      const colors = new Set();
      for (let at = 0; at < last.length; at += 3) colors.add((last[at] << 16) | (last[at + 1] << 8) | last[at + 2]);
      if (colors.size < 10) throw new Error('na ekranie nie widać wierzchowców');
      await page.evaluate(alone, false);
      return { moved, most };
    };
    if (fault) await page.evaluate(fault);
    const before = await grabs();
    let after = null;
    if (!changed) {
      await page.evaluate(hide, true);
      await page.waitForTimeout(2600);
      await page.evaluate(hide, false);
      await page.waitForTimeout(1500);
      after = await grabs();
    }
    const right = stands ? before.moved === 0 : [before, after].every((one) => !one || one.moved >= GRABS * 0.8);
    motions.push({ variant, stands, before, after, right });
  } catch (error) {
    motions.push({ variant, stands, right: false, why: String(error.message).split('\n')[0] });
  } finally {
    await browser?.close().catch(() => {});
  }
  console.log(`Ruch na ekranie | ${JSON.stringify(motions.at(-1))}`);
}
// Whether the screen shows a whole mount at every moment: a walk that the
// graphics step has a known number of pictures, taken one by one first, and
// every grab after that is one of them; a flight, drawn point by point, is only
// looked at for being there. The steps are put a little out of time with the
// screen, so that each moment of a step comes to be seen. With a window WebKit
// on Linux steps on the page's thread; what its graphics thread puts together
// was looked at in a video, by hand (23.12.2026: 8 223 frames, all whole).
const WHOLE_SECONDS = Number(process.env.WHOLE || 60);
// More windows caught half drawn than one in a thousand grabs is no chance.
const HALF_DRAWN = 0.001;
// A window read while it was half drawn, row by row: up to a point, often in
// the middle of a row, the picture that came next, and from it on the one that
// stood before (or the other way), each in its place. Nothing in the game puts
// two pictures together so, as its strips take a picture away with all of it
// out of its place. Null for anything else.
function halfDrawn(points, before, next, width) {
  for (const [above, below] of [[next, before], [before, next]]) {
    let upto = 0;
    while (upto < points.length && points[upto] === above[upto]) upto += 1;
    let from = points.length;
    while (from > 0 && points[from - 1] === below[from - 1]) from -= 1;
    if (from <= upto) return { row: Math.floor(from / 3 / width), column: Math.floor(from / 3) % width };
  }
  return null;
}
// What any other grab is that is none of the `whole` pictures (three numbers a
// point, `width` points a row), all of them the game's: two of them one over
// the other (`rows`) or side by side (`columns`), a whole one in another place
// (`moved`), or unlike the nearest in so many points (`other`).
function oddness(points, whole, width) {
  const height = points.length / 3 / width;
  const same = (one, x, y) => {
    const at = (y * width + x) * 3;
    return points[at] === one[at] && points[at + 1] === one[at + 1] && points[at + 2] === one[at + 2];
  };
  // How far from the beginning, and from the end, each picture has all points.
  const cut = (lines, across, point) => {
    const like = (one, line) => {
      for (let at = 0; at < across; at += 1) if (!point(one, at, line)) return false;
      return true;
    };
    let [first, upto] = [-1, 0];
    let [second, from] = [-1, lines];
    whole.forEach((one, index) => {
      let far = 0;
      while (far < lines && like(one, far)) far += 1;
      if (far > upto) [first, upto] = [index, far];
      let back = lines;
      while (back > 0 && like(one, back - 1)) back -= 1;
      if (back < from) [second, from] = [index, back];
    });
    return first >= 0 && second >= 0 && from <= upto ? { first, second, from, upto } : null;
  };
  const rows = cut(height, width, (one, x, y) => same(one, x, y));
  if (rows) return { kind: 'rows', ...rows };
  const columns = cut(width, height, (one, y, x) => same(one, x, y));
  if (columns) return { kind: 'columns', ...columns };
  // A whole one in another place, part of it perhaps out of the box: fifty
  // points all over it that are not ground.
  const ground = whole[0].subarray(0, 3);
  for (const [index, one] of whole.entries()) {
    const bright = [];
    for (let at = 0; at < one.length; at += 3) if (Math.abs(one[at] - ground[0]) + Math.abs(one[at + 1] - ground[1]) + Math.abs(one[at + 2] - ground[2]) > 60) bright.push(at);
    const marks = bright.filter((_, at) => at % Math.ceil(bright.length / 50) === 0).map((at) => [(at / 3) % width, Math.floor(at / 3 / width), at]);
    for (let down = -100; down <= 100; down += 1) {
      for (let right = -40; right <= 40; right += 1) {
        if (right === 0 && down === 0) continue;
        let fits = 0;
        const all = marks.every(([x, y, at]) => {
          const [column, row] = [x + right, y + down];
          if (column < 0 || column >= width || row < 0 || row >= height) return true;
          const to = (row * width + column) * 3;
          fits += 1;
          return points[to] === one[at] && points[to + 1] === one[at + 1] && points[to + 2] === one[at + 2];
        });
        if (all && fits > marks.length * 0.6) return { kind: 'moved', first: index, right, down };
      }
    }
  }
  let nearest = null;
  whole.forEach((one, index) => {
    const box = { left: width, right: 0, top: height, bottom: 0 };
    let [unlike, most] = [0, 0];
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        if (same(one, x, y)) continue;
        unlike += 1;
        const at = (y * width + x) * 3;
        most = Math.max(most, Math.abs(points[at] - one[at]), Math.abs(points[at + 1] - one[at + 1]), Math.abs(points[at + 2] - one[at + 2]));
        Object.assign(box, { left: Math.min(box.left, x), right: Math.max(box.right, x), top: Math.min(box.top, y), bottom: Math.max(box.bottom, y) });
      }
    }
    if (!nearest || unlike < nearest.unlike) nearest = { first: index, unlike, most, ...box };
  });
  return { kind: 'other', ...nearest };
}
const wholes = [];
async function lookLong(screen, setting, variant) {
  const { run = '', fault = '', finds = null, flight = false } = setting.variants[variant];
  let browser = null;
  try {
    browser = await openBrowser(screen.display);
    const page = await openPage(browser, setting, { ...setting.look, ...setting.variants[variant].look }, { run }, () => {});
    const corner = await cornerOf(screen, page);
    await page.evaluate(alone, true);
    await page.waitForTimeout(500);
    const ride = await page.locator('.scene-ride').first().boundingBox();
    const room = 24;
    const box = { x: Math.max(0, Math.round(corner.x + ride.x) - room), y: Math.round(corner.y + ride.y) - room, width: Math.round(ride.width) + 2 * room, height: Math.round(ride.height) + 2 * room };
    const print = (points) => createHash('md5').update(points).digest('hex');
    const known = new Map();
    const whole = [];
    const strips = (frame) => {
      for (const one of document.getAnimations()) {
        if (!one.effect.target?.matches?.('.scene-strip')) continue;
        if (frame === null) one.play();
        else {
          one.pause();
          one.currentTime = ((frame + 0.5) / 24) * one.effect.getTiming().duration;
        }
      }
    };
    await page.evaluate(() => (document.querySelector('.scene-ride-mount').closest('.scene-ride').style.opacity = 0));
    await page.waitForTimeout(150);
    const nothing = print(screen.grab(box));
    await page.evaluate(() => (document.querySelector('.scene-ride-mount').closest('.scene-ride').style.opacity = ''));
    if (!flight) {
      for (let frame = 0; frame < 24; frame += 1) {
        await page.evaluate(strips, frame);
        await page.waitForTimeout(120);
        // Each is unlike the others and stands still; on a busy computer it
        // comes later.
        let one = screen.grab(box);
        for (let more = 0; more < 40; more += 1) {
          await page.waitForTimeout(40);
          const again = screen.grab(box);
          if (print(again) === print(one) && !known.has(print(one))) break;
          one = again;
        }
        whole.push(one);
        known.set(print(whole.at(-1)), frame);
      }
      await page.evaluate(strips, null);
      if (known.size !== 24) throw new Error(`${known.size} różnych obrazków kroku zamiast 24 (scena narysowana w tym czasie od nowa?)`);
    }
    await page.evaluate(() => {
      window.anew = 0;
      let last = document.querySelector('.scene-ride');
      const step = () => {
        const now = document.querySelector('.scene-ride');
        if (now && now !== last) window.anew += 1;
        last = now ?? last;
        requestAnimationFrame(step);
      };
      step();
      setInterval(() => {
        for (const one of document.getAnimations()) {
          if (!one.effect.target?.matches?.('.scene-strip') || one.drifting) continue;
          one.drifting = true;
          one.effect.updateTiming({ duration: one.effect.getTiming().duration * 1.0137 });
        }
      }, 100);
    });
    if (fault) await page.evaluate(fault);
    // The player back at the page, again and again: the character is fetched
    // and the scene drawn anew.
    await page.evaluate(() => setInterval(() => document.dispatchEvent(new Event('visibilitychange')), 7000));
    await page.waitForTimeout(500);
    const found = { grabs: 0, pictures: 0, torn: 0, empty: 0, drawing: 0, odd: [] };
    const until = performance.now() + (finds ? WHOLE_SECONDS / 2 : WHOLE_SECONDS) * 1000;
    // Points that are not the page's own dark ground.
    const lit = (points) => {
      let sum = 0;
      for (let at = 0; at < points.length; at += 12) if (Math.max(points[at], points[at + 1], points[at + 2]) > 45) sum += 1;
      return sum;
    };
    let last = '';
    let stood = 0;
    let usual = 0;
    while (performance.now() < until) {
      const points = screen.grab(box);
      const now = print(points);
      found.grabs += 1;
      if (now !== last) {
        const gone = now === nothing || (flight && lit(points) < usual * 0.6);
        if (flight && !gone) usual = Math.max(usual, lit(points));
        if (gone || (!flight && !known.has(now))) {
          // Read while it was being drawn, or really there: it stands for a
          // whole frame of the screen then.
          await new Promise((resolve) => setTimeout(resolve, 3));
          if (print(screen.grab(box)) !== now) continue;
          if (gone) found.empty += 1;
          else {
            // How long it stood, and the picture that came next.
            const seen = performance.now();
            const next = { print: now, long: 0 };
            while (performance.now() - seen < 500 && !known.has(next.print)) {
              await new Promise((resolve) => setTimeout(resolve, 1));
              next.print = print(screen.grab(box));
              if (next.long === 0 && next.print !== now) next.long = Math.round(performance.now() - seen + 3);
            }
            // On a busy computer one picture may have gone by unseen on either
            // side of it.
            const after = known.get(next.print) ?? stood;
            let half = null;
            for (const first of [stood, (stood + 1) % 24]) {
              for (const second of [after, (after + 23) % 24]) {
                const cut = half || first === second ? null : halfDrawn(points, whole[first], whole[second], box.width);
                if (cut) half = { first, second, ...cut };
              }
            }
            const what = half ? { kind: 'drawing', ...half } : oddness(points, whole, box.width);
            if (half) found.drawing += 1;
            else found.torn += 1;
            if (found.odd.filter(({ kind }) => kind === what.kind).length < 3) {
              found.odd.push({ ...what, long: next.long || 500 });
              writeFileSync(join(OUT, `odd-${plain(variant)}-${found.odd.length}-${what.kind}.ppm`), Buffer.concat([Buffer.from(`P6 ${box.width} ${box.height} 255\n`), points]));
            }
          }
        } else {
          found.pictures += 1;
          stood = known.get(now) ?? 0;
        }
        last = now;
      }
      await new Promise((resolve) => setTimeout(resolve, 3));
    }
    const anew = await page.evaluate(() => window.anew);
    const right = finds ? found[finds] > 0 : found.torn + found.empty === 0 && found.drawing <= Math.max(1, found.grabs * HALF_DRAWN) && anew > 1 && found.pictures > WHOLE_SECONDS * 15;
    wholes.push({ variant, finds, flight, ...found, anew, right });
  } catch (error) {
    wholes.push({ variant, finds, right: false, why: String(error.message).split('\n')[0] });
  } finally {
    await browser?.close().catch(() => {});
  }
  console.log(`Całe obrazki | ${JSON.stringify(wholes.at(-1))}`);
}
// No page answers for this long only once its browser is gone.
const GONE = 120000;
const inTime = (work) => Promise.race([work, new Promise((_, reject) => setTimeout(() => reject(new Error('przeglądarka nie odpowiada')), GONE).unref())]);

// The tool tried on faults made on purpose, before it is believed.
const tried = [];
async function tryOut(flight, walk) {
  const smoki = { look: riding('dragon', false, true), run: REST, flight: true };
  const horses = { look: riding(null, false, true), run: REST, walk: true };
  const gone = (row, why) => /nie ma na stronie/.test(why);
  const black = (row) => row?.blackBefore === LOOKS;
  const faults = {
    ...(flight && { 'czarne płótna Smoków': [{ ...smoki, fault: BLACK_BOX }, black], 'Smoki zabrane': [{ ...smoki, fault: TAKEN_AWAY }, gone], 'Smoki zabrane po powrocie': [{ ...smoki, faultAfter: TAKEN_AWAY }, gone] }),
    ...(walk && { 'czarne płótna koni': [{ ...horses, fault: BLACK_BOX }, black], 'konie zabrane': [{ ...horses, fault: TAKEN_AWAY }, gone], 'konie zabrane po powrocie': [{ ...horses, faultAfter: TAKEN_AWAY }, gone] }),
  };
  for (const [name, [variant, sees]] of Object.entries(faults)) {
    const [had, failed] = [results.length, failures.length];
    await inTime(measure('Próba narzędzia', { hash: '#/walka', look: { snow: false }, variants: { [name]: variant } }, name));
    const { flight: flown = null, walk: walked = null } = results.splice(had)[0] ?? {};
    const [{ why = '' } = {}] = failures.splice(failed);
    const row = flown ?? walked;
    tried.push({ name, seen: Boolean(sees(row, why)), told: row ? `czarne prostokąty przed ukryciem strony na ${row.blackBefore} z ${LOOKS} zdjęć, po powrocie na ${row.blackAfter}` : why });
  }
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
function report(rounds) {
  const lines = [`# Koszt ruchomych rzeczy (${ENGINE} ${version}, Linux)`, '', `Czas procesora w ms na sekundę gry, mediana z rund (${rounds}), w nawiasie najmniej i najwięcej: „strona” to główny wątek (skrypty, style, układ, spis tego, co narysować), „reszta” to pozostałe wątki przeglądarki (rysowanie, a u Smoka także jego wątek). To nie jest iPhone.`, ''];
  if (failures.length > 0) lines.push('## Bez wyniku', '', ...failures.map(({ screen, variant, why }) => `- ${screen} | ${variant}: ${why}`), '');
  if (!existsSync('/proc/self/stat')) lines.push('Bez czasu procesora: ten komputer nie podaje go (nie ma /proc), więc zera w tabelach kosztu nic nie znaczą.', '');
  for (const [screen, { variants }] of Object.entries(SCREENS)) {
    const of = (variant) => results.filter((row) => row.screen === screen && row.variant === variant);
    if (!Object.keys(variants).some((variant) => of(variant).length > 0)) continue;
    lines.push(`## ${screen}`, '', '| Wariant | strona | reszta | razem | klatki na sekundę | 95% klatek krótszych niż | najwięcej biorą |', '|---|---|---|---|---|---|---|');
    const middle = (rows, value) => median(rows.map(value));
    for (const [variant, { beside }] of Object.entries(variants)) {
      const rows = of(variant);
      if (rows.length === 0) continue;
      const spread = (value) => {
        const all = rows.map(value);
        // How many times as much as the variant it is set beside.
        const base = beside ? of(beside) : [];
        const times = base.length > 0 ? `, ×${(median(all) / Math.max(1, middle(base, value))).toFixed(1)}` : '';
        return `${median(all).toFixed(0)} (${Math.min(...all).toFixed(0)}–${Math.max(...all).toFixed(0)}${times})`;
      };
      const by = Object.entries(rows[Math.floor(rows.length / 2)].by).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([thread, ms]) => `${thread} ${ms.toFixed(0)}`);
      lines.push(`| ${variant} | ${spread((row) => row.page)} | ${spread((row) => row.other)} | ${spread((row) => row.page + row.other)} | ${middle(rows, (row) => row.fps).toFixed(0)} | ${middle(rows, (row) => row.slow).toFixed(0)} ms | ${by.join(', ')} |`);
    }
    lines.push('');
    const flown = Object.keys(variants).filter((variant) => of(variant).some((row) => row.flight));
    const walked = Object.keys(variants).filter((variant) => of(variant).some((row) => row.walk));
    if (walked.length > 0) {
      lines.push('| Chód | obrazów na sekundę (najmniej) | czarne prostokąty przed ukryciem strony | ukryta strona: płócien z obrazkami, obrazów na sekundę | po powrocie: obrazów na sekundę | czarne prostokąty po powrocie |', '|---|---|---|---|---|---|');
      for (const variant of walked) {
        const rows = of(variant).map((row) => row.walk).filter(Boolean);
        const sum = (key) => rows.reduce((all, row) => all + row[key], 0);
        const looks = rows.length * LOOKS;
        lines.push(`| ${variant} | ${Math.min(...rows.map((row) => row.pictures)).toFixed(1)} (płócien z obrazkami ${sum('full')} z ${sum('of')}) | na ${sum('blackBefore')} z ${looks} zdjęć | ${sum('held')}, ${Math.max(...rows.map((row) => row.hidden)).toFixed(1)} | ${Math.min(...rows.map((row) => row.again)).toFixed(1)} | na ${sum('blackAfter')} z ${looks} zdjęć |`);
      }
      lines.push('');
    }
    if (flown.length === 0) continue;
    lines.push('| Lot | rysuje wątek | obrazów na sekundę (najmniej) | najdłużej jeden obraz | czarne prostokąty przed ukryciem strony | ukryta strona: obrazów na sekundę | po powrocie: obrazów na sekundę | czarne prostokąty po powrocie |', '|---|---|---|---|---|---|---|---|');
    for (const variant of flown) {
      const rows = of(variant).map((row) => row.flight).filter(Boolean);
      const sum = (key) => rows.reduce((all, row) => all + row[key], 0);
      lines.push(`| ${variant} | ${sum('worker')} z ${sum('of')} | ${Math.min(...rows.map((row) => row.pictures)).toFixed(1)} | ${Math.max(...rows.map((row) => row.longest)).toFixed(0)} ms | na ${sum('blackBefore')} z ${rows.length * LOOKS} zdjęć | ${Math.max(...rows.map((row) => row.hidden)).toFixed(1)} | ${Math.min(...rows.map((row) => row.again)).toFixed(1)} | na ${sum('blackAfter')} z ${rows.length * LOOKS} zdjęć |`);
    }
    lines.push('');
  }
  if (motions.length > 0) {
    const told = (one) => (one ? `na ${one.moved} z ${GRABS} (najwięcej ${one.most} punktów)` : '–');
    const proof = ['pięć koni po staremu', 'pięć koni zatrzymanych'].every((name) => motions.find((one) => one.variant === name)?.right);
    lines.push('## Ruch na ekranie', '', `Przeglądarka z oknem na wirtualnym ekranie, na nim same wierzchowce. Liczy się, ile zdjęć ekranu różni się od poprzedniego. ${proof ? 'Próba udana: konie poruszane po staremu widać w ruchu, a zatrzymanych nie.' : '**Próba nieudana albo jeszcze nie zrobiona, więc wyniki się nie liczą.**'}`, '', '| Wariant | powinno | przed ukryciem strony | po powrocie | wynik |', '|---|---|---|---|---|');
    for (const one of motions) lines.push(`| ${one.variant} | ${one.stands ? 'stać' : 'iść'} | ${one.why ?? told(one.before)} | ${told(one.after)} | ${one.right ? 'dobrze' : '**ŹLE**'} |`);
    lines.push('');
  }
  if (wholes.length > 0) {
    const proof = wholes.filter(({ finds }) => finds);
    lines.push('## Całe obrazki', '', `Ten sam ekran, sam wierzchowiec, oglądany bez przerwy, także gdy gra rysuje scenę od nowa (co 7 sekund, jak po powrocie gracza na stronę). Krok jest odrobinę wolniejszy, żeby rozmijał się z ekranem. ${proof.length > 1 && proof.every(({ right }) => right) ? 'Próba udana: obie usterki zrobione umyślnie znalezione.' : '**Próba nieudana albo jeszcze nie zrobiona, więc wyniki się nie liczą.**'}`, '', '| Wariant | zdjęć ekranu | zmian obrazka | scena narysowana od nowa | nie cały obrazek | pusto | okno w połowie rysowania | wynik |', '|---|---|---|---|---|---|---|---|');
    for (const one of wholes) lines.push(one.why ? `| ${one.variant} | ${one.why} | – | – | – | – | – | **ŹLE** |` : `| ${one.variant}${one.finds ? ' (usterka)' : ''} | ${one.grabs} | ${one.pictures} | ${one.anew} razy | ${one.flight ? 'nie sprawdza się' : one.torn} | ${one.empty} | ${one.flight ? 'nie sprawdza się' : one.drawing} | ${one.right ? (one.finds ? 'znaleziona' : 'dobrze') : '**ŹLE**'} |`);
    const names = { drawing: (one) => `okno złapane w połowie rysowania, przecięte w wierszu ${one.row}, kolumnie ${one.column}: obrazki ${one.first + 1} (stał przed tym) i ${one.second + 1} (stanął po tym)`, rows: (one) => `dwa obrazki jeden nad drugim: do wiersza ${one.upto} obrazek ${one.first + 1}, niżej ${one.second + 1}`, columns: (one) => `dwa obrazki obok siebie: do kolumny ${one.upto} obrazek ${one.first + 1}, dalej ${one.second + 1}`, moved: (one) => `cały obrazek ${one.first + 1}, ale nie na swoim miejscu: o ${one.right} w prawo i ${one.down} w dół`, other: (one) => `najbliżej obrazka ${one.first + 1}, inne ${one.unlike} punktów w kolumnach ${one.left}–${one.right} i wierszach ${one.top}–${one.bottom}, najwięcej o ${one.most}` };
    const odd = wholes.flatMap((one) => (one.odd ?? []).map((what) => `- ${one.variant}: ${names[what.kind](what)}; stało ${what.long} ms`));
    if (odd.length > 0) lines.push('', 'Pierwsze z tych, które nie są całym obrazkiem (zdjęcia: `odd-*.ppm`):', '', ...odd);
    lines.push('');
  }
  if (tried.length > 0) lines.push('## Próba narzędzia', '', 'Usterki zrobione umyślnie. Gdy narzędzie którejś nie widzi, jego wyniki się nie liczą.', '', ...tried.map(({ name, told, seen }) => `- ${seen ? 'widzi' : '**NIE WIDZI**'}: ${name} (${told})`), '');
  if (answers.length > 0) {
    lines.push('## Skąd przychodzi postać po powrocie na stronę', '', 'Ile odpowiedzi serwera przyszło, ile z nich przeszło przez podstawiony wygląd i ile dał service worker gry. Na stronie ma stać jeden Smok.', '', '| service worker gry | strona pod jego opieką | przed ukryciem strony | po powrocie |', '|---|---|---|---|');
    const told = ({ came, dressed, worker, flown }) => `odpowiedzi ${came}, przez podstawienie ${dressed}, od service workera ${worker}; Smoków ${flown}`;
    const [on, off] = ['allow', 'block'].map((kind) => answers.find((one) => one.serviceWorkers === kind));
    const past = (one) => one?.after.came > one?.after.dressed;
    const verdict = !on || !off ? null : !on.cared ? 'service worker nie przejął strony, więc nic z tego nie wynika.' : past(on) && !past(off) ? 'potwierdzone. Pod opieką service workera odpowiedź po powrocie omija podstawiony wygląd, a bez niego nie.' : !past(on) && !past(off) ? 'niepotwierdzone. Odpowiedź po powrocie przechodzi przez podstawienie także pod opieką service workera.' : 'niepotwierdzone. Odpowiedź po powrocie omija podstawienie także bez service workera, więc przyczyna jest inna, a pomiary po powrocie się nie liczą.';
    for (const one of answers) lines.push(`| ${one.serviceWorkers === 'block' ? 'wyłączony, jak w pomiarach' : 'włączony, jak w grze'} | ${one.cared ? 'tak' : 'nie'} | ${told(one.before)} | ${told(one.after)} |`);
    lines.push('', ...(verdict ? [`Wina service workera: ${verdict}`, ''] : []));
  }
  writeFileSync(join(OUT, 'cost.md'), lines.join('\n'));
  return lines.join('\n');
}

// Written after each measurement, so that a run cut short keeps what it has.
let broken = false;
const until = Date.now() + MINUTES * 60000;
const asked = ([screen]) => !ONLY || ONLY.some((part) => screen.includes(part));
try {
  const looked = (kind) => Object.entries(SCREENS).filter(asked).some(([, { variants, whole }]) => !whole && Object.values(variants).some((variant) => variant[kind]));
  if (looked('flight') || looked('walk')) {
    await tryOut(looked('flight'), looked('walk'));
    for (const serviceWorkers of ['allow', 'block']) answers.push(await inTime(whoAnswers(serviceWorkers)));
    report(0);
  }
  // Once is enough: they move or they do not, and each is looked at long.
  for (const [, setting] of Object.entries(SCREENS).filter(asked).filter(([, { onScreen, whole }]) => onScreen || whole)) {
    const screen = await virtualScreen();
    for (const variant of Object.keys(setting.variants)) {
      await inTime(setting.whole ? lookLong(screen, setting, variant) : watch(screen, setting, variant));
      report(0);
    }
    screen.close();
  }
  for (let round = 0; round < ROUNDS; round += 1) {
    for (const [screen, setting] of Object.entries(SCREENS).filter(asked)) {
      if (setting.onScreen || setting.whole) continue;
      for (const variant of Object.keys(setting.variants)) {
        if (Date.now() > until) continue;
        await inTime(measure(screen, setting, variant));
        report(round + 1);
      }
    }
  }
} catch (error) {
  broken = true;
  console.log(`✖ ${error.message}`);
}
console.log(report(ROUNDS));
process.exit(broken || results.length + motions.length + wholes.length === 0 || [...motions, ...wholes].some(({ right }) => !right) ? 1 : 0);
