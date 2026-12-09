// Screenshots of the Pojedynki towarzyskie in the Znajomi (1586;
// src/server/friend-duels.js, src/client/screens/friends.js; a player's idea
// the author took, 8.12.2026: a duel with a friend just for fun, which both
// sides accept) for the author's review, saved as 1586-<state>-<size>.png:
//   znajomi: the card Pojedynki towarzyskie over the friends, with a
//     challenge from a friend to answer, the character's own waiting for a
//     friend's answer and its last three duels, the newest not seen yet;
//   zasady: the same with „Jak to działa?” open;
//   lista: the friends under it, each with „Pojedynek”, „Wyzwano” by the
//     one challenged, nothing by the one who challenged the character and
//     by one below the Arena's level;
//   walka: the challenge accepted by a tap on „Przyjmij”: the duel fought
//     at once and played back on the Arena's sand.
// Each on a phone (390 × 844 at twice the pixels) and on computers
// (1366 × 768 and 1920 × 1080). On each screen, at those sizes and at 320,
// 360, 375, 414, 430 and 768 px, it looks for a page wider than the screen
// and text out of its frame (as tools/layout-check.cjs does) and lists them.
// Then the same, only looked at (kept in checks/), with names of 20 letters
// and guild tags, in Polish and in English.
//
// The characters are real accounts with old Slavic names, no player's, at
// their levels with a realistic player's points, skills and gear
// (tools/difficulty-sim.mjs); an earlier run's are renamed. The duels are
// made through the game's own requests, as players make them, and moved
// back in time in the local D1. Against a dev server with FRIEND_DUELS on
// (npm run dev) from the repo folder whose local D1 it uses, as
// tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/friend-duels-shots.cjs [base URL] [folder]
// Exit code 1 when a screen has a problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.argv[2] ?? 'http://localhost:8787';
const OUT = process.argv[3] ?? path.join(process.cwd(), 'friend-duels-shots');
const CHECKS = path.join(OUT, 'checks');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });
const rows = (command) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
const quoted = (text) => `'${String(text).replaceAll("'", "''")}'`;
const key = (name) => name.toLowerCase();
const id = (name) => `(SELECT id FROM characters WHERE name = ${quoted(name)})`;
const HOUR = 60 * 60 * 1000;
const PASSWORD = 'pierwszekroki1';

const SIZES = [
  { id: '390', width: 390, height: 844, scale: 2, mobile: true },
  { id: '1366', width: 1366, height: 768, scale: 1, mobile: false },
  { id: '1920', width: 1920, height: 1080, scale: 1, mobile: false },
];
// Only looked at.
const CHECKED = [
  { id: '320', width: 320, height: 568, scale: 1, mobile: true },
  { id: '360', width: 360, height: 780, scale: 1, mobile: true },
  { id: '375', width: 375, height: 667, scale: 1, mobile: true },
  { id: '414', width: 414, height: 896, scale: 1, mobile: true },
  { id: '430', width: 430, height: 932, scale: 1, mobile: true },
  { id: '768', width: 768, height: 1024, scale: 1, mobile: true },
];
const ALL = [...SIZES, ...CHECKED];

// The character on the screens and its friends: the name, the class, the
// look, the level and what the screens show of each.
const MAIN = { name: 'Mirosława', classId: 'warrior', appearance: 'female', level: 64 };
const FRIENDS = [
  // Challenges the character: its challenge waits for the answer.
  { name: 'Bogusław', classId: 'mage', appearance: 'male', level: 62 },
  // Challenged by the character; accepted 20 minutes ago, not seen yet.
  { name: 'Wiesława', classId: 'cleric', appearance: 'female', level: 66 },
  // Challenged the character, who accepted 3 hours ago.
  { name: 'Lechosław', classId: 'shadow', appearance: 'male', level: 61 },
  // Challenged by the character yesterday, seen.
  { name: 'Świętomira', classId: 'archer', appearance: 'female', level: 70 },
  // Challenged by the character 5 hours ago, no answer yet.
  { name: 'Jarogniew', classId: 'archer', appearance: 'male', level: 55 },
  // No duel: „Pojedynek”.
  { name: 'Radomił', classId: 'warrior', appearance: 'male', level: 47 },
  // Below the Arena's level: no „Pojedynek”.
  { name: 'Gniewko', classId: 'mage', appearance: 'male', level: 18 },
];
// For the check with long names: a name of 20 letters for each friend in
// a duel, and guilds' tags.
const LONG = {
  Bogusław: 'Świętopełkomiłosław',
  Wiesława: 'Przybysławamirowiczka',
  Lechosław: 'Wszechmiłgniewomirski',
  Świętomira: 'Bolemiłoszagniewówna',
  Jarogniew: 'Dobiegniewradowiczek',
};
const GUILD = { name: 'Bractwo Kruka', tag: 'KRUK' };

// What is out of place on the screen (as in tools/layout-check.cjs, audit):
// a page wider than the screen, text wider than its box and elements past
// the right edge, and in the card of the duels anything out of the card.
function audit() {
  const found = [];
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const vw = document.documentElement.clientWidth;
  const wider = document.documentElement.scrollWidth - vw;
  if (wider > 1) found.push(`strona szersza od ekranu o ${wider} px`);
  const shown = (el) => {
    if (el.closest('[hidden], [aria-hidden="true"], .sr-only, .visually-hidden')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  const insideClip = (el, top = document.body) => {
    for (let up = el.parentElement; up && up !== top; up = up.parentElement) {
      const x = getComputedStyle(up).overflowX;
      if (x === 'auto' || x === 'scroll' || x === 'hidden' || x === 'clip') return true;
    }
    return false;
  };
  for (const el of document.querySelectorAll('body *')) {
    if (!shown(el)) continue;
    const style = getComputedStyle(el);
    if (style.position === 'fixed' && el.closest('#toast, .toast')) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && style.display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) {
      if (style.textOverflow === 'ellipsis') found.push(`${label(el)}: „${text.slice(0, 40)}” ucięte`);
      else if (style.overflowX === 'visible' && !insideClip(el)) found.push(`${label(el)}: „${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
    }
    const box = el.getBoundingClientRect();
    if (box.right > vw + 1 && box.left < vw && !insideClip(el) && style.position !== 'fixed') found.push(`${label(el)}: ${Math.round(box.right - vw)} px za prawą krawędzią`);
  }
  for (const card of document.querySelectorAll('.friends-duels, .friends .card')) {
    const edge = card.getBoundingClientRect();
    for (const el of card.querySelectorAll('*')) {
      if (!shown(el) || insideClip(el, card)) continue;
      const box = el.getBoundingClientRect();
      if (box.right > edge.right + 1 || box.left < edge.left - 1) found.push(`${label(el)}: „${el.textContent.trim().slice(0, 40)}” wychodzi poza kartę`);
    }
  }
  return [...new Set(found)];
}

// The card of the duels' texts with a Polish letter, the characters' names
// aside: what is left untranslated on the English page.
function polishLeft(names) {
  const left = new Set();
  for (const card of document.querySelectorAll('.friends-duels, #sheet')) {
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      let text = node.textContent.trim();
      for (const name of names) text = text.replaceAll(name, '');
      if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(text)) left.add(node.textContent.trim().slice(0, 60));
    }
  }
  return [...left];
}

// The page scrolled so that `selector` stands just under what stays over
// the top of the page (the top bar and the strip of tabs under it): first
// to the top of the screen, then back until its top edge is in sight.
function place(selector) {
  const target = document.querySelector(selector);
  if (!target) return;
  let pane = document.scrollingElement;
  for (let up = target.parentElement; up && up !== document.body; up = up.parentElement) {
    const y = getComputedStyle(up).overflowY;
    if ((y === 'auto' || y === 'scroll') && up.scrollHeight > up.clientHeight) {
      pane = up;
      break;
    }
  }
  target.scrollIntoView({ block: 'start' });
  const covered = () => {
    const box = target.getBoundingClientRect();
    const hit = document.elementFromPoint(box.left + Math.min(40, box.width / 2), box.top + 4);
    return !hit || !target.contains(hit);
  };
  for (let step = 0; step < 80 && covered(); step += 1) pane.scrollTop -= 8;
  pane.scrollTop -= 12;
}

async function main() {
  fs.mkdirSync(CHECKS, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const everyone = [MAIN, ...FRIENDS];
  const names = [...everyone.map((one) => one.name), ...Object.values(LONG)];
  // An earlier run's characters renamed, and its guild.
  sql(
    [
      `UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${names.map((name) => quoted(key(name))).join(', ')})`,
      `UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = ${quoted(GUILD.tag)} OR name_key = ${quoted(key(GUILD.name))}`,
    ].join('; '),
  );

  // Each character an account of its own, as a player makes it, with a
  // page to send the game's requests from.
  const engine = await import('../src/engine/index.js');
  const { loadData } = await import('./validate-data.mjs');
  const { playerOf } = await import('./difficulty-sim.mjs');
  const content = engine.buildContent(loadData());
  const pages = new Map();
  for (const [index, one] of everyone.entries()) {
    const context = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
    const page = await context.newPage();
    await page.goto(BASE);
    const api = (method, url, body, lang = 'pl') =>
      page.evaluate(
        async ({ method, url, body, lang }) => {
          const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Lang': lang }, body: body === undefined ? undefined : JSON.stringify(body) });
          return { status: response.status, body: await response.json().catch(() => null) };
        },
        { method, url, body, lang },
      );
    const login = `pojedynki${stamp}${index}`;
    await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: PASSWORD, adult: true });
    sql(`UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1, account_name_hint = 1 WHERE login = '${login}'`);
    await api('POST', '/api/auth/login', { identifier: login, password: PASSWORD });
    const made = await api('POST', '/api/character', { name: one.name, classId: one.classId, appearance: one.appearance });
    if (made.status >= 400) throw new Error(`Nie powstała postać ${one.name}: ${JSON.stringify(made.body)}`);
    // A player of its level as tools/difficulty-sim.mjs has it: its points,
    // skills, evolution and gear.
    const realistic = playerOf('realistic', one.classId, one.level, content);
    sql(
      [
        `UPDATE characters SET level = ${one.level}, class_level = ${realistic.character.classLevel}, points = ${quoted(JSON.stringify(realistic.character.points))}, skills = ${quoted(JSON.stringify(realistic.character.skills))}, evolution = ${realistic.character.evolution ? quoted(realistic.character.evolution) : 'NULL'}, hp = 999999, tutorial = NULL WHERE name = ${quoted(one.name)}`,
        ...realistic.equipped.map((item) => `INSERT INTO items (character_id, slot, data, created_at) VALUES (${id(one.name)}, ${quoted(item.slot)}, ${quoted(JSON.stringify(item))}, 0)`),
      ].join('; '),
    );
    pages.set(one.name, { context, page, api, login });
  }
  const main = pages.get(MAIN.name);
  // Today's rewards of the days in a row and of the Szczodre Gody calendar
  // taken, so that their windows do not open over the screens.
  await main.api('POST', '/api/streak');
  await main.api('POST', '/api/winter');
  // The friends, as friends of long.
  sql(FRIENDS.map((one) => `INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (${id(MAIN.name)}, ${id(one.name)}, 1, 2)`).join('; '));

  // The duels, made as players make them, then moved back in time.
  const pair = (a, b) => `challenger_id = ${characterIds.get(a)} AND rival_id = ${characterIds.get(b)}`;
  const characterIds = new Map(rows(`SELECT id, name FROM characters WHERE name IN (${everyone.map((one) => quoted(one.name)).join(', ')})`).map((row) => [row.name, row.id]));
  const challenge = async (from, to) => {
    const sent = await pages.get(from).api('POST', '/api/friends/duel', { id: characterIds.get(to) });
    if (sent.status >= 400) throw new Error(`Nie poszło wyzwanie ${from} → ${to}: ${JSON.stringify(sent.body)}`);
  };
  const accept = async (who) => {
    const { body } = await pages.get(who).api('GET', '/api/friends');
    const waiting = body?.duels?.incoming?.[0];
    if (!waiting) throw new Error(`${who} nie ma wyzwania do przyjęcia: ${JSON.stringify(body?.duels ?? body).slice(0, 200)}`);
    const fought = await pages.get(who).api('POST', '/api/friends/duel/accept', { id: waiting.id });
    if (fought.status >= 400) throw new Error(`Nie przyjęło się wyzwanie (${who}): ${JSON.stringify(fought.body)}`);
    return fought.body.duel;
  };
  const back = (where, created, fought = null) =>
    sql(`UPDATE friend_duels SET created_at = created_at - ${created}${fought === null ? '' : `, fought_at = fought_at - ${fought}`} WHERE ${where}`);
  console.log(`  postacie: ${[...characterIds.values()].join(', ')}`);

  await challenge(MAIN.name, 'Świętomira');
  console.log(`  Świętomira: ${(await accept('Świętomira')).result}`);
  back(pair(MAIN.name, 'Świętomira'), 26 * HOUR, 25 * HOUR);
  await main.api('GET', '/api/friends');
  await challenge('Lechosław', MAIN.name);
  console.log(`  Lechosław: ${(await accept(MAIN.name)).result}`);
  back(pair('Lechosław', MAIN.name), 4 * HOUR, 3 * HOUR);
  await challenge(MAIN.name, 'Wiesława');
  console.log(`  Wiesława: ${(await accept('Wiesława')).result}`);
  back(pair(MAIN.name, 'Wiesława'), HOUR, HOUR / 3);
  await challenge(MAIN.name, 'Jarogniew');
  back(pair(MAIN.name, 'Jarogniew'), 5 * HOUR);
  // The challenge to answer, made anew before each screen that accepts it.
  const incoming = async () => {
    sql(`DELETE FROM friend_duels WHERE ${pair('Bogusław', MAIN.name)}`);
    await challenge('Bogusław', MAIN.name);
    back(`${pair('Bogusław', MAIN.name)} AND fought_at IS NULL`, 2 * HOUR);
  };
  await incoming();
  // The duel with Wiesława not seen yet, before each screen: the card marks
  // it „Nowy” once, and each screen shows the card anew.
  const unseen = () => sql(`UPDATE friend_duels SET seen = 0 WHERE ${pair(MAIN.name, 'Wiesława')} AND fought_at IS NOT NULL`);
  const storage = await main.context.storageState();

  let problems = 0;
  // Each screen at every size: `act` gets it to the state and `focus` is
  // what stands under the top bar; the three sizes of SIZES kept as `file`.
  const screens = async ({ file, act = async () => {}, focus, before = async () => {}, lang = 'pl', sizes = ALL, folder = OUT, wait = 0 }) => {
    for (const size of sizes) {
      await before();
      const context = await browser.newContext({
        viewport: { width: size.width, height: size.height },
        deviceScaleFactor: size.scale,
        isMobile: size.mobile,
        hasTouch: size.mobile,
        locale: lang === 'en' ? 'en-GB' : 'pl-PL',
        timezoneId: 'Europe/Warsaw',
        storageState: storage,
      });
      await context.addInitScript((lang) => {
        localStorage.setItem('insight.motion', 'off');
        if (lang === 'en') {
          localStorage.setItem('insight.english', 'on');
          localStorage.setItem('insight.language', 'en');
        }
      }, lang);
      const view = await context.newPage();
      const errors = [];
      view.on('pageerror', (error) => errors.push(error.message));
      try {
        await view.goto(`${BASE}/#/spolecznosc/znajomi`);
        await view.locator('.friends-duels').waitFor({ timeout: 20000 });
        await view.waitForTimeout(1000);
        await act(view);
        await view.waitForTimeout(300);
        for (const one of await view.evaluate(audit)) {
          problems += 1;
          console.log(`✖ ${file} ${size.id}: ${one}`);
        }
        if (lang === 'en') {
          for (const text of await view.evaluate(polishLeft, names)) console.log(`  pl ${file} ${size.id}: „${text}”`);
        }
        // For the author, the window as the game shows it; for a look at
        // the checks, as tall as the page, all of it in sight.
        if (folder === OUT) {
          if (focus) await view.evaluate(place, focus);
        } else if (!wait) await view.setViewportSize({ width: size.width, height: Math.min(6000, await view.evaluate(() => document.documentElement.scrollHeight)) });
        await view.waitForTimeout(400 + wait);
        await view.waitForFunction(() => [...document.images].every((image) => image.complete), null, { timeout: 10000 }).catch(() => {});
        if (folder !== OUT || SIZES.includes(size)) await view.screenshot({ path: path.join(folder, `${file}-${size.id}.png`) });
      } catch (error) {
        problems += 1;
        console.log(`✖ ${file} ${size.id}: ${error.message.split('\n').slice(0, 8).join(' | ')}`);
        await view.screenshot({ path: path.join(CHECKS, `error-${file}-${size.id}.png`) }).catch(() => {});
      }
      if (errors.length > 0) {
        problems += errors.length;
        console.log(`✖ ${file} ${size.id}: błędy strony: ${errors.join(' | ')}`);
      }
      await context.close();
    }
  };
  const rules = async (view) => {
    const fold = view.locator('.friends-duels .how > details');
    if (!(await fold.evaluate((element) => element.open))) await fold.locator(':scope > summary').click();
  };
  // „Przyjmij” tapped on the challenge waiting: the sheet with the duel,
  // some moves in; the duel fought taken back afterwards (`before` makes
  // the challenge anew for the next size).
  const fight = async (view) => {
    await view.locator('.friends-duels .friend-duel .button--system').first().click();
    await view.locator('#sheet .arena').waitFor({ timeout: 20000 });
  };

  console.log('1586 znajomi');
  await screens({ file: '1586-znajomi', focus: '.friends-duels', before: unseen });
  console.log('1586 zasady');
  await screens({ file: '1586-zasady', act: rules, focus: '.friends-duels', before: unseen });
  console.log('1586 lista');
  await screens({ file: '1586-lista', focus: '#friends-title', before: unseen });
  console.log('1586 walka');
  await screens({ file: '1586-walka', act: fight, before: incoming, wait: 3500 });
  await incoming();

  // Long names and guilds' tags, only looked at, in each language: the
  // card and the list, then a duel accepted.
  console.log('długie imiona');
  sql(
    [
      ...Object.entries(LONG).map(([name, long]) => `UPDATE characters SET name = ${quoted(long)}, name_key = ${quoted(key(long))} WHERE name = ${quoted(name)}`),
      `INSERT INTO guilds (name, name_key, tag, created_at) VALUES (${quoted(GUILD.name)}, ${quoted(key(GUILD.name))}, ${quoted(GUILD.tag)}, 1)`,
      ...Object.values(LONG).map((long) => `INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT ${id(long)}, id, 'member', 1 FROM guilds WHERE tag = ${quoted(GUILD.tag)}`),
    ].join('; '),
  );
  for (const lang of ['pl', 'en']) {
    sql(`UPDATE users SET language = '${lang}' WHERE login = '${main.login}'`);
    await screens({ file: `${lang}-karta`, act: rules, before: unseen, lang, folder: CHECKS });
    await screens({ file: `${lang}-walka`, act: fight, before: incoming, lang, folder: CHECKS, sizes: [SIZES[0], CHECKED[0], SIZES[1]], wait: 2000 });
  }
  sql(`UPDATE users SET language = 'pl' WHERE login = '${main.login}'`);

  for (const { context } of pages.values()) await context.close();
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
