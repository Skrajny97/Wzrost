// The game's screens on many screen sizes (the author, 5.11.2026: „robić
// solidnie gui adaptation na przyszlosc na rozne rozdzielczości”): phones
// from 320 to 430 px wide, a tablet and computers, with a character of big
// numbers (level 146, almost a million gold, six-digit camp resources), a
// long name, a build under way in the camp, orders on the Stół rozbiórki's queue and a guild of its own
// with a long name (its fifteen other members each building, for the
// shortcut to help on the Walka screen), a Drużyna it founded with two busy
// members of the longest names (their lines in the Drużyna and in the
// Walka's box „Z drużyną”, one of them too far by its class level for its
// copy to go), and a companion hired in the Kwatery, on its short card there
// and on its own page (1287 B: its numbers, its equipment in every slot of
// the character's but the Rdzeń, its skills, its weapon's card with the way
// to the Zaklinaczka), its items in the Zaklinaczka's and the Kuźnia's
// lists with „Nosi {name}” (1.12.2026), with amulets of big numbers
// in the bag for its amulet's slot and the comparison (one worn by the
// companion), a sword at +10 with three of the
// Zaklinaczka's stars, an item of the longest name with a gem in it and
// gems by the hundred thousand for Jubilerstwo's „Oprawianie” and its "Z
// plecaka" (20.11.2026) and „Towarzysze” with the items the companion
// wears (1.12.2026), the Osada's residents at several standings of the
// relation (one at the top in seven digits), the camp's two decorations
// („Ozdoby Obozu”, one turned off) and the winter look earned (its switch
// in the Ustawienia), on an account with the longest login and gold in
// billions in its Skrzynia Konta (its sheet "Wyjmij złoto" with all of it, and
// with too much typed), and above it in the Ranking postaci and the Punkty
// Sławy a member of its guild with all a row can hold (the longest name and
// title, the moderator's mark, the guild's tag, a World Boss's title), it
// and the Drużyna's member who plays now among the Znajomi's Propozycje
// Systemu (1455, 3.12.2026), and on
// the Walka's Postrach Krainy tab the World Boss of its band with HP in ten
// digits, the best ten of the week and last week's chest to open (the dot
// on its option of the Walka's switch), and an attack on it with the fight
// in the arena (the cards' HP lines inside their cards). The bag
// is checked with its six tabs, on its Zioła and Spiżarnia (herbs, dishes,
// fish and crops by the thousand), and in "Zaznacz do sprzedaży" too, with
// an item marked; then the card of its item of the longest name, with
// "Wystaw na Targowisku", and the Targowisko's price sheet it opens. On the
// Targowisko every page of its four squares opens with its sheets, on them a
// necklace with the frame of who of the companions can wear it, one waiting
// with the longest line („od 250. poziomu klasy i od 300. poziomu postaci
// albo klasy”). On each screen,
// on the tabs TABS opens and in the sheets SHEETS opens over a screen (the
// Ustawienia and "Zgłoś błąd", with a screenshot picked too; on the Wieże's
// board the Wieża Przymierzy's switch and the next floor's sheet on a
// phone, its panel on a computer; where the Gildia is a board, GUILD_BOARD,
// the Skrzynia Sławy and the window of its crest over it, the Oblężenie's order sheet and a clash's
// playback, a machine's donation sheet, and the defence at the Sala Narad,
// ?siege=defend, with the champions' sheet; the guild's sieges real ones,
// tools/siege-scene.cjs), it looks for a
// page wider than the screen (a sheet that scrolls sideways), text out of
// its frame and elements past the right edge, and lists text cut with "…"
// for a look. In a ranking's row a character's name has to show whole, or
// cut with "…" only where it alone is wider than its cell. Before the game,
// the screens around it: the login and the new
// account's forms, the choice of a character on an account with two of them,
// long-named, and the creation of a new one.
// Run against a dev server (npm run dev) from the repo folder whose local D1
// the server uses, as tools/first-steps.cjs:
//   NODE_PATH=$(npm root -g) node tools/layout-check.cjs http://localhost:8787 [folder for screenshots] [--lang pl|en] [--only <words>] [--simple] [--sizes 390,1366] [--screens '#/walka,#/najazdy'] [--view alternative] [--look old] [--sweep phones,computers]
// Where BROTHERHOODS is on (npm run dev -- --var BROTHERHOODS:on) also the
// Świat, the Teren Bractw grown to its full (tools/glade-scene.mjs) with its
// windows, and its Łowisko.
// --only: the game's screens whose address has one of these words
// (bractwa,swiat), and none of those before the game.
// Exit code 1 when a screen has a problem; the "…" cuts never fail it.
// --simple: the same screens in the simplified mode, its "Szczegóły" unfolded;
// --sizes: only the screens of these widths;
// --screens: only these screens and those under them;
// --part 3/8: every eighth of the screens from the third on, so that several computers
// share a whole sweep (.github/workflows/layout-check.yml); those before the game go with
// the first part;
// --view alternative: the Eksploracja in its long view (explore-compact.js);
// --look old: the look of the whole camp the character wears (data/cosmetics.json,
// campStyle), with „Stary Obóz” the old boards of the Obóz, the Osada and the gród, and
// with --look old-future those with the old Obóz przyszłości;
// --sweep phones,notches,tablets,computers: the page loaded once for each of
// these, and every place looked at there in all the sizes and scalings a player
// may have (tools/layout-sizes.cjs): folding phones and phones on their side, the
// phone's larger letters, a notch and a home bar, a computer's browser zoomed.
// Looked at closer too (tools/layout-look.cjs: words cut or out of their frames,
// squashed pictures, controls under a bar), and on more screens (MORE). Each
// finding once for a place, with the settings it shows in. The animations are
// still, so it takes a tenth of the time of as many runs.
// --servers: in place of all these the ones only a game of two servers has
// (DECISIONS.md, „Wybór serwera i strona dwóch serwerów”): the choice of the
// server, „Nowa postać” with the server's line, its row in the Ustawienia, the
// window with both and the question before the first crossing, the comments of
// both under a change with the sheet of one from the other server, the hidden
// ones in the Ustawienia czatu and the Panel autora. It starts both servers by
// itself, so it needs no address, and a folder gets a picture of every place.
// --lang (Polish by default): the browser's language, so the accounts and
// the page take it where the game offers English (src/client/i18n.js); the
// names of tabs and sheets it looks for are then their English
// (data/en/strings.json) where they have it. In English it also lists, for a
// look, the Polish words left on the screens around the game, in the
// Ustawienia and on the screens already translated (TRANSLATED; the names of
// the characters and the guild aside).
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { keeperSql } = require('./keeper-scene.cjs');
const { rivalsSql, siegeSql } = require('./siege-scene.cjs');
const { lookCloser } = require('./layout-look.cjs');
const SWEEPS = require('./layout-sizes.cjs');

// What a failed step says in one line: its first one, and of a tap that did not come
// off what stood in its way, which Playwright tells further down.
const reasonOf = (error) => {
  const [first, ...rest] = error.message.split('\n').map((line) => line.replace(/\u001b\[\d+m/g, '').trim());
  const why = rest.findLast((line) => /intercepts pointer events|outside of the viewport|not stable|not visible|not enabled/.test(line));
  return why ? `${first} ${why.replace(/^- /, '').slice(0, 200)}` : first;
};

const args = process.argv.slice(2);
const langAt = args.indexOf('--lang');
const LANG = langAt >= 0 ? args.splice(langAt, 2)[1] : 'pl';
if (!['pl', 'en'].includes(LANG)) throw new Error(`Nieznany język: ${LANG}. Wybierz pl albo en.`);
const LOCALE = { pl: 'pl-PL', en: 'en-US' }[LANG];
const onlyAt = args.indexOf('--only');
const WORDS = onlyAt >= 0 ? args.splice(onlyAt, 2)[1].split(',') : null;
const ENGLISH = LANG === 'en' ? JSON.parse(fs.readFileSync(path.join(__dirname, '../data/en/strings.json'), 'utf8')) : {};
// The Polish texts that read otherwise in English: one of them on an English page
// has been left out of t(), Polish letters or not (27.12.2026: „Ranga”).
const inEnglish = new Set(Object.values(ENGLISH));
const UNSAID = Object.keys(ENGLISH).filter((polish) => ENGLISH[polish] && polish.length > 2 && !polish.includes('{') && !inEnglish.has(polish));
// A text of the page as it shows in the language checked.
const said = (polish) => ENGLISH[polish] || polish;
// A pocket of the bag on the Postać tab (1878 A): a button with a picture
// and a count, named by its label ("Zioła: 12").
const pocket = (polish) => ({ name: said(polish), tap: `.bag-pocket[aria-label^="${said(polish)}:"]` });
const simpleAt = args.indexOf('--simple');
const SIMPLE = simpleAt >= 0 && args.splice(simpleAt, 1).length > 0;
const sizesAt = args.indexOf('--sizes');
const WIDTHS = sizesAt >= 0 ? args.splice(sizesAt, 2)[1].split(',').map(Number) : null;
const screensAt = args.indexOf('--screens');
const ONLY = screensAt >= 0 ? args.splice(screensAt, 2)[1].split(',') : null;
const partAt = args.indexOf('--part');
const PART = partAt >= 0 ? args.splice(partAt, 2)[1].split('/').map(Number) : null;
if (PART && !(PART[0] >= 1 && PART[0] <= PART[1])) throw new Error('Część podaje się jako np. 3/8.');
const serversAt = args.indexOf('--servers');
const BOTH = serversAt >= 0 && args.splice(serversAt, 1).length > 0;
const sweepAt = args.indexOf('--sweep');
const SWEEP = sweepAt >= 0 ? args.splice(sweepAt, 2)[1].split(',') : null;
const unknown = SWEEP?.find((kind) => !SWEEPS[kind]);
if (unknown) throw new Error(`Nie ma takich ekranów: ${unknown}. Są: ${Object.keys(SWEEPS).join(', ')}.`);
// The sweep's computers with a scroll bar beside the page, as on Windows: it takes
// 15 px of the width, and Playwright hides it.
const LAUNCH = SWEEP ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {};
const viewAt = args.indexOf('--view');
const VIEW = viewAt >= 0 ? args.splice(viewAt, 2)[1] : 'basic';
const lookAt = args.indexOf('--look');
const LOOK = lookAt >= 0 ? `camp-style-${args.splice(lookAt, 2)[1]}` : null;
// Without an address where both servers start here, only the folder.
const BASE = BOTH ? null : (args[0] ?? 'http://localhost:8787');
const OUT = args[BOTH ? 0 : 1] ?? null;
// The local D1 of the folder it runs from, as tools/first-steps.cjs. The game's
// server and another check beside this one write to it too, so what found it
// busy is written again after a while.
function sql(command) {
  for (let tries = 8; ; tries -= 1) {
    try {
      return execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--command', command], { stdio: 'pipe' });
    } catch (error) {
      if (tries === 1 || !`${error.stdout}${error.stderr}`.includes('SQLITE_BUSY')) throw error;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
    }
  }
}

const SIZES = SWEEP
  ? SWEEP.map((kind) => SWEEPS[kind])
  : [
      { name: 'telefon 320', width: 320, height: 568, mobile: true },
      { name: 'telefon 360', width: 360, height: 780, mobile: true },
      { name: 'telefon 375', width: 375, height: 667, mobile: true },
      { name: 'telefon 390', width: 390, height: 844, mobile: true },
      { name: 'telefon 414', width: 414, height: 896, mobile: true },
      { name: 'telefon 430', width: 430, height: 932, mobile: true },
      { name: 'tablet 768', width: 768, height: 1024, mobile: true },
      { name: 'tablet 800', width: 800, height: 1280, mobile: true },
      { name: 'tablet 834', width: 834, height: 1194, mobile: true },
      { name: 'tablet 1024 na boku', width: 1024, height: 768, mobile: true },
      { name: 'komputer 1366', width: 1366, height: 768, mobile: false },
      { name: 'komputer 1920', width: 1920, height: 1080, mobile: false },
    ].filter((size) => !WIDTHS || WIDTHS.includes(size.width));
const SCREENS = [
  '#/postac',
  '#/postac/statystyki',
  '#/postac/umiejetnosci',
  '#/postac/ewolucja',
  // The Walka's board of squares (1778 A).
  '#/walki',
  '#/walka',
  '#/walka/windfalls',
  '#/walka/windfalls/windfalls-edge',
  '#/postrach',
  '#/kultywacja',
  '#/portale',
  '#/wieze',
  '#/postac/rdzen',
  '#/profesje',
  // The Awatar's page, opened by its square (#375).
  '#/profesje/awatar',
  '#/profesje/rzemieslnictwo',
  '#/profesje/jubilerstwo',
  // A queue of orders in the Profesje (3197): one that stands, with orders of
  // the longest names, and the steps of a new order.
  '#/profesje/kolejka/postac',
  '#/profesje/kolejka/awatar',
  '#/profesje/kolejka/postac/nowe',
  '#/profesje/kolejka/postac/alchemia',
  '#/profesje/kolejka/postac/oprawianie',
  '#/profesje/kolejka/postac/rzemioslo',
  '#/profesje/kolejka/postac/kultywacja',
  '#/oboz',
  '#/oboz/craft-table',
  '#/oboz/anvil',
  '#/oboz/scrap-bench',
  '#/oboz/quarters',
  '#/oboz/skrzynia-konta',
  '#/osada',
  '#/osada/board',
  '#/osada/board/orders',
  '#/osada/board/wanted',
  '#/osada/enchanter',
  '#/osada/forge',
  '#/osada/tannery',
  '#/osada/tavern',
  '#/osada/tavern/companions',
  '#/osada/trial-hall',
  '#/osada/trial-hall/trials',
  '#/labirynt',
  // The Arena's board of squares and the pages behind them (#386).
  '#/osada/arena',
  '#/osada/arena/fights',
  '#/osada/arena/teams',
  '#/osada/arena/cards',
  '#/osada/arena/table',
  // The Salon Gier's board of squares and the pages behind them (#354).
  '#/osada/casino',
  '#/osada/casino/lottery',
  '#/osada/casino/wheel',
  '#/osada/casino/bandit',
  '#/osada/casino/cards',
  '#/osada/casino/cards/play',
  '#/osada/casino/cards/packs',
  '#/osada/casino/cards/deck',
  // The Pustelnik's hut on squares and the pages behind them (#548).
  '#/osada/hermitage',
  '#/osada/hermitage/growth',
  '#/osada/hermitage/growth/scroll',
  '#/osada/hermitage/growth/evolution',
  '#/osada/hermitage/time',
  '#/osada/hermitage/time/points',
  '#/osada/hermitage/time/chamber',
  '#/osada/hermitage/time/quality',
  '#/osada/hermitage/time/level',
  '#/osada/herbalist',
  '#/osada/herbalist/cards',
  // The Targowisko's start on its four squares and the pages behind them
  // (market-screens.js, 22.12.2026).
  '#/osada/market',
  '#/osada/market/buy',
  '#/osada/market/auctions',
  '#/osada/market/better',
  '#/osada/market/items',
  '#/osada/market/items/amulet',
  '#/osada/market/goods/herb',
  '#/osada/market/find',
  '#/osada/market/sell',
  '#/osada/market/mine',
  '#/osada/market/merchants',
  '#/osada/market/cards',
  '#/spolecznosc',
  // The Znajomi by their address, whatever part the Społeczność opens on,
  // with the Propozycje Systemu under „Zaproś postać” (1455).
  '#/spolecznosc/znajomi',
  '#/spolecznosc/przymierze',
  '#/spolecznosc/ranking',
  '#/spolecznosc/slawa',
  '#/czat',
  '#/gildia',
  // The Sala Narad's first page (guild-hall.js), then its Członkowie (#448).
  '#/gildia/hall',
  '#/gildia/members',
  // Its ranks (guild-ranks.js) where GUILD_PEOPLE is on, elsewhere the gród.
  '#/gildia/ranks',
  '#/gildia/guild',
  '#/gildia/chronicle',
  '#/gildia/seat',
  '#/gildia/shrine',
  '#/gildia/siege',
  '#/gildia/expedition',
  '#/gildia/beast',
  // The Tablica's first page where NOTICE_TILES is on, elsewhere the gród.
  '#/gildia/notice',
  '#/gildia/trials',
  '#/gildia/requests',
  '#/gildia/exchange',
  '#/gildia/chest',
  '#/gildia/stall',
  '#/gildia/war',
  // Podbój's Ziemie Niczyje, the Namiot Wojenny's third part (CONQUEST, on
  // in npm run dev).
  '#/gildia/conquest',
  '#/sklep',
  // The Sklep Systemu's outfits, with the epic skin of the class before the
  // others where EPIC_SKINS has it (npm run dev -- --var EPIC_SKINS:test).
  '#/sklep/skorki',
  // The Sklep Systemu's last tab, its Rozszerzenia (1635, 10.12.2026).
  '#/sklep/rozszerzenia',
  '#/encyklopedia',
  '#/encyklopedia/cards',
  '#/faq',
  // "Co nowego?" (3169): the bigger changes, every entry with a long
  // address, and one change with its votes, answer and comments.
  '#/co-nowego',
  '#/co-nowego/wszystkie',
  '#/co-nowego/900000',
  '#/dziennik',
];
// With `--sweep` also those the ones above resemble: each profession and each of
// the camp's buildings, the shop's other parts, the Wgląd.
const MORE = [
  '#/postac/ewolucja/drzewko',
  ...['zielarstwo', 'alchemia', 'gornictwo', 'rybolowstwo', 'rolnictwo', 'gotowanie', 'kolejka/postac/gotowanie'].map((one) => `#/profesje/${one}`),
  ...['sawmill', 'quarry', 'mine', 'midas-lake', 'campfire', 'loot-shed'].map((one) => `#/oboz/${one}`),
  ...['stable', 'tavern/food', 'trial-hall/labyrinth'].map((one) => `#/osada/${one}`),
  '#/wymiana',
  ...['limitowane', 'przecenione', 'ramki', 'tla', 'aury', 'slady', 'wierzchowiec', 'chowance', 'oboz', 'punkty', 'wglad'].map((one) => `#/sklep/${one}`),
  ...['', '/zapowiedzi', '/glosowania'].map((one) => `#/wglad${one}`),
  ...['items', 'materials'].map((one) => `#/encyklopedia/${one}`),
  '#/dziennik/system',
  '#/samouczki',
];
// The screens already in English (data/en/scope.json, stages 2 to 4 of
// the English beta: all of them now): in English the check lists the
// Polish words left on them, as on the screens before the game.
const TRANSLATED = new Set([
  '#/postac',
  '#/postac/statystyki',
  '#/postac/umiejetnosci',
  '#/postac/ewolucja',
  '#/walki',
  '#/walka',
  '#/walka/windfalls',
  '#/walka/windfalls/windfalls-edge',
  '#/postrach',
  '#/kultywacja',
  '#/portale',
  '#/wieze',
  '#/postac/rdzen',
  '#/profesje',
  '#/profesje/awatar',
  '#/profesje/rzemieslnictwo',
  '#/profesje/jubilerstwo',
  '#/profesje/kolejka/postac',
  '#/profesje/kolejka/awatar',
  '#/profesje/kolejka/postac/nowe',
  '#/profesje/kolejka/postac/alchemia',
  '#/profesje/kolejka/postac/oprawianie',
  '#/profesje/kolejka/postac/rzemioslo',
  '#/profesje/kolejka/postac/kultywacja',
  '#/oboz',
  '#/oboz/craft-table',
  '#/oboz/anvil',
  '#/oboz/scrap-bench',
  '#/oboz/quarters',
  '#/oboz/skrzynia-konta',
  '#/osada',
  '#/osada/board',
  '#/osada/board/orders',
  '#/osada/board/wanted',
  '#/osada/enchanter',
  '#/osada/forge',
  '#/osada/tannery',
  '#/osada/tavern',
  '#/osada/tavern/companions',
  '#/osada/trial-hall',
  '#/osada/trial-hall/trials',
  '#/labirynt',
  // The Arena's board of squares and the pages behind them (#386).
  '#/osada/arena',
  '#/osada/arena/fights',
  '#/osada/arena/teams',
  '#/osada/arena/cards',
  '#/osada/arena/table',
  // The Salon Gier's board of squares and the pages behind them (#354).
  '#/osada/casino',
  '#/osada/casino/lottery',
  '#/osada/casino/wheel',
  '#/osada/casino/bandit',
  '#/osada/casino/cards',
  '#/osada/casino/cards/play',
  '#/osada/casino/cards/packs',
  '#/osada/casino/cards/deck',
  // The Pustelnik's hut on squares and the pages behind them (#548).
  '#/osada/hermitage',
  '#/osada/hermitage/growth',
  '#/osada/hermitage/growth/scroll',
  '#/osada/hermitage/growth/evolution',
  '#/osada/hermitage/time',
  '#/osada/hermitage/time/points',
  '#/osada/hermitage/time/chamber',
  '#/osada/hermitage/time/quality',
  '#/osada/hermitage/time/level',
  '#/osada/herbalist',
  '#/osada/herbalist/cards',
  // The Targowisko's start on its four squares and the pages behind them
  // (market-screens.js, 22.12.2026).
  '#/osada/market',
  '#/osada/market/buy',
  '#/osada/market/auctions',
  '#/osada/market/better',
  '#/osada/market/items',
  '#/osada/market/items/amulet',
  '#/osada/market/goods/herb',
  '#/osada/market/find',
  '#/osada/market/sell',
  '#/osada/market/mine',
  '#/osada/market/merchants',
  '#/osada/market/cards',
  '#/spolecznosc',
  // The Znajomi by their address, whatever part the Społeczność opens on,
  // with the Propozycje Systemu under „Zaproś postać” (1455).
  '#/spolecznosc/znajomi',
  '#/spolecznosc/przymierze',
  '#/spolecznosc/ranking',
  '#/spolecznosc/slawa',
  '#/czat',
  '#/gildia',
  // The Sala Narad's first page (guild-hall.js), then its Członkowie (#448).
  '#/gildia/hall',
  '#/gildia/members',
  '#/gildia/ranks',
  '#/gildia/guild',
  '#/gildia/chronicle',
  '#/gildia/seat',
  '#/gildia/shrine',
  '#/gildia/siege',
  '#/gildia/expedition',
  '#/gildia/beast',
  '#/gildia/notice',
  '#/gildia/trials',
  '#/gildia/requests',
  '#/gildia/exchange',
  '#/gildia/chest',
  '#/gildia/stall',
  '#/gildia/war',
  // Podbój's Ziemie Niczyje, the Namiot Wojenny's third part (CONQUEST, on
  // in npm run dev).
  '#/gildia/conquest',
  '#/sklep',
  '#/sklep/skorki',
  // The Sklep Systemu's last tab, its Rozszerzenia (1635, 10.12.2026).
  '#/sklep/rozszerzenia',
  '#/encyklopedia',
  '#/encyklopedia/cards',
  '#/faq',
  // "Co nowego?" (3169): the bigger changes, every entry with a long
  // address, and one change with its votes, answer and comments.
  '#/co-nowego',
  '#/co-nowego/wszystkie',
  '#/co-nowego/900000',
  '#/dziennik',
]);
// Tabs opened on a screen after its first look, by the start of their
// names: the Stół rozbiórki's queue, with "Usuń z kolejki" by each order,
// the Tablica zleceń's Poszukiwani and the Ranking's guilds.
// The Ranking's guilds tab is named in data/guilds.json (fame.tabs), so its
// English comes from data/en/guilds.json, not from strings.json.
const GUILDS = JSON.parse(fs.readFileSync(path.join(__dirname, `../data/${LANG === 'en' ? 'en/' : ''}guilds.json`), 'utf8'));
const GUILDS_TAB = GUILDS.fame.texts.tabs.guilds;
// The Ranking członków of the Gildia tab (guild-ranking.js, 897 A): its
// "Wpłaty" from the start, the line of the donations of before under all.
const MEMBERS = GUILDS.members;
// Folds opened on a screen after its tabs, all at once.
// The Encyklopedia's "Karty" (where CARDS is on), every land's cards.
// The league of the Wojna (996): its trios, the evenings' results and the
// fights, and "Jak to działa?", all opened.
// The Statystyki's stats, each with what it gives now (the side stats'
// lines too, 1218).
const FOLDS = {
  '#/postac/statystyki': '.stat-main[aria-expanded="false"]',
  // „Ozdoby Obozu” under the camp's board (camp-decorations.js).
  '#/oboz': '.camp-decor details:not([open]) > summary',
  '#/encyklopedia/cards': 'details.encyclopedia-fold:not([open]) > summary',
  // The level with the place under it, and an Awatar's work (folding-row.js, 3788).
  '#/profesje/rzemieslnictwo': '.folding-row:not([open]) > summary',
  '#/profesje/jubilerstwo': '.folding-row:not([open]) > summary',
  '#/gildia/war': '.war details:not([open]) > summary',
  // Who of the guild gave an order this turn and the siege's rules.
  '#/gildia/siege': '.siege details:not([open]) > summary',
};
// The Arena's week's table (#386, its page #/osada/arena/table): on it the
// switch to the cards' table (card-arena.js, 900 A, where CARDS is on),
// named in data/settlement.json and found by its mark, given the time the
// Karty take to come from the server the first time. The Arena drużynowa's
// table (team-arena.js, #233, where TEAM_ARENA is on: npm run dev) the same
// way, first on the switch. Their own pages, as the duels', are screens of
// their own (SCREENS).
const ARENA = JSON.parse(fs.readFileSync(path.join(__dirname, `../data/${LANG === 'en' ? 'en/' : ''}settlement.json`), 'utf8')).arena;
const TEAM_TABS = [{ name: `${ARENA.texts.tabTable} › ${ARENA.teams.texts.board}`, tap: '[data-guide="arena-board-teams"]', wait: 1500 }];
const TABS = {
  // The Stół rozbiórki in pockets and tiles (28.12.2026): its materials being
  // marked and one of them marked, with how many pieces of it in the bar at the
  // bottom; the items, and „Rozbierz kilka” with one marked; the queue, the
  // parts, and the exchange of the camp's resources; then its materials again,
  // for SHEETS.
  '#/oboz/craft-table': [
    { name: said('Przerób zaznaczone'), tap: '[data-craft="pick"]', wait: 800 },
    { name: `${said('Przerób zaznaczone')} › zaznaczony`, tap: '.craft-mark-grid .salvage-pick' },
    { name: said('Anuluj'), tap: '.mark-bar-buttons .button--world' },
    pocket('Przedmioty'),
    { name: said('Rozbierz kilka'), tap: '[data-craft="pick"]', wait: 800 },
    { name: `${said('Rozbierz kilka')} › zaznaczony`, tap: '.salvage-grid .salvage-pick:not([aria-disabled])' },
    pocket('Kolejka'),
    pocket('Części'),
    pocket('Wymiana'),
    pocket('Materiały'),
  ],
  '#/sklep/skorki': [{ name: `${said('Skórki')} › ${said('Płatne')}`, tap: '[data-part="paid"]', wait: 1500 }],
  // The Skrzynia Konta in pockets and tiles (28.12.2026): its items beside the
  // Plecak, with "Włóż zaznaczone" on the bag's items and the bar at the
  // bottom; the pocket of the cards; that of the materials, by the million; and
  // that of the Spiżarnia, its Potrawy apart from the Składniki, with the
  // character's own to mark and one marked, which the bar names, left again for
  // the card SHEETS opens.
  '#/oboz/skrzynia-konta': [
    { name: `${said('Przedmioty')} › ${said('Włóż zaznaczone')}`, tap: '[data-chest-put="pick"]', wait: 800 },
    pocket('Karty'),
    pocket('Materiały'),
    pocket('Spiżarnia'),
    { name: `${said('Spiżarnia')} › ${said('Włóż zaznaczone')}`, tap: '[data-chest-put="pick"]', wait: 800 },
    { name: `${said('Spiżarnia')} › zaznaczona`, tap: '.chest-pane .salvage-pick' },
    { name: `${said('Spiżarnia')} › ${said('Anuluj')}`, tap: '.mark-bar-buttons .button--world' },
  ],
  // The Skrzynia Gildii in the same look (28.12.2026), full, with what waits for the
  // character, for all and for the member of the longest name: "Weź zaznaczone" with
  // one of its items marked; the pocket of the materials, by the million; and that of
  // the Spiżarnia, with the character's own to mark, left again for the sheets SHEETS
  // opens.
  '#/gildia/chest': [
    { name: `${said('Przedmioty')} › ${said('Weź zaznaczone')}`, tap: '[data-stash-take="pick"]', wait: 800 },
    { name: `${said('Przedmioty')} › zaznaczony`, tap: '.chest-pane .salvage-pick' },
    { name: `${said('Przedmioty')} › ${said('Anuluj')}`, tap: '.mark-bar-buttons .button--world' },
    pocket('Materiały'),
    pocket('Spiżarnia'),
    { name: `${said('Spiżarnia')} › ${said('Włóż zaznaczone')}`, tap: '[data-stash-put="pick"]', wait: 800 },
    { name: `${said('Spiżarnia')} › zaznaczona`, tap: '.chest-pane .salvage-pick' },
    { name: `${said('Spiżarnia')} › ${said('Anuluj')}`, tap: '.mark-bar-buttons .button--world' },
  ],
  // The Garbarnia's Sprzedaj, with a stack open under the tiles, and Przeszyj,
  // Wszebor's Przeszywanie materiału (#258); Jagna's Kup and Sprzedaj the same.
  '#/osada/tannery': [
    { name: `${said('Kup')} › ${said('Ile sztuk')}`, tap: '[data-shop="tannery"] [data-shop-pick]', wait: 900 },
    { name: said('Sprzedaj'), tap: '[data-guide="tannery-tab-sell"]', wait: 800 },
    { name: `${said('Sprzedaj')} › ${said('Ile sztuk')}`, tap: '[data-shop="tannery-sell"] [data-shop-pick]', wait: 900 },
    { name: said('Przeszyj'), tap: '[data-guide="tannery-tab-stitch"]', wait: 800 },
  ],
  '#/osada/herbalist': [
    { name: `${said('Kup')} › ${said('Ile sztuk')}`, tap: '[data-shop="herbalist"] [data-shop-pick]', wait: 900 },
    { name: said('Sprzedaj'), tap: '[data-guide="herbalist-tab-sell"]', wait: 800 },
    { name: `${said('Sprzedaj')} › ${said('Ile sztuk')}`, tap: '[data-shop="herbalist-sell"] [data-shop-pick]', wait: 900 },
  ],
  '#/osada/arena/table': [
    TEAM_TABS[0],
    { name: `${ARENA.texts.tabTable} › ${ARENA.cards.texts.boardCards}`, tap: '[data-guide="arena-board-cards"]', wait: 1500 },
  ],
  // "Poziom Profesji" with its list of professions (975 B), then the guilds.
  '#/spolecznosc/ranking': [said('Poziom Profesji'), { name: GUILDS_TAB, tap: '[data-part="guilds"]', wait: 900 }],
  // The Czat's Gildia tab, with its pinned message under the tabs (1.12.2026).
  '#/czat': [{ name: said('Gildia'), tap: '.chat-tab[data-channel="guild"]', wait: 1500 }],
  // The Ranking członków on the Gildia's part, which the board (GUILD_BOARD)
  // has at #/gildia/guild and the tabs at #/gildia too.
  '#/gildia/guild': [MEMBERS.views.donations, MEMBERS.periods.all],
  // The Oblężenie Grodu's defence (guild-siege.js, where GUILD_BOARD is on),
  // then its attack again, for the sheets.
  '#/gildia/siege': [
    { name: 'Nasza obrona', tap: '.siege-sides [data-side="defend"]' },
    { name: 'Nasz atak', tap: '.siege-sides [data-side="attack"]' },
  ],
  // The Kowadło's "Sortuj:" at its fifth order, Ulepszenie, and the bag in
  // "Zaznacz do sprzedaży" with an item marked and the bar at the bottom
  // (19.11.2026; their words in data/buildings.json).
  '#/oboz/anvil': [{ name: 'Sortuj › Ulepszenie', tap: '.anvil-items .bag-sort .segmented-option:nth-child(5)' }],
  // The Skup złomu's counter at level 10, every part on it as a tile, and
  // its first part opened under the tiles: the slider of how many and "Kup
  // za" the gold they take (#351, 16.12.2026).
  '#/oboz/scrap-bench': [{ name: said('Ile części'), tap: '[data-shop-pick]', wait: 900 }],
  // Every other shop as tiles too (#429, shop-tiles.js), its first good
  // opened under them: the Kuźnia's scrolls ("Kup wszystkie" over the
  // slider of how many and "Kup za" the gold they take, #330), Jagna's
  // herbs, and the Kram of the Gildia; Wszebor's materials with his tabs
  // above. The Targowisko's necklaces with those far from the character's
  // level too, the offer SHEETS opens among them.
  '#/osada/forge': [{ name: 'Zwoje ochronne', tap: '[data-guide="forge-scrolls"] [data-shop-pick]', wait: 900 }],
  '#/osada/market/items/amulet': [{ name: said('Wszystkie'), tap: '[data-chip="all"]', wait: 900 }],
  '#/gildia/stall': [{ name: 'Kram', tap: '[data-shop="stall"] [data-shop-pick]', wait: 900 }],
  // The bag's Zioła and Spiżarnia pockets (24.11.2026; pockets named by
  // their labels since 1878 A, 0.7.81), then "Zaznacz do sprzedaży", left
  // again for the items, whose cards SHEETS opens.
  '#/postac': [
    pocket('Zioła'),
    pocket('Spiżarnia'),
    { name: 'Zaznacz do sprzedaży', tap: '[data-guide="bag-pick"]' },
    { name: 'Zaznacz do sprzedaży › zaznaczony', tap: '.bag--sale .salvage-pick:not(.salvage-pick--favorite)' },
    { name: 'Zaznacz do sprzedaży › Anuluj', tap: '.mark-bar-buttons .button--world' },
    pocket('Przedmioty'),
  ],
  // The Rzemiosło's parts under their row of pictures (part-row.js, 3788).
  '#/profesje/rzemieslnictwo': [said('Zwoje'), { name: said('Wymiana części'), tap: '[data-part="exchange"]' }, said('Przechowalnia')],
  // Jubilerstwo's steps, shown one by one (#457, 18.12.2026): the first
  // place of an item, then its first known item; then the box of the
  // character's level off, for the slider of the jewellery's level (#321,
  // 13.12.2026); its Przechowalnia, with „Gotowe przedmioty trafiają:” at
  // „Do plecaka” and the line under it (30.11.2026), its Przemiana, then
  // „Oprawianie”: the figure and „Z plecaka” under it (20.11.2026), last, for
  // its sheet.
  '#/profesje/jubilerstwo': [
    { name: said('Miejsce przedmiotu'), tap: '.craft-steps .craft-step-tile' },
    { name: said('Przedmiot'), tap: '.craft-steps .craft-item-pick[data-pattern]' },
    { name: said('Poziom biżuterii'), tap: '#jewel-top-level' },
    said('Przechowalnia'),
    { name: `${said('Przechowalnia')} › ${said('Do plecaka')}`, tap: '#storage-title ~ .worker-picker .segmented-option:last-child', wait: 1000 },
    said('Przemiana'),
    said('Oprawianie'),
  ],
  // The Wieże's board (tower-board.js): the Wieża Przymierzy's switch and
  // back. On a computer the next floor's panel stands beside the board from
  // the start; a phone has it in a sheet, in SHEETS.
  '#/wieze': [
    { name: 'Wieża Przymierzy', tap: '.tower-board-switch [data-part="party"]' },
    { name: 'Wieża Solo', tap: '.tower-board-switch [data-part="solo"]' },
  ],
  // The Portale's map (portal-board.js): on a computer the panel of the
  // Portal Drewna beside the map, its next stage the 100th (a step's
  // `desktop`; a phone's is its sheet, in SHEETS).
  '#/portale': [{ name: 'Portal Drewna', tap: '.portal-board-place[data-portal="wood"]', desktop: true }],
};
// Sheets opened over a screen after its tabs, each from the one before (a
// tap on `tap`, a picture given to the file field `pick`, or `value` typed
// into the field `fill`), looked at
// alone once `ready` shows in it, and closed at the end with "Zamknij". The
// Ustawienia from the gear in the top bar, found by its class as the
// narrator finds it (on a computer the bar is laid out otherwise), with
// "Pomijaj objaśnienia narratora" and the line under it; "Zgłoś błąd" from
// them; and the same with a picture picked in "Dołącz zrzut ekranu", which
// the page makes smaller on a canvas and shows on it, "Usuń zrzut" under it.
// „Jak to działa?” of a page (how.js), its rules on parchment, is one step: RULES.
const RULES = { name: said('Jak to działa?'), anew: true, tap: '.how-button', script: true, ready: '.how-list', words: true };
const SHEETS = {
  // The sheet of the first item of „Z plecaka” in „Oprawianie” (the tab
  // TABS opens, 20.11.2026): the item of the longest name, with a gem in it;
  // then of the first item the companion hired below wears, under
  // „Towarzysze” (1.12.2026).
  '#/profesje/jubilerstwo': [
    { name: 'Oprawianie › z plecaka', tap: '.set-bag .item-list > li:first-child > .set-bag-row', ready: '.set-chosen', words: true },
    { name: 'Oprawianie › towarzysz', anew: true, tap: '.set-companion-list > li:first-child .set-companion-slots > .slot:first-child', ready: '.set-chosen', words: true },
  ],
  // The Zaklinaczka's lists of the zaklęcie afiksu and the zaklęcie żywiołu
  // (1.12.2026): the items the hired companion wears among the character's,
  // each with „Nosi {name}” where the character's worn ones have
  // „Założony”.
  '#/osada/enchanter': [
    { name: 'Zaklnij afiks', tap: '[data-guide="enchanter-services"] > button.button:first-of-type', ready: '.item-list:has(.chip)', words: true },
    { name: 'Zaklnij żywioł', anew: true, tap: '[data-guide="enchanter-services"] > button.button:last-of-type', ready: '.item-list:has(.chip)', words: true },
  ],
  // The Losowanie jakości (HERMIT_QUALITY, on in npm run dev; 1.01.2027): the
  // items to pick from, those the hired companion wears among them; the first one
  // that has a quality, with its price; the choice a draw leaves, and the page
  // after it, free for the next size.
  '#/osada/hermitage/time/quality': [
    { name: 'wybór przedmiotu', tap: '.glass-spot--left', script: true, ready: '.quality-picks', words: true },
    { name: 'przedmiot', tap: '#sheet .quality-pick:not(.chamber-bag-off) .slot', script: true, within: '.quality-panel', ready: '.quality-draw', words: true },
    { name: 'wynik', tap: '.quality-draw', script: true, within: '.quality-panel', ready: '.quality-keep', timeout: 15000, words: true },
    { name: 'wybrana', tap: '.quality-keep', script: true, within: '.quality-panel', ready: '.quality-draw' },
  ],
  // The Obniżanie poziomu (1.01.2027): the bag's items, those one of the account's weaker
  // characters could have so apart from the rest; the first of them with its price; whom it
  // is for; and the question with all its numbers, left without a yes, so that the item is
  // there for the next size.
  '#/osada/hermitage/time/level': [
    { name: 'wybór przedmiotu', tap: '.glass-spot--left', script: true, ready: '.quality-picks', words: true },
    { name: 'przedmiot', tap: '#sheet .quality-pick:not(.chamber-bag-off) .slot', script: true, within: '.level-panel', ready: '.quality-draw', words: true },
    { name: 'dla kogo', tap: '.glass-who', script: true, ready: '.level-people', words: true },
    { name: 'pytanie', anew: true, tap: '.level-panel .quality-draw', script: true, ready: '.level-lines', words: true },
  ],
  // The Koło Fortuny (wheel.js; 2.01.2027), its longest pool kept for the day below: the great
  // prize with the two buttons of the horseshoes, what only they buy, their own window and the
  // rules on parchment. Nothing is taken, so the pool is there for the next size.
  '#/osada/casino/wheel': [
    { name: 'świetna nagroda', tap: '.wheel-prize--great', script: true, ready: '.wheel-window', words: true },
    { name: 'materiał boski', anew: true, tap: '.wheel-row--halves .wheel-prize:last-child', script: true, ready: '.wheel-window', words: true },
    { name: 'podkowy', anew: true, tap: '.wheel-shoes', script: true, ready: '.sheet-title', words: true },
    { name: 'Jak to działa?', anew: true, tap: '.wheel-day .how-button', script: true, ready: '.how-list', words: true },
  ],
  // The Kuźnia's list of the raise of rarity, with the companion's items
  // (1.12.2026); its scrolls in TABS. Then the list of the raise of an
  // item's level (28.12.2026) and its first item: the numbers before and
  // after, and the price.
  '#/osada/forge': [
    { name: 'Przekucie na wyższą rzadkość', tap: '[data-guide="forge-raise"] .button', ready: '.item-list:has(.chip)', words: true },
    { name: 'Przekucie na wyższy poziom', anew: true, tap: '[data-guide="forge-level"] .button', ready: '.item-list', words: true },
    { name: 'Przekucie na wyższy poziom › przedmiot', tap: '#sheet .item-list > li:first-child .item-row', ready: '.forge-lines', words: true },
  ],
  // The window of the relation with a resident (resident-relation.js,
  // 25.12.2026): with Jagna, everything the standing gives and the next one
  // adds with its reward.
  '#/osada/herbalist': [{ name: 'relacja', tap: '.resident-relation', ready: '.relation-parts', words: true }],
  // The longest rules of the Osada, the Profesje and the players' pages (2.01.2027).
  '#/osada/stable': [RULES],
  '#/osada/casino/bandit': [RULES],
  '#/osada/casino/cards': [RULES],
  '#/profesje/gotowanie': [RULES],
  '#/spolecznosc/przymierze': [RULES],
  '#/encyklopedia': [RULES],
  // A good's card in the Sklep Systemu (28.12.2026): one sold until some day, an epic
  // skin's, whose part TABS opens last, a look of the camp and the longer queue.
  '#/sklep': [{ name: 'karta przedmiotu', tap: '.shop-goods .shop-good', script: true, ready: '.shop-items--one > li', words: true }, RULES],
  '#/sklep/skorki': [{ name: 'karta skórki', tap: '.shop-goods .shop-good', script: true, ready: '.shop-items--one > li', words: true }],
  '#/sklep/oboz': [{ name: 'wygląd Obozu', tap: '.shop-goods > li:last-child .shop-good', script: true, ready: '.shop-items--one > li', words: true }],
  '#/sklep/rozszerzenia': [{ name: 'rozszerzenie', tap: '.shop-goods > li:last-child .shop-good', script: true, ready: '.shop-items--one > li', words: true }],
  // Wszebor's sheet of the Przeszywanie materiału (#259, 11.12.2026): the
  // first stack of the Przeszyj tab, which TABS opens last, with its count
  // to pick (the stack left on the Materiały tab above, 987 epic pieces).
  '#/osada/tannery': [{ name: 'Przeszywanie materiału', tap: '[data-guide="tannery-stitch"] li:first-child [data-shop-pick]', script: true, ready: '.craft-pieces', words: true }],
  // The Obóz on a phone's bar below (29.12.2026): the row in the Ustawienia with both
  // numbers of shortcuts, the six tabs, one with the build's time, and the circles under the
  // second number;
  // then the tent again, for the screens that follow.
  '#/oboz': [
    { name: 'Układ menu', phone: true, tap: '.topbar .settings-button', ready: '.status-row--menu' },
    { name: 'Alternatywny', phone: true, tap: '.status-row--menu .segmented-option:last-child', ready: '.status-row--menu .segmented-option:last-child[aria-pressed="true"]', words: true },
    { name: 'sześć zakładek', phone: true, within: '#nav-main', tap: '#sheet .sheet-close', ready: '.nav-item[data-tab="oboz"]', words: true },
    { name: 'drugi numerek', phone: true, within: '.shortcut-fold:not([hidden])', tap: '.topbar .shortcut-holder:nth-last-child(2) .shortcut-button', ready: '.shortcut-circle:last-child' },
    { name: 'skrót pod drugim numerkiem', phone: true, tap: '.topbar .shortcut-fold:not([hidden]) .shortcut-circle:last-child', ready: '.shortcut-places', words: true },
    { name: 'Podstawowy', phone: true, anew: true, tap: '.topbar .settings-button', ready: '.status-row--menu' },
    { name: 'z powrotem', phone: true, tap: '.status-row--menu .segmented-option:first-child', ready: '.status-row--menu .segmented-option:first-child[aria-pressed="true"]' },
  ],
  // "Wyjmij złoto" in the Skrzynia Konta (19.11.2026): the chest's gold in
  // billions, all of it with "Wszystko" (the button's longest words), then
  // more than there is typed, with the line that says so. Then the card of a
  // good of the chest (28.12.2026): what it gives, how many lie there and how
  // many to take out.
  '#/oboz/craft-table': [{ name: 'karta materiału', tap: '.craft-body .bag-grid .slot', script: true, ready: '.craft-pieces', words: true }],
  '#/oboz/skrzynia-konta': [
    { name: 'Wyjmij złoto', tap: '[data-chest-gold="take"]', ready: '.chest-gold-field', words: true },
    { name: 'Wszystko', tap: '#sheet .chest-gold-quick--all', ready: '.chest-gold-field' },
    { name: 'za dużo', fill: '#chest-gold-amount', value: '99999999999', ready: '.chest-gold-warn:not([hidden])', words: true },
    { name: 'karta towaru', anew: true, tap: '.chest-pane .bag-grid .slot', script: true, ready: '.thing-facts li', words: true },
  ],
  // The Skrzynia Gildii (28.12.2026), at the pocket TABS leaves: a good's card, with who
  // left it; "Włóż" of one's own, with how many and for whom, the member of the longest
  // name among them; its last moves and rules; then an item's card, compared with what
  // the character and the companion wear, and the bag's, with why it does not go in.
  '#/gildia/chest': [
    { name: 'karta towaru', tap: '.chest-pane.card .bag-grid .slot', script: true, ready: '.thing-facts li', words: true },
    { name: said('Włóż'), anew: true, tap: '.chest-pane.bag--pack .bag-grid .slot', script: true, ready: '.guild-stash-picker', words: true },
    { name: 'ostatnie ruchy', anew: true, tap: '.notice-way >> nth=0', script: true, ready: '.guild-stash-log', words: true },
    { name: said('Jak to działa?'), anew: true, tap: '.notice-way >> nth=1', script: true, ready: '.how-list', words: true },
    { name: said('Przedmioty'), anew: true, within: '.guild-stash', tap: pocket('Przedmioty').tap, script: true, ready: '.chest-pane' },
    { name: 'karta przedmiotu', tap: '.chest-pane.card .bag-grid .slot', script: true, ready: '.guild-stash-sheet-note', words: true },
    { name: 'karta z plecaka', anew: true, tap: '.chest-pane.bag--pack .bag-grid .slot', script: true, ready: '.sheet-actions', words: true },
  ],
  // The sheet Tygodnie from the week's line on the Walka screen (weeks.js),
  // its whole year left as the player left it.
  '#/walka': [{ name: 'Tygodnie', tap: '.week-line', ready: '.week-card--now', words: true }],
  // The Bestiariusz of the whole first land, from its row on the land's
  // screen, every creature met (#342: each one's weak points, Odporność na
  // magię and Atak żywiołem, the longest rows).
  '#/walka/windfalls': [{ name: 'Bestiariusz', tap: '.danger-link, [data-square="creatures"] >> nth=0', ready: '.danger-list', words: true }],
  // The sheet of the Wieża Solo's next floor on a phone (a step's `phone`;
  // a computer has its panel, opened in TABS): a champion's with its guard,
  // the most on its plate and in its sheet.
  '#/wieze': [{ name: 'piętro 125', tap: '.tower-board-floor--next .tower-board-plate', ready: '.tower-board-sheet .tower-board-enter', words: true, phone: true }, RULES],
  // The sheet of the Portal Drewna on the Portale's map on a phone (a step's
  // `phone`; a computer has its panel, opened in TABS): its next stage with
  // a few at one tap, the companions and its sweep.
  '#/portale': [{ name: 'Portal Drewna', tap: '.portal-board-place[data-portal="wood"]', ready: '.portal-board-sheet .portal-fight', words: true, phone: true }, RULES],
  // The rules of the Kultywacja, of the Labirynt, of the Rdzeń and of the Arena's cards, with
  // the longest sentences; over the Labirynt's board also what its pieces are, which a phone has
  // in a window of its own (labyrinth.js, rulesSheet).
  '#/kultywacja': [RULES],
  '#/labirynt': [{ name: said('Zasady'), tap: '.lab-dock-button:last-child', script: true, ready: '.how-list', words: true }, RULES],
  '#/postac/rdzen': [RULES],
  '#/osada/arena/cards': [RULES],
  // An attack on the World Boss on its tab of the Walka (Postrach Krainy,
  // 24.11.2026) with its fight played in the arena, the boss's HP of ten
  // digits on its card. The button under a short phone's bars is tapped as
  // a script would (`script`), and the fight is given the time the server
  // takes for it.
  '#/postrach': [RULES, { name: 'walka', anew: true, tap: '.world-boss-attack', script: true, ready: '.arena', timeout: 30000, words: true }],
  // The Gildia tab's pinned message whole (the tab TABS opens, 1.12.2026);
  // on a computer the side column's chat stands beside the Czat's screen.
  // Then, that sheet closed, the Ustawienia czatu from the gear by the
  // Czat's title, with every option of the chat, the hidden characters'
  // list the last (#355, #356). Then "Do oferty" behind the pouch in the
  // Wymiana (offer-window.js, 29.12.2026): the item of the longest name
  // marked, on its plate in the bar, and its card from there; the pocket of
  // the materials, a stack's card with how many pieces to show, and both
  // marked, back in the window. In a sweep of a computer's sizes the window
  // closes with the side column, and its later steps are left (`when`).
  '#/czat': [
    { name: 'przypięta wiadomość', tap: '.chat-pin-open', script: true, ready: '.chat-pin-by', words: true },
    { name: 'Ustawienia czatu', anew: true, tap: '.chat-settings-button', script: true, ready: '.chat-settings .chat-settings-list', words: true },
    { name: said('Wymiana'), anew: true, within: '#screen', tap: '#screen .chat-tab[data-channel="trade"]', script: true, ready: '.chat-attach:not(.chat-link-add, [hidden])' },
    { name: said('Do oferty'), tap: '#screen .chat-attach:not(.chat-link-add)', script: true, ready: '.chat-offer .bag-grid .slot', words: true },
    ...[
      { name: 'zaznaczony', tap: '#sheet .bag-grid .slot', script: true, ready: '.mark-name .name-button', words: true },
      { name: 'karta przedmiotu', tap: '#sheet .mark-name .name-button', ready: '.item-properties', words: true },
      { name: said('Wróć do listy'), tap: '#sheet .sheet-actions .button:last-child', ready: '.chat-offer' },
      { name: said('Materiały'), tap: `#sheet ${pocket('Materiały').tap}`, script: true, ready: '.bag-pocket[aria-pressed="true"]:not(:first-child)', words: true },
      { name: 'karta materiału', tap: '#sheet .bag-grid .slot', script: true, ready: '.thing-facts li', words: true },
      { name: 'oba zaznaczone', tap: '#sheet .sheet-actions .button--system', ready: '.mark-name + .mark-name', words: true },
    ].map((step) => ({ ...step, when: '#sheet[open]' })),
  ],
  // A card of the starter deck in the Encyklopedia's "Karty": its sheet.
  '#/encyklopedia/cards': [{ name: 'karta', tap: '[data-guide="encyclopedia-card"]', ready: '.encyclopedia-card-sheet', words: true }],
  // The Targowisko's sheets (22.12.2026): its rules; the necklace of the
  // longest name and price with the frame of who of the companions can wear
  // it (market.js wearersFrame), and the filters; a herb by the piece from
  // several sellers, and what sells of it only as a whole; the sale of an item
  // and of a herb; what one's own offer brought, the bids, the history and
  // the places; the merchant's goods and who he is.
  '#/osada/market': [
    RULES,
    { name: 'relacja', anew: true, tap: '.resident-relation', ready: '.relation-parts', words: true },
  ],
  '#/osada/market/auctions': [
    { name: 'przedmiot', tap: '[data-row^="offer:"]:has-text("350")', script: true, ready: '#market-bid', words: true },
    { name: 'towar', anew: true, tap: '[data-row^="offer:"]:has-text("×")', script: true, ready: '#market-bid', words: true },
    { name: 'Rzadkość', anew: true, tap: '[data-chip="rarity"]', ready: '.mk-options', words: true },
  ],
  '#/osada/market/items': [
    { name: 'Tier', tap: '[data-chip="tier"]', ready: '.mk-options', words: true },
    { name: 'Rzadkość', anew: true, tap: '[data-chip="rarity"]', ready: '.mk-options', words: true },
  ],
  '#/osada/market/items/amulet': [
    { name: 'oferta', tap: '[data-row^="offer:"]:has-text("350")', ready: '.item-title', words: true, script: true },
    { name: 'wszystkie liczby', tap: '#sheet details > summary', script: true, ready: 'details[open]', words: true },
    { name: 'Filtry', anew: true, tap: '[data-chip="filters"]', ready: '.mk-filters', words: true },
  ],
  // By its tiles' numbers: 123 456 pieces at 8 zł, 98 765 whole at 887,5 zł for
  // one, and 98 765 by an auction from 125 zł.
  '#/osada/market/goods/herb': [
    { name: 'na sztuki', tap: '[data-offer]:has-text("123")', script: true, ready: '#market-pieces', words: true },
    { name: 'sztuki', fill: '#market-pieces', value: '98765', ready: '#market-pieces', words: true },
    { name: 'w całości', anew: true, tap: '[data-offer]:has-text("887")', script: true, ready: '[data-market="buy"]', words: true },
    { name: 'licytacja', anew: true, tap: '[data-offer]:has-text("125")', script: true, ready: '#market-bid', words: true },
  ],
  '#/osada/market/sell': [
    { name: 'przedmiot', tap: '[data-sell-pick^="item:"]', script: true, ready: '#market-price', words: true },
    { name: 'licytacja', tap: '#sheet [data-way="auction"]', ready: '#market-buy-now', words: true },
    { name: 'zioło', anew: true, tap: '[data-sell-pick^="herb:"]', script: true, ready: '#market-count', words: true },
    { name: 'na sztuki', tap: '#sheet [data-way="pieces"]', ready: '#market-count', words: true },
    { name: 'cena', fill: '#market-price', value: '98765', ready: '#market-price', words: true },
    { name: 'taniej za całość', tap: '[data-sell-fold="whole"]', ready: '#market-whole', words: true },
  ],
  '#/osada/market/mine': [
    { name: 'własna oferta', tap: '[data-row^="mine:"]', script: true, ready: '.item-title', words: true },
    { name: 'Licytuję', anew: true, tap: '[data-square="bids"]', ready: '.sheet-title', words: true },
    { name: 'Historia', anew: true, tap: '[data-square="history"]', ready: '.mk-rows', words: true },
    { name: 'Miejsca', anew: true, tap: '[data-square="places"]', ready: '.sheet-title', words: true },
  ],
  '#/osada/market/merchants': [
    { name: 'towar Gościwita', tap: '[data-stall]', script: true, ready: '.shop-price', words: true },
    { name: 'O nim', anew: true, tap: '[data-market="about"]', ready: '.sheet-title', words: true },
  ],
  // "Parametry dodatkowe" (with the side stats, 1218).
  // Applying to a Gildia (guild-apply.js): a guild's card from the Ranking, whose
  // "Gildie" TABS opens last; whom the guild takes, and the words to report.
  '#/spolecznosc/ranking': [{ name: 'karta gildii', tap: 'button.ranking-guild', script: true, ready: '.apply-head .crest--big', words: true }],
  // The Laboratorium (guild-seat.js): another technology open under the pockets, by a tap
  // on the page itself (`within`), then the bonuses of all of them and the rules.
  '#/gildia/seat': [
    { name: 'Werbunek', within: '#screen', tap: '.seat-pocket:last-child', ready: '.seat-pocket:last-child[aria-selected="true"]' },
    { name: 'premie', tap: '.notice-way >> nth=0', script: true, ready: '.seat-bonuses', words: true },
    { name: 'Jak to działa?', anew: true, tap: '.notice-way:last-child', script: true, ready: '.how-list', words: true },
  ],
  // The Kącina (guild-shrine.js): the god with the longest bonus looked at.
  '#/gildia/shrine': [{ name: 'trzeci bóg', within: '#screen', tap: '.shrine-god:last-child', ready: '.shrine-god:last-child[aria-selected="true"]' }],
  // The Plac Wymiany (guild-exchange.js): an offer's window, its own one's, the closed
  // ones, then the window of a new offer, first on the resources, then on the dishes
  // wanted, whose names are the longest.
  '#/gildia/exchange': [
    { name: 'cudza oferta', tap: '.exchange-note:not(.exchange-note--own) .order-open >> nth=0', script: true, ready: '.exchange-stage', words: true },
    { name: 'Twoja oferta', anew: true, tap: '.exchange-note--own .order-open', script: true, ready: '.exchange-stage', words: true },
    { name: 'Zakończone oferty', anew: true, tap: '.notice-way >> nth=0', script: true, ready: '.exchange-closed', words: true },
    { name: 'Wystaw ofertę', anew: true, tap: '.guild-offer-post', script: true, ready: '.exchange-good', words: true },
    { name: 'Potrawy', tap: '.exchange-new-side >> nth=1', ready: '.exchange-new-side:nth-of-type(2)[aria-pressed="true"]', words: true },
    { name: 'Potrawy', tap: '.exchange-pockets > .bag-pocket:last-child', ready: '.exchange-pockets > .bag-pocket:last-child[aria-pressed="true"]', words: true },
  ],
  '#/gildia/members': [
    { name: 'Kto może się zgłosić', tap: '[data-apply="settings"]', ready: '.apply-settings', words: true },
    { name: 'Zgłoś słowa', anew: true, tap: '.apply-report', ready: '.button--danger', words: true },
  ],
  '#/postac/statystyki': [
    { name: 'Parametry dodatkowe', tap: '.combat-extra', ready: `h2.sheet-title:text-is("${said('Parametry dodatkowe')}")`, words: true },
    // "Rozdaj ręcznie" with the points typed in beside each stat (20.11.2026),
    // or "Rozdaj suwakami" where STATS_BY_HAND is on (stat-points.js).
    // Not in the simplified mode, which gives the points itself.
    { name: 'Rozdaj ręcznie', byHand: true, anew: true, tap: '.stat-actions > .button:nth-child(2)', ready: '.manual-list > .manual-stat:first-child .manual-input, .sheet--points > .sheet-body > .points-list > .points-stat:first-child .points-input', words: true },
  ],
  // The entry with the long address, unfolded on the page itself (`within`),
  // with no window over it.
  '#/co-nowego/wszystkie': [{ name: 'długi adres', within: '#screen', tap: '.news-small > summary >> nth=0', ready: '.news-small[open] .news-link' }],
  // The card of the bag's first item, the newest, of the longest name, with
  // "Wystaw na Targowisku" by "Sprzedaj" (27.11.2026), and the sheet it goes
  // up from; the Ustawienia after them, that sheet closed; the
  // Osiągnięcia last, with their rewards waiting for "Odbierz" and
  // "Odbierz wszystkie (N)" over the list (3.12.2026).
  '#/postac': [
    { name: 'karta przedmiotu', tap: '.bag .bag-grid > li:first-child .slot--bag', ready: `button:text-is("${said('Wystaw na Targowisku')}")`, words: true },
    { name: 'Wystaw na Targowisku', tap: `#sheet button:text-is("${said('Wystaw na Targowisku')}")`, ready: '#market-price', words: true },
    { name: 'Ustawienia', anew: true, tap: '.topbar .settings-button', ready: `h2.sheet-title:text-is("${said('Ustawienia')}")`, words: true },
    { name: 'Zgłoś błąd', tap: `#sheet button:text-is("${said('Zgłoś błąd')}")`, ready: `h2.sheet-title:text-is("${said('Zgłoś błąd')}")`, words: true },
    { name: 'zrzut ekranu', pick: '#sheet input[type="file"]', ready: '.bug-shot-preview' },
    // The circles under the number in the top bar, and the places for one of them (29.12 and
    // 31.12.2026).
    { name: 'numerek ze skrótami', anew: true, within: '.shortcut-fold:not([hidden])', tap: '.topbar .shortcut-holder:not([hidden]) .shortcut-button >> nth=0', ready: '.shortcut-circle:last-child' },
    { name: 'Nowy skrót', tap: '.topbar .shortcut-fold:not([hidden]) .shortcut-circle:first-child', ready: '.shortcut-places', words: true },
    // The groups on their squares, then the goals of a few of them (0.8.114).
    { name: 'Osiągnięcia', anew: true, tap: '.character-achievements', ready: '.achievements-claim-all', words: true },
    ...['home', 'lands', 'social'].flatMap((group) => [
      { name: `Osiągnięcia: ${group}`, tap: `#sheet [data-guide="achievements-door-${group}"]`, ready: '.achievements-back', words: true },
      { name: 'Osiągnięcia: powrót', tap: '#sheet .achievements-back', ready: '.achievement-doors' },
    ]),
    // What of the Materiały lies elsewhere, over the pocket's own: on the
    // Stół rozbiórki and in the Skrzynia Konta, both in big numbers
    // (23.12.2026). On the page itself, that sheet closed.
    { name: 'Materiały gdzie indziej', within: '#screen', anew: true, tap: pocket('Materiały').tap, ready: '.bag-elsewhere .way-row:nth-child(2)', words: true },
  ],
};

// The Polish words on the screen, or in the sheet `frame`, for a look at
// what is left to translate: each text with a Polish letter, but the names
// the check gave (`names`), and each that is word for word one of the game's
// Polish texts (`polish`).
function polishWords({ frame, names, polish }) {
  const known = new Set(polish);
  const root = frame ? document.querySelector(frame) : document.body;
  const found = new Set();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element || element.closest('[hidden], [aria-hidden="true"]') || getComputedStyle(element).display === 'none') continue;
    let text = node.textContent.trim();
    for (const name of names) text = text.replaceAll(name, '');
    if (/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/.test(text) || known.has(node.textContent.trim().replace(/\s+/g, ' '))) found.add(node.textContent.trim().slice(0, 60));
  }
  return [...found];
}

// What is wrong on the screen now, by the page itself. With `frame`, the
// selector of a sheet open over the screen, only what is in the sheet: it
// stands for the screen, and as it scrolls on its own, what is too wide for
// it makes it scroll sideways, not the page.
function audit(frame) {
  const found = [];
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}`;
  };
  const sheet = frame ? document.querySelector(frame) : null;
  let vw = document.documentElement.clientWidth;
  if (sheet) {
    const box = sheet.getBoundingClientRect();
    if (box.right > vw + 1) found.push({ kind: 'edge', where: label(sheet), text: `${Math.round(box.right - vw)} px za prawą krawędzią` });
    // (A window that shows what runs past it, as the narrator's scroll shows
    // the ends of its rods, does not scroll.)
    const wider = getComputedStyle(sheet).overflowX === 'visible' ? 0 : sheet.scrollWidth - sheet.clientWidth;
    if (wider > 1) found.push({ kind: 'page', where: 'okienko', text: `przewija się na boki o ${wider} px` });
    // The sheet's own right edge, inside its border and scroll bar.
    vw = box.left + sheet.clientLeft + sheet.clientWidth;
  } else {
    const wider = document.documentElement.scrollWidth - vw;
    if (wider > 1) found.push({ kind: 'page', where: 'strona', text: `szersza od ekranu o ${wider} px` });
  }
  // What a screen reader is not told of is left out as decoration, but the notes
  // of the Tablica, whose words their button says (order-notes.js).
  const drawn = (el) => {
    if (el.closest('[hidden], [aria-hidden="true"]:not(.order-face, .order-pay), .sr-only, .visually-hidden')) return false;
    // Nor what a fold still closed holds: the browser gives it a place all the same.
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const shown = (el) => {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && drawn(el);
  };
  // Inside something that scrolls sideways or clips on purpose (in the
  // sheet, below the sheet itself).
  const top = sheet ?? document.body;
  const insideClip = (el) => {
    for (let up = el.parentElement; up && up !== top; up = up.parentElement) {
      const x = getComputedStyle(up).overflowX;
      if (x === 'auto' || x === 'scroll' || x === 'hidden' || x === 'clip') return true;
    }
    return false;
  };
  for (const el of sheet ? sheet.querySelectorAll('*') : document.querySelectorAll('body *')) {
    if (!shown(el)) continue;
    const style = getComputedStyle(el);
    if (style.position === 'fixed' && el.closest('#toast, .toast')) continue;
    const text = [...el.childNodes].filter((node) => node.nodeType === 3).map((node) => node.textContent).join('').trim();
    const block = style.display !== 'inline' && el.clientWidth > 0;
    // The gold dot after a square's last word stands in the gap beside the name
    // (square-doors.js), so a name is measured without it.
    const wide = () => el.scrollWidth > el.clientWidth + 1;
    const dots = text && block && wide() ? [...el.querySelectorAll('.combat-door-last > .community-dot')] : [];
    for (const dot of dots) dot.style.display = 'none';
    const over = text && block && wide();
    for (const dot of dots) dot.style.display = '';
    if (over) {
      if (style.textOverflow === 'ellipsis') found.push({ kind: 'cut', where: label(el), text: text.slice(0, 40) });
      else if (style.overflowX === 'visible' && !insideClip(el)) found.push({ kind: 'spill', where: label(el), text: `${text.slice(0, 40)} (${el.scrollWidth} px w ${el.clientWidth} px)` });
    }
    const box = el.getBoundingClientRect();
    if (box.right > vw + 1 && box.left < vw && !insideClip(el) && style.position !== 'fixed') {
      found.push({ kind: 'edge', where: label(el), text: `${Math.round(box.right - vw)} px za prawą krawędzią${sheet ? ' okienka' : ''}` });
    }
  }
  // The lines of an element's own words as they stand on the page, each cut to
  // what the boxes round it that scroll or clip let show.
  const clips = new Map([[top, [-Infinity, -Infinity, Infinity, Infinity]]]);
  const clipOf = (el) => {
    if (!clips.has(el)) {
      let [left, up, right, down] = clipOf(el.parentElement);
      const { overflowX, overflowY } = getComputedStyle(el);
      if (overflowX !== 'visible' || overflowY !== 'visible') {
        const box = el.getBoundingClientRect();
        [left, up, right, down] = [Math.max(left, box.left), Math.max(up, box.top), Math.min(right, box.right), Math.min(down, box.bottom)];
      }
      clips.set(el, [left, up, right, down]);
    }
    return clips.get(el);
  };
  const cutTo = (rect, [left, up, right, down]) => ({ left: Math.max(rect.left, left), top: Math.max(rect.top, up), right: Math.min(rect.right, right), bottom: Math.min(rect.bottom, down) });
  const linesOf = (el) =>
    [...el.childNodes]
      .filter((node) => node.nodeType === 3 && node.textContent.trim())
      .flatMap((node) => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return [...range.getClientRects()];
      })
      .map((rect) => cutTo(rect, clipOf(el)))
      .filter((rect) => rect.right - rect.left > 1 && rect.bottom - rect.top > 1);
  const wordsOf = (el) => el.textContent.trim().replace(/\s+/g, ' ').slice(0, 40);
  const worded = [...top.querySelectorAll('*')]
    .filter((el) => el instanceof HTMLElement && !el.matches('option, script, style, textarea') && [...el.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim()) && drawn(el))
    .map((el) => ({ el, lines: linesOf(el) }))
    .filter(({ lines }) => lines.length > 0);
  // Words squeezed by what stands beside them (a player's report, 25.12.2026: on
  // a tablet the buttons of the Arena's Karty left the words about the rival a
  // column of no width, and nothing ran out of a frame): in no column at all, on
  // four lines or more in one under 60 px or ten in one under 120, or a word of
  // the game broken in the middle for want of room (a character's name, longer
  // than any, and a web address may break).
  function broken(el) {
    if (getComputedStyle(el).hyphens === 'auto') return null;
    for (const node of el.childNodes) {
      if (node.nodeType !== 3) continue;
      for (const word of node.textContent.matchAll(/(?<![^\s„“"'(])\p{L}{4,14}(?![^\s”"').,:;!?…])/gu)) {
        const range = document.createRange();
        range.setStart(node, word.index);
        range.setEnd(node, word.index + word[0].length);
        if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) return word[0];
      }
    }
    return null;
  }
  function squeezed() {
    return worded.flatMap(({ el, lines }) => {
      let block = el;
      while (['inline', 'contents'].includes(getComputedStyle(block).display) && block !== top) block = block.parentElement;
      const style = getComputedStyle(block);
      if (style.position === 'absolute' || style.position === 'fixed') return [];
      const width = block.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const count = new Set(lines.map((line) => Math.round(line.top))).size;
      if (width <= 2 && style.overflowX === 'visible') return [{ kind: 'squeeze', where: label(el), text: `„${wordsOf(el)}” w kolumnie bez szerokości` }];
      if ((width < 60 && count >= 4) || (width < 120 && count >= 10)) return [{ kind: 'squeeze', where: label(el), text: `„${wordsOf(el)}” w ${count} linijkach po ${Math.round(width)} px` }];
      const word = count > 1 ? broken(el) : null;
      return word ? [{ kind: 'squeeze', where: label(el), text: `słowo „${word}” łamie się w środku (${Math.round(width)} px)` }] : [];
    });
  }
  // Words that lie on the neighbour's words or on a button: both in the flow of
  // the page, so not a label laid on a picture, a badge or a bar that stays in
  // sight, which are taken out of it, nor a fighter on its way to a strike,
  // nor two put into one cell on purpose.
  function covered() {
    const LAID = ['absolute', 'fixed', 'sticky'];
    const laid = (el, common) => {
      for (let up = el; up !== common; up = up.parentElement) {
        const { position, transform, translate } = getComputedStyle(up);
        if (LAID.includes(position) || transform !== 'none' || translate !== 'none') return true;
      }
      return false;
    };
    const branch = (el, common) => {
      let up = el;
      while (up.parentElement !== common) up = up.parentElement;
      return up;
    };
    const cellOf = (el) => {
      const { gridRowStart, gridColumnStart } = getComputedStyle(el);
      return gridRowStart === 'auto' || gridColumnStart === 'auto' ? null : `${gridRowStart}/${gridColumnStart}`;
    };
    const controls = [...top.querySelectorAll('button, a[href], input, select, textarea, [role="button"], [role="tab"]')]
      .filter((el) => shown(el) && getComputedStyle(el).display !== 'inline')
      .map((el) => ({ el, lines: [cutTo(el.getBoundingClientRect(), clipOf(el))] }));
    const others = [...worded, ...controls];
    return worded.flatMap(({ el, lines }, at) => {
      const over = others.find(({ el: other, lines: theirs }, index) => {
        if (index <= at || el.contains(other) || other.contains(el)) return false;
        const meet = lines.some((one) => theirs.some((two) => Math.min(one.right, two.right) - Math.max(one.left, two.left) > 4 && Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 0.45 * Math.min(one.bottom - one.top, two.bottom - two.top)));
        if (!meet) return false;
        let common = el.parentElement;
        while (!common.contains(other)) common = common.parentElement;
        if (laid(el, common) || laid(other, common)) return false;
        const cell = cellOf(branch(el, common));
        return cell === null || cell !== cellOf(branch(other, common));
      });
      return over ? [{ kind: 'cover', where: label(el), text: `„${wordsOf(el)}” zachodzi na „${wordsOf(over.el) || label(over.el)}”` }] : [];
    });
  }
  // A character's name in a ranking's row (a player, 24.11.2026: beside a
  // title, the moderator's mark and a guild's tag the name was squeezed to
  // nothing and could not be tapped): whole, or cut with "…" only where it
  // alone is wider than its cell, and the row's parts inside the cell.
  for (const who of top.querySelectorAll('.ranking-who')) {
    if (!shown(who)) continue;
    if (who.scrollWidth > who.clientWidth + 1) found.push({ kind: 'spill', where: label(who), text: `${who.textContent.trim().slice(0, 40)} (${who.scrollWidth} px w ${who.clientWidth} px)` });
    const name = who.querySelector('.chat-name');
    if (!name) continue;
    const box = name.getBoundingClientRect();
    const room = who.getBoundingClientRect().right - parseFloat(getComputedStyle(who).paddingRight) - box.left;
    if (box.width + 1 < Math.min(name.scrollWidth, room)) {
      found.push({ kind: 'name', where: label(who), text: `${name.textContent.slice(0, 40)}: ${Math.round(box.width)} px z ${name.scrollWidth} px` });
    }
  }
  // The bag's sale bar held at the bottom of the screen (#408, 16.12.2026):
  // a rule that made it relative instead (the pack's frame, .ornate > *)
  // lifted it by its `bottom` over the tiles it marks, with a few items
  // over all of them.
  for (const bar of top.querySelectorAll('.sale-bar')) {
    if (!shown(bar)) continue;
    const position = getComputedStyle(bar).position;
    if (position !== 'sticky') found.push({ kind: 'cover', where: label(bar), text: `pasek sprzedaży nie trzyma się dołu ekranu (position: ${position}) i zasłania przedmioty` });
  }
  // Labels laid on a drawing, each apart from the others: what hangs on the oak
  // of the Teren Bractw (huts-oak.js, 23.12.2026: on a picture too small the
  // boughs' labels and the privileges lay on one another), and the names of the
  // places on a drawn board (pixel-scene.js), which its edge would cut besides.
  const words = (el) => `„${el.textContent.trim().slice(0, 30)}”`;
  function apart(labels) {
    const boxes = [...labels].filter(shown).map((each) => [each, each.getBoundingClientRect()]);
    for (const [at, [one, box]] of boxes.entries()) {
      const over = boxes.slice(at + 1).find(([, other]) => Math.min(box.right, other.right) - Math.max(box.left, other.left) > 2 && Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 2);
      if (over) found.push({ kind: 'cover', where: label(one), text: `${words(one)} zachodzi na ${words(over[0])}` });
    }
    return boxes;
  }
  apart(top.querySelectorAll('.huts-oak > button'));
  for (const board of top.querySelectorAll('.pixel-scene')) {
    const edge = board.getBoundingClientRect();
    const past = apart(board.querySelectorAll('.board-place-name, .camp-plot-label')).find(([, box]) => box.left < edge.left - 1 || box.right > edge.right + 1);
    if (past) found.push({ kind: 'spill', where: label(past[0]), text: `${words(past[0])} wychodzi poza planszę` });
  }
  // A countdown's digits on one line (setTimer's .timer-run).
  for (const run of top.querySelectorAll('.timer-run')) {
    if (!shown(run)) continue;
    const lines = new Set([...run.querySelectorAll('.timer-digit')].map((digit) => Math.round(digit.getBoundingClientRect().top))).size;
    if (lines > 1) found.push({ kind: 'spill', where: label(run.parentElement), text: `licznik ${run.textContent} łamie się na ${lines} linijki` });
  }
  // A fight card's HP line (arena.js; 24.11.2026, the World Boss's HP of
  // eight digits on a phone): inside its card, on one line or on two, the
  // maximum on the second. The arena clips what reaches past it, so the
  // check above does not see it.
  for (const line of top.querySelectorAll('.unit-hp-line')) {
    if (!shown(line)) continue;
    const box = line.parentElement.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(line);
    const rects = [...range.getClientRects()];
    const lines = new Set(rects.map((rect) => Math.round(rect.top))).size;
    const out = rects.some((rect) => rect.left < box.left - 1 || rect.right > box.right + 1);
    if (out || lines > 2) found.push({ kind: 'spill', where: label(line.closest('.unit') ?? line), text: `HP „${line.textContent}” ${out ? 'wychodzi poza kartę' : `łamie się na ${lines} linijki`}` });
  }
  // A fight card's name (arena.js; the author, 1270, 26.11.2026: „Nazwa
  // stwora musi być zawsze w jednej linii a nie zawijać się”): on one line,
  // as small as it needs; one too wide even so is cut with "…" (listed for
  // a look, as the other cuts).
  for (const line of top.querySelectorAll('.unit-name-line')) {
    if (!shown(line)) continue;
    const range = document.createRange();
    range.selectNodeContents(line);
    const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size;
    const where = label(line.closest('.unit') ?? line);
    if (lines > 1) found.push({ kind: 'spill', where, text: `imię „${line.textContent}” łamie się na ${lines} linijki` });
    const box = line.parentElement;
    if (box.scrollWidth > box.clientWidth + 1) found.push({ kind: 'cut', where, text: line.textContent.slice(0, 40) });
  }
  // A chat message's first line: the name with the guild's crest and tag, the
  // role, the level and the time in one row (the author, 28.12.2026:
  // „Rozjeżdża się o wiersz przy długich nickach i nazwach kont”).
  for (const head of top.querySelectorAll('.chat-message > .chat-head')) {
    if (!shown(head)) continue;
    const middles = [...head.children].map((one) => one.getBoundingClientRect()).filter((box) => box.width > 0).map((box) => (box.top + box.bottom) / 2);
    if (Math.max(...middles) - Math.min(...middles) > 8) found.push({ kind: 'spill', where: label(head), text: `wiersz „${head.textContent.slice(0, 40)}” łamie się` });
    else if (head.scrollWidth > head.clientWidth + 1) found.push({ kind: 'spill', where: label(head), text: `wiersz „${head.textContent.slice(0, 40)}” wychodzi poza wiadomość` });
  }
  found.push(...squeezed(), ...covered());
  // One line for each element: an element past the edge drags its children.
  const seen = new Set();
  return found.filter((one) => {
    const key = `${one.kind}|${one.where}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// The windows the game opens by itself once a visit (the series of days'
// reward, then the Szczodre Gody calendar, then Mikołaj's gift, each a
// moment after the one before is closed, and none while a toast shows)
// closed as a player would, until none came for 3 seconds: one left
// waiting opens over the steps of the sheets checked later (the calendar
// over the Postać's Ustawienia once its first sheet is closed).
async function settle(view) {
  const end = Date.now() + 30000;
  for (let quiet = 0; quiet < 3000 && Date.now() < end; ) {
    if ((await view.locator('dialog[open]').count()) > 0) {
      await view.keyboard.press('Escape');
      await view.waitForTimeout(400);
      quiet = 0;
    } else {
      const toast = await view.locator('#toast:not([hidden])').count();
      await view.waitForTimeout(500);
      quiet = toast > 0 ? 0 : quiet + 500;
    }
  }
}

// Looks at what the page `view` shows at `size`, or at its sheet `frame`, and
// tells what is wrong with it, by the name of the place (`screen`). `words`: in
// English also the Polish left on it, but for the `names`.
let problems = 0;
const frameOf = (size) => ({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.pixels ?? 1, isMobile: size.mobile, hasTouch: size.mobile, ...(size.settings && { reducedMotion: 'reduce' }), locale: LOCALE, timezoneId: 'Europe/Warsaw' });
// A number the page could not count (NaN) or a word it did not have.
async function oddWords(view, frame) {
  const where = frame ?? 'main';
  const odd = await view.evaluate((from) => (document.querySelector(from)?.innerText ?? '').match(/.{0,30}(?:\bNaN\b|\bundefined\b|\[object |\bInfinity\b).{0,30}/g) ?? [], where);
  return odd.map((text) => ({ kind: 'zła wartość', where, text }));
}
const pictureOf = (...parts) => path.join(OUT, `${parts.join('-').replace(/[^\p{L}\w]+/gu, '-').replace(/^-|-$/g, '').slice(0, 180)}.png`);

// `--sweep`: one of the settings (tools/layout-sizes.cjs) put on the page already
// open, or none of them again.
const consoles = new WeakMap(); // the browser's own of each page
async function setTo(view, size, { w = size.width, h = size.height, text = 100, pixels = size.pixels, insets = {} } = {}) {
  if (!consoles.has(view)) consoles.set(view, await view.context().newCDPSession(view));
  const browser = consoles.get(view);
  // The letters before the size: in the browser that enlarges them they are large from the
  // start, so what the page measures by them as it is drawn, as the names on the boards, it
  // measures at their own size.
  await view.evaluate((percent) => {
    document.documentElement.style.webkitTextSizeAdjust = `${percent}%`;
  }, text);
  await view.setViewportSize({ width: w, height: h });
  // (A window of Playwright's keeps to the pixels it was opened with; and what is
  // drawn in whole pixels of the screen, as the boards, is laid out anew only for
  // another width, so a pixel wider first.)
  for (const width of [w + 1, w]) {
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: pixels, mobile: size.mobile });
    await view.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  }
  // A phone's browser draws a page wider than its screen smaller, and would keep
  // it so at the next size.
  if (size.mobile) await browser.send('Emulation.resetPageScaleFactor');
  const { top = 0, bottom = 0, left = 0, right = 0 } = insets;
  await browser.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, bottom, bottomMax: bottom, left, leftMax: left, right, rightMax: right } });
  await view.evaluate(async () => {
    // What it measures only with the window, as its bottom bar, once more.
    window.dispatchEvent(new Event('resize'));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
  await view.waitForTimeout(30);
}
async function sweep({ view, size, names }, screen, frame, words) {
  // The place itself, all of it come, without a window the game opened over it.
  await view.waitForFunction((where) => !/(?:Wczytywanie|Loading)…/.test(document.querySelector(where)?.innerText ?? ''), frame ?? '#screen', { timeout: 6000 }).catch(() => {});
  if (!frame) await closeSheets(view);
  const known = new Map();
  // A window over the page first at the sizes of the computer's layout: one of the
  // chat's or a character's card closes with the side column that a narrower page
  // has not (screens/community.js), and is then not measured any more.
  const narrow = ({ w = size.width }) => Number(w < 1100);
  for (const one of frame ? [...size.settings].sort((a, b) => narrow(a) - narrow(b)) : size.settings) {
    await setTo(view, size, one);
    if (frame && (await view.locator(`${frame}[open]`).count()) === 0) break;
    const found = [...(await view.evaluate(audit, frame)), ...(await view.evaluate(lookCloser, { frame, reach: Boolean(one.reach), insets: one.insets ?? null })), ...(await oddWords(view, frame))];
    for (const each of found) {
      const key = `${each.kind} ${each.where}`;
      if (!known.has(key)) known.set(key, { ...each, at: new Set() });
      known.get(key).at.add(one.name);
    }
    if (OUT && found.some((each) => each.kind !== 'cut')) await view.screenshot({ path: pictureOf(size.name, one.name, screen) });
  }
  await setTo(view, size);
  const bad = [...known.values()].filter((each) => each.kind !== 'cut');
  if (bad.length > 0) {
    problems += bad.length;
    console.log(`✖ ${size.name} ${screen}`);
    for (const { kind, where, text, at } of bad) console.log(`    ${kind}: ${where} — ${text} [${at.size === size.settings.length ? 'wszędzie' : [...at].join('; ')}]`);
  }
  if (LANG === 'en' && words) for (const text of await view.evaluate(polishWords, { frame, names, polish: UNSAID })) console.log(`  pl ${size.name} ${screen}: „${text}”`);
}
async function closeSheets(view) {
  for (let tries = 0; tries < 3 && (await view.locator('#sheet[open]').count()) > 0; tries += 1) {
    await view.keyboard.press('Escape');
    await view.waitForTimeout(400);
  }
}

// The open window closed by its own button, as a player would. What it was opened over (a
// member's card under a rank to give, guild-people.js) comes back a moment later, so that
// too.
async function closeByHand(view) {
  for (let tries = 0; tries < 3; tries += 1) {
    await view.locator('#sheet .sheet-close').click({ timeout: 5000 });
    await view.waitForTimeout(300);
    if ((await view.locator('#sheet[open]').count()) === 0) return;
  }
  throw new Error('Okienko się nie zamyka.');
}

async function look({ view, size, names }, screen, frame, words = false) {
  if (size.settings) return sweep({ view, size, names }, screen, frame, words);
  const found = await view.evaluate(audit, frame);
  const bad = found.filter((one) => one.kind !== 'cut');
  const cut = found.filter((one) => one.kind === 'cut');
  bad.push(...(await oddWords(view, frame)));
  if (bad.length > 0) {
    problems += bad.length;
    console.log(`✖ ${size.name} ${screen}`);
    for (const one of bad) console.log(`    ${one.kind}: ${one.where} — ${one.text}`);
    if (OUT) await view.screenshot({ path: pictureOf(size.width, screen) });
  }
  for (const one of cut) console.log(`  … ${size.name} ${screen}: ${one.where} „${one.text}”`);
  if (LANG === 'en' && words) for (const text of await view.evaluate(polishWords, { frame, names, polish: UNSAID })) console.log(`  pl ${size.name} ${screen}: „${text}”`);
}

// The places of a game of two servers (--servers), with characters of the
// longest names and big numbers on both.
async function bothServers() {
  const { startServers } = await import('./two-servers.mjs');
  const author = 'uklad_ekranu_autora_gry1';
  const { base, databases, confirm, close } = await startServers({ ENGLISH: 'on', NEWS_COMMENTS: 'on', AUTHOR_LOGINS: author });
  const browser = await chromium.launch(LAUNCH);
  const run = (server, text, ...binds) => databases[server].prepare(text).bind(...binds).run();
  // An account signed in, by `ask` as its page asks; `on`: its characters'
  // names by the server, each at a high level and past the introduction.
  const account = async (login, on = {}) => {
    const context = await browser.newContext({ locale: LOCALE });
    const page = await context.newPage();
    await page.goto(base);
    const ask = (method, url, body) =>
      page.evaluate(async ([method, url, body]) => {
        const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
        if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${await response.text()}`);
        return response.json();
      }, [method, url, body]);
    await ask('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
    await confirm(login);
    for (const [server, name] of Object.entries(on)) {
      const at = server === '0' ? '/api' : `/api/s${server}`;
      await ask('GET', `${at}/me`);
      await ask('POST', `${at}/character`, { name, classId: 'warrior', appearance: 'female' });
      await run(server, 'UPDATE characters SET level = 146, class_level = 99, gold = 987654, system_points = 12345, tutorial = NULL WHERE name = ?', name);
      await run(server, 'UPDATE users SET chat_rules_at = 1 WHERE login = ?', login);
    }
    return { ask, storage: await context.storageState(), close: () => context.close() };
  };
  const names = [author, 'Bożydarłomiejaautora', 'Dobrogniewaautorkaa1', 'Wszechsławazserwera1', 'Najdłuższeimięukryte'];
  const nobody = await account('uklad_nowego_gracza_gry1');
  const both = await account(author, { 0: names[1], 1: names[2] });
  const other = await account('uklad_gracza_serwera_gry', { 1: names[3] });
  const hidden = await account('uklad_ukrytego_gracza_gr', { 0: names[4] });
  await run(0, "UPDATE users SET google_sub = 'autor' WHERE login = ?", author);
  const change = await both.ask('POST', '/api/s1/author/news', { title: 'Wersja 99.99.999', body: `- ${'Długi opis większej zmiany w grze. '.repeat(6)}`, big: { name: 'Najdłuższa nazwa większej zmiany w grze!', art: (await both.ask('GET', '/api/author/news')).arts[0], question: 'Pytanie?' } });
  const { id } = change.entries[0];
  const say = async (who, at, text) => (await who.ask('POST', `${at}/news/talk`, { channel: `news:${id}`, text })).message;
  await say(both, '/api', 'BardzoDługiKomentarzBezSpacji'.repeat(5));
  await say(other, '/api/s1', 'Na drugim serwerze też się podoba, choć mapa mogłaby być trochę większa.');
  const { id: messageId } = await say(hidden, '/api', 'Mnie nie.');
  await both.ask('POST', '/api/s1/news/talk/block', { messageId });
  await other.ask('POST', '/api/s1/bug-reports', { text: 'Coś się nie zgadza na mapie Tańczących Moren.' });
  for (const { close: done } of [nobody, both, other, hidden]) await done();

  let places = 0;
  for (const size of SIZES) {
    const trail = [];
    // `steps`: the ways to the places and the looks at them, on a page of the
    // account on `server`.
    const visit = async ({ storage }, server, steps) => {
      const context = await browser.newContext({ ...frameOf(size), storageState: storage });
      await context.addInitScript((here) => localStorage.setItem('insight-server', here), server);
      const view = await context.newPage();
      const errors = [];
      view.on('pageerror', (error) => errors.push(error.message));
      const check = async (place, frame, words = true) => {
        trail.push(place);
        places += 1;
        await view.waitForTimeout(500);
        await look({ view, size, names }, place, frame, words);
        if (OUT) await view.screenshot({ path: path.join(OUT, `${size.width}-${LANG}-${place.replace(/[^\p{L}\w]+/gu, '-')}.png`), fullPage: !frame });
      };
      const go = async (hash, ready) => {
        await view.goto(`${base}/${hash}`);
        await view.locator(ready).first().waitFor({ timeout: 15000 });
        await settle(view);
      };
      const open = async (tap, ready) => {
        const button = view.locator(tap).first();
        await button.click({ timeout: 3000 }).catch(() => button.evaluate((element) => element.click()));
        await view.locator(ready).first().waitFor({ timeout: 10000 });
      };
      try {
        await steps({ view, check, go, open });
      } catch (error) {
        problems += 1;
        console.log(`✖ ${size.name} po „${trail.at(-1) ?? 'niczym'}”`);
        console.log(`    ${reasonOf(error)}`);
      }
      if (errors.length > 0) {
        problems += errors.length;
        console.log(`✖ ${size.name}: błędy strony: ${errors.join(' | ')}`);
      }
      await context.close();
    };
    const settings = `button[aria-label^="${said('Ustawienia')}"]`;

    await run(0, "UPDATE users SET server = NULL, servers = NULL WHERE login = 'uklad_nowego_gracza_gry1'");
    await visit(nobody, '0', async ({ view, check, open }) => {
      await view.goto(base);
      await view.locator('#servers-screen .server-card').first().waitFor({ timeout: 15000 });
      await check('wybór serwera');
      await open('#servers-screen [data-server="1"]', '#view-create:not([hidden]) .server-line');
      await check('nowa postać z linią serwera');
    });
    await visit(both, '1', async ({ check, go, open }) => {
      await go('#/walka', '#view-game:not([hidden])');
      await open(settings, '#sheet .server-line');
      await check('Ustawienia z wierszem serwera', '#sheet');
      await open('#sheet .server-line-change', '#sheet .server-card');
      await check('okienko z serwerami', '#sheet');
      await go(`#/co-nowego/${id}`, '.change-comment');
      // Its words are the author's and the players' own.
      await check('komentarze obu serwerów', null, false);
      await go('#/czat', '.chat-settings-button');
      await open('.chat-settings-button', '#sheet .chat-blocked-list li button');
      await check('ukryte w komentarzach', '#sheet');
      await go('#/autor', '.author-funnel');
      await check('Panel autora', null, false);
    });
    await visit(both, '0', async ({ check, go, open }) => {
      await go(`#/co-nowego/${id}`, '.change-comment');
      await open('.change-comment:not(.chat-message--own) .chat-head .quiet-button', '#sheet .chat-sheet-actions');
      await check('komentarz z drugiego serwera', '#sheet', false);
      await go('#/autor', '.author-funnel');
      await check('Panel autora na Serwerze 0', null, false);
    });
    await visit(other, '1', async ({ check, go, open }) => {
      await go('#/walka', '#view-game:not([hidden])');
      await open(settings, '#sheet .server-line');
      await open('#sheet .server-line-change', '#sheet .server-card');
      await open('#sheet button.server-card', '#sheet .server-picture');
      await check('pytanie przed pierwszym przejściem', '#sheet');
    });
  }
  await browser.close();
  await close();
  console.log(problems === 0 ? `✔ ${SIZES.length} rozmiarów ekranu × ${places / SIZES.length} miejsc dwóch serwerów bez problemów${LANG === 'pl' ? '' : ` (${LANG.toUpperCase()})`}.` : `✖ Problemów: ${problems}.`);
  process.exit(problems === 0 ? 0 : 1);
}

async function main() {
  const browser = await chromium.launch(LAUNCH);
  // Of the clock, in consonants: with the letters and digits of base 36 the
  // name now and then held a word the game refuses („…łomiej38…” reads as a
  // swear word), and five of sixteen checks had no character (29.12.2026).
  const stamp = [...String(Date.now()).slice(-5)].map((digit) => 'bcdghlmnpr'[digit]).join('');
  // The longest login, 24 characters, for the Ustawienia's Konto and E-mail.
  const login = `uklad${stamp}_ekranu_gracza`;
  // A long name of 20 characters with Polish letters.
  const name = `Bożydarłomiej${stamp}`.slice(0, 20);
  const first = await browser.newContext({ locale: LOCALE });
  const page = await first.newPage();
  await page.goto(BASE);
  const api = (method, url, body) =>
    page.evaluate(async ({ method, url, body }) => {
      const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
      return response.status;
    }, { method, url, body });
  await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${login}'`);
  await api('POST', '/api/auth/login', { identifier: login, password: 'pierwszekroki1' });
  if ((await api('POST', '/api/character', { name, classId: 'warrior', appearance: 'female' })) >= 400) throw new Error('Nie powstała postać.');
  // The day's reward taken at once, or its window opens by itself over a page
  // being looked at (daily-streak.js).
  await api('POST', '/api/streak', {});
  sql(`UPDATE characters SET level = 146, class_level = 99, gold = 987654, system_points = 12345, time_points = 9876, tutorial = NULL WHERE name = '${name}'`);
  sql(`UPDATE characters SET resources = '${JSON.stringify({ wood: 123456, stone: 98765, 'iron-ore': 54321 })}' WHERE name = '${name}'`);
  // The camp's two decorations of Szczodre Gody, for „Ozdoby Obozu” under
  // the board (FOLDS opens it), and the winter look earned, for its switch
  // „Zimowy wygląd” in the Ustawienia (1.12.2026).
  sql(`UPDATE characters SET winter = '${JSON.stringify({ decorations: ['podlaznniczka', 'snopek'], off: ['snopek'], lookEarned: true })}' WHERE name = '${name}'`);
  if (LOOK) sql(`UPDATE characters SET cosmetics = '${JSON.stringify({ owned: [LOOK, 'camp-style-future', 'camp-style-old'], campStyle: LOOK })}' WHERE name = '${name}'`);
  // Three more characters of the account, of the longest names, for the Pustelnik's
  // Obniżanie poziomu (1.01.2027): one an item is brought down for, one whose Skrzynia
  // Konta is still shut, and one that can wear the character's items as they are.
  const aside = [[34, 'archer', 'female'], [12, 'mage', 'male'], [128, 'shadow', 'female']].map(([level, classId, appearance], index) => ({ name: `Wszemysława${stamp}${index}xyz`.slice(0, 20), level, classId, appearance }));
  sql(
    aside
      .map(
        (one) => `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
          SELECT user_id, 'aside', '${one.name}', '${one.name.toLowerCase()}', '${one.classId}', '${one.appearance}', ${one.level}, ${one.level}, position, hp, hp_at, 1 FROM characters WHERE name = '${name}'`,
      )
      .join('; '),
  );
  // Gold in billions in the account's Skrzynia Konta (19.11.2026).
  sql(`UPDATE users SET chest_gold = 9876543210 WHERE login = '${login}'`);
  // A Discord account linked for the draws, of the longest name Discord
  // allows, 32 characters without a space, for its row in the Ustawienia
  // (10.12.2026). The same Discord account as on the run before, moved over.
  sql(`INSERT OR REPLACE INTO discord_links (discord_id, user_id, name, linked_at) SELECT '400000000000000099', id, 'Bardzo_dlugie_imie_na_Discordzie', ${Date.now()} FROM users WHERE login = '${login}'`);
  // A "Co nowego?" entry with a long address, the newest (the author,
  // 14.11.2026: the testers' link went out of the frame).
  const longLink = 'https://play.google.com/apps/testing/com.insightrpg.app?sprawdzenie-ukladu-bardzo-dlugi-adres-bez-spacji=1';
  // Made anew on each run, so that it has the highest number (the game
  // shows the entries newest number first).
  sql(`DELETE FROM news WHERE title = 'Sprawdzenie układu'`);
  // A bigger change (3169) with the longest name, an answer, a vote and a
  // comment without a space, under a number of its own.
  sql(`INSERT OR REPLACE INTO news (id, title, body, published_at, big, name, art, question, answer, answered_at) VALUES (900000, 'Wersja 99.99.999', '- ${'Długi opis większej zmiany w grze. '.repeat(12)}', ${Date.now()}, 1, 'Najdłuższa nazwa większej zmiany w grze!', 'art/squares/combat-explore', 'Pytanie?', 'Dzięki! ${longLink}', ${Date.now()})`);
  sql(`INSERT OR REPLACE INTO news_votes (news_id, user_id, vote, level, voted_at) SELECT 900000, id, 1, 300, 1 FROM users WHERE login = '${login}'`);
  sql(`DELETE FROM chat_messages WHERE channel = 'news:900000'`);
  sql(`INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'news:900000', user_id, id, name, 300, class_id, '${'BardzoDługiKomentarzBezSpacji'.repeat(5)}', ${Date.now()} FROM characters WHERE name = '${name}'`);
  sql(`INSERT INTO news (title, body, published_at) VALUES ('Sprawdzenie układu', 'Dołącz przez link: ${longLink}\n- Albo tu: [Zostań testerem](${longLink})', ${Date.now()})`);
  // The Portale high up, and one entry for the Dziennik's row.
  sql(`UPDATE characters SET portals = '${JSON.stringify({ best: { gold: 100, wood: 99, materials: 95, parts: 12 } })}' WHERE name = '${name}'`);
  // The Wieże's board high up: the Wieża Solo won up to floor 124, so that
  // the next floor is a champion's with its guard, the most on its plate
  // and in its sheet; the Wieża Przymierzy up to 49.
  sql(`UPDATE characters SET towers = '${JSON.stringify({ best: { solo: 124, party: 49 } })}' WHERE name = '${name}'`);
  // The Dziennik (3806): reports of every kind, with the longest names and big numbers.
  const spoils = { minutes: 480, result: 'success', xp: 123456789, gold: 98765432, penalty: 0, bestFind: { name: 'Mityczny Kostur Zamarzniętych Pieczar Zorzy', color: '#a06ee0' }, system: ['Awansujesz na 146. poziom postaci. Masz do rozdania 3 punkty.'] };
  const work = { placeName: 'Mokradła Wiłkowe', minutes: 465, xp: 1234567, professionName: 'Zielarstwo', professionLevel: 200, system: [] };
  const journal = [
    ['hunt', { ...spoils, areaName: 'Zamarznięte Pieczary' }],
    ['hunt', { ...spoils, areaName: 'Stronghold of Chernobog', result: 'fainted', forfeit: true, kept: true, penalty: 123456789, bestFind: null }],
    ['hunt', { ...spoils, areaName: 'Zamarznięte Pieczary', partyEvent: { title: 'Zaginiona karawana na rozstajach' } }],
    ['hunt', { ...spoils, areaName: '', hall: { areaName: 'Zamarznięte Pieczary', won: true } }],
    ['portal', { ...spoils, areaName: '', bestFind: null, portal: { id: 'materials', name: 'Portal Materiałów', stage: 100, loot: '+1234 × materiał legendarny, +12 345 678 złota', series: { range: 'stopnie 91–100', chip: 'pokonane: 10' } } }],
    ['tower', { ...spoils, areaName: '', tower: { name: 'Wieża Przymierzy', floor: 124 } }],
    ['labyrinth', { ...spoils, areaName: '', bestFind: null, labyrinth: { levelName: 'Poziom VIII', typeName: 'Strażnik', row: 12 } }],
    ['herbs', { ...work, herbs: ['Bagno zwyczajne', 'Dziurawiec', 'Kwiat paproci', 'Pokrzywa'].map((herb) => ({ name: herb, count: 12345 })), avatar: 2 }],
    ['cultivation', { xp: 123456789, levelBefore: 145, levelAfter: 146, cultivation: { xp: 1234567, levelBefore: 99, levelAfter: 100 }, avatar: 1, system: [] }],
  ].map(([kind, summary], index) => ({ n: index, kind, at: Date.now() - index * 7 * 3600000, summary }));
  sql(`INSERT OR REPLACE INTO reports (character_id, activity_key, kind, created_at, summary, data) SELECT one.id, 'layout-' || one.id || '-' || json_extract(item.value, '$.n'), json_extract(item.value, '$.kind'), json_extract(item.value, '$.at'), json_extract(item.value, '$.summary'), '{}' FROM characters one, json_each('${JSON.stringify(journal)}') item WHERE one.name = '${name}'`);
  if ((await api('POST', '/api/portals/enter', { portal: 'materials' })) >= 400) throw new Error('Nie udało się wejść do Portalu.');
  // The Labirynt Systemu (the Sala prób's first tab) on its second level,
  // with blessings taken (one twice) and the choice of three waiting over
  // the map, and the Rdzeń open
  // with big numbers: a large, a medium and a small Artefakt absorbed, a gem,
  // and the Skrytka with more (where LABYRINTH is on: npm run dev).
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(new Date());
  const labyrinth = {
    day, level: 2, row: 1, room: 0, path: [0, 0], cleared: 1, over: null, team: [], hp: { me: 0.62 }, charLevel: 146,
    blessings: ['might', 'might', 'common-cause', 'blood-tithe', 'first-blood'],
    pending: { kind: 'blessing', from: 'elite', choices: ['shoulder', 'breath', 'keen-eye'] },
    gains: { xp: 9876543, gold: 987654, shards: 12345, artifacts: 3 }, seed: 'layout',
  };
  const artifact = (element, size, rarity, traits, ability, upgrade) => ({ element, size, rarity, traits, ability, upgrade, spent: 0 });
  const absorbed = [
    { ...artifact('lightning', 'large', 'divine', ['speed', 'crit'], 'rally', 10), id: 900001 },
    { ...artifact('nature', 'medium', 'mythic', ['hp', 'vitality'], null, 7), id: 900002 },
    { ...artifact('fire', 'small', 'legendary', ['main-stat'], null, 3), id: 900003 },
  ];
  sql(`UPDATE characters SET labyrinth = '${JSON.stringify(labyrinth)}', core = '${JSON.stringify({ open: true, shards: 123456, gem: 'diamond', absorbed })}' WHERE name = '${name}'`);
  // Every creature met, so the Bestiariusz shows all its lines (#342).
  const monsters = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/monsters.json'), 'utf8'));
  sql(`UPDATE characters SET met = '${JSON.stringify(monsters.map((monster) => monster.id))}' WHERE name = '${name}'`);
  // What it has done so far, in big numbers, for the goals of the Osiągnięcia.
  sql(`UPDATE characters SET feats = '${JSON.stringify({ monsters: 98765, gold: 98765432, rare: 487, wanted: 498, huntMinutes: 118000, herbs: 9876, fish: 4987, minerals: 9876, orders: 249, listings: 249, sales: 49876, deals: 499, bossHits: 299 })}' WHERE name = '${name}'`);
  for (const one of [artifact('sacred', 'large', 'epic', ['mana', 'wisdom'], 'opening-crit', 4), artifact('poison', 'medium', 'rare', ['lifesteal', 'perception'], null, 0), artifact('water', 'small', 'common', ['recovery'], null, 0)]) {
    sql(`INSERT INTO core_artifacts (character_id, data, created_at) SELECT id, '${JSON.stringify(one)}', 1 FROM characters WHERE name = '${name}'`);
  }
  // Talia Systemu (the Salon Gier's "Karty", where CARDS is on: npm run
  // dev): the starter deck taken and a match against Szczęsny's last tier,
  // its strongest cards, on the table. Without the cards the Encyklopedia
  // has no "Karty", so no card's sheet to open there. The residents' tables
  // (904 B: Jagna's, and Gościwit's with the longest forms of a name) open
  // by their address, under the busts, with that match waiting in the Salon.
  if ((await api('POST', '/api/cards/starter')) < 400) {
    if ((await api('POST', '/api/cards/match', { tier: 5, staked: false })) >= 400) throw new Error('Nie zaczęła się partia kart.');
  } else delete SHEETS['#/encyklopedia/cards'];
  // Punkty Sławy of this week in six digits (fame.js), their row made by a
  // sweep in the week the server counts.
  if ((await api('POST', '/api/portals/sweep', { portal: 'gold' })) >= 400) throw new Error('Nie udało się wyczyścić Portalu.');
  sql(`UPDATE fame_points SET points = 123456 WHERE character_id = (SELECT id FROM characters WHERE name = '${name}')`);
  // A guild of its own, with a long name, for the Gildia's tabs.
  if ((await api('POST', '/api/guild/found', { name: `Bractwo Żelaznych ${stamp}`, tag: `W${stamp.slice(-3).toUpperCase()}` })) >= 400) throw new Error('Nie powstała gildia.');
  // With a crest (guild-crest.js) beside its tag on the lists, in the Czat and
  // on the map of the Podbój.
  if ((await api('POST', '/api/guild/crest', { sign: 'axes', colour: 'silver' })) >= 400) throw new Error('Gildia nie dostała herbu.');
  // Fifteen more members, all in the Wojna's reserve: the author's guild had
  // as many, and one row of their busts made the page three screens wide on
  // a Galaxy S23 Ultra (11.11.2026). They are characters of an account of
  // their own, made in the database, so the session stays the first one's.
  const reserveLogin = `rezerwa${stamp}`;
  const reserveClasses = ['warrior', 'archer', 'mage', 'cleric', 'shadow'];
  sql(
    [
      `INSERT INTO users (login, password_hash, created_at) VALUES ('${reserveLogin}', 'x', 1)`,
      ...Array.from({ length: 15 }, (_, index) => {
        const member = `Rezerwowy${stamp}${index}`;
        return `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
          SELECT u.id, 'aside', '${member}', '${member.toLowerCase()}', '${reserveClasses[index % 5]}', '${index % 2 ? 'male' : 'female'}', 120, 80, c.position, c.hp, c.hp_at, 1
          FROM users u, characters c WHERE u.login = '${reserveLogin}' AND c.name = '${name}'`;
      }),
      `INSERT INTO guild_members (character_id, guild_id, role, joined_at)
        SELECT c.id, m.guild_id, 'member', 2 FROM characters c, guild_members m
        WHERE c.user_id = (SELECT id FROM users WHERE login = '${reserveLogin}') AND m.character_id = (SELECT id FROM characters WHERE name = '${name}')`,
      // Each with a build under way, so the shortcut to help in the guild
      // shows on the Walka screen ("Gildia czeka na pomoc: 15", 20.11.2026)
      // and the Gildia tab's help card lists them all.
      `INSERT INTO buildings (character_id, building_id, level, started_at, ends_at)
        SELECT id, 'quarry', 3, ${Date.now() - 600000}, ${Date.now() + 18000000} FROM characters WHERE user_id = (SELECT id FROM users WHERE login = '${reserveLogin}')`,
    ].join('; '),
  );
  // One more member, a level higher, so that it stands first in the Ranking
  // postaci, and with this week's Punkty Sławy, with all a row can hold
  // (24.11.2026): the longest name, the longest title worn, the moderator's
  // mark of its own account and the guild's tag. Its player plays now, so
  // the Znajomi's Propozycje Systemu may draw it (1455).
  const marked = `Świętomiłosława${stamp}`.slice(0, 20);
  const markedLogin = `moderator${stamp}`;
  const longestTitle = LANG === 'en' ? 'bald-explorer' : 'champion-slayer';
  sql(
    [
      `INSERT INTO users (login, password_hash, created_at, chat_moderator, seen_at) VALUES ('${markedLogin}', 'x', 1, 1, ${Date.now()})`,
      `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at, title, achievements, professions)
        SELECT u.id, 'player', '${marked}', '${marked.toLowerCase()}', 'archer', 'female', 147, 99, c.position, c.hp, c.hp_at, 1, '${longestTitle}', '${JSON.stringify({ [longestTitle]: 1 })}', '${JSON.stringify({ mining: { level: 150, xp: 0 } })}'
        FROM users u, characters c WHERE u.login = '${markedLogin}' AND c.name = '${name}'`,
      `INSERT INTO guild_members (character_id, guild_id, role, joined_at)
        SELECT c.id, m.guild_id, 'member', 2 FROM characters c, guild_members m WHERE c.name = '${marked}' AND m.character_id = (SELECT id FROM characters WHERE name = '${name}')`,
      `INSERT INTO fame_points (character_id, week, points)
        SELECT (SELECT id FROM characters WHERE name = '${marked}'), week, 123455 FROM fame_points WHERE character_id = (SELECT id FROM characters WHERE name = '${name}')`,
    ].join('; '),
  );
  // A pinned message in the guild's chat (1.12.2026, chat.js pinChat), by
  // that member of the longest name, in words of more than two lines, for
  // its bar under the Gildia tab of the Czat, with "Odepnij" (the character
  // leads), and its sheet.
  const pinWords = 'Zbiórka w Siedzibie o 20:00! Każdy, kto ma wolne ataki na Bestię, niech bije razem z nami, a kto nie może, niech da znać w kanale Gildia, żebyśmy wiedzieli, na kogo czekać.';
  sql(
    [
      `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
        SELECT 'guild:' || m.guild_id, c.user_id, c.id, c.name, c.level, c.class_id, '${pinWords}', ${Date.now()} FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${marked}'`,
      `INSERT OR REPLACE INTO chat_pins (channel, message_id, user_id, character_id, name, text, created_at, pinned_by, pinned_at)
        SELECT m.channel, m.id, m.user_id, m.character_id, m.name, m.text, m.created_at, (SELECT id FROM characters WHERE name = '${name}'), ${Date.now()}
        FROM chat_messages m WHERE m.character_id = (SELECT id FROM characters WHERE name = '${marked}') ORDER BY m.id DESC LIMIT 1`,
      // And an old one in the Globalny, whose time has the day over the hour.
      `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
        SELECT 'global', user_id, id, name, level, class_id, 'Popieram.', ${Date.now() - 25 * 86400000} FROM characters WHERE name = '${marked}'`,
    ].join('; '),
  );
  // What the guild and that member say of themselves (26.12.2026,
  // descriptions.js), each as long as it may be: the guild's rules as a list
  // that ends in one long word, the member's in one paragraph.
  const longWord = 'Konstantynopolitańczykowianeczka';
  const guildRules = `Zasady gildii:\n\n1. ${'Codziennie choć jeden atak w Leżu Bestii. '.repeat(8)}\n2. Kto znika, pisze słówko.\n\n${longWord.repeat(30)}`.slice(0, 1000);
  const ownWords = `W dzień kuję, w nocy poluję, a ${longWord.toLowerCase().repeat(2)} to moja sąsiadka. ${'Pisz śmiało! '.repeat(10)}`.slice(0, 200).trim();
  sql(
    [
      `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
        SELECT 'guild-about:' || m.guild_id, c.user_id, c.id, c.name, c.level, c.class_id, '${guildRules}', ${Date.now()} FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${name}'`,
      `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at)
        SELECT 'about:' || id, user_id, id, name, level, class_id, '${ownWords}', ${Date.now()} FROM characters WHERE name = '${marked}'`,
    ].join('; '),
  );
  // A Drużyna the character founded (screens/party.js; 25.11.2026, on the
  // report of gracz (poz. 120): what each member is doing and until when),
  // with two members of the longest names, each of an account of its own,
  // both busy, so that the Drużyna and the Walka's box „Z drużyną” name them
  // with what they do: one on the party's trip to the place of the longest
  // name, its player away for 25 minutes, its copy going (class level 95);
  // the other at Jubilerstwo for 30 hours (its end with its day), its player
  // playing another of its characters now, and its class level (140) too
  // far from the character's (99) for its copy to go (1.12.2026), with the
  // longest line of why.
  const mates = [`Wszechsławowska${stamp}`.slice(0, 20), `Dobrogniewiczka${stamp}`.slice(0, 20)];
  const partyOwn = `(SELECT id FROM parties WHERE leader_id = (SELECT id FROM characters WHERE name = '${name}'))`;
  sql(
    [
      ...mates.flatMap((mate, index) => [
        `INSERT INTO users (login, password_hash, created_at, seen_at) VALUES ('druzyna${index}${stamp}', 'x', 1, ${index === 0 ? Date.now() - 25 * 60000 : Date.now()})`,
        `INSERT INTO characters (user_id, role, name, name_key, class_id, appearance, level, class_level, position, hp, hp_at, created_at)
          SELECT u.id, '${index === 0 ? 'player' : 'aside'}', '${mate}', '${mate.toLowerCase()}', '${index === 0 ? 'mage' : 'archer'}', 'female', 146, ${index === 0 ? 95 : 140}, c.position, c.hp, c.hp_at, 1
          FROM users u, characters c WHERE u.login = 'druzyna${index}${stamp}' AND c.name = '${name}'`,
      ]),
      `INSERT INTO parties (leader_id, created_at) SELECT id, 1 FROM characters WHERE name = '${name}'`,
      `INSERT INTO party_members (character_id, party_id, joined_at) SELECT id, ${partyOwn}, 1 FROM characters WHERE name = '${name}'`,
      ...mates.map((mate, index) => `INSERT INTO party_members (character_id, party_id, joined_at) SELECT id, ${partyOwn}, ${index + 2} FROM characters WHERE name = '${mate}'`),
      `INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options)
        SELECT id, 'hunt', 'frozen-caves', 240, ${Date.now() - 600000}, ${Date.now() + 12000000}, 'layout', hp, json_object('party', json_object('id', ${partyOwn}, 'trip', ${Date.now() - 600000}, 'copies', json('true')))
        FROM characters WHERE name = '${mates[0]}'`,
      `INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, options)
        SELECT id, 'jewels', 'system-gem-works', 1800, ${Date.now()}, ${Date.now() + 30 * 3600000}, 'layout', hp, '{}' FROM characters WHERE name = '${mates[1]}'`,
    ].join('; '),
  );
  // The Arena's Karty (where CARDS is on): the first reserve's deck, the
  // starter cards at their top level, so it is a rival there; a match it
  // lost against the character's deck, among its deck's defences; and the
  // character's card rating in five digits, on this week's card table (its
  // Monday and month in Polish time, as src/engine/quests.js counts them).
  if (!SHEETS['#/encyklopedia/cards']) delete TABS['#/osada/arena/table'];
  else if ((await api('GET', '/api/settlement/arena/teams')) >= 400) TABS['#/osada/arena/table'] = TABS['#/osada/arena/table'].filter((one) => !TEAM_TABS.includes(one));
  if (TABS['#/osada/arena/table']) {
    const starter = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/cards.json'), 'utf8')).starter.monsters;
    const rival = `(SELECT id FROM characters WHERE name = 'Rezerwowy${stamp}0')`;
    const own = `(SELECT id FROM characters WHERE name = '${name}')`;
    const sinceMonday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Warsaw', weekday: 'short' }).format(new Date()));
    const monday = new Date(`${day}T12:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - sinceMonday);
    const [year, month] = day.split('-').map(Number);
    sql(
      [
        ...starter.map((monster) => `INSERT INTO cards (character_id, monster_id, copies, created_at) VALUES (${rival}, '${monster}', 5, 1)`),
        `INSERT INTO card_decks (character_id, cards, updated_at) VALUES (${rival}, '${JSON.stringify(starter)}', 1)`,
        `INSERT INTO card_arena_ratings (character_id, rating, season, week) VALUES (${own}, 12345, ${year * 12 + month - 1}, '${monday.toISOString().slice(0, 10)}')`,
        `INSERT INTO card_arena_results (attacker_id, defender_id, created_at, result, rounds, attacker_change, defender_change, attacker_rating, defender_rating)
          VALUES (${rival}, ${own}, ${Date.now()}, 'loss', 12, -16, 8, 9984, 12345)`,
      ].join('; '),
    );
    // The duels' table of the week (1707 B, 12.12.2026): the character on it
    // with a rating in five digits, under its league's line. The season by
    // the month of the week's Monday (duelSeason, 1708 A).
    sql(`INSERT OR REPLACE INTO arena_ratings (character_id, rating, season, week) VALUES (${own}, 12345, ${monday.getUTCFullYear() * 12 + monday.getUTCMonth()}, '${monday.toISOString().slice(0, 10)}')`);
    // The leagues hold fifty class levels each, and here too few people are at
    // the character's for one, so the week's are set as in a full game: its own
    // the eighth, with the longest line over a table, and the same for the teams
    // below.
    for (const arena of ['duels', 'teams']) {
      sql(`INSERT OR REPLACE INTO arena_leagues (arena, week, floors) VALUES ('${arena}', '${monday.toISOString().slice(0, 10)}', '[[400,449],[350,399],[300,349],[250,299],[200,249],[150,199],[100,149],[50,99],[1,49]]')`);
    }
    // The Arena drużynowa (where TEAM_ARENA is on): the team rating in five
    // digits on this week's team table, and a defence the team won against
    // the first reserve's, with no fight kept to play back.
    if (TABS['#/osada/arena/table'].includes(TEAM_TABS[0])) {
      sql(
        [
          `INSERT OR REPLACE INTO team_arena_ratings (character_id, rating, season, week) VALUES (${own}, 12345, ${year * 12 + month - 1}, '${monday.toISOString().slice(0, 10)}')`,
          `INSERT INTO team_arena_fights (attacker_id, defender_id, created_at, result, attacker_change, defender_change, attacker_rating, defender_rating, seed)
            VALUES (${rival}, ${own}, ${Date.now()}, 'loss', -16, 8, 9984, 12345, 'layout')`,
        ].join('; '),
      );
    }
  }
  // The Stół rozbiórki built, with long names and big numbers: three orders
  // in its queue, one at work, and a stack left on the Materiały tab.
  const materials = { 'material:common': 12345, 'material:rare': 9876, 'material:mythic': 1234, 'material:epic': 987 };
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'craft-table', 10, 0, 1 FROM characters WHERE name = '${name}'`);
  sql(`UPDATE characters SET materials = '${JSON.stringify(materials)}' WHERE name = '${name}'`);
  if ((await api('POST', '/api/craft/materials', { keys: Object.keys(materials).slice(0, 3) })) >= 400) throw new Error('Stół nie przyjął materiałów.');
  // The Skup złomu at its top level, so its counter sells every part (#330).
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'scrap-bench', 10, 0, 1 FROM characters WHERE name = '${name}'`);
  // The Kwatery built, with a companion hired from the Karczma.
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarters', 3, 0, 1 FROM characters WHERE name = '${name}'`);
  const { settlement } = await page.evaluate(() => fetch('/api/settlement').then((response) => response.json()));
  const candidate = settlement?.companions?.candidates?.[0];
  if (!candidate || (await api('POST', '/api/settlement/hire', { candidateId: candidate.id })) >= 400) throw new Error('Nie udało się zwerbować towarzysza.');
  // A build under way, for its countdowns (the camp's map, the top bar, the
  // construction panel): in 0.3.92–0.3.93 the one on the map broke into
  // three lines in its narrow frame (0.3.94). The Kamieniołom to level 2.
  sql(`INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'quarry', 2, ${Date.now() - 600000}, ${Date.now() + 16932000} FROM characters WHERE name = '${name}'`);
  // An item whose „Jakość” the Pustelnik draws anew (HERMIT_QUALITY), of the longest name:
  // the numbers of those below are larger than any base can draw, so they have none.
  const engine = await import('../src/engine/index.js');
  const { loadData } = await import('./validate-data.mjs');
  const game = engine.buildContent(loadData());
  // The Koło Fortuny of the day as a character of level 230 has it: nineteen prizes, one of them
  // won, the highest stakes, and eleven horseshoes, one of them „na zapas”.
  const spinner = { classId: 'warrior', classLevel: 250 };
  const wheel = { day: engine.casinoDay(Date.now(), game).key, basis: { ...spinner, level: 230, sellBonus: 1, tanneryPremium: 0.3, places: engine.weakestPlaces([], spinner, game), core: true }, won: [2], shoes: 11 };
  sql(`UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.casino', json('${JSON.stringify(wheel)}')) WHERE name = '${name}'`);
  const drawn = engine.generateItem({ baseId: 'wawel-dragon-tooth', level: 146, rarityId: 'unique', affixIds: ['bear', 'aurochs'] }, engine.createRng('layout'), game);
  Object.assign(drawn, { upgrade: 10, stars: 3, affixes: drawn.affixes.map((affix, index) => ({ ...affix, monster: ['black-grimoire', 'tick'][index] })) });
  sql(`INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, '${JSON.stringify(drawn)}', 1 FROM characters WHERE name = '${name}'`);
  // Three amulets of one name and big numbers in the bag, one of them put on
  // the companion, for its amulet's slot on its page and the comparison. The
  // last at +10 and raised by the Kowal in both ways: "przekuty u Żelisława" at
  // the end of its line and "Bez ulepszeń" over its comparison (#331, #332); the
  // others under the character's level, for the Kowal's raise of it (28.12.2026). Siła
  // and Intelekt on it, as one of them is no stat of any class: „Za darmo”
  // beside „Nosi …” in the Zaklinaczka's list whatever the companion's class.
  for (const [index, affixes] of [[{ stat: 'strength', value: 9876 }, { stat: 'vitality', value: 8765 }], [{ stat: 'dexterity', value: 7654 }, { stat: 'perception', value: 6543 }], [{ stat: 'endurance', value: 5432 }, { stat: 'strength', value: 4321 }, { stat: 'intellect', value: 3210 }]].entries()) {
    const data = JSON.stringify({ base: 'amulet', slot: 'amulet', level: index === 2 ? 146 : 122, rarity: 'legendary', affixes, implicit: { stat: 'will', value: 4321 }, ...(index === 2 && { upgrade: 10, raised: true, leveled: { level: 122, upgrade: 10, stars: 0 } }) });
    sql(`INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, '${data}', 1 FROM characters WHERE name = '${name}'`);
  }
  const hired = (await page.evaluate(() => fetch('/api/settlement').then((response) => response.json()))).settlement?.companions?.hired?.[0];
  const bag = (await page.evaluate(() => fetch('/api/character').then((response) => response.json()))).character?.bag ?? [];
  const amulet = bag.find((item) => item.slot === 'amulet' && hired?.wearable?.includes(item.id));
  if (!amulet || (await api('POST', '/api/settlement/equip', { companionId: hired.id, itemId: amulet.id })) >= 400) throw new Error('Towarzysz nie założył amuletu.');
  // An offer at the Targowisko by the member of the longest name, for the
  // frame of who of the character's companions can wear an item (the
  // author, 1.12.2026: „Może założyć: x i y”; market.js wearersFrame): a
  // necklace of the last Tier above the lock, so the companion's line is the
  // longest it gets („Jeszcze nie: … (od 250. poziomu klasy i od 300.
  // poziomu postaci albo klasy)”). SHEETS opens it. It ends in two
  // hours, so the offers of older runs do not pile up on the list.
  const necklace = JSON.stringify({
    base: 'dzidzilela-necklace',
    slot: 'amulet',
    level: 350,
    rarity: 'divine',
    // At +10 and raised by the Kowal: its line the longest it gets on the
    // list, "przekuty u Żelisława" last (#332).
    upgrade: 10,
    raised: true,
    affixes: [{ stat: 'strength', value: 98765 }, { stat: 'vitality', value: 87654 }],
    implicit: { stat: 'will', value: 76543 },
  });
  sql(
    `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, item, start_price, buy_now, created_at, ends_at)
      SELECT id, user_id, name, 'item', NULL, 1, '${necklace}', 987654321, 1987654321, ${Date.now()}, ${Date.now() + 2 * 3600000} FROM characters WHERE name = '${marked}'`,
  );
  // St John's wort for the page of herbs: by the piece twice, cheap enough to
  // buy, once only as a whole and once by an auction; and the character's own
  // trade in the biggest numbers (its page "Moje oferty"): an offer by the
  // piece half sold, its gold and a stack back from another to collect, a bid
  // overbid, and the lines of its history.
  const herbOffer = (count, start, buyNow, { piece = null, by = marked, takings = 0 } = {}) =>
    sql(
      `INSERT INTO market_offers (seller_id, seller_user_id, seller_name, kind, good, count, start_price, buy_now, created_at, ends_at, piece_price, listed, takings)
        SELECT id, user_id, name, 'herb', 'st-johns-wort', ${count}, ${start}, ${buyNow}, ${Date.now()}, ${Date.now() + 2 * 3600000}, ${piece}, ${piece === null ? 'NULL' : takings > 0 ? count * 2 : count}, ${takings} FROM characters WHERE name = '${by}'`,
    );
  herbOffer(98765, 98765, 98765, { piece: 1 });
  herbOffer(123456, 987654, 987654, { piece: 8 });
  herbOffer(98765, 87654321, 87654321);
  herbOffer(98765, 12345678, 'NULL');
  herbOffer(123456, 98764800, 98764800, { piece: 800, by: name, takings: 98764800 });
  const ownOffer = `SELECT MAX(id) FROM market_offers WHERE seller_name = '${name}'`;
  sql(`INSERT INTO market_parcels (character_id, offer_id, kind, count, reason, price, created_at) SELECT id, (${ownOffer}), 'gold', 97777152, 'sold', 98764800, ${Date.now()} FROM characters WHERE name = '${name}'`);
  sql(`INSERT INTO market_parcels (character_id, offer_id, kind, good, count, reason, price, created_at) SELECT id, NULL, 'herb', 'st-johns-wort', 98765, 'returned', 0, ${Date.now()} FROM characters WHERE name = '${name}'`);
  sql(`INSERT INTO market_bids (offer_id, character_id, amount, created_at) SELECT (SELECT MAX(id) FROM market_offers WHERE start_price = 987654321), id, 987654321, ${Date.now()} FROM characters WHERE name = '${name}'`);
  sql(`UPDATE market_offers SET bid = 1087654321, bids = 12 WHERE start_price = 987654321 AND seller_name = '${marked}'`);
  for (const [event, price, gold] of [['sold', 98764800, 97777152], ['lost', 1087654321, 987654321]]) {
    sql(`INSERT INTO market_log (character_id, event, other_name, kind, good, count, price, gold, created_at) SELECT id, '${event}', '${marked}', 'herb', 'st-johns-wort', 98765, ${price}, ${gold}, ${Date.now()} FROM characters WHERE name = '${name}'`);
  }
  // Its own page (companion-page.js, 1287 B) after the Kwatery, and on it
  // its amulet's slot: the amulet worn with its card, and the bag's two
  // others with the comparison and what each would change in its numbers.
  const page_ = `#/towarzysz/${encodeURIComponent(hired.id)}`;
  SCREENS.splice(SCREENS.indexOf('#/oboz/quarters') + 1, 0, page_);
  TRANSLATED.add(page_);
  SHEETS[page_] = [
    { name: 'Amulet', tap: '[data-guide="companion-slot-amulet"]', ready: '.item-list:has(.wear-choice)', words: true },
    { name: 'porównanie', tap: '#sheet .item-list > li:first-child .wear-choice > summary', ready: SIMPLE ? '.wear-choice[open] .simple-more' : '.wear-choice[open] .preview-list', words: true },
    // Its weapon's slot, with the way to the Zaklinaczka under the Kowadło
    // (1.12.2026), as on the character's own item card.
    { name: 'Broń', anew: true, tap: '[data-guide="companion-slot-weapon"]', ready: '.compare a.way-row[href="#/osada/enchanter"]', words: true },
  ];
  // A sword at +10 with three of the Zaklinaczka's stars and big numbers, and
  // her relation at Zaufany, for her "Gwiazdki" (ascension, 1180 B–1184 A),
  // the name with its stars and the tile's "+10★3". The other residents'
  // relations for their cards' bars (20.11.2026): Szczęsny's halfway to Stały
  // klient, Jagna's just below Zaufany with the longest line of what it
  // gives, Gościwit's at the top in seven digits, Zbylut's just below
  // Przyjaciel and the sołtys's below Znajomy.
  const starred = JSON.stringify({ base: 'karabela', slot: 'weapon', level: 146, rarity: 'legendary', upgrade: 10, stars: 3, damage: { min: 98765, max: 123456 }, affixes: [{ id: 'bear', kind: 'prefix', stat: 'strength', value: 9876 }] });
  sql(`INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, '${starred}', 1 FROM characters WHERE name = '${name}'`);
  // Jubilerstwo's „Oprawianie” (20.11.2026): the longest name an item gets
  // („Czarnoksięski Ząb Smoka Wawelskiego Wielkiego Kleszcza +10”, its stars
  // after it), divine with a Rubin in it, the first in „Z plecaka”, and the
  // gems by the hundred thousand at the profession's last level, which
  // shows them all.
  const longest = JSON.stringify({
    base: 'wawel-dragon-tooth',
    slot: 'offhand',
    level: 146,
    rarity: 'divine',
    upgrade: 10,
    stars: 3,
    gem: 'ruby',
    implicit: { stat: 'dexterity', value: 123456 },
    affixes: [
      { id: 'bear', monster: 'black-grimoire', kind: 'prefix', stat: 'dexterity', value: 98765 },
      { id: 'aurochs', monster: 'tick', kind: 'suffix', stat: 'strength', value: 87654 },
    ],
  });
  sql(`INSERT INTO items (character_id, slot, data, created_at) SELECT id, NULL, '${longest}', 1 FROM characters WHERE name = '${name}'`);
  // Two orders waiting in the character's queue, which stands (3197): a gem
  // for an item of the longest name, and many hours of brewing.
  for (const [kind, place, minutes, options] of [
    ['jewels', 'system-lapidary', 240, { set: true, gem: 'diamond', item: 0, itemName: 'Gadożerczy Naszyjnik Najdłuższych Imion Świata Ponad Światami' }],
    ['potions', 'system-workshop', 600, { recipe: 'greater-healing', count: 120, herbs: {}, ingredients: {} }],
  ]) {
    sql(
      `INSERT INTO work_orders (character_id, worker, kind, region_id, minutes, span, seed, options, added_at) SELECT id, 0, '${kind}', '${place}', ${minutes}, ${minutes * 60000}, 'queue-${kind}', '${JSON.stringify(options)}', 1 FROM characters WHERE name = '${name}'`,
    );
  }
  // And an Awatar who does nothing, with „Powtórz ostatnie” under it and in
  // its queue (29.12.2026): many pieces of the longest name.
  const lastWorks = { w1: { kind: 'items', base: 'jungingen-misericorde', rarity: 'legendary', count: 120 } };
  sql(`UPDATE characters SET avatar_at = COALESCE(avatar_at, 1), prefs = json_set(CASE WHEN json_valid(prefs) THEN prefs ELSE '{}' END, '$.works', json('${JSON.stringify(lastWorks)}')) WHERE name = '${name}'`);
  const gems = { quartz: 123456, agate: 234567, amethyst: 345678, emerald: 456789, sapphire: 567890, ruby: 678901, diamond: 987654 };
  sql(`UPDATE characters SET minerals = '${JSON.stringify(gems)}', professions = json_set(COALESCE(professions, '{}'), '$.jewelcrafting', json('{"level":200,"xp":0}')) WHERE name = '${name}'`);
  // The bag's six tabs with big numbers (24.11.2026): the herbs in their
  // own tab, with room for them in the Magazyn at its last level, and the
  // Spiżarnia's dishes over the fish and crops, each group under its
  // heading.
  sql(`INSERT INTO buildings (character_id, building_id, level, started_at, ends_at) SELECT id, 'loot-shed', 10, 0, 1 FROM characters WHERE name = '${name}'`);
  const herbs = { comfrey: 834, mugwort: 222, nettle: 129, plantain: 49 };
  const pantry = { roach: 12345, perch: 567, turnip: 23456, 'baked-turnip': 3, 'pea-soup': 2, zurek: 123 };
  sql(`UPDATE characters SET herbs = '${JSON.stringify(herbs)}', pantry = '${JSON.stringify(pantry)}' WHERE name = '${name}'`);
  // The Skrzynia Konta's Spiżarnia (#328, 13.12.2026): a dish and a fish in
  // the chest with big numbers, the fish one the character has too.
  // And materials there, beside those on the Stół rozbiórki (above).
  for (const [kind, good, count] of [['pantry', 'zurek', 98765], ['pantry', 'roach', 1234567], ['material', 'material:common', 1234567], ['material', 'material:epic', 98765]]) {
    sql(`INSERT INTO chest_goods (user_id, character_id, kind, good, count) SELECT user_id, id, '${kind}', '${good}', ${count} FROM characters WHERE name = '${name}'`);
  }
  // The Skrzynia Gildii full (28.12.2026): two items and a dish wait for the character, one
  // of its own waits for the member of the longest name, who left the rest for all, and
  // goods by the million, some for that member; then the last moves with that name.
  {
    const id = (one) => `(SELECT id FROM characters WHERE name = '${one}')`;
    const guild = `(SELECT guild_id FROM guild_members WHERE character_id = ${id(name)})`;
    const { capacity } = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/guilds.json'), 'utf8')).chest;
    const left = (data, by, forOne) => `(${guild}, '${data}', 1, ${id(by)}, '${by}', ${forOne ? id(forOne) : 'NULL'}, ${Date.now() - 3600000})`;
    const goods = (kind, key, count) => JSON.stringify({ goods: { kind, key, count, traded: 0 } });
    const move = (kind, who, forOne, data) => `(${guild}, '${kind}', '${who}', ${forOne ? `'${forOne}'` : 'NULL'}, '${data}', ${Date.now() - 3600000})`;
    sql(
      [
        `INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, for_id, put_at) VALUES ${[
          left(longest, marked, name),
          left(starred, marked, name),
          left(longest, name, marked),
          left(goods('pantry', 'zurek', 98765), marked, name),
          left(goods('pantry', 'roach', 1234567), marked),
          left(goods('pantry', 'zurek', 87654), marked, marked),
          left(goods('material', 'material:common', 1234567), marked),
          left(goods('material', 'material:epic', 98765), name, marked),
        ].join(', ')}`,
        `WITH RECURSIVE n(i) AS (SELECT 4 UNION ALL SELECT i + 1 FROM n WHERE i < ${capacity})
          INSERT INTO guild_chest (guild_id, data, created_at, put_by, put_by_name, put_at) SELECT ${guild}, CASE i % 3 WHEN 0 THEN '${longest}' ELSE '${starred}' END, 1, ${id(marked)}, '${marked}', ${Date.now() - 7200000} FROM n`,
        `INSERT INTO guild_chest_log (guild_id, kind, name, for_name, data, created_at) VALUES ${[
          move('war', '', null, longest),
          move('put', marked, null, starred),
          move('take', marked, null, goods('material', 'material:common', 1234567)),
          move('put', name, marked, longest),
        ].join(', ')}`,
      ].join('; '),
    );
  }
  const relations = { enchantress: 760, gamehost: 180, herbalist: 699, merchant: 1234567, innkeeper: 1399, headman: 30 };
  const setRelations = Object.entries(relations)
    .map(([resident, points]) => `'$.${resident}', ${points}`)
    .join(', ');
  sql(
    `UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.relations', json_set(COALESCE(json_extract(settlement, '$.relations'), '{}'), ${setRelations})) WHERE name = '${name}'`,
  );
  // The World Boss of its band on its tab of the Walka (world-boss.js;
  // 1222–1226 A): Kamienna Baba of the levels 126–150, with HP in ten digits and two
  // attacks left today; the best ten of the boss, the member of the longest
  // name first, then the guild's reserve, and the character 12th with nine
  // digits of damage; the boss of the period before fallen by its blow, its
  // chest waiting with the last blow's part and the title of the first
  // place, which the member of the longest name wears in the Ranking too.
  // The periods' keys as the server has them (worldBossPeriod: weeks, then
  // 3 days from 27.11.2026).
  const period = engine.worldBossPeriod(Date.now(), game);
  const weekOf = (back) => (back === 0 ? period : engine.worldBossPeriod(period.startsAt - 1, game)).key;
  const now = Date.now();
  const own = `(SELECT id FROM characters WHERE name = '${name}')`;
  const boss = (back) => `(SELECT id FROM world_bosses WHERE week = '${weekOf(back)}' AND region = 'pine-dunes')`;
  // The band's bosses of these two weeks made anew on each run, with whom
  // they had (the local D1 keeps those of the run before).
  const bands = `SELECT id FROM world_bosses WHERE region = 'pine-dunes' AND week IN ('${weekOf(0)}', '${weekOf(1)}')`;
  sql(
    [
      `DELETE FROM world_boss_titles WHERE boss_id IN (${bands})`,
      `DELETE FROM world_boss_fighters WHERE boss_id IN (${bands})`,
      `DELETE FROM world_bosses WHERE id IN (${bands})`,
      `INSERT INTO world_bosses (week, region, boss, players, level, max_hp, hp, created_at) VALUES ('${weekOf(0)}', 'pine-dunes', 'wb-stone-baba', 12345, 141, 9876543210, 4567890123, ${now})`,
      `INSERT INTO world_bosses (week, region, boss, players, level, max_hp, hp, created_at, fallen_at, fallen_by) SELECT '${weekOf(1)}', 'pine-dunes', 'wb-stone-baba', 12345, 141, 9876543210, 0, ${now}, ${now - 3 * 86400000}, id FROM characters WHERE name = '${name}'`,
      `INSERT INTO world_boss_fighters (week, character_id, boss_id, damage, hits, day, day_hits, created_at) SELECT '${weekOf(0)}', id, ${boss(0)}, 987654321, 21, '${day}', 1, ${now} FROM characters WHERE name = '${marked}'`,
      `INSERT INTO world_boss_fighters (week, character_id, boss_id, damage, hits, day, day_hits, created_at)
        SELECT '${weekOf(0)}', id, ${boss(0)}, 900000000 - id, 18, '${day}', 3, ${now} FROM characters WHERE name LIKE 'Rezerwowy${stamp}%'`,
      `INSERT INTO world_boss_fighters (week, character_id, boss_id, damage, hits, day, day_hits, created_at) SELECT '${weekOf(0)}', ${own}, ${boss(0)}, 123456789, 13, '${day}', 1, ${now}`,
      `INSERT INTO world_boss_fighters (week, character_id, boss_id, damage, hits, day, day_hits, created_at) SELECT '${weekOf(1)}', ${own}, ${boss(1)}, 1987654321, 21, '${weekOf(1)}', 3, ${now}`,
      `INSERT INTO world_boss_titles (boss_id, character_id, place, until, created_at) SELECT ${boss(1)}, ${own}, 1, ${now + 4 * 86400000}, ${now}`,
      `INSERT INTO world_boss_titles (boss_id, character_id, place, until, created_at) SELECT ${boss(1)}, id, 2, ${now + 4 * 86400000}, ${now} FROM characters WHERE name = '${marked}'`,
    ].join('; '),
  );
  // The picture for "Dołącz zrzut ekranu": a PNG drawn on a canvas, of a
  // computer screen's shape and wider than any sheet, so that its preview
  // has to fit itself in.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 1280;
    canvas.height = 720;
    const draw = canvas.getContext('2d');
    draw.fillStyle = '#2f4a2a';
    draw.fillRect(0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const picture = { name: 'zrzut-ekranu.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
  // Where the Gildia is a board (GUILD_BOARD, 1348 A): the Skrzynia Sławy's
  // sheet from the Sława tygodnia over the board, and the guild's sieges of
  // this week laid around the moment (tools/siege-scene.cjs, 1376–1414):
  // the attack on its fifth turn, with the Oblężenie's order sheet on the
  // character's order, then the playback of the first clash of the turn
  // before (1388 A) and a machine's donation sheet (1379 A); and the
  // defence at the Sala Narad (?siege=defend, 1388 C), with its "Jak to
  // działa?" open and the sheet of the guild's champions from "Ustaw
  // czempionów".
  const here = await page.evaluate(() => fetch('/api/content').then((response) => response.json()));
  // Najazdy (where INVASIONS is on): the character with its Szczelina open and
  // big numbers of Odłamki and Honor; within its reach the exploration of the
  // Drużyna's member of the longest name, with two who went along; one
  // invasion of its own won and waiting to be claimed, one defence lost and a
  // fight with an echo won, each with all that it brings or takes; and the
  // line of the next echo with its window. On the rewards' page the windows of
  // the frame and of the steed, which walks in its own.
  if (here.invasions) {
    const looks = { classId: 'archer', appearance: 'female', skin: 'fair', evolution: null, outfit: null, form: null };
    const party = [{ kind: 'companion', name: 'Dobrogniewa', classId: 'archer', appearance: 'female', form: null }, { kind: 'companion', name: 'Wszechsława', classId: 'mage', appearance: 'female', form: null }];
    const toll = { gold: 987654, materials: { 'material:common': 123, 'material:rare': 45, 'material:unique': 6 } };
    const of = (who) => `(SELECT id FROM characters WHERE name = '${who}')`;
    const kept = ({ target, invader, winner, seed, echo = null, done = null }) => `INSERT INTO invasions (target_id, seed, invader_id, echo, day, created_at, ratio, invader, winner, settled_at, prize, target_done_at)
      VALUES (${of(target)}, '${seed}', ${invader ? of(invader) : 'NULL'}, ${echo ? of(echo) : 'NULL'}, '2026-01-01', 1, 1.2, '${JSON.stringify({ fighter: {}, look: looks, level: 147 })}', '${winner}', ${Date.now() - (echo ? 1800000 : 3600000)}, '${JSON.stringify({ honor: 24, shards: 24, ...(echo ? { chest: { ...toll, item: null } } : { toll }) })}', ${done})`;
    sql(
      [
        ...[name, mates[0]].map((who) => `INSERT OR REPLACE INTO rifts (character_id, open, chosen_at, honor, shards) VALUES (${of(who)}, 1, 1, 98765, 98765)`),
        `INSERT OR REPLACE INTO rift_trips (character_id, seed, level, power, party) VALUES (${of(mates[0])}, 'layout', 146, 1, '${JSON.stringify(party)}')`,
        // How it ends, for the trial fights of its window (getTarget in
        // src/server/invasions.js).
        `INSERT OR REPLACE INTO hunt_runs (character_id, seed, hunt) VALUES (${of(mates[0])}, 'layout', '${JSON.stringify({ result: 'success', hpEnd: 60, maxHp: 100, manaEnd: null, companions: [], partners: [], potionsUsed: {}, events: [] })}')`,
        kept({ target: mates[1], invader: name, winner: 'invader', seed: 'layout-won' }),
        kept({ target: name, invader: mates[1], winner: 'invader', seed: 'layout-lost', done: 1 }),
        kept({ target: name, echo: mates[1], winner: 'target', seed: 'layout-echo', done: 1 }),
      ].join('; '),
    );
    // As strong as the character itself, found by trying: one too strong for
    // it, or too weak, is not on its list. The same member's of a check before
    // this one, still under way, will do: the list shows twelve at most.
    const reached = () => page.evaluate((mate) => fetch('/api/invasions').then((response) => response.json()).then((data) => data.invasions.targets.some((one) => one.name.startsWith(mate))), mates[0].slice(0, -stamp.length));
    for (let power = 500; power < 1e6 && !(await reached()); power *= 1.8) sql(`UPDATE rift_trips SET power = ${Math.round(power)} WHERE seed = 'layout' AND character_id = ${of(mates[0])}`);
    SCREENS.splice(SCREENS.indexOf('#/postrach'), 0, '#/najazdy', '#/najazdy/nagrody');
    TRANSLATED.add('#/najazdy').add('#/najazdy/nagrody');
    const square = (id) => `[data-square="${id}"]`;
    SHEETS['#/najazdy'] = [
      { name: 'do odebrania', tap: '.rift-row--claim', ready: '.rift-spoils', words: true },
      { name: 'wyprawa', anew: true, tap: '.rift-list button.rift-row:not(.rift-row--claim) >> nth=0', ready: '.rift-who', words: true },
      { name: 'Walki', anew: true, tap: square('rift-fights'), ready: '.rift-row', words: true },
      { name: 'wynik echa', tap: '#sheet button.rift-row >> nth=0', ready: '.rift-who', words: true },
      { name: 'Echo', anew: true, tap: '.rift-echo', ready: '.sheet-title', words: true },
      { name: 'Zasady', anew: true, tap: square('rift-rules'), ready: '.how-list', words: true },
      { name: 'Szczelina', anew: true, tap: square('rift-gate'), ready: '.sheet-title', words: true },
    ];
    SHEETS['#/najazdy/nagrody'] = [
      { name: 'ramka', tap: '.rift-good >> nth=2', ready: '.portrait-frame', words: true },
      { name: 'rumak', anew: true, tap: '.rift-good >> nth=4', ready: '.rift-good-ride', words: true },
    ];
  }
  if (here.guildBoard) {
    SHEETS['#/gildia'] = [
      { name: 'Skrzynia Sławy', tap: '.fame-strip', ready: '.fame-tiers', words: true },
      { name: 'wszystkie progi', tap: '#sheet .fame-tiers-more', ready: '.fame-tiers-more[aria-expanded="true"]', words: true },
      // The window of the guild's crest (crest-window.js, 3460), for its leader.
      { name: 'Herb Gildii', anew: true, tap: '.crest-change', ready: '.crest-window', words: true },
      // Its description (descriptions.js): all of it on the page itself, and the
      // window its leader writes it in, which only its own buttons close.
      { name: 'cały opis', within: '.guild-description', anew: true, tap: '.guild-description .quiet-button:first-child', ready: '[aria-expanded="true"]', words: true },
      { name: 'Opis gildii', tap: '.guild-description .quiet-button:last-child', ready: '#description', words: true },
      { name: 'Anuluj', within: '.guild-description', tap: '#sheet .sheet-actions > button:first-child', ready: '.quiet-button' },
    ];
    // A member's card with its description under its title, over its buttons.
    SHEETS['#/gildia/members'].push({ name: 'karta postaci', anew: true, tap: `.friend .chat-name:text-is("${marked}")`, script: true, ready: '.profile-friend', words: true });
    sql(rivalsSql(stamp).join('; '));
    // The Opiekun Grodu, where it has the Oblężenia's place (GUILD_KEEPER): a grown one with
    // everything on its page at once (tools/keeper-scene.cjs), its windows, the last night
    // and the last fight to watch.
    if (here.guildBoard.places.some(({ parts }) => parts.includes('keeper'))) {
      sql((await keeperSql({ leader: name, helpers: [marked, `Rezerwowy${stamp}0`, `Rezerwowy${stamp}1`], now: Date.now() })).join('; '));
      const keeper = '#/gildia/keeper';
      SCREENS.splice(SCREENS.indexOf('#/gildia/siege'), 1, keeper);
      TRANSLATED.add(keeper);
      const link = (index, name_, ready) => ({ name: name_, anew: true, tap: `.gate-links .gate-link >> nth=${index}`, script: true, ready, words: true });
      SHEETS[keeper] = [
        { name: 'Nakarm', tap: '[data-guide="keeper-food"]', script: true, ready: '.keeper-grows', words: true },
        { name: 'Nocna straż', anew: true, tap: '.keeper-watch', script: true, ready: '.keeper-night-heading', words: true },
        { name: 'oglądanie', tap: '#sheet[open] .button--system', script: true, ready: '.keeper-hud', timeout: 15000, words: true },
        { name: 'walka', anew: true, tap: '.keeper-duel', script: true, ready: '.keeper-hud', timeout: 15000, words: true },
        link(0, 'kto pomaga', '.keeper-helper'),
        link(1, 'Następne pokolenie', '.button--system'),
        link(2, 'Wychowani', '.keeper-raised-list'),
        link(3, 'premie', '.keeper-helper'),
        link(4, 'imię', '.keeper-name-form'),
        link(5, 'zasady', '.how-list'),
        { name: 'rozwój', anew: true, tap: '.keeper-grow-tile', script: true, ready: '.keeper-growth-top', words: true },
        { name: 'rynsztunek', tap: '#sheet[open] .keeper-skill >> nth=4', script: true, ready: '.keeper-skill-needs', words: true },
        { name: 'wpłata na rynsztunek', tap: '#sheet[open] .keeper-skill-line .button', script: true, ready: '.keeper-give', words: true },
      ];
    } else {
      sql(siegeSql({ leader: name, members: [...Array.from({ length: 15 }, (_, index) => `Rezerwowy${stamp}${index}`), marked], stamp, now: Date.now(), defendAt: 'hall' }).join('; '));
      SHEETS['#/gildia/siege'] = [
        { name: 'rozkaz', tap: '.siege-give, .siege-change', ready: '.siege-sheet-summary', words: true },
        { name: 'starcie', anew: true, tap: '.siege-pair-watch', script: true, ready: '.arena', timeout: 15000, words: true },
        { name: 'wpłata', anew: true, tap: '.siege-machine-donate', script: true, ready: '.siege-donate-sheet', words: true },
      ];
      const hall = '?siege=defend#/gildia/siege';
      SCREENS.splice(SCREENS.indexOf('#/gildia/siege') + 1, 0, hall);
      TRANSLATED.add(hall);
      FOLDS[hall] = '.siege details:not([open]) > summary';
      SHEETS[hall] = [{ name: 'czempioni', tap: '.siege-champions-set', script: true, ready: '.siege-champions-sheet .siege-champions-save', words: true }];
    }
    // Its Forum (guild-forum.js, where GUILD_FORUM is on): a guide with the longest
    // title the game allows, pinned, with an address, long words and many answers, two of
    // them by its members, one of the longest name; then the windows of a new topic, of the
    // topic in its leader's hand and of someone else's post.
    if (here.guildBoard.places.some(({ parts }) => parts.includes('forum'))) {
      sql('UPDATE chat_messages SET created_at = created_at - 60000');
      // Its words, as somebody would write them in the page's language.
      const written = {
        pl: { title: 'Wszystko o oblężeniach, które prowadzimy razem: rozkazy, machiny, zwiad i czempioni', plan: 'Plan na cały tydzień', long: 'Najdłuższesłowobezprzerwy', line: 'Tura trwa cztery godziny i w każdej masz jeden rozkaz. ', answers: ['Dzięki, w końcu wszystko w jednym miejscu.', 'Dopiszesz jeszcze obronę?'] },
        en: { title: 'All about the sieges we lead together: orders, machines, scouting and champions', plan: 'The plan for the whole week', long: 'Thelongestwordwithoutabreak', line: 'A turn takes four hours, and you have one order in each. ', answers: ['Thanks, everything in one place at last.', 'Will you add the defence too?'] },
      }[LANG];
      const guide = { kind: 'guide', title: written.title.slice(0, 80), text: `${written.answers[0]}\n\n[${written.plan}](https://insightrpg.com/#/gildia/siege)\n\n${written.long.repeat(6)}\n\n${written.line.repeat(12)}` };
      await api('POST', '/api/chat/rules');
      const topic = await page.evaluate((body) => fetch('/api/guild/forum/topics', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then((response) => response.json()), guide);
      if (!topic.id || (await api('POST', '/api/guild/forum/topics/pin', { topic: topic.id })) >= 400) throw new Error(`Nie powstał temat na Forum: ${JSON.stringify(topic)}`);
      const answer = (who, text) => `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'forum:${topic.id}', user_id, id, name, level, class_id, '${text}', ${Date.now() - 86400000} FROM characters WHERE name = '${who}'`;
      sql([answer(marked, written.answers[0]), answer(`Rezerwowy${stamp}0`, written.answers[1]), `UPDATE guild_topics SET answers = 1234, last_id = (SELECT MAX(id) FROM chat_messages WHERE channel = 'forum:${topic.id}'), last_at = ${Date.now()} WHERE id = ${topic.id}`].join('; '));
      // The newest announcement, by the member of the longest name, on the card over the
      // gród (guild-notice.js): read already, so its window does not open over the page.
      sql(
        [
          `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'notice:' || m.guild_id, c.user_id, c.id, c.name, c.level, c.class_id, '${guide.text}', ${Date.now() - 86400000} FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${marked}'`,
          `INSERT INTO guild_topics (guild_id, kind, title, user_id, created_at, first_id, last_id, last_at) SELECT m.guild_id, 'notice', '${guide.title}', w.user_id, w.created_at, w.id, w.id, w.created_at FROM chat_messages w JOIN guild_members m ON w.channel = 'notice:' || m.guild_id AND m.character_id = w.character_id JOIN characters c ON c.id = m.character_id WHERE c.name = '${marked}'`,
          `UPDATE characters SET chat_seen = json_set(COALESCE(chat_seen, '{}'), '$.notice', (SELECT MAX(id) FROM chat_messages)) WHERE name = '${name}'`,
        ].join('; '),
      );
      const [list, open] = ['#/gildia/forum', `#/gildia/forum/${topic.id}`];
      SCREENS.splice(SCREENS.indexOf('#/gildia/guild') + 1, 0, list, open);
      for (const screen of [list, open]) TRANSLATED.add(screen);
      // The window of a new topic, which only its own buttons close.
      SHEETS[list] = [
        { name: 'Nowy temat', tap: '.thread-add', ready: '#thread-words', words: true },
        { name: 'Anuluj', within: '.guild-forum', tap: '#sheet .sheet-actions > button:first-child', ready: '.thread-add' },
      ];
      SHEETS[open] = [
        { name: 'temat w ręku lidera', tap: '.thread-more >> nth=0', ready: '.chat-sheet-actions', words: true },
        { name: 'cudzy wpis', anew: true, tap: '.thread-more >> nth=1', ready: '.chat-sheet-text', words: true },
      ];
    }
    // Its members as portraits, a card of one of them and its own ranks (guild-people.js and
    // guild-ranks.js, where GUILD_PEOPLE is on): the member of the longest name with a rank of
    // the longest name and with big numbers from the start.
    if (here.guildPeople) {
      const { seals, rights, own } = here.guildPeople;
      const rankNames = ['Wielkoleśnogrodzcy', 'Najstarsi Wojownicy', 'Strażniczki Kącin'].map((one) => one.slice(0, own.name.max));
      const free = seals.filter(({ id }) => id !== 'smiths');
      for (const [index, one] of rankNames.entries()) if ((await api('POST', '/api/guild/ranks', { name: one, seal: free[index].id, rights: rights.slice(0, 3 + 4 * index).map(({ id }) => id) })) >= 400) throw new Error(`Nie powstała ranga ${one}`);
      const { questPeriod, buildContent } = await import('../src/engine/index.js');
      const { loadData } = await import('./validate-data.mjs');
      const before = questPeriod('weekly', Date.now() - 7 * 86400000, buildContent(loadData())).key;
      const who = `characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${marked}'`;
      sql(
        [
          `UPDATE guild_members SET rank_id = (SELECT r.id FROM guild_ranks r WHERE r.guild_id = guild_members.guild_id AND r.name = '${rankNames[0]}'), probation_until = NULL WHERE character_id = (SELECT id FROM characters WHERE name = '${marked}')`,
          `INSERT OR REPLACE INTO guild_member_weeks (guild_id, character_id, week, den, damage, trials, conquest, gate, siege, help, keeper, chest_put, chest_took) SELECT m.guild_id, c.id, '${before}', 1240, 98765432109, 1420, 2130, 365, 1250, 9876, 1234, 1234, 987 FROM ${who}`,
          `INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource) SELECT m.guild_id, c.id, '${before}', 'economy', 9876543210, 1234567 FROM ${who} ON CONFLICT DO NOTHING`,
        ].join('; '),
      );
      const card = `.people-tile:has-text("${marked.slice(0, 5)}") >> nth=0`;
      SHEETS['#/gildia/members'] = [
        { name: 'karta członka', tap: card, script: true, ready: '.people-pocket[data-tile="chest"]', words: true },
        { name: 'od początku', tap: '#sheet .people-fame .segmented-option:last-child', ready: '.people-fame .segmented-option:last-child[aria-pressed="true"]', words: true },
        { name: 'wpłaty', tap: '#sheet [data-tile="gifts"]', ready: '[data-tile="gifts"][aria-pressed="true"]', words: true },
        { name: 'nowa ranga', tap: '#sheet .people-does .button--system', ready: '.people-giving', words: true },
        { name: 'zgłoszenia', anew: true, tap: '.people-ways .way-row >> nth=1', script: true, ready: '[data-apply="settings"]', words: true },
        { name: 'Kto może się zgłosić', tap: '#sheet [data-apply="settings"]', ready: '.apply-settings', words: true },
        { name: 'zaproś', anew: true, tap: '.people-ways ~ .people-ways .way-row >> nth=0', script: true, ready: '#guild-invite-name', words: true },
      ];
      SHEETS['#/gildia/ranks'] = [
        { name: 'ranga', tap: '.people-note .order-open >> nth=2', script: true, ready: '.people-rights', words: true },
        { name: 'nowa ranga', anew: true, tap: '.people-new .order-open', script: true, ready: '.people-seals', words: true },
      ];
    }
    // Its bet with the Czart (guild-bet.js, where GUILD_BET is on), with sums as large as they
    // come: the last one won, its gold not claimed yet, and this week's signed by every other
    // member; then the windows of signing, of the vote and of the rules.
    if (here.guildBet) {
      const { betOffers, betWeek, buildContent } = await import('../src/engine/index.js');
      const { loadData } = await import('./validate-data.mjs');
      const game = buildContent(loadData());
      const week = betWeek(Date.now(), game);
      const guild = await page.evaluate(() => fetch('/api/guild').then((response) => response.json()).then((answer) => answer.guild.id));
      const bet = (key, state, contract, part) =>
        `INSERT INTO guild_bets (guild_id, week, contract, part, bonus, state, starts_at, ends_at, goal, done, fame) VALUES (${guild}, '${key}', '${contract}', ${part}, 200, '${state}', ${Date.now() + 86400000}, ${Date.now() + 4 * 86400000}, ${16 * part}, ${23 * part}, 512)`;
      const signed = (key, own) =>
        `INSERT INTO guild_bet_signers (bet_id, character_id, week, deed, stake, total, signed_at) SELECT (SELECT id FROM guild_bets WHERE guild_id = ${guild} AND week = '${key}'), m.character_id, '${key}', 'minerals', 1353000, 40, m.character_id FROM guild_members m JOIN characters c ON c.id = m.character_id WHERE m.guild_id = ${guild} AND c.name ${own ? '=' : '<>'} '${name}'`;
      const [, , hardest] = betOffers(guild, week.next, game.guilds.bet.deeds.map(({ id }) => id), game);
      sql(
        [
          `DELETE FROM guild_bets WHERE guild_id = ${guild}`,
          bet(week.previous, 'won', 'minerals-hard', 1500),
          signed(week.previous, true),
          bet(week.key, 'open', 'minerals-hard', 1500),
          signed(week.key, false),
          `INSERT INTO guild_bet_votes (guild_id, week, character_id, contract, voted_at) SELECT guild_id, '${week.next}', character_id, '${hardest}', 1 FROM guild_members WHERE guild_id = ${guild}`,
        ].join('; '),
      );
      const table = '#/gildia/bet';
      SCREENS.splice(SCREENS.indexOf('#/gildia/shrine') + 1, 0, table);
      TRANSLATED.add(table);
      SHEETS[table] = [
        { name: 'Podpisz', tap: '.bet-sign .order-button', script: true, ready: '.bet-signing', words: true },
        { name: 'głosowanie', anew: true, tap: '.notice-way >> nth=0', script: true, ready: '.bet-offers', words: true },
        { name: 'Jak to działa?', anew: true, tap: '.notice-way >> nth=1', script: true, ready: '.how-list', words: true },
      ];
    }
    // Its Kronika (guild-chronicle.js), lines of several days, two of them with the
    // member of the longest name.
    const told = (ago, key, params) => `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system, chronicle) SELECT 'guild:' || m.guild_id, c.user_id, c.id, c.name, c.level, c.class_id, '', ${Date.now() - ago}, 1, '${JSON.stringify({ key, params })}' FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${marked}'`;
    const rival = { tag: 'WWWWW', guild: 'Nightwatch of the North' };
    sql([told(260000000, 'warWon', { ...rival, won: 12, lost: 3 }), told(90000000, 'laboratory', { technology: 'economy', level: 10 }), told(3600000, 'conquestWonBars', { territory: { kind: 'mine', copy: 2 }, name: marked, ...rival }), told(60000, 'gateFell', { monster: 'zmij', name: marked })].join('; '));
    // The Plac Wymiany's offers with the longest goods and the biggest counts: two of the
    // member of the longest name, one's own and a closed one; and the Krainy, the guild
    // leading in one land, chasing another in the next and alone in the third, with two
    // banners of its own this week (guild-exchange.js, guild-lands.js).
    {
      const now = Date.now();
      const hour = 3600000;
      const who = (one) => `(SELECT id FROM characters WHERE name = '${one}')`;
      const guild = `(SELECT guild_id FROM guild_members WHERE character_id = ${who(name)})`;
      const offer = (poster, give, giveCount, want, wantCount, ago, state = 'open') =>
        `INSERT INTO guild_offers (guild_id, character_id, give, give_count, want, want_count, state, created_at, ends_at, closed_at, taker_id) VALUES (${guild}, ${who(poster)}, '${give}', ${giveCount}, '${want}', ${wantCount}, '${state}', ${now - ago * hour}, ${now + (48 - ago) * hour}, ${state === 'open' ? 'NULL' : now - hour}, ${state === 'taken' ? who(marked) : 'NULL'})`;
      const { questPeriod, buildContent } = await import('../src/engine/index.js');
      const { loadData } = await import('./validate-data.mjs');
      const week = questPeriod('weekly', now, buildContent(loadData())).key;
      const minutes = (land, whose, count) => `INSERT OR REPLACE INTO guild_land_minutes (week, land_id, guild_id, character_id, minutes, updated_at) VALUES ('${week}', '${land}', ${whose}, ${whose === guild ? who(name) : 'NULL'}, ${count}, ${now})`;
      const banner = (land) => `INSERT OR REPLACE INTO guild_land_banners (week, land_id, guild_id, minutes, created_at) VALUES ('${week}', '${land}', ${guild}, 98765, ${now})`;
      const others = "(SELECT id FROM guilds WHERE tag = 'WW')";
      sql(
        [
          offer(marked, 'pantry:buckwheat-zander', 100000, 'gold', 100000, 3),
          offer(marked, 'gold', 98765, 'pantry:millet-crucian', 87654, 5),
          offer(name, 'stone', 98765, 'pantry:fish-cabbage', 76543, 2),
          offer(name, 'wood', 100000, 'gold', 99999, 30, 'taken'),
          minutes('navia-marshes', guild, 98765),
          minutes('navia-marshes', others, 87654),
          minutes('pine-dunes', guild, 12345),
          minutes('pine-dunes', others, 98765),
          minutes('black-bog', guild, 54321),
          banner('navia-marshes'),
          banner('fir-forest'),
          // The Laboratorium's technologies on two-digit levels, one of them marked, and the
          // Kącina's patron with votes for the next one of the longest names.
          ...['guild-banner', 'guild-treasury', 'guild-forge', 'scouts-house', 'mechanics', 'economy', 'training', 'recruitment'].map(
            (id, index) => `INSERT OR REPLACE INTO guild_seat (guild_id, building_id, gold, resource, preferred) VALUES (${guild}, '${id}', ${9876543 - index * 987654}, ${876543 - index * 87654}, ${index === 5 ? 1 : 0})`,
          ),
          `INSERT OR REPLACE INTO guild_patrons (guild_id, week, god_id, settled_at) VALUES (${guild}, '${week}', 'mokosz', ${now})`,
          `INSERT OR REPLACE INTO guild_shrine_votes (guild_id, week, character_id, god_id, voted_at)
            SELECT m.guild_id, '${week}', c.id, CASE c.id % 3 WHEN 0 THEN 'perun' WHEN 1 THEN 'weles' ELSE 'mokosz' END, ${now} FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE m.guild_id = ${guild} AND c.name <> '${name}'`,
        ].join('; '),
      );
    }
    // Podbój's Ziemie Niczyje (CONQUEST, 1415–1436), the Namiot Wojenny's
    // third part: the guild active, holding the Ołtarz and the Obelisk (at
    // the map's right edge) for 13 hours with the member of the longest name
    // among their echoes, striking the Kopalnia's guardian with the Wilcza
    // Wataha racing it, which holds the Kuźnia; and its chests (4032-A): of the
    // Ołtarz, with much of each loot in it, to open, and of the Kuźnia, which
    // waits for more. On a phone each of the three territories in its sheet, on
    // a computer in the panel beside the map.
    if ((await page.evaluate(() => fetch('/api/content').then((response) => response.json()))).conquest) {
      const now = Date.now();
      if ((await api('GET', '/api/guild/conquest')) >= 400) throw new Error('Nie powstała mapa Podboju.');
      const own = `(SELECT guild_id FROM guild_members WHERE character_id = (SELECT id FROM characters WHERE name = '${name}'))`;
      const rival = "(SELECT id FROM guilds WHERE tag = 'WW')";
      const hold = (guild, kinds, hours) =>
        `UPDATE conquest_territories SET guild_id = ${guild}, tenure = tenure + 1, since = ${now - hours * 3600000}, ends_at = ${now + (24 - hours) * 3600000}, shield_until = ${now - (hours - 1) * 3600000} WHERE copy = 1 AND kind IN (${kinds.map((kind) => `'${kind}'`).join(', ')})`;
      const defend = (kind, members) =>
        `INSERT OR IGNORE INTO conquest_defenders (territory_id, tenure, character_id, place)
          SELECT t.id, t.tenure, c.id, CASE c.name ${members.map((member, index) => `WHEN '${member}' THEN ${index}`).join(' ')} END
          FROM conquest_territories t, characters c WHERE t.kind = '${kind}' AND t.copy = 1 AND c.name IN (${members.map((member) => `'${member}'`).join(', ')})`;
      const bar = (guild, share) =>
        `INSERT OR REPLACE INTO conquest_bars (territory_id, tenure, guild_id, level, members, max_hp, hp, created_at)
          SELECT id, tenure, ${guild}, 146, 17, 9876543, ${Math.round(9876543 * share)}, ${now} FROM conquest_territories WHERE kind = 'mine' AND copy = 1`;
      sql(
        [
          `UPDATE users SET seen_at = ${now} WHERE id IN (SELECT c.user_id FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE m.guild_id IN (${own}, ${rival}))`,
          hold(own, ['altar', 'obelisk'], 13),
          hold(rival, ['forge'], 3),
          defend('altar', [marked, `Rezerwowy${stamp}0`, `Rezerwowy${stamp}1`]),
          defend('obelisk', [marked, `Rezerwowy${stamp}2`, name]),
          `INSERT OR IGNORE INTO conquest_defenders (territory_id, tenure, character_id, place)
            SELECT t.id, t.tenure, m.character_id, m.joined_at FROM conquest_territories t, guild_members m WHERE t.kind = 'forge' AND t.copy = 1 AND m.guild_id = ${rival}`,
          bar(own, 0.62),
          bar(rival, 0.37),
          ...[
            ['altar', 'hold', 23.95, 1, 17.96],
            ['altar', 'hold', 13.4, 1, 10.05],
            ['altar', 'taking', 0, 0, 6],
            ['altar', 'taking', 0, 0, 6],
            ...Array.from({ length: 12 }, () => ['altar', 'attack', 0, 0, 2]),
            ['forge', 'hold', 1.9, 0, 1.425],
            ['forge', 'attack', 0, 0, 2],
          ].map(
            ([kind, source, hours, bonus, loot]) =>
              `INSERT INTO conquest_chests (character_id, guild_id, kind, copy, hours, bonus, held_from, held_to, created_at, source, loot)
                SELECT c.id, m.guild_id, '${kind}', 1, ${hours}, ${bonus}, ${now - 6 * 3600000 - Math.round(hours * 3600000)}, ${now - 6 * 3600000}, ${now}, '${source}', ${loot} FROM characters c JOIN guild_members m ON m.character_id = c.id WHERE c.name = '${name}'`,
          ),
        ].join('; '),
      );
      const place = (kind) => `.conquest-place[data-kind="${kind}"]`;
      SHEETS['#/gildia/conquest'] = ['forge', 'mine', 'obelisk'].map((kind, index) => ({ name: kind, phone: true, anew: index > 0, tap: place(kind), script: true, ready: '.conquest-territory', words: true }));
      TABS['#/gildia/conquest'] = ['forge', 'mine', 'obelisk'].map((kind) => ({ name: kind, desktop: true, tap: place(kind), wait: 800 }));
    }
  }
  // The Teren Bractw (BROTHERHOODS): a room that works for the house, its
  // master with the Księga's first event opened, a chapter read again, a
  // gift; a room that works for the player; a scene; somebody tired; a
  // bedroom; the oak with a bough and a privilege; the wagon, the signpost,
  // a Bractwo's card from its roof, what has gone wrong, the house's stores,
  // everything that waits, the time to skip and the rules. A finger in
  // the middle of a room may touch somebody there instead, so a room is
  // opened as from the keyboard (`keyed`).
  const content = await page.evaluate(() => fetch('/api/content').then((response) => response.json()));
  if (content.brotherhoodsGlade) {
    const { gladeSql } = await import('./glade-scene.mjs');
    sql(gladeSql({ name, level: 146 }).join('; '));
    const room = (id) => ({ name: id, anew: true, tap: `[data-room="${id}"]`, keyed: true, ready: '.huts-level', words: true });
    const glade = ['#/swiat', '#/bractwa', '#/bractwa/hunting-ground'];
    SCREENS.splice(SCREENS.indexOf('#/osada'), 0, ...glade);
    for (const screen of glade) TRANSLATED.add(screen);
    SHEETS['#/bractwa'] = [
      { ...room('kitchen'), anew: false },
      { name: 'mistrz', tap: '#sheet .huts-worker', script: true, ready: '.huts-tale', words: true },
      { name: 'Księga', tap: '#sheet .huts-fold:has(.huts-book-pages) > summary', script: true, ready: '.huts-book-meeting' },
      { name: 'zdarzenie w Księdze', tap: '#sheet .huts-book-meeting > summary', script: true, ready: '.huts-book-meeting[open] .huts-book-text', words: true },
      { name: 'rozdział', within: '.tale-show', tap: '#sheet .tale-seal-face', script: true, ready: '.tale-show-close', words: true },
      { name: 'po rozdziale', tap: '.tale-show-close', script: true, ready: '.huts-person-head' },
      { name: 'podarunek', tap: '#sheet .huts-gift .button', script: true, ready: '.huts-pot-goods', words: true },
      room('herb-room'),
      room('forge'),
      { name: 'scena', tap: '#sheet .huts-worker >> nth=1', script: true, ready: '.huts-choices', words: true },
      room('brewery'),
      { name: 'zmęczona osoba', tap: '#sheet .huts-worker', script: true, ready: '.huts-person-head', words: true },
      { name: 'dokąd ją przenieść', tap: '#sheet .huts-fold:has(.huts-places) > summary', script: true, ready: '.huts-places', words: true },
      room('smiths-beds'),
      { name: 'kto ma iść spać', tap: '#sheet [data-bring]', script: true, ready: '.huts-workers', words: true },
      { name: 'dąb', anew: true, tap: '[data-oak]', script: true, ready: '.huts-grand--tree', words: true },
      // The longest words of a privilege, and the longest name.
      { name: 'przywilej', tap: '#sheet [data-leaf="smaller-orders"]', script: true, ready: '.huts-perk', words: true },
      { name: 'wspólny przywilej', tap: '#sheet [data-leaf="second-weekly"]', script: true, ready: '.huts-perk', words: true },
      { name: 'wóz', anew: true, tap: '[data-wagon]', script: true, ready: '.huts-switches', words: true },
      { name: 'z czym ma wrócić', tap: '#sheet [data-cargo-change]', script: true, ready: '.huts-wares', words: true },
      { name: 'przedmiot z targu', tap: '#sheet [data-cargo="item"]', script: true, ready: '.huts-ware-said', words: true },
      { name: 'drogowskaz', anew: true, tap: '[data-signpost]', script: true, ready: '.sheet-title', words: true },
      { name: 'karta Bractwa', anew: true, tap: '[data-hut-roof="hunters"]', script: true, ready: '.huts-guild-head', words: true },
      { name: 'kłopot', anew: true, tap: '[data-room="gallery"]', keyed: true, ready: '.huts-ways', words: true },
      { name: 'zapasy', anew: true, tap: '[data-store="food"]', script: true, ready: '.huts-house', words: true },
      { name: 'co czeka', anew: true, tap: '.huts-more', script: true, ready: '.huts-lines', words: true },
      { name: 'przewijanie czasu', anew: true, tap: '[data-tool="time"]', script: true, ready: '.huts-grand--glass', words: true },
      { name: 'zasady', anew: true, tap: '[data-tool="help"]', script: true, ready: '.huts-rules', words: true },
    ];
    SHEETS['#/bractwa/hunting-ground'] = [{ name: 'stwór', tap: '.brotherhoods-hunt-pick', script: true, ready: '.brotherhoods-hunt-sheet', words: true }];
  }
  // The oak of the Bractwa on the Osada's board (oak.js), where the glade is
  // not: its window with acorns to spend, the longest words of a privilege,
  // the longest name and one that waits for a building. And a gift, with how
  // much of an acorn it is.
  if (content.oak) {
    sql(`UPDATE characters SET settlement = json_set(COALESCE(settlement, '{}'), '$.reputation', json('{"hunters":1390,"herbalists":699,"smiths":123456,"merchants":260}'), '$.rewarded', json('{"smiths":4}'), '$.oak', json('{"leaves":["fourth-order"],"drops":9450}')) WHERE name = '${name}'`);
    SHEETS['#/osada'] = [
      { name: 'dąb', tap: '[data-guide="osada-oak"]', script: true, ready: '.oak-tree', words: true },
      { name: 'przywilej', tap: '#sheet [data-leaf="smaller-orders"]', script: true, ready: '.oak-row-more', words: true },
      { name: 'najdłuższa nazwa', tap: '#sheet [data-leaf="second-weekly"]', script: true, ready: '.oak-row-more', words: true },
      { name: 'czeka na budynek', tap: '#sheet [data-leaf="two-blessings"]', script: true, ready: '.oak-row-more', words: true },
    ];
    // Of goods to Zbylut, and of gold to Szczęsny.
    for (const place of ['#/osada/tavern', '#/osada/casino']) {
      const before = SHEETS[place] ?? [];
      SHEETS[place] = [...before, { name: 'Podaruj', anew: before.length > 0, tap: '.settlement-gift-row > .button:first-child', script: true, ready: '.settlement-gift-worth', words: true }];
    }
  }
  // The Chata (screens/house.js, where HOUSE is on), of two shapes in turn
  // (houseNow, before each size): at its last level, every room one below it,
  // the attic searched, and at the one before it, its cellar being built and
  // the camp ready to raise it. Looks of its own, guests waiting with the
  // longest words, five of its two hundred trophies on the wall, a Wystrój in
  // five digits, hearts in four and a guest book of the longest entries. A dozen
  // characters have looked into it, two of the longest names since its host did,
  // who walk about it with these over their heads. And
  // the house of the guild's member of the longest name, from the Ranking's
  // list of them, which receives the character in its Świetlica. In the Znajomi
  // two friends, one with a Chata to visit and one without, and their cards.
  let houseNow = null;
  if (content.house) {
    const HOUSE = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/house.json'), 'utf8'));
    const { trophies } = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/trophies.json'), 'utf8'));
    const of = (who) => `(SELECT id FROM characters WHERE name = '${who}')`;
    const top = HOUSE.building.maxLevel;
    const levels = (level) => Object.fromEntries(HOUSE.rooms.filter((room) => room.cost).map((room) => [room.id, level]));
    const last = Object.fromEntries(HOUSE.slots.map((slot) => [slot.id, slot.looks.at(-1).id]));
    const guest = (back, n, id, ask, leave) => ({ day: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw' }).format(Date.now() - back * 86400000), n, id, ask, leave });
    const guests = [
      guest(1, 1, 'envoy', { kind: 'resource', key: 'wood', count: 3200 }, { kind: 'herb', key: 'st-johns-wort', count: 12 }),
      guest(1, 2, 'innkeeper', { kind: 'herb', key: 'st-johns-wort', count: 40 }, { kind: 'material', key: 'material:legendary', count: 12 }),
      guest(0, 1, 'gatherer', { kind: 'resource', key: 'stone', count: 3200 }, { kind: 'herb', key: 'mistletoe', count: 12 }),
      guest(0, 2, 'merchant', { kind: 'material', key: 'material:legendary', count: 40 }, { kind: 'herb', key: 'nettle', count: 12 }),
      guest(0, 3, 'bridge-builder', { kind: 'resource', key: 'iron-ore', count: 960 }, { kind: 'herb', key: 'nettle', count: 12 }),
    ];
    const wall = trophies.slice(0, HOUSE.rooms.find((room) => room.wall).wall).map((one) => one.monster);
    const kept = (who, level, state, decor) =>
      [
        `INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (${of(who)}, '${HOUSE.building.id}', ${level}, 0, 1)`,
        `INSERT OR REPLACE INTO houses (character_id, state, decor, likes, level) VALUES (${of(who)}, '${JSON.stringify({ looks: last, owned: Object.fromEntries(Object.entries(last).map(([slot, look]) => [slot, [look]])), wall, build: null, guests: [], points: null, attic: null, ...state })}', ${decor}, 9876, ${level})`,
      ].join('; ');
    const signed = (who, host, words) => `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'book:' || CAST(${of(host)} AS TEXT), user_id, id, name, level, class_id, '${words}', ${Date.now() - 90000} FROM characters WHERE name = '${who}'`;
    // The book's own words, as somebody would write them in the page's language.
    const [short, longer] = LANG === 'en' ? ['Nice place!', 'Extraordinarilywellarrangedhousehold with the most beautiful stove of all the lands. '] : ['Ładnie tu!', 'Wszechstronnieutalentowanegospodarstwo z najpiękniejszym piecem w całej krainie. '];
    const long = longer.repeat(3).slice(0, HOUSE.common.length);
    const held = JSON.stringify(Object.fromEntries(trophies.slice(0, 200).map((one) => [`trophy:${one.monster}`, 1])));
    sql(`UPDATE characters SET discovered = json_patch(COALESCE(discovered, '{}'), '${held}') WHERE name = '${name}'; ${kept(mates[0], top, { rooms: levels(top) }, 98765)}; ${signed(mates[1], mates[0], long)}; ${signed(mates[0], name, long)}; ${signed(mates[1], name, short)}`);
    const lookedIn = () =>
      [
        `DELETE FROM house_visitors WHERE house_id = ${of(name)}`,
        `INSERT INTO house_visitors (house_id, character_id, came_at) SELECT ${of(name)}, id, ${Date.now()} - 5000000 * (id % 90 + 1) FROM (SELECT id FROM characters WHERE name LIKE 'Rezerwowy${stamp}%' LIMIT 10)`,
        ...mates.map((mate, index) => `INSERT INTO house_visitors (house_id, character_id, came_at) VALUES (${of(name)}, ${of(mate)}, ${Date.now() - 60000 * (index + 1)})`),
        `UPDATE houses SET visited_at = ${Date.now() - 3600000} WHERE character_id = ${of(name)}`,
      ].join('; ');
    houseNow = (growing) => {
      const house = growing
        ? kept(name, top - 1, { rooms: levels(top - 2), guests, build: { room: 'cellar', level: top - 1, startedAt: Date.now() - 3600000, endsAt: Date.now() + 82800000, cost: { wood: 40000, stone: 40000 } } }, 87654)
        : kept(name, top, { rooms: levels(top - 1), guests, attic: { week: engine.questPeriod('weekly', Date.now(), game).key, kind: 'herb', key: 'st-johns-wort', count: 128 } }, 87654);
      sql(`${house}; ${lookedIn()}`);
    };
    const friends = [0, 1].map((index) => `Rezerwowy${stamp}${index}`);
    sql(
      [
        ...friends.map((friend) => `INSERT INTO friends (character_id, friend_id, created_at, accepted_at) VALUES (${of(name)}, ${of(friend)}, 1, 1)`),
        `INSERT OR REPLACE INTO buildings (character_id, building_id, level, started_at, ends_at) VALUES (${of(friends[0])}, '${HOUSE.building.id}', 1, 0, 1)`,
      ].join('; '),
    );
    SHEETS['#/spolecznosc/znajomi'] = friends.map((friend, index) => ({ name: index === 0 ? 'karta z Chatą' : 'karta bez Chaty', anew: index > 0, tap: `.friend .chat-name:text-is("${friend}")`, script: true, ready: '.profile-friend', words: true }));
    const visit = `#/chata/${encodeURIComponent(mates[0])}`;
    SCREENS.splice(SCREENS.indexOf('#/oboz/skrzynia-konta') + 1, 0, '#/chata', visit, `#/oboz/${HOUSE.building.id}`);
    TRANSLATED.add('#/chata').add(visit).add(`#/oboz/${HOUSE.building.id}`);
    // Before the guilds, whose card the sheet after the tabs opens.
    TABS['#/spolecznosc/ranking'].splice(-1, 0, { name: said('Chaty'), tap: '[data-part="houses"]', wait: 900 });
    // A room of the house's last level is not there on the sizes with the one before.
    const inRoom = (id, more) => ({ anew: true, when: `[data-room="${id}"]`, tap: `[data-room="${id}"]`, script: true, ready: '.house-picture', words: true, ...more });
    const furnish = (id) => [
      inRoom(id, { name: `${id}: wygląd`, words: false }),
      ...HOUSE.slots.filter((slot) => slot.room === id).map((slot, index) => ({ name: slot.id, tap: index === 0 ? '#sheet .house-furnish, #sheet [data-slot]' : `#sheet [data-slot="${slot.id}"]`, script: true, ready: '.house-look', words: true })),
    ];
    SHEETS['#/chata'] = [
      ...HOUSE.rooms.map((room, index) => inRoom(room.id, { name: room.name, anew: index > 0 })),
      { name: 'gość', anew: true, tap: '[data-spot="guest"]', script: true, ready: '.house-deal', words: true },
      inRoom('guest', { name: 'lista gości' }),
      { name: 'gość z wczoraj', tap: '#sheet .house-guest', script: true, ready: '.house-deal', words: true },
      inRoom('hunter', { name: 'trofea', words: false }),
      { name: 'ściana', tap: '#sheet .house-furnish', script: true, ready: '.house-trophy', words: true },
      ...furnish('main'),
      { name: 'cena', tap: '#sheet .house-look-price', script: true, ready: '.sheet-actions', words: true },
      // Not bought: back to the looks.
      { name: 'Anuluj', tap: '#sheet .sheet-actions .button--world', script: true, ready: '.house-look' },
      ...furnish('garden').slice(1).map((step, index) => (index === 0 ? { ...step, anew: true, tap: '[data-room="garden"]' } : step)),
      { name: 'wygląd domu', anew: true, tap: '.house-raise > .button--world', script: true, ready: '.house-look', words: true },
      { name: 'Odwiedzili Cię', anew: true, tap: '.house-visitors', script: true, ready: '.house-visitor', words: true },
      // What its Wystrój gives: first a gift that waits, then the longest of them.
      { name: 'Wystrój', anew: true, tap: '.house-badge--open', script: true, ready: '.great-tile', words: true },
      { name: 'ramka za Wystrój', tap: '#sheet .great-tile:nth-child(9)', script: true, ready: '.great-next .button', words: true },
    ];
  }
  if (SWEEP) SCREENS.push(...MORE);
  if (WORDS) SCREENS.splice(0, SCREENS.length, ...SCREENS.filter((screen) => WORDS.some((word) => screen.includes(word))));
  if (SCREENS.length === 0) throw new Error(`Żaden adres nie ma w sobie „${WORDS}”.`);
  const storage = await first.storageState();
  // SETUP=<file>: only the character and its account made, for
  // tools/smoothness.cjs, which measures the game with them.
  if (process.env.SETUP) {
    fs.writeFileSync(process.env.SETUP, JSON.stringify(storage));
    await browser.close();
    return;
  }
  // For the screens before the game: an account with two characters, both
  // with long names, and the longest login, signed in with the form. The
  // first account's session stays for the game's screens: the cookie goes,
  // without signing out.
  const other = `wybor${stamp}_postaci_konta_`.slice(0, 24);
  const otherNames = [`Wszemiłosława${stamp}`.slice(0, 20), `Świętopełkowa${stamp}`.slice(0, 20)];
  await first.clearCookies();
  await api('POST', '/api/auth/register', { login: other, email: `${other}@example.com`, password: 'pierwszekroki1', adult: true });
  sql(`UPDATE users SET email_confirmed_at = 1 WHERE login = '${other}'`);
  for (const [index, otherName] of otherNames.entries()) {
    if ((await api('POST', '/api/character', { name: otherName, classId: index === 0 ? 'cleric' : 'shadow', appearance: 'male' })) >= 400) throw new Error('Nie powstała postać do wyboru.');
  }
  sql(`UPDATE characters SET level = 146, class_level = 99 WHERE name = '${otherNames[0]}'`);
  // The first of them has applied to the character's guild with the longest
  // words there may be (guild-applications.js): the Sala Narad's list.
  const guildOf = `(SELECT guild_id FROM guild_members WHERE character_id = (SELECT id FROM characters WHERE name = '${name}'))`;
  const applied = 'Nieprzewidywalnie najgorliwszy obrońca Oblężenia, gram codziennie wieczorem i chętnie pomogę na Bestii oraz w Podboju.';
  sql(`INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT 'apply:' || ${guildOf}, user_id, id, name, level, class_id, '${applied}', ${Date.now()} FROM characters WHERE name = '${otherNames[0]}'`);
  sql(`INSERT INTO guild_applications (guild_id, character_id, message_id, created_at) SELECT ${guildOf}, id, (SELECT MAX(id) FROM chat_messages), ${Date.now()} FROM characters WHERE name = '${otherNames[0]}'`);
  await first.close();
  const names = [name, ...aside.map((one) => one.name), ...otherNames, marked, ...mates, login, other, `Bractwo Żelaznych ${stamp}`, ...(hired?.name ? [hired.name] : [])];

  if (ONLY) SCREENS.splice(0, SCREENS.length, ...SCREENS.filter((screen) => ONLY.some((one) => screen === one || screen.startsWith(`${one}/`))));
  if (PART) SCREENS.splice(0, SCREENS.length, ...SCREENS.filter((_, index) => index % PART[1] === PART[0] - 1));
  // The screens before the game and the points given anew, too.
  const whole = !ONLY && !WORDS && (!PART || PART[0] === 1);

  for (const [at, size] of SIZES.entries()) {
    houseNow?.(at % 2 === 1);
    // The World Boss's attacks of today as seeded (two left), whatever the
    // size before took with its fight (SHEETS, '#/postrach').
    sql(`UPDATE world_boss_fighters SET day = '${day}', day_hits = 1 WHERE week = '${weekOf(0)}' AND character_id = ${own}`);
    const options = frameOf(size);
    let view = null;
    const check = (screen, frame, words) => look({ view, size, names }, screen, frame, words);

    // Before the game: the login, the new account's form, the choice of a
    // character after signing in, and the creation of a new one from it.
    const start = await browser.newContext(options);
    view = await start.newPage();
    const startErrors = [];
    view.on('pageerror', (error) => startErrors.push(error.message));
    const trail = [];
    if (whole) try {
      await view.goto(BASE);
      await view.locator('#view-auth:not([hidden]) #login-form').waitFor({ timeout: 10000 });
      await view.waitForTimeout(1000);
      trail.push('logowanie');
      await check('logowanie', null, true);
      trail.push('nowe konto');
      await view.locator('[data-auth-mode="register"]').click();
      await check('nowe konto', null, true);
      trail.push('wybór postaci');
      await view.locator('[data-auth-mode="login"]').click();
      await view.locator('#login-identifier').fill(other);
      await view.locator('#login-password').fill('pierwszekroki1');
      await view.locator('#login-form button[type="submit"]').click();
      await view.locator('#view-select:not([hidden]) .select-card').first().waitFor({ timeout: 10000 });
      await view.waitForTimeout(500);
      await check('wybór postaci', null, true);
      trail.push('nowa postać');
      await view.locator('#view-select .select-actions .button--system').click();
      await view.locator('#view-create:not([hidden]) .class-card').first().waitFor({ timeout: 10000 });
      await view.waitForTimeout(500);
      await check('nowa postać', null, true);
    } catch (error) {
      problems += 1;
      console.log(`✖ ${size.name} ${trail.join(' › ')}`);
      console.log(`    start: ${reasonOf(error)}`);
    }
    if (startErrors.length > 0) {
      problems += startErrors.length;
      console.log(`✖ ${size.name}: błędy strony przed grą: ${startErrors.join(' | ')}`);
    }
    await start.close();

    const context = await browser.newContext({ ...options, storageState: storage });
    await context.addInitScript((way) => localStorage.setItem('insight.explore-view', way), VIEW);
    view = await context.newPage();
    const errors = [];
    view.on('pageerror', (error) => errors.push(error.message));
    await view.goto(`${BASE}/${SCREENS[0]}`);
    await view.waitForTimeout(2500);
    if (SIMPLE) {
      const status = await view.evaluate(async () => (await fetch('/api/character/simple', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"on":true}' })).status);
      if (status >= 400) throw new Error(`Tryb uproszczony się nie włączył (${status}).`);
      await view.reload();
      await view.waitForTimeout(1500);
    }
    await settle(view);
    // A step only for a phone's layout (`phone`) or a computer's (`desktop`),
    // or not for the simplified mode (`byHand`).
    const fits = (step) => typeof step === 'string' || (!(SIMPLE && step.byHand) && (!step.phone || size.mobile) && (!step.desktop || !size.mobile));
    for (const screen of SCREENS) {
      await view.goto(`${BASE}/${screen}`);
      await view.waitForTimeout(1500);
      await check(screen, null, TRANSLATED.has(screen));
      for (const tab of (TABS[screen] ?? []).filter(fits)) {
        // A tab the screen does not show (as Poszukiwani with no posters)
        // is named and skipped. A tab given as { name, tap } is found by
        // `tap`, a selector (the Arena's switch to the cards' table).
        const named = typeof tab === 'string' ? tab : tab.name;
        const button = typeof tab === 'string' ? view.locator('button.segmented-option, [role="tab"], button.war-button', { hasText: tab }).first() : view.locator(tab.tap).first();
        if ((await button.count()) === 0) {
          console.log(`  – ${size.name} ${screen}: brak zakładki „${named}”`);
          continue;
        }
        // A button in the screen itself (the Ranking członków's "Wpłaty"
        // low on the Gildia) may stand under the bars
        // fixed over a short phone's page wherever the browser scrolls it:
        // it is tapped as a script would, when a finger cannot reach it.
        if (await button.evaluate((element) => element.matches('[role="tab"], .segmented-option'))) {
          await button.click({ timeout: 3000 }).catch(() => button.evaluate((element) => element.click()));
        } else await button.evaluate((element) => element.click());
        await view.waitForTimeout(typeof tab === 'string' ? 500 : (tab.wait ?? 500));
        await check(`${screen} › ${named}`, null, TRANSLATED.has(screen));
      }
      if (SIMPLE) {
        const more = await view.locator('main .simple-more:not([open]) > summary').count();
        for (let left = more; left > 0; left -= 1) await view.locator('main .simple-more:not([open]) > summary').first().evaluate((element) => element.click());
        if (more > 0) {
          await view.waitForTimeout(400);
          await check(`${screen} › szczegóły`, null, TRANSLATED.has(screen));
        }
      }
      if (FOLDS[screen]) {
        // Each one opened leaves the selector, so always the first closed one;
        // one under the bars fixed over a short phone's page is tapped as a
        // script would, as the tabs are. (The page may be drawn anew meanwhile
        // and have fewer of them.)
        for (let left = await view.locator(FOLDS[screen]).count(); left > 0 && (await view.locator(FOLDS[screen]).count()) > 0; left -= 1) {
          const fold = view.locator(FOLDS[screen]).first();
          await fold.click({ timeout: 3000 }).catch(() => fold.evaluate((element) => element.click()));
        }
        await view.waitForTimeout(500);
        await check(`${screen} › otwarte`, null, TRANSLATED.has(screen));
      }
      // A sheet that does not open or close is a problem; the steps after it
      // are left, and the page loaded anew.
      const trail = [screen];
      const steps = (SHEETS[screen] ?? []).filter(fits);
      try {
        // A sheet the game opened by itself (the series of days' reward,
        // the Szczodre Gody calendar) closed first, as a player would: it
        // covers the buttons that open the sheets checked here.
        if (steps.length > 0) await closeSheets(view);
        for (const step of steps) {
          if (step.when && (await view.locator(step.when).count()) === 0) continue;
          trail.push(step.name);
          if (step.anew && (await view.locator('#sheet[open]').count()) > 0) await closeByHand(view);
          if (step.pick) await view.locator(step.pick).setInputFiles(picture, { timeout: 5000 });
          else if (step.fill) await view.locator(step.fill).fill(step.value, { timeout: 5000 });
          else if (step.keyed) await view.locator(step.tap).first().evaluate((element) => element.click(), null, { timeout: 5000 });
          else if (step.script) {
            const button = view.locator(step.tap).first();
            await button.click({ timeout: 3000 }).catch(() => button.evaluate((element) => element.click()));
          } else await view.locator(step.tap).click({ timeout: 5000 });
          await view.locator(`${step.within ?? '#sheet[open]'} ${step.ready}`).first().waitFor({ timeout: step.timeout ?? 5000 });
          await view.waitForTimeout(500);
          // With no window over it the page is looked at whole.
          await check(trail.join(' › '), step.within ? null : '#sheet', step.words);
        }
        if (steps.length > 0 && !steps.at(-1).within && (await view.locator('#sheet[open]').count()) > 0) {
          trail.push('Zamknij');
          await closeByHand(view);
        }
      } catch (error) {
        problems += 1;
        console.log(`✖ ${size.name} ${trail.join(' › ')}`);
        console.log(`    sheet: #sheet — ${reasonOf(error)}`);
        await view.reload();
        await view.waitForTimeout(1500);
        await settle(view);
      }
    }
    // The points given anew before anything else (stat-points.js), where
    // STATS_BY_HAND is on: the request over the whole screen and its sliders,
    // as a character from before the change sees them.
    const byHand = whole && await view.evaluate(async () => Boolean((await (await fetch('/api/character')).json()).character?.giving));
    if (byHand && !SIMPLE) {
      const trail = ['punkty na nowo'];
      try {
        sql(`UPDATE characters SET points = '{"strength":100}' WHERE name = '${name}'`);
        await view.goto(`${BASE}/#/walka`);
        await view.reload();
        await view.locator('#sheet[open].sheet--request .points-choice').first().waitFor({ timeout: 10000 });
        await view.waitForTimeout(500);
        await check(trail[0], '#sheet', true);
        trail.push('suwaki');
        await view.locator('.points-choice').nth(1).click({ timeout: 5000 });
        await view.locator('.points-others > summary').click({ timeout: 5000 });
        await view.waitForTimeout(800);
        await check(trail.join(' › '), '#sheet', true);
      } catch (error) {
        problems += 1;
        console.log(`✖ ${size.name} ${trail.join(' › ')}`);
        console.log(`    start: ${reasonOf(error)}`);
      }
      // Its points wait again for the next size, as those of new levels do.
      sql(`UPDATE characters SET points = '{"anew":{"points":{}}}' WHERE name = '${name}'`);
    }
    if (errors.length > 0) {
      problems += errors.length;
      console.log(`✖ ${size.name}: błędy strony: ${errors.join(' | ')}`);
    }
    await context.close();
  }
  await browser.close();
  const sizes = SIZES.reduce((sum, size) => sum + (size.settings?.length ?? 1), 0);
  console.log(problems === 0 ? `✔ ${sizes} rozmiarów ekranu × ${SCREENS.length + (whole ? 4 : 0)} ekranów bez problemów${LANG === 'pl' ? '' : ` (${LANG.toUpperCase()})`}.` : `✖ Problemów: ${problems}.`);
  process.exit(problems === 0 ? 0 : 1);
}

(BOTH ? bothServers : main)().catch((error) => {
  console.error(error);
  process.exit(1);
});
