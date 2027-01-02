// Records the running game for a short clip about it (the author, 2.01.2027: „krótkim filmikiem
// pokazującym elementy rozgrywki”), on the showcase of tools/store-scenes.cjs: an exploration, a
// champion's fight, three heroes, the evolutions, the Camp, the Labirynt, the Podbój, the Opiekun
// and the Arena. The page's two clocks go at RATE of their pace meanwhile, so that every frame of
// the game is caught however slow the machine; cut.py puts them back to their pace at 30 a second,
// with the captions of bands.cjs and the game's own music:
//
//   NODE_PATH=$(npm root -g) node tools/store-scenes.cjs --only none --base <base>     the showcase, once
//   npx wrangler dev --port 8481 --persist-to <base> …                                 (the variables: VARS there)
//   NODE_PATH=$(npm root -g) node tools/promo-clip/record.cjs --at http://localhost:8481 --base <base> --work <folder> [--only boss,arena] [--rate 0.2]
//   NODE_PATH=$(npm root -g) node tools/promo-clip/bands.cjs --work <folder>
//   python3 tools/promo-clip/cut.py --work <folder>                                    <folder>/insight.mp4
//
// The frames take some gigabytes: keep the folder out of the repository. Look at every cut.
const fs = require('node:fs');
const path = require('node:path');
const { SCENES, baseIn, closeWindows, go, holdWalk, open, openFight, ownClock, pace, shiftClock, shiftTo, zoneAt } = require('../store-scenes.cjs');

const arg = (name, otherwise) => (process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : otherwise);
const RATE = Number(arg('rate', 0.2));
const OUT = path.join(path.resolve(arg('work', 'promo-clip')), 'raw');

// What the page shows from now on, `ms` of the game's time long. `scroll`: from where to where
// the page moves meanwhile, gently at both ends.
async function film(view, name, ms, { scroll = null } = {}) {
  const folder = path.join(OUT, name);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const cdp = await view.context().newCDPSession(view);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    const file = `f${String(frames.length).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(folder, file), Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp });
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 96, everyNthFrame: 1 });
  const long = ms / RATE;
  if (scroll) await view.evaluate(([from, to, long]) => {
    const start = Date.now();
    const go = () => {
      const part = Math.min(1, (Date.now() - start) / long);
      const eased = part < 0.5 ? 2 * part * part : 1 - (2 - 2 * part) ** 2 / 2;
      scrollTo({ top: from + (to - from) * eased, behavior: 'instant' });
      if (part < 1) window.ownClock.frame(go);
    };
    go();
  }, [...scroll, long]);
  await new Promise((done) => setTimeout(done, long + 150));
  await cdp.send('Page.stopScreencast').catch(() => {});
  await cdp.detach().catch(() => {});
  const first = frames[0]?.at ?? 0;
  fs.writeFileSync(path.join(folder, 'frames.json'), JSON.stringify({ rate: RATE, ms, frames: frames.map(({ file, at }) => ({ file, at: (at - first) * 1000 * RATE })) }));
  console.log(`✔ ${name}: ${frames.length} klatek na ${ms} ms gry`);
}
// As the store's pictures hide them, but the fight's camera moves.
const HIDE = `
  .edge-tabs, .chat-bubble, .chat-say, .chat-back, .back-to-top, .toast, .narrator, .guide-note, .guide-ring,
  .community-dot, .board-place-dot, .guild-place-dot, .ex-square-dot, .ex-node-dot, .camp-plot-dot, .settlement-place-dot,
  .encyclopedia-dot, .fold-part-dot, .chat-bubble-dot, .char-switch-dot, .guild-stash-pocket-dot, .nav-item--ready .nav-icon::after,
  .camp-button--ready::after, .encyclopedia-button--ready::after, .quest-button--ready::after, .system-shop--ready::after, .settings-button--ready::after { display: none !important; }
  *::-webkit-scrollbar { display: none; }
`;
const put = (css) => { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; };
const wait = (view, ms) => view.waitForTimeout(ms);
async function page(game, hero, hour = 13) {
  game.db.prepare('UPDATE users SET language = ? WHERE login = ?').run('pl', `hero_${hero}`);
  const context = await game.sharp.newContext({ viewport: null, locale: 'pl-PL', timezoneId: zoneAt(hour), storageState: await game.sign(hero) });
  await context.addInitScript(shiftClock, shiftTo(hour));
  await context.addInitScript(ownClock);
  await context.addInitScript(put, HIDE);
  const view = await context.newPage();
  view.base = game.base;
  return view;
}
async function at(game, hero, hash, hour) {
  const view = await page(game, hero, hour);
  await go(view, hash);
  await wait(view, 900);
  await closeWindows(view);
  return view;
}
const done = (view) => view.context().close();
const topOf = (view, selector, gap = 10) => view.evaluate(([selector, gap]) => document.querySelector(selector).getBoundingClientRect().top + scrollY - document.querySelector('.topbar').getBoundingClientRect().bottom - gap, [selector, gap]);

const TAKES = {
  async wyprawa(game) {
    await SCENES.wyprawa.before(game, 'pl');
    const view = await at(game, 'milena', '#/walka', 13);
    await view.locator('.scene-walk').waitFor();
    await wait(view, 1500);
    await holdWalk(view, 39500);
    await pace(view, RATE);
    await view.evaluate(() => { for (const animation of document.getAnimations()) animation.play(); });
    await film(view, 'wyprawa', 9000);
    await done(view);
  },
  async boss(game) {
    const made = await SCENES.boss.before(game, 'pl');
    const number = made.report.fights.findIndex((fight) => fight.champion);
    const view = await at(game, 'mira', `#/raport/${made.id}`, 13);
    await pace(view, 0.5);
    await openFight(view, number);
    await pace(view, RATE);
    await film(view, 'boss', 11000);
    await done(view);
  },
  async postac(game) {
    for (const hero of ['mira', 'radomir', 'bogdan']) {
      const view = await at(game, hero, '#/postac', 13);
      await wait(view, 600);
      await pace(view, RATE);
      await film(view, `postac-${hero}`, 1800);
      await done(view);
    }
  },
  async ewolucja(game) {
    const view = await at(game, 'bogdan', '#/postac/ewolucja/drzewko', 13);
    await view.locator('.evo-tree').waitFor();
    await wait(view, 600);
    const from = await topOf(view, '.evo-tree', 4);
    const to = await view.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await view.evaluate((top) => scrollTo({ top, behavior: 'instant' }), from);
    await pace(view, RATE);
    await film(view, 'ewolucja', 3200, { scroll: [from, Math.min(to, from + 640)] });
    await done(view);
  },
  async oboz(game) {
    const view = await at(game, 'mira', '#/oboz', 19);
    await wait(view, 1200);
    const from = await topOf(view, '.camp-scene', 0);
    const to = await view.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    await view.evaluate((top) => scrollTo({ top, behavior: 'instant' }), from);
    await wait(view, 400);
    await pace(view, RATE);
    await film(view, 'oboz', 3600, { scroll: [from, Math.min(to, from + 760)] });
    await done(view);
  },
  async labirynt(game) {
    const view = await at(game, 'mira', '#/labirynt', 13);
    await wait(view, 1500);
    await pace(view, RATE);
    const filming = film(view, 'labirynt', 5200);
    await wait(view, 500 / RATE);
    await view.evaluate(() => [...document.querySelectorAll('button')].find((one) => /Idź dalej sam/i.test(one.textContent)).click());
    await filming;
    await done(view);
  },
  async opiekun(game) {
    const view = await at(game, 'mira', '#/gildia/keeper', 13);
    await wait(view, 1500);
    await pace(view, RATE);
    await film(view, 'opiekun', 4200);
    await done(view);
  },
  async podboj(game) {
    const view = await at(game, 'mira', '#/gildia/conquest', 13);
    await view.locator('.conquest-map').waitFor();
    await wait(view, 1200);
    const from = await topOf(view, '.conquest-map', 8);
    await view.evaluate((top) => scrollTo({ top, behavior: 'instant' }), from);
    await pace(view, RATE);
    await film(view, 'podboj', 2600, { scroll: [from, from + 60] });
    await done(view);
  },
  async arena(game) {
    await SCENES.arena.before(game, 'pl');
    const view = await at(game, 'bogdan', '#/osada/arena/teams', 13);
    await pace(view, 0.5);
    await view.locator('.pvp-arena-last .pvp-arena-watch').evaluate((button) => button.click());
    await view.locator('#sheet .arena').waitFor();
    await wait(view, 700);
    await view.evaluate(() => {
      const arena = document.querySelector('#sheet .arena');
      let box = arena.parentElement;
      while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
      box?.scrollBy({ top: arena.getBoundingClientRect().top - document.querySelector('.topbar').offsetHeight - 10, behavior: 'instant' });
    });
    await pace(view, RATE);
    await film(view, 'arena', 11000);
    await done(view);
  },
};

(async () => {
  const game = await open({ at: arg('at', 'http://localhost:8481'), sqlite: baseIn(path.resolve(arg('base'))) });
  // A screen with three pixels to one of the page's by itself: a recording keeps them all then.
  const { chromium } = require('playwright');
  game.sharp = await chromium.launch({ args: ['--disable-dev-shm-usage', '--force-device-scale-factor=3', '--window-size=360,800', '--hide-scrollbars'] });
  const only = arg('only')?.split(',');
  for (const name of Object.keys(TAKES)) {
    if (only && !only.includes(name)) continue;
    try {
      await TAKES[name](game);
    } catch (error) {
      console.log(`✖ ${name}: ${String(error.stack).split('\n').slice(0, 4).join(' | ')}`);
    }
  }
  await game.sharp.close();
  await game.close();
})();
