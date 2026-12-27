// Pictures of the guild's Forum for the author's review page (src/client/guild-forum.js;
// a player's proposal he passed on, 27.12.2026): the ways in, the dot on the gród and
// the announcement of the Sala Narad that leads to its topic, the list of the topics, a
// guide with its answers, what a leader may do with it, and the window of a new topic.
//
// The page is the game's own, its client and its styles, with a character made anew on
// the local server. The server knows nothing of a Forum: the topics, their answers, the
// guild's other members and its announcement are made up below, with invented names,
// and given to the page in place of the server's answers.
//
// Against a dev server (npm run dev) from the repo folder whose local D1 it uses, as
// tools/first-steps.cjs (SQLITE=<file>: that file of the database instead):
//   NODE_PATH=$(npm root -g) node tools/guild-forum-shots.cjs [base URL] [folder] [--only topic,list] [--long]
// --only: the pictures whose names have it. --long: the longest names and titles the
// game allows. Each picture is looked at in the other widths too, kept only with --long
// or KEEP=1; what does not fit is listed, and then it ends with code 1.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const LONG = args.includes('--long') && Boolean(args.splice(args.indexOf('--long'), 1));
const onlyAt = args.indexOf('--only');
const ONLY = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(',') : null;
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-forum-shots');

// `tel`: the author's phone.
const PHONE = { width: 384, height: 832, scale: 2.8125 };
const SIZES = { tel: PHONE, 320: { ...PHONE, width: 320, height: 640 }, 360: { ...PHONE, width: 360 }, 430: { ...PHONE, width: 430 }, 1366: { width: 1366, height: 768, scale: 2 }, 1920: { width: 1920, height: 1080, scale: 2 } };

// --- The made-up guild -------------------------------------------------------

const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const OWN = 'Zbysława';
const look = (classId, appearance, evolution) => ({ classId, appearance, skin: 'light', evolution });
const WHO = {
  Stanimir: { id: 900001, role: 'leader', look: look('warrior', 'male', 'bastion') },
  Witosława: { id: 900002, role: 'deputy', look: look('archer', 'female', 'master-hunter') },
  Stojgniew: { id: 900003, look: look('shadow', 'male', 'necromancer') },
  Lubomira: { id: 900004, look: look('mage', 'female', 'druid') },
  Domasław: { id: 900005, look: look('mage', 'male', 'archmage') },
  Niegosława: { id: 900006, look: look('shadow', 'female', 'kingslayer') },
  [OWN]: { id: 0, look: look('cleric', 'female', 'high-priest') },
};
const by = (name) => ({ name: LONG ? `${name}${'wszechmocna'.repeat(2)}`.slice(0, 20) : name, nameColor: null, look: WHO[name].look, ...(WHO[name].role && { role: WHO[name].role }) });
// So many days ago, at that hour of the player's clock.
const at = (days, hour, minute) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - days, hour, minute).getTime();

const NOTICE = `Zaczynamy o północy. Wydajcie rozkaz już w pierwszej turze, wszyscy na Bramę.

Dajcie znać w odpowiedziach, kto może zajrzeć w nocy.`;
const GUIDE = `Na czacie co tydzień padają te same pytania, więc zebrałam wszystko tutaj.

1. Rozkazy
Tura trwa 4 godziny i w każdej masz jeden rozkaz. Niewydany przepada. Przed snem włącz „Powtarzaj mój rozkaz”.

2. Wszyscy w jedno miejsce
Dziesięć rozkazów na Bramie waży więcej niż te same dziesięć rozrzucone po murach. Cel na każdą turę podaje Stanimir w ogłoszeniu.

3. Co z czym wygrywa
Szturm bije naprawę, ale nie smołę.
Ostrzał bije smołę, ale nie tarcze.
Podkop bije tarcze, ale nie naprawę.

4. Machiny
Najpierw Taran: 3000 drewna i 1200 rudy żelaza. Rozkazy na Bramie są z nim o 30% mocniejsze. Wpłacać można jeszcze przed oblężeniem.

5. Zwiad
Wystarczy jedna osoba na turę. Zobaczy, ilu obrońców stoi na odcinku, i napisze o tym na czacie.`;

const TOPICS = [
  { id: 1, kind: 'notice', title: 'Jutro nowe oblężenie', ...by('Stanimir'), answers: 6, at: at(0, 18, 20), pinned: true, fresh: true },
  { id: 2, kind: 'guide', title: 'Oblężenie krok po kroku', ...by('Witosława'), answers: 4, at: at(1, 8, 50), pinned: true },
  { id: 3, kind: 'talk', title: 'Kto idzie dziś za Bramę?', ...by('Stojgniew'), answers: 9, at: at(0, 16, 48), fresh: true },
  { id: 4, kind: 'guide', title: 'Skąd brać drewno i kamień', ...by('Lubomira'), answers: 3, at: at(1, 21, 30) },
  { id: 5, kind: 'talk', title: 'Która ewolucja dla Maga?', ...by('Domasław'), answers: 7, at: at(1, 18, 4) },
  { id: 6, kind: 'talk', title: 'Nowi, przywitajcie się tutaj', ...by('Niegosława'), answers: 12, at: at(3, 20, 15) },
  { id: 7, kind: 'notice', title: 'Wybieramy nowy herb', ...by('Stanimir'), answers: 11, at: at(8, 19, 0), closed: true },
].map((topic) => (LONG ? { ...topic, title: `${topic.title}, czyli wszystko o tym, co i kiedy robimy razem w najbliższych tygodniach`.slice(0, 80), answers: topic.answers + 1234 } : topic));
const FIRST = { ...by('Witosława'), id: 20, at: at(5, 20, 15), text: GUIDE };
const POSTS = [
  { ...by('Stojgniew'), id: 21, at: at(5, 21, 2), text: 'Dzięki, w końcu wszystko w jednym miejscu. Dopiszesz jeszcze obronę?' },
  { ...by('Witosława'), id: 22, at: at(4, 10, 5), text: 'Dopiszę wieczorem. W skrócie: smoła zatrzymuje szturm, tarcze ostrzał, a naprawa podkop.' },
  { ...by(OWN), id: 23, at: at(1, 8, 31), own: true, text: 'Mój odcinek padł w nocy i rano nie miałam już rozkazu. Tak ma być?' },
  { ...by('Stanimir'), id: 24, at: at(1, 8, 50), text: 'Tak, gdy odcinek padnie, trzeba wydać nowy rozkaz. Zaglądajcie zaraz po 8:00, bo wtedy zaczyna się nowa tura.' },
];
const WRITTEN = {
  title: 'Skrzynia Gildii: co wkładać, co brać',
  text: `W skrzyni mieści się 50 przedmiotów, więc broń i zbroje wkładajcie tylko wtedy, gdy komuś się przydadzą. Materiały i mikstury nie zajmują miejsca, tych nigdy za dużo.

Bierzcie to, czego potrzebujecie teraz, a nie na zapas.`,
};

// Gives the page all that in place of the server's answers. `leads`: the reader is one
// of those who lead the guild.
async function pretend(page, leads) {
  const me = { leads, post: 5000, title: { min: 3, max: 80 } };
  const change = (url, make) =>
    page.route(url, async (route) => {
      const answer = await route.fetch();
      const data = await answer.json();
      make(data);
      return route.fulfill({ response: answer, json: data });
    });
  await change(/\/api\/content/, ({ guildBoard }) => {
    const hall = guildBoard.places.find((place) => place.id === 'hall');
    hall.parts = ['members', 'guild', 'forum', 'stall'];
    hall.line = 'Członkowie, ogłoszenia, Forum i Kram';
    guildBoard.partNames.forum = 'Forum';
  });
  await change(/\/api\/guild$/, ({ guild }) => {
    guild.role = leads ? 'deputy' : 'member';
    guild.members.push(...Object.entries(WHO).filter(([, one]) => one.id).map(([name, one]) => ({ ...guild.members[0], id: one.id, name, role: one.role ?? 'member', own: false })));
  });
  await change(/\/api\/guild\/fame-chest$/, (view) => {
    const next = view.tiers.find((tier) => tier.fame > 640);
    Object.assign(view, { guildFame: 640, reached: '3', next: { id: next.id, roman: next.roman, missing: next.fame - 640 }, low: false });
  });
  const tell = (url, json) => page.route(url, (route) => route.fulfill({ json: json(new URL(route.request().url()).searchParams) }));
  await tell(/\/api\/guild\/todo$/, () => ({ todo: { forum: true }, help: 0, asked: 0 }));
  await tell(/\/api\/chat\?channel=notice/, () => ({ channel: 'notice', messages: [{ id: 10, characterId: WHO.Stanimir.id, name: 'Stanimir', text: NOTICE, createdAt: at(0, 12, 5), topic: { id: 1, title: TOPICS[0].title, answers: TOPICS[0].answers, fresh: true } }] }));
  await tell(/\/api\/guild\/forum(\?|$)/, (query) => ({ topics: TOPICS.filter((topic) => !query.get('kind') || topic.kind === query.get('kind')), me }));
  await tell(/\/api\/guild\/forum\/topic/, (query) => ({ topic: { ...TOPICS.find((topic) => topic.id === Number(query.get('id'))), first: FIRST }, posts: POSTS, me }));
}

// --- The pictures ------------------------------------------------------------

const FORUM = '#/gildia/forum';
const write = async (page) => {
  await page.click('.insight-add');
  await page.click('.insight-form .segmented-option >> nth=1');
  await page.fill('#insight-title', WRITTEN.title);
  await page.fill('#insight-words', WRITTEN.text);
  await page.evaluate(() => document.activeElement.blur());
};
// `sizes`: those kept. `whole`: the page as long as it is, where one would scroll it.
const PICTURES = [
  { name: '1-wejscie-grod', hash: '#/gildia', ready: '.place-board canvas[data-painted]', sizes: ['tel'] },
  { name: '1-wejscie-sala-narad', hash: '#/gildia/guild', ready: '.guild-forum-way', sizes: ['tel'] },
  { name: '2-lista', hash: FORUM, ready: '.insight-topic', sizes: ['tel', '1366', '1920'], whole: true },
  { name: '3-temat', hash: `${FORUM}/2`, ready: '.insight-post', sizes: ['tel', '1366'], whole: true },
  { name: '3-temat-lider', hash: `${FORUM}/2`, ready: '.insight-post', sizes: ['tel'], leads: true, act: (page) => page.click('.insight-more') },
  { name: '4-nowy-temat', hash: FORUM, ready: '.insight-add', sizes: ['tel'], leads: true, act: write },
];

const sql = (command) => {
  if (!process.env.SQLITE) return void execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: ['ignore', 'ignore', 'pipe'] });
  const db = new (require('node:sqlite').DatabaseSync)(process.env.SQLITE);
  db.exec(`PRAGMA busy_timeout = 8000; ${command}`);
  db.close();
};

// A character of its own, in a guild it founds; its name and the guild's freed first
// where an earlier run left them.
async function account(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(BASE);
  const login = `forum${Date.now().toString(36)}`;
  const ask = async (url, body) => {
    const status = await page.evaluate(async ({ url, body }) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, { url, body });
    if (status >= 400) throw new Error(`${url}: ${status}`);
  };
  sql(`UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name = '${OWN}'; UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}'`);
  await ask('/api/auth/register', { login, email: `${login}@insight.test`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = '${login}'`);
  await ask('/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  await ask('/api/character', { name: OWN, classId: 'cleric', appearance: 'female' });
  sql(`UPDATE characters SET level = 147, class_level = 118, evolution = 'high-priest', gold = 1384650, system_points = 340, tutorial = NULL, hp = 99999, resources = '{"wood":28410,"stone":19230,"iron-ore":8740}' WHERE name = '${OWN}'`);
  await ask('/api/guild/found', GUILD);
  sql(`UPDATE guild_members SET role = 'member' WHERE character_id = (SELECT id FROM characters WHERE name = '${OWN}')`);
  await ask('/api/streak');
  const cookies = await context.cookies();
  await context.close();
  return cookies;
}

// What is out of place on the screen, or in the sheet over it.
function audit() {
  const found = [];
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth) found.push(`strona szersza od ekranu o ${root.scrollWidth - root.clientWidth} px`);
  const sheet = document.querySelector('dialog[open]');
  if (sheet && sheet.scrollWidth > sheet.clientWidth + 1) found.push(`okienko przewija się na boki o ${sheet.scrollWidth - sheet.clientWidth} px`);
  const within = sheet ?? document.querySelector('.screen-body');
  for (const el of within.querySelectorAll('*')) {
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    if (text && getComputedStyle(el).display !== 'inline' && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) found.push(`„${text.slice(0, 40)}” wychodzi z ramki (${el.scrollWidth} px w ${el.clientWidth} px)`);
  }
  return found;
}

async function picture(browser, cookies, { name, hash, ready, leads = false, act = null, whole = false }, id, kept) {
  const { width, height, scale } = SIZES[id];
  const phone = width < 1000;
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: phone, hasTouch: phone, locale: 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await context.addCookies(cookies);
  await context.addInitScript(() => localStorage.setItem('insight.motion', 'off'));
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await pretend(page, leads);
  await page.goto(`${BASE}/${hash}`);
  await page.waitForSelector(ready);
  // Not in the pictures: the chat's one-time hint on the account's name, and on a whole
  // page the tabs of the phone's edges, which stand in the middle of its screen.
  await page.evaluate((whole) => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`.chat-account-hint${whole ? ', .edge-tabs' : ''} { display: none !important; }`);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }, whole && phone);
  await page.waitForLoadState('networkidle');
  for (let left = 5; left > 0 && (await page.locator('dialog[open]').count()) > 0; left -= 1) await page.evaluate(() => document.querySelector('dialog[open]')?.close());
  if (act) await act(page);
  await page.waitForTimeout(400);
  if (whole) {
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    if (tall > height) await page.setViewportSize({ width, height: tall });
    await page.waitForTimeout(400);
  }
  const wrong = [...errors, ...(await page.evaluate(audit))];
  await page.screenshot({ path: path.join(OUT, `${name}-${id}.jpg`), type: 'jpeg', quality: 88 });
  if (!kept && wrong.length === 0) fs.rmSync(path.join(OUT, `${name}-${id}.jpg`));
  console.log(`${name}-${id}: ${wrong.length === 0 ? 'w porządku' : wrong.join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const cookies = await account(browser);
  let wrong = 0;
  for (const one of PICTURES.filter(({ name }) => !ONLY || ONLY.some((start) => name.includes(start)))) {
    for (const id of Object.keys(SIZES)) wrong += await picture(browser, cookies, one, id, one.sizes.includes(id) || LONG || Boolean(process.env.KEEP));
  }
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

if (require.main === module) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
module.exports = { account, pretend };
