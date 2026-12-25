// The Teren Bractw in Safari's engine: the part of iphone-check.mjs for a
// server with the module on (`--var BROTHERHOODS:on`; `glade` in the "iPhone
// (WebKit)" workflow), played by the same character after the rest. The
// glade's picture is one large canvas drawn anew twenty times a second, and
// iPhones have had trouble with the game's canvases before (mounts in pieces,
// a page that fell as a chest opened). So every window is opened, and:
// - the picture must be whole each time: over the whole of its board and with
//   every room drawn, those out of sight as well, on the canvas and on the
//   screen itself; and no words round it lie under the game's tabs at the
//   edges of the screen;
// - a finger on the picture moves the page along it and carries somebody from
//   room to room, and the magnifier shows the whole glade at once;
// - the player goes away from the page and comes back to it, once also with
//   all its canvases emptied, as a phone may do meanwhile;
// - the whole glade at once, standing still, shows the canvas's own points one
//   for one, so the pixels of the drawings are even;
// - the grown glade stands open for a minute (STAY, in seconds);
// - a frame of it is measured in each state, as webkit-cost.mjs measures the
//   rest, and so is the memory of all the canvases the page has made.
// The glade is put into the database in three states (glade-scene.mjs): new,
// for the first visit with the narrator's cards and the window about the
// Bractwa, and a month old, both on a page as low as Safari's bars leave it,
// and grown to its full, as high as from its icon on the phone's screen.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { cpu, memory } from './browser-threads.mjs';
import { gladeSql, monthSql } from './glade-scene.mjs';
import { fingerOf, hide, sql } from './local-game.mjs';

const STAY = Number(process.env.STAY || 60);
// The narrator's cards and pointers of the first visit, with room.
const MOST = 12;
// In a room drawn one shade takes a sixth of it at most; where its picture is
// missing, or the canvas has lost what was on it, one takes this much or, in
// most of them, more than a half (tried with the pictures blocked).
const FLAT = 0.25;
// Of a board shown as a black box more is quite black than this.
const BLACK = 0.2;
const MB = 1024 * 1024;
const megabytes = (bytes) => (bytes / MB).toFixed(1);
const SHEET = '#sheet[open]';
const IN_SAFARI = 664;
const FROM_ICON = 844;

// ---- In the page ----

// Before the page's scripts: every canvas they make is remembered for as long
// as the browser keeps it.
const countCanvases = () => {
  const made = [];
  const make = Document.prototype.createElement;
  Document.prototype.createElement = function createElement(...of) {
    const element = make.apply(this, of);
    if (element instanceof HTMLCanvasElement) made.push(new WeakRef(element));
    return element;
  };
  const kept = () => made.flatMap((one) => one.deref() ?? []);
  window.canvasesNow = () => ({ count: kept().length, bytes: kept().reduce((sum, { width, height }) => sum + width * height * 4, 0) });
  window.emptyCanvases = () => {
    for (const one of kept()) one.width = one.width;
  };
};
// Every drawing of the glade's picture timed from now on.
const watchFrames = async () => {
  const { HutsPicture } = await import('/huts-draw.js');
  if (!window.drawn) {
    window.drawn = {};
    for (const name of ['frame', 'stage']) {
      const own = HutsPicture.prototype[name];
      HutsPicture.prototype[name] = function (...of) {
        const from = performance.now();
        own.apply(this, of);
        window.drawn[name].push(performance.now() - from);
      };
    }
  }
  Object.assign(window.drawn, { frame: [], stage: [], from: performance.now() });
};
const readFrames = () => {
  const { frame, stage, from } = window.drawn;
  const { width, height } = document.querySelector('.huts-canvas') ?? {};
  return { frame: [...frame], stage: [...stage], seconds: (performance.now() - from) / 1000, size: width ? `${width} × ${height}` : '–' };
};
// Of each box (in shares of the picture): how many shades it has, how much of
// it the commonest takes and how much of it is quite black.
const tally = (picture, width, height, boxes) => {
  const look = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  Object.assign(look.canvas, { width: 64, height: 40 });
  look.imageSmoothingEnabled = false;
  return boxes.map(({ id, x, y, wide, tall }) => {
    look.clearRect(0, 0, 64, 40);
    look.drawImage(picture, x * width, y * height, wide * width, tall * height, 0, 0, 64, 40);
    const { data } = look.getImageData(0, 0, 64, 40);
    const shades = new Map();
    let black = 0;
    for (let at = 0; at < data.length; at += 4) {
      const shade = ((data[at] >> 3) << 10) | ((data[at + 1] >> 3) << 5) | (data[at + 2] >> 3);
      shades.set(shade, (shades.get(shade) ?? 0) + 1);
      if (data[at] + data[at + 1] + data[at + 2] === 0) black += 1;
    }
    return { id, shades: shades.size, flat: Math.max(...shades.values()) / (data.length / 4), black: black / (data.length / 4) };
  });
};
// Whether the canvas lies over the whole board, and what is on it where the
// rooms are; the part of the board in sight between the game's bars, and the
// rooms there, of each at least the most, with nothing over them on the
// screen, in shares of that part; and the words round the picture that lie
// under a tab at the screen's edge.
const looked = (count) => {
  const canvas = document.querySelector('.huts-canvas');
  const [board, own] = [document.querySelector('.huts-board'), canvas].map((one) => one.getBoundingClientRect());
  const share = (box, left, top, right, bottom) => ({ x: (left - box.left) / (box.right - box.left), y: (top - box.top) / (box.bottom - box.top), wide: (right - left) / (box.right - box.left), tall: (bottom - top) / (box.bottom - box.top) });
  const inSight = { left: Math.max(0, board.left), top: Math.max(board.top, document.querySelector('.topbar').getBoundingClientRect().bottom), right: Math.min(innerWidth, board.right), bottom: Math.min(board.bottom, document.getElementById('nav-main').getBoundingClientRect().top) };
  const every = [...document.querySelectorAll('.huts-room[data-room]')].map((room) => ({ id: room.dataset.room, box: room.getBoundingClientRect() }));
  const rooms = every.flatMap(({ id, box }) => {
    const [left, top, right, bottom] = [Math.max(box.left, inSight.left), Math.max(box.top, inSight.top), Math.min(box.right, inSight.right), Math.min(box.bottom, inSight.bottom)];
    if (right - left < box.width * 0.6 || bottom - top < box.height * 0.6) return [];
    // Whether nothing of the page lies over it, as the menu does over the
    // lowest ones on a low page.
    const over = [0.1, 0.5, 0.9].some((across) => [0.1, 0.5, 0.9].some((down) => !document.elementFromPoint(left + (right - left) * across, top + (bottom - top) * down)?.closest('.huts-board')));
    return [{ id, sight: [left, top, right, bottom], over }];
  });
  const tabs = [...document.querySelectorAll('.edge-tabs > *')].map((one) => one.getBoundingClientRect());
  const words = document.createRange();
  const under = [...document.querySelectorAll('.huts-belt small, .huts-belt strong, .huts-now .huts-line')].filter((one) => {
    words.selectNodeContents(one);
    const box = words.getBoundingClientRect();
    return scrollY === 0 && tabs.some((tab) => Math.min(tab.right, box.right) - Math.max(tab.left, box.left) > 0.5 && Math.min(tab.bottom, box.bottom) - Math.max(tab.top, box.top) > 0.5);
  });
  return {
    under: under.map((one) => one.textContent.trim()).join(', '),
    board: { x: inSight.left, y: inSight.top, width: inSight.right - inSight.left, height: inSight.bottom - inSight.top },
    covers: own.left <= board.left + 1.5 && own.top <= board.top + 1.5 && own.right >= board.right - 1.5 && own.bottom >= board.bottom - 1.5,
    rooms: rooms.filter(({ over }) => !over).map(({ id, sight }) => ({ id, ...share(inSight, ...sight) })),
    drawn: count(canvas, canvas.width, canvas.height, every.map(({ id, box }) => ({ id, ...share(own, Math.max(box.left, own.left), Math.max(box.top, own.top), Math.min(box.right, own.right), Math.min(box.bottom, own.bottom)) }))),
  };
};
// What is wrong with the window that stands open, or null.
const windowWrong = (count) => {
  const sheet = [...document.querySelectorAll('dialog[open]')].at(-1);
  const box = sheet.getBoundingClientRect();
  if (box.left < -1 || box.top < -1 || box.right > innerWidth + 1 || box.bottom > innerHeight + 1) return 'okienko wychodzi poza ekran';
  if (sheet.scrollWidth - sheet.clientWidth > 1) return `okienko przesuwa się na boki o ${sheet.scrollWidth - sheet.clientWidth} px`;
  if (sheet.innerText.trim().length < 10) return 'okienko jest puste';
  // But for what lies in a row to be moved by a finger, or is cut by its frame.
  const cut = (one) => one !== sheet && (getComputedStyle(one).overflowX !== 'visible' || cut(one.parentElement));
  const past = [...sheet.querySelectorAll('*')].find((one) => one.getClientRects().length > 0 && one.getBoundingClientRect().right > box.right + 1 && !cut(one.parentElement));
  if (past) return `z okienka wystaje: ${past.textContent.trim().slice(0, 40) || past.className || past.tagName}`;
  const scene = sheet.querySelector('.huts-stage, .huts-grand canvas');
  return scene && count(scene, scene.width, scene.height, [{ id: 'scena', x: 0, y: 0, wide: 1, tall: 1 }])[0].shades < 30 ? 'obraz w okienku jest pusty' : null;
};
// A sum of what the picture shows now, to tell two moments apart.
const printed = () => {
  const canvas = document.querySelector('.huts-canvas');
  const look = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  Object.assign(look.canvas, { width: Math.ceil(canvas.width / 3), height: Math.ceil(canvas.height / 3) });
  look.drawImage(canvas, 0, 0, look.canvas.width, look.canvas.height);
  return look.getImageData(0, 0, look.canvas.width, look.canvas.height).data.reduce((sum, one) => (Math.imul(sum, 31) + one) | 0, 0);
};
/**
 * The glade gone through by the character `name`; gives the lines of
 * report.md about it. The rest is iphone-check.mjs's own: a `step`, what
 * `adds` to the name of the last one, a `photo` of the page, the page loaded
 * `anew` at an address and what the narrator has `shown` now.
 */
export async function gladeWalk(tools) {
  const found = { rows: [], stay: null };
  // Whatever goes wrong between two steps, the report has what there is.
  await walk(tools, found).catch((error) => tools.step('Teren Bractw: dalej się nie da', () => Promise.reject(error)));
  return report(found);
}

async function walk({ page, browser, name, level, out, step, adds, photo, anew, shown }, found) {
  const eye = await browser.newPage();
  const finger = await fingerOf(page);
  await page.addInitScript(countCanvases);

  const api = (path) => page.evaluate(async (from) => (await fetch(from)).json(), path);
  const placeNow = async () => (await api('/api/brotherhoods/place')).place;
  const roomsOf = (place) => place.huts.flatMap((hut) => [...hut.floors, ...(hut.cellar ? [hut.cellar] : [])]);

  // The glade in a state of glade-scene.mjs, opened at `hash` on a page of
  // this height. The character carries something for a gift and has the Punkty
  // Czasu for a few hours. For the first visit the narrator has all of the
  // glade's lines to say, else none of any.
  async function put(kind, height, hash = '#/bractwa') {
    const lines = kind === 'new' ? [`DELETE FROM brotherhood_places WHERE character_id = (SELECT id FROM characters WHERE name = '${name}')`] : kind === 'month' ? await monthSql({ name, level }) : gladeSql({ name, level });
    const told = kind === 'new' ? `'${JSON.stringify((await api('/api/content')).tutorial.lines.map(({ id }) => id).filter((id) => !id.startsWith('brotherhoods-')))}'` : 'NULL';
    // The first visit is of somebody who knew the Bractwa before (fresh-start.js).
    if (kind === 'new') lines.push(`UPDATE characters SET settlement = json_remove(json_set(COALESCE(settlement, '{}'), '$.reputation', json('{"hunters":1500,"herbalists":300,"smiths":60}')), '$.before') WHERE name = '${name}'`);
    await sql([...lines, `UPDATE characters SET tutorial = ${told}, time_points = 3000, pantry = '{"turnip":40,"carp":6,"pea-soup":3}', herbs = '{"comfrey":12}' WHERE name = '${name}'`].join('; '));
    await page.setViewportSize({ width: 390, height });
    await anew(hash);
  }
  // The picture comes with its first frame, once its drawings are here.
  const opened = () => page.waitForFunction(() => document.querySelector('.huts-canvas')?.width > 300 && document.querySelectorAll('.huts-room[data-room]').length > 0);

  async function whole() {
    const seen = await page.evaluate(`(${looked})(${tally})`);
    if (!seen.covers) throw new Error('obraz nie leży na całej polanie');
    if (seen.under) throw new Error(`pod zakładką gry leży: ${seen.under}`);
    if (seen.drawn.length === 0) throw new Error('na polanie nie widać żadnej izby');
    const empty = (list) => list.filter(({ flat }) => flat > FLAT).map(({ id, flat }) => `${id} (${Math.round(flat * 100)}% w jednym kolorze)`).join(', ');
    if (empty(seen.drawn)) throw new Error(`na płótnie nie ma izb: ${empty(seen.drawn)}`);
    const picture = await photo({ clip: seen.board, type: 'png', scale: 'css' });
    const onScreen = await eye.evaluate(`(async () => {
      const image = new Image();
      image.src = 'data:image/png;base64,${picture.toString('base64')}';
      await image.decode();
      return (${tally})(image, image.width, image.height, [{ id: 'polana', x: 0, y: 0, wide: 1, tall: 1 }, ...${JSON.stringify(seen.rooms)}]);
    })()`);
    if (onScreen[0].black > BLACK) throw new Error('zamiast polany stoi czarny prostokąt');
    if (empty(onScreen.slice(1))) throw new Error(`na ekranie nie ma izb: ${empty(onScreen.slice(1))}`);
  }
  // Of a picture that stands still the screen shows the canvas's own points,
  // each where it is: only so is every pixel of the drawings an even square.
  // Looked at in the rooms, as over the rest there are names.
  async function exact() {
    const drawn = await page.evaluate(() => {
      const canvas = document.querySelector('.huts-canvas');
      const box = canvas.getBoundingClientRect();
      const rooms = [...document.querySelectorAll('.huts-room[data-room]')].map((room) => room.getBoundingClientRect()).map((room) => [room.left - box.left, room.top - box.top, room.width, room.height]);
      return { picture: canvas.toDataURL(), at: [box.left * devicePixelRatio, box.top * devicePixelRatio], rooms: rooms.map((room) => room.map((one) => Math.round(one * devicePixelRatio))) };
    });
    const screen = `data:image/png;base64,${(await photo({ type: 'png', scale: 'device' })).toString('base64')}`;
    const share = await eye.evaluate(async ({ picture, screen: seen, at, rooms }) => {
      const [own, shown] = await Promise.all([picture, seen].map(async (source) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const look = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true });
        look.drawImage(image, 0, 0);
        return look;
      }));
      let best = 0;
      // The page may begin the canvas a point aside of where it says.
      for (const across of [-1, 0, 1]) {
        for (const down of [-1, 0, 1]) {
          let [same, all] = [0, 0];
          for (const [left, top, width, height] of rooms) {
            const [one, other] = [own.getImageData(left, top, width, height), shown.getImageData(Math.round(at[0]) + left + across, Math.round(at[1]) + top + down, width, height)].map(({ data }) => data);
            for (let point = 0; point < one.length; point += 4) if (Math.abs(one[point] - other[point]) + Math.abs(one[point + 1] - other[point + 1]) + Math.abs(one[point + 2] - other[point + 2]) <= 6) same += 1;
            all += one.length / 4;
          }
          best = Math.max(best, same / all);
        }
      }
      return best;
    }, { ...drawn, screen });
    if (share < 0.99) throw new Error(`piksele rysunków nie są równe: tylko ${(share * 100).toFixed(1)}% punktów ekranu jest takich jak na płótnie`);
  }
  // The picture in the screen's own pixels, for a look at how even they are.
  const kept = async (file) => {
    const { board } = await page.evaluate(`(${looked})(${tally})`);
    writeFileSync(join(out, `${file}.png`), await photo({ clip: board, type: 'png', scale: 'device' }));
  };

  async function shut() {
    for (let more = 0; more < 4 && (await page.locator(`${SHEET} .sheet-close`).count()) > 0; more += 1) {
      await page.tap(`${SHEET} .sheet-close`);
      await page.waitForTimeout(300);
    }
  }
  async function stands(ready, within = SHEET) {
    await page.waitForSelector(`${within} ${ready}`);
    await page.waitForTimeout(500);
    const wrong = await page.evaluate(`(${windowWrong})(${tally})`);
    if (wrong) throw new Error(wrong);
  }
  // A window by a tap on the glade, or `further` in the one that stands open.
  const opens = (label, tap, ready, { further = false, then = async () => {} } = {}) =>
    step(`Teren Bractw: ${label}`, async () => {
      if (!further) await shut();
      await page.locator(tap).first().tap();
      await stands(ready);
      await then();
    });
  const cost = (label) =>
    step(`Teren Bractw, koszt obrazu: ${label}`, async () => {
      await page.evaluate(watchFrames);
      const used = await cpu(page, 5);
      const { frame, stage, seconds, size } = await page.evaluate(readFrames);
      const before = await page.evaluate(() => window.canvasesNow());
      await page.requestGC?.();
      const mean = (list) => (list.length > 0 ? list.reduce((sum, one) => sum + one, 0) / list.length : 0);
      const canvases = await page.evaluate(() => window.canvasesNow());
      found.rows.push({ label, size, pictures: frame.length / seconds, frame: mean(frame), longest: Math.max(0, ...frame), scenes: stage.length / seconds, scene: mean(stage), used, before, canvases });
      console.log(rowOf(found.rows.at(-1)));
    });

  // ---- The first visit ----

  await step('Teren Bractw: Świat przed pierwszą wizytą', async () => {
    await put('new', IN_SAFARI, '#/swiat');
    await page.waitForSelector('#screen a[href="#/bractwa"]');
    await page.waitForTimeout(500);
  });
  const said = async () => (await api('/api/character')).character.tutorial.filter((id) => ['brotherhoods-glade', 'brotherhoods-rooms', 'brotherhoods-people', 'brotherhoods-oak'].includes(id)).length;
  await step('Teren Bractw: pierwsza wizyta, narrator', async () => {
    await page.locator('#screen a[href="#/bractwa"]').tap();
    await opened();
    await page.waitForSelector('.narrator[open]');
    await page.waitForTimeout(1500);
  });
  let windowCame = false;
  const goldNow = async () => (await api('/api/character')).character.gold;
  const goldBefore = await goldNow();
  for (let count = 1; count <= MOST; count += 1) {
    let seen = null;
    const went = await step(`Teren Bractw: pierwsza wizyta ${count}`, async () => {
      let before = '';
      for (let tries = 0; tries < 60; tries += 1) {
        seen = await shown();
        const now = JSON.stringify(seen);
        if (seen?.at && now === before) break;
        before = now;
        await page.waitForTimeout(250);
      }
      if (!seen?.at) throw new Error('narrator czeka, a nie ma czego dotknąć');
      if (seen.kind === 'okienko') {
        await stands('.huts-gifts');
        windowCame = true;
      }
    });
    if (seen) adds(`: ${seen.kind}, „${seen.words}”`);
    if (!went) break;
    // Its picture is taken before the tap that takes it away.
    if (seen.kind === 'okienko') await page.locator(`${SHEET} [data-start]`).tap();
    else await page.touchscreen.tap(seen.at.x, seen.at.y);
    await page.waitForTimeout(700);
    if ((await said()) === 4) break;
  }
  await step('Teren Bractw: po pierwszej wizycie', async () => {
    await page.waitForTimeout(2500);
    if (!windowCame) throw new Error('nie było okienka „Nowy początek”');
    if ((await goldNow()) <= goldBefore || (await placeNow()).start) throw new Error('podarunki za dawne stopnie nie przyszły');
    if ((await said()) < 4) throw new Error('narrator nie powiedział wszystkiego');
    if ((await placeNow()).arrives) throw new Error('polana dalej czeka na pierwszą wizytę');
    if ((await page.locator('dialog[open], .guide-note:not(.guide-note--hidden)').count()) > 0) throw new Error('coś jeszcze stoi nad polaną');
    await whole();
    await kept('teren-nowy');
  });
  await cost('nowa polana');

  // ---- A month old: every window ----

  await step('Teren Bractw po miesiącu', async () => {
    await put('month', IN_SAFARI);
    await opened();
    await page.waitForTimeout(1500);
    await whole();
    await kept('teren-po-miesiacu');
  });
  await step('Teren Bractw: towar zebrany jednym stuknięciem', async () => {
    const room = roomsOf(await placeNow()).find((one) => one.ready);
    if (!room) throw new Error('w żadnej izbie nic nie czeka');
    const over = page.locator(`[data-room="${room.id}"]`);
    const { width, height } = await over.boundingBox();
    // It hangs in the middle, or aside from what somebody there says
    // (goodAt in huts-draw.js).
    for (const share of [0.49, 0.8, 0.21]) {
      await over.tap({ position: { x: width * share, y: height * 0.22 } });
      if (await page.waitForSelector('.huts-plus', { timeout: 1500 }).catch(() => null)) return;
      await shut();
    }
    throw new Error('stuknięcie w towar go nie zbiera');
  });
  // From afar a tap near somebody who has something to say is for them, so
  // the rooms are tried in turn.
  await step('Teren Bractw: izba', async () => {
    await shut();
    await page.waitForTimeout(1200);
    for (const { id } of roomsOf(await placeNow()).filter((room) => room.people.length > 0 && !room.ready)) {
      await page.tap(`[data-room="${id}"]`);
      await page.waitForSelector(`${SHEET} .sheet-title`);
      if ((await page.locator(`${SHEET} .huts-level`).count()) > 0) return stands('.huts-level');
      await shut();
    }
    throw new Error('żadna izba nie otwiera okienka');
  });
  await opens('osoba z tej izby', `${SHEET} .huts-worker[data-person]`, '.huts-person-head', { further: true });
  if ((await page.locator(`${SHEET} .huts-gift .button`).count().catch(() => 0)) > 0) {
    await opens('co podarować', `${SHEET} .huts-gift .button`, '.huts-pot-good', { further: true });
    await opens('podarunek dany', `${SHEET} .huts-pot-good`, '.huts-person-head', { further: true });
  }
  await opens('wóz', '[data-wagon]', '.huts-switches');
  await opens('z czym ma wrócić wóz', `${SHEET} [data-cargo-change]`, '.huts-wares', { further: true });
  await step('Teren Bractw: towar dla wozu wybrany', async () => {
    const other = page.locator(`${SHEET} .huts-ware:not(.is-on, .is-dim)`).first();
    const back = await other.getAttribute('data-cargo');
    await other.tap();
    await page.locator(`${SHEET} .huts-golden`).tap();
    await stands('.huts-chosen');
    if ((await placeNow()).wagon.back !== back) throw new Error(`wóz miał wrócić z „${back}”, a wróci z „${(await placeNow()).wagon.back}”`);
  });
  await opens('Dąb Bractw', '[data-oak]', '.huts-grand--tree');
  await opens('przywilej do wyboru', `${SHEET} .huts-medal.is-ready`, '.huts-perk .huts-golden', { further: true });
  await step('Teren Bractw: przywilej wybrany', async () => {
    const { left } = (await placeNow()).oak;
    await page.locator(`${SHEET} .huts-perk .huts-golden`).tap();
    await stands('.huts-perk-has');
    const now = (await placeNow()).oak.left;
    if (now !== left - 1) throw new Error(`żołędzi było ${left}, a jest ${now}`);
  });
  await opens('karta Bractwa', '[data-hut-roof="hunters"]', '.huts-guild-head');
  await opens('zapasy domu', '[data-store="food"]', '.huts-house');
  await opens('drogi', '[data-signpost]', '.sheet-title');
  await opens('wszystko, co czeka', '.huts-more', '.huts-lines');
  await opens('jak to działa', '[data-tool="help"]', '.huts-rules');
  await opens('przewijanie czasu', '[data-tool="time"]', '.huts-grand--glass');
  const slider = page.locator(`${SHEET} .huts-time-slider`);
  const chosen = async () => Number(await slider.inputValue());
  // A picture moves the slider, a finger too, and + goes by a minute, held
  // down by more and more of them.
  await step('Teren Bractw: suwak czasu co do minuty', async () => {
    await page.locator(`${SHEET} .huts-while`).first().tap();
    if ((await chosen()) !== 60) throw new Error(`po stuknięciu godziny suwak stoi na ${await chosen()} min`);
    const box = await slider.boundingBox();
    await page.touchscreen.tap(box.x + box.width * 0.6, box.y + box.height / 2);
    const [top, moved] = [Number(await slider.getAttribute('max')), await chosen()];
    if (Math.abs(moved / top - 0.6) > 0.08) throw new Error(`suwak dotknięty za połową stoi na ${moved} z ${top} min`);
    const more = page.locator(`${SHEET} .huts-step`).last();
    await more.tap();
    if ((await chosen()) !== moved + 1) throw new Error(`plus zmienił ${moved} min na ${await chosen()}`);
    const at = await more.boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1500);
    await page.mouse.up();
    if ((await chosen()) < moved + 5) throw new Error(`plus przytrzymany stoi na ${await chosen()} min`);
  });
  await step('Teren Bractw: czas przewinięty', async () => {
    const points = async () => (await api('/api/character')).character.timePoints?.points;
    // To the end of the building; whoever is on the road is not back yet.
    await page.locator(`${SHEET} .huts-while:has(.huts-medal-badge)`).first().tap();
    const [before, minutes] = [await points(), await chosen()];
    await page.locator(`${SHEET} .huts-golden`).tap();
    await stands('.huts-brought');
    const now = await points();
    if (before !== undefined && now !== before - minutes) throw new Error(`Punktów Czasu było ${before}, przewinięto ${minutes} min, a jest ich ${now}`);
  });
  await step('Teren Bractw: polana po przewinięciu', async () => {
    await shut();
    await page.waitForTimeout(800);
    await whole();
  });
  await cost('polana po miesiącu');
  await step('Teren Bractw: Łowisko', async () => {
    await page.tap('[data-signpost]');
    await page.locator(`${SHEET} .huts-own-road .button`).tap();
    await page.waitForFunction(() => location.hash === '#/bractwa/hunting-ground' && document.querySelector('#screen .page-title') && !document.querySelector('.huts-board'));
    await page.waitForTimeout(800);
  });
  await step('Teren Bractw: z Łowiska z powrotem na polanę', async () => {
    await page.locator('#screen .back-button').first().tap();
    await opened();
    await page.waitForTimeout(1200);
    await whole();
  });

  // ---- Grown to its full ----

  await step('Teren Bractw w pełni rozbudowany', async () => {
    await put('grown', FROM_ICON);
    await opened();
    await page.waitForTimeout(2000);
    await whole();
    await kept('teren-pelny');
  });
  await cost('pełna polana');
  await opens('kłopot', '[data-matter="trouble"]', '.huts-ways');
  await cost('pełna polana i okienko z ruchomą sceną');
  await opens('chwila z wyborem', '.huts-more', '.huts-lines', { then: async () => {
    await page.locator(`${SHEET} [data-matter="person:gniewko"]`).tap();
    await stands('.huts-choices');
  } });
  await opens('co z niej wyszło', `${SHEET} .huts-choices button`, '.huts-happened', { further: true });
  await opens('mistrz i jego opowieść', '[data-hut-roof="hunters"]', '.huts-guild-head', { then: async () => {
    await page.locator(`${SHEET} .huts-guild-head .quiet-button`).first().tap();
    await stands('.tale-seals');
  } });
  await step('Teren Bractw: rozdział opowieści', async () => {
    await page.locator(`${SHEET} .tale-seal-face`).first().tap();
    await page.waitForSelector('.tale-show');
    await page.waitForTimeout(2500);
  });
  await step('Teren Bractw: po rozdziale', async () => {
    await page.locator('.tale-show-close').tap();
    await stands('.huts-person-head');
    await shut();
  });
  // Dragged by a finger from one point of the screen to another.
  async function drag([x0, y0], [x1, y1], { hold = 0, scrolls = true } = {}) {
    await finger.down(x0, y0);
    await page.waitForTimeout(hold);
    const held = await page.evaluate(() => document.querySelector('.huts-board').classList.contains('huts-board--carrying'));
    if (hold && !held) {
      await finger.up(x0, y0);
      return false;
    }
    for (let at = 1; at <= 12; at += 1) {
      const [x, y] = [x0 + ((x1 - x0) * at) / 12, y0 + ((y1 - y0) * at) / 12];
      await finger.move(x, y);
      if (scrolls) await finger.scroll?.(x, y, (x0 - x1) / 12, (y0 - y1) / 12);
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(200);
    await finger.up(x1, y1);
    return true;
  }
  await step('Teren Bractw: palec na obrazie przesuwa stronę', async () => {
    await shut();
    await page.evaluate(() => scrollTo(0, 0));
    for (const down of [-220, -160, 200]) {
      const { board } = await page.evaluate(`(${looked})(${tally})`);
      const [x, y] = [board.x + board.width / 2, board.y + board.height / 2];
      const before = await page.evaluate(() => scrollY);
      await drag([x, y], [x, y + down / 2]);
      await page.waitForTimeout(700);
      const now = await page.evaluate(() => scrollY);
      if (Math.abs(now - before) < 30) throw new Error(`strona nie idzie za palcem (${before} → ${now})`);
      await whole();
    }
    await shut();
  });
  await step('Teren Bractw cały naraz, pod lupą', async () => {
    await page.evaluate(() => scrollTo(0, 0));
    await page.tap('[data-tool="near"]');
    await page.waitForSelector('.huts-board[data-plan="row"]');
    await page.waitForTimeout(800);
    await whole();
    await kept('teren-caly-naraz');
  });
  await cost('pełna polana cała naraz');
  await step('Teren Bractw znowu z bliska', async () => {
    await page.tap('[data-tool="near"]');
    await page.waitForSelector('.huts-board[data-plan="square"]');
    await page.waitForTimeout(600);
    await whole();
  });
  // Somebody is taken by a finger resting on them, wherever in the room they
  // stand now, and let go over another.
  await step('Teren Bractw: ktoś przeniesiony palcem do innej izby', async () => {
    const place = await placeNow();
    const middle = (id) => page.evaluate((room) => { const box = document.querySelector(`[data-room="${room}"]`).getBoundingClientRect(); return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height }; }, id);
    // The page with a room in the middle of what is in sight, so the finger
    // needs to go no farther than to another one there.
    const { board } = await page.evaluate(`(${looked})(${tally})`);
    const inTheMiddle = async (id) => {
      const { y } = await middle(id);
      await page.evaluate((by) => scrollBy(0, by), y - board.y - board.height / 2);
      await page.waitForTimeout(400);
    };
    const inSight = async (id) => { const { y, height } = await middle(id); const { board: now } = await page.evaluate(`(${looked})(${tally})`); return y - height / 2 > now.y + 30 && y + height / 2 < now.y + now.height - 30; };
    for (const room of roomsOf(place).filter((one) => one.people.length > 0)) {
      const goes = place.people.find((one) => one.room === room.id && !one.master && !one.asleep && !one.busy && !one.sick && Object.keys(one.prospects).length > 0);
      if (!goes) continue;
      await inTheMiddle(room.id);
      let to = null;
      for (const id of Object.keys(goes.prospects)) if (!to && id !== room.id && !goes.prospects[id].bed && (await inSight(id))) to = id;
      if (!to) continue;
      const [from, there] = [await middle(room.id), await middle(to)];
      for (const share of [-0.3, -0.15, 0, 0.15, 0.3]) {
        if (!(await drag([from.x + from.width * share, from.y + from.height * 0.25], [there.x, there.y], { hold: 420, scrolls: false }))) {
          await page.waitForTimeout(400);
          await shut();
          continue;
        }
        await page.waitForTimeout(1200);
        const moved = (await placeNow()).people.filter((one) => one.room !== place.people.find(({ id }) => id === one.id)?.room);
        if (moved.length === 0) throw new Error('nikt nie zmienił izby');
        return whole();
      }
    }
    throw new Error('nikogo nie dało się podnieść palcem');
  });
  await step('Teren Bractw: powrót do gry', async () => {
    await page.evaluate(hide, true);
    await page.waitForTimeout(1500);
    await page.evaluate(hide, false);
    await page.waitForTimeout(1500);
    await whole();
  });
  await step('Teren Bractw: powrót do gry, której telefon opróżnił płótna', async () => {
    await page.evaluate(hide, true);
    await page.evaluate(() => window.emptyCanvases());
    await page.waitForTimeout(500);
    await page.evaluate(hide, false);
    await page.waitForTimeout(2000);
    await whole();
  });
  await step('Teren Bractw w pełni rozbudowany, między paskami Safari', async () => {
    await page.setViewportSize({ width: 390, height: IN_SAFARI });
    await page.waitForTimeout(1200);
    await whole();
  });
  await step(`Teren Bractw: ${STAY} s na pełnej polanie`, async () => {
    await page.setViewportSize({ width: 390, height: FROM_ICON });
    await page.waitForTimeout(1000);
    const now = async () => {
      await page.requestGC?.();
      return { memory: memory(), ...(await page.evaluate(() => window.canvasesNow())) };
    };
    const before = await now();
    let last = await page.evaluate(printed);
    for (let gone = 10; gone <= STAY; gone += 10) {
      await page.waitForTimeout(10000);
      const next = await page.evaluate(printed);
      if (next === last) throw new Error(`obraz stoi w miejscu po ${gone} s`);
      last = next;
    }
    await whole();
    const after = await now();
    found.stay = { before, after };
    if (after.bytes > before.bytes * 1.2 + MB) throw new Error(`płótna urosły z ${megabytes(before.bytes)} do ${megabytes(after.bytes)} MB`);
  });
  // What the rest is set beside: the same glade with nothing moving on it, and
  // the Walka's scene, where the character has been sent out before.
  await step('Teren Bractw bez animacji', async () => {
    await page.evaluate(() => localStorage.setItem('insight.motion', 'off'));
    await anew('#/bractwa');
    await opened();
    await page.waitForTimeout(1500);
    await whole();
    await page.tap('[data-tool="near"]');
    await page.waitForSelector('.huts-board[data-plan="row"]');
    await page.waitForTimeout(800);
    await whole();
    await exact();
    await page.tap('[data-tool="near"]');
    await page.waitForSelector('.huts-board[data-plan="square"]');
    await page.waitForTimeout(800);
  });
  await cost('pełna polana bez animacji (dla porównania)');
  await page.evaluate(() => localStorage.setItem('insight.motion', 'on'));
  await anew('#/walka');
  await page.waitForTimeout(2000);
  if ((await page.locator('.scene-walk').count()) > 0) await cost('scena Walki, jedna osoba pieszo (dla porównania)');
  await eye.context().close().catch(() => {});
}

// What was measured of the glade in one state, as a row of the table.
const rowOf = ({ label, size, pictures, frame, longest, scenes, scene, used, canvases, before }) =>
  `| ${[
    label,
    size,
    pictures > 0 ? pictures.toFixed(0) : '–',
    pictures > 0 ? `${frame.toFixed(1)} ms (${longest.toFixed(0)} ms)` : '–',
    scenes > 0 ? `${scenes.toFixed(0)} po ${scene.toFixed(1)} ms` : '–',
    used.page.toFixed(0),
    used.other.toFixed(0),
    ...[canvases, before].map(({ count, bytes }) => `${count}: ${megabytes(bytes)} MB`),
  ].join(' | ')} |`;
function report({ rows, stay }) {
  return [
    '## Teren Bractw: ile kosztuje obraz',
    '',
    'Czas procesora w ms na sekundę gry. „Jeden obraz” to samo rysowanie polany w skrypcie strony, „wątek strony” to wszystkie skrypty, style i układ, a „reszta” to składanie ekranu, które tutaj robi procesor, a w telefonie układ graficzny. To nie jest iPhone, więc liczy się proporcja, a nie wielkość.',
    '',
    '| Polana | płótno | obrazów na sekundę | jeden obraz (najdłużej) | scena w okienku | wątek strony | reszta | płótna w pamięci | przed sprzątaniem |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map(rowOf),
    '',
    ...(stay ? [`Po ${STAY} s na pełnej polanie: płócien ${stay.before.count} → ${stay.after.count} (${megabytes(stay.before.bytes)} → ${megabytes(stay.after.bytes)} MB), pamięć całej przeglądarki ${stay.before.memory.toFixed(0)} → ${stay.after.memory.toFixed(0)} MB.`, ''] : []),
  ];
}
