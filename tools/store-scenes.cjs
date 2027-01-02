// Raw pictures of the game's best screens for its page in Google Play. One
// command lays a showcase in a local base and takes every scene in Polish and
// in English, on a phone and on two tablets, so that the page can be made anew
// whenever the game has changed. The page's cards are made of them elsewhere.
//
//   NODE_PATH=$(npm root -g) node tools/store-scenes.cjs
//     [--only wyprawa,boss] [--lang pl,en] [--size phone,tab7,tab10]
//     [--out folder] [--base folder] [--port 8441]
//
// It needs Playwright with its Chromium. The tool starts a game of its own over
// a new base, every migration in it (about two minutes), and stops it at the
// end. `--base`: the folder of that base, kept for the next time. `--at <url>
// --sqlite <file>`: instead, a local game that runs already and the file of its
// base (started with the variables of VARS below). `--again`: the showcase is in
// the base already. The pictures: <out>/<pl|en>/<size>/<scene>.png, 1200 × 2700,
// 1260 × 2240 and 2560 × 1440; without `--only` the tablets get the scenes of
// TABLETS alone, and `--only none` lays the showcase and takes nothing. About ten
// seconds a picture on a free machine; a picture whose page crashed, as on a
// machine out of memory, is taken again.
//
// The showcase: four heroes past level 480 in their last forms, their gear
// upgraded, with stars and gems, companions of the last forms, mounts, a whole
// Camp, a Labirynt half way, a guild with land on the Ziemie Niczyje among
// three others, its beast in its oldest form and a few lines in the Czat.
// Everybody is made up: the repository is public, so no player's name may
// stand here.
//
// The pages are the game's own. The tool's stylesheet (HIDDEN) only takes away
// what lies over them, as the tabs at the edge, the Czat's bubble and the dots
// of news, and holds the camera of the fights still. What moves is taken at a
// moment chosen by eye, the same one each time: such a page has a clock of its
// own (ownClock), which the tool slows and stops. A fight comes out a little
// different each time the showcase is laid, so a duel is fought and an
// exploration sent until one has the moment the scene is about. Look at every
// picture before it goes anywhere.
//
// No game of the Salon Gier and nothing of the shop and of the Kampania is
// shown, as the page's rating and its rules have it; only the Salon's house
// stands on the Osada's board, as every player sees it. In December the game is
// in its winter look: the tool stops then, unless `--winter` is given.

const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const HOUR = 3600000;
const DAY = 24 * HOUR;
const PASSWORD = 'pierwszekroki1';

// The sizes of the pictures, in the page's own pixels and how many of the picture's
// there are to one. The small tablet has the game at 125% („Widok” in the settings), so
// that it fills the screen; the large one lies on its side, in the layout of a wide
// screen, with the menu and the Czat beside the game.
const SIZES = {
  phone: { width: 400, height: 900, scale: 3, mobile: true },
  tab7: { width: 630, height: 1120, scale: 2, mobile: true, zoom: 125 },
  tab10: { width: 1280, height: 720, scale: 2, mobile: false },
};
const LOCALES = { pl: 'pl-PL', en: 'en-US' };

const json = (value) => JSON.stringify(value);

// ---------------------------------------------------------------------------
// The local game

// The base of a folder wrangler keeps it in.
function baseIn(folder) {
  const place = path.join(folder, 'v3/d1/miniflare-D1DatabaseObject');
  const file = fs.existsSync(place) && fs.readdirSync(place).find((name) => name.endsWith('.sqlite') && name !== 'metadata.sqlite');
  return file ? path.join(place, file) : null;
}

function openBase(file) {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 15000');
  return db;
}

// What the tool's own game runs with: as the players' one, but without the events
// of a season, the payments, the other server and the test version's own things.
const VARS = ['TEST_MODE:off', 'TEST_LOGINS:', 'AUTHOR_LOGINS:', 'NEWYEAR:', 'WEEKS:off', 'CHAT_JUDGE:', 'SERVERS:', 'PAYMENTS:', 'PAYMENTS_WEB:', 'DISCORD_PUBLIC_KEY:'];

// A game of the tool's own over the base in `folder`, until `stop`.
async function ownGame(folder, port) {
  const at = `http://127.0.0.1:${port}`;
  const answers = () => fetch(at).then(({ ok }) => ok, () => false);
  if (await answers()) throw new Error(`Na porcie ${port} już coś działa. Podaj inny: --port.`);
  const wrangler = path.join(ROOT, 'node_modules/.bin/wrangler');
  const settings = { cwd: ROOT, env: { ...process.env, CI: '1' } };
  const place = ['--persist-to', folder];
  fs.mkdirSync(folder, { recursive: true });
  console.log(`Baza w ${folder}: migracje…`);
  execFileSync(wrangler, ['d1', 'migrations', 'apply', 'DB', '--local', ...place], { ...settings, stdio: ['ignore', 'ignore', 'inherit'] });
  const log = fs.openSync(path.join(folder, 'dev.log'), 'w');
  const server = spawn(wrangler, ['dev', '--port', String(port), '--inspector-port', String(port + 1000), ...place, ...VARS.flatMap((one) => ['--var', one])], { ...settings, stdio: ['ignore', log, log], detached: true });
  // (Its helpers are in its group. It goes with the tool, however that ends.)
  const stop = () => {
    try {
      process.kill(-server.pid);
    } catch {
      // It has ended by itself.
    }
  };
  process.once('exit', stop);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));
  for (let turn = 0; turn < 120 && server.exitCode === null; turn += 1) {
    if (await answers()) return { at, sqlite: baseIn(folder), stop };
    await new Promise((done) => setTimeout(done, 1000));
  }
  stop();
  throw new Error(`Gra nie wstała, zob. ${path.join(folder, 'dev.log')}`);
}

// ---------------------------------------------------------------------------
// The showcase

// Everybody in the pictures is made up. The heroes play; the others only stand
// in the rankings, in the guilds, on the Arena and in the Czat.
const HEROES = {
  mira: {
    name: 'Mira', classId: 'cleric', appearance: 'female', form: 'heaven-sword', level: 486, classLevel: 498,
    worn: { background: 'bg-tower', frame: 'frame-gold' },
    companions: ['dobrogost', 'lubomir', 'bogna'],
  },
  bogdan: {
    name: 'Bogdan', classId: 'warrior', appearance: 'male', form: 'unstoppable', level: 491, classLevel: 499,
    worn: { outfit: 'last-cut', background: 'bg-throne', frame: 'frame-dragon' },
    companions: ['wanda', 'kalina'],
  },
  radomir: {
    name: 'Radomir', classId: 'mage', appearance: 'male', form: 'winter-incarnate', level: 483, classLevel: 497,
    worn: { background: 'bg-aurora', frame: 'frame-stars' },
    companions: ['tomir', 'zorana'],
  },
  milena: {
    name: 'Milena', classId: 'archer', appearance: 'female', form: 'perun-son', level: 494, classLevel: 499,
    worn: { mountSkin: 'dragon', aura: 'aura-radiance', background: 'bg-aurora', frame: 'frame-gold' },
    companions: ['bogna', 'dobrogost'],
  },
};

// Those who go along: of the last forms too, each with its own two skills.
const COMPANIONS = {
  dobrogost: { name: 'Dobrogost', classId: 'warrior', appearance: 'male', form: 'world-shield', traits: ['tough', 'stubborn'], story: 5, relation: 1400 },
  bogna: { name: 'Bogna', classId: 'archer', appearance: 'female', form: 'hunt-god', traits: ['keen', 'swift'], story: 8, relation: 1400 },
  lubomir: { name: 'Lubomir', classId: 'mage', appearance: 'male', form: 'demiurge', traits: ['fiery', 'swift'], story: 11, relation: 1400 },
  wanda: { name: 'Wanda', classId: 'cleric', appearance: 'female', form: 'seraph', traits: ['careful', 'stubborn'], story: 2, relation: 1400 },
  kalina: { name: 'Kalina', classId: 'archer', appearance: 'female', form: 'star-lord', traits: ['keen', 'nimble'], story: 6, relation: 1400 },
  tomir: { name: 'Tomir', classId: 'warrior', appearance: 'male', form: 'gods-champion', traits: ['tough', 'fiery'], story: 9, relation: 1400 },
  zorana: { name: 'Zorana', classId: 'shadow', appearance: 'female', form: 'soul-lord', traits: ['swift', 'nimble'], story: 13, relation: 1400 },
};

// The guilds: the heroes' own, led by Mira, and its rivals in the Podbój. Each has
// its name in both languages, its crest, its people and what it holds on the Ziemie
// Niczyje: [kind, hours held].
const GUILDS = [
  {
    tag: 'SG', pl: 'Strażnicy Grodu', en: 'Keepers of the Hold', crest: 'tower-amber', holds: [['fields', 9.4], ['altar', 3.2], ['mine', 16.7]],
    people: ['mira', 'bogdan', 'radomir', 'milena', 'Radogost', 'Dobrawa', 'Sulimir', 'Jarmila', 'Wszebor', 'Zbyszko', 'Lubawa', 'Gniewomir', 'Iskra', 'Borzymir'],
  },
  { tag: 'WW', pl: 'Wilcza Wataha', en: 'The Wolf Pack', crest: 'wolf-graphite', holds: [['forest', 6.1], ['forge', 11.5]], people: ['Sambor', 'Zora', 'Racibor', 'Malina', 'Drogomir', 'Wojmira'] },
  { tag: 'DP', pl: 'Dzieci Peruna', en: 'Children of Perun', crest: 'axes-red', holds: [['quarry', 4.8], ['treasury', 13.9]], people: ['Ostromir', 'Bogusia', 'Witomir', 'Halina', 'Domarad', 'Radomira'] },
  { tag: 'KS', pl: 'Krucza Straż', en: 'The Raven Watch', crest: 'moon-violet', holds: [['lake', 7.3], ['obelisk', 2.4]], people: ['Kazimir', 'Jagoda', 'Mojmir', 'Dobromira', 'Krzesimir', 'Rusana'] },
];
// The last forms in turn, for those who only stand in the guilds.
const FORMS = [
  ['warrior', 'gods-champion'], ['mage', 'demiurge'], ['cleric', 'seraph'], ['archer', 'star-lord'], ['shadow', 'dark-king'], ['warrior', 'world-shield'], ['archer', 'hunt-god'],
  ['mage', 'wilds-father'], ['cleric', 'all-seeing'], ['shadow', 'soul-lord'], ['warrior', 'unstoppable'], ['mage', 'winter-incarnate'], ['archer', 'perun-son'], ['shadow', 'navia-emperor'], ['cleric', 'heaven-sword'],
];
// The one Bogdan's team beats on the Arena, with his own two: of the same forms'
// heights, in gear a little worse than the heroes'.
const RIVAL = { name: 'Sambor', classId: 'mage', appearance: 'male', form: 'winter-incarnate', level: 488, classLevel: 494, companions: ['tomir', 'zorana'], worse: 4 };
// The beast Mira's guild has raised to its oldest form.
const KEEPER = { kind: 'jantar', pl: 'Bursztynek', en: 'Ember' };
// The Czat beside the game on a wide screen, each language's on the channel its page
// opens at: who, how many minutes ago and what.
const CHANNELS = { pl: 'global', en: 'english' };
const TALK = [
  ['Radogost', 66, 'Dobry wieczór wszystkim! Kto idzie dziś na Najazd?', 'Good evening, everyone! Who is up for an Invasion today?'],
  ['Jagoda', 64, 'Ja! Daj mi chwilę, wracam z Wierzchołka Świata.', "Me! Give me a moment, I'm on my way back from the Top of the World."],
  ['Kazimir', 51, 'Złotogrzywy pokonany za pierwszym podejściem!', 'Beat Goldmane on the first try!'],
  ['Lubawa', 50, 'Gratulacje! Kogo masz w drużynie?', 'Well done! Who is in your team?'],
  ['Kazimir', 48, 'Tarczę Świata z przodu i Serafinę z tyłu.', 'A Shield of the World in front and a Seraph at the back.'],
  ['Ostromir', 33, 'Kto zajął nam Obelisk? Wrócimy po niego wieczorem.', "Who took our Obelisk? We'll be back for it tonight."],
  ['Krzesimir', 31, 'My! Zapraszamy, czekamy na Was.', 'We did! Come over, we are waiting.'],
  ['Dobrawa', 17, 'Nasz Opiekun dorósł dziś do ostatniej formy. Jest piękny!', "Our Keeper reached its last form today. It's beautiful!"],
  ['Iskra', 9, 'Pierwszy raz doszłam w Labiryncie do Strażnika. Trzymajcie kciuki!', "I've reached the Labyrinth's Guardian for the first time. Wish me luck!"],
  ['Witomir', 4, 'Powodzenia! Widzimy się na Arenie.', 'Good luck! See you in the Arena.'],
];

const SLOTS = ['weapon', 'chest', 'offhand', 'head', 'amulet', 'hands', 'feet', 'ring', 'talisman'];

// What a hero wears: the best bases of its class level, rarities that change
// along the doll, every item at +10 with its stars and a gem.
const RARITIES = { weapon: 'divine', chest: 'divine', head: 'mythic', offhand: 'mythic', amulet: 'divine', hands: 'legendary', feet: 'mythic', ring: 'divine', talisman: 'legendary' };
const STARS = { weapon: 5, chest: 4, head: 3, offhand: 3, amulet: 5, hands: 2, feet: 3, ring: 4, talisman: 3 };
const GEMS = { weapon: 'ruby', chest: 'diamond', head: 'sapphire', offhand: 'emerald', amulet: 'diamond', hands: 'amethyst', feet: 'emerald', ring: 'ruby', talisman: 'sapphire' };

async function tools() {
  const at = (file) => import(path.join(ROOT, file));
  const engine = await at('src/engine/index.js');
  const { loadData } = await at('tools/validate-data.mjs');
  const { bestBase, keptItem } = await at('tools/difficulty-sim.mjs');
  const { KIT, OTHER_BASES } = await at('tools/simulate.mjs');
  const { evolvedSkills } = await at('tools/evolution-sim.mjs');
  const keeper = await at('src/engine/keeper.js');
  return { engine, keeper, content: engine.buildContent(loadData()), bestBase, keptItem, KIT, OTHER_BASES, evolvedSkills };
}

function gearOf({ classId, form, level, classLevel, rarities = RARITIES, stars = STARS, seed = '', worse = 0 }, kit) {
  const { engine, content, bestBase, keptItem, KIT, OTHER_BASES } = kit;
  const key = engine.gearKey(classId, form, content);
  const lists = engine.gearLists(key, content);
  const armor = Object.fromEntries(lists.armor.map((family) => [content.basesById[family].slot, family]));
  const families = { weapon: lists.weapons[0], ...KIT[classId], ...(key !== classId && { offhand: lists.offhands[0], ...armor }), ...OTHER_BASES };
  const [mainStat] = Object.entries(engine.autoPointsOf(key, content)).sort((a, b) => b[1] - a[1])[0];
  const rng = engine.createRng(`showcase:${classId}:${form}:${seed}`);
  return SLOTS.map((slot) => {
    const item = keptItem({ baseId: bestBase(families[slot], classLevel, content).id, level, rarityId: rarities[slot], mainStat }, rng, content);
    return worse > 0 ? { ...item, upgrade: 10 - worse, gem: GEMS[slot] } : { ...item, upgrade: 10, stars: stars[slot], gem: GEMS[slot] };
  });
}

// The path of a form: the skill its first evolution grew out of.
function pathOf(form, content) {
  let evolution = content.evolutionsById[form];
  while (evolution.from) evolution = content.evolutionsById[evolution.from];
  return evolution.path;
}

const COMPANION_RARITIES = { weapon: 'mythic', chest: 'mythic', head: 'legendary', offhand: 'legendary', amulet: 'mythic', hands: 'legendary', feet: 'legendary', ring: 'mythic', talisman: 'epic' };

function companionOf(id, hero, kit) {
  const one = COMPANIONS[id];
  const { content } = kit;
  const own = pathOf(one.form, content);
  const other = content.skills.find((skill) => skill.classId === one.classId && skill.id !== own);
  return {
    id: `showcase:${id}`, name: one.name, appearance: one.appearance, classId: one.classId, level: hero.level, traits: one.traits, skills: [own, other.id], profession: 'gathering', story: one.story, relation: one.relation,
    gear: gearOf({ classId: one.classId, form: one.form, level: hero.level - 3, classLevel: hero.classLevel, rarities: COMPANION_RARITIES, seed: id, worse: hero.worse ?? 0 }, kit),
  };
}

// Today's Labirynt half done: the map of the day's four levels with the most kinds of
// chambers, the party in its third row with a few blessings, and every way open
// before it. The maps are the day's, the same for everybody.
function labyrinthOf(hero, kit, now) {
  const { engine, content } = kit;
  const day = engine.labyrinthDay(now, content);
  const seen = ({ rows }, path) => new Set(rows.flatMap((rooms, row) => rooms.filter((_, index) => row > 2 || path[row] === index).map(({ type }) => type))).size;
  const ways = content.labyrinth.levels.flatMap((_, index) => {
    const map = engine.labyrinthMap(day, index + 1, content);
    const walk = (path) => (path.length === 3 ? [path] : map.rows[path.length - 1][path.at(-1)].links.flatMap((next) => walk([...path, next])));
    return map.rows[0].flatMap((_, first) => walk([first])).map((path) => ({ level: index + 1, path, kinds: seen(map, path), ahead: map.rows[2][path[2]].links.length }));
  });
  const { level, path } = ways.sort((a, b) => b.kinds - a.kinds || b.ahead - a.ahead || b.level - a.level)[0];
  const team = (hero.companions ?? []).slice(0, 2).map((id) => `showcase:${id}`);
  return {
    day, level, row: 2, room: path[2], path, cleared: level - 1, over: null, team, hp: { me: 0.94, [team[0]]: 0.82, [team[1]]: 0.88 }, charLevel: hero.classLevel,
    blessings: ['might', 'stone-skin', 'keen-eye', 'first-blood'], pending: null, gains: { xp: 18460200, gold: 412600, shards: 21, artifacts: level - 1 }, seed: 'showcase',
  };
}

// The rows of a hero over the one the game made: levels, points, skills, gear,
// goods and the whole camp.
function dress(db, hero, kit, now) {
  const { engine, content, evolvedSkills } = kit;
  const row = db.prepare('SELECT id, user_id FROM characters WHERE name = ?').get(hero.name);
  const evolution = content.evolutionsById[hero.form];
  const professions = Object.fromEntries(content.professions.map(({ id }, index) => [id, { level: 168 - index * 7, xp: 0 }]));
  const skills = evolvedSkills(evolution, hero.classLevel, content);
  const character = { classId: hero.classId, level: hero.level, classLevel: hero.classLevel, points: {}, position: content.classesById[hero.classId].position, appearance: hero.appearance, evolution: hero.form, skills, professions };
  character.points = engine.autoDistribute(character, content);
  const set = (values) => {
    const names = Object.keys(values);
    db.prepare(`UPDATE characters SET ${names.map((name) => `${name} = ?`).join(', ')} WHERE id = ?`).run(...names.map((name) => (values[name] !== null && typeof values[name] === 'object' ? json(values[name]) : values[name])), row.id);
  };
  set({
    level: hero.level,
    class_level: hero.classLevel,
    xp: Math.round(engine.xpToNext(hero.level, content) * 0.64),
    class_xp: Math.round(engine.classXpToNext(hero.classLevel, content) * 0.81),
    points: { anew: { points: character.points, more: 0, at: now, advice: 3 } },
    skills,
    evolution: hero.form,
    professions,
    hp: 99999999,
    hp_at: now,
    gold: 48726350,
    system_points: 1480,
    time_points: 2740,
    time_points_at: now,
    resources: { wood: 415110, stone: 225155, 'iron-ore': 229925 },
    met: Object.keys(content.monstersById),
    discovered: Object.fromEntries(content.trophies.filter(({ monster }, index) => index % 7 !== 3 || content.monstersById[monster].champion).map(({ monster }) => [`trophy:${monster}`, 1])),
    herbs: Object.fromEntries(Object.keys(content.herbsById).map((id, index) => [id, 940 - index * 37])),
    potions: { 'great-healing-balm': 64, 'mana-elixir': 48, 'aurochs-strength-brew': 21, 'falcon-eye-draught': 18, 'halny-wind-draught': 26, 'living-water': 12 },
    minerals: Object.fromEntries(Object.keys(content.mineralsById).map((id, index) => [id, 1860 - index * 130])),
    pantry: { 'golden-carp-herbs': 14, 'switez-soup': 9, 'mokosh-feast': 22, kutia: 17, 'golden-fish': 41, 'mokosh-grain': 128, salmon: 86 },
    materials: { 'material:legendary': 412, 'material:mythic': 236, 'material:divine': 74, 'material:epic': 1380 },
    parts: Object.fromEntries(Object.keys(content.partsById).map((id, index) => [id, 2400 - index * 260])),
    towers: { best: { solo: 418, party: 396 } },
    portals: { best: { gold: 400, wood: 390, stone: 380, ore: 380, materials: 370, parts: 360 } },
    labyrinth: labyrinthOf(hero, kit, now),
    winter: { decorations: ['decor-lanterns', 'decor-well', 'decor-flowerbed', 'decor-beehive', 'decor-crystal', 'decor-idol', 'decor-scarecrow'] },
    tutorial: null,
    week_seen: now + 400 * DAY,
    cosmetics: { owned: [...new Set(Object.values(hero.worn ?? {}).flat())], ...hero.worn },
    avatar_at: 1,
    collector_at: 1,
    settlement: {
      reputation: { herbalists: 1400, smiths: 1400, hunters: 1400, merchants: 1400 },
      relations: Object.fromEntries(content.settlement.residents.map(({ id }) => [id, 1400])),
      mount: 4,
      companions: (hero.companions ?? []).map((id, index) => ({ ...companionOf(id, hero, kit), ...(index > 1 && { stays: true }) })),
    },
    core: {
      open: true,
      shards: 18460,
      gem: 'diamond',
      absorbed: [
        ['sacred', 'large', 'divine', ['mana', 'wisdom'], 'rally'],
        ['lightning', 'large', 'mythic', ['speed', 'crit'], 'opening-crit'],
        ['nature', 'large', 'divine', ['hp', 'vitality'], 'shield'],
        ['fire', 'medium', 'mythic', ['damage', 'main-stat'], null],
        ['sacred', 'medium', 'mythic', ['mana', 'magic-pierce'], null],
      ].map(([element, size, rarity, traits, ability], index) => ({ id: 800001 + index, element, size, rarity, traits, ability, upgrade: 10, spent: 0 })),
    },
  });
  for (const table of ['items', 'activities', 'hunt_runs', 'reports']) db.prepare(`DELETE FROM ${table} WHERE character_id = ?`).run(row.id);
  // An exploration of old: on its very first one a character meets no champion.
  db.prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?1, 'showcase-' || ?1, 'herbs', 1, '{}', '{}')").run(row.id);
  const put = db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, ?)');
  for (const item of gearOf(hero, kit)) put.run(row.id, item.slot, json(item), 1);
  db.prepare('DELETE FROM buildings WHERE character_id = ?').run(row.id);
  const build = db.prepare('INSERT INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at) VALUES (?, ?, ?, 0, 1, ?)');
  for (const building of content.buildings) build.run(row.id, building.id, building.beyond?.maxLevel ?? building.maxLevel, now - HOUR);
  build.run(row.id, 'camp', content.camp.maxLevel, null);
  build.run(row.id, 'fortress', 1, null);
  build.run(row.id, 'house', content.house.building.maxLevel, null);
  // The Chata with the last look of every slot and the champions on its wall.
  const champions = content.trophies.filter(({ monster }) => content.monstersById[monster].champion).map(({ monster }) => monster).reverse();
  const house = {
    rooms: Object.fromEntries(content.house.rooms.filter(({ cost }) => cost).map(({ id }) => [id, 5])),
    looks: Object.fromEntries(content.house.slots.map(({ id, looks }) => [id, looks.at(-1).id])),
    owned: Object.fromEntries(content.house.slots.map(({ id, looks }) => [id, looks.map((look) => look.id)])),
    gifts: content.house.decor.gifts.map(({ id }) => id),
    wall: champions.slice(0, content.house.rooms.find(({ wall }) => wall).wall),
  };
  db.prepare('INSERT OR REPLACE INTO houses (character_id, state, decor, level, version) VALUES (?, ?, 1640, 5, 1)').run(row.id, json(house));
  return row.id;
}

const femaleName = (name) => name.endsWith('a');

// Somebody who only stands in a guild, a ranking or on the Arena: a character of an
// account of its own, with the levels, the form and the gear of the heroes.
function stand(db, name, index, kit, now) {
  const { engine, content, evolvedSkills } = kit;
  const own = name === RIVAL.name ? RIVAL : null;
  const [classId, form] = own ? [own.classId, own.form] : FORMS[index % FORMS.length];
  const [level, classLevel] = own ? [own.level, own.classLevel] : [492 - ((index * 7) % 41), 498 - ((index * 5) % 37)];
  const login = `other_${name.toLowerCase()}`;
  db.prepare('INSERT OR IGNORE INTO users (login, password_hash, created_at) VALUES (?, ?, 1)').run(login, 'x');
  const { id: user } = db.prepare('SELECT id FROM users WHERE login = ?').get(login);
  const { position } = content.classesById[classId];
  const appearance = femaleName(name) ? 'female' : 'male';
  db.prepare("INSERT OR IGNORE INTO characters (user_id, role, name, name_key, class_id, position, appearance, hp, hp_at, created_at) VALUES (?, 'player', ?, ?, ?, ?, ?, 1, 1, 1)").run(user, name, name.toLowerCase(), classId, position, appearance);
  const { id } = db.prepare('SELECT id FROM characters WHERE name = ?').get(name);
  const skills = evolvedSkills(content.evolutionsById[form], classLevel, content);
  const points = engine.autoDistribute({ classId, level, classLevel, points: {}, position, appearance, evolution: form, skills, professions: {} }, content);
  db.prepare('UPDATE users SET seen_at = ? WHERE id = ?').run(now, user);
  db.prepare('UPDATE characters SET level = ?, class_level = ?, class_id = ?, position = ?, appearance = ?, evolution = ?, skills = ?, points = ?, settlement = ?, hp = 99999999, hp_at = ?, tutorial = NULL WHERE id = ?').run(
    level, classLevel, classId, position, appearance, form, json(skills), json({ anew: { points, more: 0, at: now, advice: 3 } }), json({ companions: (own?.companions ?? []).map((one) => companionOf(one, own, kit)) }), now, id,
  );
  db.prepare('DELETE FROM items WHERE character_id = ?').run(id);
  const put = db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, 1)');
  for (const item of gearOf({ classId, form, level, classLevel, seed: name, worse: own?.worse ?? 0 }, kit)) put.run(id, item.slot, json(item));
  return id;
}

// The guilds with their people, then what they hold on the Ziemie Niczyje and the
// beast the heroes' own has raised. `ask`: the game's server asked as Mira, who
// leads it: the map is the server's to make.
async function guilds(db, kit, now, ask) {
  const { engine, content } = kit;
  const named = (one) => HEROES[one]?.name ?? one;
  let count = 0;
  for (const table of ['guild_members', 'guild_keeper_cares', 'guild_keeper_nights', 'guild_keeper_loot', 'guild_keeper_fights', 'guild_keepers', 'conquest_bars', 'conquest_defenders', 'conquest_breaks', 'conquest_chests', 'conquest_attacks']) db.exec(`DELETE FROM ${table}`);
  for (const guild of GUILDS) {
    db.prepare('INSERT OR IGNORE INTO guilds (name, name_key, tag, created_at, crest) VALUES (?, ?, ?, 1, ?)').run(guild.pl, guild.pl.toLowerCase(), guild.tag, guild.crest);
    guild.id = db.prepare('SELECT id FROM guilds WHERE tag = ?').get(guild.tag).id;
    guild.ids = guild.people.map((one) => (HEROES[one] ? db.prepare('SELECT id FROM characters WHERE name = ?').get(named(one)).id : stand(db, one, (count += 1), kit, now)));
    const join = db.prepare('INSERT INTO guild_members (character_id, guild_id, role, joined_at) VALUES (?, ?, ?, ?)');
    guild.ids.forEach((id, index) => join.run(id, guild.id, index === 0 ? 'leader' : index < 3 ? 'deputy' : 'member', 2 + index));
  }
  db.prepare("UPDATE users SET seen_at = ? WHERE login LIKE 'hero_%'").run(now);
  db.exec('UPDATE conquest_territories SET guild_id = NULL, ends_at = NULL, shield_until = NULL');
  await ask('GET', '/api/guild/conquest');
  for (const guild of GUILDS) {
    for (const [kind, held] of guild.holds) {
      const since = now - Math.round(held * HOUR);
      db.prepare('UPDATE conquest_territories SET guild_id = ?, tenure = tenure + 1, since = ?, ends_at = ?, shield_until = ? WHERE kind = ? AND copy = 1').run(guild.id, since, since + 24 * HOUR, since + HOUR, kind);
      const { id, tenure } = db.prepare('SELECT id, tenure FROM conquest_territories WHERE kind = ? AND copy = 1').get(kind);
      guild.ids.slice(0, 3).forEach((defender, place) => db.prepare('INSERT INTO conquest_defenders (territory_id, tenure, character_id, place) VALUES (?, ?, ?, ?)').run(id, tenure, defender, place));
    }
  }
  const [own] = GUILDS;
  const week = engine.questPeriod('weekly', now, content).key;
  const midnight = engine.questPeriod('daily', now, content).startsAt;
  const { keeperEvent, newKeeper } = kit.keeper;
  const grown = (seed) => ({ ...newKeeper(seed, now, content), kind: KEEPER.kind, stage: 'elder', needs: { food: 92, play: 88, clean: 96, health: 100 }, growth: 21 * DAY, path: { strength: 64, stamina: 41, wisdom: 52 }, stageAt: now - 21 * DAY });
  // (Without an adventure just now: one of them takes it away from home.)
  const state = Array.from({ length: 200 }, (_, turn) => grown(`showcase${turn}`)).find((one) => !keeperEvent(one, now, midnight, content)) ?? grown('showcase');
  db.prepare("INSERT INTO guild_keepers (guild_id, kind, name, state, version, record, raised) VALUES (?, ?, ?, ?, 1, 34, ?)").run(own.id, KEEPER.kind, KEEPER.pl, json(state), json([{ kind: 'falofoka', name: null }, { kind: 'gwiazdozwierz', name: null }]));
  own.ids.forEach((id, index) => db.prepare('INSERT INTO guild_keeper_cares (character_id, guild_id, kept, at, helped_at, week, helps) VALUES (?, ?, 3, ?, ?, ?, ?)').run(id, own.id, now - HOUR, now - HOUR, week, 21 - index));
}

// What a language has of its own: the guilds' names and their beast's, and the Czat.
function inLanguage(db, lang, now = Date.now()) {
  for (const guild of GUILDS) db.prepare('UPDATE guilds SET name = ?, name_key = ? WHERE tag = ?').run(guild[lang], guild[lang].toLowerCase(), guild.tag);
  db.prepare('UPDATE guild_keepers SET name = ?').run(KEEPER[lang]);
  db.exec('DELETE FROM chat_messages');
  db.prepare('UPDATE users SET language = ?, chat_rules_at = COALESCE(chat_rules_at, 1)').run(lang);
  const say = db.prepare('INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at) SELECT ?, user_id, id, name, level, class_id, ?, ? FROM characters WHERE name = ?');
  for (const [name, ago, pl, en] of TALK) say.run(CHANNELS[lang], { pl, en }[lang], now - ago * 60000, name);
}

// ---------------------------------------------------------------------------
// The pages

// What is hidden in every picture: the tabs at the screen's edges, the chat's
// bubble and the yellow dots that call a player somewhere. And a fight's camera
// stands still: at a strong blow it comes closer and cuts the cards at the edge.
const HIDDEN = `
  .arena-stage { transform: none !important; }
  .edge-tabs, .chat-bubble, .chat-say, .chat-back, .back-to-top, .toast, .narrator, .guide-note, .guide-ring,
  .community-dot, .board-place-dot, .guild-place-dot, .ex-square-dot, .ex-node-dot, .camp-plot-dot, .settlement-place-dot,
  .encyclopedia-dot, .fold-part-dot, .chat-bubble-dot, .char-switch-dot, .guild-stash-pocket-dot, .nav-item--ready .nav-icon::after,
  .camp-button--ready::after, .encyclopedia-button--ready::after, .quest-button--ready::after, .system-shop--ready::after, .settings-button--ready::after { display: none !important; }
  *::-webkit-scrollbar { display: none; }
`;

// In the page, before the game: the stylesheet over the game's own. One made by a
// script, as the game's headers refuse a <style>.
function hide(css) {
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(css);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
}

async function closeWindows(view) {
  for (let quiet = 0, tries = 0; quiet < 3 && tries < 14; tries += 1) {
    const closed = await view.evaluate(() => {
      const open = [...document.querySelectorAll('dialog[open]')];
      for (const dialog of open) {
        (dialog.querySelector('.sheet-close') ?? dialog).click();
        if (dialog.open) dialog.close();
      }
      return open.length;
    });
    quiet = closed ? 0 : quiet + 1;
    await view.waitForTimeout(closed ? 250 : 120);
  }
}

async function go(view, hash) {
  await view.goto(`${view.base}/${hash}`, { waitUntil: 'networkidle' }).catch(() => {});
  await view.locator('#view-game:not([hidden])').waitFor({ timeout: 20000 });
  await view.waitForTimeout(300);
}

// The game at work: `at` and `sqlite`, one that runs already.
async function open({ at, sqlite }) {
  const { chromium } = require('playwright');
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  const db = openBase(sqlite);
  const signed = new Map();
  const game = {
    base: at,
    db,
    browser,
    // A hero signed in: the cookies of its account.
    async sign(hero) {
      if (!signed.has(hero)) {
        const context = await browser.newContext();
        const page = await context.newPage();
        await page.goto(at);
        const login = `hero_${hero}`;
        const status = await page.evaluate(async (body) => (await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).status, { identifier: login, password: PASSWORD });
        if (status >= 400) throw new Error(`${hero} nie wchodzi do gry: ${status}`);
        signed.set(hero, await context.storageState());
        await context.close();
      }
      return signed.get(hero);
    },
    // A page of the game as `hero` sees it. `hour`: the hour of the day in Poland
    // the page lives at, for the light of its boards and roads.
    async page({ hero, lang = 'pl', size = 'phone', hour, raw = false, clock = false }) {
      const { width, height, scale, mobile, zoom } = SIZES[size];
      db.prepare('UPDATE users SET language = ? WHERE login = ?').run(lang, `hero_${hero}`);
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, isMobile: mobile, hasTouch: mobile, locale: LOCALES[lang], timezoneId: hour === undefined ? 'Europe/Warsaw' : zoneAt(hour), storageState: await game.sign(hero) });
      if (zoom) await context.addInitScript((kept) => localStorage.setItem('insight.zoom', kept), String(zoom));
      if (hour !== undefined) await context.addInitScript(shiftClock, shiftTo(hour));
      if (clock) await context.addInitScript(ownClock);
      if (!raw) await context.addInitScript(hide, HIDDEN);
      const view = await context.newPage();
      view.base = at;
      return view;
    },
    async close() {
      await browser.close();
      db.close();
    },
  };
  return game;
}

// How many ms on is the next moment it is `hour` in Poland.
function shiftTo(hour) {
  const now = new Date();
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now).split(':').map(Number);
  const on = (hour * 60 - (h * 60 + m) + 1440) % 1440;
  return (on > 720 ? on - 1440 : on) * 60000;
}

// The time zone in which it is about `hour` o'clock now: by it the page writes the
// hours, as the one a report comes at.
function zoneAt(hour) {
  const ahead = ((hour - new Date().getUTCHours() + 36) % 24) - 12;
  return ahead === 0 ? 'UTC' : `Etc/GMT${ahead > 0 ? '-' : '+'}${Math.abs(ahead)}`;
}

// In the page, before the game: its clock so many ms ahead. The game takes the
// server's time from the server, so only what goes by the day's hour moves.
function shiftClock(shift) {
  const Real = Date;
  class Shifted extends Real {
    constructor(...args) {
      if (args.length === 0) super(Real.now() + shift);
      else super(...args);
    }
    static now() {
      return Real.now() + shift;
    }
  }
  globalThis.Date = Shifted;
}

// In the page, before the game: a clock of its own for what moves by the page's
// scripts (the walking scene, a fight), which can go slower, stand and be set to a
// moment. The animations of the browser's own go by theirs: `pace` keeps the two
// together.
function ownClock() {
  const real = performance.now.bind(performance);
  const later = window.setTimeout.bind(window);
  const never = window.clearTimeout.bind(window);
  const frame = window.requestAnimationFrame.bind(window);
  let [rate, from, base] = [1, real(), real()];
  const now = () => base + (real() - from) * rate;
  const waiting = new Map();
  let count = 1e6;
  Object.defineProperty(performance, 'now', { value: now, configurable: true });
  window.setTimeout = (run, ms = 0, ...args) => {
    count += 1;
    waiting.set(count, { due: now() + Math.max(0, Number(ms) || 0), run: () => run(...args) });
    return count;
  };
  window.clearTimeout = (id) => void (waiting.delete(id) || never(id));
  window.requestAnimationFrame = (run) => frame(() => run(now()));
  const beat = () => {
    const at = now();
    for (const [id, one] of [...waiting].filter(([, { due }]) => due <= at).sort(([, a], [, b]) => a.due - b.due)) {
      if (!waiting.delete(id)) continue;
      try {
        one.run();
      } catch (error) {
        later(() => {
          throw error;
        });
      }
    }
    later(beat, 4);
  };
  beat();
  window.ownClock = {
    now,
    frame,
    pace(next) {
      [base, from, rate] = [now(), real(), next];
    },
    // Everything stands, at the moment `at` where it is given.
    stop(at = now()) {
      [base, from, rate] = [at, real(), 0];
      for (const animation of document.getAnimations()) animation.pause();
    },
  };
  // A flight drawn by a worker would go by the worker's own time.
  delete window.Worker;
}

// The page's two clocks at `rate` of their own pace.
async function pace(view, rate) {
  view.session ??= await view.context().newCDPSession(view);
  await view.session.send('Animation.setPlaybackRate', { playbackRate: rate });
  await view.evaluate((next) => window.ownClock.pace(next), rate);
}

// The walking scene at the moment `at` of its time (ms), standing: the land, the
// path, the steps and a mount's wings all as they are then.
async function holdWalk(view, at) {
  await view.evaluate((moment) => {
    const walk = document.querySelector('.scene-walk');
    const land = walk.querySelector('.scene-land').getAnimations()[0];
    const phase = -land.effect.getTiming().delay;
    // (A land that stands already has no start any more.)
    window.walkFrom ??= land.startTime;
    window.ownClock.stop(moment - phase + window.walkFrom);
    for (const animation of walk.getAnimations({ subtree: true })) animation.currentTime = moment - phase;
  }, at);
  await view.waitForTimeout(400);
}

// The heroes' accounts and characters, then the whole showcase in the base.
async function build(game, { now = Date.now() } = {}) {
  const { db, browser, base } = game;
  const kit = await tools();
  const context = await browser.newContext({ locale: LOCALES.pl });
  const page = await context.newPage();
  await page.goto(base);
  const api = (method, url, body) =>
    page.evaluate(
      async ({ method, url, body }) => {
        const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
        return { status: response.status, data: await response.json().catch(() => null) };
      },
      { method, url, body },
    );
  for (const [id, hero] of Object.entries(HEROES)) {
    const login = `hero_${id}`;
    if (!db.prepare('SELECT 1 FROM users WHERE login = ?').get(login)) {
      const made = await api('POST', '/api/auth/register', { login, email: `${login}@example.com`, password: PASSWORD, adult: true });
      if (made.status >= 400) throw new Error(`Nie powstało konto ${login}: ${json(made.data)}`);
    }
    db.prepare('UPDATE users SET email_confirmed_at = 1, rating_asked_at = 1, account_name_hint = 1, news_seen = 1000000, news_asked = 1000000, adult_confirmed_at = COALESCE(adult_confirmed_at, 1) WHERE login = ?').run(login);
    await api('POST', '/api/auth/login', { identifier: login, password: PASSWORD });
    if (!db.prepare('SELECT 1 FROM characters WHERE name = ?').get(hero.name)) {
      const made = await api('POST', '/api/character', { name: hero.name, classId: hero.classId, appearance: hero.appearance });
      if (made.status >= 400) throw new Error(`Nie powstała postać ${hero.name}: ${json(made.data)}`);
    }
    dress(db, hero, kit, now);
    await api('POST', '/api/streak', {});
  }
  await context.close();
  const ask = await asHero(game, 'mira');
  try {
    await guilds(db, kit, now, ask);
  } finally {
    await ask.close();
  }
}

// ---------------------------------------------------------------------------
// The scenes

// The game's server asked as `hero`, in the language its account has.
async function asHero(game, hero, lang = 'pl') {
  const view = await game.page({ hero, lang });
  await view.goto(game.base);
  const ask = async (method, url, body) => {
    const { status, data } = await view.evaluate(
      async ([method, url, body]) => {
        const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body === null ? undefined : JSON.stringify(body) });
        return { status: response.status, data: await response.json().catch(() => null) };
      },
      [method, url, body ?? null],
    );
    if (status >= 400) throw new Error(`${hero}: ${method} ${url}: ${status} ${json(data)}`);
    return data;
  };
  ask.close = () => view.context().close();
  return ask;
}

const idOf = (db, name) => db.prepare('SELECT id FROM characters WHERE name = ?').get(name).id;

// `hero` at home: no exploration, full HP.
function atHome(db, hero) {
  const id = idOf(db, HEROES[hero].name);
  for (const table of ['activities', 'hunt_runs']) db.prepare(`DELETE FROM ${table} WHERE character_id = ?`).run(id);
  db.prepare('UPDATE characters SET hp = 99999999, hp_at = ?, version = version + 1 WHERE id = ?').run(Date.now(), id);
  return id;
}

// An exploration of `hero` in `area` with `left` ms of it still ahead; with a
// `seed` always the same one, whose fights the server counts as its report is claimed.
// `moment`: instead of `left`, what of the exploration as it will go has just
// happened (ms of its time), or null to set out again.
async function setOut(game, hero, lang, { area, minutes = 480, left = 0, seed = null, hell = false, moment = null }) {
  const { db } = game;
  const ask = await asHero(game, hero, lang);
  try {
    for (let turn = 0; turn < 200; turn += 1) {
      const id = atHome(db, hero);
      await ask('POST', '/api/hunts', { areaId: area, minutes, seekRare: true, hell });
      const trip = db.prepare('SELECT started_at, ends_at FROM activities WHERE character_id = ?').get(id);
      const long = trip.ends_at - trip.started_at;
      const at = moment && moment(JSON.parse(db.prepare('SELECT hunt FROM hunt_runs WHERE character_id = ?').get(id).hunt));
      if (moment && at === null) continue;
      const back = moment ? Math.round((at * long) / (minutes * 60000)) + 20000 : trip.ends_at - Date.now() - left;
      db.prepare('UPDATE activities SET started_at = started_at - ?, ends_at = ends_at - ? WHERE character_id = ?').run(back, back, id);
      if (seed !== null) {
        db.prepare('UPDATE activities SET seed = ? WHERE character_id = ?').run(seed, id);
        db.prepare('DELETE FROM hunt_runs WHERE character_id = ?').run(id);
      }
      return id;
    }
  } finally {
    await ask.close();
  }
  throw new Error(`${hero}: żadna wyprawa do ${area} nie pasuje.`);
}

// The report of an exploration that is over: the first one `wanted` says yes to,
// seed after seed. { id, report }
async function reportOf(game, hero, lang, { wanted, tries = 60, ...trip }) {
  const { db } = game;
  const ask = await asHero(game, hero, lang);
  try {
    for (let turn = 0; turn < tries; turn += 1) {
      const id = await setOut(game, hero, lang, { ...trip, left: -60000, seed: `showcase-${turn}` });
      await ask('POST', '/api/hunts/claim', {});
      const kept = db.prepare('SELECT id, data FROM reports WHERE character_id = ? ORDER BY id DESC LIMIT 1').get(id);
      const report = JSON.parse(kept.data);
      if (wanted(report)) return { id: kept.id, report };
    }
  } finally {
    await ask.close();
  }
  throw new Error(`${hero}: żaden raport z ${trip.area} nie pasuje.`);
}

// The Czat beside the game, where there is one: its last messages, as many as fit whole.
async function tidyTalk(view) {
  const list = view.locator('.side-chat-body .chat-message');
  if (!(await view.locator('.side-chat-scroll').count())) return;
  await list.last().waitFor({ timeout: 15000 });
  await view.evaluate(() => {
    const box = document.querySelector('.side-chat-scroll');
    const messages = [...box.querySelectorAll('.chat-message')];
    for (const message of messages) {
      box.scrollTop = box.scrollHeight;
      if (message.getBoundingClientRect().top >= box.getBoundingClientRect().top) break;
      message.remove();
    }
  });
}

// The page moved so that `selector` begins `gap` px under the game's bars.
async function under(view, selector, gap = 10) {
  await view.evaluate(
    ([selector, gap]) => {
      const bars = document.querySelector('.topbar').getBoundingClientRect();
      const top = document.querySelector(selector).getBoundingClientRect().top + scrollY;
      scrollTo({ top: top - bars.bottom - gap, behavior: 'instant' });
    },
    [selector, gap],
  );
  await view.waitForTimeout(250);
}

// The moment of a fight: played slowly from `near` on, until `sign` stands on its
// stage, and `after` ms more; then it stands. Each of the two is a number over a card
// („−51698!”) or a selector of an effect. Nothing of the fight goes at its own pace
// then, so that each picture of it is the same.
async function holdFight(view, { near, sign, after }) {
  const shown = (wanted) => {
    const all = [...document.querySelectorAll(wanted.startsWith('.') ? `.arena-fx ${wanted}` : '.arena-fx .fx-num')];
    return wanted.startsWith('.') ? all.length > 0 : all.some((one) => one.textContent === wanted);
  };
  await pace(view, 0.5);
  await view.waitForFunction(shown, near, { polling: 5, timeout: 90000 });
  await pace(view, 0.15);
  await view.waitForFunction(shown, sign, { polling: 5, timeout: 90000 });
  await view.evaluate(
    (after) =>
      new Promise((done) => {
        const clock = window.ownClock;
        const until = clock.now() + after;
        const look = () => {
          if (clock.now() < until) return clock.frame(look);
          clock.stop();
          return done();
        };
        look();
      }),
    after,
  );
  // The log under it from a whole line on.
  await view.evaluate(() => {
    for (const log of document.querySelectorAll('.fight-log')) {
      const top = log.getBoundingClientRect().top + log.clientTop;
      const cut = [...log.children].findLast((line) => line.getBoundingClientRect().top < top);
      const before = cut?.previousElementSibling;
      if (cut) log.scrollTop = before ? log.scrollTop - Math.ceil(top - before.getBoundingClientRect().bottom) : 0;
    }
  });
  await view.waitForTimeout(300);
}
// A blow's number as it stands over the card it fell on.
const numberOf = ({ kind, damage }) => `−${damage}${kind === 'crit' ? '!' : ''}`;

// A duel of `hero`'s team with that of `rival` on the Arena, fought until `wanted`
// says yes to it: the last one, which its page plays back.
async function duelOf(game, hero, lang, { rival, wanted, tries = 80 }) {
  const { db } = game;
  const [id, other] = [idOf(db, HEROES[hero].name), idOf(db, rival)];
  const ask = await asHero(game, hero, lang);
  try {
    await ask('GET', '/api/settlement/arena/teams');
    for (let turn = 0; turn < tries; turn += 1) {
      db.prepare('UPDATE team_arena_ratings SET fights = 0, rivals = ? WHERE character_id = ?').run(json([other]), id);
      const { fight } = await ask('POST', '/api/settlement/arena/teams/fight', { rivalId: other });
      if (wanted(fight)) return fight;
    }
  } finally {
    await ask.close();
  }
  throw new Error(`${hero}: żadna walka drużyn nie pasuje.`);
}

// The fights of a report opened, with the fight `number` (from 0) from its start.
async function openFight(view, number) {
  await view.locator('[data-square="fights"], .ex-square').first().evaluate((square) => square.click());
  await view.locator('.arena').first().waitFor({ timeout: 15000 });
  await view.waitForTimeout(500);
  const tab = (at) => view.locator('.fight-tab').nth(at).evaluate((one) => one.click());
  await tab(number === 0 ? 1 : 0);
  await tab(number);
  await under(view, '.arena');
}

const sunOf = (fight) => fight.events.find((event) => event.skill === 'sunbirth' && event.damage > 0);
// The blows of Kalina's comet, which goes through the whole row of the rivals.
const cometOf = ({ fight }) => {
  const first = fight.events.findIndex((event) => event.skill === 'comet' && event.damage > 0);
  return first < 0 ? [] : fight.events.slice(first).filter((event) => event.skill === 'comet' && event.damage > 0 && event.t === fight.events[first].t);
};

// Each scene: who plays, the page, the hour of the day it lives at, and what it
// needs: `before` in the base (what it gives back goes on to the rest), `lay` on the
// page. `clock`: the page with a clock of its own (ownClock).
const SCENES = {
  wyprawa: {
    hero: 'milena',
    hash: () => '#/walka',
    hour: 13,
    clock: true,
    // Its champion has just fallen, with a few hours still to go.
    before: (game, lang) =>
      setOut(game, 'milena', lang, {
        area: 'perun-peak',
        hell: true,
        moment: ({ fights }) => fights.find((fight) => fight.champion && fight.won && fight.t > 2 * HOUR && fight.t < 4.5 * HOUR)?.t ?? null,
      }),
    async lay(view, made, size) {
      await view.locator('.scene-walk').waitFor();
      await view.locator('.ex-news').waitFor();
      await view.waitForTimeout(1500);
      // The Smok breathes its fire between the two lightning trees, all of it in sight.
      await holdWalk(view, size === 'tab7' ? 43500 : 43600);
    },
  },
  boss: {
    hero: 'mira',
    hour: 13,
    clock: true,
    // The champion of Wyraj, struck by the sun of Lubomir, who does not strike a
    // critical blow: one shakes the whole stage.
    before: (game, lang) =>
      reportOf(game, 'mira', lang, {
        area: 'sun-grove',
        hell: true,
        wanted: ({ fights }) => fights.some((fight) => fight.champion && sunOf(fight)?.kind === 'hit'),
      }),
    hash: ({ id }) => `#/raport/${id}`,
    async lay(view, { report }, size) {
      const number = report.fights.findIndex((fight) => fight.champion);
      await openFight(view, number);
      await holdFight(view, { near: '.fx-newsun', sign: numberOf(sunOf(report.fights[number])), after: 32 });
      // (The log that has come meanwhile lets the page go as far as it should.)
      await under(view, '.arena', size === 'tab7' ? 4 : 10);
    },
  },
  'postac-1': { hero: 'mira', hash: () => '#/postac', hour: 13 },
  'postac-2': { hero: 'radomir', hash: () => '#/postac', hour: 13 },
  'postac-3': { hero: 'bogdan', hash: () => '#/postac', hour: 13 },
  ewolucja: {
    hero: 'bogdan',
    hash: () => '#/postac/ewolucja/drzewko',
    hour: 13,
    async lay(view) {
      await view.locator('.evo-tree').waitFor();
      await view.waitForTimeout(600);
      // From the first forms on, so that the last ones are seen too.
      await under(view, '.evo-tree .evo-node', 2);
    },
  },
  oboz: {
    hero: 'mira',
    hash: () => '#/oboz',
    hour: 19,
    async lay(view, made, size) {
      await view.waitForTimeout(1200);
      // From the first row of buildings on.
      await under(view, '.camp-scene', size === 'tab10' ? -72 : -38);
    },
  },
  osada: {
    hero: 'mira',
    hash: () => '#/osada',
    hour: 19,
    async lay(view) {
      await view.waitForTimeout(1200);
      await under(view, '.place-board', 8);
    },
  },
  labirynt: {
    hero: 'mira',
    hash: () => '#/labirynt',
    hour: 13,
    async lay(view) {
      await view.waitForTimeout(1500);
    },
  },
  kraina: {
    hero: 'milena',
    hash: () => '#/walka/world-summit',
    hour: 13,
    before: (game) => void atHome(game.db, 'milena'),
    async lay(view) {
      await view.waitForTimeout(1500);
    },
  },
  podboj: {
    hero: 'mira',
    hash: () => '#/gildia/conquest',
    hour: 13,
    async lay(view) {
      await view.locator('.conquest-map').waitFor();
      await view.waitForTimeout(1200);
      await under(view, '.conquest-map', 8);
    },
  },
  opiekun: {
    hero: 'mira',
    hash: () => '#/gildia/keeper',
    hour: 13,
    async lay(view) {
      await view.waitForTimeout(1500);
    },
  },
  arena: {
    hero: 'bogdan',
    hash: () => '#/osada/arena/teams',
    hour: 13,
    clock: true,
    // A comet early in a fight won, its second blow, at the one in the back, a hard one:
    // it has gone through the whole row by then, and nobody has fallen yet.
    before: (game, lang) =>
      duelOf(game, 'bogdan', lang, {
        rival: RIVAL.name,
        wanted: ({ result, fight }) => {
          const blows = cometOf({ fight });
          const at = fight.events.indexOf(blows[1]);
          return result === 'win' && blows.length === 3 && blows[1].kind === 'crit' && at < 24 && !fight.events.slice(0, at).some(({ kind }) => kind === 'kill');
        },
      }),
    async lay(view, { fight }) {
      const blows = cometOf({ fight });
      await pace(view, 0.5);
      await view.locator('.pvp-arena-last .pvp-arena-watch').evaluate((button) => button.click());
      await view.locator('#sheet .arena').waitFor();
      await view.waitForTimeout(700);
      // The arena where the top of the page lies on the other pages.
      await view.evaluate(() => {
        const arena = document.querySelector('#sheet .arena');
        let box = arena.parentElement;
        while (box && box.scrollHeight <= box.clientHeight + 1) box = box.parentElement;
        box?.scrollBy({ top: arena.getBoundingClientRect().top - document.querySelector('.topbar').offsetHeight - 10, behavior: 'instant' });
      });
      await holdFight(view, { near: numberOf(blows[0]), sign: numberOf(blows[1]), after: 190 });
    },
  },
};

// One picture: the scene made, its page opened and laid, and taken.
async function take(game, name, { lang, size, out }) {
  const scene = SCENES[name];
  inLanguage(game.db, lang);
  const made = (await scene.before?.(game, lang)) ?? {};
  const view = await game.page({ hero: scene.hero, lang, size, hour: scene.hour, clock: scene.clock });
  const errors = [];
  view.on('pageerror', (error) => errors.push(error.message));
  try {
    await go(view, scene.hash(made));
    await view.waitForTimeout(900);
    await closeWindows(view);
    await tidyTalk(view);
    await scene.lay?.(view, made, size);
    const file = path.join(out, lang, size, `${name}.png`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await view.screenshot({ path: file });
    console.log(`✔ ${lang} ${size} ${name}${errors.length > 0 ? `, błędy strony: ${errors.join(' | ')}` : ''}`);
  } finally {
    await view.context().close();
  }
}

module.exports = { atHome, baseIn, build, closeWindows, cometOf, companionOf, COMPANIONS, go, HEROES, holdWalk, numberOf, open, openFight, ownClock, pace, SCENES, shiftClock, shiftTo, SIZES, take, tools, under, zoneAt };

// The scenes a tablet has on the page.
const TABLETS = ['wyprawa', 'boss', 'postac-1', 'oboz', 'osada', 'labirynt', 'kraina', 'podboj'];

async function main(args) {
  const option = (name, fallback = null) => {
    const at = args.indexOf(name);
    return at >= 0 ? args.splice(at, 2)[1] : fallback;
  };
  const list = (name, all) => {
    const chosen = option(name)?.split(',') ?? null;
    const strange = (chosen ?? []).filter((one) => !all.includes(one) && one !== 'none');
    if (strange.length > 0) throw new Error(`${name}: nie ma ${strange.join(', ')}. Jest: ${all.join(', ')}.`);
    return chosen;
  };
  const only = list('--only', Object.keys(SCENES));
  const langs = list('--lang', Object.keys(LOCALES)) ?? Object.keys(LOCALES);
  const sizes = list('--size', Object.keys(SIZES)) ?? Object.keys(SIZES);
  const out = path.resolve(option('--out', 'store-scenes'));
  const [at, sqlite, kept, port] = [option('--at'), option('--sqlite'), option('--base'), Number(option('--port', '8441'))];
  const month = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Warsaw', month: 'numeric' }).format(new Date());
  if (month === '12' && !args.includes('--winter')) throw new Error('W grudniu gra jest w zimowym wyglądzie. Poczekaj do stycznia albo dodaj --winter.');
  const folder = at ? null : path.resolve(kept ?? fs.mkdtempSync(path.join(os.tmpdir(), 'store-scenes-')));
  const own = at ? null : await ownGame(folder, port);
  const place = { at: at ?? own.at, sqlite: sqlite ?? own?.sqlite };
  let game = await open(place);
  try {
    if (!args.includes('--again')) await build(game);
    for (const lang of langs) {
      for (const size of sizes) {
        for (const name of Object.keys(SCENES).filter((one) => (only ? only.includes(one) : size === 'phone' || TABLETS.includes(one)))) {
          for (let turn = 1; ; turn += 1) {
            try {
              await take(game, name, { lang, size, out });
              break;
            } catch (error) {
              if (turn === 3) throw error;
              console.log(`Jeszcze raz ${lang} ${size} ${name}: ${error.message.split('\n')[0]}`);
              await game.close().catch(() => {});
              game = await open(place);
            }
          }
        }
      }
    }
  } finally {
    await game.close().catch(() => {});
    own?.stop();
    if (folder && !kept) fs.rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
  }
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
