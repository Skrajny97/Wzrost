// Screenshots of the Salon Gier's Loteria with the higher ticket (1453 A,
// src/client/casino.js; the author, 3.12.2026: „Trzeba też przerobić
// loterię, tak by była opcja wejścia wyższym losem, ale za to za
// zwielokrotnioną sumę jeśli się wygra”) for the author's review (1454):
// the Loteria's tab as the game shows it, under Szczęsny's card, saved as
// 1454-<state>-<size>.png, in three states:
//   przed: before buying, the ticket ×10 picked, today's pot from 19
//     tickets of other players, and yesterday's draw won by a ticket ×1;
//   po-zakupie: a ticket ×10 bought, by taps on the screen, with „Kto gra
//     dziś” open: the names with their tickets' multipliers above ×1;
//   dzien-pozniej: the day after, the last draw won by a ticket ×10, a few
//     tickets of the new day and „Jak to działa?” open.
// Each on a phone (390 × 844 at twice the pixels) and on computers
// (1366 × 768 and 1920 × 1080), the page scrolled to the Salon's tabs, and
// further while the part the state shows reaches under the phone's bottom
// bar. On each screen, at those sizes and at 320, 360, 375, 414, 430 and
// 768 px, it looks for a page wider than the screen, text out of its frame
// and a ticket's lines out of its box (as tools/layout-check.cjs does), and
// lists them. Then the same, only looked at (kept in checks/), with big
// numbers and long names, in Polish and in English: gold over a million, a
// ticket ×100 winning 110 000 zł, before and after buying it, players and
// a winner of 20 letters, half with a guild's tag.
//
// The characters are made in the database with old Slavic names, no
// player's; an earlier run's are renamed. The Loteria's tickets and draws
// of today and of the two days before are cleared in the local D1, so that
// the pot is the run's own. Against a dev server (npm run dev) from the
// repo folder whose local D1 it uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/lottery-shots.cjs [base URL] [folder]
// Exit code 1 when a screen has a problem or a step fails.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const BASE = process.argv[2] ?? 'http://localhost:8787';
const OUT = process.argv[3] ?? path.join(process.cwd(), 'lottery-shots');
const CHECKS = path.join(OUT, 'checks');
const sql = (command) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'ignore' });
const { base, ticket } = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/settlement.json'), 'utf8')).casino.lottery;
const potOf = (tickets) => base + ticket * tickets;
const key = (name) => name.toLowerCase();
const quoted = (text) => `'${String(text).replaceAll("'", "''")}'`;

// The Loteria's days on the Polish clock, as the server keys them
// (casinoDay): today, yesterday and the day before.
const dayKey = (at) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date(at));
const daysBefore = (day, days) => {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date - days)).toISOString().slice(0, 10);
};
const TODAY = dayKey(Date.now());
const YESTERDAY = daysBefore(TODAY, 1);
const BEFORE = daysBefore(TODAY, 2);
const DAY = 24 * 60 * 60 * 1000;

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

// The character on the screens, with gold for a ticket ×10 but not for one
// ×100, so that the third ticket shows grey with „Brakuje złota”.
const MAIN = { name: 'Lubomira', classId: 'archer', appearance: 'female', gold: 4321 };
// Today's other players, in the order they bought: the name, the look, the
// ticket's multiplier and a guild's tag.
const PLAYERS = [
  ['Bogumił', 'male', 1],
  ['Dobrawa', 'female', 10, 'KRUK'],
  ['Radomir', 'male', 1],
  ['Wszebora', 'female', 1],
  ['Mścisław', 'male', 100, 'DĄB'],
  ['Jaromira', 'female', 1],
  ['Sulisław', 'male', 10],
  ['Ludmiła', 'female', 1, 'KRUK'],
  ['Gościwit', 'male', 1],
  ['Wojsława', 'female', 10],
  ['Siemowit', 'male', 1, 'DĄB'],
  ['Bolesława', 'female', 1],
  ['Rościsław', 'male', 1],
  ['Dobromiła', 'female', 10, 'KRUK'],
  ['Przemił', 'male', 1],
  ['Mirogniew', 'male', 1],
  ['Świętosława', 'female', 100],
  ['Chwalibóg', 'male', 1],
  ['Zbysława', 'female', 1, 'DĄB'],
];
const GUILDS = [
  ['Bractwo Kruka', 'KRUK'],
  ['Dębowy Krąg', 'DĄB'],
];
// Yesterday's draw on the first two screens, won by a ticket ×1; the next
// day's, won by a ticket ×10 of the day of those screens (its 19 tickets
// and the character's); and the new day's first tickets.
const FIRST_DRAW = { name: 'Radomir', tickets: 14, multiplier: 1 };
const NEXT_DRAW = { name: 'Dobrawa', tickets: PLAYERS.length + 1, multiplier: 10 };
const NEXT_DAY = [
  ['Siemowit', 1],
  ['Wojsława', 10],
  ['Bogumił', 1],
];
// Names of 20 letters, for the check with long names: today's players,
// every third ticket ×100, half of them in a guild; the first wins the draw
// before with a ticket ×100.
const LONG = Array.from({ length: 20 }, (_, index) =>
  `${['Świętopełko', 'Dobrosławo', 'Przybysławo', 'Wszechmiło', 'Bolemiłosze'][index % 5]}${['miłosława', 'mirowiczka', 'gniewówna', 'radowiczka'][Math.floor(index / 5)]}`.slice(0, 20),
);
const RICH = 1234567;

// What is out of place on the screen (as in tools/layout-check.cjs, audit):
// a page wider than the screen, text wider than its box, elements past the
// right edge or out of the Loteria's card, and the tickets on sale not in
// one row or with a line out of its box.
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
  const card = document.querySelector('[data-guide="casino-lottery"]');
  if (!card) return [...found, 'nie ma karty Loterii'];
  const edge = card.getBoundingClientRect();
  for (const el of card.querySelectorAll('*')) {
    if (!shown(el) || insideClip(el, card)) continue;
    const box = el.getBoundingClientRect();
    if (box.right > edge.right + 1 || box.left < edge.left - 1) found.push(`${label(el)}: „${el.textContent.trim().slice(0, 40)}” wychodzi poza kartę Loterii`);
  }
  const choice = card.querySelector('[data-guide="casino-tickets"]');
  if (choice) {
    const options = [...choice.children];
    if (new Set(options.map((option) => Math.round(option.getBoundingClientRect().top))).size > 1) found.push('losy nie stoją w jednym rzędzie');
    for (const option of options) {
      const box = option.getBoundingClientRect();
      for (const line of option.children) {
        const inner = line.getBoundingClientRect();
        if (inner.left < box.left - 0.5 || inner.right > box.right + 0.5 || inner.top < box.top - 0.5 || inner.bottom > box.bottom + 0.5) {
          found.push(`los „${option.firstElementChild?.textContent}”: „${line.textContent}” wychodzi z ramki`);
        }
      }
    }
  }
  return [...new Set(found)];
}

// The Loteria card's texts with a Polish letter, the names of the
// characters aside: what is left untranslated on the English page.
function polishLeft(names) {
  const card = document.querySelector('[data-guide="casino-lottery"]');
  const left = new Set();
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    let text = node.textContent.trim();
    for (const name of names) text = text.replaceAll(name, '');
    if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(text)) left.add(node.textContent.trim().slice(0, 60));
  }
  return [...left];
}

// The page scrolled so that the Loteria's heading (its own page on the
// Salon's board, #354) stands under the top bar, and
// further while `focus`, the part the state shows, reaches under what stays
// at the bottom over the card (the phone's bottom bar, the chat's button) or
// the window's bottom.
function place(focus) {
  const card = document.querySelector('[data-guide="casino-lottery"]');
  const tabs = document.querySelector('#screen .page-heading') ?? card;
  let pane = document.scrollingElement;
  for (let up = card.parentElement; up && up !== document.body; up = up.parentElement) {
    const y = getComputedStyle(up).overflowY;
    if ((y === 'auto' || y === 'scroll') && up.scrollHeight > up.clientHeight) {
      pane = up;
      break;
    }
  }
  const bar = document.querySelector('#topbar');
  const top = bar && ['sticky', 'fixed'].includes(getComputedStyle(bar).position) ? bar.getBoundingClientRect().bottom : 0;
  const sides = card.getBoundingClientRect();
  let bottom = window.innerHeight;
  for (const el of document.querySelectorAll('body *')) {
    if (getComputedStyle(el).position !== 'fixed' || el.closest('#toast, #sheet, #topbar')) continue;
    const box = el.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || box.top < window.innerHeight / 2 || box.right < sides.left || box.left > sides.right) continue;
    bottom = Math.min(bottom, box.top);
  }
  pane.scrollTop += tabs.getBoundingClientRect().top - (top + 12);
  const end = (focus && card.querySelector(focus)) || card;
  const over = end.getBoundingClientRect().bottom - (bottom - 12);
  if (over > 0) pane.scrollTop += over;
  // A heading cut by the top bar goes out of sight, the card under the bar; where
  // the page ends first, it shows whole, if `focus` still clears the
  // bottom.
  const cut = tabs.getBoundingClientRect();
  if (cut.top < top && cut.bottom > top) {
    pane.scrollTop += card.getBoundingClientRect().top - (top + 12);
    const still = tabs.getBoundingClientRect();
    if (still.bottom > top && end.getBoundingClientRect().bottom + (top + 6 - still.top) <= bottom - 2) pane.scrollTop -= top + 6 - still.top;
  }
}

async function main() {
  fs.mkdirSync(CHECKS, { recursive: true });
  const browser = await chromium.launch();
  const stamp = Date.now().toString(36).slice(-5);
  const login = `loteria${stamp}`;
  const others = `losy${stamp}`;
  const names = [MAIN.name, ...PLAYERS.map(([name]) => name), ...LONG];
  // An earlier run's characters renamed and its announcements gone, and the
  // Loteria of these days cleared.
  const days = [BEFORE, YESTERDAY, TODAY].map(quoted).join(', ');
  sql(
    [
      `UPDATE characters SET name = substr(name, 1, 10) || id, name_key = name_key || '-' || id WHERE name_key IN (${names.map((name) => quoted(key(name))).join(', ')})`,
      `DELETE FROM chat_messages WHERE user_id IN (SELECT id FROM users WHERE login LIKE 'losy%' OR login LIKE 'loteria%')`,
      `DELETE FROM lottery_tickets WHERE day IN (${days})`,
      `DELETE FROM lottery_draws WHERE day IN (${days})`,
    ].join('; '),
  );

  const first = await browser.newContext({ locale: 'pl-PL', timezoneId: 'Europe/Warsaw' });
  const page = await first.newPage();
  await page.goto(BASE);
  const api = (method, url, body, lang = 'pl') =>
    page.evaluate(
      async ({ method, url, body, lang }) => {
        const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', 'X-Lang': lang }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, body: await response.json().catch(() => null) };
      },
      { method, url, body, lang },
    );
  await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
  // The chat's rules accepted and its news of the account's name seen, so
  // that a computer's chat beside the screen shows the System's
  // announcements of the draws.
  sql(`UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1, account_name_hint = 1 WHERE login = '${login}'`);
  await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  const made = await api('POST', '/api/character', { name: MAIN.name, classId: MAIN.classId, appearance: MAIN.appearance });
  if (made.status >= 400) throw new Error(`Nie powstała postać: ${JSON.stringify(made.body)}`);
  sql(`UPDATE characters SET level = 60, class_level = 60, tutorial = NULL WHERE name = '${MAIN.name}'`);
  // Today's rewards of the days in a row and of the Szczodre Gody calendar
  // taken, so that their windows do not open over the screens; the gold set
  // after them.
  await api('POST', '/api/streak');
  await api('POST', '/api/winter');
  sql(`UPDATE characters SET gold = ${MAIN.gold} WHERE name = '${MAIN.name}'`);

  // The other players: characters of an account of their own, made in the
  // database, with their guilds.
  const classes = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
  const people = [...PLAYERS.map(([name, appearance, , tag]) => ({ name, appearance, tag })), ...LONG.map((name, index) => ({ name, appearance: index % 2 ? 'male' : 'female', tag: index % 2 ? null : 'KRUK' }))];
  sql(
    [
      `INSERT INTO users (login, password_hash, created_at) VALUES ('${others}', 'x', 1)`,
      ...people.map(
        ({ name, appearance }, index) =>
          `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
            SELECT u.id, 'aside', ${quoted(name)}, ${quoted(key(name))}, '${classes[index % classes.length]}', '${appearance}', ${45 + ((index * 7) % 50)}, 45, c.position, c.hp, c.hp_at, 1
            FROM users u, characters c WHERE u.login = '${others}' AND c.name = '${MAIN.name}'`,
      ),
      ...GUILDS.map(([name, tag]) => `INSERT OR IGNORE INTO guilds (name, name_key, tag, created_at) VALUES (${quoted(name)}, ${quoted(key(name))}, ${quoted(tag)}, 1)`),
      ...people
        .filter(({ tag }) => tag)
        .map(({ name, tag }) => `INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT c.id, g.id, 'member', 1 FROM characters c, guilds g WHERE c.name = ${quoted(name)} AND g.tag = ${quoted(tag)}`),
    ].join('; '),
  );
  const { body: opened } = await api('GET', '/api/settlement/casino');
  if (!opened?.casino?.lottery?.multipliers) throw new Error(`Salon Gier nie odpowiada jak trzeba: ${JSON.stringify(opened).slice(0, 200)}`);
  const midnight = opened.casino.lottery.endsAt - DAY;
  // Tickets of a day: each `[name, multiplier]` in the order given, bought
  // between `from` and now, so that one the character buys comes last.
  const tickets = (day, list, from) => {
    const step = Math.max(1, Math.floor((Date.now() - from) / (list.length + 1)));
    return list.map(([name, multiplier], index) => `INSERT INTO lottery_tickets (day, character_id, created_at, multiplier) SELECT '${day}', id, ${from + (index + 1) * step}, ${multiplier} FROM characters WHERE name = ${quoted(name)}`);
  };
  // A draw written as the server writes it (casino.js, drawLottery): its
  // row, the winner's gold and the System's message in the Globalny and in
  // the English channel, in the words the server gives it on the screen.
  const draw = async ({ day, name, tickets: count, multiplier, at }) => {
    const pot = potOf(count);
    sql(
      [
        `DELETE FROM lottery_draws WHERE day = '${day}'`,
        `INSERT INTO lottery_draws (day, tickets, pot, multiplier, character_id, name, appearance, seed, drawn_at)
          SELECT '${day}', ${count}, ${pot}, ${multiplier}, id, name, appearance, 'lottery-shots', ${at} FROM characters WHERE name = ${quoted(name)}`,
        `UPDATE characters SET gold = gold + ${pot * multiplier} WHERE name = ${quoted(name)}`,
      ].join('; '),
    );
    for (const [channel, lang] of [
      ['global', 'pl'],
      ['english', 'en'],
    ]) {
      const { body } = await api('GET', '/api/settlement/casino', undefined, lang);
      const text = body?.casino?.lottery?.last?.text;
      if (!text) throw new Error(`Losowanie bez słów (${lang}).`);
      sql(
        `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system)
          SELECT '${channel}', user_id, id, name, level, class_id, ${quoted(text)}, ${at}, 1 FROM characters WHERE name = ${quoted(name)}`,
      );
      console.log(`  ${lang}: ${text}`);
    }
  };
  await draw({ day: YESTERDAY, ...FIRST_DRAW, at: midnight });
  sql(tickets(TODAY, PLAYERS.map(([name, , multiplier]) => [name, multiplier]), midnight).join('; '));
  const storage = await first.storageState();

  let problems = 0;
  // Each screen at every size: `act` gets it to the state, `focus` is the
  // part of the card it shows; the three sizes of SIZES kept as `file`.
  const screens = async ({ file, act, focus, lang = 'pl', sizes = ALL, folder = OUT }) => {
    for (const size of sizes) {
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
        await view.goto(`${BASE}/#/osada/casino/lottery`);
        await view.locator('[data-guide="casino-lottery"] .casino-pot').waitFor({ timeout: 20000 });
        await view.waitForTimeout(1200);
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
        if (folder === OUT) await view.evaluate(place, focus);
        else await view.setViewportSize({ width: size.width, height: Math.min(6000, await view.evaluate(() => document.documentElement.scrollHeight)) });
        await view.waitForTimeout(400);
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
  // The tickets in the order the Salon sells them (data/settlement.json).
  const order = opened.casino.lottery.multipliers.map((one) => one.multiplier);
  const pick = (multiplier) => async (view) => {
    if (!order.includes(multiplier)) throw new Error(`Salon nie sprzedaje losu ×${multiplier}.`);
    await view.locator('[data-guide="casino-tickets"] button').nth(order.indexOf(multiplier)).click();
    await view.locator(`[data-guide="casino-tickets"] button[aria-pressed="true"]`).nth(0).waitFor();
  };
  const unfold = (selector) => async (view) => {
    const fold = view.locator(selector);
    if (!(await fold.evaluate((element) => element.open))) await fold.locator(':scope > summary').click();
  };
  const both = (...steps) => async (view) => {
    for (const step of steps) await step(view);
  };
  const players = unfold('[data-guide="casino-lottery"] .casino-players');
  const rules = async (view) => {
    await view.locator('[data-guide="casino-lottery"] .how-button').click();
    await view.locator('#sheet .how-list').waitFor({ timeout: 10000 });
  };

  // (1) Before buying, the ticket ×10 picked.
  console.log('1454 przed');
  await screens({ file: '1454-przed', act: pick(10), focus: '.button--world' });

  // (2) A ticket ×10 bought by taps, as a player buys it; then „Kto gra
  // dziś” open.
  console.log('1454 po zakupie');
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', storageState: storage });
    await context.addInitScript(() => localStorage.setItem('insight.motion', 'off'));
    const view = await context.newPage();
    await view.goto(`${BASE}/#/osada/casino/lottery`);
    await view.locator('[data-guide="casino-tickets"]').waitFor({ timeout: 20000 });
    await pick(10)(view);
    const buy = view.locator('[data-guide="casino-lottery"] .button--world');
    console.log(`  przycisk: ${await buy.textContent()}`);
    await buy.click();
    await view.locator('[data-guide="casino-lottery"] .chip--success').waitFor({ timeout: 10000 });
    console.log(`  po zakupie: ${await view.locator('[data-guide="casino-lottery"] .chip--success').textContent()}`);
    await context.close();
  }
  await screens({ file: '1454-po-zakupie', act: players, focus: '.casino-last' });

  // (3) The day after: the day of the screens before drawn, won by a ticket
  // ×10, the draw before it a day older, and the new day's first tickets.
  console.log('1454 dzień później');
  sql(
    [
      `UPDATE lottery_draws SET day = '${BEFORE}' WHERE day = '${YESTERDAY}'`,
      `UPDATE chat_messages SET created_at = created_at - ${DAY} WHERE user_id = (SELECT id FROM users WHERE login = '${others}')`,
      `DELETE FROM lottery_tickets WHERE day = '${TODAY}'`,
      ...tickets(TODAY, NEXT_DAY, midnight),
    ].join('; '),
  );
  await draw({ day: YESTERDAY, ...NEXT_DRAW, at: midnight });
  await screens({ file: '1454-dzien-pozniej', act: rules, focus: '.how-button' });

  // Big numbers and long names, only looked at: in each language the ticket
  // ×100 picked with the players open, the rules, then the ticket bought.
  console.log('duże liczby i długie imiona');
  sql(
    [
      `DELETE FROM lottery_tickets WHERE day = '${TODAY}'`,
      ...tickets(TODAY, LONG.map((name, index) => [name, [1, 10, 100][index % 3]]), midnight),
      `UPDATE characters SET gold = ${RICH} WHERE name = '${MAIN.name}'`,
    ].join('; '),
  );
  await draw({ day: YESTERDAY, name: LONG[0], tickets: LONG.length, multiplier: 100, at: midnight });
  for (const lang of ['pl', 'en']) {
    sql(`UPDATE users SET language = '${lang}' WHERE login = '${login}'`);
    await screens({ file: `${lang}-wybor`, act: both(pick(100), players), focus: '.casino-last', lang, folder: CHECKS });
    await screens({ file: `${lang}-zasady`, act: rules, focus: '.how-button', lang, folder: CHECKS });
    const bought = await api('POST', '/api/settlement/casino/ticket', { multiplier: 100 });
    if (bought.status >= 400) throw new Error(`Nie kupił się los ×100: ${JSON.stringify(bought.body)}`);
    await screens({ file: `${lang}-kupiony`, act: players, focus: '.casino-last', lang, folder: CHECKS });
    sql(
      [
        `DELETE FROM lottery_tickets WHERE day = '${TODAY}' AND character_id = (SELECT id FROM characters WHERE name = '${MAIN.name}')`,
        `UPDATE characters SET gold = ${RICH} WHERE name = '${MAIN.name}'`,
      ].join('; '),
    );
  }
  sql(`UPDATE users SET language = 'pl' WHERE login = '${login}'`);

  await first.close();
  await browser.close();
  console.log(problems === 0 ? `✔ Zrzuty w ${OUT}, bez problemów.` : `✖ Problemów: ${problems}. Zrzuty w ${OUT}.`);
  process.exit(problems === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
