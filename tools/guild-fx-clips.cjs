// The clips of the effects of the Oblężenia's and the Podbój's actions
// (src/client/guild-fx.js; GUILD_FX; DECISIONS.md, "Efekty Oblężeń i
// Podboju: makieta") for the author's review page, recorded from the game
// on a dev server with the effects on (npm run dev with --var GUILD_FX:on)
// on a phone of 390 × 844 at twice the pixels, the whole screen: real
// sieges laid by tools/siege-scene.cjs, a scene of the Podbój as
// tools/conquest-shots.cjs lays it, and the character of level 146 leading
// a guild of twelve (tools/siege-clips.cjs, setUp), all with names of the
// old Slavic kind, no player's. Each clip plays its action three times, a
// light ring where a finger taps; what lies between (the sheets, the
// fights' playback, the page loaded anew, the scene laid again) is cut
// out, so each round shows the last tap and the effect: an MP4 (H.264,
// yuv420p, without sound) <folder>/<clip>.mp4.
//   siege-order          "Wydaj rozkaz" on three sections, one by one
//   siege-donate         "Wpłać" of some wood, stone and iron ore to a machine
//   siege-machine-built  "Do końca" and "Wpłać": the Katapulta built
//   siege-turn           the last turn's sections hit and repaired, as the
//                        field comes in sight
//   siege-ring           the walls fallen: the last of them taken, the ring
//                        crossed out
//   siege-end            the fort taken: the siege's end and the Sala Narad
//   siege-hall           the Sala Narad held in the guild's defence
//   conquest-strike      a Cios on the Ołtarz's guardian, back from the fight
//   conquest-undercut    a Podcięcie on it
//   conquest-capture     "Zajmij": the Ołtarz taken, its place on the map lit
//   conquest-echo        a duel with an echo of the Kuźnia's defenders won:
//                        the echo broken, then the last one and the Kuźnia
//                        taken
//   conquest-chest       a chest of a hold opened
// The snow of December, the edge tabs and the chat's bubble are hidden, and
// the Oblężenie's tutorial counts as seen, so nothing opens over the clips.
//
//   NODE_PATH=$(npm root -g) node tools/guild-fx-clips.cjs [base URL] [folder] [--only siege-order,conquest-chest] [--frames folder] [--keep]
// Against a dev server from the repo folder whose local D1 it uses, as
// tools/siege-clips.cjs. --keep leaves each clip's browser frames in the
// frames' folder (a temporary one by default) for a look.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { NAME, PHONE, lay, setUp, tap } = require('./siege-clips.cjs');
const { RIVALS } = require('./siege-scene.cjs');

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const ONLY = option('--only')?.split(',') ?? null;
const FRAMES = option('--frames') ?? path.join(os.tmpdir(), 'insight-guild-fx-frames');
const KEEP = args.includes('--keep') ? (args.splice(args.indexOf('--keep'), 1), true) : false;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-fx-clips');
const FPS = 30;
const HOUR = 3600000;
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: ['ignore', 'ignore', 'pipe'] });
const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const me = `(SELECT id FROM characters WHERE name = ${quote(NAME)})`;
const own = `(SELECT guild_id FROM guild_members WHERE character_id = ${me})`;
const WW = "(SELECT id FROM guilds WHERE tag = 'WW')";
const territory = (kind) => `(SELECT id FROM conquest_territories WHERE kind = '${kind}' AND copy = 1)`;
const tenure = (kind) => `(SELECT tenure FROM conquest_territories WHERE kind = '${kind}' AND copy = 1)`;
const siegeOf = (stamp) => `(SELECT id FROM guild_sieges WHERE seed = 'scene-${stamp}-a')`;
const HIDDEN = '.snowfall, .edge-tabs, .chat-bubble, .chat-bubble-bin { display: none !important; }';

// --- Filming ---------------------------------------------------------------

// The browser's frames while `steps` plays, each kept as a PNG with when it
// was painted; `keep()` and `cut()` mark the parts that go into the clip,
// `drop()` leaves the last of them out again.
async function record(page, folder, steps) {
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
  const now = () => Date.now() / 1000;
  const windows = [];
  let from = null;
  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
  await page.waitForTimeout(300);
  await steps({
    keep: () => {
      if (from === null) from = now();
    },
    cut: () => {
      if (from !== null) windows.push([from, now()]);
      from = null;
    },
    // The part kept last left out after all: a round whose outcome the clip
    // does not show (tools/game-fx-clips.cjs).
    drop: () => {
      if (from !== null) from = null;
      else windows.pop();
    },
  });
  if (from !== null) windows.push([from, now()]);
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  return { frames, windows };
}

// The clip from the kept parts: in each, every frame shown until the next
// one was painted, at FPS, the whole screen, faded in and out, as H.264.
function encode({ frames, windows }, folder, file) {
  const list = ['ffconcat version 1.0'];
  let total = 0;
  let last = frames[0];
  for (const [start, end] of windows) {
    const first = frames.findLastIndex((frame) => frame.at <= start);
    const used = frames.slice(Math.max(0, first)).filter((frame, index) => index === 0 || frame.at < end);
    used.forEach((frame, index) => {
      const from = Math.max(start, frame.at);
      const until = index + 1 < used.length ? used[index + 1].at : end;
      const duration = Math.max(0.001, until - from);
      total += duration;
      list.push(`file '${path.basename(frame.file)}'`, `duration ${duration.toFixed(4)}`);
      last = frame;
    });
  }
  list.push(`file '${path.basename(last.file)}'`);
  fs.writeFileSync(path.join(folder, 'frames.txt'), `${list.join('\n')}\n`);
  const filter = [`fps=${FPS}`, `scale=${PHONE.width * PHONE.scale}:${PHONE.height * PHONE.scale}:flags=neighbor`, 'fade=t=in:st=0:d=0.2', `fade=t=out:st=${Math.max(0, total - 0.25).toFixed(3)}:d=0.25`, 'format=yuv420p'].join(',');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  execFileSync(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', path.join(folder, 'frames.txt'), '-vf', filter, '-t', total.toFixed(3), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file],
    { stdio: ['ignore', 'inherit', 'inherit'] },
  );
  return total;
}

// --- Moving about the page ------------------------------------------------

// Where the page shows under the top bar on the phone, in CSS pixels.
const UNDER_BAR = 186;

// Scrolled (smoothly where `smooth`): the page, or the open window
// (#sheet), so that `selector` stands `at` CSS pixels from the screen's top.
async function scrollTo(page, selector, { at = UNDER_BAR, smooth = false, wait = smooth ? 700 : 150 } = {}) {
  await page.evaluate(
    ({ selector, at, smooth }) => {
      const element = document.querySelector(selector);
      if (!element) return;
      const scroller = element.closest('#sheet') ?? document.scrollingElement;
      scroller.scrollBy({ top: element.getBoundingClientRect().top - at, behavior: smooth ? 'smooth' : 'instant' });
    },
    { selector, at, smooth },
  );
  await page.waitForTimeout(wait);
}

// The page loaded anew, its pictures drawn.
async function reload(page, ready) {
  await page.reload();
  await page.locator(ready).first().waitFor({ timeout: 20000 });
  await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
}

// The Oblężenie left for the Krainy's tab beside it (`leaveSiege`) and
// opened again from its own tab (`openSiege`), as a player comes back to
// it, the page at its top.
async function leaveSiege(page) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await tap(page, '[data-guide="guild-tab-war"]');
  await page.locator('.siege').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(800);
}

async function openSiege(page) {
  await tap(page, '[data-guide="guild-tab-siege"]');
  await page.locator('.siege-field').first().waitFor({ timeout: 20000 });
}

// This device's mark of the siege on `side` (guild-fx.js) set back, so
// that the next look finds news in it: its numbers in `back` taken down by
// as much, its values in `set` set.
const remark = (page, side, { back = {}, set = {} }) =>
  page.evaluate(
    ({ key, back, set }) => {
      const mark = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!mark) throw new Error('Brak znacznika oblężenia na urządzeniu.');
      for (const [name, by] of Object.entries(back)) mark[name] -= by;
      localStorage.setItem(key, JSON.stringify({ ...mark, ...set }));
    },
    { key: `insight-guild-fx-siege-${side}`, back, set },
  );

// --- The Podbój's scene ----------------------------------------------------

// The character as a player of its level is (tools/difficulty-sim.mjs, the
// realistic cleric of level 146, as tools/conquest-shots.cjs makes it), so
// its strikes show real blows.
async function realistic() {
  const engine = await import('../src/engine/index.js');
  const { loadData } = await import('./validate-data.mjs');
  const { playerOf } = await import('./difficulty-sim.mjs');
  const player = playerOf('realistic', 'cleric', 146, engine.buildContent(loadData()));
  sql(
    [
      `UPDATE characters SET class_level = ${player.character.classLevel}, points = ${quote(JSON.stringify(player.character.points))}, skills = ${quote(JSON.stringify(player.character.skills))}, evolution = ${player.character.evolution ? quote(player.character.evolution) : 'NULL'} WHERE id = ${me}`,
      `DELETE FROM items WHERE character_id = ${me} AND slot IS NOT NULL`,
      ...player.equipped.map((item) => `INSERT INTO items (character_id, slot, data, created_at) VALUES (${me}, ${quote(item.slot)}, ${quote(JSON.stringify(item))}, 0)`),
    ].join('; '),
  );
}

// The Podbój around now (tools/conquest-shots.cjs, sceneSql): the map's
// holds, bars, echoes and podcięcia of earlier runs cleared, the guilds
// active; the guild holding the Kopalnia and the Łany, Wilcza Wataha the
// Kuźnia (its shield over) with three echoes, the first broken by the
// guild; the guild's bar of the Ołtarz's guardian at `share` of `bar`
// (the page's own of it, as new); the character's attacks of the day not
// used yet; and a chest of a Kopalnia held 24 hours.
function conquestSql(now, bar, share = 0.62) {
  const hold = (guild, kind, minutes) =>
    `UPDATE conquest_territories SET guild_id = ${guild}, tenure = tenure + 1, since = ${now - minutes * 60000}, ends_at = ${now - minutes * 60000 + 24 * HOUR}, shield_until = ${now - minutes * 60000 + HOUR} WHERE kind = '${kind}' AND copy = 1`;
  const defend = (kind, names) => names.map((name, place) => `INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (${territory(kind)}, ${tenure(kind)}, (SELECT id FROM characters WHERE name = ${quote(name)}), ${place})`);
  const ww = RIVALS.WW.members.map(([name]) => name);
  return [
    'DELETE FROM conquest_bars',
    'DELETE FROM conquest_defenders',
    'DELETE FROM conquest_breaks',
    `DELETE FROM conquest_attacks WHERE character_id = ${me}`,
    `DELETE FROM conquest_chests WHERE character_id = ${me}`,
    "DELETE FROM guild_undercuts WHERE target LIKE 'conquest:%'",
    'UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL',
    `UPDATE users SET seen_at = ${now} WHERE id IN (SELECT c.user_id FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE m.guild_id IN (${own}, ${WW}))`,
    hold(own, 'mine', 7 * 60 + 21),
    hold(own, 'fields', 13 * 60 + 6),
    hold(WW, 'forge', 2 * 60),
    ...defend('mine', ['Radogost', 'Dobrosława', 'Mścisław']),
    ...defend('fields', ['Wszebora', NAME, 'Sulisław']),
    ...defend('forge', ww.slice(0, 3)),
    `INSERT INTO conquest_breaks (territory_id, tenure, guild_id, defender_id, breaker_id, at) VALUES (${territory('forge')}, ${tenure('forge')}, ${own}, (SELECT id FROM characters WHERE name = ${quote(ww[0])}), (SELECT id FROM characters WHERE name = 'Radogost'), ${now - 40 * 60000})`,
    // The Kuźnia's defenders weak, so the duels with their echoes are won.
    `UPDATE characters SET level = 40 WHERE name IN (${ww.map(quote).join(', ')})`,
    `INSERT INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at) VALUES (${territory('altar')}, ${tenure('altar')}, ${own}, ${bar.level}, 12, ${bar.maxHp}, ${Math.round(bar.maxHp * share)}, ${now - 3 * HOUR})`,
    chestSql(now, 'mine'),
  ].join('; ');
}

// A chest of a territory of `kind` held 24 hours, with the bonus.
const chestSql = (now, kind) =>
  `INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at) VALUES (${me}, ${own}, '${kind}', 1, 24, 1, ${now - 30 * HOUR}, ${now - 6 * HOUR}, ${now})`;

// The Podbój laid anew around now, the Ołtarz's bar at `share`.
async function conquestScene(page, share) {
  const now = Date.now();
  sql(
    [
      `UPDATE users SET seen_at = ${now} WHERE id IN (SELECT c.user_id FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE m.guild_id = ${own})`,
      'DELETE FROM conquest_bars',
      'UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL',
    ].join('; '),
  );
  const map = await page.evaluate(async () => (await fetch('/api/guild/conquest')).json());
  const altar = map.conquest.territories.find((one) => one.kind === 'altar' && one.copy === 1);
  sql(conquestSql(now, altar.guardian, share));
}

// A territory opened over the map, in its sheet.
async function openTerritory(page, kind) {
  await page.locator('#sheet[open]').count().then(async (open) => open > 0 && (await page.keyboard.press('Escape')));
  await page.waitForTimeout(300);
  await scrollTo(page, '.conquest-map', { at: 120 });
  await tap(page, `.conquest-place[data-kind="${kind}"]`);
  await page.locator('#sheet[open] .conquest-territory').waitFor({ timeout: 10000 });
  await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(400);
}

// A Cios or a Podcięcie (`button`) on the Ołtarz's guardian: the tap kept,
// the fight's playback cut after its start, the way back to the territory
// and the effect kept.
async function strikeRound(page, rec, button) {
  await scrollTo(page, `#sheet ${button}`, { at: 560 });
  rec.keep();
  await page.waitForTimeout(500);
  await tap(page, `#sheet ${button}`);
  await page.locator('#sheet .conquest-back-sheet').waitFor({ timeout: 15000 });
  await page.waitForTimeout(1200);
  rec.cut();
  await page.waitForTimeout(1500);
  await scrollTo(page, '#sheet .conquest-back-sheet', { at: 600 });
  rec.keep();
  await page.waitForTimeout(400);
  await tap(page, '#sheet .conquest-back-sheet');
  await page.waitForTimeout(2300);
  rec.cut();
}

// --- The clips -------------------------------------------------------------

const SIEGE_PAGE = (side) => `/?siege=${side}#/gildia/siege`;
const CONQUEST_PAGE = '/#/gildia/conquest';

const CLIPS = {
  // The attack on its fifth turn, the character's own order of it taken
  // back: "Wydaj rozkaz" on the North Tower, the West and the East Wall.
  'siege-order': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp, {}, [`DELETE FROM guild_siege_orders WHERE character_id = ${me} AND turn = 5`]),
    async play(page, rec) {
      const rounds = [
        ['north-tower', 'sap'],
        ['west-wall', 'storm'],
        ['east-wall', 'volley'],
      ];
      for (const [section, way] of rounds) {
        await scrollTo(page, '.siege-order', { at: 196 });
        rec.keep();
        await page.waitForTimeout(700);
        await tap(page, '.siege-give, .siege-change');
        await page.waitForTimeout(500);
        rec.cut();
        await tap(page, `#sheet .siege-field--pick [data-section="${section}"]`);
        await page.waitForTimeout(250);
        await tap(page, `#sheet .siege-way[data-way="${way}"]`);
        await page.waitForTimeout(250);
        await scrollTo(page, '#sheet .siege-send', { at: 640 });
        rec.keep();
        await page.waitForTimeout(500);
        await tap(page, '#sheet .siege-send');
        await page.waitForTimeout(2300);
        rec.cut();
      }
    },
  },
  // The attack's machines: "Wpłać" of some of each resource to the
  // Katapulta, the Drabiny and the Katapulta again.
  'siege-donate': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp),
    async play(page, rec) {
      for (const machine of [0, 1, 0]) {
        await scrollTo(page, '.siege-machines', { at: 196 });
        rec.keep();
        await page.waitForTimeout(700);
        await tap(page, page.locator('.siege-machine-donate').nth(machine));
        await page.waitForTimeout(500);
        rec.cut();
        for (const field of await page.locator('#sheet input.trade-number:not([disabled])').all()) await field.fill('250');
        await tap(page, '#sheet .siege-donate-send');
        await page.locator('#sheet .sheet-actions .button--system').waitFor({ timeout: 10000 });
        await page.waitForTimeout(300);
        rec.keep();
        await page.waitForTimeout(400);
        await tap(page, '#sheet .sheet-actions .button--system');
        await page.waitForTimeout(2300);
        rec.cut();
      }
    },
  },
  // "Do końca" for the Katapulta's wood and stone, "Wpłać": the machine
  // built; laid again before each round.
  'siege-machine-built': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp),
    async play(page, rec, { stamp }) {
      for (let round = 0; round < 3; round += 1) {
        if (round > 0) {
          sql(`UPDATE guild_siege_machines SET collected = '{"wood":1550,"stone":1550}', ready_at = NULL WHERE machine = 'catapult' AND siege_id = ${siegeOf(stamp)}`);
          await reload(page, '.siege-field');
        }
        await scrollTo(page, '.siege-machines', { at: 196 });
        rec.keep();
        await page.waitForTimeout(700);
        await tap(page, '.siege-machine-donate');
        await page.waitForTimeout(500);
        rec.cut();
        for (const rest of await page.locator('#sheet .guild-seat-quick--rest').all()) await tap(page, rest);
        await tap(page, '#sheet .siege-donate-send');
        await page.locator('#sheet .sheet-actions .button--system').waitFor({ timeout: 10000 });
        await page.waitForTimeout(300);
        rec.keep();
        await page.waitForTimeout(400);
        await tap(page, '#sheet .sheet-actions .button--system');
        await page.waitForTimeout(2300);
        rec.cut();
      }
    },
  },
  // The attack's fourth turn resolved at the first look: the Gate stormed
  // against its shields and pitch, the North Tower sapped, the East Wall
  // repaired. Each round: the device's mark set a turn back, the page
  // opened anew at its top and scrolled down to the field.
  'siege-turn': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp, {}, [`UPDATE guild_sieges SET sections = '${JSON.stringify({ gate: 85, 'west-wall': 100, 'east-wall': 70, 'north-tower': 60, 'lower-yard': 100, 'upper-yard': 100, hall: 100 })}' WHERE seed = 'scene-${stamp}-a'`]),
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        await remark(page, 'attack', { back: { results: 1 } });
        await reload(page, '.siege-field');
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);
        rec.keep();
        await page.waitForTimeout(700);
        await scrollTo(page, '.siege-field-card', { at: 178, smooth: true, wait: 2600 });
        await scrollTo(page, '.siege-results', { at: 196, smooth: true, wait: 1400 });
        rec.cut();
      }
    },
  },
  // The walls about to fall: the Gate and both walls taken before, the
  // North Tower sapped down in the fourth turn; the Oblężenie opened again
  // from its tab, the ring crossed out at the page's top and the next lit,
  // then the tower on the field.
  'siege-ring': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp, {}, [`UPDATE guild_sieges SET sections = '${JSON.stringify({ gate: 0, 'west-wall': 0, 'east-wall': 0, 'north-tower': 6, 'lower-yard': 100, 'upper-yard': 100, hall: 100 })}' WHERE seed = 'scene-${stamp}-a'`]),
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        await leaveSiege(page);
        await remark(page, 'attack', { back: { results: 1, ring: 1 } });
        rec.keep();
        await page.waitForTimeout(300);
        await openSiege(page);
        await page.waitForTimeout(1600);
        await scrollTo(page, '.siege-field-card', { at: 178, smooth: true, wait: 2400 });
        rec.cut();
      }
    },
  },
  // The attack at the Sala Narad against a fort of weak defenders: its
  // turn before ends it, the whole fort taken; the Oblężenie opened again
  // from its tab, the last ring crossed out, the end in gold, then the
  // duels.
  'siege-end': {
    page: SIEGE_PAGE('attack'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp, { attackAt: 'hall' }, [`UPDATE characters SET level = 40 WHERE name IN (${RIVALS.WW.members.map(([name]) => quote(name)).join(', ')})`]),
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        await leaveSiege(page);
        await remark(page, 'attack', { set: { ended: false, hall: 0 } });
        rec.keep();
        await page.waitForTimeout(300);
        await openSiege(page);
        await page.waitForTimeout(2200);
        await scrollTo(page, '.siege-hall-outcome', { at: 520, smooth: true, wait: 2200 });
        rec.cut();
      }
    },
  },
  // The guild's fort at the Sala Narad against weak attackers: the hall
  // held, the duels and their outcome in gold as the card comes in sight.
  'siege-hall': {
    page: SIEGE_PAGE('defend'),
    ready: '.siege-field',
    lay: (stamp) => lay(stamp, { defendAt: 'hall' }),
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        await remark(page, 'defend', { set: { hall: 0 } });
        await reload(page, '.siege-field');
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.waitForTimeout(300);
        rec.keep();
        await page.waitForTimeout(600);
        await scrollTo(page, '.siege-hall-outcome', { at: 560, smooth: true, wait: 2600 });
        rec.cut();
      }
    },
  },
  // Three Ciosy on the Ołtarz's guardian, each back from its fight.
  'conquest-strike': {
    page: CONQUEST_PAGE,
    ready: '.conquest-map',
    conquest: 0.62,
    async play(page, rec) {
      await openTerritory(page, 'altar');
      for (let round = 0; round < 3; round += 1) await strikeRound(page, rec, '.guild-strike-button.button--system');
    },
  },
  // Three Podcięcia on it, the character's own podcięcie and its attacks
  // cleared before each.
  'conquest-undercut': {
    page: CONQUEST_PAGE,
    ready: '.conquest-map',
    conquest: 0.62,
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        if (round > 0) {
          sql(`DELETE FROM guild_undercuts WHERE character_id = ${me}; DELETE FROM conquest_attacks WHERE character_id = ${me}`);
          await reload(page, '.conquest-map');
        }
        await openTerritory(page, 'altar');
        await strikeRound(page, rec, '.guild-strike-button--undercut');
      }
    },
  },
  // "Zajmij" on the Ołtarz, its guardian's bar emptied: the territory taken
  // in its sheet, then its place lit on the map as the sheet closes; the
  // Ołtarz the System's again before the next round.
  'conquest-capture': {
    page: CONQUEST_PAGE,
    ready: '.conquest-map',
    conquest: 0,
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        if (round > 0) {
          // The taking cleared the bars of the tenure before, so the
          // guild's bar is laid anew, at the guardian's of the new tenure.
          sql(`UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL, tenure = tenure + 1 WHERE kind = 'altar' AND copy = 1`);
          const map = await page.evaluate(async () => (await fetch('/api/guild/conquest')).json());
          const { guardian } = map.conquest.territories.find((one) => one.kind === 'altar' && one.copy === 1);
          sql(`INSERT INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at) VALUES (${territory('altar')}, ${tenure('altar')}, ${own}, ${guardian.level}, 12, ${guardian.maxHp}, 0, ${Date.now() - HOUR})`);
          await reload(page, '.conquest-map');
        }
        await openTerritory(page, 'altar');
        await scrollTo(page, '#sheet .conquest-act', { at: 520 });
        rec.keep();
        await page.waitForTimeout(500);
        await tap(page, '#sheet .conquest-act');
        await page.waitForTimeout(2300);
        await page.keyboard.press('Escape');
        await page.waitForTimeout(1600);
        rec.cut();
      }
    },
  },
  // A duel with the Kuźnia's second echo won: the echo broken; then with
  // its third: the Kuźnia taken; laid again for the third round.
  'conquest-echo': {
    page: CONQUEST_PAGE,
    ready: '.conquest-map',
    conquest: 0.62,
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        if (round === 2) {
          await conquestScene(page, 0.62);
          await reload(page, '.conquest-map');
        }
        await openTerritory(page, 'forge');
        const challenge = '#sheet .conquest-challenge:not([disabled])';
        await scrollTo(page, challenge, { at: 520 });
        rec.keep();
        await page.waitForTimeout(500);
        await tap(page, challenge);
        await page.locator('#sheet .conquest-back-sheet').waitFor({ timeout: 15000 });
        await page.waitForTimeout(1200);
        rec.cut();
        await page.waitForTimeout(1500);
        await scrollTo(page, '#sheet .conquest-back-sheet', { at: 600 });
        rec.keep();
        await page.waitForTimeout(400);
        await tap(page, '#sheet .conquest-back-sheet');
        await page.waitForTimeout(2300);
        rec.cut();
      }
    },
  },
  // "Odbierz" on a chest held 24 hours, a new one laid before each round:
  // of a Kopalnia (gems and ores, several pieces), a Puszcza (wood and
  // herbs) and a Skarbiec (gold alone).
  'conquest-chest': {
    page: CONQUEST_PAGE,
    ready: '.conquest-map',
    conquest: 0.62,
    async play(page, rec) {
      for (let round = 0; round < 3; round += 1) {
        if (round > 0) {
          sql(chestSql(Date.now(), ['mine', 'forest', 'treasury'][round]));
          await reload(page, '.conquest-map');
        }
        await scrollTo(page, '.conquest-chests', { at: 330 });
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '.conquest-chest .button--system');
        await page.waitForTimeout(2600);
        rec.cut();
      }
    },
  },
};

async function main() {
  const browser = await chromium.launch({ args: ['--disable-gpu', '--disable-dev-shm-usage'] });
  const stamp = Date.now().toString(36).slice(-5);
  const account = await setUp(browser, stamp, BASE);
  await realistic();
  let problems = 0;
  for (const [id, clip] of Object.entries(CLIPS)) {
    if (ONLY && !ONLY.includes(id)) continue;
    const context = await browser.newContext({
      viewport: { width: PHONE.width, height: PHONE.height },
      deviceScaleFactor: PHONE.scale,
      isMobile: true,
      hasTouch: true,
      locale: 'pl-PL',
      timezoneId: 'Europe/Warsaw',
      storageState: account.storage,
      bypassCSP: true,
    });
    // The tutorial seen, the siege's folds as by default, the device's marks
    // of the sieges forgotten, and what is not the page's hidden on every
    // load.
    await context.addInitScript((hidden) => {
      localStorage.setItem('insight-siege-tutorial', '1');
      for (const key of Object.keys(localStorage)) if (key.startsWith('insight-fold-siege-')) localStorage.removeItem(key);
      document.addEventListener('DOMContentLoaded', () => {
        const style = document.createElement('style');
        style.textContent = hidden;
        document.head.append(style);
      });
    }, HIDDEN);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      clip.lay?.(stamp);
      await page.goto(`${BASE}${clip.page}`);
      await page.locator(clip.ready).first().waitFor({ timeout: 20000 });
      if (clip.conquest !== undefined) {
        await conquestScene(page, clip.conquest);
        await reload(page, clip.ready);
      }
      await page.waitForTimeout(1200);
      const folder = path.join(FRAMES, id);
      const taken = await record(page, folder, (rec) => clip.play(page, rec, { stamp }));
      const file = path.join(OUT, `${id}.mp4`);
      const seconds = encode(taken, folder, file);
      console.log(`✔ ${id}.mp4: ${seconds.toFixed(1)} s, ${taken.windows.length} części, ${Math.round(fs.statSync(file).size / 1024)} KB`);
      if (!KEEP) fs.rmSync(folder, { recursive: true, force: true });
    } catch (error) {
      problems += 1;
      console.log(`✖ ${id}: ${error.message.split('\n').slice(0, 6).join(' | ')}`);
      await page.screenshot({ path: path.join(FRAMES, `error-${id}.png`) }).catch(() => {});
    } finally {
      await context.close();
    }
    if (errors.length > 0) {
      problems += errors.length;
      console.log(`✖ ${id}: błędy strony: ${errors.join(' | ')}`);
    }
  }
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

// The filming's tools, for the clips of the other modules' effects too
// (tools/game-fx-clips.cjs).
module.exports = { HIDDEN, encode, realistic, record, reload, scrollTo };
