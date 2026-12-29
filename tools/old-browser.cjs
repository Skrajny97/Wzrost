// The game looked at in an old browser (an old Playwright's Chromium): the Wieże first, then the
// main screens, on a computer's window, the layout chosen by the game itself: what stands on
// the Wieże's screen, the errors of the page and a picture of each screen (a player,
// 29.12.2026, in an old Opera: only the switch of the two towers, no character and no
// „Wejdź”). The game runs in the same job (.github/workflows/mount-films.yml, `what: old`),
// with a player of its own, so nothing touches the live game.
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const playwright = require(process.env.PLAYWRIGHT ?? 'playwright');

const BASE = process.env.BASE ?? 'https://localhost:8787';
const BROWSER = process.env.BROWSER ?? 'chromium';
const [WIDTH, HEIGHT] = (process.env.SIZE ?? '1366x650').split('x').map(Number);
const SLOW = Number(process.env.SLOW ?? 1);
const fs = require('node:fs');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });

(async () => {
  const browser = await playwright[BROWSER].launch({ args: (process.env.FLAGS ?? '').split(' ').filter(Boolean) });
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ignoreHTTPSErrors: true });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('insight.language', 'pl');
      sessionStorage.setItem('insight.language-picked', '1');
    } catch {
      // The page asks for the language then.
    }
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message).slice(0, 160)));
  await page.goto(BASE);
  const post = (path, body) => page.evaluate(async ([to, given]) => (await fetch(to, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(given) })).status, [path, body]);
  const who = `t${randomBytes(6).toString('hex')}`;
  const made = await post('/api/auth/register', { login: who, email: [who, 'example.com'].join('@'), password: randomBytes(12).toString('hex'), adult: true });
  sql('UPDATE users SET email_required = 0, email_confirmed_at = 1, skip_tutorials = 1');
  const born = await post('/api/character', { name: 'Wieżowa', classId: 'warrior', appearance: 'female' });
  sql('UPDATE characters SET level = 52, class_level = 50, hp_at = 0, tutorial = NULL');
  if (made >= 300 || born >= 300) throw new Error(`the player was not made: ${made}, ${born}`);

  page.on('console', (message) => message.type() === 'error' && errors.push(`konsola: ${message.text().slice(0, 160)}`));
  fs.mkdirSync('old', { recursive: true });
  if (SLOW > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: SLOW });
  const quiet = async () => {
    for (let calm = 0; calm < 3; calm++) {
      await page.waitForTimeout(500);
      const closed = await page.evaluate(() => {
        const [dialog] = document.querySelectorAll('dialog[open]');
        const button = (dialog && dialog.querySelector('.sheet-close')) || [...((dialog && dialog.querySelectorAll('button')) || [])].find((one) => /Później|Rozumiem|Zamknij|Dalej/.test(one.textContent));
        if (button) button.click();
        return Boolean(dialog);
      });
      if (closed) calm = -1;
    }
  };
  const VERSION = browser.version();
  console.log(`Chromium ${VERSION}, okno ${WIDTH}x${HEIGHT}, procesor ${SLOW}x wolniejszy`);
  const look = async (hash, name) => {
    const from = errors.length;
    await page.goto('about:blank');
    await page.goto(`${BASE}/${hash}`);
    await quiet();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `old/${VERSION.split('.')[0]}-${name}.png` });
    return errors.slice(from);
  };
  for (const time of ['pierwszy', 'drugi']) {
    const said = await look('#/wieze', `wieze-${time}`);
    const seen = await page.evaluate(() => {
      const place = (selector) => [...document.querySelectorAll(selector)].map((one) => {
        const { left, top, width, height } = one.getBoundingClientRect();
        const over = document.elementFromPoint(left + width / 2, top + height / 2);
        return `${Math.round(left)},${Math.round(top)} ${Math.round(width)}x${Math.round(height)}${getComputedStyle(one).display === 'none' ? ' display none' : ''}${over && (over === one || one.contains(over) || over.contains(one)) ? '' : ` pod: ${over && String(over.className.baseVal || over.className || over.tagName).slice(0, 40)}`}`;
      });
      return { uklad: document.documentElement.dataset.layout, ekran: place('.screen-body, .screen--game'), przelacznik: place('.tower-board-switch'), wejdz: place('.tower-board-enter .button'), panel: place('.tower-board-panel'), tresc: (document.querySelector('.tower-board-panel') || {}).textContent?.slice(0, 160), postac: place('.tower-board-hero'), plansza: place('.tower-board-stage'), pietra: document.querySelectorAll('.tower-board-floor').length, przewiniete: (document.querySelector('.tower-board-stage') || {}).scrollTop };
    });
    console.log(`Wieże (${time} raz): ${JSON.stringify(seen)}`);
    console.log(`  błędy: ${JSON.stringify(said)}`);
  }
  for (const [name, hash] of Object.entries({ walka: '#/walka', postac: '#/postac', statystyki: '#/postac/statystyki', oboz: '#/oboz', osada: '#/osada', profesje: '#/profesje', spolecznosc: '#/spolecznosc', sklep: '#/sklep', arena: '#/arena', labirynt: '#/labirynt', kultywacja: '#/kultywacja', chata: '#/chata' })) {
    const said = await look(hash, name);
    console.log(`${name}: ${await page.evaluate(() => `${location.hash} ${(document.querySelector('.screen-body, .screen--game') || document.body).textContent.length} znaków`)}, błędy ${JSON.stringify(said)}`);
  }
  await browser.close();
})().catch((error) => {
  console.error('nie wyszło:', String(error.message).slice(0, 300));
  process.exit(1);
});
