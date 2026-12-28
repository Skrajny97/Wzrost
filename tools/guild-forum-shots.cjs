// Pictures of the guild's Forum (src/client/guild-forum.js; DECISIONS.md, „Forum
// gildii”) as the game shows it: the dot on the gród, the announcements of the Sala
// Narad with the way to their topics, the list, a guide with its answers, what the
// leader may do with a topic, the windows one writes in and the lines that stand where
// something is missing.
//
// All of it is real: on the local server the tool makes a guild with its people anew,
// and they write their topics and answers by the game's own addresses. Only the days
// are given afterwards, in the database. Their names are invented.
//
// Against a dev server (npm run dev) from the repo folder whose local D1 it uses, as
// tools/first-steps.cjs (SQLITE=<file>: that file of the database instead, faster):
//   NODE_PATH=$(npm root -g) node tools/guild-forum-shots.cjs [base URL] [folder] [--only topic,list] [--long] [--simple] [--lang en]
// --only: the pictures whose names have it. --long: the longest names and titles the
// game allows, and big numbers. --simple: in the simplified mode. Each picture is looked
// at in the other widths too, kept only with KEEP=1; what does not fit is listed, and
// then it ends with code 1.

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const flag = (name) => args.includes(name) && Boolean(args.splice(args.indexOf(name), 1));
const value = (name) => (args.includes(name) ? args.splice(args.indexOf(name), 2)[1] : null);
const [LONG, SIMPLE] = [flag('--long'), flag('--simple')];
const ONLY = value('--only')?.split(',') ?? null;
const ENGLISH = value('--lang') === 'en';
const BASE = args[0] ?? 'http://localhost:8787';
const OUT = args[1] ?? path.join(process.cwd(), 'guild-forum-shots');

// `tel`: the author's phone; 277: the narrowest a player wrote from.
const PHONE = { width: 384, height: 832, scale: 2.8125 };
const phone = (width, height = 832) => ({ ...PHONE, width, height });
const SIZES = { tel: PHONE, 277: phone(277, 600), 320: phone(320, 640), 360: phone(360), 430: phone(430), 768: { width: 768, height: 1024, scale: 2 }, 1366: { width: 1366, height: 768, scale: 2, desktop: true }, 1920: { width: 1920, height: 1080, scale: 2, desktop: true } };

// --- The guild and what it wrote ---------------------------------------------

const GUILD = { name: 'Strażnicy Grodu', tag: 'SG' };
const READER = 'Zbysława';
const DEPUTY = 'Witosława';
const PEOPLE = {
  Stanimir: { role: 'leader', classId: 'warrior', appearance: 'male', evolution: 'bastion' },
  [DEPUTY]: { role: 'deputy', classId: 'archer', appearance: 'female', evolution: 'master-hunter' },
  Stojgniew: { classId: 'shadow', appearance: 'male', evolution: 'necromancer' },
  Lubomira: { classId: 'mage', appearance: 'female', evolution: 'druid' },
  Domasław: { classId: 'mage', appearance: 'male', evolution: 'archmage' },
  Niegosława: { classId: 'shadow', appearance: 'female', evolution: 'kingslayer' },
  [READER]: { classId: 'cleric', appearance: 'female', evolution: 'high-priest' },
};
// So many days ago, at that hour of the player's clock.
const at = (days, hour, minute) => new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - days, hour, minute).getTime();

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

// The topics, each with the post that opens it and its answers: [who, when, words]. An
// announcement without a title is written on the guild's page.
const TOPICS = [
  { key: 'siege', kind: 'notice', title: 'Jutro nowe oblężenie', pinned: true, posts: [['Stanimir', at(1, 12, 5), 'Zaczynamy o północy. Wydajcie rozkaz już w pierwszej turze, wszyscy na Bramę.\n\nDajcie znać w odpowiedziach, kto może zajrzeć w nocy.'], ['Lubomira', at(1, 13, 40), 'Ja będę po pierwszej.'], ['Niegosława', at(1, 15, 12), 'Mogę wziąć turę o czwartej, i tak wstaję wcześnie.'], ['Domasław', at(1, 17, 55), 'W nocy nie dam rady, ale rozkaz wydam przed snem.'], ['Stojgniew', at(1, 23, 45), 'Zajrzę koło drugiej, jeśli nie zasnę.']] },
  { key: 'guide', kind: 'guide', title: 'Oblężenie krok po kroku', pinned: true, posts: [[DEPUTY, at(5, 20, 15), GUIDE], ['Stojgniew', at(5, 21, 2), 'Dzięki, w końcu wszystko w jednym miejscu. Dopiszesz jeszcze obronę?'], [DEPUTY, at(4, 10, 5), 'Dopiszę wieczorem. W skrócie: smoła zatrzymuje szturm, tarcze ostrzał, a naprawa podkop.'], [READER, at(1, 8, 31), 'Mój odcinek padł w nocy i rano nie miałam już rozkazu. Tak ma być?'], ['Stanimir', at(1, 8, 50), 'Tak, gdy odcinek padnie, trzeba wydać nowy rozkaz. Zaglądajcie zaraz po 8:00, bo wtedy zaczyna się nowa tura.']] },
  { key: 'gate', kind: 'talk', title: 'Kto idzie dziś za Bramę?', posts: [['Stojgniew', at(0, 0, 10), 'Brakuje nam Kleryka i jednej osoby do ataku. Ruszamy, jak tylko będzie komplet.'], ['Lubomira', at(0, 0, 21), 'Mogę iść, mam jeszcze trochę mikstur.']] },
  { key: 'wood', kind: 'guide', title: 'Skąd brać drewno i kamień', posts: [['Lubomira', at(2, 21, 30), 'Najwięcej drewna daje Tartak, a kamienia Kamieniołom. Rozbudujcie je w pierwszej kolejności.\n\nJeśli czegoś brakuje na już, poproście w Prośbach. Ktoś zwykle ma za dużo.'], ['Niegosława', at(2, 22, 4), 'Warto też zostawić kolejkę na noc, rano wszystko czeka gotowe.']] },
  { key: 'mage', kind: 'talk', title: 'Która ewolucja dla Maga?', posts: [['Domasław', at(1, 18, 4), 'Mam wybór między Druidem a Arcymagiem. Co polecacie, jeśli chodzę głównie sam?'], ['Lubomira', at(1, 18, 30), 'Druid. Leczy się w trakcie walki, więc dłużej wytrzymasz.'], ['Stojgniew', at(1, 19, 11), 'A na bossów w Leżu lepszy Arcymag.']] },
  { key: 'crest', kind: 'notice', title: 'Wybieramy nowy herb', closed: true, posts: [['Stanimir', at(9, 19, 0), 'Napiszcie, który znak Wam się podoba. Decydujemy w niedzielę.'], ['Niegosława', at(9, 19, 20), 'Jeleń, bo stoi na straży lasu.'], [DEPUTY, at(8, 9, 15), 'Też jestem za jeleniem.'], ['Stanimir', at(8, 19, 0), 'Zostaje jeleń. Dziękuję wszystkim za głosy.']] },
  { key: 'plain', kind: 'notice', title: null, posts: [['Stanimir', at(12, 10, 0), 'Witamy nowych w gildii! Zajrzyjcie do Prób, bo każda przybliża nas do skrzyni.']] },
];
const WRITTEN = {
  title: 'Skrzynia Gildii: co wkładać, co brać',
  text: `W skrzyni mieści się 50 przedmiotów, więc broń i zbroje wkładajcie tylko wtedy, gdy komuś się przydadzą. Materiały i mikstury nie zajmują miejsca, tych nigdy za dużo.

Bierzcie to, czego potrzebujecie teraz, a nie na zapas.`,
};

const sql = (command) => {
  if (!process.env.SQLITE) return void execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: ['ignore', 'ignore', 'pipe'] });
  const db = new (require('node:sqlite').DatabaseSync)(process.env.SQLITE);
  db.exec(`PRAGMA busy_timeout = 8000; PRAGMA foreign_keys = ON; ${command}`);
  db.close();
};

// A request of one of them, signed in by its cookie.
async function ask(cookie, method, url, body) {
  const response = await fetch(`${BASE}${url}`, { method, headers: { Origin: BASE, ...(cookie && { Cookie: cookie }), ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${JSON.stringify(data)}`);
  return { data, cookie: response.headers.get('Set-Cookie')?.split(';')[0] ?? null };
}

// The guild made anew: its people, who sign in with `cookies`, and `topics`, the
// numbers of its topics by their keys. The names an earlier run used are freed first.
async function guild() {
  const names = Object.keys(PEOPLE);
  const stamp = Date.now().toString(36);
  sql(`UPDATE characters SET name = 'Dawna ' || id, name_key = 'dawna ' || id WHERE name IN ('${names.join("', '")}') OR name LIKE '%wszechm%'; UPDATE guilds SET name = 'Dawny gród ' || id, name_key = 'dawny gród ' || id, tag = 'D' || (id % 1000) WHERE tag = '${GUILD.tag}'`);
  const cookies = {};
  for (const [index, name] of names.entries()) {
    const { classId, appearance, evolution } = PEOPLE[name];
    const [login, password] = [`forum${index}${stamp}`, 'pierwszekroki1'];
    await ask(null, 'POST', '/api/auth/register', { login, email: `${login}@insight.test`, password, adult: true });
    sql(`UPDATE users SET email_confirmed_at = 1, chat_rules_at = 1 WHERE login = '${login}'`);
    ({ cookie: cookies[name] } = await ask(null, 'POST', '/api/auth/login', { identifier: login, password }));
    await ask(cookies[name], 'POST', '/api/character', { name, classId, appearance });
    sql(`UPDATE characters SET level = ${147 - index * 6}, class_level = ${118 - index * 4}, evolution = '${evolution}', gold = 1384650, system_points = 340, tutorial = NULL, hp = 99999, resources = '{"wood":28410,"stone":19230,"iron-ore":8740}' WHERE name = '${name}'`);
  }
  const character = (name) => `(SELECT id FROM characters WHERE name = '${name}')`;
  await ask(cookies.Stanimir, 'POST', '/api/guild/found', GUILD);
  const others = names.filter((name) => name !== 'Stanimir');
  sql(`UPDATE guild_members SET joined_at = 1 WHERE character_id = ${character('Stanimir')}; ${others.map((name) => `INSERT INTO guild_members (character_id, guild_id, role, joined_at) SELECT ${character(name)}, id, '${PEOPLE[name].role ?? 'member'}', 1 FROM guilds WHERE tag = '${GUILD.tag}'`).join('; ')}`);

  // Every post in the order of its day, as the list goes by the newest.
  const topics = {};
  const posts = TOPICS.flatMap(({ posts: all, ...topic }) => all.map(([who, when, text], index) => ({ topic, who, when, text, opens: index === 0 }))).sort((one, other) => one.when - other.when);
  // What the reader has read, and when: all of it but what came later.
  const lastLook = at(1, 23, 0);
  let looked = false;
  const look = async () => {
    looked = true;
    await ask(cookies[READER], 'GET', '/api/guild/forum');
    for (const id of Object.values(topics)) await ask(cookies[READER], 'GET', `/api/guild/forum/topic?id=${id}`);
  };
  for (const { topic, who, when, text, opens } of posts) {
    if (!looked && when > lastLook) await look();
    if (!opens) await ask(cookies[who], 'POST', '/api/guild/forum/posts', { topic: topics[topic.key], text });
    else if (topic.title) topics[topic.key] = (await ask(cookies[who], 'POST', '/api/guild/forum/topics', { kind: topic.kind, title: topic.title, text })).data.id;
    else {
      await ask(cookies[who], 'POST', '/api/chat', { channel: 'notice', text });
      topics[topic.key] = (await ask(cookies[who], 'GET', '/api/guild/forum')).data.topics[0].id;
    }
    sql(`UPDATE chat_messages SET created_at = ${when} WHERE id = (SELECT MAX(id) FROM chat_messages)`);
  }
  sql('UPDATE guild_topics SET created_at = (SELECT created_at FROM chat_messages WHERE id = first_id), last_at = (SELECT created_at FROM chat_messages WHERE id = last_id)');
  for (const topic of [...TOPICS].reverse()) {
    if (topic.pinned) await ask(cookies[DEPUTY], 'POST', '/api/guild/forum/topics/pin', { topic: topics[topic.key] });
    if (topic.closed) await ask(cookies.Stanimir, 'POST', '/api/guild/forum/topics/close', { topic: topics[topic.key] });
  }
  if (LONG) {
    sql(`UPDATE characters SET name = substr(name || 'wszechmocnawszechmocna', 1, 20), name_key = lower(substr(name || 'wszechmocnawszechmocna', 1, 20)) WHERE name IN ('${names.join("', '")}');
      UPDATE guild_topics SET answers = answers + 1234, title = substr(title || ', czyli wszystko o tym, co i kiedy robimy razem w najbliższych tygodniach', 1, 80) WHERE title IS NOT NULL AND guild_id = (SELECT id FROM guilds WHERE tag = '${GUILD.tag}')`);
  }
  if (ENGLISH) sql(`UPDATE users SET language = 'en' WHERE login LIKE 'forum_${stamp}'`);
  if (SIMPLE) for (const cookie of [cookies[READER], cookies[DEPUTY]]) await ask(cookie, 'POST', '/api/character/simple', { on: true });
  // The reader's marks as they are now, put back before each picture.
  const db = process.env.SQLITE && new (require('node:sqlite').DatabaseSync)(process.env.SQLITE);
  const id = db?.prepare("SELECT character_id AS id FROM guild_members WHERE role = 'member' AND guild_id = (SELECT id FROM guilds WHERE tag = ?) AND character_id = (SELECT MAX(character_id) FROM guild_members)").get(GUILD.tag)?.id;
  const marks = db && { seen: db.prepare('SELECT forum_seen FROM guild_members WHERE character_id = ?').get(id).forum_seen, reads: db.prepare('SELECT topic_id, post_id FROM guild_topic_reads WHERE character_id = ?').all(id) };
  db?.close();
  const reset = () => marks && sql(`UPDATE guild_members SET forum_seen = ${marks.seen} WHERE character_id = ${id}; DELETE FROM guild_topic_reads WHERE character_id = ${id}; ${marks.reads.map((one) => `INSERT INTO guild_topic_reads VALUES (${id}, ${one.topic_id}, ${one.post_id})`).join('; ')}`);
  return { cookies, topics, reset };
}

// --- The pictures ------------------------------------------------------------

const FORUM = '#/gildia/forum';
const write = async (page) => {
  await page.click('.thread-add');
  await page.click('.thread-form .segmented-option >> nth=1');
  await page.fill('#thread-title', WRITTEN.title);
  await page.fill('#thread-words', WRITTEN.text);
  await page.evaluate(() => document.activeElement.blur());
};
const menu = (index, words) => async (page) => {
  await page.locator('.thread-more').nth(index).click();
  if (words) await page.click(`dialog[open] button:text-is("${words}")`);
};
// `sizes`: those kept. `whole`: the page as long as it is, where one would scroll it.
// `who`: who looks, the reader if nobody else; `before`: SQL run first, undone by `after`.
const PICTURES = ({ topics }) => {
  const mine = `(SELECT user_id FROM characters WHERE name LIKE '${READER}%')`;
  return [
    { name: '1-grod', hash: '#/gildia', ready: '.place-board canvas[data-painted]', sizes: ['tel'] },
    { name: '1-sala-narad', hash: '#/gildia/guild', ready: '.guild-forum-way', sizes: ['tel', '1366'] },
    { name: '1-sala-narad-lider', hash: '#/gildia/guild', ready: '.guild-forum-way', sizes: ['tel'], who: 'Stanimir', whole: true, act: (page) => page.evaluate(() => (document.querySelector('.guild-notices details').open = true)) },
    { name: '2-lista', hash: FORUM, ready: '.thread-topic', sizes: ['tel', '1366', '1920'], whole: true },
    { name: '2-lista-poradniki', hash: FORUM, ready: '.thread-topic', sizes: [], act: async (page) => (await page.click('.guild-forum-kinds .segmented-option >> nth=2'), page.waitForTimeout(500)) },
    { name: '2-lista-pusta', hash: FORUM, ready: '.thread-topics .muted', sizes: ['tel'], before: 'UPDATE guild_topics SET hidden_at = 77 WHERE hidden_at IS NULL', after: 'UPDATE guild_topics SET hidden_at = NULL WHERE hidden_at = 77' },
    { name: '3-poradnik', hash: `${FORUM}/${topics.guide}`, ready: '.thread-post', sizes: ['tel', '1366'], whole: true },
    { name: '3-ogloszenie', hash: `${FORUM}/${topics.siege}`, ready: '.thread-new', sizes: ['tel', '1366'], whole: true },
    { name: '3-zamkniety', hash: `${FORUM}/${topics.crest}`, ready: '.thread-note', sizes: ['tel'], whole: true },
    { name: '3-wyciszony', hash: `${FORUM}/${topics.wood}`, ready: '.thread-note', sizes: [], before: `UPDATE users SET chat_muted_until = ${Date.now() + 86400000} WHERE id = ${mine}`, after: `UPDATE users SET chat_muted_until = NULL WHERE id = ${mine}` },
    { name: '3-usuniete', hash: `${FORUM}/${topics.mage}`, ready: '.thread-post--gone', sizes: ['tel'], who: DEPUTY, whole: true, before: `UPDATE chat_messages SET hidden_at = 77, deleted_at = 77 WHERE id IN (SELECT first_id FROM guild_topics WHERE id = ${topics.mage} UNION SELECT last_id FROM guild_topics WHERE id = ${topics.mage})`, after: 'UPDATE chat_messages SET hidden_at = NULL, deleted_at = NULL WHERE hidden_at = 77' },
    { name: '4-zglos', hash: `${FORUM}/${topics.guide}`, ready: '.guild-forum-report', sizes: ['tel'], act: (page) => page.locator('.guild-forum-report').nth(1).click() },
    { name: '4-lider', hash: `${FORUM}/${topics.guide}`, ready: '.thread-post', sizes: ['tel', '1366'], who: 'Stanimir', act: menu(0) },
    { name: '4-moderator', hash: `${FORUM}/${topics.guide}`, ready: '.thread-post', sizes: [], act: menu(0), before: `UPDATE users SET chat_moderator = 1 WHERE id = ${mine}`, after: `UPDATE users SET chat_moderator = 0 WHERE id = ${mine}` },
    { name: '4-usun-temat', hash: `${FORUM}/${topics.guide}`, ready: '.thread-post', sizes: ['tel'], who: DEPUTY, act: menu(0, ENGLISH ? 'Remove topic' : 'Usuń temat') },
    { name: '5-nowy-temat', hash: FORUM, ready: '.thread-add', sizes: ['tel', '1366'], who: DEPUTY, act: write },
    { name: '5-edycja', hash: `${FORUM}/${topics.guide}`, ready: '.thread-post', sizes: ['tel'], who: DEPUTY, act: menu(0, ENGLISH ? 'Edit' : 'Edytuj') },
    { name: '5-zasady', hash: FORUM, ready: '.thread-add', sizes: ['tel'], act: (page) => page.click('.thread-add'), before: `UPDATE users SET chat_rules_at = NULL WHERE id = ${mine}`, after: `UPDATE users SET chat_rules_at = 1 WHERE id = ${mine}` },
  ];
};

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

async function picture(browser, made, { name, hash, ready, who = READER, act = null, whole = false, before = null, after = null }, id, kept) {
  const { width, height, scale, desktop = false } = SIZES[id];
  const [cookie, session] = made.cookies[who].split(/=(.*)/s);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: !desktop, hasTouch: !desktop, locale: ENGLISH ? 'en-GB' : 'pl-PL', timezoneId: 'Europe/Warsaw', serviceWorkers: 'block' });
  await context.addCookies([{ name: cookie, value: session, domain: new URL(BASE).hostname, path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  await context.addInitScript((lang) => {
    localStorage.setItem('insight.motion', 'off');
    localStorage.setItem('insight.language', lang);
    localStorage.setItem('insight.english', 'on');
  }, ENGLISH ? 'en' : 'pl');
  const page = await context.newPage();
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  made.reset();
  if (before) sql(before);
  let wrong;
  try {
    await page.goto(`${BASE}/${hash}`);
    await page.waitForSelector(ready);
    // Not in the pictures: the chat's one-time hint on the account's name, and on a
    // whole page the tabs of the phone's edges, which stand in the middle of its screen.
    await page.evaluate((hidden) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(`.chat-account-hint${hidden ? ', .edge-tabs' : ''} { display: none !important; }`);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }, whole && !desktop);
    await page.waitForLoadState('networkidle');
    for (let left = 5; left > 0 && (await page.locator('dialog[open]').count()) > 0; left -= 1) await page.evaluate(() => document.querySelector('dialog[open]')?.close());
    if (act) await act(page);
    await page.waitForTimeout(400);
    if (whole) {
      const tall = await page.evaluate(() => document.documentElement.scrollHeight);
      if (tall > height) await page.setViewportSize({ width, height: tall });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
    }
    wrong = [...errors, ...(await page.evaluate(audit))];
    if (kept || wrong.length > 0) await page.screenshot({ path: path.join(OUT, `${name}-${id}.jpg`), type: 'jpeg', quality: 88 });
  } finally {
    if (after) sql(after);
  }
  console.log(`${name}-${id}: ${wrong.length === 0 ? 'w porządku' : wrong.join('; ')}`);
  await context.close();
  return wrong.length;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const made = await guild();
  const browser = await chromium.launch();
  let wrong = 0;
  for (const one of PICTURES(made).filter(({ name }) => !ONLY || ONLY.some((start) => name.includes(start)))) {
    for (const id of Object.keys(SIZES)) wrong += await picture(browser, made, one, id, one.sizes.includes(id) || Boolean(process.env.KEEP));
  }
  await browser.close();
  process.exitCode = wrong > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
