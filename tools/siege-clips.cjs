// The clips of the Oblężenie's tutorial (src/client/siege-tutorial.js,
// data/guilds.json siege.tutorial; DECISIONS.md, "Nowa Gildia: plac grodu i
// Oblężenia Grodów", point 14), recorded from the game on a dev server (npm
// run dev, with --var SIEGE_TUTORIAL:on for the tutorial itself) on a phone
// of 390 × 844 at twice the pixels: real sieges laid by tools/siege-scene.cjs
// and resolved by the server, a character of level 146 leading a guild of
// twelve, all with names of the old Slavic kind, no player's (as
// tools/guild-board-shots.cjs makes them). Each clip is the steps of one
// tip played as a player would, a light ring where a finger taps, the
// browser's frames as it paints them (the DevTools screencast), then cut to
// a frame of 4 : 5 that follows what the clip shows (390 × 488 of the
// screen, 780 × 976 pixels), at 30 frames a second, fading in and out so
// that the loop shows where it starts again: an MP4 (H.264, yuv420p,
// without sound) in <folder>/<language>/<clip>.mp4.
//   order     a turn's order: "Wydaj rozkaz", the Brama on the field,
//             "Szturm", "Wydaj rozkaz" (the attack on its fifth turn)
//   together  the guild's orders on the field and by section, the last
//             turn's results and clashes, a clash played back
//   machines  "Wpłać" on the Katapulta, "Do końca", the machine built
//   hall      the Sala Narad: "Ustaw czempionów", five members, saved, the
//             last turn's duels
//   rewards   a siege won: the whole fort taken, its Sława, chests and the
//             enemy's banner
// The snow of December is hidden, on the castle too, as the clips outlive it, and
// the tutorial itself counts as seen, so that it does not open over the clips.
//
//   NODE_PATH=$(npm root -g) node tools/siege-clips.cjs [base URL] [folder] [--only order,hall] [--lang pl,en] [--frames folder] [--slow 3] [--keep] [--probe]
// The folder defaults to src/client/video/siege-tutorial, the frames' to
// one in the system's temporary folder; --keep leaves the frames there for a
// look, --probe only takes a picture of each clip's screen before it plays.
// --slow 3: on a busy computer, which paints too few frames in a second, the
// page lives three times slower while it is filmed, its clock, its timers and
// its animations alike, and the clip is as quick and as long as ever.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { RIVALS, rivalsSql, siegeSql } = require('./siege-scene.cjs');

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const ONLY = option('--only')?.split(',') ?? null;
const LANGS = option('--lang')?.split(',') ?? ['pl', 'en'];
const FRAMES = option('--frames') ?? path.join(os.tmpdir(), 'insight-siege-frames');
const SLOW = Math.max(1, Number(option('--slow')) || 1);
const flag = (name) => (args.includes(name) ? (args.splice(args.indexOf(name), 1), true) : false);
const KEEP = flag('--keep');
// Only a picture of each clip's screen before it plays, in the frames' folder.
const PROBE = flag('--probe');
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'src/client/video/siege-tutorial');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: ['ignore', 'ignore', 'pipe'] });

// The phone, and the clip's frame on it (CSS pixels): the whole width, 4 : 5.
const PHONE = { width: 390, height: 844, scale: 2 };
const CLIP = { width: 390, height: 488 };
const FPS = 30;
// How long the frame takes to move to what the clip shows next, in seconds.
const PAN = 0.45;
const NAME = 'Wojmira';
const MEMBERS = ['Radogost', 'Dobrosława', 'Mścisław', 'Wszebora', 'Sulisław', 'Ziemowit', 'Jarogniew', 'Świętosław', 'Dobromira', 'Gniewomir', 'Bogna'];
const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const CLASSES = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;

// The account, the character leading its guild of twelve and the rival
// guilds, made once; the sign-in kept for the clips.
async function setUp(browser, stamp, base = BASE) {
  const login = `klipy${stamp}`;
  const keys = [NAME, ...MEMBERS].map((name) => quote(name.toLowerCase())).join(', ');
  sql(`UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${keys})`);
  sql(`UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}' OR name_key = ${quote(GUILD.name.toLowerCase())}`);
  // The context's own requests, with its cookies: no page that could be
  // busy loading meanwhile.
  const context = await browser.newContext({ locale: 'pl-PL' });
  const api = async (method, url, body, lang = 'pl') =>
    (await context.request.fetch(`${base}${url}`, { method, headers: { 'Content-Type': 'application/json', 'X-Lang': lang }, data: body === undefined ? undefined : JSON.stringify(body) })).status();
  await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  if ((await api('POST', '/api/character', { name: NAME, classId: 'cleric', appearance: 'female' })) >= 400) throw new Error('Nie powstała postać.');
  sql(`UPDATE characters SET level = 146, class_level = 99, gold = 987654, hp = 999999, tutorial = NULL, resources = '${JSON.stringify({ wood: 123456, stone: 98765, 'iron-ore': 54321 })}' WHERE name = '${NAME}'`);
  if ((await api('POST', '/api/guild/found', GUILD)) >= 400) throw new Error('Nie powstała gildia.');
  // Today's rewards of the days in a row and of the winter calendar taken,
  // so that their windows do not open over the clips.
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  const aside = `czlonkowie${stamp}`;
  sql(
    [
      `INSERT INTO users (login, password_hash, created_at) VALUES ('${aside}', 'x', 1)`,
      ...MEMBERS.map(
        (member, index) =>
          `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
           SELECT u.id, 'aside', '${member}', '${member.toLowerCase()}', '${CLASSES[index % CLASSES.length]}', '${index % 2 ? 'female' : 'male'}', ${118 + ((index * 7) % 40)}, 80, c.position, c.hp, c.hp_at, 1
           FROM users u, characters c WHERE u.login = '${aside}' AND c.name = '${NAME}'`,
      ),
      `INSERT INTO guild_members (character_id, guild_id, role, joined_at)
        SELECT c.id, m.guild_id, CASE WHEN c.name = '${MEMBERS[0]}' THEN 'deputy' ELSE 'member' END, 2 + c.id FROM characters c, guild_members m
        WHERE c.user_id = (SELECT id FROM users WHERE login = '${aside}') AND m.character_id = (SELECT id FROM characters WHERE name = '${NAME}')`,
    ].join('; '),
  );
  sql(rivalsSql(stamp).join('; '));
  const storage = await context.storageState();
  const language = (lang) => api('POST', '/api/me/language', { language: lang }, lang);
  return { storage, language, close: () => context.close() };
}

// A pause of the clip's time.
const rest = (page, ms) => page.waitForTimeout(ms * SLOW);

// The page's clock, its timers and its animations `SLOW` times slower.
async function slowDown(context) {
  if (SLOW === 1) return;
  await context.addInitScript((slow) => {
    const { performance, setTimeout, setInterval, requestAnimationFrame } = window;
    const own = Date;
    const [from, day] = [performance.now(), Date.now()];
    const real = performance.now.bind(performance);
    const passed = (now) => from + (now - from) / slow;
    performance.now = () => passed(real());
    window.Date = class extends own {
      constructor(...when) {
        super(...(when.length > 0 ? when : [window.Date.now()]));
      }
      static now() {
        return Math.round(day + (real() - from) / slow);
      }
    };
    window.setTimeout = (task, ms = 0, ...more) => setTimeout(task, ms * slow, ...more);
    window.setInterval = (task, ms = 0, ...more) => setInterval(task, ms * slow, ...more);
    window.requestAnimationFrame = (task) => requestAnimationFrame((now) => task(passed(now)));
  }, SLOW);
}

// A light ring where a finger taps (in the top layer, over an open window),
// then the tap.
async function tap(page, target) {
  const locator = typeof target === 'string' ? page.locator(target).first() : target;
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error(`Nie widać: ${target}`);
  await page.evaluate(({ x, y }) => {
    const ring = document.createElement('div');
    ring.setAttribute('popover', 'manual');
    Object.assign(ring.style, {
      position: 'fixed',
      inset: 'auto',
      left: `${x - 21}px`,
      top: `${y - 21}px`,
      width: '42px',
      height: '42px',
      margin: '0',
      padding: '0',
      border: '3px solid rgba(255, 255, 255, 0.95)',
      borderRadius: '50%',
      background: 'rgba(255, 255, 255, 0.28)',
      boxShadow: '0 0 10px rgba(143, 227, 239, 0.8)',
      pointerEvents: 'none',
      overflow: 'visible',
    });
    document.body.append(ring);
    ring.showPopover();
    ring.animate(
      [
        { transform: 'scale(0.55)', opacity: 1 },
        { transform: 'scale(1)', opacity: 1, offset: 0.35 },
        { transform: 'scale(1.35)', opacity: 0 },
      ],
      { duration: 650, easing: 'ease-out' },
    ).finished.then(() => ring.remove());
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await rest(page, 170);
  await locator.click();
}

// Where the page shows under the top bar on the phone, in CSS pixels.
const UNDER_BAR = 186;

// Scrolled smoothly, in SCROLL milliseconds of the page's clock: the page, or the
// open window (#sheet), so that `selector` stands `at` CSS pixels from the
// screen's top (by default just under the top bar).
const SCROLL = 600;
async function scrollTo(page, selector, at = UNDER_BAR) {
  await page.evaluate(
    ({ selector, at, SCROLL }) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const scroller = element.closest('#sheet') ?? document.scrollingElement;
      const from = scroller.scrollTop;
      const by = element.getBoundingClientRect().top - at;
      const start = performance.now();
      return new Promise((done) => {
        const step = () => {
          const part = Math.min(1, (performance.now() - start) / SCROLL);
          scroller.scrollTo({ top: from + by * part * part * (3 - 2 * part), behavior: 'instant' });
          if (part < 1) requestAnimationFrame(step);
          else done();
        };
        step();
      });
    },
    { selector, at, SCROLL },
  );
}

// The frame's top (CSS pixels) that shows `selector` `margin` pixels under
// its own top, kept on the screen.
const onScreen = (top) => Math.max(0, Math.min(PHONE.height - CLIP.height, Math.round(top)));
async function frameOn(page, selector, margin = 16) {
  const top = await page.evaluate((selector) => document.querySelector(selector)?.getBoundingClientRect().top ?? null, selector);
  if (top === null) throw new Error(`Nie widać: ${selector}`);
  return onScreen(top - margin);
}

// The frame's top that shows `selector` with its bottom `margin` pixels
// over the frame's.
async function frameEnd(page, selector, margin = 16) {
  const bottom = await page.evaluate((selector) => document.querySelector(selector)?.getBoundingClientRect().bottom ?? null, selector);
  if (bottom === null) throw new Error(`Nie widać: ${selector}`);
  return onScreen(bottom + margin - CLIP.height);
}

// Where `selector` will stand once it is scrolled to `at`: short of it if the
// page (or the open window) ends before.
const reach = (page, selector, at) =>
  page.evaluate(
    ({ selector, at }) => {
      const element = document.querySelector(selector);
      const scroller = element.closest('#sheet') ?? document.scrollingElement;
      const { top } = element.getBoundingClientRect();
      const left = scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop;
      return top - Math.max(-scroller.scrollTop, Math.min(left, top - at));
    },
    { selector, at },
  );

// The browser's frames while `steps` plays: each kept as a PNG with when it
// was painted; `cam(top)` moves the clip's frame to `top` from then on.
async function film(page, folder, steps) {
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const cdp = await page.context().newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = path.join(folder, `f${String(frames.length).padStart(5, '0')}.png`);
    fs.writeFileSync(file, Buffer.from(data, 'base64'));
    frames.push({ file, at: metadata.timestamp ?? Date.now() / 1000 });
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const marks = [];
  const now = () => Date.now() / 1000;
  if (SLOW > 1) {
    await cdp.send('Animation.enable');
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });
  }
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await rest(page, 300);
  const start = now();
  await steps({ cam: async (top) => marks.push({ at: (now() - start) / SLOW, top }) });
  const end = now();
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  // In the clip's own time.
  const timed = frames.map(({ file, at }) => ({ file, at: start + (at - start) / SLOW }));
  return { frames: timed, marks, start, end: start + (end - start) / SLOW };
}

// The clip from the frames: at FPS, for each moment the last one painted by
// then, cut to CLIP at the frame's top as `cam` moved it (smoothly, over PAN
// seconds), faded in and out, as H.264. The moments are picked here, as
// ffmpeg's own list of pictures knows only 25 of them in a second, and every
// sixth frame of a scroll stood still.
function encode({ frames, marks, start, end }, folder, file) {
  const kept = frames.filter((frame) => frame.at <= end);
  const first = kept.findLastIndex((frame) => frame.at <= start);
  const used = kept.slice(Math.max(0, first));
  const duration = end - start;
  for (let count = 0, shown = 0; count < Math.round(duration * FPS); count += 1) {
    while (shown + 1 < used.length && used[shown + 1].at <= start + count / FPS) shown += 1;
    const moment = path.join(folder, `m${String(count).padStart(5, '0')}.png`);
    fs.rmSync(moment, { force: true });
    fs.symlinkSync(path.basename(used[shown].file), moment);
  }
  const scale = PHONE.scale;
  const [base, ...moves] = marks.length > 0 ? marks : [{ at: 0, top: 0 }];
  const ease = (at) => {
    const u = `clip((t-${at.toFixed(3)})/${PAN},0,1)`;
    return `(${u})*(${u})*(3-2*(${u}))`;
  };
  let y = String(base.top * scale);
  let last = base.top;
  for (const move of moves) {
    y += `+(${(move.top - last) * scale})*${ease(move.at)}`;
    last = move.top;
  }
  const filter = [
    `scale=${PHONE.width * scale}:${PHONE.height * scale}:flags=neighbor`,
    `crop=${CLIP.width * scale}:${CLIP.height * scale}:0:'${y}'`,
    `fade=t=in:st=0:d=0.25`,
    `fade=t=out:st=${Math.max(0, duration - 0.3).toFixed(3)}:d=0.3`,
    'format=yuv420p',
  ].join(',');
  fs.writeFileSync(path.join(folder, 'filter.txt'), filter);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(folder, 'm%05d.png'), '-filter_script:v', path.join(folder, 'filter.txt'), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
}

// --- The clips -------------------------------------------------------------

const me = `(SELECT id FROM characters WHERE name = '${NAME}')`;
// The guild's sieges laid anew around the moment (tools/siege-scene.cjs),
// with `more` SQL after them.
const lay = (stamp, options = {}, more = []) => sql([...siegeSql({ leader: NAME, members: MEMBERS, stamp, now: Date.now(), ...options }), ...more].join('; '));
const weak = (tag) => `UPDATE characters SET level = 40 WHERE name IN (${RIVALS[tag].members.map(([name]) => quote(name)).join(', ')})`;

// The frame moved to where `selector` will stand once the page (or the open
// window) has scrolled it to `at`, by default just under the top bar, while
// it scrolls; then set right if the page has changed on the way.
async function bring(page, cam, selector, at = UNDER_BAR, margin = 16) {
  const planned = onScreen((await reach(page, selector, at)) - margin);
  await cam(planned);
  await scrollTo(page, selector, at);
  const found = await frameOn(page, selector, margin);
  if (Math.abs(found - planned) > 4) await cam(found);
}

// Each clip: how its sieges are laid, the side shown and its steps.
const CLIPS = {
  // The attack on its fifth turn, the character's own order of it taken
  // back: "Wydaj rozkaz", the Brama on the field, "Szturm", "Wydaj rozkaz",
  // and the order on its card.
  order: {
    lay: (stamp) => lay(stamp, {}, [`DELETE FROM guild_siege_orders WHERE character_id = ${me} AND turn = 5`]),
    side: 'attack',
    before: (page) => scrollTo(page, '.siege-order', 330),
    async play(page, cam) {
      await cam(await frameEnd(page, '.siege-order'));
      await rest(page, 1100);
      await tap(page, '.siege-give');
      await rest(page, 600);
      await cam(await frameOn(page, '#sheet .siege-sheet-field', 70));
      await rest(page, 700);
      await tap(page, '#sheet .siege-field--pick [data-section="gate"]');
      await rest(page, 600);
      await bring(page, cam, '#sheet .siege-ways', 300, 40);
      await rest(page, 400);
      await tap(page, '#sheet .siege-way[data-way="storm"]');
      await rest(page, 400);
      await bring(page, cam, '#sheet .siege-sheet-summary', 520, 200);
      await rest(page, 1000);
      await tap(page, '#sheet .siege-send');
      await rest(page, 300);
      await cam(0);
      await rest(page, 1100);
      await bring(page, cam, '.siege-order');
      await rest(page, 1400);
    },
  },
  // The same attack: the guild's orders on the field and by section, the
  // fourth turn's results, its clashes opened and one played back.
  together: {
    lay: (stamp) => lay(stamp),
    side: 'attack',
    before: (page) => scrollTo(page, '.siege-field-card'),
    async play(page, cam) {
      // The castle is taller than the clip: its upper part, then down to the Brama,
      // where the frame stays as the orders come up under it.
      await cam(await frameOn(page, '.siege-field-card'));
      await rest(page, 700);
      const low = await frameEnd(page, '.siege-field-card');
      await cam(low);
      await rest(page, 1000);
      await bring(page, cam, '.siege-orders', low + 16);
      await rest(page, 1100);
      await bring(page, cam, '.siege-results', low + 16);
      await rest(page, 700);
      await tap(page, '.siege-clashes > summary');
      await rest(page, 300);
      await tap(page, '.siege-clashes > .siege-clash > summary');
      await rest(page, 200);
      await bring(page, cam, '.siege-clashes');
      await rest(page, 500);
      await tap(page, '.siege-clashes .siege-pair button');
      // As soon as the window has come up.
      await page.locator('#sheet .sheet-title').waitFor();
      await rest(page, 260);
      await cam(await frameOn(page, '#sheet .sheet-title', 20));
      await rest(page, 3500);
    },
  },
  // The attack's machines: "Wpłać" on the Katapulta, "Do końca" for both
  // its resources, "Wpłać", yes: the Katapulta built.
  machines: {
    lay: (stamp) => lay(stamp),
    side: 'attack',
    before: (page) => scrollTo(page, '.siege-machines'),
    async play(page, cam) {
      await cam(await frameOn(page, '.siege-machines'));
      await rest(page, 1300);
      await tap(page, '.siege-machine-donate');
      await rest(page, 500);
      await cam(await frameOn(page, '#sheet .sheet-title', 20));
      await rest(page, 600);
      for (const button of await page.locator('#sheet .guild-seat-quick--rest').all()) {
        await tap(page, button);
        await rest(page, 600);
      }
      await rest(page, 500);
      await tap(page, '#sheet .siege-donate-send');
      await rest(page, 500);
      await cam(await frameOn(page, '#sheet .sheet-title', 20));
      await rest(page, 900);
      await tap(page, '#sheet .sheet-actions .button--system');
      await rest(page, 200);
      await bring(page, cam, '.siege-machines');
      await rest(page, 1900);
    },
  },
  // The attack at the Sala Narad, its turn before fought by the champions
  // the server drew: "Ustaw czempionów", the five strongest, saved, and the
  // duels of the turn before.
  hall: {
    lay: (stamp) => lay(stamp, { attackAt: 'hall' }),
    side: 'attack',
    before: (page) => scrollTo(page, '.siege-hall'),
    async play(page, cam) {
      await cam(await frameOn(page, '.siege-hall'));
      await rest(page, 1400);
      await tap(page, '.siege-champions-set');
      await rest(page, 500);
      await cam(await frameOn(page, '#sheet .sheet-title', 20));
      await rest(page, 600);
      await bring(page, cam, '#sheet .siege-members', 360, 220);
      for (const member of (await page.locator('#sheet .siege-member').all()).slice(0, 5)) {
        await tap(page, member);
        await rest(page, 330);
      }
      await rest(page, 300);
      await bring(page, cam, '#sheet .siege-champions-save', 560, 320);
      await rest(page, 300);
      await tap(page, '#sheet .siege-champions-save');
      await rest(page, 200);
      await bring(page, cam, '.siege-hall');
      await rest(page, 1100);
      await bring(page, cam, '.siege-hall .siege-fights', 300, 130);
      await rest(page, 1700);
    },
  },
  // The attack at the Sala Narad against a fort of weak defenders: its
  // turn before ends it, the whole fort taken. Its end, the duels won and
  // the enemy's banner.
  rewards: {
    lay: (stamp) => lay(stamp, { attackAt: 'hall' }, [weak('WW')]),
    side: 'attack',
    before: (page) => scrollTo(page, '.siege-head'),
    async play(page, cam) {
      await cam(await frameOn(page, '.siege-head'));
      await rest(page, 2000);
      await bring(page, cam, '.siege-end');
      await rest(page, 2400);
      await bring(page, cam, '.siege-hall-outcome', 420, 250);
      await rest(page, 1500);
      await bring(page, cam, '.siege-banner', 420, 250);
      await rest(page, 2100);
    },
  },
};

async function main() {
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const account = await setUp(browser, stamp);
  let problems = 0;
  for (const lang of LANGS) {
    await account.language(lang);
    for (const [id, clip] of Object.entries(CLIPS)) {
      if (ONLY && !ONLY.includes(id)) continue;
      const context = await browser.newContext({
        viewport: { width: PHONE.width, height: PHONE.height },
        deviceScaleFactor: PHONE.scale,
        isMobile: true,
        hasTouch: true,
        locale: lang === 'en' ? 'en-GB' : 'pl-PL',
        timezoneId: 'Europe/Warsaw',
        storageState: account.storage,
        bypassCSP: true,
      });
      // The tutorial seen, the language chosen, the siege's folds as by
      // default.
      await context.addInitScript((lang) => {
        localStorage.setItem('insight-siege-tutorial', '1');
        localStorage.setItem('insight.english', 'on');
        localStorage.setItem('insight.language', lang);
        for (const key of Object.keys(localStorage)) if (key.startsWith('insight-fold-siege-')) localStorage.removeItem(key);
      }, lang);
      await slowDown(context);
      // No winter look, whatever the day.
      await context.route('**/api/**', async (route) => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replaceAll('"winterLook":true', '"winterLook":false') });
      });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      try {
        clip.lay(stamp);
        await page.goto(`${BASE}/?siege=${clip.side}#/gildia/siege`);
        await page.locator('.siege-field').first().waitFor({ timeout: 20000 });
        // December's snow and the tabs at the screen's edges (the winter
        // calendar's), the chat's bubble and the way back to the top, which
        // float over the page, and the bar at the screen's bottom, which the
        // clip would show for a blink as a window closes: none of them is the
        // siege's. The page keeps its length too, which grows as the way back
        // to the top shows, in the middle of a scroll.
        await page.addStyleTag({
          content:
            '.snowfall, .edge-tabs, .chat-bubble, .chat-bubble-bin, .top-button, #nav-main { display: none !important; } .screen--game { padding-bottom: calc(var(--nav-height) + 28px) !important; }',
        });
        await rest(page, 1500);
        // Where the clip starts, scrolled to before it is filmed.
        await clip.before(page);
        if (PROBE) {
          // What each move of the clip's frame shows, without the clip.
          let shot = 0;
          const cam = async (top) => {
            await rest(page, 350);
            await page.screenshot({ path: path.join(FRAMES, `probe-${lang}-${id}-${shot++}.png`), clip: { x: 0, y: top, width: CLIP.width, height: CLIP.height } });
          };
          await clip.play(page, cam);
          console.log(`✔ ${lang}/${id}: ${shot} ujęć`);
          continue;
        }
        const folder = path.join(FRAMES, `${lang}-${id}`);
        const taken = await film(page, folder, (camera) => clip.play(page, camera.cam));
        const file = path.join(OUT, lang, `${id}.mp4`);
        encode(taken, folder, file);
        const size = fs.statSync(file).size;
        console.log(`✔ ${lang}/${id}.mp4: ${(taken.end - taken.start).toFixed(1)} s, ${taken.frames.length} klatek, ${Math.round(size / 1024)} KB`);
        if (!KEEP) fs.rmSync(folder, { recursive: true, force: true });
      } catch (error) {
        problems += 1;
        console.log(`✖ ${lang}/${id}: ${error.message.split('\n').slice(0, 6).join(' | ')}`);
        await page.screenshot({ path: path.join(FRAMES, `error-${lang}-${id}.png`) }).catch(() => {});
      } finally {
        await context.close();
      }
      if (errors.length > 0) {
        problems += errors.length;
        console.log(`✖ ${lang}/${id}: błędy strony: ${errors.join(' | ')}`);
      }
    }
  }
  await account.language('pl');
  await account.close();
  await browser.close();
  process.exit(problems === 0 ? 0 : 1);
}

if (require.main === module) {
  fs.mkdirSync(FRAMES, { recursive: true });
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}

module.exports = { CLIP, NAME, PHONE, encode, film, frameOn, lay, scrollTo, setUp, tap };
