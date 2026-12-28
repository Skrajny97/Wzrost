// The page's code as the iPhone app has it (tools/ios-client.mjs): without a
// module that is off in the game, whole without it, and the browser's as it
// was. What the names below look for comes from the module's own data too, so
// a new part of it has to stand between the marks as well.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import cosmetics from '../data/cosmetics.json' with { type: 'json' };
import settlement from '../data/settlement.json' with { type: 'json' };
import { clientManifest } from '../tools/client-manifest.mjs';
import { MODULES, iosClient, namedBy, without } from '../tools/ios-client.mjs';
import { varsOf } from '../tools/legal-pages.mjs';

const CLIENT = fileURLToPath(new URL('../src/client', import.meta.url));
const OFF = { BROTHERHOODS: '', EPIC_SKINS: '', HOUSE: '', CAMP_BOARD: '', OSADA_BOARD: '', COURT_BOARD: '', NOTICE_TILES: '', INSIGHT: 'on' };
// Whether the game itself has the module (wrangler.jsonc): the app gets it with the players.
const IN_THE_GAME = varsOf().BROTHERHOODS === 'on';
const app = iosClient('1.2.3 (abc)', OFF);
const read = (path) => readFileSync(join(CLIENT, path), 'utf8');

// The Bractwa module's names: its screens, files, addresses, styles and
// server's words, and from its data the glade, the Łowisko and the masters. The four Bractwa of the Osada, whose orders hang on the
// Tablica and for whom its residents speak, are in the game for everyone and stay.
const { glade, huntingGround, masters } = settlement.brotherhoodsModule;
// The creatures' trophies come with it or with the Chata, whichever the game has.
const TROPHIES = /trophySprite|\btrophies\b|trophiesTab|danger-trophy|creature's trophy|'trofea'|trofeum zdobyte/;
const NAMES = [
  ...[/brotherhoodsGlade|brotherhoodsWaiting|brotherhoodPlaceArt|gladeOn|worldOn|mountGrounds|mountWorld\b/, /screens\/brotherhoods|brotherhood-tale/, /brotherhoods-|\btale-/, /api\/brotherhoods|#\\?\/(bractwa|swiat)\b|'bractwa'|Świat'/, TROPHIES, /Teren\w* Bractw|Kr[ąę]g\w* Bractw|Ksi[ęą]g\w* Bractw|[Mm]odu[łl]\w* Bractw|Bractwa module|Łowisk|quarry\.name|report\.quarry/],
  ...[glade.name, huntingGround.name, 'hunting-ground', ...masters.flatMap(({ id, name }) => [id, name])].map((name) => new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))),
];
const named = (text, names = NAMES) => text.split('\n').flatMap((line, at) => names.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

describe('without the Bractwa module', () => {
  test('nothing of it is in the app’s code, nor its pictures and sounds in the app’s list', () => {
    assert.deepEqual([...app.files].flatMap(([path, text]) => named(text).map((name) => `${path}:${name}`)), []);
    const paths = [...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)];
    assert.deepEqual(paths.filter((path) => /brotherhood|\bworld-(settlement|brotherhoods)/.test(path) || masters.some(({ id }) => path.includes(id))), []);
    // They are looked for well: the browser's files have them all.
    const there = ['/app.js', '/layout.js', '/art.js', '/styles.css', '/screens/brotherhoods.js', '/screens/settlement.js', '/screens/report.js', '/screens/combat.js', '/screens/encyclopedia.js'].map(read).join('\n');
    for (const name of [...NAMES.slice(0, 6), /wiesna/]) assert.match(there, name);
  });

  test('what is left is whole: every script it names is there, with the names it takes, and none of the module’s stays behind', () => {
    const exported = new Map();
    for (const [path, text] of app.files) {
      if (!path.endsWith('.js')) continue;
      const names = new Set([...text.matchAll(/^export (?:async )?(?:const|let|function\*?|class) ([\w$]+)/gm)].map(([, name]) => name));
      for (const [, list] of text.matchAll(/^export \{([^}]*)\}/gm)) for (const one of list.split(',')) if (one.trim()) names.add(one.trim().split(/\s+as\s+/).at(-1));
      exported.set(path, names);
    }
    for (const [path, text] of app.files) {
      if (!path.endsWith('.js')) continue;
      for (const name of namedBy(path, text)) assert.ok(app.files.has(name), `${path} asks for ${name}`);
      for (const [, list, from] of text.matchAll(/^import \{([^}]*)\} from '([^']+)'/gm)) {
        const [target] = namedBy(path, `import {} from '${from}'`);
        for (const one of list.split(',').map((each) => each.trim().split(/\s+as\s+/)[0]).filter(Boolean)) assert.ok(exported.get(target)?.has(one), `${path} takes ${one} from ${from}`);
      }
      // What came with an import cut away is used nowhere.
      const gone = [...read(path).matchAll(/^import \{([^}]*)\} from/gm)].flatMap(([, list]) => list.split(',').map((each) => each.trim().split(/\s+as\s+/).at(-1))).filter(Boolean);
      const kept = new Set([...text.matchAll(/^import \{([^}]*)\} from/gm)].flatMap(([, list]) => list.split(',').map((each) => each.trim().split(/\s+as\s+/).at(-1))));
      for (const name of gone) if (!kept.has(name)) assert.ok(!new RegExp(`\\b${name}\\b`).test(text), `${path} still uses ${name}`);
      if (text !== read(path)) execFileSync(process.execPath, ['--check', '--input-type=module', '-'], { input: text, stdio: ['pipe', 'pipe', 'inherit'] });
    }
    const css = app.files.get('/styles.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/"[^"]*"/g, '');
    assert.equal(css.split('{').length, css.split('}').length);
  });

  test('its list names what it holds: the files changed by their own sums, the others by the browser’s', () => {
    const browser = clientManifest(CLIENT, '1.2.3 (abc)');
    const changed = [];
    for (const [path, sum] of Object.entries(app.manifest.code)) {
      const text = app.files.get(path);
      if (text !== undefined) assert.equal(sum, createHash('sha256').update(text).digest('hex'), path);
      if (sum !== browser.code[path]) changed.push(path);
    }
    assert.deepEqual(changed, [...app.files.keys()].filter((path) => MODULES.some(({ mark }) => new RegExp(`^\\s*(//|/\\*|<!--) \\[${mark}\\]`, 'm').test(read(path)))));
    assert.ok(changed.length >= 8 && changed.includes('/app.js') && changed.includes('/styles.css'));
    assert.deepEqual([app.manifest.version, app.manifest.minAppBuild], [browser.version, browser.minAppBuild]);
    // The browser's list knows nothing of the app's folder.
    assert.ok(Object.keys(browser.code).every((path) => !path.startsWith('/ios/')));
    assert.ok('/screens/brotherhoods.js' in browser.code);
  });
});

// The epic skins: their files, what the scenes and the portraits call of them,
// their styles, and the outfits and their looks from the shop's data.
const { items } = cosmetics;
const EPIC = [/epic-|epic[A-Z]|\bepic\/|\[?\/?Epick\w+ sk[óo]r\w+|epic skins?\b/, /\blivingMap\b|\blivingOn\b/, ...items.filter((item) => item.living).flatMap(({ id, look }) => [id, look]).map((name) => new RegExp(name))];
const epic = (text) => text.split('\n').flatMap((line, at) => EPIC.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the epic skins nothing of them is in the app’s code, nor their pictures in its list', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => epic(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => epic(path).length > 0), []);
  const there = ['/art.js', '/cosmetics.js', '/scenes.js', '/styles.css', '/epic-fx.js'].map(read);
  for (const text of there) assert.notDeepEqual(epic(text), []);
  assert.ok(Object.keys(clientManifest(CLIENT, '1').media).filter((path) => epic(path).length > 0).length >= 24);
});

// „Autorski Wgląd”: its card and page, the talks and the votes, the author's
// part, what the app from the Sklep Play does with its purchase, its styles.
const PASS = [/Autorsk\w* Wgl[ąa]d/, /\binsight(Pass|Door|Heard|Waits|Words|-pass|-talks|-news|-vote-form)|mountInsight|author-insight|\/api\/insight\b/i, /^\s*(:root\S* )?\.insight\b/, /\/wglad\b/];
const pass = (text) => text.split('\n').flatMap((line, at) => PASS.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('nothing of „Autorski Wgląd” is in the app’s code, also where the game has it: Apple’s rules (3.1.3)', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => pass(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual(Object.keys(app.manifest.code).filter((path) => /insight/.test(path)), []);
  // They are looked for well: the browser's files have them all.
  const there = ['/app.js', '/screens/shop.js', '/screens/author.js', '/chat-bubble.js', '/play-billing.js', '/styles.css', '/screens/insight-pass.js', '/screens/insight-talks.js', '/layout.js', '/news.js'].map(read);
  for (const text of there) assert.notDeepEqual(pass(text), []);
});

// What the guild's Forum shares with the talks (src/client/threads.js) is there
// without them, and so is every icon the app's code asks for by its name.
test('the guild’s Forum is whole in the app, and no icon was cut away that something there still draws', () => {
  for (const path of ['/guild-forum.js', '/threads.js']) assert.ok(path in app.manifest.code, path);
  assert.match(app.files.get('/styles.css'), /^\.thread-topic \{/m);
  const icons = app.files.get('/icons.js') ?? read('/icons.js');
  const asked = new Set([...app.files].filter(([path]) => path.endsWith('.js')).flatMap(([, text]) => [...text.matchAll(/\bicon\('([a-z-]+)'/g)].map(([, name]) => name)));
  assert.ok(asked.has('more') && asked.size > 40);
  assert.deepEqual([...asked].filter((name) => !new RegExp(`^  '?${name}'?: \\[`, 'm').test(icons)), []);
});

// The Chata: its screen, the pictures it is drawn from and what it is called
// from, the camp, the cards, the Ranking and the dot; and with it the trophies,
// which the game has once it has either of the two modules (NAMES above).
const HOUSE = [/screens\/house|house-(art|common|decor|plan|scene|visitors?|walk|wall|way)\b|\/art\/house\//, /\b(mountHouse|visitHouse|enterHouse|decorWindow|visitorsBadge|visitorsWindow|wayThrough|houseWalk|houseWay|houseNews|houseWaits|content\.house|camp\.house|by=houses?|names\.houses)\b/, /\/api\/house\b|#\\?\/chata\b|'Chat[ay]'|czeka w Chacie|do Chaty/, /\.house-|class: 'house/];
const house = (text) => text.split('\n').flatMap((line, at) => HOUSE.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the Chata nothing of it is in the app’s code, nor its pictures in its list; the trophies come with either module', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => house(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => house(path).length > 0), []);
  const there = ['/app.js', '/state.js', '/layout.js', '/profile.js', '/styles.css', '/screens/camp.js', '/screens/ranking.js', '/screens/house.js'].map(read);
  for (const text of there) assert.notDeepEqual(house(text), []);
  const [chata, bractwa] = [{ HOUSE: 'on' }, { BROTHERHOODS: 'on' }].map((vars) => iosClient('1', { ...OFF, ...vars }));
  assert.ok('/screens/house.js' in chata.manifest.code && '/art/house/ground.png' in chata.manifest.media && !('/screens/brotherhoods.js' in chata.manifest.code));
  for (const { files } of [chata, bractwa]) assert.match(files.get('/screens/encyclopedia.js'), /trophiesTab/);
});

// The new board of the Obóz and the Warownia (camp-board.js), on the camp's
// screen, in „Ozdoby Obozu”, in "Poproś gildię" and with the Chata.
const BOARD = [/camp-board(-plan)?\.js|\/art\/camp-board\//, /\b(campScene|buildingAlone|houseInCamp|mountBeside|decorationFile|buildingFile|styleFile|content\.campBoard)\b/, /\.camp-(site|signs|beside|hearth)\b/];
const newBoard = (text) => text.split('\n').flatMap((line, at) => BOARD.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the camp’s new board nothing of it is in the app’s code, nor its pictures in its list', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => newBoard(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => newBoard(path).length > 0), []);
  for (const text of ['/screens/camp.js', '/screens/house.js', '/camp-decorations.js', '/guild-help.js', '/styles.css'].map(read)) assert.notDeepEqual(newBoard(text), []);
  // With it, all of it, with the Chata on it or without.
  for (const HOUSE of ['', 'on']) {
    const { files, manifest } = iosClient('1', { ...OFF, CAMP_BOARD: 'on', HOUSE });
    assert.ok('/camp-board.js' in manifest.code && '/art/camp-board/ground-camp.png' in manifest.media);
    if (!HOUSE) assert.deepEqual([...files].flatMap(([path, text]) => house(text).map((name) => `${path}:${name}`)), []);
  }
});

// The new board of the Osada: the board of places, its plan and its pictures.
const PLACES = [/place-board\b/, /\b(placeBoard|placeOver)\b/, /\.board-(map|place|torch)\b/];
const OSADA = [...PLACES, /osada-board-plan|\/art\/osada-board\//, /\bcontent\.osadaBoard\b|settlement-board-view--drawn/];
const newOsada = (text) => text.split('\n').flatMap((line, at) => OSADA.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the Osada’s new board nothing of it is in the app’s code, nor its pictures in its list', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => newOsada(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => newOsada(path).length > 0), []);
  for (const text of ['/screens/settlement.js', '/styles.css'].map(read)) assert.notDeepEqual(newOsada(text), []);
  const { manifest } = iosClient('1', { ...OFF, OSADA_BOARD: 'on' });
  assert.ok('/place-board.js' in manifest.code && '/art/osada-board/ground.png' in manifest.media);
});

// The new board of the guild's gród, drawn the same way, and the siege on its castle.
const COURT = [...PLACES, /guild-court-plan|\/art\/guild-court\//, /\bcontent\.courtBoard\b|guild-board-view--drawn|siege-field--(drawn|snow)|\bDRAWN_FIELD\b/];
const newCourt = (text) => text.split('\n').flatMap((line, at) => COURT.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the gród’s new board nothing of it is in the app’s code, nor its pictures in its list; with it the styles of a board of places come too', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => newCourt(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => newCourt(path).length > 0), []);
  for (const text of ['/guild-board.js', '/guild-board-art.js', '/guild-siege.js', '/styles.css'].map(read)) assert.notDeepEqual(newCourt(text), []);
  for (const on of [{ COURT_BOARD: 'on' }, { OSADA_BOARD: 'on' }]) {
    const { files, manifest } = iosClient('1', { ...OFF, ...on });
    assert.equal('/art/guild-court/ground.png' in manifest.media, Boolean(on.COURT_BOARD));
    assert.match(files.get('/styles.css'), /\.board-place-name/);
  }
});

// The guild's Tablica in squares and notes: its files, styles, words and pictures.
const NOTICE = [/guild-notice-board|guild-trial-notes|guild-request-notes|guild-ask-window|\bnote-board\b/, /\bcontent\.guildNotice\b|\b(noticeSprite|godSeal|NOTICE_PARTS)\b/, /\.notice-(board|note|strip|keeper|seal|row|gift|person|goods|ask)\b/, /\/art\/(guild-notice\/|squares\/guild-(trials|requests)\.)/];
const newNotice = (text) => text.split('\n').flatMap((line, at) => NOTICE.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('without the guild’s Tablica in notes nothing of it is in the app’s code, nor its pictures in its list, and the announcement’s own note stays', () => {
  assert.deepEqual([...app.files].flatMap(([path, text]) => newNotice(text).map((name) => `${path}:${name}`)), []);
  assert.deepEqual([...Object.keys(app.manifest.code), ...Object.keys(app.manifest.media)].filter((path) => newNotice(path).length > 0), []);
  for (const text of ['/screens/guild.js', '/guild-requests.js', '/art.js', '/styles.css'].map(read)) assert.notDeepEqual(newNotice(text), []);
  assert.match(app.files.get('/styles.css'), /\.notice-card\b/);
  const { manifest } = iosClient('1', { ...OFF, NOTICE_TILES: 'on' });
  assert.ok('/guild-notice-board.js' in manifest.code && '/art/guild-notice/chest-open.png' in manifest.media && '/art/squares/guild-trials.png' in manifest.media);
});

// „Stary Obóz” (old-boards.js): the app has the old boards beside the new ones as the
// game has them, for whoever wears it.
test('with the new boards on, the old ones are in the app too, with the Chata on the camp’s, and what chooses between them', async () => {
  const { boardGround, campArt, guildBoardArt, settlementGround } = await import('../src/client/art.js');
  const { files, manifest } = iosClient('1', { ...OFF, HOUSE: 'on', CAMP_BOARD: 'on', OSADA_BOARD: 'on', COURT_BOARD: 'on' });
  assert.ok('/old-boards.js' in manifest.code);
  for (const path of ['/screens/camp.js', '/screens/settlement.js', '/guild-board.js', '/guild-siege.js', '/guild-help.js', '/camp-decorations.js']) assert.match(files.get(path), /\boldBoards\(\)/, path);
  const pictures = [false, true].flatMap((winter) => [...[true, 'home', 'fortress', 'fortress-home'].map((shape) => boardGround(3, shape, winter)), settlementGround(winter)]);
  for (const picture of [...pictures, ...[1, 2, 3, 4, 5].map((level) => campArt('house', level)), guildBoardArt('guild-court'), '/art/camp-board/style-old.png']) assert.ok(picture in manifest.media, picture);
});

// The choice of the server: its screen, its sheet, its line, their words and
// their styles. Which server the page is on (server.js) stays: always the game's.
const SERVERS = [/screens\/servers|\b(openServers|renderServers|serverLine|serverRow|serverAsked|goToServer)\(|\bserver-(card|line|scene|mark|name|own|go|picture|title)|servers-(screen|hero|note)|view-servers/, /[Ww]ybierz serwer|Serwer(ze)? [01{]|drugim serwerze/];
const servers = (text) => text.split('\n').flatMap((line, at) => SERVERS.filter((name) => name.test(line)).map((name) => `${at + 1}: ${name.exec(line)[0]}`));

test('and the app’s page is on the game’s own server alone, whatever an address or the phone’s store says', async () => {
  const stored = { 'insight-server': '1' };
  const place = { hash: '#/s1/osada', pathname: '/', search: '', reload: () => assert.fail('loaded anew') };
  const listeners = [];
  const names = { location: place, history: { replaceState: (_, __, to) => (place.hash = to.slice(to.indexOf('#'))) }, localStorage: { getItem: (key) => stored[key] ?? null, setItem: (key, value) => (stored[key] = value) }, addEventListener: (_, listener) => listeners.push(listener) };
  Object.assign(globalThis, names);
  try {
    const script = iosClient('1', { ...OFF, SERVERS: 'authors' }).files.get('/server.js');
    const { serverHere, addressHere } = await import(`data:text/javascript,${encodeURIComponent(script)}`);
    assert.deepEqual([serverHere(), addressHere('/api/me'), place.hash, stored['insight-server']], ['0', '/api/me', '#/osada', '0']);
    place.hash = '#/s1/walka';
    for (const listener of listeners) listener({});
    assert.deepEqual([serverHere(), place.hash], ['0', '#/walka']);
  } finally {
    for (const name of Object.keys(names)) delete globalThis[name];
  }
});

test('while the other server is not open to everyone, nothing of the choice is in the app’s code', () => {
  for (const word of ['', 'authors']) {
    const { files, manifest } = iosClient('1', { ...OFF, SERVERS: word });
    assert.deepEqual([...files].flatMap(([path, text]) => (path === '/server.js' ? [] : servers(text).map((name) => `${path}:${name}`))), [], word);
    assert.ok(!('/screens/servers.js' in manifest.code));
  }
  assert.ok('/screens/servers.js' in iosClient('1', { ...OFF, SERVERS: 'on' }).manifest.code);
  const there = ['/app.js', '/index.html', '/styles.css', '/push.js', '/screens/servers.js', '/screens/shop-points.js', '/screens/shop-points-app.js'].map(read);
  for (const text of there) assert.notDeepEqual(servers(text), []);
});

test('with the modules on, the app has the browser’s code whole, but for the marks', () => {
  const on = iosClient('1', { BROTHERHOODS: 'on', EPIC_SKINS: 'test', INSIGHT_IOS: 'on', HOUSE: 'on', CAMP_BOARD: 'on', OSADA_BOARD: 'on', COURT_BOARD: 'on', NOTICE_TILES: 'on', SERVERS: 'on' });
  assert.equal(on.files.get('/screens/brotherhoods.js'), read('/screens/brotherhoods.js'));
  assert.equal(on.files.get('/app.js'), read('/app.js'));
  assert.equal(on.files.get('/epic-fx.js'), read('/epic-fx.js'));
  assert.ok('/art/brotherhoods/hunting-ground.png' in on.manifest.media && '/art/epic/walkers/skin-mountain-spirit-male.png' in on.manifest.media);
  // In the game an epic skin without its day waits, and the app has no picture of it.
  const game = Object.keys(iosClient('1', { EPIC_SKINS: 'on' }).manifest.media);
  for (const { look, since } of items.filter((item) => item.living)) assert.equal(game.some((path) => path.includes(`${look}-`)), Boolean(since), look);
  // Off in the game: when that changes, the app gets it with the players.
  assert.deepEqual(MODULES.filter((module) => !module.on(varsOf())).map(({ mark }) => mark), [...(IN_THE_GAME ? [] : ['Bractwa']), ...(varsOf().EPIC_SKINS === 'on' ? [] : ['Epickie skórki']), 'Autorski Wgląd', ...(varsOf().CAMP_BOARD === 'on' ? [] : ['Nowy Obóz']), ...(varsOf().OSADA_BOARD === 'on' ? [] : ['Nowa Osada']), ...(varsOf().COURT_BOARD === 'on' ? [] : ['Nowy Gród']), ...([varsOf().OSADA_BOARD, varsOf().COURT_BOARD].includes('on') ? [] : ['Plansze miejsc']), ...(varsOf().HOUSE === 'on' ? [] : ['Chata']), ...(varsOf().HOUSE === 'on' || IN_THE_GAME ? [] : ['Trofea']), ...(varsOf().NOTICE_TILES === 'on' ? [] : ['Tablica gildii']), ...(varsOf().SERVERS === 'on' ? [] : ['Serwery'])]);
});

test('a page that starts its joined files starts the sources one by one in the app, without those files', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ios-client-'));
  try {
    for (const inside of ['screens', 'joined']) mkdirSync(join(folder, inside));
    const page = (style, src, version = '', watch = '') => `<html lang="pl"${version}>\n  ${watch}<link rel="stylesheet" href="${style}">\n<script type="module" src="${src}"></script>`;
    const joined = page('/joined/styles-1a.css', '/joined/app-2b.js', ' data-page-version="1.2.3 (abc)"', '<script async src="/start.js"></script>\n  ');
    const written = { 'index.html': joined, 'joined/app-2b.js': 'brotherhoodsGlade', 'joined/styles-1a.css': '', 'start.js': '', 'styles.css': '', 'app.js': "import { a } from './screens/a.js';\n// [Bractwa]\nimport { b } from './screens/b.js';\n// [/Bractwa]\n", 'screens/a.js': 'export const a = 1;\n', 'screens/b.js': 'export const b = 1;\n', 'logo.png': 'x' };
    for (const [name, text] of Object.entries(written)) writeFileSync(join(folder, name), text);
    const { manifest, files } = iosClient('1', OFF, folder);
    assert.equal(files.get('/index.html'), page('/styles.css', '/app.js'));
    assert.deepEqual(Object.keys(manifest.code).sort(), ['/app.js', '/index.html', '/logo.png', '/screens/a.js', '/styles.css']);
    // One that is asked for and not there stops the deployment.
    rmSync(join(folder, 'screens/a.js'));
    assert.throws(() => iosClient('1', OFF, folder), /\/screens\/a\.js/);
  } finally {
    rmSync(folder, { recursive: true });
  }
});

test('the marks: what is between them goes, „else” comes in its place, and a mark astray stops it all', () => {
  const text = ['a', '  // [M]', '  b', '  // [M: else]', '  // c // d', '  // [/M]', '/* [M] */', '.e {}', '/* [/M] */', '  <!-- [M] -->', '<main></main>', '  <!-- [/M] -->', '// [Other]', 'f'].join('\n');
  assert.equal(without('M', text), ['a', '  c // d', '// [Other]', 'f'].join('\n'));
  assert.equal(without('N', text), text);
  for (const wrong of ['// [M]\na', '// [/M]', '// [M]\n// [M]\n// [/M]', '// [M: else]', '// [M]\n// [M: else]\ncode();\n// [/M]']) assert.throws(() => without('M', wrong), /\[\/?M\]/, wrong);
});

describe('the app’s package', () => {
  const folder = mkdtempSync(join(tmpdir(), 'ios-bundle-'));
  after(() => rmSync(folder, { recursive: true }));

  test('tools/ios-bundle.mjs packs that code and no other, with the pictures of the first days', () => {
    const said = execFileSync(process.execPath, [fileURLToPath(new URL('../tools/ios-bundle.mjs', import.meta.url)), folder], { encoding: 'utf8', env: { ...process.env, APP_VERSION: '1.2.3 (abc)' } });
    assert.match(said, /Pliki strony w aplikacji: kod \d/);
    const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(folder.length));
    const manifest = JSON.parse(readFileSync(join(folder, 'client-manifest.json'), 'utf8'));
    assert.deepEqual(manifest.code, iosClient('1.2.3 (abc)', varsOf()).manifest.code);
    const media = files.filter((path) => /^\/(art|audio|video)\//.test(path));
    assert.deepEqual(files.filter((path) => !media.includes(path)).sort(), [...Object.keys(manifest.code), '/client-manifest.json'].sort());
    assert.ok(media.length > 500 && media.every((path) => path in manifest.media));
    for (const [path, sum] of Object.entries(manifest.code)) assert.equal(createHash('sha256').update(readFileSync(join(folder, path))).digest('hex'), sum, path);
    const names = varsOf().HOUSE === 'on' ? NAMES.filter((name) => name !== TROPHIES) : NAMES;
    if (!IN_THE_GAME) assert.deepEqual(files.filter((path) => /\.(js|css|html|json)$/.test(path)).flatMap((path) => named(readFileSync(join(folder, path), 'utf8'), names).map((name) => `${path}:${name}`)), []);
  });
});
