// Screenshots of the Portale's map (portal-board.js; the author, 2.12.2026:
// „Portale też przeróbmy na mapę z PixelLab z 6 portalami i tylko stopniami
// przy nich”) for the author: the map as it opens (a); on a phone the page
// scrolled down to the whole map over the bottom bar (c); and a portal
// opened (b): on a phone the Portal Drewna's sheet, with its next stage, a
// few stages at one tap, the companions and its sweeps; on a computer,
// whose panel beside the map shows it from the start (a), the Portal Złota
// picked, with no stage open above the one won. Each on a phone (390 × 844
// at twice the pixels) and on computers (1366 × 768 and 1920 × 1080), saved
// as <look>-<letter>-<size>.png; a sheet is taken with the window as tall as
// the sheet, so that it shows whole. On each screen it also looks, at the
// three sizes and at 320 and 430 px, for a page wider than the screen, text
// out of its frame and a plate off the map or over another (as
// tools/layout-check.cjs does), and lists them. The game's animations are
// off, as one may set them, so that no flake of December's snow
// (snowfall.js) sits on a plate.
//
// A character of level 150 and class level 170 with the portals at
// different stages: the Portal Złota at the top open now (150, its padlock),
// the Drewna, Kamienia, Rudy and Materiałów lower, some of today's sweeps
// used, and the Portal Części not entered yet; and a companion hired in the
// Kwatery to go along. Its name is of the old Slavic kind, no player's,
// freed first where an earlier run left it. Against a dev server
// (npm run dev, where PORTAL_BOARD is on) from the repo folder whose local
// D1 it uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/portal-board-shots.cjs [base URL] [folder] [--only a,b] [--look ring|terraces] [--narrow]
// --only: the letters of the screenshots to take anew; the others are only
// looked at. --look: the map's look (portal-board-art.js), the ring by
// default. --narrow: the screenshots at 320 and 430 px kept too.
// Exit code 1 when a screen has a problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const only = option('--only');
const ONLY = only ? new Set(only.split(',')) : null;
const LOOK = option('--look') ?? 'ring';
const narrowAt = args.indexOf('--narrow');
const NARROW = narrowAt >= 0 && Boolean(args.splice(narrowAt, 1));
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'portal-board-shots');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });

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
const NAME = 'Bogumir';
const LEVEL = 150;
const BEST = { gold: 150, wood: 142, stone: 121, ore: 97, materials: 135 };
const SWEPT = { gold: 5, wood: 2, ore: 3, materials: 1 };
// The portal opened in (b): on a phone, and on a computer, whose panel
// shows the Portal Drewna from the start, the first with a stage to fight
// for.
const OPENED = { phone: 'wood', desktop: 'gold' };

// What is out of place on the screen, or in the sheet `frame` (as in
// tools/layout-check.cjs, audit): a page or a sheet wider than the
// screen, text wider than its box, elements past the right edge, and a
// portal's plate outside the map.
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
  // Each portal's plate whole on the map, and no two plates over each other.
  const map = document.querySelector('.portal-board-map');
  if (map && !sheet) {
    const edge = map.getBoundingClientRect();
    const plates = [...map.querySelectorAll('.portal-board-plate')].map((plate) => ({ plate, box: plate.getBoundingClientRect() }));
    for (const { plate, box } of plates) {
      if (box.left < edge.left - 1 || box.right > edge.right + 1 || box.top < edge.top - 1 || box.bottom > edge.bottom + 1) found.push(`tabliczka „${plate.textContent}” wychodzi poza mapę`);
    }
    for (const [index, one] of plates.entries()) {
      for (const other of plates.slice(index + 1)) {
        if (one.box.left < other.box.right && other.box.left < one.box.right && one.box.top < other.box.bottom && other.box.top < one.box.bottom) found.push(`tabliczki „${one.plate.textContent}” i „${other.plate.textContent}” na sobie`);
      }
    }
    if (map.querySelectorAll('.portal-board-place').length !== 6) found.push(`na mapie ${map.querySelectorAll('.portal-board-place').length} portali zamiast 6`);
  }
  return [...new Set(found)];
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const login = `portal${stamp}`;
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
  if ((await api('POST', '/api/character', { name: NAME, classId: 'archer', appearance: 'female' })) >= 400) throw new Error('Nie powstała postać.');
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());
  sql(`UPDATE characters SET level = ${LEVEL}, class_level = 170, gold = 987654, tutorial = NULL, portals = '${JSON.stringify({ best: BEST, day, swept: SWEPT })}' WHERE name = '${NAME}'`);
  // Today's rewards of the days in a row and of the Szczodre Gody calendar
  // taken, so that their windows do not open over the screens.
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  // The Kwatery built and a companion hired from the Karczma, to go along.
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 3, 0, 1 FROM characters WHERE name = '${NAME}'`);
  const { settlement } = await page.evaluate(() => fetch('/api/settlement').then((response) => response.json()));
  const candidate = settlement?.companions?.candidates?.[0];
  if (!candidate || (await api('POST', '/api/settlement/hire', { candidateId: candidate.id })) >= 400) throw new Error('Nie udało się zwerbować towarzysza.');
  if (!(await page.evaluate(() => fetch('/api/content').then((response) => response.json()))).portalBoard) throw new Error('Mapa Portali jest wyłączona: uruchom npm run dev (PORTAL_BOARD).');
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

  for (const size of [...SIZES, ...CHECKED]) {
    const keep = NARROW || SIZES.includes(size);
    const context = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.scale, isMobile: size.mobile, hasTouch: size.mobile, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage });
    await context.addInitScript(() => localStorage.setItem('insight.motion', 'off'));
    const view = await context.newPage();
    const errors = [];
    view.on('pageerror', (error) => errors.push(error.message));
    const shot = async (letter) => {
      if (!keep || (ONLY && !ONLY.has(letter))) return;
      await view.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
      await view.screenshot({ path: path.join(OUT, `${LOOK}-${letter}-${size.id}.png`) });
    };
    let step = '';
    try {
      // (a) The map as it opens.
      step = 'a';
      await view.goto(`${BASE}/?portalArt=${LOOK}#/portale`);
      await view.locator(`.portal-board--${LOOK} .portal-board-place`).first().waitFor({ timeout: 15000 });
      await view.waitForTimeout(1500);
      await closeSheets(view);
      await look(view, size, 'mapa');
      await shot('a');
      // (c) On a phone, the page scrolled down to the whole map, its foot
      // over the bottom bar.
      if (size.mobile) {
        step = 'c';
        await view.evaluate(() => {
          const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-height')) || 0;
          const box = document.querySelector('.portal-board').getBoundingClientRect();
          window.scrollBy(0, box.bottom - (window.innerHeight - nav - 12));
        });
        await view.waitForTimeout(500);
        await look(view, size, 'cała mapa');
        await shot('c');
        await view.evaluate(() => window.scrollTo(0, 0));
      }
      // (b) A portal opened: its sheet on a phone, its panel beside the map
      // on a computer.
      step = 'b';
      const opened = OPENED[size.mobile ? 'phone' : 'desktop'];
      await view.locator(`.portal-board-place[data-portal="${opened}"]`).click();
      if (size.mobile) {
        await view.locator('#sheet[open] .portal-board-sheet .portal-fight').waitFor({ timeout: 5000 });
        await tallFor(view, size);
        await look(view, size, 'okienko portalu', '#sheet');
        await shot('b');
        await view.setViewportSize({ width: size.width, height: size.height });
        await closeSheets(view);
      } else {
        await view.locator(`.portal-board-place[data-portal="${opened}"][aria-pressed="true"]`).waitFor({ timeout: 5000 });
        await view.locator('.portal-board-panel .button--world').waitFor({ timeout: 5000 });
        await view.waitForTimeout(400);
        await look(view, size, 'panel portalu');
        await shot('b');
      }
    } catch (error) {
      problems += 1;
      console.log(`✖ ${size.id} (${step}): ${error.message.split('\n').slice(0, 12).join(' | ')}`);
      if (keep) await view.screenshot({ path: path.join(OUT, `${LOOK}-error-${size.id}.png`) }).catch(() => {});
    }
    if (errors.length > 0) {
      problems += errors.length;
      console.log(`✖ ${size.id}: błędy strony: ${errors.join(' | ')}`);
    }
    await context.close();
  }
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
