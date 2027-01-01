// The Wieże clicked through on a computer in one browser (BROWSER=chromium,
// firefox or webkit): a floor of the board, the way in and the report behind it,
// at the window sizes of laptops and desktops (the author, 28.12.2026: „na
// komputerze Wieże nie działają, że nic nie da się kliknąć”). The game runs in
// the same job (.github/workflows/mount-films.yml, `what: towers`), with a player
// of its own, so nothing touches the live game.
const { execFileSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const playwright = require(process.env.PLAYWRIGHT ?? 'playwright');

const BASE = process.env.BASE ?? 'https://localhost:8787';
const BROWSER = process.env.BROWSER ?? 'chromium';
const SIZES = (process.env.SIZES ?? '1100x620,1280x600,1366x650,1536x730,1920x950').split(',').map((size) => size.split('x').map(Number));
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });

(async () => {
  const browser = await playwright[BROWSER].launch();
  const context = await browser.newContext({ viewport: { width: 1366, height: 650 }, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', ignoreHTTPSErrors: true });
  await context.addInitScript(() => {
    try {
      localStorage.setItem('insight.language', 'pl');
      sessionStorage.setItem('insight.language-picked', '1');
      // A runner has no mouse of its own, so a browser may say it is a phone.
      localStorage.setItem('insight.layout', 'desktop');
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
  sql('UPDATE characters SET level = 120, class_level = 110, hp_at = 0, tutorial = NULL');
  if (made >= 300 || born >= 300) throw new Error(`the player was not made: ${made}, ${born}`);

  // The Wieże opened anew, once the windows of a player's first day (the daily reward, the news) are closed.
  const open = async () => {
    await page.goto('about:blank');
    await page.goto(`${BASE}/#/wieze`);
    await page.waitForSelector('.tower-board-panel .card-title').catch(async (error) => {
      const seen = await page.evaluate(() => ({ layout: document.documentElement.dataset.layout, hash: location.hash, board: document.querySelectorAll('.tower-board').length, says: document.querySelector('main')?.textContent.trim().slice(0, 120) }));
      throw new Error(`${JSON.stringify(seen)} ${JSON.stringify(errors.slice(0, 3))} ${error.message}`);
    });
    for (let quiet = 0; quiet < 4; quiet++) {
      await page.waitForTimeout(500);
      const closed = await page.evaluate(() => {
        const [dialog] = document.querySelectorAll('dialog[open]');
        const button = dialog?.querySelector('.sheet-close') ?? [...(dialog?.querySelectorAll('button') ?? [])].find((one) => /Później|Rozumiem|Zamknij/.test(one.textContent));
        button?.click();
        return Boolean(dialog);
      });
      if (closed) quiet = -1;
    }
  };
  let bad = 0;
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await open();
    // A press as long as a hand's, in the middle of what `find` gives, when nothing lies over it.
    const press = async (find) => {
      const at = await page.evaluate(find);
      if (!at || !at.free) return at ?? null;
      await page.mouse.move(at.x, at.y);
      await page.mouse.down();
      await page.waitForTimeout(110);
      await page.mouse.up();
      await page.waitForTimeout(1200);
      return at;
    };
    const title = () => page.evaluate(() => document.querySelector('.tower-board-panel .card-title')?.textContent ?? null);
    const before = await title();
    const floor = await press(() => {
      const stage = document.querySelector('.tower-board-floor')?.closest('[class*=stage]')?.getBoundingClientRect();
      const chosen = document.querySelector('.tower-board-panel .card-title').textContent.match(/\d+/)[0];
      // Another floor, in the middle of as much of it as shows.
      const shown = [...document.querySelectorAll('.tower-board-floor')]
        .filter((one) => one.dataset.floor !== chosen)
        .map((one) => {
          const { left, width, top, bottom } = one.getBoundingClientRect();
          return { one, x: left + width / 2, from: Math.max(top, stage.top), to: Math.min(bottom, stage.bottom, innerHeight) };
        })
        .sort((a, b) => b.to - b.from - (a.to - a.from));
      if (!shown[0] || shown[0].to - shown[0].from < 20) return null;
      const { one, x, from, to } = shown[0];
      const y = (from + to) / 2;
      const over = document.elementFromPoint(x, y);
      return { x, y, free: over === one || one.contains(over), over: String(over?.className?.baseVal ?? over?.className) };
    });
    const other = await title();
    await open();
    const enter = await press(() => {
      const button = [...document.querySelectorAll('.tower-board-panel button')].find((one) => /^Wejdź/.test(one.textContent));
      if (!button) return null;
      const box = button.getBoundingClientRect();
      const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
      const over = document.elementFromPoint(x, y);
      return { x, y, bottom: Math.round(box.bottom), off: button.disabled, free: over === button || button.contains(over), over: String(over?.className?.baseVal ?? over?.className ?? 'poza oknem') };
    });
    const hash = await page.evaluate(() => location.hash);
    const works = Boolean(floor?.free) && other !== before && hash.startsWith('#/raport');
    if (!works) bad += 1;
    console.log(`${BROWSER} ${width}x${height}: ${works ? 'działa' : 'NIE DZIAŁA'}; piętro ${before} -> ${other}${floor?.free ? '' : ` (${JSON.stringify(floor)})`}; „Wejdź” kończy się na ${enter?.bottom} px${enter?.free ? '' : ` i leży pod: ${enter?.over}`}; dalej ${hash.replace(/\d+/, 'N')}`);
  }
  console.log(`${BROWSER} ${browser.version()}: błędy na stronie ${JSON.stringify(errors.slice(0, 5))}`);
  await browser.close();
  if (bad > 0) process.exitCode = 1;
})().catch((error) => {
  console.error('nie wyszło:', String(error.message).slice(0, 300));
  process.exit(1);
});
