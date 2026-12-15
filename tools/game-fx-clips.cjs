// The clips of the effects of actions in the game's other modules
// (src/client/game-fx.js; GAME_FX; DECISIONS.md, "Efekty w innych
// modułach") for the author's review page, and of the Laboratorium's
// donations (guild-fx.js, GUILD_FX), recorded from the game on a dev
// server with them on (npm run dev with --var GAME_FX:on) as
// tools/guild-fx-clips.cjs records the Oblężenia's: on a phone of 390 × 844
// at twice the pixels, the whole screen, the character of level 146
// leading a guild of twelve (tools/siege-clips.cjs, setUp) and geared as a
// player of its level is (tools/guild-fx-clips.cjs, realistic), all with
// names of the old Slavic kind, no player's. Each clip plays its action
// three times, a light ring where a finger taps; what lies between (the
// page loaded anew, the scene laid again, the wait for the server, a
// fight's playback but for its first and last moment) is cut out, so each
// round shows the last taps and the effect: an MP4 (H.264, yuv420p,
// without sound) <folder>/<clip>.mp4.
//   lab-donate     "Wpłać" on the Taktyka: 5000 gold and 100 wood; the wood
//                  "Do poziomu", its level reached; the 30th level reached
//   anvil          the Kowadło on an amulet: +1 to +2 done, +3 to +4 failed
//                  (the amulet down to +2), +2 to +3 done
//   camp-collect   the bubbles of the Tartak, the Kamieniołom and the Staw
//                  Midasa
//   quest-claim    two of the day's quests "Odbierz", then "Odbierz
//                  wszystkie"
//   quest-chest    the chests of the day, the week and the month
//   streak         the reward of the 3rd, the 6th and the 7th day in a row
//   achievement-claim  the achievements' window: a reward "Odbierz" twice,
//                  then "Odbierz wszystkie" (the quests' effect, after
//                  1468–1475)
//   winter-take    today's window of Szczodre Gody's calendar taken twice
//                  (the days in a row's effect; only in 1–24 December)
//   boss-attack    "Atakuj" on the Postrach Krainy twice, then the blow that
//                  fells it, each once its fight's playback is closed
//   beast-attack   a Cios and a Podcięcie on the Bestia Gildii, then the Cios
//                  that fells it
//   boss-chest     the Skrzynie of the Postrach of the period before and of
//                  this one, then the Bestia's
// The bars of the Postrach and the Bestia are a few blows long, so that a
// blow shows on them (a real one's takes millions). A round whose outcome
// the server rolled otherwise (the Kowadło) is tried again and left out.
// The snow of December, the edge tabs and the chat's bubble are hidden.
//
//   NODE_PATH=$(npm root -g) node tools/game-fx-clips.cjs [base URL] [folder] [--only lab-donate,anvil] [--frames folder] [--keep]
// Against a dev server from the repo folder whose local D1 it uses, as
// tools/siege-clips.cjs. --keep leaves each clip's browser frames in the
// frames' folder (a temporary one by default) for a look.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');
const { HIDDEN, encode, realistic, record, reload, scrollTo } = require('./guild-fx-clips.cjs');
const { NAME, PHONE, setUp, tap } = require('./siege-clips.cjs');

const args = process.argv.slice(2);
const option = (name) => {
  const at = args.indexOf(name);
  return at >= 0 ? args.splice(at, 2)[1] : null;
};
const ONLY = option('--only')?.split(',') ?? null;
const FRAMES = option('--frames') ?? path.join(os.tmpdir(), 'insight-game-fx-frames');
const KEEP = args.includes('--keep') ? (args.splice(args.indexOf('--keep'), 1), true) : false;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'game-fx-clips');
const d1 = (command, json) =>
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', ...(json ? ['--json'] : []), '--command', command], {
    stdio: ['ignore', json ? 'pipe' : 'ignore', 'pipe'],
    maxBuffer: 1 << 26,
  });
const sql = (command) => d1(command, false);
const query = (command) => JSON.parse(d1(command, true).toString())[0].results;
const quote = (text) => `'${String(text).replace(/'/g, "''")}'`;
const me = `(SELECT id FROM characters WHERE name = ${quote(NAME)})`;
const own = `(SELECT guild_id FROM guild_members WHERE character_id = ${me})`;
const HOUR = 3600000;
// The day's key in Polish time (the daily quests' and the days in a row's),
// `back` days ago.
const dayKey = (back = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(Date.now() - back * 86400000));

// The page's own requests, with the character's sign-in.
const api = (page, method, url, body) =>
  page.evaluate(
    async ({ method, url, body }) => {
      const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      return { status: response.status, data: await response.json().catch(() => null) };
    },
    { method, url, body },
  );

// --- The Laboratorium ------------------------------------------------------

// What the guild donated to its technologies ({ id: [gold, resource] }),
// all else nothing.
const labSql = (rows) =>
  [
    `DELETE FROM guild_seat WHERE guild_id = ${own}`,
    ...Object.entries(rows).map(([id, [gold, resource]]) => `INSERT INTO guild_seat (guild_id, building_id, gold, resource) VALUES (${own}, ${quote(id)}, ${gold}, ${resource})`),
  ].join('; ');

// What the technologies' 30 levels cost together (laboratoryCostTo).
const LAB_TOP = [78052200, 6244150];

// A donation to the technology on the page: the fields filled by their
// buttons (`gold` and `resource`, a quick amount's place or 'rest' for
// "Do poziomu"), "Wpłać" and its confirmation.
async function labRound(page, rec, { gold = null, resource = null }) {
  await scrollTo(page, '.guild-seat-send', { at: 610 });
  rec.keep();
  await page.waitForTimeout(600);
  const fields = page.locator('.guild-seat-field');
  for (const [index, pick] of [gold, resource].entries()) {
    if (pick === null) continue;
    const field = fields.nth(index);
    await tap(page, pick === 'rest' ? field.locator('.guild-seat-quick--rest') : field.locator('.guild-seat-quick').nth(pick));
    await page.waitForTimeout(250);
  }
  await tap(page, '.guild-seat-send');
  await page.locator('#sheet .sheet-actions .button--system').waitFor({ timeout: 10000 });
  await page.waitForTimeout(500);
  await tap(page, '#sheet .sheet-actions .button--system');
  await page.waitForTimeout(3000);
  rec.cut();
}

// --- The Kowadło -----------------------------------------------------------

// The amulet the character wears, a copy of it at +`level` alone in the
// bag, and the Kowadło built to its top.
const anvilSql = (level) =>
  [
    `DELETE FROM items WHERE character_id = ${me} AND slot IS NULL`,
    `INSERT INTO items (character_id, slot, data, created_at) SELECT character_id, NULL, json_set(data, '$.upgrade', ${level}), 1 FROM items WHERE character_id = ${me} AND slot = 'amulet'`,
    `INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (${me}, 'anvil', 10, 0, 1)`,
  ].join('; ');

// The amulet's card from the bag, its Kowadło unfolded, "Ulepsz do +…" and
// the server's outcome; tried again (and left out) until it is `want`.
async function anvilRound(page, rec, level, want) {
  for (let tries = 0; tries < 20; tries += 1) {
    sql(anvilSql(level));
    await reload(page, '.slot--bag');
    await tap(page, '.slot--bag');
    await page.locator('#sheet[open] .item-details').waitFor({ timeout: 10000 });
    await page.waitForTimeout(400);
    await tap(page, '#sheet .compare.anvil .button--world');
    await page.locator('#sheet .compare.anvil .button--system').waitFor({ timeout: 10000 });
    await scrollTo(page, '#sheet .compare.anvil .button--system', { at: 640 });
    rec.keep();
    await page.waitForTimeout(500);
    const answer = page.waitForResponse((response) => response.url().includes('/upgrade') && response.request().method() === 'POST');
    await tap(page, '#sheet .compare.anvil .button--system');
    const result = (await (await answer).json()).upgrade?.result;
    await page.waitForTimeout(2200);
    rec.cut();
    if (result === want) return;
    rec.drop();
  }
  throw new Error(`Kowadło nie dało: ${want}.`);
}

// --- The Obóz --------------------------------------------------------------

// The Tartak, the Kamieniołom, the Kopalnia and the Staw Midasa at the
// 10th level, their stores filling for three hours.
const campSql = () =>
  ['sawmill', 'quarry', 'mine', 'midas-lake']
    .map((id) => `INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) VALUES (${me}, '${id}', 10, 0, 1, ${Date.now() - 3 * HOUR})`)
    .join('; ');

// --- The narrator's quests -------------------------------------------------

// The character's quests of each period in `periods` ({ period: taken }) all
// done, the rewards of the first `taken` of them taken (all with true),
// their chests shut.
function questsSql(periods) {
  const [row] = query(`SELECT quests FROM characters WHERE id = ${me}`);
  const quests = JSON.parse(row.quests);
  for (const [period, taken] of Object.entries(periods)) {
    quests[period].quests.forEach((quest, index) => {
      quest.progress = quest.count;
      quest.claimed = taken === true || index < taken;
    });
    quests[period].chest = false;
  }
  return `UPDATE characters SET quests = ${quote(JSON.stringify(quests))} WHERE id = ${me}`;
}

// The narrator's parchment unrolled from his face in the top bar.
async function openQuests(page) {
  await tap(page, '.quest-button');
  await page.locator('.quests .quests-list').waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
}

// --- The Postrach Krainy and the Bestia Gildii -------------------------------

// The Postrach's periods, this one and the one before, as the server keys
// them (worldBossPeriod), as tools/layout-check.cjs has them, and the
// character's band (its land), as the game gives it.
async function bossPeriods(page) {
  const engine = await import('../src/engine/index.js');
  const { loadData } = await import('./validate-data.mjs');
  const content = engine.buildContent(loadData());
  const period = engine.worldBossPeriod(Date.now(), content);
  const { data } = await api(page, 'GET', '/api/world-boss');
  if (!data?.boss?.region) throw new Error('Postać nie widzi Postrachu Krainy.');
  return { current: period.key, previous: engine.worldBossPeriod(period.startsAt - 1, content).key, band: data.boss.region };
}

// The character's attacks of today on the Postrach and the Bestia given
// back (its hits stay written down, with an old day).
const attacksBackSql = () =>
  [`UPDATE world_boss_fighters SET day_hits = 0 WHERE character_id = ${me}`, `UPDATE guild_beast_hits SET day = '2000-01-01' WHERE character_id = ${me}`].join('; ');

// The Postrach of the character's band in this period (`periods`), and the
// guild's Bestia of this week: their bars, `share` of `maxHp` left,
// standing.
const bossHpSql = (maxHp, share) =>
  `UPDATE world_bosses SET max_hp = ${maxHp}, hp = ${Math.max(1, Math.round(maxHp * share))}, fallen_at = NULL, fallen_by = NULL WHERE week = '${periods.current}' AND region = '${periods.band}'`;
const beastHpSql = (maxHp, share) =>
  `UPDATE guild_beasts SET max_hp = ${maxHp}, hp = ${Math.max(1, Math.round(maxHp * share))}, fallen_at = NULL, fallen_by = NULL WHERE id = (SELECT MAX(id) FROM guild_beasts WHERE guild_id = ${own})`;

// What one blow takes off a bar, tried by the page's own request (the
// attack given back after it).
async function probeDamage(page, url, body) {
  const { status, data } = await api(page, 'POST', url, body);
  sql(attacksBackSql());
  if (status >= 400 || !(data?.attack?.damage > 0)) throw new Error(`Próbny cios nie wyszedł (${status}).`);
  return data.attack.damage;
}

// An attack (`button`) and its fight's playback, cut after its start and
// closed, then the effect on the card.
async function attackRound(page, rec, button, { wait = 2400 } = {}) {
  await scrollTo(page, button, { at: 600 });
  rec.keep();
  await page.waitForTimeout(600);
  await tap(page, button);
  // The wait for the fight's answer left out.
  await page.waitForTimeout(300);
  rec.cut();
  await page.locator('#sheet[open] .sheet-close').waitFor({ timeout: 15000 });
  rec.keep();
  await page.waitForTimeout(700);
  rec.cut();
  await page.waitForTimeout(1500);
  rec.keep();
  await page.waitForTimeout(300);
  await tap(page, '#sheet[open] .sheet-close');
  await page.waitForTimeout(wait);
  rec.cut();
}

// A chest's "Otwórz" (`button`) and its effect.
async function chestRound(page, rec, chests, button) {
  await scrollTo(page, chests, { at: 230 });
  rec.keep();
  await page.waitForTimeout(600);
  await tap(page, button);
  await page.waitForTimeout(2600);
  rec.cut();
}

// --- The clips -------------------------------------------------------------

// The Postrach's periods and what one blow on each bar takes, found once.
let periods = null;
const blows = {};

// Each clip: its page, what shows it is ready, its folds open, what is not
// the page's hidden, what is laid before the page opens (`lay`) and once it
// stood (`prepare`, the page loaded anew after it), and its rounds
// (`play`).
const CLIPS = {
  // The Taktyka (its resource wood): 5000 gold and 100 wood towards its
  // first level; then, its gold collected and more, the wood "Do poziomu":
  // the level reached, the gold over it carried on; then the 30th level.
  'lab-donate': {
    page: '/#/gildia/seat',
    ready: '.guild-seat-building',
    folds: ['guild-seat-guild-banner'],
    lay: () => sql(labSql({ 'guild-banner': [2400, 90] })),
    async play(page, rec) {
      await labRound(page, rec, { gold: 1, resource: 0 });
      sql(labSql({ 'guild-banner': [12000, 300] }));
      await reload(page, '.guild-seat-building');
      await labRound(page, rec, { resource: 'rest' });
      sql(labSql({ 'guild-banner': [LAB_TOP[0] - 5000, LAB_TOP[1] - 500] }));
      await reload(page, '.guild-seat-building');
      await labRound(page, rec, { gold: 1, resource: 1 });
    },
  },
  anvil: {
    page: '/#/postac',
    ready: '.slot--bag',
    lay: () => sql(anvilSql(1)),
    async play(page, rec) {
      await anvilRound(page, rec, 1, 'success');
      await anvilRound(page, rec, 3, 'failure');
      await anvilRound(page, rec, 2, 'success');
    },
  },
  'camp-collect': {
    page: '/#/oboz',
    ready: '.camp-board',
    hidden: '.snowfall, .edge-tabs, .chat-bubble, .chat-bubble-bin, .test-tools { display: none !important; }',
    lay: () => sql(campSql()),
    async play(page, rec) {
      for (const resource of ['drewno', 'kamień', 'złoto']) {
        await scrollTo(page, '.camp-materials', { at: 196 });
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, `.camp-bubble[aria-label^="Zbierz: ${resource}"]`);
        await page.waitForTimeout(2300);
        rec.cut();
      }
    },
  },
  'quest-claim': {
    page: '/#/postac',
    ready: '.quest-button',
    prepare: () => sql(questsSql({ daily: 0 })),
    async play(page, rec) {
      await openQuests(page);
      for (let round = 0; round < 2; round += 1) {
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '.quests .quest-claim:not(.quests-claim-all)');
        await page.waitForTimeout(2000);
        rec.cut();
      }
      await page.locator('.quests .quests-claim-all').scrollIntoViewIfNeeded();
      rec.keep();
      await page.waitForTimeout(600);
      await tap(page, '.quests .quests-claim-all');
      await page.waitForTimeout(2400);
      rec.cut();
    },
  },
  'quest-chest': {
    page: '/#/postac',
    ready: '.quest-button',
    prepare: () => sql(questsSql({ daily: true, weekly: true, monthly: true })),
    async play(page, rec) {
      await openQuests(page);
      for (const period of ['daily', 'weekly', 'monthly']) {
        await tap(page, `.quests [id$="-tab-${period}"]`);
        await page.waitForTimeout(500);
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '.quests .quest-chest');
        await page.waitForTimeout(2000);
        rec.cut();
      }
    },
  },
  // The window of the days in a row offered by itself on the page loaded,
  // or opened from its tab at the edge (shown here).
  streak: {
    page: '/#/postac',
    ready: '.quest-button',
    hidden: '.snowfall, .chat-bubble, .chat-bubble-bin { display: none !important; }',
    async play(page, rec) {
      for (const day of [3, 6, 7]) {
        sql(`UPDATE characters SET streak_day = ${day - 1}, streak_at = '${dayKey(1)}' WHERE id = ${me}`);
        await reload(page, '.quest-button');
        const offered = await page
          .locator('#sheet[open] .streak-days')
          .waitFor({ timeout: 4000 })
          .then(() => true)
          .catch(() => false);
        if (!offered) {
          await tap(page, '.streak-tab');
          await page.locator('#sheet[open] .streak-days').waitFor({ timeout: 10000 });
        }
        await page.waitForTimeout(500);
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '#sheet[open] .sheet-body > .button--system, #sheet[open] .sheet-actions .button--system');
        await page.waitForTimeout(2000);
        rec.cut();
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
    },
  },
  // Every reward reached waiting again: the first waiting card brought to
  // the middle of the window, claimed, twice; then all the rest at once.
  'achievement-claim': {
    page: '/#/postac',
    ready: '.character-achievements',
    prepare: () => sql(`UPDATE characters SET achievements = '{}' WHERE id = ${me}`),
    async play(page, rec) {
      await tap(page, '.character-achievements');
      await page.locator('#sheet[open] .achievements').first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(800);
      for (let round = 0; round < 2; round += 1) {
        await page.locator('#sheet[open] .achievement--ready').first().evaluate((card) => card.scrollIntoView({ block: 'center' }));
        await page.waitForTimeout(400);
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '#sheet[open] .achievement--ready .achievement-claim');
        await page.waitForTimeout(2000);
        rec.cut();
      }
      await page.locator('#sheet[open] .achievements-claim-all').evaluate((button) => button.scrollIntoView({ block: 'start' }));
      await page.waitForTimeout(400);
      rec.keep();
      await page.waitForTimeout(600);
      await tap(page, '#sheet[open] .achievements-claim-all');
      await page.waitForTimeout(2400);
      rec.cut();
    },
  },
  // The calendar not taken yet (and the day's series taken, so that its
  // window does not come first), opened by itself or from its tab.
  'winter-take': {
    page: '/#/postac',
    ready: '.quest-button',
    hidden: '.snowfall, .chat-bubble, .chat-bubble-bin { display: none !important; }',
    async play(page, rec) {
      for (let round = 0; round < 2; round += 1) {
        sql(`UPDATE characters SET winter = NULL, streak_at = '${dayKey(0)}' WHERE id = ${me}`);
        await reload(page, '.quest-button');
        const offered = await page
          .locator('#sheet[open] .winter-days')
          .waitFor({ timeout: 4000 })
          .then(() => true)
          .catch(() => false);
        if (!offered) {
          await tap(page, '.winter-tab');
          await page.locator('#sheet[open] .winter-days').waitFor({ timeout: 10000 });
        }
        await page.waitForTimeout(500);
        rec.keep();
        await page.waitForTimeout(600);
        await tap(page, '#sheet[open] .sheet-body > .button--system, #sheet[open] .sheet-actions .button--system');
        await page.waitForTimeout(2000);
        rec.cut();
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
      }
    },
  },
  'boss-attack': {
    page: '/#/postrach',
    ready: '.world-boss-art',
    async prepare(page) {
      periods ??= await bossPeriods(page);
      sql(`${bossHpSql(9876543210, 0.5)}; ${attacksBackSql()}`);
      blows.boss = await probeDamage(page, '/api/world-boss/attack');
      sql(bossHpSql(blows.boss * 6, 0.82));
    },
    async play(page, rec) {
      await attackRound(page, rec, '.world-boss-attack');
      sql(attacksBackSql());
      await reload(page, '.world-boss-art');
      await attackRound(page, rec, '.world-boss-attack');
      sql(`${bossHpSql(blows.boss * 6, 0.05)}; ${attacksBackSql()}`);
      await reload(page, '.world-boss-art');
      await attackRound(page, rec, '.world-boss-attack', { wait: 3200 });
    },
  },
  'beast-attack': {
    page: '/#/gildia/beast',
    ready: '.guild-beast-art',
    async prepare(page) {
      sql(`${beastHpSql(9876543210, 0.5)}; ${attacksBackSql()}`);
      blows.beast = await probeDamage(page, '/api/guild/beast/attack', { kind: 'strike' });
      sql(beastHpSql(blows.beast * 6, 0.82));
    },
    async play(page, rec) {
      await attackRound(page, rec, '.guild-strike-choice .button--system');
      sql(attacksBackSql());
      await reload(page, '.guild-beast-art');
      await attackRound(page, rec, '.guild-strike-button--undercut');
      sql(`${beastHpSql(blows.beast * 6, 0.05)}; ${attacksBackSql()}`);
      await reload(page, '.guild-beast-art');
      await attackRound(page, rec, '.guild-strike-choice .button--system', { wait: 3200 });
    },
  },
  // This period's Postrach and the Bestia felled by the character's blows
  // (their bars at a point), and the Postrach of the period before, felled
  // too, hit by the character.
  'boss-chest': {
    page: '/#/postrach',
    ready: '.world-boss-art',
    async prepare(page) {
      periods ??= await bossPeriods(page);
      await api(page, 'GET', '/api/guild/beast');
      sql(`${bossHpSql(1000000, 0)}; ${beastHpSql(1000000, 0)}; ${attacksBackSql()}`);
      await api(page, 'POST', '/api/world-boss/attack');
      await api(page, 'POST', '/api/guild/beast/attack', { kind: 'strike' });
      const [boss] = query(`SELECT boss, players, level FROM world_bosses WHERE week = '${periods.current}' AND region = '${periods.band}'`);
      const before = `(SELECT id FROM world_bosses WHERE week = '${periods.previous}' AND region = '${periods.band}')`;
      const now = Date.now();
      sql(
        [
          `DELETE FROM world_boss_titles WHERE boss_id = ${before}`,
          `DELETE FROM world_boss_fighters WHERE boss_id = ${before}`,
          `DELETE FROM world_bosses WHERE id = ${before}`,
          `INSERT INTO world_bosses (week, region, boss, players, level, max_hp, hp, created_at, fallen_at) VALUES ('${periods.previous}', '${periods.band}', ${quote(boss.boss)}, ${boss.players}, ${boss.level}, 1000000, 0, ${now}, ${now - 2 * 86400000})`,
          `INSERT INTO world_boss_fighters (week, character_id, boss_id, damage, hits, day, day_hits, created_at) VALUES ('${periods.previous}', ${me}, ${before}, 123456, 6, '${periods.previous}', 3, ${now})`,
        ].join('; '),
      );
    },
    async play(page, rec) {
      await chestRound(page, rec, '.world-boss-chests', '.world-boss-chest .button--system');
      await chestRound(page, rec, '.world-boss-chests', '.world-boss-chest .button--system');
      await page.goto(`${BASE}/#/gildia/beast`);
      await page.locator('.guild-beast-chests').waitFor({ timeout: 20000 });
      await page.waitForTimeout(1200);
      await chestRound(page, rec, '.guild-beast-chests', '.guild-beast-chest .button--system');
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
    // The clip's folds open and what is not the page's hidden on every load.
    await context.addInitScript(
      ({ hidden, folds }) => {
        for (const key of folds) localStorage.setItem(`insight-fold-${key}`, '1');
        document.addEventListener('DOMContentLoaded', () => {
          const style = document.createElement('style');
          style.textContent = hidden;
          document.head.append(style);
        });
      },
      { hidden: clip.hidden ?? HIDDEN, folds: clip.folds ?? [] },
    );
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    try {
      clip.lay?.();
      await page.goto(`${BASE}${clip.page}`);
      await page.locator(clip.ready).first().waitFor({ timeout: 20000 });
      if (clip.prepare) {
        await clip.prepare(page);
        await reload(page, clip.ready);
      }
      await page.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(1200);
      const folder = path.join(FRAMES, id);
      const taken = await record(page, folder, (rec) => clip.play(page, rec));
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

// The clips' scenes and actions, for a look at the effects on other screens
// too (a computer's).
module.exports = { CLIPS };

if (require.main === module) {
  fs.mkdirSync(FRAMES, { recursive: true });
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
