// Screenshots of the Wieże as a board for the author's review page
// (DECISIONS.md, "Nowe Wieże: przebudowa", 4; TOWER_BOARD, on in npm run
// dev), in each of the tower's two looks (?towerArt=outside and
// ?towerArt=inside, tower-board-art.js): the board as it opens, on the
// character's next floor (a); scrolled to floor 100, the first of several
// champions at once (b); the floor of a champion with its guard, floor 150,
// tapped: its sheet on a phone, its panel beside the board on a computer
// (c); and the Wieża Przymierzy, on its own next floor (d). Each on a phone
// (390 × 844 at twice the pixels) and on computers (1366 × 768 and
// 1920 × 1080), saved as <look>-<letter>-<size>.png; a sheet is taken with
// the window as tall as the sheet, so that it shows whole. On each screen it
// also looks, at the three sizes and at 320 and 430 px, for a page wider
// than the screen and text out of its frame (as tools/layout-check.cjs
// does), and lists them.
//
// A character of level 230 and class level 200, with the Wieża Solo won up
// to floor 136 and the Wieża Przymierzy to floor 41, and a companion hired
// in the Kwatery to climb the Wieża Przymierzy beside it; its name is of the
// old Slavic kind, no player's, freed first where an earlier run left it.
// Against a dev server (npm run dev) from the repo folder whose local D1 it
// uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/tower-board-shots.cjs [base URL] [folder] [--only a,c]
// --only: the letters of the screenshots to take anew; the others are only
// looked at. Exit code 1 when a screen has a problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? new Set(args.splice(onlyAt, 2)[1].split(',')) : null;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'tower-board-shots');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });

const LOOKS = ['outside', 'inside'];
const SIZES = [
  { id: '390', width: 390, height: 844, scale: 2, mobile: true },
  { id: '1366', width: 1366, height: 768, scale: 1, mobile: false },
  { id: '1920', width: 1920, height: 1080, scale: 1, mobile: false },
];
// Only looked at, not kept.
const CHECKED = [
  { id: '320', width: 320, height: 568, scale: 1, mobile: true },
  { id: '430', width: 430, height: 932, scale: 1, mobile: true },
];
const NAME = 'Wszemir';
const PROGRESS = { best: { solo: 136, party: 41 } };
// The floors the screenshots show: a hundredth one, of several champions
// at once, and one of a champion with its guard.
const HUNDREDTH = 100;
const CHAMPION = 150;

// What is out of place on the screen, or in the sheet `frame` (as in
// tools/layout-check.cjs, audit): a page or a sheet wider than the
// screen, text wider than its box, elements past the right edge.
function audit(frame) {
  const found = [];
  const label = (el) => `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : ''}`;
  const sheet = frame ? document.querySelector(frame) : null;
  let vw = document.documentElement.clientWidth;
  if (sheet) {
    const wider = sheet.scrollWidth - sheet.clientWidth;
    if (wider > 1) found.push(`okienko przewija się na boki o ${wider} px`);
    const box = sheet.getBoundingClientRect();
    vw = box.left + sheet.clientLeft + sheet.clientWidth;
  } else {
    const wider = document.documentElement.scrollWidth - vw;
    if (wider > 1) found.push(`strona szersza od ekranu o ${wider} px`);
  }
  const top = sheet ?? document.body;
  const clipped = (el) => {
    for (let up = el.parentElement; up && up !== top; up = up.parentElement) {
      const x = getComputedStyle(up).overflowX;
      if (x !== 'visible') return true;
    }
    return false;
  };
  for (const el of top.querySelectorAll('*')) {
    if (el.closest('[hidden], [aria-hidden="true"]')) continue;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1 && style.overflowX === 'visible' && !clipped(el)) {
      found.push(`${label(el)}: „${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    }
    if (box.right > vw + 1 && box.left < vw && !clipped(el) && style.position !== 'fixed') found.push(`${label(el)}: ${Math.round(box.right - vw)} px za prawą krawędzią`);
  }
  // A floor's plate inside the board's frame, whole.
  const stage = document.querySelector('.tower-board-stage');
  if (stage && !sheet) {
    const edge = stage.getBoundingClientRect();
    for (const plate of stage.querySelectorAll('.tower-board-plate')) {
      const box = plate.getBoundingClientRect();
      if (box.bottom < edge.top || box.top > edge.bottom) continue;
      if (box.left < edge.left - 1 || box.right > edge.right + 1) found.push(`tabliczka „${plate.textContent}” wychodzi poza planszę`);
    }
  }
  return [...new Set(found)];
}

// The board's view scrolled so that `floor`'s place is in the middle of
// the board's part in sight (on a phone the bottom bar hides its foot),
// counted from a floor on the page (the board draws only those in sight).
function scrollToFloor(floor) {
  const stage = document.querySelector('.tower-board-stage');
  const drawn = stage.querySelector('.tower-board-floor');
  const height = drawn.offsetHeight;
  const top = drawn.offsetTop + (Number(drawn.dataset.floor) - floor) * height;
  const box = stage.getBoundingClientRect();
  const over = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0;
  const middle = (Math.max(box.top, over) + Math.min(box.bottom, window.innerHeight - nav)) / 2 - box.top;
  stage.scrollTop = top + height * 0.6 - middle;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const login = `wieza${stamp}`;
  // The name of an earlier run, freed.
  sql(`UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key = '${NAME.toLowerCase()}'`);

  const first = await browser.newContext({ locale: 'pl-PL' });
  const page = await first.newPage();
  await page.goto(BASE);
  const api = (method, url, body) =>
    page.evaluate(async ({ method, url, body }) => (await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })).status, { method, url, body });
  await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  if ((await api('POST', '/api/character', { name: NAME, classId: 'warrior', appearance: 'male' })) >= 400) throw new Error('Nie powstała postać.');
  sql(`UPDATE characters SET level = 230, class_level = 200, gold = 987654, tutorial = NULL, towers = '${JSON.stringify(PROGRESS)}' WHERE name = '${NAME}'`);
  // Today's rewards of the days in a row and of the Szczodre Gody calendar
  // taken, so that their windows do not open over the screens.
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  // The Kwatery built and a companion hired from the Karczma, for the Wieża
  // Przymierzy.
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 3, 0, 1 FROM characters WHERE name = '${NAME}'`);
  const { settlement } = await page.evaluate(() => fetch('/api/settlement').then((response) => response.json()));
  const candidate = settlement?.companions?.candidates?.[0];
  if (!candidate || (await api('POST', '/api/settlement/hire', { candidateId: candidate.id })) >= 400) throw new Error('Nie udało się zwerbować towarzysza.');
  const storage = await first.storageState();
  await first.close();

  let problems = 0;
  const look = async (view, size, screen, frame = null) => {
    const found = await view.evaluate(audit, frame);
    for (const one of found) console.log(`✖ ${size.id} ${screen}: ${one}`);
    problems += found.length;
  };
  // A sheet open over the screen, whole: the window as tall as the sheet.
  const tallFor = async (view, size) => {
    const height = await view.evaluate(() => document.querySelector('#sheet .sheet-body')?.scrollHeight ?? 0);
    const room = size.mobile ? 0.85 : 0.88;
    await view.setViewportSize({ width: size.width, height: Math.max(size.height, Math.ceil(height / room) + 8) });
    await view.waitForTimeout(500);
  };
  const closeSheets = async (view) => {
    for (let tries = 0; tries < 3 && (await view.locator('#sheet[open]').count()) > 0; tries += 1) {
      await view.keyboard.press('Escape');
      await view.waitForTimeout(300);
    }
  };

  for (const tower of LOOKS) {
    for (const size of [...SIZES, ...CHECKED]) {
      const keep = SIZES.includes(size);
      const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, isMobile: size.mobile, hasTouch: size.mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage });
      const view = await context.newPage();
      const errors = [];
      view.on('pageerror', (error) => errors.push(error.message));
      // The board fits the screen, so each is taken at the screen's size,
      // once the pictures on it (the creatures' sprites) are in.
      const shot = async (letter) => {
        if (!keep || (ONLY && !ONLY.has(letter))) return;
        await view.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
        await view.screenshot({ path: path.join(OUT, `${tower}-${letter}-${size.id}.png`) });
      };
      let step = '';
      try {
        // (a) The board as it opens, on the character's next floor.
        step = 'a';
        await view.goto(`${BASE}/?towerArt=${tower}#/wieze`);
        await view.locator('.tower-board-floor--next').first().waitFor({ timeout: 15000 });
        await view.waitForTimeout(1500);
        await closeSheets(view);
        await look(view, size, `${tower} plansza`);
        await shot('a');
        // (b) Scrolled down to floor 100, of several champions at once.
        step = 'b';
        await view.evaluate(scrollToFloor, HUNDREDTH);
        await view.locator(`.tower-board-floor[data-floor="${HUNDREDTH}"]`).waitFor({ timeout: 5000 });
        await view.waitForTimeout(600);
        await look(view, size, `${tower} piętro ${HUNDREDTH}`);
        await shot('b');
        // (c) Floor 150's champion with its guard: its sheet on a phone,
        // its panel beside the board on a computer.
        step = 'c';
        await view.evaluate(scrollToFloor, CHAMPION);
        const floor = view.locator(`.tower-board-floor[data-floor="${CHAMPION}"]`);
        await floor.waitFor({ timeout: 5000 });
        await view.waitForTimeout(400);
        await floor.locator('.tower-board-plate').click();
        if (size.mobile) {
          await view.locator('#sheet[open] .tower-board-sheet .danger-row').first().waitFor({ timeout: 5000 });
          await tallFor(view, size);
          await look(view, size, `${tower} okienko piętra ${CHAMPION}`, '#sheet');
          await shot('c');
          await view.setViewportSize({ width: size.width, height: size.height });
          await closeSheets(view);
        } else {
          await view.locator(`.tower-board-panel .card-title:text("${CHAMPION}")`).waitFor({ timeout: 5000 });
          await view.waitForTimeout(400);
          await look(view, size, `${tower} panel piętra ${CHAMPION}`);
          await shot('c');
        }
        // (d) The Wieża Przymierzy, on its own next floor.
        step = 'd';
        await view.locator('.tower-board-switch [data-tower="party"]').click();
        await view.locator('.tower-board-floor--next[data-floor="42"]').waitFor({ timeout: 5000 });
        await view.waitForTimeout(800);
        await look(view, size, `${tower} Wieża Przymierzy`);
        await shot('d');
      } catch (error) {
        problems += 1;
        console.log(`✖ ${tower} ${size.id} (${step}): ${error.message.split('\n').slice(0, 12).join(' | ')}`);
        if (keep) await view.screenshot({ path: path.join(OUT, `error-${tower}-${size.id}.png`) }).catch(() => {});
      }
      if (errors.length > 0) {
        problems += errors.length;
        console.log(`✖ ${tower} ${size.id}: błędy strony: ${errors.join(' | ')}`);
      }
      await context.close();
    }
  }
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
