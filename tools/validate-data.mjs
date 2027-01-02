// Checks every game data file against its JSON Schema (data/schemas) and then
// checks references between files, e.g. that regions name existing monsters.
// Run: node tools/validate-data.mjs   (exits with 1 when something is wrong)

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { epicSkinShown } from '../src/engine/cosmetics.js';
import { fireBuilding, fireTrade } from '../src/engine/fire.js';
import { betCatches, betContract, betTerms, betWithinReach } from '../src/engine/guild-bet.js';
import { withPace } from '../src/engine/pace.js';
import { TIMED_KINDS, fightsText } from '../src/engine/potions.js';
import { classXpToNext, xpToNext } from '../src/engine/progression.js';
import { comesBack, packValues, regenValues } from '../src/engine/skills.js';
import { varsOf } from './legal-pages.mjs';
import { SERVER, SERVERS_WORDS } from './servers.mjs';

const DATA_DIR = new URL('../data/', import.meta.url);
const CLIENT_DIR = new URL('../src/client/', import.meta.url);
export const DATA_FILES = [
  'stats', 'elements', 'effects', 'rarities', 'slots', 'classes',
  'item-bases', 'affixes', 'monsters', 'regions', 'balance', 'texts', 'unlocks',
  'resources', 'buildings', 'camp', 'music', 'sounds', 'appearances', 'tutorial', 'materials', 'quests', 'skills', 'professions', 'animations', 'skins', 'chat', 'community',
  'events', 'encyclopedia', 'evolutions', 'gift-codes', 'settlement', 'towers', 'portals', 'guilds', 'cosmetics', 'news', 'fame',
  'weeks', 'payments', 'party-events', 'labyrinth', 'cards', 'achievements', 'winter', 'orbs', 'world-bosses', 'day-signs', 'trophies', 'faq', 'names', 'brotherhood-place', 'brotherhood-words', 'stat-points',
  'form-power', 'invasions', 'edge', 'pace', 'insight', 'insight-talks', 'servers', 'house', 'keeper',
];
// Unlocks the code refers to by id.
const REQUIRED_UNLOCKS = ['stats', 'quick-hunts', 'community', 'skills', 'evolution', 'professions', 'settlement', 'party', 'towers', 'portals', 'labyrinth', 'core', 'world-boss', 'oak', 'house'];
const POSITIONS = ['front', 'middle', 'back'];

function readJson(path) {
  return JSON.parse(readFileSync(new URL(path, DATA_DIR), 'utf8'));
}

export function loadData() {
  return Object.fromEntries(DATA_FILES.map((name) => [name, readJson(`${name}.json`)]));
}

export function validateData(data = loadData()) {
  const errors = [];
  const ajv = new Ajv({ allErrors: true, strict: false });
  // The lists of „Jak to działa?”, which more than one file has.
  ajv.addSchema(readJson('schemas/how.schema.json'));
  for (const name of DATA_FILES) {
    const validate = ajv.compile(readJson(`schemas/${name}.schema.json`));
    if (!validate(data[name])) {
      for (const error of validate.errors) {
        errors.push(`${name}.json${error.instancePath || ''}: ${error.message}`);
      }
    }
  }
  // The events' foes have the shape of the creatures.
  const foes = ajv.compile(readJson('schemas/monsters.schema.json'));
  if (!foes(data.events.foes)) {
    for (const error of foes.errors) errors.push(`events.json/foes${error.instancePath || ''}: ${error.message}`);
  }
  // So does the World Bosses' fight (world-bosses.json), its HP from the bar.
  if (errors.length === 0 && !foes(worldBossCreatures(data))) {
    for (const error of foes.errors) errors.push(`world-bosses.json/bosses${error.instancePath || ''}: ${error.message}`);
  }
  // References only make sense once every file has the expected shape. A
  // land still being made (`soon`) is checked on its own, and every other
  // check sees the data as the game does, without it (src/engine/content.js).
  if (errors.length === 0) {
    errors.push(...checkSoonLands(data));
    errors.push(...checkReferences({ ...data, regions: data.regions.filter((region) => !region.soon) }));
  }
  if (errors.length === 0) errors.push(...checkPace(data), ...checkServers(data));
  return errors;
}

// The pace of the game (pace.json; src/engine/pace.js): entries of the unlocks
// there are; every place of the Osada but the board, which opens with it, in
// one module, whose level is its own or that of an unlock of its name; a place
// whose class level ends the free reset; every mount and only those; and a
// need for every level, each dearer than the last by a percent that never
// rises on the way, of the character and of the class alike (the author,
// 27.12.2026: „krzywa ma być po prostu jednolita i nie mieć wyraźnych uskoków,
// jakichś blokad”).
// The data with the numbers laid over it keeps the rules the data itself
// does. And the game and its test version play by it (PACE).
export function checkPace(data, vars = { gra: varsOf(), 'wersja testowa': varsOf('test') }) {
  const errors = [];
  for (const [where, { PACE }] of Object.entries(vars)) if (PACE !== '0') errors.push(`wrangler.jsonc: PACE (${where}) to „${PACE}”, a gra idzie tempem „0”`);
  const unlocks = new Map(data.unlocks.map((unlock) => [unlock.id, unlock]));
  const places = data.settlement.places.map((place) => place.id);
  const { maxLevel } = data.balance.progression;
  const said = (text) => errors.push(`pace.json: ${text}`);
  const before = errors.length;
  const { pace } = data;
  for (const [unlock, { level }] of Object.entries(pace.unlocks).filter(([key]) => key !== '$comment')) {
    if (!unlocks.has(unlock)) said(`nie ma odblokowania "${unlock}"`);
    else if (unlocks.get(unlock).level === undefined) said(`${unlock} nie otwiera się na poziomie postaci`);
    if (level > maxLevel) said(`${unlock} ma poziom ponad ${maxLevel}`);
  }
  const { modules } = pace.settlement;
  for (const { id: module, places: own, level, classLevel } of modules) {
    const has = level !== undefined || classLevel !== undefined;
    if (has && unlocks.has(module)) said(`moduł ${module} ma id odblokowania z unlocks.json, a własny poziom`);
    if (!has && unlocks.get(module)?.level === undefined) said(`moduł ${module} nie ma poziomu ani wpisu w unlocks.json`);
    for (const place of own) if (!places.includes(place)) said(`moduł ${module} ma nieznane miejsce "${place}"`);
  }
  const opened = modules.flatMap((module) => module.places);
  for (const place of places) {
    const times = opened.filter((one) => one === place).length;
    if (times !== (place === 'board' ? 0 : 1)) said(`miejsce ${place} jest w ${times} modułach${place === 'board' ? ', a tablica otwiera się razem z Osadą' : ''}`);
  }
  if (modules.find((module) => module.places.includes(pace.freeResetUntil))?.classLevel === undefined) said(`freeResetUntil: "${pace.freeResetUntil}" nie otwiera się na poziomie klasy`);
  const { stable } = data.settlement;
  const mounts = [...stable.mounts, ...(stable.kinds ?? [])].map((mount) => mount.id);
  if (Object.keys(pace.mounts).sort().join() !== [...mounts].sort().join()) said(`mounts: mają tam być ${mounts.join(', ')}`);
  if (new Set((stable.kinds ?? []).map((mount) => pace.mounts[mount.id])).size > 1) said('mounts: rodzaje ostatniego wierzchowca otwierają się na jednym poziomie');
  if (pace.levels.xp.length !== maxLevel) said(`levels.xp ma ${pace.levels.xp.length} liczb, a poziomów jest ${maxLevel}`);
  if (pace.harder.hell < pace.harder.hard) said('Piekielna wyprawa otwiera się przed Trudną');
  if (pace.youngChests.until <= pace.youngChests.fullTo) said('youngChests: until musi być powyżej fullTo');
  if (errors.length > before) return errors;
  const laid = withPace({ ...data, regions: data.regions.filter((region) => !region.soon) }, '0');
  for (const [name, need] of [['postaci', xpToNext], ['klasy', classXpToNext]]) {
    let last = Infinity;
    for (let level = 2; level <= maxLevel; level += 1) {
      const times = need(level, laid) / need(level - 1, laid);
      if (times <= 1) said(`${level}. poziom ${name} nie kosztuje więcej niż poprzedni`);
      else if (times > last * (1 + 1e-12)) said(`${level}. poziom ${name} drożeje o większy procent niż poprzedni`);
      last = times;
    }
  }
  const ids = (list) => new Set(list.map((one) => one.id));
  const known = { stats: ids(data.stats), resources: ids(data.resources), rarities: ids(data.rarities) };
  for (const error of [...checkHuntSteps(laid), ...checkQuests(laid, known), ...checkProfessions(laid, known), ...checkSettlement(laid, known), ...checkStable(laid), ...checkTowers(laid), ...checkCards(laid, known)]) said(error);
  return errors;
}

// The talks with the author and the votes (insight-talks.json): lengths and
// counts the right way round, and every picture the author picks from there.
function checkInsightTalks(errors, { 'insight-talks': { talks, votes } }) {
  const file = 'insight-talks.json';
  for (const [name, range] of Object.entries({ 'talks.title': talks.title, 'votes.title': votes.title, 'votes.choices': votes.choices })) if (range.min > range.max) errors.push(`${file}: ${name}: min jest większe niż max`);
  if (talks.authorPost < talks.post) errors.push(`${file}: talks.authorPost: autor nie może pisać krócej niż gracze`);
  for (const art of [...votes.scenes, ...votes.pictures]) if (!existsSync(new URL(`${art}.png`, CLIENT_DIR))) errors.push(`${file}: brak obrazka "${art}.png"`);
}

// The other servers (SERVERS; tools/servers.mjs, src/server/door.js): a word
// the door knows, as any other would close it without a word to anybody.
export function checkServers(data, vars = { gra: varsOf(), 'wersja testowa': varsOf('test') }) {
  const errors = [];
  // The cards of the servers (servers.json): the game's own and each other one
  // once, with a picture, and one of them for new players.
  const { servers } = data.servers;
  uniqueIds(errors, 'servers.json', servers);
  for (const id of ['0', SERVER]) if (!servers.some((server) => server.id === id)) errors.push(`servers.json: brak serwera ${id}`);
  if (servers.filter((server) => server.recommended).length !== 1) errors.push('servers.json: recommended ma mieć dokładnie jeden serwer');
  for (const { id, art } of servers) if (!['event-scenes', 'lands', 'areas'].some((kind) => existsSync(new URL(`art/${kind}/${art}.png`, CLIENT_DIR)))) errors.push(`servers.json: ${id}: brak obrazka „${art}”`);
  for (const [where, { SERVERS }] of Object.entries(vars)) {
    if (!SERVERS_WORDS.includes(SERVERS)) errors.push(`wrangler.jsonc: SERVERS (${where}) to „${SERVERS}”, a może być tylko „”, „authors” albo „on”`);
  }
  return errors;
}

// The brotherhoods' place (brotherhood-place.json): every hut of a known
// brotherhood with its own master and a first room of its own, every person
// in a known hut, with friends, quarrels and goods there are, nobody loving
// and disliking the same good, and lists as long as the rooms' levels.
function checkBrotherhoodPlace(errors, data) {
  const place = data['brotherhood-place'];
  const file = 'brotherhood-place.json';
  uniqueIds(errors, file, place.rooms);
  uniqueIds(errors, file, place.people);
  const guilds = new Set(data.settlement.brotherhoods.map((one) => one.id));
  const people = new Set(place.people.map((one) => one.id));
  const huts = new Set(place.huts.map((one) => one.id));
  const goods = new Set([...data.professions.herbs, ...data.professions.fish, ...data.professions.crops, ...data.professions.dishes, ...data.professions.potions, ...data.professions.minerals, ...data.resources].map((one) => one.id));
  for (const hut of place.huts) {
    if (!guilds.has(hut.brotherhood)) errors.push(`${file}: ${hut.id}: nieznane Bractwo "${hut.brotherhood}"`);
    if (place.rooms.find((room) => room.id === hut.first)?.hut !== hut.id) errors.push(`${file}: ${hut.id}: pierwsza izba "${hut.first}" nie jest w tej chacie`);
    if (!place.people.some((person) => person.id === hut.master && person.master && person.hut === hut.id)) errors.push(`${file}: ${hut.id}: brak mistrza "${hut.master}"`);
  }
  for (const room of place.rooms) {
    if (!huts.has(room.hut)) errors.push(`${file}: ${room.id}: nieznana chata "${room.hut}"`);
    if (room.kind && !(room.kind in place.worth)) errors.push(`${file}: ${room.id}: towar "${room.kind}" nie ma ceny w worth`);
    if (!room.kind && !room.powers) errors.push(`${file}: ${room.id}: izba nic nie daje`);
  }
  for (const { brotherhood } of place.huts) if (!(place.oak.acorns[brotherhood]?.length > place.oak.leavesPerGuild) || place.oak.acorns[brotherhood].some((at, i, all) => i > 0 && at <= all[i - 1])) errors.push(`${file}: oak.acorns: konar "${brotherhood}" potrzebuje rosnącej listy dłuższej niż ${place.oak.leavesPerGuild}`);
  for (const list of [place.work.minutes, place.work.places]) if (list.length !== place.levels) errors.push(`${file}: work: lista na ${list.length} poziomy zamiast ${place.levels}`);
  for (const id of [...Object.keys(place.build.resources), ...Object.keys(place.wagon.cargo.timber.share)]) if (!data.resources.some((one) => one.id === id)) errors.push(`${file}: nieznany surowiec "${id}"`);
  for (const id of Object.values(place.knows.professions)) if (!data.professions.professions.some((one) => one.id === id)) errors.push(`${file}: knows: nieznana Profesja "${id}"`);
  for (const person of place.people) {
    if (!huts.has(person.hut)) errors.push(`${file}: ${person.id}: nieznana chata "${person.hut}"`);
    for (const id of [...person.friends, ...person.quarrels]) if (!people.has(id) || id === person.id) errors.push(`${file}: ${person.id}: nieznana osoba "${id}"`);
    for (const id of [...person.loves, ...person.dislikes]) if (!goods.has(id)) errors.push(`${file}: ${person.id}: nieznany towar "${id}"`);
    if (person.loves.some((id) => person.dislikes.includes(id))) errors.push(`${file}: ${person.id}: lubi i nie lubi tego samego`);
    if (person.scenesAt.some((at, i) => at > place.hearts.most || (i > 0 && at <= person.scenesAt[i - 1]))) errors.push(`${file}: ${person.id}: scenesAt muszą rosnąć, najwyżej do ${place.hearts.most} serc`);
    if (!place.rooms.some((room) => room.trades.includes(person.trade))) errors.push(`${file}: ${person.id}: zajęcie "${person.trade}" nie ma izby`);
  }
  const { tales, oak } = place;
  for (const master of data.settlement.brotherhoodsModule?.masters ?? []) if (master.chapters.length !== tales.hearts.length) errors.push(`${file}: tales.hearts: opowieść "${master.id}" ma ${master.chapters.length} rozdziałów, a serc jest ${tales.hearts.length}`);
  if (tales.hearts.some((at, i) => at > place.hearts.most || (i > 0 && at <= tales.hearts[i - 1]))) errors.push(`${file}: tales.hearts muszą rosnąć, najwyżej do ${place.hearts.most} serc`);
  for (const [masterId, chapters] of Object.entries(tales.gifts)) {
    const master = data.settlement.brotherhoodsModule?.masters.find((one) => one.id === masterId);
    const goodsOf = { herb: data.professions.herbs, potion: data.professions.potions, mineral: data.professions.minerals, part: data.materials.parts, dish: data.professions.dishes };
    for (const [chapterId, gift] of Object.entries(chapters)) {
      if (master && !master.chapters.some((chapter) => chapter.id === chapterId)) errors.push(`${file}: tales.gifts: "${masterId}" nie ma rozdziału "${chapterId}"`);
      if (Boolean(gift.item) !== Boolean(data['brotherhood-words'].gifts[chapterId])) errors.push(`brotherhood-words.json: gifts: "${chapterId}" musi mieć nazwę wtedy, gdy rozdział daje przedmiot`);
      if (gift.item && (!data['item-bases'].some((one) => one.id === gift.item.base) || !data.rarities.some((one) => one.id === gift.item.rarity))) errors.push(`${file}: tales.gifts: nieznany przedmiot "${gift.item.base}"`);
      for (const { kind, key } of gift.goods ?? []) if (!goodsOf[kind].some((one) => one.id === key)) errors.push(`${file}: tales.gifts: nieznany towar "${kind}:${key}"`);
    }
  }
  for (const id of Object.keys(oak.parts)) if (!data.professions.parts?.some((one) => one.id === id) && !data.materials?.parts?.some((one) => one.id === id)) errors.push(`${file}: oak.parts: nieznana część "${id}"`);
  for (const id of Object.keys(oak.gems)) if (!data.professions.minerals.some((one) => one.id === id)) errors.push(`${file}: oak.gems: nieznany kamień "${id}"`);
  // What people ask and say and what goes wrong speak of people, rooms and
  // goods there are, and have their words; every sentence once.
  const rooms = new Set(place.rooms.map((one) => one.id));
  const words = data['brotherhood-words'];
  const known = (where, ids, among, what) => { for (const id of ids.flat().filter(Boolean)) if (!among.has(id)) errors.push(`${file}: ${where}: ${what} "${id}"`); };
  for (const person of place.people) {
    const said = words.people[person.id];
    known(person.id, Object.values(person.true ?? {}).flatMap((so) => [so.beside, so.here]), people, 'nieznana osoba');
    known(person.id, [...Object.values(person.true ?? {}).flatMap((so) => [so.room, so.notIn, so.built]), person.quirk?.room], rooms, 'nieznana izba');
    known(person.id, person.asks.flatMap((ask) => ask.true?.here ?? []), people, 'nieznana osoba');
    known(person.id, person.asks.map((ask) => ask.true?.built), rooms, 'nieznana izba');
    known(person.id, Object.keys(person.true ?? {}), new Set([...Object.keys(said ?? {}), ...Object.keys(said?.lines ?? {})]), 'nie ma takiego zdania');
    for (const { id, need } of person.asks) {
      known(`${person.id}: ${id}`, [need.goods?.key], goods, 'nieznany towar');
      known(`${person.id}: ${id}`, [need.at?.person, need.without?.person, need.brings?.to, need.talk, need.company, need.together], people, 'nieznana osoba');
      known(`${person.id}: ${id}`, [need.at?.room, need.without?.room, need.helper, need.relief, need.level?.room], rooms, 'nieznana izba');
    }
    if (person.asks.map((ask) => ask.id).join() !== Object.keys(said?.asks ?? {}).join()) errors.push(`${file}: ${person.id}: prośby nie zgadzają się z brotherhood-words.json`);
    if (person.scenesAt.length > 0 && said?.scene?.choices.length !== 3) errors.push(`${file}: ${person.id}: scena bez trzech wyjść w brotherhood-words.json`);
    known(person.id, (said?.scene?.choices ?? []).map((choice) => choice.speaker), people, 'nieznana osoba');
  }
  for (const trouble of place.troubles) {
    known(trouble.id, [trouble.needs, trouble.person === 'anybody' ? null : trouble.person, ...trouble.ways.flatMap((way) => [way.who, way.quick])], people, 'nieznana osoba');
    known(trouble.id, [trouble.rooms, ...trouble.ways.map((way) => (way.shut === 'here' ? null : way.shut))], rooms, 'nieznana izba');
    known(trouble.id, trouble.ways.map((way) => way.goods?.key), goods, 'nieznany towar');
    if (words.troubles[trouble.id]?.ways.length !== trouble.ways.length) errors.push(`${file}: kłopot "${trouble.id}": słowa w brotherhood-words.json mają inną liczbę wyjść`);
  }
  if (place.huts.flatMap((hut) => hut.ways.map((way) => way.id)).join() !== Object.keys(words.ways).join()) errors.push(`${file}: drogi chat nie zgadzają się z brotherhood-words.json`);
  known('learning', place.learning.quick, people, 'nieznana osoba');
  // The feasts and the oak's privileges have their words, and each boughs' privileges their acorns.
  if (place.feasts.map((feast) => feast.id).join() !== Object.keys(words.feasts).join()) errors.push(`${file}: święta nie zgadzają się z brotherhood-words.json`);
  if (place.oak.leaves.map((leaf) => leaf.id).join() !== Object.keys(words.leaves).join()) errors.push(`${file}: przywileje dębu nie zgadzają się z brotherhood-words.json`);
  if (place.oak.leaves.filter((leaf) => leaf.brotherhood === 'joints').length !== place.oak.joints.length) errors.push(`${file}: wspólne przywileje dębu bez pary Bractw`);
  known('oak', place.oak.leaves.map((leaf) => leaf.brotherhood), new Set(['joints', ...place.huts.map((hut) => hut.brotherhood)]), 'nieznany konar');
  for (const person of place.people) for (const key of person.master ? ['starts', 'ends', 'sits'] : ['care', 'sits']) if (!words.people[person.id]?.[key]) errors.push(`brotherhood-words.json: ${person.id}: brak zdania „${key}”`);
  known('standing', place.standing, new Set(place.rooms.flatMap((room) => Object.keys(room.powers ?? {}))), 'nieznana moc izby');
  known('wagon.driver', place.wagon.driver.quick, people, 'nieznana osoba');
  // The wagon's goods: rarities there are, of a Bractwo there is, never divine, and priced as high as luck can bring them.
  const order = data.rarities.map((rarity) => rarity.id);
  for (const [id, { of, from, lucky, ...one }] of Object.entries(place.wagon.cargo).filter(([, cargo]) => cargo.from)) {
    known(`wagon.cargo.${id}`, [...Object.keys(from), ...Object.keys(one.gold ?? one.hours), ...(lucky ? [lucky] : [])], new Set(order.slice(0, order.indexOf('divine'))), 'nieznana albo za wysoka rzadkość');
    known(`wagon.cargo.${id}.of`, [of], new Set(place.huts.map((hut) => hut.brotherhood)), 'nieznane Bractwo');
    const most = order.indexOf(lucky ?? Object.keys(from).at(-1)) + (lucky ? 0 : 2);
    if (!(order[most] in (one.gold ?? one.hours))) errors.push(`${file}: wagon.cargo.${id} nie ma ceny za ${order[most]}`);
  }
  known('roads', place.roads.ways.flatMap((way) => way.trades), new Set(place.rooms.flatMap((room) => room.trades)), 'nieznane zajęcie');
  if (place.roads.ways.map((way) => way.id).join() !== Object.keys(words.roads).join()) errors.push(`${file}: roads nie zgadzają się z brotherhood-words.json`);
  if (Object.keys(words.troubles).length !== place.troubles.length) errors.push('brotherhood-words.json: słowa kłopotu, którego nie ma');
  const sentences = Object.values(words.people).flatMap((one) => [...Object.values(one.lines ?? {}), one.tired, one.sick, one.lost, one.glad, one.sits, ...Object.values(one.asks).flatMap((ask) => [ask.says, ask.thanks])]).filter(Boolean);
  for (const sentence of new Set(sentences)) if (sentences.indexOf(sentence) !== sentences.lastIndexOf(sentence)) errors.push(`brotherhood-words.json: to samo zdanie dwa razy: ${sentence}`);
}

// The lands being made (regions.json, `soon`): their places and trait are
// written before their creatures. They stand after every ready land and go
// on with its levels, their places follow one another without gaps, their
// ids are their own, their resources are known, and a creature already
// named in them is one there is.
function checkSoonLands(data) {
  const errors = [];
  const monsters = new Set(data.monsters.map((monster) => monster.id));
  const resources = new Set(data.resources.map((resource) => resource.id));
  const ids = new Set();
  let ready = true;
  let next = null;
  for (const region of data.regions) {
    if (!region.soon) {
      if (!ready) errors.push(`regions.json: gotowa kraina ${region.id} stoi za krainą w przygotowaniu`);
      next = region.maxLevel + 1;
      for (const area of region.areas) ids.add(area.id);
      ids.add(region.id);
      continue;
    }
    ready = false;
    if (next !== null && region.minLevel !== next) errors.push(`regions.json: kraina w przygotowaniu ${region.id} powinna zaczynać się od poziomu ${next}`);
    next = region.maxLevel + 1;
    if (ids.has(region.id)) errors.push(`regions.json: identyfikator ${region.id} się powtarza`);
    ids.add(region.id);
    let level = region.minLevel;
    for (const area of region.areas) {
      if (ids.has(area.id)) errors.push(`regions.json: identyfikator ${area.id} się powtarza`);
      ids.add(area.id);
      if (area.minLevel !== level) errors.push(`regions.json: ${area.id} powinien zaczynać się od poziomu ${level}`);
      if (area.minLevel > area.maxLevel) errors.push(`regions.json: ${area.id} ma minLevel większy niż maxLevel`);
      level = area.maxLevel + 1;
      const named = [...area.encounters, ...(area.tough ?? [])].flatMap((encounter) => encounter.monsters).concat(area.elite ?? [], area.champion ?? []);
      for (const id of named) if (!monsters.has(id)) errors.push(`regions.json: ${area.id} ma nieznanego potwora "${id}"`);
    }
    if (level !== region.maxLevel + 1) errors.push(`regions.json: regiony wewnętrzne ${region.id} nie kończą się na poziomie ${region.maxLevel}`);
    if (region.elite && !monsters.has(region.elite)) errors.push(`regions.json: ${region.id} ma nieznaną elitę "${region.elite}"`);
    for (const id of Object.keys(region.resources)) {
      if (!resources.has(id)) errors.push(`regions.json: ${region.id} ma nieznany zasób "${id}"`);
    }
  }
  return errors;
}

// The World Bosses as creatures of the fights (worldBossCreature in
// src/engine/world-boss.js): their own blow and stats, champions, the HP
// from the bar; `counted` their name, as no quest counts them.
function worldBossCreatures(data) {
  return (data['world-bosses']?.bosses ?? []).map(({ id, name, female, family, position, stats, attack, armorFactor, magicResist, weaknesses }) => ({
    id,
    name,
    counted: [name, name, name],
    ...(female !== undefined && { female }),
    family,
    position,
    champion: true,
    stats,
    attack,
    hpFactor: 1,
    armorFactor,
    ...(magicResist && { magicResist }),
    ...(weaknesses && { weaknesses }),
    reward: { xp: 0, gold: 0 },
  }));
}

function uniqueIds(errors, file, list) {
  const ids = new Set();
  for (const item of list) {
    if (ids.has(item.id)) errors.push(`${file}.json: powtórzone id "${item.id}"`);
    ids.add(item.id);
  }
  return ids;
}

// The class evolutions (evolutions.json): one for every path of every
// class, of a known class and path, with stats there are and two skills of
// its own, the first the path's skill grown (from). Each has one second form
// (from: the evolution it grows out of), of the same class, whose first
// skill grows one of that evolution's two, and each second form one third
// form the same way (where the data has any), each third form one fourth
// form and each fourth form one fifth. Their skills have the numbers their
// kind needs, an effect text naming only numbers they have, and the points
// of the class levels after each evolution fill both to the top level with
// none left (the author's 40 + 50 = 45 + 45, then 90 + 100 = 95 + 95, then
// 190 + 100 = 145 + 145, then 290 + 100 = 195 + 195, then 390 + 100 = 245 +
// 245).
function checkEvolutions(data, { classIds, effectIds, elements, stats }) {
  const errors = [];
  const where = (id) => `evolutions.json: ${id}`;
  const { evolutions, skills, skillMaxLevel, lastPointClassLevel, pointsPerClassLevel, secondForms, thirdForms, fourthForms, fifthForms } = data.evolutions;
  const evolutionIds = uniqueIds(errors, 'evolutions', evolutions);
  const skillIds = uniqueIds(errors, 'evolutions (umiejętności)', skills);
  for (const id of skillIds) if (data.skills.some((skill) => skill.id === id)) errors.push(`${where(id)}: to id ma już umiejętność klasy`);
  const baseById = new Map(data.skills.map((skill) => [skill.id, skill]));
  const evolutionById = new Map(evolutions.map((evolution) => [evolution.id, evolution]));
  // A form's stage: 1 for a first evolution, one more for each form it
  // grows out of.
  const stageOf = (evolution, depth = 0) => {
    const parent = evolution?.from !== undefined ? evolutionById.get(evolution.from) : null;
    return parent && depth < 5 ? stageOf(parent, depth + 1) + 1 : 1;
  };
  const paths = new Set();
  const grown = new Set();
  for (const evolution of evolutions) {
    if (!classIds.has(evolution.classId)) errors.push(`${where(evolution.id)} ma nieznaną klasę "${evolution.classId}"`);
    for (const stat of Object.keys(evolution.growth)) if (!stats.has(stat)) errors.push(`${where(evolution.id)} ma przyrost nieznanej statystyki "${stat}"`);
    const own = evolution.skills.map((id) => skills.find((skill) => skill.id === id));
    const ownOk = !own.some((skill) => !skill || skill.evolution !== evolution.id);
    if (!ownOk) errors.push(`${where(evolution.id)} ma umiejętność, która nie jest jego`);
    if (evolution.from !== undefined) {
      // A second form: of the class of the evolution it grows out of, one
      // for each, and only out of a first evolution; a third form the same
      // out of a second one, a fourth out of a third and a fifth out of a
      // fourth.
      const parent = evolutionById.get(evolution.from);
      if (!parent || stageOf(parent) > 4) errors.push(`${where(evolution.id)} wyrasta z "${evolution.from}", a to nie jest pierwsza, druga, trzecia ani czwarta ewolucja`);
      else {
        if (parent.classId !== evolution.classId) errors.push(`${where(evolution.id)} ma inną klasę niż "${evolution.from}"`);
        if (grown.has(evolution.from)) errors.push(`${where(evolution.id)}: z "${evolution.from}" wyrasta już inna ewolucja`);
        if (ownOk && !parent.skills.includes(own[0].from)) errors.push(`${where(evolution.id)}: pierwsza umiejętność rozwija "${own[0].from}", a nie umiejętność ewolucji "${evolution.from}"`);
      }
      grown.add(evolution.from);
      continue;
    }
    const path = baseById.get(evolution.path);
    if (!path || path.classId !== evolution.classId) errors.push(`${where(evolution.id)} prowadzi ścieżkę "${evolution.path}", której jego klasa nie ma`);
    if (paths.has(evolution.path)) errors.push(`${where(evolution.id)}: ścieżkę "${evolution.path}" prowadzi już inna ewolucja`);
    paths.add(evolution.path);
    if (ownOk && own[0].from !== evolution.path) errors.push(`${where(evolution.id)}: pierwsza umiejętność rozwija "${own[0].from}", a nie ścieżkę "${evolution.path}"`);
  }
  for (const skill of data.skills) if (!paths.has(skill.id)) errors.push(`skills.json: ścieżka ${skill.id} nie ma ewolucji`);
  for (const evolution of evolutions) if (evolution.from === undefined && !grown.has(evolution.id)) errors.push(`${where(evolution.id)} nie ma drugiej ewolucji`);
  // With third forms in the data, every second form has one, and with
  // fourth forms every third form has one.
  if (evolutions.some((evolution) => stageOf(evolution) === 3)) {
    for (const evolution of evolutions) if (stageOf(evolution) === 2 && !grown.has(evolution.id)) errors.push(`${where(evolution.id)} nie ma trzeciej ewolucji`);
  }
  if (evolutions.some((evolution) => stageOf(evolution) === 4)) {
    for (const evolution of evolutions) if (stageOf(evolution) === 3 && !grown.has(evolution.id)) errors.push(`${where(evolution.id)} nie ma czwartej ewolucji`);
  }
  if (evolutions.some((evolution) => stageOf(evolution) === 5)) {
    for (const evolution of evolutions) if (stageOf(evolution) === 4 && !grown.has(evolution.id)) errors.push(`${where(evolution.id)} nie ma piątej ewolucji`);
  }
  const evolutionSkillIds = new Set(skills.map((skill) => skill.id));
  for (const skill of skills) {
    const at = where(skill.id);
    if (!evolutionIds.has(skill.evolution)) errors.push(`${at} ma nieznaną ewolucję "${skill.evolution}"`);
    else if (!evolutions.find((evolution) => evolution.id === skill.evolution).skills.includes(skill.id)) errors.push(`${at}: ewolucja "${skill.evolution}" jej nie wymienia`);
    const second = evolutionById.get(skill.evolution)?.from !== undefined;
    if (skill.from !== undefined && !(second ? evolutionSkillIds : baseById).has(skill.from)) errors.push(`${at} rozwija nieznaną umiejętność "${skill.from}"`);
    const params = skill.params;
    if (comesBack(skill) && skill.cooldown === undefined) errors.push(`${at} nie ma odnowienia (cooldown)`);
    if (params.dotEffect !== undefined && !effectIds.has(params.dotEffect)) errors.push(`${at} ma nieznany efekt "${params.dotEffect}"`);
    for (const element of [params.element, ...String(params.elements ?? '').split(' ').filter(Boolean)]) {
      if (element !== undefined && !elements.has(element)) errors.push(`${at} ma nieznany żywioł "${element}"`);
    }
    if (params.category !== undefined && !['physical', 'magical'].includes(params.category)) errors.push(`${at} ma nieznany rodzaj obrażeń "${params.category}"`);
    // A pack (Zew zwierząt, Gaj wieków): summons that come at once, each
    // with its HP and time, no more than the form lets stand; the text
    // names the numbers of each by its place ({hp1%}, {power2%}).
    if (params.pack !== undefined) {
      if (skill.kind !== 'summon') errors.push(`${at} ma przywołańców naraz (pack), a nie przywołuje`);
      for (const one of params.pack) {
        const member = { ...params, ...one };
        if (member.hp === undefined || typeof member.turns !== 'number') errors.push(`${at}: przywołaniec "${one.summonName}" nie ma HP albo czasu`);
      }
      const limit = evolutionById.get(skill.evolution)?.trait.params.summons ?? 1;
      if (params.pack.length > limit) errors.push(`${at} przywołuje naraz ${params.pack.length}, a forma pozwala na ${limit}`);
    }
    const named = { ...params, ...packValues(params), ...regenValues(params) };
    for (const [, name] of skill.effect.matchAll(/\{(\w+)(?:%\.1|%| pp|\.1)?\}/g)) {
      if (!(name in named) && name !== 'cooldown' && name !== 'critPower') errors.push(`${at} ma w opisie skutku nieznaną liczbę "${name}"`);
    }
  }
  const before = (data.balance.skills.lastPointClassLevel - data.balance.skills.unlockClassLevel + 1) * data.balance.skills.pointsPerClassLevel;
  const after = (lastPointClassLevel - data.balance.skills.lastPointClassLevel) * pointsPerClassLevel;
  if (before + after !== 2 * skillMaxLevel) errors.push(`evolutions.json: ${before} punktów sprzed ewolucji i ${after} po niej nie dają dwóch umiejętności po ${skillMaxLevel} poziomów`);
  // The second forms: every point back and those of the class levels after
  // them, up to their last, fill both of their skills to their top level.
  const later = (secondForms.lastPointClassLevel - lastPointClassLevel) * secondForms.pointsPerClassLevel;
  if (before + after + later !== 2 * secondForms.skillMaxLevel) {
    errors.push(`evolutions.json: ${before + after} punktów sprzed drugiej ewolucji i ${later} po niej nie dają dwóch umiejętności po ${secondForms.skillMaxLevel} poziomów`);
  }
  if (secondForms.lastPointClassLevel >= (data.balance.progression.classEvolutionLevels[2] ?? Infinity)) errors.push('evolutions.json: ostatni Punkt Umiejętności drugiej ewolucji przychodzi dopiero z trzecią');
  // The third forms the same: every point back and those of the class
  // levels after them, up to their last, fill both of their skills.
  if (thirdForms) {
    const third = (thirdForms.lastPointClassLevel - secondForms.lastPointClassLevel) * thirdForms.pointsPerClassLevel;
    if (before + after + later + third !== 2 * thirdForms.skillMaxLevel) {
      errors.push(`evolutions.json: ${before + after + later} punktów sprzed trzeciej ewolucji i ${third} po niej nie dają dwóch umiejętności po ${thirdForms.skillMaxLevel} poziomów`);
    }
    if (thirdForms.lastPointClassLevel >= (data.balance.progression.classEvolutionLevels[3] ?? Infinity)) errors.push('evolutions.json: ostatni Punkt Umiejętności trzeciej ewolucji przychodzi dopiero z czwartą');
    for (const skill of skills) {
      const evolution = evolutionById.get(skill.evolution);
      const rules = [null, null, secondForms, thirdForms, fourthForms, fifthForms][evolution ? stageOf(evolution) : 1];
      if (rules && skill.from !== undefined && evolutionById.get(evolution.from)?.skills.includes(skill.from) === false) {
        errors.push(`${where(skill.id)} rozwija "${skill.from}", a to nie jest umiejętność ewolucji "${evolution.from}"`);
      }
    }
    // The fourth forms the same, after the third.
    if (fourthForms) {
      const fourth = (fourthForms.lastPointClassLevel - thirdForms.lastPointClassLevel) * fourthForms.pointsPerClassLevel;
      if (2 * thirdForms.skillMaxLevel + fourth !== 2 * fourthForms.skillMaxLevel) {
        errors.push(`evolutions.json: ${2 * thirdForms.skillMaxLevel} punktów sprzed czwartej ewolucji i ${fourth} po niej nie dają dwóch umiejętności po ${fourthForms.skillMaxLevel} poziomów`);
      }
      if (fourthForms.lastPointClassLevel >= (data.balance.progression.classEvolutionLevels[4] ?? Infinity)) errors.push('evolutions.json: ostatni Punkt Umiejętności czwartej ewolucji przychodzi dopiero z piątą');
      // The fifth forms the same, after the fourth.
      if (fifthForms) {
        const fifth = (fifthForms.lastPointClassLevel - fourthForms.lastPointClassLevel) * fifthForms.pointsPerClassLevel;
        if (2 * fourthForms.skillMaxLevel + fifth !== 2 * fifthForms.skillMaxLevel) {
          errors.push(`evolutions.json: ${2 * fourthForms.skillMaxLevel} punktów sprzed piątej ewolucji i ${fifth} po niej nie dają dwóch umiejętności po ${fifthForms.skillMaxLevel} poziomów`);
        }
        if (fifthForms.lastPointClassLevel >= (data.balance.progression.classEvolutionLevels[5] ?? Infinity)) errors.push('evolutions.json: ostatni Punkt Umiejętności piątej ewolucji przychodzi dopiero z szóstą');
      }
    }
  }
  return errors;
}

function checkReferences(data) {
  const errors = [];
  const stats = uniqueIds(errors, 'stats', data.stats);
  const elements = uniqueIds(errors, 'elements', data.elements);
  const effects = uniqueIds(errors, 'effects', data.effects);
  const rarities = uniqueIds(errors, 'rarities', data.rarities);
  const slots = uniqueIds(errors, 'slots', data.slots);
  const bases = uniqueIds(errors, 'item-bases', data['item-bases']);
  const monsters = uniqueIds(errors, 'monsters', data.monsters);
  uniqueIds(errors, 'regions', data.regions);
  uniqueIds(errors, 'classes', data.classes);
  uniqueIds(errors, 'affixes', [...data.affixes.prefixes, ...data.affixes.suffixes]);
  const unlocks = uniqueIds(errors, 'unlocks', data.unlocks);
  const resources = uniqueIds(errors, 'resources', data.resources);
  uniqueIds(errors, 'buildings', data.buildings);
  // "Co nowego?" (news.js): a draft within the lengths; a bigger change
  // with its name, a picture there is and a question the game can ask, and
  // the level groups of the votes going up.
  uniqueIds(errors, 'news', data.news.drafts);
  for (const art of data.news.arts) if (!existsSync(`src/client/${art}.png`)) errors.push(`news.json: nie ma obrazka ${art}`);
  for (const { id, title, body, big } of data.news.drafts) {
    const { limits, arts } = data.news;
    if (title.length > limits.title || body.length > limits.body) errors.push(`news.json: szkic ${id} jest za długi`);
    if (!big) continue;
    if (!big.name || big.name.length > limits.name || (big.question ?? '').length > limits.question) errors.push(`news.json: większa zmiana ${id} ma złą nazwę albo pytanie`);
    if (!arts.includes(big.art)) errors.push(`news.json: większa zmiana ${id} ma nieznany obrazek "${big.art}"`);
  }
  if (!data.news.votes.groups.every((level, index, all) => Number.isInteger(level) && level > (all[index - 1] ?? 0))) errors.push('news.json: grupy poziomów głosów muszą rosnąć');
  // The FAQ (faq.js): each starting question in a topic there is, with a
  // screen there is, within the limits its author's own keep to.
  const faqTopics = uniqueIds(errors, 'faq', data.faq.topics);
  const faqScreens = uniqueIds(errors, 'faq', data.faq.screens);
  uniqueIds(errors, 'faq', data.faq.entries);
  for (const entry of data.faq.entries) {
    if (!faqTopics.has(entry.topic)) errors.push(`faq.json: pytanie ${entry.id} ma nieznany temat "${entry.topic}"`);
    if (entry.screen !== undefined && !faqScreens.has(entry.screen)) errors.push(`faq.json: pytanie ${entry.id} prowadzi do nieznanego ekranu "${entry.screen}"`);
    if (entry.question.length > data.faq.limits.question || entry.answer.length > data.faq.limits.answer) errors.push(`faq.json: pytanie ${entry.id} jest za długie`);
  }
  for (const id of REQUIRED_UNLOCKS) {
    if (!unlocks.has(id)) errors.push(`unlocks.json: brak wpisu "${id}", którego używa kod gry`);
  }

  const statKeys = (file, owner, map, { all = false } = {}) => {
    for (const key of Object.keys(map)) {
      if (!stats.has(key)) errors.push(`${file}.json: ${owner} ma nieznaną statystykę "${key}"`);
    }
    if (all) {
      for (const stat of stats) {
        if (!(stat in map)) errors.push(`${file}.json: ${owner} nie ma statystyki "${stat}"`);
      }
    }
  };

  for (const effect of data.effects) {
    if (effect.element !== undefined && !elements.has(effect.element)) errors.push(`effects.json: ${effect.id} ma nieznany żywioł "${effect.element}"`);
  }

  const rarityAffixes = data.rarities.map((rarity) => rarity.affixes);
  if (rarityAffixes.some((count, i) => i > 0 && count <= rarityAffixes[i - 1])) {
    errors.push('rarities.json: liczba afiksów musi rosnąć z rzadkością');
  }
  // Rarer materials drop less often.
  const chances = data.rarities.map((rarity) => rarity.materialChance);
  if (chances.some((chance, i) => i > 0 && chance > chances[i - 1])) {
    errors.push('rarities.json: materialChance nie może rosnąć z rzadkością');
  }

  // One universal material (#295) named in every rarity, every creature
  // with a known species rarity (the material it leaves), and every rarity
  // with one part that the Stół rozbiórki makes.
  const { materials, parts } = data.materials;
  uniqueIds(errors, 'materials', [...materials, ...parts]);
  if (materials.length !== 1) errors.push(`materials.json: ${materials.length} materiałów zamiast jednego uniwersalnego (#295)`);
  for (const material of materials) {
    if (!rarities.has(material.rarity)) errors.push(`materials.json: ${material.id} ma nieznaną rzadkość "${material.rarity}"`);
    for (const rarity of data.rarities) if (!material.names?.[rarity.id]) errors.push(`materials.json: ${material.id} nie ma nazwy w rzadkości ${rarity.id}`);
  }
  for (const monster of data.monsters) {
    if (!rarities.has(monster.rarity)) errors.push(`monsters.json: stwór ${monster.id} ma nieznaną rzadkość "${monster.rarity}"`);
  }
  for (const rarity of data.rarities) {
    const count = parts.filter((part) => part.rarity === rarity.id).length;
    if (count !== 1) errors.push(`materials.json: rzadkość ${rarity.id} ma ${count} części zamiast jednej`);
  }
  for (const part of parts) {
    if (!rarities.has(part.rarity)) errors.push(`materials.json: część ${part.id} ma nieznaną rzadkość "${part.rarity}"`);
  }
  // Every creature has one trophy (#343), with the icon of its old material.
  checkBrotherhoodPlace(errors, data);
  checkInsightTalks(errors, data);
  const { trophies } = data.trophies;
  uniqueIds(errors, 'trophies', trophies);
  for (const trophy of trophies) {
    if (!monsters.has(trophy.monster)) errors.push(`trophies.json: ${trophy.id} ma nieznanego stwora "${trophy.monster}"`);
    const icon = new URL(`art/materials/${trophy.id}.png`, CLIENT_DIR);
    if (!existsSync(icon)) errors.push(`trophies.json: ${trophy.id} nie ma ikony w src/client/art/materials/`);
    else if (readFileSync(icon).readUInt32BE(16) !== 32 || readFileSync(icon).readUInt32BE(20) !== 32) errors.push(`trophies.json: ikona ${trophy.id} nie ma 32 × 32 px`);
  }
  for (const monster of data.monsters) {
    const count = trophies.filter((trophy) => trophy.monster === monster.id).length;
    if (count !== 1) errors.push(`trophies.json: stwór ${monster.id} ma ${count} trofeów zamiast jednego`);
  }

  const basesById = new Map(data['item-bases'].map((base) => [base.id, base]));
  for (const base of data['item-bases']) {
    if (!slots.has(base.slot)) errors.push(`item-bases.json: ${base.id} ma nieznany slot "${base.slot}"`);
    if (base.scaling && !stats.has(base.scaling)) errors.push(`item-bases.json: ${base.id} skaluje się nieznaną statystyką`);
    if (base.stat && !stats.has(base.stat)) errors.push(`item-bases.json: ${base.id} ma nieznaną statystykę "${base.stat}"`);
    for (const element of base.elements ?? []) {
      if (!elements.has(element)) errors.push(`item-bases.json: ${base.id} ma nieznany żywioł "${element}"`);
    }
    // A family (a category in the game, as the talismans) is named by its
    // first base, of the same slot and kind; only its later bases ask for a
    // class level. A later base is a better version: a slightly higher factor
    // than the first base's (up to 60% more, as Tier XIII's x1.60 rounded up
    // to hundredths, never a big multiplier) and a flat bonus on top.
    if (base.family !== undefined) {
      const first = basesById.get(base.family);
      const factor = { weapon: 'damageFactor', armor: 'armorFactor', implicit: 'statFactor' }[base.kind];
      if (!first || first.family !== undefined) errors.push(`item-bases.json: ${base.id} ma rodzinę "${base.family}", która nie jest pierwszą bazą kategorii`);
      else if (first.slot !== base.slot || first.kind !== base.kind) errors.push(`item-bases.json: ${base.id} ma inny slot albo rodzaj niż kategoria "${base.family}"`);
      else if (!(base[factor] > first[factor]) || base[factor] > Math.ceil(first[factor] * 160 - 1e-9) / 100) {
        errors.push(`item-bases.json: ${base.id} ma mieć trochę wyższy ${factor} niż kategoria "${base.family}" (więcej niż ${first[factor]}, najwyżej o 60%)`);
      }
      if (base.classLevel === undefined) errors.push(`item-bases.json: ${base.id} w kategorii "${base.family}" nie ma poziomu klasy (classLevel)`);
      if (base.bonus === undefined) errors.push(`item-bases.json: ${base.id} w kategorii "${base.family}" nie ma premii (bonus)`);
      else if (base.bonus.max < base.bonus.min) errors.push(`item-bases.json: ${base.id} ma premię z max mniejszym niż min`);
    } else if (base.classLevel !== undefined || base.bonus !== undefined) {
      errors.push(`item-bases.json: ${base.id} jest pierwszą bazą kategorii i nie może wymagać poziomu klasy ani mieć premii`);
    }
  }

  const affixStat = (stat) => stats.has(stat) || stat === 'armor' || stat === 'resist.magic';
  for (const affix of [...data.affixes.prefixes, ...data.affixes.suffixes]) {
    if (!affixStat(affix.stat)) errors.push(`affixes.json: ${affix.id} ma nieznaną właściwość "${affix.stat}"`);
  }
  // Affix names come from the creatures of the place an item is found in:
  // every creature has a name for suffixes, some an adjective for prefixes
  // too, and every place has a creature to name a prefix. An affix names an
  // item from before that (no creature stored on it) by its own creature,
  // or by its text.
  const names = new Map();
  for (const name of data.affixes.names) {
    if (!monsters.has(name.monster)) errors.push(`affixes.json: nazwa ma nieznanego stwora "${name.monster}"`);
    if (names.has(name.monster)) errors.push(`affixes.json: stwór ${name.monster} ma więcej niż jedną nazwę`);
    names.set(name.monster, name);
  }
  for (const monster of data.monsters) {
    if (!names.has(monster.id)) errors.push(`affixes.json: stwór ${monster.id} nie ma nazwy do afiksów`);
  }
  for (const affix of data.affixes.prefixes) {
    if (!names.get(affix.monster)?.prefix) errors.push(`affixes.json: przedrostek ${affix.id} ma stwora bez przedrostka "${affix.monster}"`);
  }
  for (const affix of data.affixes.suffixes) {
    if ((affix.monster === undefined) === (affix.text === undefined)) errors.push(`affixes.json: przyrostek ${affix.id} ma mieć stwora albo tekst`);
    else if (affix.monster !== undefined && !names.has(affix.monster)) errors.push(`affixes.json: przyrostek ${affix.id} ma stwora bez nazwy "${affix.monster}"`);
  }
  for (const region of data.regions) {
    for (const area of region.areas) {
      const living = [...area.encounters, ...(area.tough ?? [])].flatMap((encounter) => encounter.monsters).concat(area.elite ?? region.elite ?? [], area.champion ?? []);
      if (!living.some((id) => names.get(id)?.prefix)) errors.push(`affixes.json: w ${area.id} nie żyje żaden stwór z przedrostkiem`);
    }
  }

  // The points given by the player (stat-points.js): every class has what
  // it gave before, and every stat its sentence.
  for (const cls of data.classes) if (!data['stat-points'].before.growth[cls.id]) errors.push(`stat-points.json: brakuje klasy "${cls.id}"`);
  statKeys('stat-points', 'texts', data['stat-points'].texts, { all: true });

  // The strength of each form for the Moc (form-power.json), and of each
  // class before the first evolution: all of them, no other.
  const powers = data['form-power'].forms;
  for (const form of data.evolutions.evolutions) if (powers[form.id] === undefined) errors.push(`form-power.json: brakuje formy "${form.id}" (node tools/form-power.mjs --write)`);
  for (const id of Object.keys(powers)) if (!data.evolutions.evolutions.some((form) => form.id === id)) errors.push(`form-power.json: nieznana forma "${id}"`);
  const classPowers = data['form-power'].classes;
  for (const cls of data.classes) if (classPowers[cls.id] === undefined) errors.push(`form-power.json: brakuje klasy "${cls.id}" (node tools/form-power.mjs --write)`);
  for (const id of Object.keys(classPowers)) if (!data.classes.some((cls) => cls.id === id)) errors.push(`form-power.json: nieznana klasa "${id}"`);

  for (const cls of data.classes) {
    statKeys('classes', cls.id, cls.baseStats, { all: true });
    statKeys('classes', cls.id, cls.growth);
    statKeys('classes', cls.id, cls.autoPoints);
    const autoSum = Object.values(cls.autoPoints).reduce((sum, value) => sum + value, 0);
    // The spread in tenths, as the stats screen tells it.
    if (autoSum !== 10) {
      errors.push(`classes.json: podpowiedź ${cls.id} ma ${autoSum} części zamiast 10`);
    }
    for (const id of cls.weapons) {
      const base = basesById.get(id);
      if (!base) errors.push(`classes.json: ${cls.id} ma nieznaną broń "${id}"`);
      else if (base.slot !== 'weapon') errors.push(`classes.json: ${cls.id} ma w broniach "${id}", który nie jest bronią`);
    }
    for (const id of cls.offhands) {
      const base = basesById.get(id);
      if (!base) errors.push(`classes.json: ${cls.id} ma nieznaną drugą rękę "${id}"`);
      else if (base.slot !== 'offhand') errors.push(`classes.json: ${cls.id} ma w drugiej ręce "${id}", który nie pasuje do tego slotu`);
    }
    for (const id of cls.armor) {
      const base = basesById.get(id);
      if (!base) errors.push(`classes.json: ${cls.id} ma nieznany pancerz "${id}"`);
      else if (base.kind !== 'armor' || base.slot === 'offhand') errors.push(`classes.json: ${cls.id} ma w pancerzach "${id}", który nie jest pancerzem`);
    }
  }
  // Skills: of a known class, rarity, effect and element, with the numbers
  // their kind needs and an effect text naming only numbers they have. Each
  // choice (a class at one class level) offers at least two skills.
  const SKILL_NEEDS = {
    strike: ['power'],
    sweep: ['power'],
    // A heal waits for someone missing what it gives (#414), with no mark.
    heal: ['heal'],
    guard: ['below', 'heal', 'armor', 'turns'],
    buff: ['armor', 'resist', 'damage'],
    coat: ['dotEffect', 'dotChance', 'dotPower', 'dotTicks'],
    shield: ['below', 'pool', 'ratio'],
    evade: ['below', 'dodge', 'counter', 'hits'],
  };
  const classIds = new Set(data.classes.map((cls) => cls.id));
  const effectIds = new Set(data.effects.map((effect) => effect.id));
  const skillChoices = new Map();
  for (const skill of data.skills) {
    const where = `skills.json: ${skill.id}`;
    const params = skill.params;
    if (!classIds.has(skill.classId)) errors.push(`${where} ma nieznaną klasę "${skill.classId}"`);
    if (!rarities.has(skill.rarity)) errors.push(`${where} ma nieznaną rzadkość "${skill.rarity}"`);
    for (const key of SKILL_NEEDS[skill.kind]) {
      if (params[key] === undefined) errors.push(`${where} nie ma liczby "${key}", której potrzebuje rodzaj ${skill.kind}`);
    }
    if (comesBack(skill) && skill.cooldown === undefined) errors.push(`${where} nie ma odnowienia (cooldown)`);
    if (params.dotEffect !== undefined && !effectIds.has(params.dotEffect)) errors.push(`${where} ma nieznany efekt "${params.dotEffect}"`);
    if (params.element !== undefined && !elements.has(params.element)) errors.push(`${where} ma nieznany żywioł "${params.element}"`);
    if (params.category !== undefined && !['physical', 'magical'].includes(params.category)) errors.push(`${where} ma nieznany rodzaj obrażeń "${params.category}"`);
    if (params.target !== undefined && params.target !== 'back') errors.push(`${where} ma nieznany cel "${params.target}"`);
    for (const [, name] of skill.effect.matchAll(/\{(\w+)(?:%\.1|%| pp|\.1)?\}/g)) {
      if (!(name in params) && name !== 'cooldown' && name !== 'critPower') errors.push(`${where} ma w opisie skutku nieznaną liczbę "${name}"`);
    }
    const choice = `${skill.classId}, poziom klasy ${skill.classLevel}`;
    skillChoices.set(choice, (skillChoices.get(choice) ?? 0) + 1);
  }
  for (const [choice, count] of skillChoices) {
    if (count < 2) errors.push(`skills.json: wybór (${choice}) ma tylko jedną umiejętność`);
    if (count <= data.balance.skills.paths) errors.push(`skills.json: wybór (${choice}) ma ${count} umiejętności, a postać może poznać ${data.balance.skills.paths}, więc żadna ścieżka się nie zamknie`);
  }
  // The author: the points fill both paths to the top level, with none left,
  // and all of them come before the first evolution.
  {
    const { unlockClassLevel, lastPointClassLevel, pointsPerClassLevel, paths, maxLevel } = data.balance.skills;
    const points = (lastPointClassLevel - unlockClassLevel + 1) * pointsPerClassLevel;
    if (points !== paths * maxLevel) errors.push(`balance.json: poziomy klasy ${unlockClassLevel}–${lastPointClassLevel} dają ${points} Punktów Umiejętności, a ${paths} ścieżki po ${maxLevel} poziomów biorą ${paths * maxLevel}`);
    if (lastPointClassLevel >= data.balance.progression.classEvolutionLevels[0]) errors.push(`balance.json: ostatni Punkt Umiejętności (poziom klasy ${lastPointClassLevel}) przychodzi dopiero z pierwszą ewolucją albo po niej`);
  }
  // A skill's own sound names a skill there is, of a class or of an evolution.
  const soundSkills = new Set([...data.skills, ...data.evolutions.skills].map((skill) => `skill-${skill.id}`));
  for (const name of Object.keys(data.sounds.effects)) {
    if (name.startsWith('skill-') && !soundSkills.has(name)) errors.push(`sounds.json: effects ma dźwięk "${name}" nieznanej umiejętności`);
  }
  // Each skill's path has its own name within its class.
  const pathNames = new Set();
  for (const skill of data.skills) {
    const key = `${skill.classId}:${skill.path}`;
    if (pathNames.has(key)) errors.push(`skills.json: ścieżka "${skill.path}" powtarza się w klasie ${skill.classId}`);
    pathNames.add(key);
  }

  errors.push(...checkEvolutions(data, { classIds, effectIds, elements, stats }));

  // Gift codes: their own ids and codes, a date they end at, and camp
  // resources there are. A code repeats only for different single
  // characters (`for`, as the PC code for several players): a code for
  // everyone stands alone.
  {
    const codes = data['gift-codes'].codes;
    uniqueIds(errors, 'gift-codes', codes);
    const typed = new Map();
    for (const gift of codes) {
      const owners = typed.get(gift.code) ?? [];
      const owner = gift.for ?? '';
      if (owners.length > 0 && (owner === '' || owners.includes('') || owners.includes(owner))) errors.push(`gift-codes.json: kod ${gift.code} powtarza się`);
      typed.set(gift.code, [...owners, owner]);
      if (Number.isNaN(Date.parse(gift.until))) errors.push(`gift-codes.json: ${gift.id} ma nieczytelną datę końca "${gift.until}"`);
      if (gift.from !== undefined && Number.isNaN(Date.parse(gift.from))) errors.push(`gift-codes.json: ${gift.id} ma nieczytelną datę początku "${gift.from}"`);
      else if (gift.from !== undefined && Date.parse(gift.from) >= Date.parse(gift.until)) errors.push(`gift-codes.json: ${gift.id} kończy się, zanim zacznie działać`);
      for (const id of Object.keys(gift.rewards.resources ?? {})) {
        if (!resources.has(id)) errors.push(`gift-codes.json: ${gift.id} daje nieznany zasób "${id}"`);
      }
    }
  }

  // Every class has something for each slot its armour fills: a class
  // without a helmet of its own would leave the slot empty for good.
  const armourSlots = new Set(data.classes.flatMap((cls) => cls.armor.map((id) => basesById.get(id)?.slot)));
  for (const cls of data.classes) {
    for (const slot of armourSlots) {
      if (!cls.armor.some((id) => basesById.get(id)?.slot === slot)) errors.push(`classes.json: ${cls.id} nie ma pancerza na slot "${slot}"`);
    }
  }

  const monstersById = new Map(data.monsters.map((monster) => [monster.id, monster]));
  // The events' foes and the World Bosses fight as creatures do, so they are
  // checked the same way.
  for (const monster of [...data.monsters, ...data.events.foes, ...worldBossCreatures(data)]) {
    statKeys('monsters', monster.id, monster.stats.base, { all: true });
    statKeys('monsters', monster.id, monster.stats.growth);
    // Its own attack and the attacks of its shapes (Weles, Nawia).
    for (const attack of [monster.attack, ...(monster.shapes ?? []).flatMap((shape) => shape.attack ?? [])]) {
      if (!stats.has(attack.scaling)) errors.push(`monsters.json: ${monster.id} skaluje atak nieznaną statystyką`);
      if (attack.element && !elements.has(attack.element)) {
        errors.push(`monsters.json: ${monster.id} ma nieznany żywioł ataku`);
      }
      for (const dot of [attack.dot, attack.dot2]) {
        if (dot && !effects.has(dot.effect)) errors.push(`monsters.json: ${monster.id} nakłada nieznany efekt "${dot.effect}"`);
      }
      if (attack.slow && !effects.has(attack.slow.effect)) {
        errors.push(`monsters.json: ${monster.id} spowalnia nieznanym efektem "${attack.slow.effect}"`);
      }
    }
    if (monster.shapes && new Set(monster.shapes.map((shape) => shape.id)).size !== monster.shapes.length) {
      errors.push(`monsters.json: ${monster.id} ma dwie postacie o tym samym id`);
    }
    for (const element of Object.keys(monster.weaknesses ?? {})) {
      if (!elements.has(element)) errors.push(`monsters.json: ${monster.id} ma słabość na nieznany żywioł "${element}"`);
    }
  }

  const areaIds = new Set();
  for (const region of data.regions) {
    if (region.minLevel > region.maxLevel) errors.push(`regions.json: ${region.id} ma minLevel większy niż maxLevel`);
    // Inner regions follow one another without gaps and cover the region's levels.
    let next = region.minLevel;
    for (const area of region.areas) {
      if (areaIds.has(area.id) || data.regions.some((other) => other.id === area.id)) {
        errors.push(`regions.json: identyfikator ${area.id} się powtarza`);
      }
      areaIds.add(area.id);
      if (area.minLevel !== next) errors.push(`regions.json: ${area.id} powinien zaczynać się od poziomu ${next}`);
      if (area.minLevel > area.maxLevel) errors.push(`regions.json: ${area.id} ma minLevel większy niż maxLevel`);
      next = area.maxLevel + 1;
      for (const encounter of [...area.encounters, ...(area.tough ?? [])]) {
        for (const id of encounter.monsters) {
          const monster = monstersById.get(id);
          if (!monster) errors.push(`regions.json: ${area.id} ma nieznanego potwora "${id}"`);
          else if (monster.elite) errors.push(`regions.json: ${area.id} ma elitę "${id}" w zwykłym spotkaniu`);
          else if (monster.champion) errors.push(`regions.json: ${area.id} ma czempiona "${id}" w zwykłym spotkaniu`);
        }
      }
      // An inner region's own elite, and the champion, met only there.
      if (area.elite) {
        const own = monstersById.get(area.elite);
        if (!own?.elite) errors.push(`regions.json: elita ${area.id} ("${area.elite}") nie jest znaną elitą`);
      }
      if (area.champion) {
        const champion = monstersById.get(area.champion);
        if (!champion?.champion) errors.push(`regions.json: czempion ${area.id} ("${area.champion}") nie jest znanym czempionem`);
      }
      if (!area.encounters.some((encounter) => (encounter.minLevel ?? 1) <= area.minLevel)) {
        errors.push(`regions.json: ${area.id} nie ma spotkania od swojego pierwszego poziomu`);
      }
    }
    if (next !== region.maxLevel + 1) errors.push(`regions.json: regiony wewnętrzne ${region.id} nie kończą się na poziomie ${region.maxLevel}`);
    for (const id of Object.keys(region.resources)) {
      if (!resources.has(id)) errors.push(`regions.json: ${region.id} ma nieznany zasób "${id}"`);
    }
    const elite = monstersById.get(region.elite);
    if (!elite) errors.push(`regions.json: ${region.id} ma nieznaną elitę "${region.elite}"`);
    else if (!elite.elite) errors.push(`regions.json: elita ${region.id} ("${region.elite}") nie jest oznaczona jako elite`);
    if (region.areas.filter((area) => area.champion).length > 1) errors.push(`regions.json: ${region.id} może mieć czempiona tylko w jednym regionie wewnętrznym`);
  }
  // A creature is an elite or a champion, never both, and every champion has its place.
  for (const monster of data.monsters) {
    if (monster.elite && monster.champion) errors.push(`monsters.json: ${monster.id} nie może być naraz elitą i czempionem`);
    if (monster.champion && !data.regions.some((region) => region.areas.some((area) => area.champion === monster.id))) {
      errors.push(`monsters.json: czempion ${monster.id} nie ma miejsca w regions.json`);
    }
  }

  // A building is paid in gold and resources, from the first level on: the
  // resources come from explorations.
  if (!data.buildings.some((building) => building.effect.kind === 'craftSpeed')) {
    errors.push('buildings.json: brak budynku z craftSpeed (Stół rozbiórki), bez którego nie ma przeróbki materiałów');
  }
  // The table takes higher rarities with its first levels, every one in the
  // end, and later levels add extra parts.
  const rarityOrder = data.rarities.map((rarity) => rarity.id);
  for (const building of data.buildings.filter((candidate) => candidate.effect.kind === 'craftSpeed')) {
    const { rarities: caps = [], bonusFromLevel, bonusPerLevel } = building.effect;
    const indexes = caps.map((id) => rarityOrder.indexOf(id));
    if (caps.length === 0 || indexes.includes(-1)) errors.push(`buildings.json: ${building.id} musi mieć rarities ze znanych rzadkości`);
    else if (indexes.some((index, i) => i > 0 && index <= indexes[i - 1])) errors.push(`buildings.json: rarities w ${building.id} muszą rosnąć z poziomem`);
    else if (indexes.at(-1) !== rarityOrder.length - 1) errors.push(`buildings.json: ostatnia z rarities w ${building.id} musi być najwyższą rzadkością`);
    if (caps.length > building.maxLevel) errors.push(`buildings.json: ${building.id} ma więcej rarities niż poziomów`);
    if (!bonusFromLevel || !bonusPerLevel || bonusFromLevel > building.maxLevel) {
      errors.push(`buildings.json: ${building.id} potrzebuje bonusFromLevel (do maxLevel) i bonusPerLevel`);
    }
    // Its queue's orders can be taken off it, in these words (crafting.js).
    if (!building.queue) errors.push(`buildings.json: ${building.id} potrzebuje queue (teksty usuwania zleceń z kolejki)`);
  }
  if (data.buildings.some((building) => building.queue && building.effect.kind !== 'craftSpeed')) {
    errors.push('buildings.json: queue (usuwanie zleceń z kolejki) ma tylko Stół rozbiórki (craftSpeed)');
  }
  // The camp's own levels: a time for each, each longer than the last.
  const campMinutes = data.camp.minutes.levels;
  if (campMinutes.length !== data.camp.maxLevel || campMinutes.some((minutes, i) => i > 0 && minutes <= campMinutes[i - 1])) {
    errors.push(`camp.json: minutes.levels muszą mieć po jednym czasie na poziom (${data.camp.maxLevel}) i rosnąć`);
  }
  if (data.camp.startLevel >= data.camp.maxLevel) errors.push('camp.json: startLevel musi być niższy niż maxLevel');
  // The gold's quick amounts in the Skrzynia Konta stand in a row by size,
  // each one more than the last.
  const goldQuick = data.camp.chest.gold.quick;
  if (goldQuick.some((amount, i) => i > 0 && amount <= goldQuick[i - 1])) errors.push('camp.json: chest.gold.quick muszą rosnąć');
  if (data.buildings.some((building) => building.id === data.camp.id)) errors.push(`buildings.json: id "${data.camp.id}" należy do obozu`);
  for (const building of data.buildings) {
    const { effect } = building;
    // A list of build times has one for each level, each longer than the last.
    const { levels } = building.minutes;
    if (levels && (levels.length !== building.maxLevel || levels.some((minutes, i) => i > 0 && minutes <= levels[i - 1]))) {
      errors.push(`buildings.json: minutes.levels w ${building.id} muszą mieć po jednym czasie na poziom (${building.maxLevel}) i rosnąć`);
    }
    if (effect.kind === 'production') {
      if (effect.resource !== 'gold' && !resources.has(effect.resource)) errors.push(`buildings.json: ${building.id} wytwarza nieznany zasób "${effect.resource}"`);
      if (!effect.storageHours) errors.push(`buildings.json: ${building.id} wytwarza zasób, ale nie ma storageHours`);
      // It makes more with the character's level one way: pieces, or in gold
      // a share of an hour's exploring (madeInHour in camp.js).
      if (Boolean(effect.moreEvery) === Boolean(effect.exploring) || (effect.exploring && effect.resource !== 'gold')) {
        errors.push(`buildings.json: ${building.id} ma rosnąć z poziomem postaci przez moreEvery albo, gdy wytwarza złoto, przez exploring`);
      }
      // Its own list (madeInHour in camp.js): one amount for each level, up
      // to the top in the Warownia, each more than the last.
      const top = building.beyond?.maxLevel ?? building.maxLevel;
      if (effect.levels && (effect.levels.length !== top || effect.levels.some((amount, i) => i > 0 && amount <= effect.levels[i - 1]))) {
        errors.push(`buildings.json: effect.levels w ${building.id} muszą mieć po jednej ilości na poziom (${top}) i rosnąć`);
      }
    } else if (effect.resource || effect.storageHours || effect.levels || effect.moreEvery || effect.exploring) {
      errors.push(`buildings.json: ${building.id} ma resource, storageHours, levels, moreEvery albo exploring, choć niczego nie wytwarza`);
    }
    for (const cost of building.costs) {
      if (cost.resource !== 'gold' && !resources.has(cost.resource)) {
        errors.push(`buildings.json: ${building.id} kosztuje nieznany zasób "${cost.resource}"`);
      }
    }
    for (const id of building.trade?.resources ?? []) {
      if (!resources.has(id)) errors.push(`buildings.json: ${building.id} wymienia złoto na nieznany zasób "${id}"`);
    }
    for (const id of building.exchange?.resources ?? []) {
      if (!resources.has(id)) errors.push(`buildings.json: ${building.id} wymienia nieznany zasób "${id}"`);
    }
    // The exchange's rates: one for each level at most, never higher than at
    // the level before.
    const rates = building.exchange?.rates ?? [];
    if (rates.length > building.maxLevel) errors.push(`buildings.json: ${building.id} ma więcej stawek wymiany niż poziomów`);
    if (rates.some((rate, i) => i > 0 && rate > rates[i - 1])) errors.push(`buildings.json: stawki wymiany w ${building.id} nie mogą rosnąć z poziomem`);
    // The dealer's rarities (every rarity has its part): known ones, never
    // lower than at the level before.
    const shopCaps = (building.shop?.rarities ?? []).map((id) => rarityOrder.indexOf(id));
    if (shopCaps.includes(-1)) errors.push(`buildings.json: ${building.id} sprzedaje części nieznanej rzadkości`);
    else if (shopCaps.some((index, i) => i > 0 && index < shopCaps[i - 1])) errors.push(`buildings.json: rzadkości w sklepie ${building.id} nie mogą maleć z poziomem`);
    if (shopCaps.length > building.maxLevel) errors.push(`buildings.json: ${building.id} ma w sklepie więcej rzadkości niż poziomów`);
    // A daily limit for every rarity, smaller (or the same) for a rarer one.
    if (building.shop) {
      const daily = rarityOrder.map((id) => building.shop.daily[id]);
      if (daily.includes(undefined) || Object.keys(building.shop.daily).length !== rarityOrder.length) {
        errors.push(`buildings.json: ${building.id} musi mieć w shop.daily limit każdej rzadkości`);
      } else if (daily.some((limit, i) => i > 0 && limit > daily[i - 1])) errors.push(`buildings.json: dzienne limity w sklepie ${building.id} nie mogą rosnąć z rzadkością`);
    }
  }
  // The fire spirit's trade lives in one building (src/engine/fire.js), and
  // so do the dealer's counter (src/engine/shop.js) and the resources'
  // exchange (src/engine/exchange.js).
  if (data.buildings.filter((building) => building.trade).length > 1) errors.push('buildings.json: wymianę złota (trade) może mieć tylko jeden budynek');
  if (data.buildings.filter((building) => building.shop).length > 1) errors.push('buildings.json: sprzedaż części (shop) może mieć tylko jeden budynek');
  if (data.buildings.filter((building) => building.exchange).length > 1) errors.push('buildings.json: wymianę zasobów (exchange) może mieć tylko jeden budynek');
  // The Duch budowniczego at the Kamień węgielny (src/engine/builder-spirit.js)
  // buys the camp's resources only, each for less than the fire spirit sells a
  // piece of it at the Ognisko's top level (the design: "Najwyższa cena skupu
  // u dowolnego NPC musi być niższa od najniższej ceny sprzedaży"), so gold
  // never grows from buying and selling back.
  const spirit = data.camp.cornerstone?.spirit;
  const fire = fireBuilding(data);
  for (const [id, gold] of Object.entries(spirit?.gold ?? {})) {
    if (!resources.has(id)) errors.push(`camp.json: duch budowniczego skupuje nieznany zasób "${id}"`);
    else if (fire?.trade.resources.includes(id) && gold / spirit.lot >= fireTrade(fire.maxLevel, data).unitGold) {
      errors.push(`camp.json: duch budowniczego płaci za "${id}" co najmniej tyle, ile duch ognia bierze za sztukę`);
    }
  }

  for (const position of Object.keys(data.balance.combat.targetWeights)) {
    if (!POSITIONS.includes(position)) errors.push(`balance.json: nieznana pozycja "${position}"`);
  }
  const { minMinutes, stepMinutes, maxMinutes, shortHuntMaxMinutes } = data.balance.hunt;
  if (minMinutes > shortHuntMaxMinutes || shortHuntMaxMinutes > maxMinutes) {
    errors.push('balance.json: czasy polowań muszą spełniać minMinutes ≤ shortHuntMaxMinutes ≤ maxMinutes');
  }
  // The slider goes minMinutes, then every multiple of stepMinutes.
  for (const [name, minutes] of [['shortHuntMaxMinutes', shortHuntMaxMinutes], ['maxMinutes', maxMinutes]]) {
    if (minutes !== minMinutes && minutes % stepMinutes !== 0) errors.push(`balance.json: ${name} nie wypada na kroku suwaka (stepMinutes)`);
  }
  errors.push(...checkHuntSteps(data));
  // The Kultywacja's lengths, a slider as a profession's work has.
  const meditation = data.balance.cultivation.minutes;
  if (meditation.max < meditation.min || (meditation.max - meditation.min) % meditation.step !== 0) {
    errors.push('balance.json: cultivation.minutes.max musi wypadać na kroku suwaka od min');
  }
  const fights = data.balance.hunt.fightsByMinutes;
  if (fights[0][0] > minMinutes) errors.push('balance.json: fightsByMinutes nie obejmuje najkrótszej wyprawy');
  for (let i = 1; i < fights.length; i++) {
    if (fights[i][0] <= fights[i - 1][0] || fights[i][1] < fights[i - 1][1]) errors.push('balance.json: fightsByMinutes musi rosnąć');
  }
  if (monsters.size === 0 || bases.size === 0) errors.push('Brak potworów lub przedmiotów.');

  // Class evolutions: rising class levels within the level cap.
  const evolutions = data.balance.progression.classEvolutionLevels;
  if (evolutions.some((level, i) => i > 0 && level <= evolutions[i - 1])) errors.push('balance.json: classEvolutionLevels musi rosnąć');
  if (evolutions.at(-1) > data.balance.progression.maxLevel) errors.push('balance.json: ewolucja klasy powyżej maxLevel');
  // The companions' curve by class level (classLevelFactor in
  // combatant.js): its points by rising class level, each multiplier above 0.
  const companionCurve = data.balance.companions?.classLevelCurve ?? [];
  if (companionCurve.some(([level], i) => i > 0 && level <= companionCurve[i - 1][0])) errors.push('balance.json: companions.classLevelCurve musi rosnąć po poziomie klasy');
  if (companionCurve.some(([, factor]) => !(factor > 0))) errors.push('balance.json: companions.classLevelCurve ma mnożnik, który nie jest większy od zera');
  // The creatures' strength outside the trips, a table of each module by
  // their level (strengthByLevel, strengthAt in combatant.js): its points by
  // rising level.
  const rising = (/** @type {unknown} */ table, /** @type {string} */ where) => {
    if (!Array.isArray(table)) for (const [key, inner] of Object.entries(table ?? {})) rising(inner, `${where}.${key}`);
    else if (table.some(([level], i) => i > 0 && level <= table[i - 1][0])) errors.push(`${where} musi rosnąć po poziomie stwora`);
  };
  const tables = (/** @type {unknown} */ value, /** @type {string} */ where) => {
    if (value === null || typeof value !== 'object') return;
    for (const [key, inner] of Object.entries(value)) key === 'strengthByLevel' ? rising(inner, `${where}: ${key}`) : tables(inner, where);
  };
  for (const [name, value] of Object.entries(data)) tables(value, name);
  // The explorations' gold by the character's level (rewards.huntGold, the
  // same kind of curve): by rising level, never less gold than without it.
  const huntGold = data.balance.rewards.huntGold ?? [];
  if (huntGold.some(([level], i) => i > 0 && level <= huntGold[i - 1][0])) errors.push('balance.json: rewards.huntGold musi rosnąć po poziomie postaci');
  if (huntGold.some(([, factor]) => factor < 1)) errors.push('balance.json: rewards.huntGold nie może zmniejszać złota (mnożnik poniżej 1)');

  // Skin tones: the default among them, every tone recoloured on its own
  // ramp, Jasna too (the author: "567 A"), and a file for every portrait in
  // every tone.
  const tones = uniqueIds(errors, 'skins', data.skins.skins);
  if (!tones.has(data.skins.default)) errors.push(`skins.json: nieznany odcień domyślny ${data.skins.default}`);
  for (const tone of data.skins.skins.filter((candidate) => !candidate.ramp)) errors.push(`skins.json: odcień ${tone.id} nie ma rampy`);
  for (const tone of data.skins.skins.filter((candidate) => candidate.ramp)) {
    for (const cls of data.classes) {
      for (const look of data.appearances) {
        // The portrait, and the walking figure of the Walka scene.
        for (const [kind, tool] of [['portraits', 'portrait-tones.py'], ['walkers', 'walk-tones.py']]) {
          const file = `art/${kind}/${cls.id}-${look.id}-${tone.id}.png`;
          if (existsSync(new URL(`art/${kind}/${cls.id}-${look.id}.png`, CLIENT_DIR)) && !existsSync(new URL(file, CLIENT_DIR))) {
            errors.push(`skins.json: brak pliku src/client/${file} (python3 tools/${tool})`);
          }
        }
      }
    }
  }

  // Waiting scenes: files that exist, scenes of professions that exist (a
  // profession may wait for its own: Górnictwo and Jubilerstwo work without
  // one, and src/client/scenes.js shows none), the lands of regions, and the
  // light of the day from midnight on.
  const animations = data.animations;
  const sceneFiles = [
    ...Object.values(animations.work).map((sheet) => sheet.file),
    animations.walk.figure.file,
    animations.walk.path,
    ...Object.values(animations.walk.lands),
    animations.bird,
  ];
  for (const file of sceneFiles) {
    if (!existsSync(new URL(file, CLIENT_DIR))) errors.push(`animations.json: brak pliku src/client/${file}`);
  }
  for (const id of Object.keys(animations.work)) {
    if (!data.professions.professions.some((profession) => profession.id === id)) errors.push(`animations.json: nieznana profesja ${id}`);
  }
  // The Kultywacja's scene (src/client/cultivation.js): one row of its
  // frames at its size, so its loop drops in with its frames and fps.
  if (animations.cultivation) {
    const sheet = animations.cultivation;
    const size = pngSize(sheet.file);
    if (!size) errors.push(`animations.json: brak pliku src/client/${sheet.file}`);
    else if (size.width !== sheet.size * sheet.frames || size.height !== sheet.size) {
      errors.push(`animations.json: scena Kultywacji ma ${size.width} × ${size.height}, a nie ${sheet.size * sheet.frames} × ${sheet.size} (${sheet.frames} klatek po ${sheet.size})`);
    }
  }
  for (const id of Object.keys(animations.walk.lands)) {
    if (!data.regions.some((region) => region.id === id)) errors.push(`animations.json: nieznany region ${id}`);
  }
  // Every land has its strip behind the walkers: without one they walked in
  // the dark from level 201 on until 22.12.2026 (tools/land-strips.py makes
  // it of the land's picture).
  for (const region of data.regions) {
    if (region.soon) continue;
    const file = animations.walk.lands[region.id];
    const size = file && pngSize(file);
    if (!size) errors.push(`animations.json: kraina ${region.id} nie ma pasa za idącymi (python3 -I tools/land-strips.py . --write)`);
    else if (size.width !== 384 || size.height !== 96) errors.push(`animations.json: pas krainy ${region.id} ma ${size.width} × ${size.height}, a nie 384 × 96`);
  }
  // A rider on the larger canvas (walk.rider.large) is drawn at its size, in
  // every skin tone, and its seat lies within it. The tones of an epic skin may
  // still be to come (checkLiving).
  const large = animations.walk.rider.large;
  const untoned = new Set(data.cosmetics.items.filter((item) => item.unfinished?.includes('tones')).flatMap(({ look }) => [`${look}-female`, `${look}-male`]));
  if (large) {
    const [seatX, seatY] = large.seat;
    if (seatX >= large.width || seatY >= large.height) errors.push('animations.json: siodło dużego jeźdźca poza płótnem');
    for (const id of large.ids) {
      for (const tone of ['', ...data.skins.skins.filter((skin) => skin.ramp && !untoned.has(id)).map((skin) => `-${skin.id}`)]) {
        const size = pngSize(`art/riders/${id}${tone}.png`);
        if (!size) errors.push(`animations.json: brak jeźdźca src/client/art/riders/${id}${tone}.png`);
        else if (size.width !== large.width || size.height !== large.height) errors.push(`animations.json: jeździec ${id}${tone} ma ${size.width} × ${size.height}, a nie ${large.width} × ${large.height}`);
      }
    }
  }
  for (const range of [animations.moments.firstSeconds, animations.moments.seconds]) {
    if (range[1] < range[0]) errors.push('animations.json: przedział czasu rzadkich zdarzeń od większej liczby');
  }
  const hours = animations.dayParts.map((part) => part.from);
  if (hours[0] !== 0 || hours.some((hour, i) => i > 0 && hour <= hours[i - 1])) errors.push('animations.json: dayParts od godziny 0, rosnąco');

  // Music: files that exist, places that are regions, inner regions, the
  // camp, a tab with music (src/client/app.js: the routes' music), the
  // Osada or one of its places (settlement:<id>; its screen sets them once
  // open), and report tracks that exist.
  const tracks = uniqueIds(errors, 'music', data.music.tracks);
  for (const track of data.music.tracks) {
    if (!existsSync(new URL(track.file, CLIENT_DIR))) errors.push(`music.json: brak pliku src/client/${track.file}`);
  }
  if (!tracks.has(data.music.default)) errors.push(`music.json: nieznany utwór domyślny ${data.music.default}`);
  const places = new Set([
    'camp',
    'skills',
    'professions',
    'evolution',
    'settlement',
    // The Kultywacja's screen (src/client/cultivation.js).
    'cultivation',
    // The Labirynt Systemu: its tab in the Sala prób and its board
    // (src/client/screens/settlement.js, the #/labirynt route in app.js).
    'labyrinth',
    ...data.settlement.places.map((place) => `settlement:${place.id}`),
    ...data.regions.flatMap((region) => [region.id, ...region.areas.map((area) => area.id)]),
  ]);
  for (const [place, track] of Object.entries(data.music.places)) {
    if (!places.has(place)) errors.push(`music.json: nieznane miejsce ${place}`);
    if (!tracks.has(track)) errors.push(`music.json: ${place} ma nieznany utwór ${track}`);
  }
  for (const [result, track] of Object.entries(data.music.reports)) {
    if (!tracks.has(track)) errors.push(`music.json: raport ${result} ma nieznany utwór ${track}`);
  }
  // Szczodre Gody's music: a known track in place of the default and of known places.
  const winterMusic = data.music.winter ?? {};
  if (winterMusic.default && !tracks.has(winterMusic.default)) errors.push(`music.json: zimowy utwór domyślny ${winterMusic.default} nieznany`);
  for (const [place, track] of Object.entries(winterMusic.places ?? {})) {
    if (!places.has(place)) errors.push(`music.json: zimą nieznane miejsce ${place}`);
    if (!tracks.has(track)) errors.push(`music.json: zimą ${place} ma nieznany utwór ${track}`);
  }
  // Combat sounds: files that exist, and weapons and attacks with a known kind.
  const sounds = data.sounds;
  const kinds = new Set([...Object.keys(sounds.sounds), ...sounds.synth]);
  const soundFiles = [
    ...Object.values(sounds.sounds),
    ...Object.values(sounds.effects),
    ...Object.values(sounds.voices).flatMap((voice) => Object.values(voice)),
  ].flatMap((sound) => sound.files);
  for (const file of new Set(soundFiles)) {
    if (!existsSync(new URL(file, CLIENT_DIR))) errors.push(`sounds.json: brak pliku src/client/${file}`);
  }
  for (const base of data['item-bases']) {
    if (base.kind === 'weapon' && !kinds.has(base.sound)) errors.push(`item-bases.json: ${base.id} ma nieznany dźwięk ${base.sound}`);
  }
  for (const monster of [...data.monsters, ...worldBossCreatures(data)]) {
    if (!kinds.has(monster.attack.sound)) errors.push(`monsters.json: ${monster.id} ma nieznany dźwięk ataku ${monster.attack.sound}`);
  }
  const appearances = uniqueIds(errors, 'appearances', data.appearances);
  if (!appearances.has('male')) errors.push('appearances.json: brak wyglądu male, domyślnego dla dawnych postaci (migrations/0006)');
  // Voices of the creatures, of the looks, the World Bosses' cries
  // (world-bosses.json `sound`) and all the sounds of the Opiekunowie
  // (keeper.json).
  const bossSounds = new Set((data['world-bosses']?.bosses ?? []).map((boss) => boss.sound));
  const keepers = new Set((data.keeper?.kinds ?? []).map((kind) => `keeper-${kind.id}`));
  for (const id of keepers) {
    for (const sound of ['cry', 'blow', 'move', 'land', 'hurt', 'death']) if (!sounds.voices[id]?.[sound]) errors.push(`sounds.json: ${id} nie ma dźwięku ${sound}`);
  }
  for (const id of Object.keys(sounds.voices)) {
    if (!monsters.has(id) && !appearances.has(id) && !bossSounds.has(id) && !keepers.has(id)) errors.push(`sounds.json: głos dla nieznanego ${id}`);
  }

  // The new character's supply: resources that exist. The narrator's lines:
  // every one the code knows (the schema's list), each once, with recordings
  // that exist.
  for (const id of Object.keys(data.balance.startingSupply.resources)) {
    if (!resources.has(id)) errors.push(`balance.json: startingSupply ma nieznany zasób "${id}"`);
  }
  const lines = uniqueIds(errors, 'tutorial', data.tutorial.lines);
  const knownLines = readJson('schemas/tutorial.schema.json').properties.lines.items.properties.id.enum;
  for (const id of knownLines) {
    if (!lines.has(id)) errors.push(`tutorial.json: brak kwestii ${id}`);
  }
  // The first steps the skipped introduction plays: a place and a building that exist.
  const { firstSteps } = data.tutorial;
  if (!data.regions.some((region) => region.areas.some((area) => area.id === firstSteps.areaId))) {
    errors.push(`tutorial.json: firstSteps ma nieznane miejsce "${firstSteps.areaId}"`);
  }
  if (!data.buildings.some((building) => building.id === firstSteps.buildingId)) {
    errors.push(`tutorial.json: firstSteps ma nieznany budynek "${firstSteps.buildingId}"`);
  }
  for (const line of data.tutorial.lines) {
    // A card from the author is read by nobody.
    if (line.speaker === 'author' && (line.voice || line.female)) errors.push(`tutorial.json: ${line.id} jest od autora i nie ma nagrania ani wersji żeńskiej`);
    if (line.once && line.kind !== 'lead') errors.push(`tutorial.json: ${line.id} ma once, a to nie kwestia lead`);
    if (line.chapter && !data.tutorial.chapters[line.chapter]) errors.push(`tutorial.json: ${line.id} należy do nieznanej części "${line.chapter}"`);
    // A line told per class has a text for every class, and only for them.
    for (const id of classIds) {
      if (line.classes && !line.classes[id]) errors.push(`tutorial.json: ${line.id} nie ma tekstu dla klasy ${id}`);
    }
    for (const id of Object.keys(line.classes ?? {})) {
      if (!classIds.has(id)) errors.push(`tutorial.json: ${line.id} ma tekst dla nieznanej klasy "${id}"`);
    }
    // Its computer version too (519), with its own recordings.
    for (const told of [line, line.desktop, ...Object.values(line.classes ?? {})].filter(Boolean)) {
      for (const voice of [told.voice, told.female?.voice]) {
        if (voice && !existsSync(new URL(voice, CLIENT_DIR))) errors.push(`tutorial.json: brak pliku src/client/${voice}`);
      }
    }
  }
  errors.push(...checkQuests(data, { resources, rarities }));
  errors.push(...checkProfessions(data, { stats }));
  uniqueIds(errors, 'chat', data.chat.channels);
  // The first channel, the Globalny, is everyone's on every server (the
  // Loteria's result goes there, casino.js), and a language has one channel.
  if (data.chat.channels[0].language) errors.push('chat.json: pierwszy kanał nie może mieć language');
  const languages = data.chat.channels.map((channel) => channel.language).filter(Boolean);
  if (new Set(languages).size !== languages.length) errors.push('chat.json: jeden język ma najwyżej jeden kanał');
  const { pollSeconds, page, keep } = data.chat.rules;
  if (pollSeconds.min > pollSeconds.max) errors.push('chat.json: rules.pollSeconds.min nie może być większe niż max');
  if (page > keep) errors.push('chat.json: rules.page nie może być większe niż keep');
  // The Społeczność's list needs the parts the page draws, and has no Czat
  // since 0.2.40 (the author: „tylko z zakładki”): the page draws no Czat
  // among them.
  uniqueIds(errors, 'community', data.community.sections);
  for (const id of ['friends', 'ranking']) {
    const section = data.community.sections.find((candidate) => candidate.id === id);
    if (!section || section.soon) errors.push(`community.json: brak otwartego działu ${id}`);
  }
  if (data.community.sections.some((section) => section.id === 'chat')) errors.push('community.json: Czat nie jest działem Społeczności (otwiera go kółko czatu)');
  errors.push(...checkEvents(data, { monsters, rarities }));
  errors.push(...checkPartyEvents(data, { monsters }));
  errors.push(...checkEncyclopedia(data));
  errors.push(...checkSettlement(data, { rarities }));
  errors.push(...checkStable(data));
  errors.push(...checkAscension(data));
  errors.push(...checkTannery(data));
  errors.push(...checkResidentGifts(data));
  errors.push(...checkCasino(data));
  errors.push(...checkCosmetics(data));
  errors.push(...checkTowers(data));
  errors.push(...checkPortals(data));
  errors.push(...checkLabyrinth(data, { stats, elements, rarities }));
  errors.push(...checkCards(data, { rarities }));
  errors.push(...checkGuildSeat(data, { resources }));
  errors.push(...checkGuildConquest(data));
  errors.push(...checkGuildShrine(data, { stats }));
  errors.push(...checkGuildBet(data));
  errors.push(...checkGuildBoard(data, { resources, rarities }));
  errors.push(...checkGuildSiege(data));
  errors.push(...checkGuildExpedition(data));
  errors.push(...checkGuildGate(data));
  errors.push(...checkGuildStrike(data));
  errors.push(...checkGuildWeek(data));
  errors.push(...checkAchievements(data));
  errors.push(...checkGuildCrest(data));
  errors.push(...checkArena(data));
  errors.push(...checkGuildWar(data));
  errors.push(...checkGuildForum(data));
  errors.push(...checkGuildChronicle(data));
  errors.push(...checkGuildRanks(data));
  errors.push(...checkWeeks(data, { stats }));
  errors.push(...checkPayments(data));
  errors.push(...checkInsight(data));
  errors.push(...checkWinter(data));
  errors.push(...checkOrbs(data));
  errors.push(...checkWorldBosses(data, { monsters }));
  errors.push(...checkInvasions(data, { rarities }));
  errors.push(...checkHouse(data));
  errors.push(...checkEdge(data));
  return errors;
}

// Longer explorations open in steps: each longer than the one before, on the
// slider, and the last one reaching maxMinutes.
function checkHuntSteps(data) {
  const errors = [];
  const { stepMinutes, maxMinutes, shortHuntMaxMinutes } = data.balance.hunt;
  const steps = data.unlocks.filter((unlock) => unlock.huntMinutes !== undefined).sort((a, b) => a.level - b.level);
  let previous = shortHuntMaxMinutes;
  for (const step of steps) {
    if (step.level === undefined) errors.push(`unlocks.json: ${step.id} z huntMinutes musi mieć poziom`);
    if (step.huntMinutes <= previous) errors.push(`unlocks.json: ${step.id} musi wydłużać eksploracje względem poprzedniego progu`);
    if (step.huntMinutes > maxMinutes || step.huntMinutes % stepMinutes !== 0) errors.push(`unlocks.json: ${step.id} ma czas spoza suwaka`);
    previous = step.huntMinutes;
  }
  if (previous !== maxMinutes) errors.push('unlocks.json: ostatni próg huntMinutes musi odblokować maxMinutes z balance.json');
  return errors;
}

// Najazdy (invasions.json): the ranks from no Honor up, each with more, the
// Punkty Czasu for the Honor growing with it, with a place at every rank, the
// threat's words from the likeliest win down, a penalty that leaves the
// Najeźdźca at least the strength of an even fight, one within its reach
// below it, the chest's rarities there are and none of the two highest
// (the author: no mythic, no divine), and the rewards of ids of their own.
function checkInvasions(data, { rarities }) {
  const errors = [];
  const { ranks, honorGifts, threat, strength, penalty, chest, shop } = data.invasions;
  uniqueIds(errors, 'invasions (ranks)', ranks);
  uniqueIds(errors, 'invasions (shop)', shop);
  if (ranks[0].honor !== 0) errors.push('invasions.json: pierwsza ranga nie zaczyna się od 0 Honoru');
  if (ranks.some((rank, index) => index > 0 && rank.honor <= ranks[index - 1].honor)) errors.push('invasions.json: rangi nie rosną z Honorem');
  const { steps, later } = honorGifts;
  if (steps.some((step, index) => index > 0 && (step.honor <= steps[index - 1].honor || step.timePoints <= steps[index - 1].timePoints)) || later.timePoints < steps.at(-1).timePoints) errors.push('invasions.json: Punkty Czasu za Honor nie rosną z Honorem');
  for (const rank of ranks) if (rank.honor > 0 && !steps.some((step) => step.honor === rank.honor)) errors.push(`invasions.json: ranga ${rank.id} nie ma progu w honorGifts`);
  if (!(threat.low > threat.moderate && threat.moderate > threat.high)) errors.push('invasions.json: progi zagrożenia nie maleją');
  if (penalty.edge < strength.even || strength.least >= strength.even) errors.push('invasions.json: penalty.edge poniżej strength.even albo strength.least nie poniżej niego');
  const top = data.rarities.length - 2;
  for (const key of ['rarest', 'item']) {
    if (!rarities.has(chest[key])) errors.push(`invasions.json: nie ma rzadkości ${chest[key]} (chest.${key})`);
    else if (data.rarities.findIndex((rarity) => rarity.id === chest[key]) >= top) errors.push(`invasions.json: chest.${key} jest mityczna albo boska`);
  }
  return errors;
}

// The keys to the gates of the Skraj Wszechświata (edge.json): one of each Profesja and one
// of the Kultywacja, at levels they have.
function checkEdge(data) {
  const errors = [];
  const { professionLevel, cultivationLevel, list } = data.edge.keys;
  uniqueIds(errors, 'edge (keys)', list);
  const from = [...data.professions.professions.map((profession) => profession.id), 'cultivation'];
  for (const id of from) if (!list.some((key) => key.id === id)) errors.push(`edge.json: nie ma klucza z ${id}`);
  for (const { id } of list) if (!from.includes(id)) errors.push(`edge.json: nie ma profesji ${id}`);
  if (data.professions.professions.some((profession) => profession.maxLevel < professionLevel)) errors.push('edge.json: professionLevel wyżej niż ostatni poziom Profesji');
  if (data.balance.cultivation.maxLevel < cultivationLevel) errors.push('edge.json: cultivationLevel wyżej niż ostatni poziom Kultywacji');
  return errors;
}

// The Chata (house.json): the whole house's costs, times, words and Punkty
// Czasu for each of its levels, each more than the one before and each said in
// the words of what comes; the rooms, each once, the main one first and by the
// level they come with, with as many costs of a resource as there are levels past
// the first and none of them free, what a level gives for each level, and the
// toll, the wall, the guests, the visits and the hours each in its own room
// alone; slots of ids of their own in rooms there are, whose looks begin with the
// plain one and then cost what the Wystrój counts from and to, but for those it
// gives; a Wystrój that never falls with a level; its gifts by rising steps, none
// of them a guest's, each one thing there is, a look given once and once only, and
// a title for just that much Wystrój; the day's gathering by rising levels, a share and
// drops for the oak for each level of the main room; and the guests, one there
// from the start, each asking for a resource too, no worse than those before it,
// within what any of them may leave and with something to leave whatever it asks.
const HOUSE_ROOMS = { cellar: 'toll', hunter: 'wall', guest: 'guests', common: 'visits', attic: 'hours' };
function checkHouse(data) {
  const errors = [];
  const said = (text) => errors.push(`house.json: ${text}`);
  const { building, points, rooms, minutes, slots, decor, guest, guests, attic, hall } = data.house;
  const levels = building.maxLevel;
  const rising = (list) => list.every((one, index) => index === 0 || one > list[index - 1]);
  for (const { resource, fromLevel = 1, levels: amounts } of building.costs) {
    if (amounts.length !== levels - fromLevel + 1 || !rising(amounts)) said(`building: koszt ${resource} ma rosnąć przez ${levels - fromLevel + 1} poziomów`);
  }
  for (const [name, list] of [['minutes', building.minutes.levels], ['adds', building.adds], ['points', points]]) if (list.length !== levels) said(`${name}: ${list.length} poziomów domu zamiast ${levels}`);
  if (!rising(points)) said('points ma rosnąć z poziomem domu');
  building.adds.forEach((text, index) => {
    if (!new RegExp(`\\b${points[index]} Punkt`).test(text)) said(`adds: ${index + 1}. zdanie nie mówi o ${points[index]} Punktach Czasu`);
  });
  uniqueIds(errors, 'house (rooms)', rooms);
  if (rooms[0].id !== 'main' || rooms[0].from !== 1) said('pierwsza izba to main, od 1. poziomu domu');
  if (minutes.length !== levels - 1) said(`minutes: ${minutes.length} poziomów izby od drugiego zamiast ${levels - 1}`);
  for (const [id, own] of Object.entries(HOUSE_ROOMS)) {
    if (!rooms.some((room) => room.id === id)) said(`brakuje izby ${id}`);
    for (const room of rooms) if ((room[own] !== undefined) !== (room.id === id)) said(`${room.id}: ${own} ma tylko ${id}`);
  }
  rooms.forEach((room, at) => {
    if (room.from > levels || (at > 0 && room.from < rooms[at - 1].from)) said(`${room.id}: izby mają iść po poziomach domu`);
    if (!room.cost) return;
    for (const [id, amounts] of Object.entries(room.cost)) if (amounts.length !== levels - 1) said(`${room.id}: koszt ${id} na ${amounts.length} poziomy zamiast ${levels - 1}`);
    minutes.forEach((_, index) => {
      if (Object.values(room.cost).every((amounts) => !amounts[index])) said(`${room.id}: ${index + 2}. poziom nic nie kosztuje`);
    });
    for (const own of ['guests', 'visits', 'hours']) {
      const list = room[own];
      if (list && (list.length !== levels || list.some((one, index) => index > 0 && one < list[index - 1]))) said(`${room.id}: ${own} ma mieć ${levels} liczb, żadna mniejsza od poprzedniej`);
    }
    if ((room.toll ?? 0) * levels >= 1) said('piwnica zatrzymywałaby wszystko');
  });
  uniqueIds(errors, 'house', slots);
  for (const { id, room, looks } of slots) {
    if (room !== undefined && !rooms.some((one) => one.id === room)) said(`${id}: nie ma izby ${room}`);
    uniqueIds(errors, `house (${id})`, looks);
    looks.forEach((look, index) => {
      if ((index === 0) !== (!look.cost && !look.gift) || (look.cost && look.gift)) said(`${id}: ${look.id}: za darmo jest tylko pierwszy wygląd, a każdy inny ma cenę albo jest prezentem`);
      const given = decor.gifts.filter((gift) => gift.slot === id && gift.look === look.id).length;
      if (given !== (look.gift ? 1 : 0)) said(`${id}: ${look.id}: prezentem (decor.gifts) jest ${given} razy, a ma być ${look.gift ? 1 : 0}`);
      const price = Object.values(look.cost ?? {}).reduce((sum, amount) => sum + amount, 0);
      if (look.cost && (price < decor.look.from || price > decor.look.to)) said(`${id}: ${look.id}: cena ${price} jest poza ${decor.look.from}–${decor.look.to}`);
    });
  }
  if (decor.look.most < decor.look.least || decor.look.to <= decor.look.from) said('decor.look: Wystrój i cena muszą rosnąć');
  if (decor.trophy.length !== levels + 1 || decor.trophy.some((one, index) => index > 0 && one < decor.trophy[index - 1])) said(`decor.trophy: ma być ${levels + 1} liczb, od domu jeszcze bez izby łowcy, żadna mniejsza od poprzedniej`);
  uniqueIds(errors, 'house (decor.gifts)', decor.gifts);
  if (!rising(decor.gifts.map((gift) => gift.at)) || decor.gifts.some((gift) => guests.some((one) => one.from === gift.at))) said('decor.gifts: progi mają rosnąć, a żaden nie może być progiem gości');
  for (const { id, at, slot, look, ...gift } of decor.gifts) {
    const there = {
      timePoints: () => true,
      rarity: (rarity) => data.rarities.some((one) => one.id === rarity),
      cosmetic: (cosmetic) => data.cosmetics.items.some((one) => one.id === cosmetic && one.event === 'house'),
      achievement: (title) => data.achievements.groups.flatMap((group) => group.list).some((one) => one.id === title && one.count === 'houseDecor' && one.target === at),
    };
    const own = Object.keys(there).filter((kind) => gift[kind] !== undefined);
    if (own.length + (slot && look ? 1 : 0) !== 1 || Boolean(slot) !== Boolean(look)) said(`decor.gifts: ${id}: ma być jedną rzeczą`);
    for (const kind of own) if (!there[kind](gift[kind])) said(`decor.gifts: ${id}: nie ma takiej rzeczy: ${kind} ${gift[kind]}`);
    if (slot && !slots.some((one) => one.id === slot && one.looks.some((each) => each.id === look && each.gift))) said(`decor.gifts: ${id}: nie ma wyglądu ${slot} ${look} oznaczonego jako prezent`);
    if ((gift.name === undefined) !== (gift.timePoints !== undefined)) said(`decor.gifts: ${id}: nazwę ma każdy prezent oprócz Punktów Czasu`);
  }
  if (guest.gathered.some((point, index) => index > 0 && point.level <= guest.gathered[index - 1].level)) said('guest.gathered musi iść po poziomach');
  if (guest.share.length !== levels || guest.share.some(([from, to]) => from > to)) said(`guest.share: ma być ${levels} par od i do`);
  if (guest.acorn.length !== levels || guest.acorn.some((one, index) => index > 0 && one < guest.acorn[index - 1])) said(`guest.acorn: ma być ${levels} liczb, żadna mniejsza od poprzedniej`);
  if (guest.worth.least > guest.worth.most) said('guest.worth: least ponad most');
  uniqueIds(errors, 'house (guests)', guests);
  if (guests[0].from !== 0) said('pierwszy gość ma zaglądać od 0 Wystroju');
  guests.forEach((one, index) => {
    for (const { kind, key } of one.asks) {
      if ((kind === 'resource') !== (key !== undefined)) said(`${one.id}: key ma prośba o surowiec i żadna inna`);
      if (one.kinds.every((other) => other === kind)) said(`${one.id}: na prośbę o ${kind} nie ma czego innego zostawić`);
    }
    if (!one.asks.some(({ kind }) => kind === 'resource')) said(`${one.id}: ma prosić także o surowiec, który da każdy`);
    if (one.worth < guest.worth.least || one.worth > guest.worth.most) said(`${one.id}: worth poza ${guest.worth.least}–${guest.worth.most}`);
    if (index > 0 && (one.from < guests[index - 1].from || one.worth < guests[index - 1].worth)) said(`${one.id}: goście mają iść po Wystroju, a wymiana nie może być coraz gorsza`);
  });
  if (!data.buildings.some((one) => one.id === hall.id && one.effect.kind === 'trophyHall')) said(`hall: nie ma takiej sali: ${hall.id}`);
  if (!data.rarities.some((rarity) => rarity.id === attic.legendary.rarity) || attic.legendary.level > levels) said('attic.legendary: nie ma takiej rzadkości albo takiego poziomu Strychu');
  return errors;
}

// The World Bosses (world-boss.js): one boss for each land, in the order of
// regions.json from the first, with no land left out between them (a land
// after the last boss's waits for its own, and its levels fight the last
// band's boss), each with the picture of a creature in its place until its
// own and its land's elite and champion (their species rarity gives the
// chests' material, #295);
// the measured damage by rising levels; the chests from the smallest (share
// 0) by rising share, each with its words on the card.
function checkWorldBosses(data, { monsters }) {
  const errors = [];
  const rules = data['world-bosses'];
  const bosses = uniqueIds(errors, 'world-bosses', rules.bosses);
  const regions = data.regions.map((region) => region.id);
  const lands = rules.bosses.map((boss) => boss.region);
  if (new Set(lands).size !== lands.length) errors.push('world-bosses.json: dwóch bossów jednej krainy');
  lands.forEach((land, index) => {
    if (!regions.includes(land)) errors.push(`world-bosses.json: nie ma krainy ${land}`);
    else if (regions[index] !== land) errors.push(`world-bosses.json: boss krainy ${land} nie stoi na jej miejscu (${index + 1}. kraina to ${regions[index]})`);
  });
  const rarityOf = new Map(data.monsters.map((monster) => [monster.id, monster.rarity]));
  for (const boss of rules.bosses) {
    if (!monsters.has(boss.sprite)) errors.push(`world-bosses.json: ${boss.id} ma w zastępstwie nieznanego stwora ${boss.sprite}`);
    else if (!existsSync(new URL(`art/monsters/${boss.sprite}.png`, CLIENT_DIR))) errors.push(`world-bosses.json: ${boss.id}: brak obrazka src/client/art/monsters/${boss.sprite}.png`);
    // Its cry, once recorded, is the voice of its `sound` (the files are
    // checked with every sound's).
    const voice = data.sounds.voices[boss.sound];
    if (voice && !voice.cry) errors.push(`world-bosses.json: głos ${boss.sound} bossa ${boss.id} nie ma okrzyku (cry)`);
    const region = data.regions.find((one) => one.id === boss.region);
    if (!region) continue;
    const champion = region.areas.find((area) => area.champion)?.champion;
    if (!rarityOf.get(region.elite)) errors.push(`world-bosses.json: elita krainy ${region.id} (${region.elite}) nie ma rzadkości gatunku`);
    if (!champion || !rarityOf.get(champion)) errors.push(`world-bosses.json: czempion krainy ${region.id} nie ma rzadkości gatunku`);
  }
  const levels = rules.damage.map(([level]) => level);
  if (levels.some((level, index) => index > 0 && level <= levels[index - 1])) errors.push('world-bosses.json: damage nie idzie rosnącym poziomem');
  const shares = rules.chests.map((chest) => chest.share);
  if (shares[0] !== 0) errors.push('world-bosses.json: pierwsza skrzynia nie zaczyna się od share 0');
  if (shares.some((share, index) => index > 0 && share <= shares[index - 1])) errors.push('world-bosses.json: chests nie idą rosnącym share');
  uniqueIds(errors, 'world-bosses chests', rules.chests);
  for (const chest of rules.chests) {
    if (!rules.texts.sizes?.[chest.id] || !rules.texts.nextSizes?.[chest.id]) errors.push(`world-bosses.json: texts nie nazywają skrzyni ${chest.id}`);
  }
  // The cycles' first day a real day of the calendar (worldBossPeriod
  // counts the cycles from it).
  const [year, month, day] = String(rules.cycle?.from).split('-').map(Number);
  const from = new Date(Date.UTC(year, month - 1, day));
  if (from.getUTCFullYear() !== year || from.getUTCMonth() !== month - 1 || from.getUTCDate() !== day) errors.push(`world-bosses.json: cycle.from (${rules.cycle?.from}) to nie dzień kalendarza`);
  if (!bosses.size) errors.push('world-bosses.json: brak bossów');
  return errors;
}

// The Kulki Systemu (orbs.json): the picture of 32 × 32 (art/icons), a
// recorded sound for the catch, a claim open at least as long as the orb
// flies, the ranges from the lower to the higher, and a reward of some
// kind.
function checkOrbs(data) {
  const errors = [];
  const orbs = data.orbs;
  const size = pngSize(`art/icons/${orbs.art}.png`);
  if (!size) errors.push(`orbs.json: brak obrazka src/client/art/icons/${orbs.art}.png`);
  else if (size.width !== 32 || size.height !== 32) errors.push(`orbs.json: obrazek ma ${size.width} × ${size.height}, a nie 32 × 32`);
  if (!data.sounds.effects?.[orbs.sound]) errors.push(`orbs.json: sounds.json nie ma efektu ${orbs.sound}`);
  if (orbs.claimSeconds < orbs.flightSeconds) errors.push('orbs.json: claimSeconds krótsze niż flightSeconds');
  for (const key of ['goldShare', 'timePoints']) if (orbs[key][0] > orbs[key][1]) errors.push(`orbs.json: ${key} od większego do mniejszego`);
  if (Object.values(orbs.kinds).every((weight) => weight === 0)) errors.push('orbs.json: kinds bez żadnej nagrody');
  // The Kulki Profesji: their products by the professions there are, and
  // a reward even where a work has no product.
  const work = orbs.professions;
  if (work) {
    const professions = new Set(data.professions.professions.map((profession) => profession.id));
    if (work.resourceShare[0] > work.resourceShare[1]) errors.push('orbs.json: professions.resourceShare od większego do mniejszego');
    for (const [id, [low, high]] of Object.entries(work.products)) {
      if (!professions.has(id)) errors.push(`orbs.json: professions.products: nie ma profesji ${id}`);
      if (low > high) errors.push(`orbs.json: professions.products.${id} od większego do mniejszego`);
    }
    if (work.kinds.resources + work.kinds.xp + work.kinds.time === 0) errors.push('orbs.json: professions.kinds bez nagrody dla pracy bez wytworu');
  }
  return errors;
}

// The payments for Punkty Systemu (payments.json): each pack once, more
// points for more money, the limits let the dearest pack be bought, and the
// quarters' time zone is one the clock knows.
function checkPayments(data) {
  const errors = [];
  const { packs, monthlyLimit } = data.payments;
  uniqueIds(errors, 'payments', packs);
  for (let i = 1; i < packs.length; i += 1) {
    if (packs[i].points <= packs[i - 1].points || packs[i].price <= packs[i - 1].price) errors.push(`payments.json: pakiet ${packs[i].id} musi dawać więcej punktów za więcej pieniędzy niż ${packs[i - 1].id}`);
  }
  if (monthlyLimit !== null && packs.some((pack) => pack.price > monthlyLimit)) errors.push('payments.json: limit miesięczny mniejszy niż cena pakietu');
  const { quarterLimit, timeZone } = data.payments;
  if (quarterLimit !== null && packs.some((pack) => pack.price > quarterLimit)) errors.push('payments.json: limit kwartalny mniejszy niż cena pakietu');
  try {
    new Intl.DateTimeFormat('pl-PL', { timeZone });
  } catch {
    errors.push(`payments.json: nieznana strefa czasu ${timeZone}`);
  }
  return errors;
}

// „Autorski Wgląd” (insight.json): sold for the money of the packs, within the
// limits it shares with them, and a thing of each month of its own, each one
// month's and in no other sale; and no cosmetic that is only its is left
// without its month.
export function checkInsight(data) {
  const errors = [];
  const { currency, price, months } = data.insight;
  const { monthlyLimit, quarterLimit } = data.payments;
  if (currency !== data.payments.currency) errors.push('insight.json: inna waluta niż w payments.json');
  if ([monthlyLimit, quarterLimit].some((limit) => limit !== null && price > limit)) errors.push('insight.json: cena ponad limitem zakupów z payments.json');
  const items = new Map(data.cosmetics.items.map((item) => [item.id, item]));
  months.forEach(({ month, item }, index) => {
    if (index > 0 && month <= months[index - 1].month) errors.push(`insight.json: miesiące mają iść po kolei, każdy raz (${month})`);
    if (months.findIndex((one) => one.item === item) !== index) errors.push(`insight.json: „${item}” jest już rzeczą innego miesiąca`);
    if (!items.has(item)) errors.push(`insight.json: ${month}: nieznany kosmetyk „${item}”`);
    else if (items.get(item).event !== 'insight' || items.get(item).switch !== 'insight') errors.push(`insight.json: ${month}: „${item}” ma mieć w cosmetics.json event i switch „insight”, żeby nie było go w sklepie`);
  });
  for (const item of data.cosmetics.items) {
    if (item.event === 'insight' && !months.some((one) => one.item === item.id)) errors.push(`cosmetics.json: ${item.id}: event „insight”, a nie ma go w miesiącach insight.json`);
  }
  return errors;
}

// The guilds' crests (guilds.json, crest; 3460–3463): the crest of a guild that
// has not chosen one is on the lists, every sign has its two pictures, and the
// page's sheets, made of them by tools/guild-crests.py, have a place for each.
function checkGuildCrest(data) {
  const errors = [];
  const { default: unchosen, signs, colours } = data.guilds.crest;
  const signIds = uniqueIds(errors, 'guilds (crest signs)', signs);
  const colourIds = uniqueIds(errors, 'guilds (crest colours)', colours);
  const [sign, colour] = unchosen.split('-');
  if (!signIds.has(sign) || !colourIds.has(colour)) errors.push(`guilds.json: domyślnego herbu ${unchosen} nie ma na listach znaków i kolorów`);
  for (const id of signIds) for (const file of [`${id}.png`, `small/${id}.png`]) if (!existsSync(new URL(`../art/references/crests/${file}`, import.meta.url))) errors.push(`guilds.json: znak herbu ${id} nie ma obrazka art/references/crests/${file}`);
  const wanted = {
    small: [signs.length * 23, colours.length * 24],
    cloths: [colours.length * 84, 45],
    signs: [signs.length * 84, (1 + colours.filter((colour) => colour.dark).length) * 45],
  };
  for (const [sheet, [width, height]] of Object.entries(wanted)) {
    const size = pngSize(`art/crests/${sheet}.png`);
    if (size?.width !== width || size?.height !== height) errors.push(`guilds.json: arkusz herbów src/client/art/crests/${sheet}.png nie pasuje do list znaków i kolorów. Uruchom python3 tools/guild-crests.py`);
  }
  return errors;
}

// The Arena's leagues by the class levels (settlement.json, arena): every evolution
// begins at a bound of one, so nobody on a league's table is a form ahead; and as the
// words count the people a league needs, one line for each count below it.
function checkArena(data) {
  const errors = [];
  const { leagues, texts } = data.settlement.arena;
  for (const classLevel of data.balance.progression.classEvolutionLevels) {
    if (classLevel % leagues.classLevels !== 0) errors.push(`balance.json: ewolucja na ${classLevel}. poziomie klasy wypada w środku ligi Areny (settlement.json, arena.leagues.classLevels: ${leagues.classLevels})`);
  }
  if (texts.waitsPeople.length !== leagues.minPeople - 1) {
    errors.push(`settlement.json: arena.texts.waitsPeople ma ${texts.waitsPeople.length} zdań, a liga rusza od ${leagues.minPeople} osób (arena.leagues.minPeople). Tę liczbę mówią słowami też waits i leagueRules`);
  }
  return errors;
}

// The guild wars (guilds.json, war; 792–800 and the league of 16.11.2026):
// the Gildia page has the Wojna tab, last; a full guild has a trio for
// every member (30 members, 10 trios); the pictures behind the war, under
// its battles and of the banners are there.
function checkGuildWar(data) {
  const errors = [];
  const { war, tabs, size } = data.guilds;
  if (tabs.at(-1)?.id !== 'war') errors.push('guilds.json: Wojna (war) powinna być ostatnią zakładką strony Gildii');
  if (size > war.teamSize * war.maxTeams) errors.push(`guilds.json: gildia mieści ${size} członków, a drużyn jest najwyżej ${war.maxTeams} po ${war.teamSize}`);
  for (const [folder, id] of [['places', war.backdrop], ['boards', war.fightBoard], ['guild', war.banner]]) {
    if (!existsSync(new URL(`art/${folder}/${id}.png`, CLIENT_DIR))) errors.push(`guilds.json: wojny nie mają obrazka src/client/art/${folder}/${id}.png`);
  }
  return errors;
}

// The guild's Forum (guilds.json, forum): an announcement is one of its topics
// and is written on the guild's page too, so a post is as long there as here
// (chat.json, noticeMaxLength), and the longest title goes in a line of the chat.
function checkGuildForum(data) {
  const errors = [];
  const { forum, board } = data.guilds;
  if (forum.post !== data.chat.rules.noticeMaxLength) errors.push(`guilds.json: forum.post (${forum.post}) i chat.json: rules.noticeMaxLength (${data.chat.rules.noticeMaxLength}) mają być równe`);
  if (forum.title.min > forum.title.max) errors.push('guilds.json: forum.title.min nie może być większe niż max');
  if (!board.places.some((place) => place.parts.includes('forum') && place.lineForum) || !board.partNames.forum) errors.push('guilds.json: Forum (forum) nie ma miejsca na planszy z linijką (lineForum) albo nazwy (partNames.forum)');
  return errors;
}

// The ranks of a guild (guilds.json, people): a rank every guild has may do only what there
// is a right for, and the deputy all of it; a seal for each rank a guild may have beside the
// deputy's; the pictures of both; and each of `ranks.words` stands in for a text there is.
function checkGuildRanks(data) {
  const errors = [];
  const { own, rights, standing, seal, seals, ranks } = data.guilds.people;
  const known = uniqueIds(errors, 'guilds (people.rights)', rights);
  const sealIds = uniqueIds(errors, 'guilds (people.seals)', seals);
  for (const id of [...Object.values(standing).flat(), ...ranks.proper]) if (!known.has(id)) errors.push(`guilds.json: people: nieznane uprawnienie "${id}"`);
  for (const id of known) if (!standing.deputy.includes(id)) errors.push(`guilds.json: people.standing.deputy: Zastępca nie ma uprawnienia "${id}"`);
  if (!sealIds.has(seal)) errors.push(`guilds.json: people.seal: nieznana pieczęć "${seal}"`);
  if (seals.length <= own.most) errors.push(`guilds.json: people.seals: ${seals.length} pieczęci nie starczy na ${own.most} własnych rang i Zastępcę`);
  for (const { id, art } of [...rights, ...seals]) if (!existsSync(new URL(`art/${art}.png`, CLIENT_DIR))) errors.push(`guilds.json: people: ${id} nie ma obrazka src/client/art/${art}.png`);
  for (const [file, words] of Object.entries(ranks.words)) {
    for (const path of Object.keys(words)) {
      const text = path.split('.').reduce((value, key) => (Array.isArray(value) ? value.find((one, index) => String(index) === key || one?.id === key) : value?.[key]), data[file]);
      if (typeof text !== 'string') errors.push(`guilds.json: people.ranks.words zastępuje tekst, którego nie ma: ${file} ${path}`);
    }
  }
  return errors;
}

// The Kronika's lines (guilds.json, chronicle), each with a picture beside it: of
// what it names (guild-chronicle.js, chroniclePicture), else an icon of the game's;
// and its part of the Sala Narad.
function checkGuildChronicle(data) {
  const errors = [];
  const { chronicle, board } = data.guilds;
  // „hero” is one of the names in „heroes”, no line of its own.
  const lines = Object.keys(chronicle.texts).filter((key) => key !== 'hero');
  const iconed = chronicle.icons.flatMap(({ keys }) => keys);
  for (const key of lines) {
    const pictured = /\{(monster|building|technology|god|place|territory)\}/.test(chronicle.texts[key]);
    const icons = iconed.filter((one) => one === key).length;
    if (icons !== (pictured ? 0 : 1)) errors.push(`guilds.json: linijka Kroniki "${key}" ${pictured ? 'ma już własny obrazek, więc ikony (icons) nie potrzebuje' : `ma mieć jedną ikonę (icons), a ma ${icons}`}`);
  }
  for (const key of iconed) if (!lines.includes(key)) errors.push(`guilds.json: ikona Kroniki "${key}" nie ma swojej linijki (texts)`);
  for (const { icon } of chronicle.icons) {
    if (!existsSync(new URL(`art/icons/${icon}.png`, CLIENT_DIR))) errors.push(`guilds.json: Kronika nie ma obrazka src/client/art/icons/${icon}.png`);
  }
  if (!board.places.some((place) => place.parts.includes('chronicle')) || !board.partNames.chronicle) errors.push('guilds.json: Kronika (chronicle) nie ma miejsca na planszy albo nazwy (partNames.chronicle)');
  return errors;
}

// The weeks of the year (weeks.json; the author, 10.11.2026): all 53 in
// their order, each number once, a stat effect of a known stat, no other
// effect with one, and every stat named in the effects' words.
function checkWeeks(data, { stats }) {
  const errors = [];
  uniqueIds(errors, 'weeks', data.weeks.weeks);
  for (const [index, week] of data.weeks.weeks.entries()) {
    if (week.number !== index + 1) errors.push(`weeks.json: ${week.id} powinien mieć numer ${index + 1}`);
    for (const effect of week.effects) {
      if ((effect.kind === 'stat') !== (effect.stat !== undefined)) errors.push(`weeks.json: ${week.id}: statystyka (stat) tylko przy rodzaju stat, i tam koniecznie`);
      else if (effect.stat !== undefined && !stats.has(effect.stat)) errors.push(`weeks.json: ${week.id} ma nieznaną statystykę "${effect.stat}"`);
    }
  }
  for (const stat of stats) if (!data.weeks.stats[stat]) errors.push(`weeks.json: stats nie ma statystyki "${stat}"`);
  for (const stat of Object.keys(data.weeks.stats)) if (!stats.has(stat)) errors.push(`weeks.json: stats ma nieznaną statystykę "${stat}"`);
  return errors;
}

// The Wyprawa Gildii (guilds.json, expedition; 621 A): the Gildia page has
// its tab, and every land has as many different creatures as the route has
// guardians (src/engine/guild-expedition.js picks them), its last stage
// giving the rare item.
function checkGuildExpedition(data) {
  const errors = [];
  const { guardians } = data.guilds.expedition;
  if (!data.guilds.tabs.some((tab) => tab.id === 'expedition')) errors.push('guilds.json: strona Gildii nie ma zakładki Wyprawy (expedition)');
  if (!guardians.at(-1)?.item) errors.push('guilds.json: ostatni strażnik Wyprawy powinien dawać przedmiot (item)');
  for (const region of data.regions) {
    const creatures = new Set(
      region.areas.flatMap((area) => [...area.encounters, ...(area.tough ?? [])].flatMap((encounter) => encounter.monsters).concat(area.elite ?? region.elite ?? [], area.champion ?? [])),
    );
    if (creatures.size < guardians.length) errors.push(`guilds.json: kraina ${region.id} ma ${creatures.size} stworów, a Wyprawa ${guardians.length} strażników`);
  }
  return errors;
}

// The Brama Wypraw's week of bosses (guilds.json, gate): each boss of the
// day takes its guild a little more than the one before, the usual damage
// and the steps of the rarities rise with the level, each kind of its
// bosses (`pool`) has creatures for two weeks in a row without the same one
// and may stand on a day beside another, each creature added to the elites
// lives somewhere, and each of `words` stands in for a text there is
// (withGateWords).
function checkGuildGate(data) {
  const errors = [];
  const { days, typical, items, fine, words, pool } = data.guilds.gate;
  const rising = (list) => list.every((one, index) => index === 0 || one > list[index - 1]);
  if (!rising(days.map((day) => day.attacks))) errors.push('guilds.json: gate.days ma rosnąć w attacks');
  if (!rising(typical.map(([level]) => level)) || !rising(typical.map(([, damage]) => damage))) errors.push('guilds.json: gate.typical ma rosnąć z poziomem');
  for (const [name, steps] of Object.entries({ 'items.day': items.day, 'items.week': items.week, fine })) {
    if (steps[0].fromLevel !== 1 || !rising(steps.map((step) => step.fromLevel))) errors.push(`guilds.json: gate.${name} ma iść od poziomu 1 w górę`);
  }
  const areas = data.regions.flatMap((region) => region.areas.map((area) => ({ ...area, elite: area.elite ?? region.elite })));
  const family = new Map(data.monsters.map((monster) => [monster.id, monster.family]));
  const elites = new Set(areas.map((area) => area.elite).filter(Boolean));
  const met = new Set(areas.flatMap((area) => [...area.encounters, ...(area.tough ?? [])].flatMap((one) => one.monsters)));
  if (pool.days.length !== days.length) errors.push(`guilds.json: gate.pool.days ma mieć ${days.length} rodzajów, po jednym na dzień, a ma ${pool.days.length}`);
  for (const id of pool.creatures) {
    if (!met.has(id)) errors.push(`guilds.json: gate.pool.creatures: ${id} nie żyje w żadnym miejscu`);
    if (elites.has(id)) errors.push(`guilds.json: gate.pool.creatures: ${id} jest już stworem elitarnym`);
  }
  for (const [name, kinds, ids, share] of [['days', pool.days, [...elites, ...pool.creatures], 1], ['week', pool.week, [...new Set(areas.map((area) => area.champion).filter(Boolean))], 0]]) {
    for (const kind of kinds) {
      const times = share * kinds.filter((other) => other.some((one) => kind.includes(one))).length || 1;
      const own = ids.filter((id) => kind.includes(family.get(id))).length;
      if (own < 2 * times) errors.push(`guilds.json: gate.pool.${name}: rodzaj ${kind.join(', ')} potrzebuje ${2 * times} stworów, a ma ${own}`);
      if (times > Math.ceil(kinds.length / 2)) errors.push(`guilds.json: gate.pool.${name}: rodzaj ${kind.join(', ')} musiałby stanąć dwa dni z rzędu`);
    }
  }
  // The boss of the week is of another kind than Saturday's and than the last
  // week's: whatever those are, a kind is left.
  if (new Set(pool.week.map((kind) => kind.join())).size < 3) errors.push('guilds.json: gate.pool.week potrzebuje co najmniej trzech rodzajów');
  for (const path of Object.keys(words)) {
    const text = path.split('.').reduce((value, key) => (Array.isArray(value) ? value.find((one, index) => String(index) === key || one?.id === key) : value?.[key]), data.guilds);
    if (typeof text !== 'string') errors.push(`guilds.json: gate.words zastępuje tekst, którego nie ma: ${path}`);
  }
  return errors;
}

// The Bohaterowie tygodnia, the Krainy pod sztandarem and the Kram Gildii
// (guilds.json heroes, lands, stall; 1198 A, 1200 A, 1202 A): each hero's
// badge, the Znak's and the banner's pictures (src/client/art/icons); the
// Kram's tab before the Wojna; each good of the Kram once, a weekly good
// with its limit and one bought once with what it gives: the title of an
// achievement (achievements.json) counted by the Kram, and a frame of the
// Sklep Systemu given by the Kram alone (cosmetics.json, event guild).
function checkGuildWeek(data) {
  const errors = [];
  const { heroes, stall, tabs } = data.guilds;
  for (const kind of heroes.kinds) {
    if (!existsSync(new URL(`art/icons/hero-${kind.id}.png`, CLIENT_DIR))) errors.push(`guilds.json: wyróżnienie ${kind.id} nie ma znaczka src/client/art/icons/hero-${kind.id}.png`);
  }
  for (const icon of ['guild-mark', 'land-banner']) {
    if (!existsSync(new URL(`art/icons/${icon}.png`, CLIENT_DIR))) errors.push(`guilds.json: brak obrazka src/client/art/icons/${icon}.png`);
  }
  const ids = tabs.map((tab) => tab.id);
  if (!ids.includes('stall') || (ids.includes('war') && ids.indexOf('stall') > ids.indexOf('war'))) errors.push('guilds.json: Kram (stall) powinien być zakładką strony Gildii przed Wojną');
  uniqueIds(errors, 'guilds (stall)', stall.goods);
  const achievements = new Map(data.achievements.groups.flatMap((group) => group.list).map((one) => [one.id, one]));
  const cosmetics = new Map(data.cosmetics.items.map((item) => [item.id, item]));
  for (const good of stall.goods) {
    const once = good.achievement !== undefined || good.cosmetic !== undefined;
    if (once === (good.weekly !== undefined)) errors.push(`guilds.json: towar Kramu ${good.id} ma albo limit tygodnia (weekly), albo to, co daje raz (achievement, cosmetic)`);
    if (good.achievement !== undefined && achievements.get(good.achievement)?.count !== 'bannerWarden') errors.push(`guilds.json: towar Kramu ${good.id} daje osiągnięcie "${good.achievement}", którego nie liczy Kram (count bannerWarden)`);
    if (good.cosmetic !== undefined && cosmetics.get(good.cosmetic)?.event !== 'guild') errors.push(`guilds.json: towar Kramu ${good.id} daje kosmetyk "${good.cosmetic}", którego nie daje tylko Kram (event guild)`);
  }
  return errors;
}

// The achievements (achievements.json): ids and titles of their own, and
// `profession`, a profession of professions.json, with professionLevel and
// only there (the smaller achievements of the Profesje, 20.11.2026).
function checkAchievements(data) {
  const errors = [];
  const list = data.achievements.groups.flatMap((group) => group.list);
  uniqueIds(errors, 'achievements', list);
  const titles = new Map();
  for (const one of list) {
    for (const title of new Set(one.title)) {
      if (titles.has(title)) errors.push(`achievements.json: tytuł „${title}” mają ${titles.get(title)} i ${one.id}`);
      titles.set(title, one.id);
    }
  }
  const professions = new Set(data.professions.professions.map((profession) => profession.id));
  for (const one of list) {
    if ((one.count === 'professionLevel') !== (one.profession !== undefined)) errors.push(`achievements.json: ${one.id}: profession ma być przy count professionLevel i tylko tam`);
    else if (one.profession !== undefined && !professions.has(one.profession)) errors.push(`achievements.json: ${one.id}: nieznana profesja ${one.profession}`);
  }
  return errors;
}

// The Siedziba Gildii (guilds.json, seat; 616 A): buildings of their own
// ids, each taking a known camp resource beside gold and with its picture
// (src/client/art/guild); the Gildia page has its tab.
function checkGuildSeat(data, { resources }) {
  const errors = [];
  const { buildings } = data.guilds.seat;
  uniqueIds(errors, 'guilds (seat)', buildings);
  for (const building of buildings) {
    if (!resources.has(building.resource)) errors.push(`guilds.json: budynek Siedziby ${building.id} bierze nieznany zasób "${building.resource}"`);
    if (!existsSync(new URL(`art/guild/${building.id}.png`, CLIENT_DIR))) errors.push(`guilds.json: budynek Siedziby ${building.id} nie ma obrazka src/client/art/guild/${building.id}.png`);
  }
  if (!data.guilds.tabs.some((tab) => tab.id === 'seat')) errors.push('guilds.json: strona Gildii nie ma zakładki Siedziby (seat)');
  return errors;
}

// Podbój (guilds.json, conquest; 1415–1428): the map's picture is there
// (src/client/art/conquest), each kind's guardian is a creature of
// monsters.json and its place lies on the 320 × 512 map, the parts and the
// scrolls of the loot are known ones, the rare bonus's steps go up, and the
// loot of a taking is a part of the hold's that opens a chest by itself
// (4032-A).
function checkGuildConquest(data) {
  const errors = [];
  const { art, holdHours, kinds, package: loot } = data.guilds.conquest;
  if (loot.taking >= holdHours) errors.push(`guilds.json: za zdobycie terytorium jest ${loot.taking} godzin łupu, a całe władanie ma ich ${holdHours}`);
  if (loot.least > loot.taking) errors.push(`guilds.json: łup za zdobycie (${loot.taking} godzin) nie otwiera skrzyni, która potrzebuje ${loot.least}`);
  if (!existsSync(new URL(`art/conquest/${art}.png`, CLIENT_DIR))) errors.push(`guilds.json: Podbój nie ma mapy src/client/art/conquest/${art}.png`);
  uniqueIds(errors, 'guilds (conquest)', kinds);
  const monsters = new Set(data.monsters.map((monster) => monster.id));
  for (const kind of kinds) {
    if (!monsters.has(kind.monster)) errors.push(`guilds.json: strażnik terytorium ${kind.id} "${kind.monster}" nie jest stworem z monsters.json`);
    const [left, top, right, bottom] = kind.area;
    if (!(left < right && top < bottom && right <= 320 && bottom <= 512)) errors.push(`guilds.json: miejsce terytorium ${kind.id} leży poza mapą 320 × 512: ${kind.area.join(', ')}`);
  }
  const parts = new Set(data.materials.parts.map((part) => part.id));
  for (const id of Object.keys(loot.parts.weights)) if (!parts.has(id)) errors.push(`guilds.json: łup Kuźni Runicznej ma nieznaną część "${id}"`);
  const scrolls = new Set([data.professions.workshop.scroll.id, data.professions.workshop.steadyScroll.id]);
  for (const id of [loot.scroll.id, loot.bonus.item]) if (!scrolls.has(id)) errors.push(`guilds.json: łup Obelisku Systemu ma nieznany zwój "${id}"`);
  for (const [index, step] of loot.bonus.rare.entries()) {
    if (index > 0 && step.fromLevel <= loot.bonus.rare[index - 1].fromLevel) errors.push('guilds.json: progi premii Podboju (bonus.rare) powinny iść w górę');
  }
  return errors;
}

// The Gildia as a board (guilds.json board, laboratory, siege, fameChest;
// 1348 A, 1349 A, 1354, 1376–1382, 1385 A): the court's picture and each
// place's (src/client/art/guild-board, the Kącina's in guild/), places of
// their own ids holding every tab of the page, the Oblężenie and the Kącina
// once each; the Laboratorium's technologies of their own ids, each with
// its icon (src/client/art/laboratory, 1387.2), one for each of the
// Siedziba's buildings, which takes over its rules, and the new ones with
// rules of their own, of known resources, its costs the Siedziba's up to
// the Siedziba's top (so the buildings keep their levels); the siege's rings made of its
// sections, each section in one ring, the machines on known sections and of
// known resources; the Skrzynia Sławy's tiers of known rarities, each
// needing more Sława than the one before.
// The bonuses a technology of the Laboratorium can give (guild-laboratory.js).
const TECHNOLOGY_BONUSES = new Set(['xp', 'gold', 'anvil', 'rarity', 'work', 'camp', 'class-xp', 'members']);

function checkGuildBoard(data, { resources, rarities }) {
  const errors = [];
  const { board, laboratory, siege, fameChest, tabs, seat, shrine } = data.guilds;
  if (!existsSync(new URL(`art/guild-board/${board.art}.png`, CLIENT_DIR))) errors.push(`guilds.json: plansza Gildii nie ma obrazka grodu src/client/art/guild-board/${board.art}.png`);
  uniqueIds(errors, 'guilds (board)', board.places);
  for (const place of board.places) {
    const folder = place.art === shrine.id ? 'guild' : 'guild-board';
    if (!existsSync(new URL(`art/${folder}/${place.art}.png`, CLIENT_DIR))) errors.push(`guilds.json: miejsce ${place.id} planszy Gildii nie ma obrazka src/client/art/${folder}/${place.art}.png`);
  }
  const parts = board.places.flatMap((place) => place.parts);
  for (const part of [...tabs.map((tab) => tab.id), 'siege', 'shrine']) {
    const count = parts.filter((one) => one === part).length;
    if (count !== 1) errors.push(`guilds.json: część "${part}" strony Gildii jest w ${count} miejscach planszy, a powinna w jednym`);
  }
  uniqueIds(errors, 'guilds (laboratory)', laboratory.technologies);
  const buildings = new Set(seat.buildings.map((building) => building.id));
  for (const technology of laboratory.technologies) {
    const where = `guilds.json: technologia Laboratorium ${technology.id}`;
    if (buildings.has(technology.id) && technology.resource) errors.push(`${where} przejmuje zasady budynku Siedziby, więc nie ma własnych (resource, bonus, perLevel, effect)`);
    if (!buildings.has(technology.id) && !technology.resource) errors.push(`${where} nie ma budynku Siedziby o tym id ani własnych zasad (resource, bonus, perLevel, effect)`);
    if (technology.resource && !resources.has(technology.resource)) errors.push(`${where} bierze nieznany zasób "${technology.resource}"`);
    if (technology.bonus && !TECHNOLOGY_BONUSES.has(technology.bonus)) errors.push(`${where} ma nieznaną premię "${technology.bonus}"`);
    // Its own top level (the Werbunek's), and the levels of the others it
    // costs as from costFrom: within the Laboratorium's.
    const top = technology.maxLevel ?? laboratory.maxLevel;
    if (!Number.isInteger(top) || top < 1 || top > laboratory.maxLevel) errors.push(`${where} ma maxLevel ${top}, a powinna od 1 do ${laboratory.maxLevel}`);
    const from = technology.costFrom ?? 1;
    if (!Number.isInteger(from) || from < 1 || from + top - 1 > laboratory.maxLevel) errors.push(`${where} kosztuje od ${from}. poziomu, a jej ${top} poziomów wyszłoby poza ${laboratory.maxLevel}.`);
    // Places in the guild: whole ones.
    if (technology.bonus === 'members' && (!Number.isInteger(technology.perLevel) || technology.perLevel < 1)) errors.push(`${where} daje miejsca w gildii, więc perLevel to cała liczba od 1`);
    if (!existsSync(new URL(`art/laboratory/${technology.art}.png`, CLIENT_DIR))) errors.push(`${where} nie ma ikony src/client/art/laboratory/${technology.art}.png`);
  }
  for (const id of buildings) if (!laboratory.technologies.some((technology) => technology.id === id)) errors.push(`guilds.json: budynek Siedziby ${id} nie ma technologii w Laboratorium, więc jego poziomy by przepadły`);
  if (laboratory.boostFrom > laboratory.maxLevel) errors.push(`guilds.json: Laboratorium ma ${laboratory.maxLevel} poziomów, a droższe zaczynają się od ${laboratory.boostFrom}.`);
  // The technologies keep the buildings' levels from the same donations
  // only while their costs to the Siedziba's top are the Siedziba's.
  if (laboratory.boostFrom <= seat.maxLevel) errors.push(`guilds.json: Laboratorium drożeje od ${laboratory.boostFrom}. poziomu, a Siedziba ma ${seat.maxLevel}, więc budynki straciłyby poziomy`);
  if (laboratory.maxLevel < seat.maxLevel) errors.push(`guilds.json: Laboratorium ma mniej poziomów (${laboratory.maxLevel}) niż Siedziba (${seat.maxLevel})`);
  // A tier's item: the champion's (its weights) or at least a rarity.
  for (const tier of fameChest.tiers) if (tier.item && tier.item !== 'champion' && !rarities.has(tier.item)) errors.push(`guilds.json: próg ${tier.id} Skrzyni Sławy ma przedmiot nieznanej rzadkości "${tier.item}"`);
  const sections = uniqueIds(errors, 'guilds (siege)', siege.sections);
  uniqueIds(errors, 'guilds (siege rings)', siege.rings);
  const ringed = siege.rings.flatMap((ring) => ring.sections);
  for (const id of sections) if (ringed.filter((one) => one === id).length !== 1) errors.push(`guilds.json: odcinek oblężenia ${id} powinien być w jednym pierścieniu`);
  for (const id of ringed) if (!sections.has(id)) errors.push(`guilds.json: pierścień oblężenia ma nieznany odcinek "${id}"`);
  uniqueIds(errors, 'guilds (siege ways)', [...siege.ways.attack, ...siege.ways.defend, ...siege.ways.both]);
  uniqueIds(errors, 'guilds (siege machines)', [...siege.machines.attack, ...siege.machines.defend]);
  for (const [side, machines] of Object.entries(siege.machines)) {
    const ways = new Set(siege.ways[side].map((way) => way.id));
    for (const machine of machines) for (const id of machine.ways ?? []) if (!ways.has(id)) errors.push(`guilds.json: machina ${machine.id} wzmacnia sposób "${id}", którego ta strona nie ma`);
  }
  for (const machine of [...siege.machines.attack, ...siege.machines.defend]) {
    for (const id of machine.sections) if (!sections.has(id)) errors.push(`guilds.json: machina ${machine.id} stoi na nieznanym odcinku "${id}"`);
    for (const id of Object.keys(machine.cost)) if (!resources.has(id)) errors.push(`guilds.json: machina ${machine.id} bierze nieznany zasób "${id}"`);
  }
  uniqueIds(errors, 'guilds (fameChest)', fameChest.tiers);
  for (const [index, tier] of fameChest.tiers.entries()) {
    if (index > 0 && tier.fame <= fameChest.tiers[index - 1].fame) errors.push(`guilds.json: próg ${tier.id} Skrzyni Sławy powinien wymagać więcej Sławy niż poprzedni`);
    for (const material of tier.materials) if (!rarities.has(material.rarity)) errors.push(`guilds.json: próg ${tier.id} Skrzyni Sławy ma nieznaną rzadkość "${material.rarity}"`);
  }
  for (const id of [fameChest.lowLevel.rarity, fameChest.lowLevel.item]) if (!rarities.has(id)) errors.push(`guilds.json: Skrzynia Sławy poniżej ${fameChest.lowLevel.below}. poziomu ma nieznaną rzadkość "${id}"`);
  return errors;
}

// The Oblężenie Grodu's rules (guilds.json siege; src/engine/guild-siege.js):
// the parts of the week on days of their own, in order and none on two;
// each way of attack beating one defence and stopped by another, so that
// each defence is beaten by one way and stops one (1391), and one defence
// that mends; a ring's Sława for every ring; the last ring, decided by the
// champions' duels, of one section; the texts' week phrases for every
// part of the week.
function checkGuildSiege(data) {
  const errors = [];
  const { siege } = data.guilds;
  const days = siege.phases.flat();
  if (new Set(days).size !== days.length) errors.push('guilds.json: części tygodnia oblężeń (phases) mają wspólne dni');
  for (const [index, phase] of siege.phases.entries()) {
    if (phase.some((day, at) => at > 0 && day !== phase[at - 1] + 1)) errors.push(`guilds.json: część ${index + 1} tygodnia oblężeń ma dni nie po kolei`);
    if (index > 0 && phase[0] <= siege.phases[index - 1].at(-1)) errors.push(`guilds.json: część ${index + 1} tygodnia oblężeń zaczyna się przed końcem poprzedniej`);
  }
  const defences = siege.ways.defend.map((way) => way.id);
  for (const way of siege.ways.attack) {
    for (const key of ['beats', 'stoppedBy']) if (!defences.includes(way[key])) errors.push(`guilds.json: sposób ataku ${way.id} nie ma obrony ${key} wśród ways.defend ("${way[key]}")`);
    if (way.beats === way.stoppedBy) errors.push(`guilds.json: sposób ataku ${way.id} bije tę samą obronę, z którą przegrywa`);
  }
  for (const id of defences) {
    if (siege.ways.attack.filter((way) => way.beats === id).length !== 1) errors.push(`guilds.json: obronę ${id} powinien bić dokładnie jeden sposób ataku`);
    if (siege.ways.attack.filter((way) => way.stoppedBy === id).length !== 1) errors.push(`guilds.json: obrona ${id} powinna zatrzymywać dokładnie jeden sposób ataku`);
  }
  for (const way of [...siege.ways.defend, ...siege.ways.both]) if (way.beats || way.stoppedBy) errors.push(`guilds.json: tylko sposoby ataku biją obrony (${way.id})`);
  if (siege.ways.defend.filter((way) => way.mends).length !== 1) errors.push('guilds.json: dokładnie jeden sposób obrony powinien łatać odcinek (mends)');
  if (siege.ways.attack.some((way) => way.mends) || siege.ways.both.some((way) => way.mends)) errors.push('guilds.json: łata (mends) tylko sposób obrony');
  if (siege.rewards.fame.length !== siege.rings.length) errors.push(`guilds.json: Sława oblężenia (rewards.fame) powinna mieć ${siege.rings.length} liczb, po jednej na pierścień`);
  if (siege.rings.length < 2 || siege.rings.at(-1).sections.length !== 1) errors.push('guilds.json: ostatni pierścień grodu (pojedynki czempionów) powinien mieć jeden odcinek, a przed nim choć jeden inny pierścień');
  for (const key of ['phaseDays', 'phaseStarts']) if (siege.texts[key]?.length !== siege.phases.length) errors.push(`guilds.json: siege.texts.${key} powinno mieć słowa dla każdej części tygodnia (${siege.phases.length})`);
  return errors;
}

// The classes of the day, the rally and the podcięcia at the Bestia and the
// strażnicy (guilds.json classDay, rally, undercut; 1197, 1199 A, 1203):
// the weekly schedule names known base classes, gives every class some day
// and each about as many (at most one day apart), and the icons of the
// rally and of the two attacks are there (src/client/art/icons).
function checkGuildStrike(data) {
  const errors = [];
  const classes = new Set(data.classes.map((cls) => cls.id));
  const days = new Map([...classes].map((id) => [id, 0]));
  for (const [index, pair] of data.guilds.classDay.schedule.entries()) {
    for (const id of pair) {
      if (!classes.has(id)) errors.push(`guilds.json: klasa dnia ${index + 1}. dnia tygodnia "${id}" nie jest klasą z classes.json`);
      else days.set(id, days.get(id) + 1);
    }
  }
  const counts = [...days.values()];
  if (counts.some((count) => count === 0)) errors.push(`guilds.json: nie każda klasa ma swój dzień klasy dnia (${[...days].map(([id, count]) => `${id}: ${count}`).join(', ')})`);
  if (Math.max(...counts) - Math.min(...counts) > 1) errors.push(`guilds.json: klasy dnia mają nierówno dni (${[...days].map(([id, count]) => `${id}: ${count}`).join(', ')})`);
  for (const id of ['rally-horn', 'beast-strike', 'beast-undercut']) {
    if (!existsSync(new URL(`art/icons/${id}.png`, CLIENT_DIR))) errors.push(`guilds.json: brak ikony src/client/art/icons/${id}.png`);
  }
  return errors;
}

// The Kącina (guilds.json, shrine; 1201 A): its picture beside the
// Siedziba's buildings, an id of its own among them; gods of their own ids,
// each with its bust (src/client/art/guild/gods), effects of a known stat,
// and a domain of the Próby's kinds big enough for its share of the board
// (each kind in every size, no pair twice) with as many pairs left outside
// it for the rest; no more gods offered a week than there are.
function checkGuildShrine(data, { stats }) {
  const errors = [];
  const { shrine, seat, trials } = data.guilds;
  if (seat.buildings.some((building) => building.id === shrine.id)) errors.push(`guilds.json: Kącina ma id budynku Siedziby "${shrine.id}"`);
  if (!existsSync(new URL(`art/guild/${shrine.id}.png`, CLIENT_DIR))) errors.push(`guilds.json: Kącina nie ma obrazka src/client/art/guild/${shrine.id}.png`);
  uniqueIds(errors, 'guilds (shrine)', shrine.gods);
  if (shrine.offer > shrine.gods.length) errors.push(`guilds.json: Kącina daje do wyboru ${shrine.offer} bogów, a ma ich ${shrine.gods.length}`);
  const kinds = new Set(trials.kinds.map((kind) => kind.id));
  const half = Math.round(trials.board * shrine.domainShare);
  for (const god of shrine.gods) {
    if (!existsSync(new URL(`art/guild/gods/${god.id}.png`, CLIENT_DIR))) errors.push(`guilds.json: bóg ${god.id} nie ma obrazka src/client/art/guild/gods/${god.id}.png`);
    for (const effect of god.effects) {
      if (effect.kind === 'stat' && !stats.has(effect.stat)) errors.push(`guilds.json: bóg ${god.id} wzmacnia nieznaną statystykę "${effect.stat}"`);
      if (effect.kind !== 'stat' && effect.stat) errors.push(`guilds.json: bóg ${god.id}: statystyka tylko przy rodzaju stat`);
      if (!data.weeks.kinds[effect.kind]) errors.push(`guilds.json: bóg ${god.id} daje premię rodzaju "${effect.kind}", którego nie ma w weeks.json`);
    }
    for (const kind of god.domain) if (!kinds.has(kind)) errors.push(`guilds.json: dziedzina boga ${god.id} ma nieznany rodzaj próby "${kind}"`);
    const inside = god.domain.filter((kind) => kinds.has(kind)).length * trials.sizes.length;
    const outside = (kinds.size - god.domain.filter((kind) => kinds.has(kind)).length) * trials.sizes.length;
    if (inside < half) errors.push(`guilds.json: dziedzina boga ${god.id} daje ${inside} prób, a tablica potrzebuje z niej ${half}`);
    if (outside < trials.board - half) errors.push(`guilds.json: poza dziedziną boga ${god.id} jest ${outside} prób, a tablica potrzebuje ${trials.board - half}`);
  }
  return errors;
}

// The bet with the Czart in the Kącina (guilds.json, bet; src/engine/guild-bet.js):
// enough deeds for the three of a week to be none of the week before, and for each to
// come at every level in its turn; each contract with its picture, a greater part than
// the easier one's, and, where it is not easy, a catch to draw; no catch that leaves less
// of a deed than one signer's part within the three days (on the Arena a day gives at
// most as many wins as both Arenas have fights, and no day more than its hours; the rest
// has no end to it), nor a toll of one piece, as its words tell of a few; and the numbers
// the rules tell as an example true.
export function checkGuildBet(data) {
  const errors = [];
  const wrong = (text) => errors.push(`guilds.json: Zakład z Czartem: ${text}`);
  const { bet } = data.guilds;
  const ids = uniqueIds(errors, 'guilds (bet.deeds)', bet.deeds);
  uniqueIds(errors, 'guilds (bet.catches)', bet.catches);
  const levels = bet.levels.map(({ id }) => id);
  if (levels.join() !== 'easy,medium,hard') wrong(`poziomy mają być od najłatwiejszego, a są: ${levels.join(', ')}`);
  for (const key of ['bonus', 'fame']) if (bet.levels.some((level, index) => index > 0 && level[key] <= bet.levels[index - 1][key])) wrong(`trudniejszy poziom ma dawać więcej (${key})`);
  if (ids.size < 2 * levels.length || ids.size % levels.length === 0) wrong(`${ids.size} rodzajów to za mało albo wielokrotność ${levels.length}: zakłady powtórzyłyby się co tydzień albo zawsze na tym samym poziomie`);
  if (bet.least !== 3) wrong('słowa mówią o co najmniej trzech osobach (voidLine), a least jest inne');
  for (const { id, onlyFor = [], notFor = [], levels: at, text, own = {} } of bet.catches) {
    for (const deed of [...onlyFor, ...notFor, ...Object.keys(own)]) if (!ids.has(deed)) wrong(`haczyk ${id} mówi o nieznanym rodzaju zakładu "${deed}"`);
    for (const [level, said] of Object.entries(at)) if (!text && !said.text) wrong(`haczyk ${id} nie ma słów na poziomie ${level}`);
  }
  const evening = bet.catches.find(({ id }) => id === 'evening');
  if (evening && [evening.text, ...Object.values(evening.own ?? {})].some((text) => !text.includes(`${evening.from}:00`))) wrong(`haczyk evening liczy od ${evening.from}:00, a mówi co innego`);
  const { arena } = data.settlement;
  const perDay = { arena: arena.fightsPerDay + arena.teams.fightsPerDay, hours: 24 * 60 };
  const NO_END = 1e9;
  for (const deed of bet.deeds) {
    const contracts = levels.map((level) => betContract(`${deed.id}-${level}`, data));
    for (const [index, contract] of contracts.entries()) {
      const size = pngSize(`art/${contract.art}.png`);
      if (!size) wrong(`${contract.name} nie ma obrazka src/client/art/${contract.art}.png`);
      else if (size.width !== contract.size || size.height !== contract.size) wrong(`obrazek ${contract.art} ma ${size.width} × ${size.height} px, a w danych jest ${contract.size}`);
      if (index > 0 && contract.part <= contracts[index - 1].part) wrong(`${contract.name}: trudniejszy zakład ma mieć większą część na osobę`);
      const catches = betCatches(contract, data);
      if ((catches.length > 0) !== (contract.level !== 'easy')) wrong(`${contract.name}: haczyk mają mieć wszystkie zakłady oprócz łatwych`);
      for (const id of catches) {
        if (!betWithinReach(contract, id, perDay[deed.id] ?? NO_END, data)) wrong(`${contract.name} z haczykiem ${id}: jedna osoba nie zdąży zrobić swojej części`);
        if (id === 'toll' && betTerms(contract, 1, id, data).toll < 2 * (deed.unit ?? 1)) wrong(`${contract.name}: haczyk toll zabiera mniej niż dwie sztuki, a mówi o kilku pierwszych`);
      }
    }
  }
  const example = betContract('creatures-easy', data)?.part;
  const said = bet.rules.map(({ text }) => text).join(' ');
  for (const number of [example, 13 * example]) if (!said.includes(` ${number} `)) wrong(`przykład w zasadach ma mówić o ${number} stworach (łatwy zakład, trzynaście osób)`);
  return errors;
}

// The events at the end of an exploration: their foes apart from the
// creatures (no Bestiariusz), each fight with foes, and options unique.
function checkEvents(data, { monsters, rarities }) {
  const errors = [];
  const { events } = data;
  const foes = uniqueIds(errors, 'events', events.foes);
  for (const id of foes) if (monsters.has(id)) errors.push(`events.json: przeciwnik ${id} ma id stwora z monsters.json`);
  const herbs = new Set(data.professions.herbs.map((herb) => herb.id));
  const classes = new Set(data.classes.map((cls) => cls.id));
  const brotherhoods = new Set(data.settlement.brotherhoods.map((brotherhood) => brotherhood.id));
  const residents = new Set(data.settlement.residents.map((resident) => resident.id));
  uniqueIds(errors, 'events', events.list);
  // The relation with residents of the Osada (818.3) and a companion's
  // errand (817.7) an outcome or a won fight brings: residents of the Osada
  // in an event of the Osada, and the errand only in a companion's.
  const checkTies = (where, gives, event) => {
    for (const id of Object.keys(gives?.relation ?? {})) if (!residents.has(id)) errors.push(`events.json: ${where} ma nieznanego mieszkańca "${id}"`);
    if (gives?.relation && !event.settlement) errors.push(`events.json: ${where} daje relację z mieszkańcem, a zdarzenie nie ma settlement`);
    if (gives?.companion && !event.companion) errors.push(`events.json: ${where} rozstrzyga sprawę towarzysza, a zdarzenie nie jest sprawą towarzysza`);
  };
  const checkRarities = (where, weights) => {
    for (const id of Object.keys(weights ?? {})) if (!rarities.has(id)) errors.push(`events.json: ${where} ma nieznaną rzadkość "${id}"`);
  };
  // An outcome of an option (`option`) of an event (`event`); `priced` when
  // an option of its path has a price.
  const checkOutcome = (where, outcome, { event, option, priced = Boolean(option?.goldPerLevel), inherits = false }) => {
    const fighting =
      outcome.foes || outcome.ambush || outcome.speedBonus || outcome.itemChance !== undefined || outcome.start || outcome.win;
    const rewarding =
      outcome.gold !== undefined ||
      outcome.itemRarities ||
      outcome.herbs ||
      outcome.buff ||
      outcome.points ||
      outcome.herbsKnown ||
      outcome.xpFoes ||
      outcome.reputation ||
      outcome.rumor ||
      outcome.relation ||
      outcome.companion ||
      outcome.stakeBack;
    const losing = outcome.goldShare !== undefined || outcome.goldCapPerLevel !== undefined || outcome.resourcesShare !== undefined;
    if (outcome.kind === 'fight') {
      if (!outcome.foes) errors.push(`events.json: ${where} ma walkę bez przeciwników`);
      // People of the events, or creatures of monsters.json (the Błędnica).
      for (const id of outcome.foes ?? []) if (!foes.has(id) && !monsters.has(id)) errors.push(`events.json: ${where} ma nieznanego przeciwnika "${id}"`);
      if (!outcome.start?.includes('{enemies}')) errors.push(`events.json: ${where} potrzebuje zdania start z {enemies}`);
      checkRarities(where, outcome.win?.itemRarities);
      if (outcome.win?.itemRarities && !outcome.win.text?.includes('{item}')) errors.push(`events.json: ${where} potrzebuje zdania win.text z {item}`);
      if ((outcome.win?.relation || outcome.win?.companion) && !outcome.win.text) errors.push(`events.json: ${where} potrzebuje zdania win.text o relacji`);
      checkTies(where, outcome.win, event);
      // A companion's errand fought: settled whatever the fight's end (817.7),
      // so one not won names the errand too, with a sentence about it.
      if (outcome.win?.companion && !outcome.lose?.companion?.errand) errors.push(`events.json: ${where} potrzebuje lose.companion.errand: sprawa zamyka się też po przegranej`);
      if (outcome.lose?.companion?.relation !== undefined) errors.push(`events.json: ${where} nie daje relacji po przegranej (lose.companion.relation)`);
      if (outcome.lose && !outcome.lose.text) errors.push(`events.json: ${where} potrzebuje zdania lose.text`);
      checkTies(where, outcome.lose, event);
    } else if (fighting) {
      errors.push(`events.json: ${where} ma ustawienia walki bez walki`);
    }
    if (outcome.kind === 'reward') {
      if (!rewarding) errors.push(`events.json: ${where} ma nagrodę bez złota, przedmiotu, ziół, wzmocnienia, punktów, XP, reputacji i plotki`);
      if (outcome.gold !== undefined && !outcome.text.includes('{gold}')) errors.push(`events.json: ${where} potrzebuje {gold} w tekście`);
      if (outcome.itemRarities && !outcome.text.includes('{item}')) errors.push(`events.json: ${where} potrzebuje {item} w tekście`);
      // A strengthening or a curse says for how many fights.
      if (outcome.buff && !outcome.text.includes(fightsText(outcome.buff.fights, data.professions))) errors.push(`events.json: ${where} ma podać w tekście „${fightsText(outcome.buff.fights, data.professions)}”`);
      checkRarities(where, outcome.itemRarities);
      for (const id of Object.keys(outcome.herbs ?? {})) if (!herbs.has(id)) errors.push(`events.json: ${where} ma nieznane zioło "${id}"`);
      if (outcome.herbsKnown && !outcome.text.includes('{herbs}')) errors.push(`events.json: ${where} potrzebuje {herbs} w tekście`);
      if (outcome.herbsKnown && !outcome.herbsKnown.goldText.includes('{gold}')) errors.push(`events.json: ${where} potrzebuje {gold} w herbsKnown.goldText`);
      for (const id of outcome.xpFoes ?? []) if (!foes.has(id) && !monsters.has(id)) errors.push(`events.json: ${where} ma nieznanego przeciwnika "${id}" w xpFoes`);
      if (outcome.xpFoes && !outcome.text.includes('{xp}')) errors.push(`events.json: ${where} potrzebuje {xp} w tekście`);
      for (const id of Object.keys(outcome.reputation ?? {})) if (!brotherhoods.has(id)) errors.push(`events.json: ${where} ma nieznane bractwo "${id}"`);
      if (outcome.reputation && !event.settlement) errors.push(`events.json: ${where} daje reputację Osady, a zdarzenie nie ma settlement`);
      if (outcome.rumor && !(outcome.text.includes('{area}') && outcome.noRumorText)) errors.push(`events.json: ${where} potrzebuje plotki z {area} w tekście i zdania noRumorText`);
      // A stake won back is the option's price times stakeBack, told as {gold}.
      if (outcome.stakeBack && !priced) errors.push(`events.json: ${where} zwraca stawkę opcji, która nie ma ceny`);
      if (outcome.stakeBack && !outcome.text.includes('{gold}')) errors.push(`events.json: ${where} potrzebuje {gold} w tekście`);
      checkTies(where, outcome, event);
    } else if (rewarding) {
      errors.push(`events.json: ${where} ma nagrodę bez kind reward`);
    }
    if (outcome.kind === 'loss') {
      if (outcome.goldShare === undefined && outcome.resourcesShare === undefined) errors.push(`events.json: ${where} ma stratę bez goldShare i resourcesShare`);
      if (outcome.goldShare !== undefined && !outcome.lossText?.includes('{gold}')) errors.push(`events.json: ${where} potrzebuje zdania lossText z {gold}`);
      if (outcome.resourcesShare !== undefined && !outcome.lossText?.includes('{resources}')) errors.push(`events.json: ${where} potrzebuje zdania lossText z {resources}`);
    } else if (losing) {
      errors.push(`events.json: ${where} ma stratę z sakiewki albo zasobów bez kind loss`);
    }
    if (outcome.kind === 'faint') {
      if (!outcome.goldLoss) errors.push(`events.json: ${where} ma omdlenie bez goldLoss`);
      if (!outcome.lossText?.includes('{gold}')) errors.push(`events.json: ${where} potrzebuje zdania lossText z {gold}`);
    } else if (outcome.goldLoss !== undefined || (outcome.lossText !== undefined && outcome.kind !== 'loss')) {
      errors.push(`events.json: ${where} ma stratę złota bez kind faint`);
    }
    // A further choice: its own options, each with an outcome, or only its
    // words in a case, which keeps the option's options (`inherits`).
    if (outcome.kind === 'choice') {
      if (outcome.options) {
        uniqueIds(errors, `events (${where})`, outcome.options);
        for (const next of outcome.options) {
          for (const id of next.classes ?? []) if (!classes.has(id)) errors.push(`events.json: ${where}/${next.id} ma nieznaną klasę "${id}"`);
          if (next.outcome) checkOutcomes(`${where}/${next.id}`, next.outcome, { event, option: next, priced: priced || Boolean(next.goldPerLevel) });
        }
      } else if (!inherits) {
        errors.push(`events.json: ${where} ma dalszy wybór bez opcji`);
      }
    } else if (outcome.options) {
      errors.push(`events.json: ${where} ma opcje bez kind choice`);
    }
    // The price: told only where an option of the path has one.
    if (!priced && (outcome.free || outcome.text.includes('{cost}'))) errors.push(`events.json: ${where} mówi o cenie opcji, która jej nie ma`);
  };
  // An outcome or a list of them, each drawn by its weight. An outcome of a
  // list that "Testuj zdarzenia" can choose has both an id and a name, and
  // the live game, which leaves the drafts out, needs one to draw.
  const checkOutcomes = (where, outcomes, context) => {
    if (!Array.isArray(outcomes)) return checkOutcome(where, outcomes, context);
    outcomes.forEach((outcome, index) => {
      if (outcome.weight === undefined) errors.push(`events.json: ${where} [${index}] na liście skutków potrzebuje wagi`);
      if ((outcome.id === undefined) !== (outcome.name === undefined)) errors.push(`events.json: ${where} [${index}] potrzebuje i id, i name albo żadnego z nich`);
      checkOutcome(`${where} [${index}]`, outcome, context);
    });
    uniqueIds(errors, `events (${where})`, outcomes.filter((outcome) => outcome.id));
    if (outcomes.every((outcome) => outcome.draft)) errors.push(`events.json: ${where} ma same szkice, więc w grze nie byłoby czego losować`);
  };
  // An event limited to inner regions comes only where the creatures it
  // fights live (the author: the wounded woman only where the Błędnica is).
  const living = new Map();
  for (const region of data.regions) {
    for (const area of region.areas) {
      const ids = new Set(area.encounters.flatMap((encounter) => encounter.monsters));
      for (const id of [area.elite ?? region.elite, area.champion ?? region.champion]) if (id) ids.add(id);
      living.set(area.id, ids);
    }
  }
  // Every outcome, further choices' too.
  const deep = (found) =>
    [found]
      .flat()
      .filter(Boolean)
      .flatMap((outcome) => [outcome, ...(outcome.kind === 'choice' ? (outcome.options ?? []).flatMap((next) => deep(next.outcome)) : [])]);
  const outcomesOf = (event) => [...event.options.flatMap((option) => deep(option.outcome)), ...(event.cases ?? []).flatMap((eventCase) => Object.values(eventCase.outcomes).flatMap(deep))];
  for (const event of events.list) {
    // An event met first in one case comes in it once, then in the others.
    if (event.firstCase && !(event.cases ?? []).some((one) => one.id === event.firstCase)) errors.push(`events.json: ${event.id} ma nieznany przypadek pierwszego spotkania "${event.firstCase}"`);
    if (event.firstCase && (event.cases ?? []).length < 2) errors.push(`events.json: ${event.id} ma przypadek pierwszego spotkania i żadnego innego`);
    // A companion's errand: one case for each companion's story, in order.
    if (event.companion && (event.cases ?? []).length !== data.settlement.companions.stories.length) {
      errors.push(`events.json: ${event.id} potrzebuje po jednym przypadku na każdą historię towarzysza (${data.settlement.companions.stories.length})`);
    }
    if (event.companion && (data.settlement.companions.talks.memories ?? []).length !== data.settlement.companions.stories.length) {
      errors.push(`settlement.json: companions.talks.memories potrzebuje po jednym zdaniu na każdą historię towarzysza`);
    }
    // A brotherhood's event (#366, 1810 A) comes once and stays in the
    // Księga Bractw with the choice made and what it gave (brotherhoods.js),
    // so it has no cases or drawn outcomes, only rewards or nothing, and it
    // gives the reputation of its own brotherhood alone, and that for at
    // least one choice (a choice never takes reputation away).
    if (event.brotherhood) {
      const at = `events.json: ${event.id} (zdarzenie Bractwa)`;
      if (!event.settlement) errors.push(`${at} musi mieć settlement: true`);
      if (event.cases || event.firstCase || event.companion) errors.push(`${at} nie może mieć przypadków ani sprawy towarzysza`);
      for (const option of event.options) {
        const outcome = option.outcome;
        if (!outcome || Array.isArray(outcome) || !['reward', 'none'].includes(outcome.kind)) errors.push(`${at}: opcja ${option.id} musi mieć jeden skutek reward albo none`);
        for (const id of Object.keys(outcome?.reputation ?? {})) if (id !== event.brotherhood) errors.push(`${at}: opcja ${option.id} daje reputację innego bractwa (${id})`);
      }
      if (!event.options.some((option) => option.outcome?.reputation?.[event.brotherhood] > 0)) errors.push(`${at}: żadna opcja nie daje reputacji jego bractwa`);
    }
    for (const id of event.exceptAreas ?? []) {
      if (!living.has(id)) errors.push(`events.json: ${event.id} ma nieznany region wewnętrzny "${id}" w exceptAreas`);
    }
    for (const id of event.areas ?? []) {
      if (!living.has(id)) {
        errors.push(`events.json: ${event.id} ma nieznany region wewnętrzny "${id}"`);
        continue;
      }
      for (const foe of new Set(outcomesOf(event).flatMap((outcome) => outcome.foes ?? []))) {
        if (monsters.has(foe) && !living.get(id).has(foe)) errors.push(`events.json: ${event.id} przychodzi w ${id}, a tam nie żyje ${foe}`);
      }
    }
    uniqueIds(errors, `events (${event.id})`, event.options);
    uniqueIds(errors, `events (${event.id}, przypadki)`, event.cases ?? []);
    for (const option of event.options) {
      for (const id of option.classes ?? []) if (!classes.has(id)) errors.push(`events.json: ${event.id}/${option.id} ma nieznaną klasę "${id}"`);
      if (option.outcome) checkOutcomes(`${event.id}/${option.id}`, option.outcome, { event, option });
    }
    // Every option, further choices' too, has an outcome in every case: its
    // own or the case's, named by its path ("lead/look").
    for (const eventCase of event.cases ?? [{ id: null, outcomes: {} }]) {
      const paths = new Set();
      const walk = (list, prefix, priced) => {
        for (const option of list) {
          const path = [...prefix, option.id];
          const key = path.join('/');
          paths.add(key);
          const own = option.outcome;
          const found = eventCase.outcomes[key];
          const cost = priced || Boolean(option.goldPerLevel);
          if (!found && !own) errors.push(`events.json: ${event.id}/${key} nie ma skutku${eventCase.id ? ` w przypadku ${eventCase.id}` : ''}`);
          if (found) checkOutcomes(`${event.id}/${eventCase.id}/${key}`, found, { event, option, priced: cost, inherits: !Array.isArray(own) && own?.kind === 'choice' });
          // Further on in this case: its own choice's options, or the option's.
          for (const choice of [found ?? own].flat().filter((one) => one?.kind === 'choice')) {
            const next = choice.options ?? (!Array.isArray(own) && own?.kind === 'choice' ? own.options : null);
            if (next) walk(next, path, cost);
          }
        }
      };
      walk(event.options, [], false);
      for (const key of Object.keys(eventCase.outcomes)) if (!paths.has(key)) errors.push(`events.json: ${event.id}/${eventCase.id} ma skutek nieznanej opcji "${key}"`);
    }
  }
  return errors;
}

// The party events (party-events.json, src/engine/party-events.js): unique
// ids, an `auto` option that names an option nobody is kept from (no
// leader's potion), outcomes of a kind with what it needs, foes and
// brotherhoods that exist, and each reward's value named in its text, as
// the events' checks do.
function checkPartyEvents(data, { monsters }) {
  const errors = [];
  const file = 'party-events';
  const where = (text) => `${file}.json: ${text}`;
  const { texts, list } = data[file];
  const foes = new Set(data.events.foes.map((foe) => foe.id));
  const brotherhoods = new Set(data.settlement.brotherhoods.map((brotherhood) => brotherhood.id));
  const foeKnown = (id) => foes.has(id) || monsters.has(id);
  // The texts around the events, each with the values it is filled with.
  const needs = {
    leaderNote: ['names'],
    // Since 1.12.2026 the one who chose reads it (parties.js: the others
    // went as copies), so the line names no one.
    chosen: ['title', 'option'],
    auto: ['title', 'option'],
    reportChosen: ['option'],
    reportAuto: ['option'],
    hpLost: ['hp'],
    boonHaste: ['percent'],
    boonXp: ['percent'],
    boonGold: ['percent'],
  };
  for (const [key, names] of Object.entries(needs)) {
    for (const name of names) if (!texts[key].includes(`{${name}}`)) errors.push(where(`texts.${key} potrzebuje {${name}}`));
  }
  // What a reward gives and the value its text names.
  const named = { gold: 'gold', xpFoes: 'xp', herbsKnown: 'herbs', potions: 'potions', materials: 'materials', minerals: 'minerals' };
  const GIVES = ['gold', 'xpFoes', 'herbsKnown', 'potions', 'materials', 'minerals', 'reputation', 'relation', 'boon'];
  const residents = new Set(data.settlement.residents.map((resident) => resident.id));
  const checkGives = (at, gives, text) => {
    for (const [key, value] of Object.entries(named)) if (gives[key] !== undefined && !text?.includes(`{${value}}`)) errors.push(where(`${at} potrzebuje {${value}} w tekście`));
    if (gives.herbsKnown) {
      // Without Zielarstwo the gold instead of herbs, told with the rest.
      for (const [key, value] of Object.entries(named)) {
        if (key !== 'herbsKnown' && gives[key] !== undefined && !gives.herbsKnown.goldText.includes(`{${value}}`)) errors.push(where(`${at} potrzebuje {${value}} w herbsKnown.goldText`));
      }
      if (!gives.herbsKnown.goldText.includes('{gold}')) errors.push(where(`${at} potrzebuje {gold} w herbsKnown.goldText`));
    }
    for (const id of gives.xpFoes ?? []) if (!foeKnown(id)) errors.push(where(`${at} ma nieznanego przeciwnika "${id}" w xpFoes`));
    for (const id of Object.keys(gives.reputation ?? {})) if (!brotherhoods.has(id)) errors.push(where(`${at} ma nieznane bractwo "${id}"`));
    for (const id of Object.keys(gives.relation ?? {})) if (!residents.has(id)) errors.push(where(`${at} ma nieznanego mieszkańca "${id}"`));
  };
  const checkOutcome = (at, outcome) => {
    const giving = GIVES.some((key) => outcome[key] !== undefined) || outcome.leader || outcome.others;
    const fighting = outcome.foes || outcome.ambush !== undefined || outcome.start || outcome.win || outcome.lose;
    const split = Boolean(outcome.leader || outcome.others);
    if (!outcome.text && !split) errors.push(where(`${at} potrzebuje tekstu`));
    if (outcome.kind === 'reward') {
      if (!giving) errors.push(where(`${at} ma nagrodę bez niczego do dania`));
      if (split && !(outcome.leader && outcome.others)) errors.push(where(`${at} potrzebuje nagrody i lidera (leader), i reszty (others)`));
      if (split && GIVES.some((key) => outcome[key] !== undefined)) errors.push(where(`${at} ma nagrodę dla wszystkich obok nagród lidera i reszty`));
      if (split) {
        checkGives(`${at}/leader`, outcome.leader, outcome.leader.text);
        checkGives(`${at}/others`, outcome.others, outcome.others.text);
      } else checkGives(at, outcome, outcome.text);
    } else if (giving) errors.push(where(`${at} daje nagrodę bez kind reward`));
    if (outcome.kind === 'loss') {
      if (outcome.hpLoss === undefined) errors.push(where(`${at} ma stratę bez hpLoss`));
    } else if (outcome.hpLoss !== undefined) errors.push(where(`${at} ma hpLoss bez kind loss`));
    if (outcome.kind === 'fight') {
      if (!outcome.foes) errors.push(where(`${at} ma walkę bez przeciwników`));
      for (const id of outcome.foes ?? []) if (!foeKnown(id)) errors.push(where(`${at} ma nieznanego przeciwnika "${id}"`));
      if (!outcome.start?.includes('{enemies}')) errors.push(where(`${at} potrzebuje zdania start z {enemies}`));
      if (outcome.win?.materials && !outcome.win.text.includes('{materials}')) errors.push(where(`${at} potrzebuje {materials} w win.text`));
    } else if (fighting) errors.push(where(`${at} ma ustawienia walki bez walki`));
  };
  const ids = uniqueIds(errors, file, list);
  if (ids.size === 0) errors.push(where('nie ma żadnego zdarzenia'));
  for (const event of list) {
    const optionIds = uniqueIds(errors, `${file} (${event.id})`, event.options);
    // The option of an event nobody chose: one the party may always take.
    if (!optionIds.has(event.auto)) errors.push(where(`${event.id} ma auto "${event.auto}", a nie ma takiej opcji`));
    else if (event.options.find((option) => option.id === event.auto).leaderPotion) errors.push(where(`${event.id}: opcja auto nie może wymagać mikstury lidera`));
    for (const option of event.options) {
      const at = `${event.id}/${option.id}`;
      if (!Array.isArray(option.outcome)) {
        checkOutcome(at, option.outcome);
        continue;
      }
      option.outcome.forEach((outcome, index) => {
        if (outcome.weight === undefined) errors.push(where(`${at} [${index}] na liście skutków potrzebuje wagi`));
        if ((outcome.id === undefined) !== (outcome.name === undefined)) errors.push(where(`${at} [${index}] potrzebuje i id, i name albo żadnego z nich`));
        checkOutcome(`${at} [${index}]`, outcome);
      });
      uniqueIds(errors, `${file} (${at})`, option.outcome.filter((outcome) => outcome.id));
      if (option.outcome.every((outcome) => outcome.draft)) errors.push(where(`${at} ma same szkice, więc w grze nie byłoby czego losować`));
    }
  }
  if (list.every((event) => event.draft)) errors.push(where('ma same szkice, więc w grze nie byłoby czego losować'));
  return errors;
}

// The chance a profession's mastery gives (952.3 A, 952.4 A, `mastery`):
// rising from its `from` level to a later `to` the profession reaches, and
// with the chance the work has anyway (`base`, the brewing's bonusChance)
// never above 1.
function checkMastery(errors, name, table, profession, base = 0) {
  const { mastery } = table;
  if (!mastery || !profession) return;
  if (mastery.to <= mastery.from || mastery.to > profession.maxLevel) {
    errors.push(`professions.json: ${name}.mastery musi rosnąć od from do późniejszego to, najwyżej do ${profession.maxLevel}. poziomu profesji`);
  }
  if (base + mastery.chance > 1) errors.push(`professions.json: ${name}.mastery.chance razem z szansą bazową przekracza 1`);
}

// Professions: stats that exist, the mastery within the levels, a gathering
// profession that gathers, herbs known within its levels, the herbs at once
// from level 1 on and growing, and a slider that reaches its longest time in
// whole steps.
function checkProfessions(data, { stats }) {
  const errors = [];
  const { professions, gathering, herbs } = data.professions;
  const ids = uniqueIds(errors, 'professions', professions);
  uniqueIds(errors, 'professions (zioła)', herbs);
  const tabLevel = data.unlocks.find((unlock) => unlock.id === 'professions').level;
  for (const profession of professions) {
    for (const stat of profession.stats) {
      if (!stats.has(stat)) errors.push(`professions.json: ${profession.id} ma nieznaną statystykę "${stat}"`);
    }
    if (profession.unlockLevel < tabLevel) errors.push(`professions.json: ${profession.id} otwiera się na poziomie ${profession.unlockLevel}, przed zakładką Profesje (${tabLevel})`);
    // The mastery reward comes on a level the profession has (825: kept at the 100th of 200).
    if (profession.masteryLevel > profession.maxLevel) errors.push(`professions.json: ${profession.id} ma masteryLevel ${profession.masteryLevel} ponad maxLevel ${profession.maxLevel}`);
    // A profession that opens later has its System message in unlocks.json, at the same level.
    const own = data.unlocks.find((unlock) => unlock.id === profession.id);
    if (own && own.level !== (profession.unlockLevel ?? tabLevel)) errors.push(`unlocks.json: ${profession.id} ma poziom ${own.level}, a profesja otwiera się na ${profession.unlockLevel ?? tabLevel}`);
  }
  const gatherer = professions.find((profession) => profession.id === gathering.profession);
  if (!ids.has(gathering.profession) || gatherer.kind !== 'gathering') {
    errors.push(`professions.json: gathering.profession "${gathering.profession}" nie jest profesją zbieracką`);
  } else {
    for (const herb of herbs) {
      if (herb.level > gatherer.maxLevel) errors.push(`professions.json: zioło ${herb.id} wymaga poziomu ${herb.level}, a profesja kończy się na ${gatherer.maxLevel}`);
    }
    checkMastery(errors, 'gathering', gathering, gatherer);
  }
  if (!herbs.some((herb) => herb.level === 1)) errors.push('professions.json: żadnego zioła nie zna się od 1. poziomu');
  const { slots, minutes } = gathering;
  if (slots[0].level !== 1) errors.push('professions.json: gathering.slots musi zaczynać się od poziomu 1');
  slots.forEach((slot, index) => {
    if (index > 0 && (slot.level <= slots[index - 1].level || slot.herbs <= slots[index - 1].herbs)) {
      errors.push('professions.json: gathering.slots muszą rosnąć z poziomem');
    }
  });
  if (minutes.max < minutes.min || (minutes.max - minutes.min) % minutes.step !== 0) {
    errors.push('professions.json: gathering.minutes.max musi wypadać na kroku suwaka od min');
  }
  // A potion's ingredient beside its herbs: a fish or a crop of the Spiżarnia, or a part of the Warsztat (1.12.2026).
  const ingredientIds = new Set([...(data.professions.fish ?? []), ...(data.professions.crops ?? []), ...data.materials.parts].map((good) => good.id));
  errors.push(...checkBrewing(data.professions, ids, new Set(data.effects.map((effect) => effect.id)), ingredientIds));
  errors.push(...checkWorkshop(data, ids));
  errors.push(...checkMinerals(data, ids));
  return errors;
}

// The tab's rows: every profession once. Górnictwo: a gathering profession,
// a slider in whole steps, the measured gold of explorations rising with the
// level. The minerals: one gem for each rarity, in the order of
// rarities.json, each rarer one from a higher level and with a higher bonus
// when set; ores for rarities that exist, each rarity's jewellery with
// exactly one ore, open no later than its gem; all within the profession's
// levels, and something to mine from level 1. Jubilerstwo: a crafting
// profession, slots that exist and the Warsztat does not make, a chance for
// each rarity.
function checkMinerals(data, ids) {
  const errors = [];
  const { professions, rows, mining, jewelcrafting, minerals } = data.professions;
  const placed = rows.flat();
  if (placed.length !== professions.length || new Set(placed).size !== placed.length || !placed.every((id) => ids.has(id))) {
    errors.push('professions.json: rows musi mieć każdą profesję dokładnie raz');
  }
  uniqueIds(errors, 'professions (minerały)', minerals);
  const miner = professions.find((profession) => profession.id === mining.profession);
  if (!miner || miner.kind !== 'gathering') errors.push(`professions.json: mining.profession "${mining.profession}" nie jest profesją zbieracką`);
  checkMastery(errors, 'mining', mining, miner);
  const jeweller = professions.find((profession) => profession.id === jewelcrafting.profession);
  if (!jeweller || jeweller.kind !== 'crafting') errors.push(`professions.json: jewelcrafting.profession "${jewelcrafting.profession}" nie jest profesją wytwórczą`);
  const { minutes, veins } = mining;
  if (minutes.max < minutes.min || (minutes.max - minutes.min) % minutes.step !== 0) errors.push('professions.json: mining.minutes.max musi wypadać na kroku suwaka od min');
  veins.explorationGold.forEach(([level, gold], index) => {
    const [before, goldBefore] = veins.explorationGold[index - 1] ?? [0, 0];
    if (level <= before || gold < goldBefore) errors.push('professions.json: mining.veins.explorationGold musi rosnąć z poziomem');
  });
  const rarities = data.rarities.map((rarity) => rarity.id);
  // Those jewellery is made of, one for each rarity, and after them the
  // stronger ones only to set (`setOnly`, 3046), each in its own colour.
  const allGems = minerals.filter((mineral) => mineral.kind === 'gem');
  const gems = allGems.filter((gem) => !gem.setOnly);
  const ores = minerals.filter((mineral) => mineral.kind === 'ore');
  if (gems.map((gem) => gem.rarity).join() !== rarities.join()) errors.push('professions.json: minerals musi mieć jeden kamień na każdą rzadkość, w kolejności z rarities.json');
  if (allGems.slice(0, gems.length).some((gem) => gem.setOnly)) errors.push('professions.json: kamienie z setOnly muszą stać po kamieniach biżuterii');
  allGems.forEach((gem, index) => {
    if (Boolean(gem.setOnly) !== Boolean(gem.color)) errors.push(`professions.json: kamień ${gem.id} potrzebuje setOnly i color razem`);
    if (!rarities.includes(gem.rarity)) errors.push(`professions.json: kamień ${gem.id} ma nieznaną rzadkość`);
    if (gem.for) errors.push(`professions.json: kamień ${gem.id} nie ma for`);
    if (!(gem.setBonus > 0)) errors.push(`professions.json: kamień ${gem.id} potrzebuje setBonus`);
    const before = allGems[index - 1];
    if (before && (gem.level <= before.level || gem.setBonus <= before.setBonus)) errors.push(`professions.json: kamień ${gem.id} musi mieć wyższy poziom i setBonus niż ${before.id}`);
  });
  for (const ore of ores) {
    if (ore.rarity || ore.setBonus || ore.setOnly) errors.push(`professions.json: kruszec ${ore.id} nie ma rarity, setBonus ani setOnly`);
    if (!ore.for) errors.push(`professions.json: kruszec ${ore.id} potrzebuje for`);
    for (const rarity of ore.for ?? []) if (!rarities.includes(rarity)) errors.push(`professions.json: kruszec ${ore.id} ma nieznaną rzadkość "${rarity}"`);
  }
  for (const rarity of rarities) {
    const own = ores.filter((ore) => ore.for?.includes(rarity));
    const gem = gems.find((one) => one.rarity === rarity);
    if (own.length !== 1) errors.push(`professions.json: biżuteria rzadkości ${rarity} potrzebuje dokładnie jednego kruszcu`);
    else if (gem && own[0].level > gem.level) errors.push(`professions.json: kruszec ${own[0].id} otwiera się później niż kamień ${gem.id}`);
  }
  for (const mineral of minerals) {
    if (miner && mineral.level > miner.maxLevel) errors.push(`professions.json: minerał ${mineral.id} wymaga poziomu ponad profesję`);
  }
  if (!minerals.some((mineral) => mineral.level === 1)) errors.push('professions.json: żadnego minerału nie kopie się od 1. poziomu');
  const slots = new Set(data.slots.map((slot) => slot.id));
  for (const slot of Object.keys(jewelcrafting.ores)) {
    if (!slots.has(slot)) errors.push(`professions.json: jewelcrafting.ores ma nieznany slot "${slot}"`);
    if (data.professions.workshop.parts[slot]) errors.push(`professions.json: slot ${slot} robi i Warsztat, i Jubilerstwo`);
  }
  // The gems open with the Warsztat's rarities (3053 A), from the epic one on.
  for (const { id, level } of data.professions.workshop.rarities) {
    const gem = gems.find((one) => one.rarity === id);
    if (gem && gem.level !== level) errors.push(`professions.json: kamień ${gem.id} ma poziom ${gem.level}, a Rzemiosło robi jego rzadkość od ${level}`);
  }
  if (Object.keys(jewelcrafting.chances).join() !== rarities.join()) errors.push('professions.json: jewelcrafting.chances musi mieć każdą rzadkość raz, w kolejności z rarities.json');
  if (jeweller && jewelcrafting.laterPatternLevel > jeweller.maxLevel) errors.push('professions.json: jewelcrafting.laterPatternLevel przekracza poziomy profesji');
  return errors;
}

// The Warsztat: a crafting profession, slots and families of bases that
// exist, resources that exist, and every rarity once, in order, from level 1
// on, within the profession's levels.
function checkWorkshop(data, ids) {
  const errors = [];
  const { workshop, professions } = data.professions;
  const crafter = professions.find((profession) => profession.id === workshop.profession);
  if (!ids.has(workshop.profession) || crafter.kind !== 'crafting') {
    errors.push(`professions.json: workshop.profession "${workshop.profession}" nie jest profesją wytwórczą`);
  }
  const slots = new Set(data.slots.map((slot) => slot.id));
  for (const slot of Object.keys(workshop.parts)) {
    if (!slots.has(slot)) errors.push(`professions.json: workshop.parts ma nieznany slot "${slot}"`);
  }
  const resources = new Set(data.resources.map((resource) => resource.id));
  const families = new Set(data['item-bases'].map((base) => base.family ?? base.id));
  for (const [resource, list] of Object.entries(workshop.resources.families)) {
    if (!resources.has(resource)) errors.push(`professions.json: workshop.resources.families ma nieznany zasób "${resource}"`);
    for (const family of list) {
      if (!families.has(family)) errors.push(`professions.json: workshop.resources.families ma nieznaną rodzinę "${family}"`);
    }
  }
  if (workshop.rarities.map((rarity) => rarity.id).join() !== data.rarities.map((rarity) => rarity.id).join()) {
    errors.push('professions.json: workshop.rarities musi mieć każdą rzadkość raz, w kolejności z rarities.json');
  }
  if (workshop.rarities[0]?.level !== 1) errors.push('professions.json: workshop.rarities musi zaczynać się od poziomu 1');
  workshop.rarities.forEach((rarity, index) => {
    if (index > 0 && rarity.level <= workshop.rarities[index - 1].level) errors.push('professions.json: poziomy w workshop.rarities muszą rosnąć');
    if (crafter && rarity.level > crafter.maxLevel) errors.push(`professions.json: rzadkość ${rarity.id} wymaga poziomu ${rarity.level}, a profesja kończy się na ${crafter.maxLevel}`);
    if (!(rarity.chance > 0 && rarity.chance <= 1)) errors.push(`professions.json: szansa rzadkości ${rarity.id} musi być z przedziału (0, 1]`);
  });
  if (crafter && workshop.laterPatternLevel > crafter.maxLevel) errors.push('professions.json: workshop.laterPatternLevel przekracza poziomy profesji');
  // Upgrades from +1 up, each opening later than the one below it.
  workshop.upgrades.forEach((tier, index) => {
    if (tier.upgrade !== index + 1) errors.push('professions.json: workshop.upgrades musi iść po kolei od +1');
    if (index > 0 && tier.level <= workshop.upgrades[index - 1].level) errors.push('professions.json: poziomy w workshop.upgrades muszą rosnąć');
    if (tier.max < tier.chance) errors.push(`professions.json: max ulepszenia +${tier.upgrade} jest niższe niż jego szansa`);
    if (crafter && tier.level > crafter.maxLevel) errors.push(`professions.json: ulepszenie +${tier.upgrade} wymaga poziomu ponad profesję`);
  });
  if (workshop.upgrades.length > data.balance.upgrades.chances.length) errors.push('professions.json: workshop.upgrades sięga wyżej niż Kowadło');
  const { scroll } = workshop;
  if (!data.materials.parts.some((part) => part.id === scroll.part)) errors.push(`professions.json: zwój robi się z nieznanej części "${scroll.part}"`);
  if (crafter && scroll.level > crafter.maxLevel) errors.push('professions.json: zwój wymaga poziomu ponad profesję');
  if (data['item-bases'].some((base) => base.id === scroll.id)) errors.push(`professions.json: id zwoju "${scroll.id}" jest już bazą przedmiotu`);
  return errors;
}

// The Encyklopedia: its tiers rising, every item base worn from the class
// level of a tier, the thresholds rising and within their tab's entries,
// every tab once, and the sentences the engine says.
const ENCYCLOPEDIA_TEXTS = [
  'accessories', 'tierItems', 'tierItemsFirst', 'tierLevels', 'itemDrop', 'itemDropAny', 'itemClasses', 'itemClass', 'itemAnyClass',
  'itemOtherClasses', 'itemWear', 'itemPattern', 'itemJewelPattern', 'itemBest', 'potionRecipe', 'potionHerbs', 'herbGather', 'herbEvent',
  'pantryFish', 'pantryCrops', 'pantryDishes', 'fishCatch', 'cropGrow', 'dishRecipe', 'dishBonus',
  'materialSource', 'materialTannery', 'partTable', 'partExchange', 'partShop', 'mineralMine', 'mineralCraft', 'mineralGem', 'mineralOre', 'mineralGemSet', 'unknown',
];

function checkEncyclopedia(data) {
  const { tabs, tiers, milestones, texts } = data.encyclopedia;
  const errors = [];
  uniqueIds(errors, 'encyclopedia (zakładki)', tabs);
  tiers.forEach((tier, index) => {
    if (index > 0 && (tier.classLevel <= tiers[index - 1].classLevel || tier.upTo <= tiers[index - 1].upTo)) errors.push('encyclopedia.json: tiers muszą rosnąć');
  });
  if (tiers[0]?.classLevel !== 1) errors.push('encyclopedia.json: pierwszy tier musi być od 1. poziomu klasy');
  const tierLevels = new Set(tiers.map((tier) => tier.classLevel));
  for (const base of data['item-bases']) {
    if (!tierLevels.has(base.classLevel ?? 1)) errors.push(`encyclopedia.json: baza ${base.id} (poziom klasy ${base.classLevel ?? 1}) nie ma swojego tieru`);
  }
  const totals = {
    potions: data.professions.potions.length,
    herbs: data.professions.herbs.length,
    pantry: data.professions.fish.length + data.professions.crops.length + data.professions.dishes.length,
    // The rarities of the universal material (#295).
    materials: data.rarities.length,
    parts: data.materials.parts.length,
    minerals: data.professions.minerals.length,
    // The creatures' trophies (#343), whose tab the Bractwa module adds.
    trophies: data.trophies.trophies.length,
  };
  const module = data.settlement.brotherhoodsModule?.trophies;
  for (const [tab, counts] of Object.entries({ ...milestones, ...(module && { trophies: module.milestones }) })) {
    const file = tab === 'trophies' ? 'settlement.json (brotherhoodsModule.trophies)' : 'encyclopedia.json';
    counts.forEach((count, index) => {
      if (index > 0 && count <= counts[index - 1]) errors.push(`${file}: progi ${tab} muszą rosnąć`);
    });
    if (counts.at(-1) > totals[tab]) errors.push(`${file}: próg ${counts.at(-1)} w ${tab} jest większy niż liczba wpisów (${totals[tab]})`);
  }
  for (const key of ENCYCLOPEDIA_TEXTS) if (!texts[key]) errors.push(`encyclopedia.json: brak tekstu ${key}`);
  return errors;
}

// Brewing: a crafting profession that brews, recipes known within its levels
// from level 1 on, of herbs that exist and of ingredients beside them that
// are fish, crops or parts (`ingredientIds`, 1.12.2026), and each potion's
// description naming what it does, as the data does ("leczy 20% maks. HP").
function checkBrewing(data, ids, effects, ingredientIds) {
  const { professions, brewing, herbs, potions } = data;
  const errors = [];
  uniqueIds(errors, 'professions (mikstury)', potions);
  const brewer = professions.find((profession) => profession.id === brewing.profession);
  if (!ids.has(brewing.profession) || brewer.kind !== 'crafting') {
    errors.push(`professions.json: brewing.profession "${brewing.profession}" nie jest profesją wytwórczą`);
  }
  if (!potions.some((potion) => potion.level === 1)) errors.push('professions.json: żadnego przepisu nie zna się od 1. poziomu');
  checkMastery(errors, 'brewing', brewing, brewer, brewing.bonusChance);
  const herbIds = new Set(herbs.map((herb) => herb.id));
  for (const potion of potions) {
    if (brewer && potion.level > brewer.maxLevel) errors.push(`professions.json: mikstura ${potion.id} wymaga poziomu ${potion.level}, a profesja kończy się na ${brewer.maxLevel}`);
    for (const id of Object.keys(potion.ingredients ?? {})) {
      if (!ingredientIds.has(id)) errors.push(`professions.json: składnik "${id}" mikstury ${potion.id} nie jest rybą, plonem ani częścią`);
    }
    for (const id of Object.keys(potion.herbs)) {
      if (!herbIds.has(id)) errors.push(`professions.json: mikstura ${potion.id} ma nieznane zioło "${id}"`);
    }
    for (const [kind, value] of Object.entries(potion.effect)) {
      // An antidote says what it cures instead of a share.
      if (kind === 'cure') continue;
      if (!potion.description.includes(`${Math.round(value * 100)}%`)) errors.push(`professions.json: opis mikstury ${potion.id} nie podaje ${Math.round(value * 100)}%`);
    }
    if (Object.keys(potion.effect).length !== 1) errors.push(`professions.json: mikstura ${potion.id} ma mieć jedno działanie`);
    // A strengthening potion is drunk from the bag and lasts its number of
    // fights; the others work by themselves in fights.
    const timed = TIMED_KINDS.some((kind) => kind in potion.effect);
    if (timed !== ('fights' in potion)) errors.push(`professions.json: fights ma tylko mikstura wzmacniająca (${potion.id})`);
    if (('poison' in potion.effect) !== ('dot' in potion)) errors.push(`professions.json: dot ma tylko mikstura z poison (${potion.id})`);
    if (potion.dot && !effects.has(potion.dot.effect)) errors.push(`professions.json: mikstura ${potion.id} ma nieznany efekt "${potion.dot.effect}"`);
    if (('cure' in potion.effect) !== ('cures' in potion)) errors.push(`professions.json: cures ma tylko odtrutka (${potion.id})`);
    if (potion.cures && !effects.has(potion.cures)) errors.push(`professions.json: mikstura ${potion.id} leczy nieznany efekt "${potion.cures}"`);
    if (potion.fights && !potion.description.includes(fightsText(potion.fights, data))) errors.push(`professions.json: opis mikstury ${potion.id} nie podaje „${fightsText(potion.fights, data)}”`);
  }
  const { healBelow, healBelowChoices } = data.potionUse;
  if (!healBelowChoices.includes(healBelow)) errors.push('professions.json: potionUse.healBelow musi być jednym z healBelowChoices');
  return errors;
}

// The quests: a time zone the clock knows, each kind once with what its count
// needs, rewards of resources and parts that exist, and level bands from
// level 1 up with rarities that exist.
function checkQuests(data, { resources, rarities }) {
  const errors = [];
  const { quests } = data;
  try {
    new Intl.DateTimeFormat('en-GB', { timeZone: quests.timeZone });
  } catch {
    errors.push(`quests.json: nieznana strefa czasu "${quests.timeZone}"`);
  }
  uniqueIds(errors, 'quests', quests.kinds);
  // The weekly curve goes up the levels, its share never falling.
  const curve = quests.periods.weekly.curve ?? [];
  curve.forEach(([level, share], index) => {
    if (index > 0 && (level <= curve[index - 1][0] || share < curve[index - 1][1])) errors.push(`quests.json: krzywa tygodnia psuje się na poziomie ${level}`);
  });
  // The note under a period's quests names what its chest gives.
  for (const [periodId, { chest }] of Object.entries(quests.periods)) {
    for (const amount of [chest.timePoints, chest.systemPoints]) {
      if (!chest.text.includes(`+${amount} `)) errors.push(`quests.json: napis skrzyni ${periodId} nie podaje +${amount}`);
    }
  }
  for (const kind of quests.kinds) {
    // Creatures and potions bring their own nouns.
    const ownNoun = kind.id === 'kill' || kind.id === 'brew';
    if (!ownNoun && !kind.counted) errors.push(`quests.json: rodzaj ${kind.id} nie ma counted`);
    if ((ownNoun || kind.counted) && !kind.text.includes('{noun}')) errors.push(`quests.json: tekst rodzaju ${kind.id} nie ma {noun}`);
    if (kind.text.includes('{herb}') !== (kind.id === 'gather')) errors.push(`quests.json: tylko rodzaj gather ma {herb} w tekście`);
    // Creatures are counted by the fights that bring them.
    const byFights = kind.id === 'kill' || kind.id === 'killAny';
    for (const period of ['daily', 'weekly'].filter((each) => kind[each])) {
      const range = byFights ? kind[period].fights : kind[period].count;
      if (!range) errors.push(`quests.json: rodzaj ${kind.id} nie ma ${byFights ? 'fights' : 'count'} w ${period}`);
      else if (range[0] > range[1]) errors.push(`quests.json: rodzaj ${kind.id} ma odwrócony zakres w ${period}`);
      // Regions to open are counted within reach of the class level, and
      // the class levels of their limits go up.
      if (kind.id === 'unlock' && !kind[period].reach) errors.push(`quests.json: rodzaj unlock nie ma reach w ${period}`);
      const most = kind[period].most ?? [];
      if (most.some((band, index) => index > 0 && band.fromClassLevel <= most[index - 1].fromClassLevel)) errors.push(`quests.json: progi most rodzaju ${kind.id} w ${period} nie rosną`);
    }
    if (kind.id === 'unlock' && !kind.untilClassLevel) errors.push('quests.json: rodzaj unlock nie ma untilClassLevel');
    if (kind.profession && !data.professions.professions.some((profession) => profession.id === kind.profession)) errors.push(`quests.json: rodzaj ${kind.id} ma nieznaną profesję ${kind.profession}`);
    // A limit of its own only for a kind of an activity (the Labirynt's levels).
    if (kind.limit && !kind.activity) errors.push(`quests.json: rodzaj ${kind.id} ma limit bez activity`);
  }
  for (const id of Object.keys(quests.rewards.resources)) {
    if (!resources.has(id)) errors.push(`quests.json: nagroda z nieznanym zasobem "${id}"`);
  }
  if (!Object.values(quests.rewards.weights).some((weight) => weight > 0)) errors.push('quests.json: żadna nagroda nie ma wagi');
  const parts = new Set(data.materials.parts.map((part) => part.id));
  if (quests.levels[0].fromLevel !== 1) errors.push('quests.json: levels musi zaczynać się od poziomu 1');
  quests.levels.forEach((band, index) => {
    if (index > 0 && band.fromLevel <= quests.levels[index - 1].fromLevel) errors.push('quests.json: fromLevel w levels musi rosnąć');
    // A band's part, or its `parts` by their weights (questPart in
    // src/engine/quests.js).
    for (const id of band.parts ? Object.keys(band.parts) : [band.part]) {
      if (!parts.has(id)) errors.push(`quests.json: nieznana część "${id}" od poziomu ${band.fromLevel}`);
    }
    for (const id of Object.keys(band.chestRarities)) {
      if (!rarities.has(id)) errors.push(`quests.json: nieznana rzadkość "${id}" od poziomu ${band.fromLevel}`);
    }
  });
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const errors = validateData();
  if (errors.length > 0) {
    for (const error of errors) console.log(`::error::${error}`);
    process.exit(1);
  }
  console.log(`Dane gry są poprawne (plików: ${DATA_FILES.length}).`);
}

// The Osada: places of residents who live there, each kind of goods ordered
// by one brotherhood only, standings growing from 0, order counts and
// rarities that exist, and every rarity with affixes priced for reforging.
function checkSettlement(data, { rarities }) {
  const errors = [];
  const { places, residents, brotherhoods, standings, orders, reforge } = data.settlement;
  // The oak on the board: what hangs there in the place of one of the glade's
  // privileges, and the camp's buildings some do nothing without.
  const { oak } = data.settlement;
  const leaves = data['brotherhood-place']?.oak.leaves.map((leaf) => leaf.id) ?? [];
  for (const [id, other] of Object.entries(oak?.instead ?? {})) if (!leaves.includes(id) || leaves.includes(other.id)) errors.push(`settlement.json: oak.instead: "${id}" ma być przywilejem z brotherhood-place.json, a "${other.id}" nowym`);
  // The window's list: each privilege under exactly one of its tabs.
  const listed = (oak?.groups ?? []).flatMap((group) => group.leaves);
  for (const id of leaves.map((leaf) => oak?.instead?.[leaf]?.id ?? leaf)) if (listed.filter((one) => one === id).length !== 1) errors.push(`settlement.json: oak.groups: "${id}" ma być w dokładnie jednej zakładce`);
  for (const id of listed) if (!leaves.some((leaf) => (oak.instead?.[leaf]?.id ?? leaf) === id)) errors.push(`settlement.json: oak.groups: nieznany przywilej "${id}"`);
  for (const [id, building] of Object.entries(oak?.needs ?? {})) {
    if (!leaves.some((leaf) => (oak.instead?.[leaf]?.id ?? leaf) === id)) errors.push(`settlement.json: oak.needs: nieznany przywilej "${id}"`);
    if (!data.buildings.some((one) => one.id === building)) errors.push(`settlement.json: oak.needs: nieznany budynek "${building}"`);
  }
  uniqueIds(errors, 'settlement (miejsca)', places);
  const residentIds = uniqueIds(errors, 'settlement (mieszkańcy)', residents);
  const brotherhoodIds = uniqueIds(errors, 'settlement (bractwa)', brotherhoods);
  const standingIds = uniqueIds(errors, 'settlement (stopnie)', standings);
  for (const place of places) {
    if (place.resident && !residentIds.has(place.resident)) errors.push(`settlement.json: miejsce ${place.id} ma nieznanego mieszkańca ${place.resident}`);
  }
  for (const service of ['orders', 'reforge', 'hermit', 'herbalist', 'market']) {
    const { resident } = data.settlement[service];
    if (!residentIds.has(resident)) errors.push(`settlement.json: ${service}.resident to nieznany mieszkaniec ${resident}`);
  }
  const kinds = brotherhoods.flatMap((brotherhood) => brotherhood.goods);
  if (new Set(kinds).size !== kinds.length) errors.push('settlement.json: ten sam rodzaj towaru zamawiają dwa bractwa');
  if (standings[0].points !== 0) errors.push('settlement.json: pierwszy stopień musi być od 0 punktów');
  standings.forEach((standing, index) => {
    if (index > 0 && standing.points <= standings[index - 1].points) errors.push('settlement.json: progi stopni muszą rosnąć');
  });
  if (!standingIds.has(orders.quality.from)) errors.push(`settlement.json: orders.quality.from to nieznany stopień ${orders.quality.from}`);
  if (!standingIds.has(orders.special.from)) errors.push(`settlement.json: orders.special.from to nieznany stopień ${orders.special.from}`);
  const standingAt = (id) => standings.findIndex((standing) => standing.id === id);
  // The price of hiring companions at each standing: known standings, and
  // never dearer at a higher one.
  const prices = data.settlement.companions?.priceByStanding ?? {};
  for (const id of Object.keys(prices)) if (!standingIds.has(id)) errors.push(`settlement.json: companions.priceByStanding ma nieznany stopień ${id}`);
  const ordered = standings.filter((standing) => standing.id in prices).map((standing) => prices[standing.id]);
  if (ordered.some((factor, index) => index > 0 && factor > ordered[index - 1])) errors.push('settlement.json: companions.priceByStanding nie może rosnąć ze stopniem');
  // A companion's talks (295 A): a piece of each story for each standing,
  // and the forms for a woman and a man written as [a|b].
  const { stories, talks } = data.settlement.companions;
  if (talks.stories.length !== stories.length) errors.push('settlement.json: companions.talks.stories musi mieć tyle historii, ile companions.stories');
  talks.stories.forEach((pieces, index) => {
    if (pieces.length !== standings.length) errors.push(`settlement.json: historia ${index} w companions.talks ma ${pieces.length} kawałków, a stopni jest ${standings.length}`);
  });
  for (const line of [...talks.stories.flat(), ...Object.values(talks.chatter).flat()]) {
    if (line.replace(/\[[^\[\]|]*\|[^\[\]|]*\]/g, '').match(/[[\]|]/)) errors.push(`settlement.json: zła forma [kobieta|mężczyzna] w „${line}”`);
  }
  // The words of the day by the standing of the relation (the author:
  // "więcej opcji rozmów na różne stopnie"): a list for every standing, for
  // no other, and no line twice.
  for (const standing of standings) if (!talks.chatter[standing.id]?.length) errors.push(`settlement.json: companions.talks.chatter nie ma zdań dla stopnia ${standing.id}`);
  for (const id of Object.keys(talks.chatter)) if (!standingIds.has(id)) errors.push(`settlement.json: companions.talks.chatter ma nieznany stopień ${id}`);
  const chatter = Object.values(talks.chatter).flat();
  for (const line of new Set(chatter.filter((one, index) => chatter.indexOf(one) !== index))) errors.push(`settlement.json: zdanie „${line}” stoi w companions.talks.chatter dwa razy`);
  // The residents who sell take less with each standing (287 A), never
  // more at a higher one.
  const discounts = data.settlement.relationDiscount;
  if (discounts.length > standings.length) errors.push('settlement.json: relationDiscount ma więcej liczb niż stopni');
  if (discounts.some((discount, index) => index > 0 && discount < discounts[index - 1])) errors.push('settlement.json: relationDiscount nie może maleć ze stopniem');
  // The words true only with the Bractwa module stand at places the Osada has
  // (withBrotherhoodsModule lays nothing elsewhere).
  const misplaced = (words, own, path) => {
    if (typeof words === 'string') return typeof own === 'string' ? [] : [path];
    return Object.entries(words).flatMap(([key, value]) => misplaced(value, Array.isArray(own) ? (own.find((one) => one.id === key) ?? own[key]) : own?.[key], `${path}.${key}`));
  };
  for (const path of misplaced(data.settlement.brotherhoodsModule?.words ?? {}, data.settlement, 'words')) errors.push(`settlement.json: brotherhoodsModule.${path} nie ma swojego miejsca w danych Osady`);
  // What the relation with each resident grows with, said in its window.
  const { grows } = data.settlement.residentRelation;
  for (const id of new Set([...Object.keys(grows), ...residentIds])) if (!grows[id] || !residentIds.has(id)) errors.push(`settlement.json: residentRelation.grows musi mieć po zdaniu dla każdego mieszkańca i dla nikogo więcej (${id})`);
  // Jagna's herbs for sale: a few at first and more with each standing (the
  // author: "Niech ma na początku 3 podstawowe zioła, a w miarę zwiekszania
  // znajomości coraz więcej"), never more than there are herbs she sells:
  // those below Zielarstwo's masteryLevel (the herbs from it on are only
  // gathered, tradedHerbs in src/engine/market.js).
  const { stock } = data.settlement.herbalist.sell;
  if (stock.length > standings.length) errors.push('settlement.json: herbalist.sell.stock ma więcej liczb niż stopni');
  if (stock.some((count, index) => index > 0 && count < stock[index - 1])) errors.push('settlement.json: herbalist.sell.stock nie może maleć ze stopniem');
  const gatherer = data.professions.professions.find((profession) => profession.id === data.professions.gathering.profession);
  const traded = data.professions.herbs.filter((herb) => herb.level < (gatherer?.masteryLevel ?? Infinity)).length;
  if (Math.max(...stock) > traded) errors.push(`settlement.json: herbalist.sell.stock podaje więcej ziół, niż jest ich przed poziomem opanowania Zielarstwa (${traded})`);
  // Zbylut pays more for food with each standing, never less.
  const { premium: food } = data.settlement.tavern;
  if (food.length > standings.length) errors.push('settlement.json: tavern.premium ma więcej liczb niż stopni');
  if (food.some((premium, index) => index > 0 && premium < food[index - 1])) errors.push('settlement.json: tavern.premium nie może maleć ze stopniem');
  reforge.choices.forEach((step, index) => {
    if (!standingIds.has(step.from)) errors.push(`settlement.json: reforge.choices ma nieznany stopień ${step.from}`);
    const before = reforge.choices[index - 1];
    if (before && (standingAt(step.from) <= standingAt(before.from) || step.count <= before.count)) errors.push('settlement.json: reforge.choices muszą rosnąć ze stopniem');
  });
  if (!rarities.has(orders.partRarity)) errors.push(`settlement.json: orders.partRarity to nieznana rzadkość ${orders.partRarity}`);
  if (!rarities.has(orders.mineralTop)) errors.push(`settlement.json: orders.mineralTop to nieznana rzadkość ${orders.mineralTop}`);
  // Orders for any materials of a rarity (the author: "oddaj 32 materiały
  // pospolite/ileś rzadkich/unikalnych"): a name for each species rarity of
  // the ordinary creatures (the universal material they leave, #295), and
  // only for known rarities.
  for (const id of Object.keys(orders.anyMaterial)) if (!rarities.has(id)) errors.push(`settlement.json: orders.anyMaterial ma nieznaną rzadkość ${id}`);
  for (const monster of data.monsters) {
    if (!monster.elite && !monster.champion && !orders.anyMaterial[monster.rarity]) {
      errors.push(`settlement.json: orders.anyMaterial nie nazywa materiałów rzadkości ${monster.rarity} (${monster.id})`);
    }
  }
  for (const [kind, count] of Object.entries(orders.counts)) {
    if (count.min > count.max) errors.push(`settlement.json: orders.counts.${kind}.min nie może być większe niż max`);
  }
  for (const rarity of data.rarities.filter((one) => one.affixes > 0)) {
    const cost = reforge.materials[rarity.id];
    if (!cost) errors.push(`settlement.json: brak kosztu przekucia dla rzadkości ${rarity.id}`);
    else if (!rarities.has(cost.rarity)) errors.push(`settlement.json: przekucie ${rarity.id} bierze materiały nieznanej rzadkości ${cost.rarity}`);
  }
  return errors;
}

// The Stajnia (327 A): its koniuszy lives in the Osada, in a place on the
// board, and each next mount, bought after the one before, is quicker,
// dearer and from a level no lower. The kinds of the last one (`kinds`) each
// have an id of its own among them all, shorten the wait no less than the best
// of those before, cost more, open at one level, and give something besides.
function checkStable(data) {
  const errors = [];
  const { stable, residents, places } = data.settlement;
  if (!stable) return errors;
  if (!residents.some((resident) => resident.id === stable.resident)) errors.push(`settlement.json: stable.resident to nieznany mieszkaniec ${stable.resident}`);
  if (!places.some((place) => place.resident === stable.resident)) errors.push(`settlement.json: koniuszy ${stable.resident} nie ma miejsca na planszy`);
  stable.mounts.forEach((mount, index) => {
    const before = stable.mounts[index - 1];
    if (before && (mount.shorter <= before.shorter || mount.gold <= before.gold || mount.level < before.level)) {
      errors.push(`settlement.json: wierzchowiec ${mount.name} musi być szybszy i droższy od poprzedniego, od poziomu nie niższego`);
    }
  });
  const kinds = stable.kinds ?? [];
  const best = stable.mounts.at(-1);
  uniqueIds(errors, 'settlement', [...stable.mounts, ...kinds]);
  for (const mount of kinds) {
    if (mount.shorter < best.shorter || mount.gold <= best.gold || mount.level < best.level) errors.push(`settlement.json: ${mount.name} musi skracać wyprawy co najmniej jak ${best.name}, kosztować więcej i być od poziomu nie niższego`);
    if (!(mount.damage > 0) && !(mount.work > 0)) errors.push(`settlement.json: ${mount.name} nic nie daje ponad ${best.name}: brak damage i work`);
    if (mount.damage > 0 !== mount.taken > 0) errors.push(`settlement.json: ${mount.name}: damage i taken idą razem, bo gra mówi o nich jednym zdaniem`);
  }
  if (new Set(kinds.map((mount) => mount.level)).size > 1) errors.push('settlement.json: stable.kinds: wszystkie rodzaje mają być od jednego poziomu');
  if (kinds.length > 0 !== Boolean(stable.choice)) errors.push('settlement.json: stable.choice są słowami wyboru jednego z kinds: albo są obie rzeczy, albo żadna');
  return errors;
}

// The Zaklinaczka's stars (1180 B–1184 A): she lives in a place on the
// board and sets them from a standing that exists; each star has its parts,
// known ones of a rarity from legendary up (the author: „Będzie to
// wymagało co najmniej legendarnych części”), and no star is likelier than
// the one before.
function checkAscension(data) {
  const errors = [];
  const { ascension, residents, places, standings } = data.settlement;
  if (!ascension) return errors;
  if (!residents.some((resident) => resident.id === ascension.resident)) errors.push(`settlement.json: ascension.resident to nieznany mieszkaniec ${ascension.resident}`);
  if (!places.some((place) => place.resident === ascension.resident)) errors.push(`settlement.json: mieszkaniec ${ascension.resident} (ascension) nie ma miejsca na planszy`);
  if (!standings.some((standing) => standing.id === ascension.from)) errors.push(`settlement.json: ascension.from to nieznany stopień ${ascension.from}`);
  if (ascension.parts.length !== ascension.chances.length) errors.push(`settlement.json: ascension.parts ma ${ascension.parts.length} pozycji, a gwiazdek (chances) jest ${ascension.chances.length}`);
  const order = data.rarities.map((rarity) => rarity.id);
  for (const { part } of ascension.parts) {
    const known = data.materials.parts.find((one) => one.id === part);
    if (!known) errors.push(`settlement.json: ascension.parts ma nieznaną część ${part}`);
    else if (order.indexOf(known.rarity) < order.indexOf('legendary')) errors.push(`settlement.json: ascension.parts: część ${part} jest poniżej legendarnej`);
  }
  if (ascension.chances.some((chance, index) => index > 0 && chance > ascension.chances[index - 1])) errors.push('settlement.json: ascension.chances nie mogą rosnąć z kolejną gwiazdką');
  return errors;
}

// The Garbarnia (325 A): its tanner and brotherhood exist, he pays more
// with each standing, and he sells the material in a rarer rarity, or the
// same, with each standing, of the ordinary creatures' species rarities
// (#262; the universal material since #295).
function checkTannery(data) {
  const errors = [];
  const { tannery, residents, brotherhoods, standings } = data.settlement;
  if (!tannery) return errors;
  if (!residents.some((resident) => resident.id === tannery.resident)) errors.push(`settlement.json: tannery.resident to nieznany mieszkaniec ${tannery.resident}`);
  if (!brotherhoods.some((brotherhood) => brotherhood.id === tannery.brotherhood)) errors.push(`settlement.json: tannery.brotherhood to nieznane bractwo ${tannery.brotherhood}`);
  if (tannery.premium.some((premium, index) => index > 0 && premium < tannery.premium[index - 1])) errors.push('settlement.json: tannery.premium nie może maleć ze stopniem');
  const { topRarity } = tannery.sell;
  const order = data.rarities.map((rarity) => rarity.id);
  const his = new Set(data.monsters.filter((monster) => !monster.elite && !monster.champion).map((monster) => monster.rarity));
  if (topRarity.length > standings.length) errors.push('settlement.json: tannery.sell.topRarity ma więcej rzadkości niż stopni');
  for (const id of topRarity) if (!his.has(id)) errors.push(`settlement.json: tannery.sell.topRarity: garbarz nie ma materiałów rzadkości ${id}`);
  if (topRarity.some((id, index) => index > 0 && order.indexOf(id) < order.indexOf(topRarity[index - 1]))) errors.push('settlement.json: tannery.sell.topRarity nie może maleć ze stopniem');
  // The rise of his prices with the level (#261): a better relation never
  // takes a bigger share of it, so it never pays more.
  const { levelGrowth } = tannery.sell;
  if (levelGrowth.length > standings.length) errors.push('settlement.json: tannery.sell.levelGrowth ma więcej liczb niż stopni');
  if (levelGrowth.some((share, index) => index > 0 && share > levelGrowth[index - 1])) errors.push('settlement.json: tannery.sell.levelGrowth nie może rosnąć ze stopniem');
  // His legendary materials (#289): a rarity the game knows, pieces for
  // existing standings, never fewer with a better relation.
  const { legendary } = tannery.sell;
  if (legendary) {
    if (!order.includes(legendary.rarity)) errors.push(`settlement.json: tannery.sell.legendary.rarity to nieznana rzadkość ${legendary.rarity}`);
    if (legendary.pieces.length > standings.length) errors.push('settlement.json: tannery.sell.legendary.pieces ma więcej liczb niż stopni');
    if (legendary.pieces.some((count, index) => index > 0 && count < legendary.pieces[index - 1])) errors.push('settlement.json: tannery.sell.legendary.pieces nie może maleć ze stopniem');
  }
  // The same of Jagna's herb prices (#428).
  const herbGrowth = data.settlement.herbalist?.sell?.levelGrowth ?? [];
  if (herbGrowth.length > standings.length) errors.push('settlement.json: herbalist.sell.levelGrowth ma więcej liczb niż stopni');
  if (herbGrowth.some((share, index) => index > 0 && share > herbGrowth[index - 1])) errors.push('settlement.json: herbalist.sell.levelGrowth nie może rosnąć ze stopniem');
  // And of Gościwit's material and herb prices (1658, #428).
  const merchantGrowth = data.settlement.market?.merchant?.levelGrowth ?? [];
  if (merchantGrowth.length > standings.length) errors.push('settlement.json: market.merchant.levelGrowth ma więcej liczb niż stopni');
  if (merchantGrowth.some((share, index) => index > 0 && share > merchantGrowth[index - 1])) errors.push('settlement.json: market.merchant.levelGrowth nie może rosnąć ze stopniem');
  return errors;
}

// The gifts for the Osada's residents and the friends' presents (818.1 and
// 818.2): every resident likes something, once, and leaves a present of
// goods in a count that makes sense, from a standing that exists; a rarer
// piece never gives less than a commoner one.
function checkResidentGifts(data) {
  const errors = [];
  const { gifts, residents, standings } = data.settlement;
  if (!gifts) return errors;
  const residentIds = new Set(residents.map((resident) => resident.id));
  const seen = new Set();
  for (const entry of gifts.residents) {
    if (!residentIds.has(entry.resident)) errors.push(`settlement.json: gifts.residents ma nieznanego mieszkańca ${entry.resident}`);
    if (seen.has(entry.resident)) errors.push(`settlement.json: gifts.residents ma mieszkańca ${entry.resident} dwa razy`);
    seen.add(entry.resident);
    const { weekly } = entry;
    const where = `settlement.json: gifts.residents ${entry.resident}.weekly`;
    if (['herb', 'potion', 'material'].includes(weekly.kind)) {
      if (!weekly.min || !weekly.max) errors.push(`${where}: podarek ${weekly.kind} potrzebuje min i max`);
      else if (weekly.min > weekly.max) errors.push(`${where}: min nie może być większe niż max`);
    }
    if (weekly.kind === 'gold' && !weekly.perLevel) errors.push(`${where}: podarek w złocie potrzebuje perLevel`);
    if (weekly.kind === 'time-points' && !weekly.count) errors.push(`${where}: podarek w Punktach Czasu potrzebuje count`);
  }
  for (const resident of residents) if (!seen.has(resident.id)) errors.push(`settlement.json: gifts.residents nie mówi, co lubi ${resident.id}`);
  // The potions a resident gives once at a standing (3043 A).
  for (const [residentId, standings] of Object.entries(gifts.standing ?? {})) {
    if (!residentIds.has(residentId)) errors.push(`settlement.json: gifts.standing ma nieznanego mieszkańca ${residentId}`);
    for (const [standingId, potions] of Object.entries(standings)) {
      if (!data.settlement.standings.some((standing) => standing.id === standingId)) errors.push(`settlement.json: gifts.standing ${residentId} ma nieznany stopień ${standingId}`);
      for (const id of Object.keys(potions)) if (!data.professions.potions.some((potion) => potion.id === id)) errors.push(`settlement.json: gifts.standing ${residentId} ma nieznaną miksturę ${id}`);
    }
  }
  if (!standings.some((standing) => standing.id === gifts.from)) errors.push(`settlement.json: gifts.from to nieznany stopień ${gifts.from}`);
  if (gifts.relation.some((points, index) => index > 0 && points < gifts.relation[index - 1])) errors.push('settlement.json: gifts.relation nie może maleć z rzadkością');
  return errors;
}

// The Wieże (src/engine/towers.js; DECISIONS.md, "Nowe Wieże: przebudowa"):
// every floor a fixed group of creatures of the whole Bestiariusz, each of
// another land (1393 A), so the lands must have enough ordinary creatures
// for the largest floor, elites for the elites' floors and champions for
// the champions' and the bosses' ones; the reference creature of the group
// factor an ordinary creature of a land; each tower's points of the strength
// by a growing floor, the strength never falling, its tail not below 0
// (1397 C).
function checkTowers(data) {
  const errors = [];
  const { floors, strength, group } = data.towers;
  const lands = data.regions
    .filter((region) => !region.soon)
    .map((region) => {
      const areas = region.areas;
      const ordinary = new Set(areas.flatMap((area) => [...(area.encounters ?? []), ...(area.tough ?? [])].flatMap((encounter) => encounter.monsters)));
      return { id: region.id, ordinary, elite: areas.some((area) => area.elite ?? region.elite), champion: areas.some((area) => area.champion) };
    });
  const withOrdinary = lands.filter((land) => land.ordinary.size > 0).length;
  const withElite = lands.filter((land) => land.elite).length;
  const withChampion = lands.filter((land) => land.champion).length;
  if (floors.size[0] > floors.size[1]) errors.push(`towers.json: floors.size od ${floors.size[0]} do ${floors.size[1]}`);
  if (floors.guards[0] > floors.guards[1]) errors.push(`towers.json: floors.guards od ${floors.guards[0]} do ${floors.guards[1]}`);
  if (withOrdinary < floors.size[1]) errors.push(`towers.json: ${floors.size[1]} stworów piętra z różnych krain, a krain ze zwykłymi stworami jest ${withOrdinary}`);
  if (withElite < 1) errors.push('towers.json: żadna kraina nie ma elity dla pięter elity');
  if (withChampion < floors.bossChampions) errors.push(`towers.json: ${floors.bossChampions} czempionów piętra z różnych krain, a krain z czempionem jest ${withChampion}`);
  if (withOrdinary < floors.guards[1] + 1) errors.push(`towers.json: obstawa czempiona do ${floors.guards[1]} stworów z różnych krain, a krain ze zwykłymi stworami jest ${withOrdinary}`);
  if (!lands.some((land) => land.ordinary.has(group.reference))) errors.push(`towers.json: group.reference ${group.reference} nie jest zwykłym stworem żadnej krainy`);
  for (const { id } of data.towers.towers) {
    const points = strength.points[id];
    if (!points) {
      errors.push(`towers.json: strength.points nie ma wieży "${id}"`);
      continue;
    }
    points.forEach(([floor, power], index) => {
      if (index === 0) return;
      const [before, was] = points[index - 1];
      if (floor <= before) errors.push(`towers.json: strength.points.${id}: piętra muszą rosnąć (${before}, ${floor})`);
      if (power < was) errors.push(`towers.json: strength.points.${id}: siła nie może maleć (piętro ${floor})`);
    });
  }
  if (data.towers.levelCap < data.towers.firstFloorLevel) errors.push(`towers.json: levelCap ${data.towers.levelCap} niższy niż firstFloorLevel ${data.towers.firstFloorLevel}`);
  // More gold by the floor's level (loot.goldCurve, classLevelFactor): by
  // rising level, never less than without it.
  const goldCurve = data.towers.loot.goldCurve ?? [];
  if (goldCurve.some(([level], index) => index > 0 && level <= goldCurve[index - 1][0])) errors.push('towers.json: loot.goldCurve musi rosnąć po poziomie piętra');
  if (goldCurve.some(([, factor]) => factor < 1)) errors.push('towers.json: loot.goldCurve nie może zmniejszać złota (mnożnik poniżej 1)');
  // Floor 1 is the level the towers open at, so the first floor is open
  // to every character that may enter (0.2.11).
  const unlock = data.unlocks.find((one) => one.id === 'towers');
  if (unlock && unlock.level !== data.towers.firstFloorLevel) {
    errors.push(`towers.json: firstFloorLevel ${data.towers.firstFloorLevel} różny od poziomu odblokowania Wież (${unlock.level}, unlocks.json)`);
  }
  // Who climbs (src/server/towers.js, climbersFor): `members` the players,
  // the character entering counted, `size` all the fighters on its side,
  // players and companions together, each from the fewest to the most. The
  // players fit among the fighters, and without companions the fighters
  // are the players alone (the Wieża Drużyn with companions alone since
  // 10.11.2026: size [2, 3], members [1, 3]).
  for (const tower of data.towers.towers) {
    const [fewest, most] = tower.members;
    const [least, largest] = tower.size;
    if (fewest > most) errors.push(`towers.json: ${tower.id}: members od ${fewest} do ${most}`);
    if (least > largest) errors.push(`towers.json: ${tower.id}: size od ${least} do ${largest}`);
    if (most > largest) errors.push(`towers.json: ${tower.id}: members[1] (${most}) większe niż size[1] (${largest})`);
    if (fewest > least) errors.push(`towers.json: ${tower.id}: members[0] (${fewest}) większe niż size[0] (${least})`);
    if (!tower.companions && (least !== fewest || largest !== most)) errors.push(`towers.json: ${tower.id}: bez towarzyszy size musi być równe members`);
  }
  // The loot's tables by the floor (towerMaterialRarities,
  // towerItemRarities; 1395 A): known rarities, steps by a growing
  // fromFloor, the first from floor 1. A material piece is never below its
  // creature's species rarity, so a step's lowest rarity stands for the
  // creature's own, and the page names the others as the chances of a
  // rarer piece (src/client/screens/towers.js): each of them must be rarer
  // than every ordinary creature's species rarity.
  const order = data.rarities.map((rarity) => rarity.id);
  const ordinary = data.monsters.filter((monster) => !monster.elite && !monster.champion);
  const commonest = Math.max(...ordinary.map((monster) => order.indexOf(monster.rarity)));
  for (const [key, steps] of [['loot.materials.rarities', data.towers.loot.materials.rarities], ['loot.items', data.towers.loot.items ?? []]]) {
    if (steps[0]?.fromFloor !== 1) errors.push(`towers.json: ${key} musi zaczynać się od piętra 1`);
    steps.forEach((step, index) => {
      if (index > 0 && step.fromFloor <= steps[index - 1].fromFloor) errors.push(`towers.json: fromFloor w ${key} musi rosnąć`);
      const indexes = Object.keys(step.rarities).map((id) => order.indexOf(id));
      if (indexes.includes(-1)) errors.push(`towers.json: ${key} od piętra ${step.fromFloor} ma nieznaną rzadkość`);
      else if (key === 'loot.materials.rarities' && indexes.some((one) => one !== Math.min(...indexes) && one <= commonest)) {
        errors.push(`towers.json: ${key} od piętra ${step.fromFloor}: rzadkości ponad najniższą muszą być rzadsze od materiału każdego zwykłego stwora (${order[commonest]})`);
      }
    });
  }
  return errors;
}

// The Portale Systemu (src/engine/portals.js): each portal has an id of
// its own and pays what it says: gold alone, or a camp resource that
// exists, or parts that exist, by stage (parts: the first from stage 1,
// each next from a higher one, 1451 A), or materials, from where (from) and
// how many at least (piecesEvery, 1452 A) only of a portal of materials;
// and more loot by stage (lootCurve), never less.
function checkPortals(data) {
  const errors = [];
  const resources = new Set(data.resources.map((resource) => resource.id));
  const parts = new Set(data.materials.parts.map((part) => part.id));
  const ids = new Set();
  for (const portal of data.portals.portals) {
    if (ids.has(portal.id)) errors.push(`portals.json: portal ${portal.id} jest dwa razy`);
    ids.add(portal.id);
    if ((portal.loot === 'resource') !== (portal.resource !== undefined) || (portal.resource !== undefined && !resources.has(portal.resource))) errors.push(`portals.json: portal ${portal.id}: zasób tylko w portalu zasobu, i znany`);
    const steps = portal.parts ?? [];
    if ((portal.loot === 'part') !== (portal.parts !== undefined) || steps.some((step) => !parts.has(step.part))) errors.push(`portals.json: portal ${portal.id}: części tylko w portalu części, i znane`);
    if (steps.length > 0 && (steps[0].from !== 1 || steps.some((step, index) => index > 0 && step.from <= steps[index - 1].from))) errors.push(`portals.json: portal ${portal.id}: pierwsza część od stopnia 1, każda następna od wyższego`);
    if (portal.from !== undefined && portal.loot !== 'material') errors.push(`portals.json: portal ${portal.id}: from tylko w portalu materiałów`);
    if (portal.piecesEvery !== undefined && portal.loot !== 'material') errors.push(`portals.json: portal ${portal.id}: piecesEvery tylko w portalu materiałów`);
    // A curve of more loot by stage (lootCurve, classLevelFactor): by
    // rising stage, never less than a stage's worth.
    const curve = portal.lootCurve ?? [];
    if (curve.some(([stage], index) => index > 0 && stage <= curve[index - 1][0])) errors.push(`portals.json: portal ${portal.id}: lootCurve musi rosnąć po stopniu`);
    if (curve.some(([, factor]) => factor < 1)) errors.push(`portals.json: portal ${portal.id}: lootCurve nie może zmniejszać łupu (mnożnik poniżej 1)`);
  }
  return errors;
}

// The Labirynt Systemu and the Rdzeń (src/engine/labyrinth.js, core.js;
// 850–866): the three levels and Piekielny last, its creatures twice as
// strong as the third's (854 A); the rarities of the guardians' Artefakty
// known, every room's kind there with a weight but the guardian's, the
// first row's kind one of them, the map's ranges in order; the Rdzeń's
// elements exactly the game's eight, each with traits there are and its
// resonance a trait of its own with a value for each count, growing; the
// stat traits of a stat there is (or the class's main one, "main"); a size
// with no more traits than every element has; a break's Odłamki and a range
// of the numbers for every rarity, the ranges rising with the rarities and
// never overlapping, a cost for each level of upgrade, and the Wieże's
// Artefakt of a level there is; „Idź dalej sam”'s order of the blessings
// (walk, #391) each of them once.
function checkLabyrinth(data, { stats, elements, rarities }) {
  const errors = [];
  const rules = data.labyrinth;
  const where = 'labyrinth.json';
  const levels = rules.levels;
  if (levels.filter((level) => level.hell).length !== 1 || !levels.at(-1).hell) errors.push(`${where}: Piekielny (hell) musi być jeden i ostatni`);
  const third = levels[levels.length - 2];
  const hell = levels.at(-1);
  if (third && hell && hell.strength.some((value, index) => Math.abs(value - 2 * third.strength[index]) > 1e-9)) {
    errors.push(`${where}: stwory Piekielnego muszą być dwa razy mocniejsze niż na poziomie ${third.id} (854 A)`);
  }
  const levelIds = uniqueIds(errors, where, levels);
  for (const level of levels) {
    for (const rarity of Object.keys(level.artifact)) if (!rarities.has(rarity)) errors.push(`${where}: poziom ${level.id} ma nieznaną rzadkość "${rarity}"`);
  }
  const rooms = new Map(rules.rooms.map((room) => [room.id, room]));
  for (const id of ['fight', 'elite', 'treasure', 'spring', 'altar', 'merchant', 'guardian']) {
    const room = rooms.get(id);
    if (!room) errors.push(`${where}: brak komnaty "${id}"`);
    else if ((id === 'guardian') !== (room.weight === undefined)) errors.push(`${where}: komnata ${id}: waga ma każda poza strażnikiem`);
  }
  if (!rooms.get(rules.map.firstRow)?.weight) errors.push(`${where}: map.firstRow "${rules.map.firstRow}" to nie komnata z wagą`);
  for (const key of ['rooms', 'links']) if (rules.map[key][0] > rules.map[key][1]) errors.push(`${where}: map.${key} od większej do mniejszej`);
  if (rules.map.eliteFromRow > rules.map.rows) errors.push(`${where}: map.eliteFromRow za rzędami poziomu`);
  const blessingIds = uniqueIds(errors, `${where} (błogosławieństwa)`, rules.blessings);
  // „Idź dalej sam” through the whole Labirynt (#391): its order of the
  // blessings names each of them, so that it never takes one at random.
  for (const id of rules.walk.blessings) if (!blessingIds.has(id)) errors.push(`${where}: walk.blessings ma nieznane błogosławieństwo "${id}"`);
  for (const id of blessingIds) if (!rules.walk.blessings.includes(id)) errors.push(`${where}: walk.blessings nie ma błogosławieństwa "${id}"`);
  const core = rules.core;
  const traits = new Map(core.traits.map((trait) => [trait.id, trait]));
  uniqueIds(errors, `${where} (cechy)`, core.traits);
  for (const trait of core.traits) {
    if ((trait.kind === 'stat') !== (trait.stat !== undefined)) errors.push(`${where}: cecha ${trait.id}: statystykę ma tylko cecha kind "stat"`);
    if (trait.stat !== undefined && trait.stat !== 'main' && !stats.has(trait.stat)) errors.push(`${where}: cecha ${trait.id} ma nieznaną statystykę "${trait.stat}"`);
  }
  const coreElements = uniqueIds(errors, `${where} (żywioły Rdzenia)`, core.elements);
  for (const id of elements) if (!coreElements.has(id)) errors.push(`${where}: Rdzeń nie ma żywiołu "${id}"`);
  for (const id of coreElements) if (!elements.has(id)) errors.push(`${where}: nieznany żywioł Rdzenia "${id}"`);
  const fewestTraits = Math.min(...core.elements.map((element) => element.traits.length));
  for (const element of core.elements) {
    for (const id of element.traits) if (!traits.has(id)) errors.push(`${where}: żywioł ${element.id} ma nieznaną cechę "${id}"`);
    if (!element.traits.includes(element.resonance.trait)) errors.push(`${where}: rezonans żywiołu ${element.id} podnosi cechę spoza jego cech`);
    if (element.resonance.values.length !== core.resonance.counts.length) errors.push(`${where}: rezonans żywiołu ${element.id} ma ${element.resonance.values.length} progów, a counts ${core.resonance.counts.length}`);
    if (element.resonance.values.some((value, index) => index > 0 && value <= element.resonance.values[index - 1])) errors.push(`${where}: rezonans żywiołu ${element.id} musi rosnąć`);
  }
  for (const size of core.sizes) if (size.traits > fewestTraits) errors.push(`${where}: rozmiar ${size.id} ma więcej cech niż żywioły`);
  for (const id of rarities) if (core.break[id] === undefined) errors.push(`${where}: rozbicie nie ma Odłamków rzadkości "${id}"`);
  // The ranges of the Artefakty's numbers (core.ranges): one for every
  // rarity, from its bottom up to its top, each above the one below it in
  // the game's order of rarities, so they never overlap.
  for (const id of Object.keys(core.ranges)) if (!rarities.has(id)) errors.push(`${where}: ranges ma nieznaną rzadkość "${id}"`);
  let below = null;
  for (const { id } of data.rarities) {
    const range = core.ranges[id];
    if (!range) {
      errors.push(`${where}: ranges nie ma zakresu rzadkości "${id}"`);
      continue;
    }
    if (range[0] > range[1]) errors.push(`${where}: zakres rzadkości ${id} od większej do mniejszej`);
    if (below && range[0] <= below.range[1]) errors.push(`${where}: zakres rzadkości ${id} musi zaczynać się powyżej zakresu ${below.id}`);
    below = { id, range };
  }
  if (core.upgrade.costs.length !== core.upgrade.max) errors.push(`${where}: upgrade.costs musi mieć ${core.upgrade.max} kosztów`);
  // The Synteza (#422): by a whole number of Artefakty, at least two, and
  // at most a whole number of times as many.
  const { synthesis } = core;
  if (!Number.isInteger(synthesis?.count) || synthesis.count < 2) errors.push(`${where}: synthesis.count musi być liczbą całkowitą od 2`);
  else if (!Number.isInteger(synthesis.most) || synthesis.most < synthesis.count || synthesis.most % synthesis.count !== 0) errors.push(`${where}: synthesis.most musi być wielokrotnością synthesis.count`);
  if (!levelIds.has(core.tower.level)) errors.push(`${where}: tower.level "${core.tower.level}" to nie poziom Labiryntu`);
  return errors;
}

// Talia Systemu (src/engine/cards.js; 871–877): the three types of the
// creatures' attacks, each beating another, all three beaten once; every
// rarity of the game with its might; the starter deck and every tier's deck
// a whole deck of cards, each a creature living in a land, once, at a level
// up to the top, the starter's ordinary creatures, four of each type (874 A);
// the tiers' first win a rarity some card has; a hero for each class, its
// power a number for each stage, and the words of its number where it has
// one ({power}); the host a resident of the Osada.
function checkCards(data, { rarities }) {
  const errors = [];
  const rules = data.cards;
  const where = 'cards.json';
  if (!rules) return errors;
  const types = uniqueIds(errors, `${where} (typy)`, rules.types);
  const scalings = new Set(data.monsters.map((monster) => monster.attack.scaling));
  for (const type of rules.types) {
    if (!types.has(type.target) || type.target === type.id) errors.push(`${where}: typ ${type.id} musi bić inny typ, a bije "${type.target}"`);
  }
  if (new Set(rules.types.map((type) => type.target)).size !== rules.types.length) errors.push(`${where}: każdy typ musi być bity przez dokładnie jeden typ`);
  for (const scaling of scalings) if (!types.has(scaling)) errors.push(`${where}: stwory atakują statystyką "${scaling}", której nie ma wśród typów`);
  uniqueIds(errors, `${where} (linie)`, rules.lines);
  for (const id of rarities) if (rules.stats.rarity[id] === undefined) errors.push(`${where}: stats.rarity nie ma rzadkości "${id}"`);
  for (const id of Object.keys(rules.stats.rarity)) if (!rarities.has(id)) errors.push(`${where}: stats.rarity ma nieznaną rzadkość "${id}"`);
  if (rules.stats.shapeRange[0] > rules.stats.shapeRange[1]) errors.push(`${where}: stats.shapeRange od większej do mniejszej`);
  // The creatures living in a land: those of the regions' places, their
  // elites and champions, and the regions' elites.
  const living = new Set();
  for (const region of data.regions) {
    if (region.elite) living.add(region.elite);
    for (const area of region.areas) {
      for (const encounter of [...(area.encounters ?? []), ...(area.tough ?? [])]) for (const id of encounter.monsters) living.add(id);
      for (const id of [area.elite, area.champion]) if (id) living.add(id);
    }
  }
  const byId = new Map(data.monsters.map((monster) => [monster.id, monster]));
  const deck = (owner, ids) => {
    if (ids.length !== rules.deckSize) errors.push(`${where}: ${owner} ma ${ids.length} kart, a talia to ${rules.deckSize}`);
    if (new Set(ids).size !== ids.length) errors.push(`${where}: ${owner} ma jakąś kartę dwa razy`);
    for (const id of ids) if (!living.has(id)) errors.push(`${where}: ${owner}: "${id}" to nie stwór żyjący w krainach`);
  };
  deck('starter', rules.starter.monsters);
  for (const id of rules.starter.monsters) {
    const monster = byId.get(id);
    if (monster && (monster.elite || monster.champion)) errors.push(`${where}: talia startowa ma tylko zwykłe stwory, a "${id}" nim nie jest (874 A)`);
  }
  for (const type of rules.types) {
    const count = rules.starter.monsters.filter((id) => byId.get(id)?.attack.scaling === type.id).length;
    if (count !== rules.deckSize / rules.types.length) errors.push(`${where}: talia startowa ma ${count} kart typu ${type.id}, a powinna ${rules.deckSize / rules.types.length}`);
  }
  const tiers = uniqueIds(errors, `${where} (stopnie)`, rules.host.tiers);
  if (tiers.size === 0) errors.push(`${where}: Szczęsny potrzebuje choć jednego stopnia`);
  const materialRarity = new Map(data.monsters.map((monster) => [monster.id, monster.rarity]));
  for (const tier of rules.host.tiers) {
    deck(`stopień ${tier.id}`, tier.cards.map((card) => card.monster));
    for (const card of tier.cards) if (card.level > rules.stats.maxLevel) errors.push(`${where}: stopień ${tier.id}: karta ${card.monster} ponad najwyższy poziom ${rules.stats.maxLevel}`);
    if (!rarities.has(tier.firstWin.rarity)) errors.push(`${where}: stopień ${tier.id}: nieznana rzadkość karty za pierwszą wygraną "${tier.firstWin.rarity}"`);
    else if (![...living].some((id) => (materialRarity.get(id) ?? data.rarities[0].id) === tier.firstWin.rarity)) errors.push(`${where}: stopień ${tier.id}: żadna karta nie ma rzadkości "${tier.firstWin.rarity}"`);
  }
  const heroes = uniqueIds(errors, `${where} (bohaterowie)`, rules.heroes);
  for (const cls of data.classes) if (!heroes.has(cls.id)) errors.push(`${where}: klasa ${cls.id} nie ma umiejętności bohatera (872 A)`);
  for (const hero of rules.heroes) {
    if (!data.classes.some((cls) => cls.id === hero.id)) errors.push(`${where}: bohater ${hero.id} to nie klasa`);
    const words = [hero.text, hero.plus ?? ''].join(' ');
    if (hero.power.some((power) => power > 0) && !words.includes('{power}')) errors.push(`${where}: bohater ${hero.id} ma liczbę (power), której słowa nie podają ({power})`);
    if (hero.plus && hero.power[0] > 0) errors.push(`${where}: bohater ${hero.id}: plus jest dla umiejętności bez liczby przed ewolucją`);
  }
  if (!data.settlement.residents.some((resident) => resident.id === rules.host.resident)) errors.push(`${where}: host.resident "${rules.host.resident}" to nie mieszkaniec Osady`);
  // The residents' tables (904 B): each a resident of the Osada with a place
  // of its own, not Szczęsny, a whole deck at levels up to the top, after a
  // tier there is, its stake between that tier's and the next one's (above
  // the top tier's for the strongest), and an icon the page has.
  const tables = uniqueIds(errors, `${where} (stoły mieszkańców)`, rules.residents.tables);
  const icons = new Set([...readFileSync(new URL('icons.js', CLIENT_DIR), 'utf8').matchAll(/^ {2}'?([a-z][a-z-]*)'?: \[/gm)].map((match) => match[1]));
  if (rules.residents.shown > rules.deckSize) errors.push(`${where}: residents.shown (${rules.residents.shown}) ponad talię (${rules.deckSize})`);
  for (const table of rules.residents.tables) {
    const owner = `mieszkaniec ${table.id}`;
    if (table.id === rules.host.resident) errors.push(`${where}: ${owner} to Szczęsny, który gra stopniami`);
    if (!data.settlement.residents.some((resident) => resident.id === table.id)) errors.push(`${where}: ${owner} to nie mieszkaniec Osady`);
    else if (!data.settlement.places.some((place) => place.resident === table.id)) errors.push(`${where}: ${owner} nie ma miejsca w Osadzie, w którym by grał`);
    deck(owner, table.cards.map((card) => card.monster));
    for (const card of table.cards) if (card.level > rules.stats.maxLevel) errors.push(`${where}: ${owner}: karta ${card.monster} ponad najwyższy poziom ${rules.stats.maxLevel}`);
    const below = rules.host.tiers[table.after - 1];
    const above = rules.host.tiers[table.after];
    if (!below) errors.push(`${where}: ${owner}: after ${table.after} to nie stopień Szczęsnego`);
    else if (!(table.stake > below.stake && (!above || table.stake < above.stake))) {
      errors.push(`${where}: ${owner}: stawka ${table.stake} nie leży między stopniami ${table.after} (${below.stake}) i ${table.after + 1} (${above?.stake ?? '–'})`);
    }
    if (!icons.has(table.icon)) errors.push(`${where}: ${owner}: nieznana ikona "${table.icon}" (src/client/icons.js)`);
  }
  if (tables.size === 0) errors.push(`${where}: mieszkańcy nie mają stołów`);
  // The words of the cards as goods (src/server/card-goods.js and the
  // Skrzynia Konta's, the Targowisko's and the Wymiana's screens): each
  // names what the game fills in.
  const chestWords = {
    card: ['name'],
    effect: ['name'],
    collection: ['count'],
    copies: ['count'],
    putHave: ['count', 'level'],
    putLeft: ['level'],
    putDeck: ['deck'],
    putDecks: ['decks'],
    putButton: ['count'],
    putDone: ['name', 'count'],
    ownSome: ['count'],
    haveLevel: ['level'],
    takeChest: ['count'],
    takeNew: ['level'],
    takeHave: ['have', 'level'],
    takeTop: ['level'],
    takeButton: ['count'],
    takeDone: ['name', 'level'],
    marketHave: ['level', 'count'],
    fewer: ['count'],
    only: ['count'],
  };
  for (const [key, words] of Object.entries(chestWords)) {
    for (const word of words) if (!rules.texts.goods?.[key]?.includes(`{${word}}`)) errors.push(`${where}: texts.goods.${key} nie ma {${word}}`);
  }
  return errors;
}

// The Salon Gier (answers 523–526): its host lives in the Osada, in a place
// on the board, with a greeting for each standing; a stake's chance stays a
// chance up to the top stake; a prize is worth more than the top stake and
// less than a win costs on average (1 / chancePerGold), so the Wheel never
// gives back more gold than it takes; the rarities exist, and the words the
// game fills in name their {…} and forms for a woman and a man ([a|b]).
function checkCasino(data) {
  const errors = [];
  const { casino, residents, places, standings } = data.settlement;
  if (!casino) return errors;
  const host = residents.find((resident) => resident.id === casino.resident);
  if (!host) errors.push(`settlement.json: casino.resident to nieznany mieszkaniec ${casino.resident}`);
  else if (host.greetings.length !== standings.length) errors.push(`settlement.json: gospodarz Salonu ${host.id} musi mieć powitanie na każdy stopień relacji`);
  if (!places.some((place) => place.resident === casino.resident)) errors.push(`settlement.json: gospodarz Salonu ${casino.resident} nie ma miejsca na planszy`);
  const { wheel, lottery, texts } = casino;
  // The Wheel's one pool of the day (4.11.2026): the four tiers once each,
  // their chances with that of nothing adding up to 1 at the lowest stake
  // and at the highest, no better chance of nothing at a higher stake (586),
  // and known rarities.
  const rarities = data.rarities.map((rarity) => rarity.id);
  const tierIds = wheel.tiers.map((tier) => tier.id);
  for (const id of ['weak', 'fair', 'good', 'great']) if (tierIds.filter((one) => one === id).length !== 1) errors.push(`settlement.json: casino.wheel.tiers potrzebuje progu ${id} dokładnie raz`);
  for (const end of ['low', 'high']) {
    const sum = wheel.none[end] + wheel.tiers.reduce((total, tier) => total + tier[end], 0);
    if (Math.abs(sum - 1) > 1e-9) errors.push(`settlement.json: casino.wheel: none.${end} i szanse progów (${end}) muszą dawać razem 1, a dają ${sum}`);
  }
  if (wheel.none.high > wheel.none.low) errors.push('settlement.json: casino.wheel.none.high nie może być większe niż none.low: wyższa stawka nie zmniejsza szansy na wygraną');
  for (const key of ['topRarity', 'goodRarity', 'greatRarity', 'mythicRarity']) if (!rarities.includes(wheel[key])) errors.push(`settlement.json: casino.wheel.${key} to nieznana rzadkość ${wheel[key]}`);
  for (const id of wheel.fairRarities) if (!rarities.includes(id)) errors.push(`settlement.json: casino.wheel.fairRarities ma nieznaną rzadkość ${id}`);
  for (const key of ['weakMaterials', 'fairMaterials']) if (wheel[key][0] > wheel[key][1]) errors.push(`settlement.json: casino.wheel.${key}: od nie może być więcej niż do`);
  // What lies in the pool from a level on: the goods no more than a tier has
  // places for, food that there is, and materials of known rarities.
  const countOf = (id) => wheel.tiers.find((tier) => tier.id === id)?.count ?? 0;
  if (wheel.goods.fair.length !== countOf('fair')) errors.push('settlement.json: casino.wheel.goods.fair ma mieć tyle nagród, ile próg fair');
  if (wheel.goods.weak.length > countOf('weak')) errors.push('settlement.json: casino.wheel.goods.weak ma więcej nagród niż próg weak');
  const food = new Set([...data.professions.potions, ...data.professions.dishes].map((one) => one.id));
  for (const id of wheel.goods.food.never) if (!food.has(id)) errors.push(`settlement.json: casino.wheel.goods.food.never: nieznana mikstura albo potrawa ${id}`);
  for (const { rarity } of [...wheel.materials, wheel.shoes.material]) if (!rarities.includes(rarity)) errors.push(`settlement.json: casino.wheel: nieznana rzadkość materiału ${rarity}`);
  if (lottery.base < 0 || lottery.ticket < 1) errors.push('settlement.json: casino.lottery potrzebuje ceny losu i bazy puli');
  // The ticket's multipliers (1453 A): ×1 first, as a ticket bought without
  // one is ×1, then each higher than the one before.
  if (lottery.multipliers[0] !== 1 || lottery.multipliers.some((multiplier, index) => index > 0 && multiplier <= lottery.multipliers[index - 1])) {
    errors.push('settlement.json: casino.lottery.multipliers zaczyna się od 1, a każdy następny jest większy');
  }
  const needs = {
    lotteryToday: ['pot', 'tickets'],
    lotteryTicket: ['multiplier'],
    lotteryWin: ['win'],
    lotteryBuy: ['multiplier', 'price'],
    lotteryHas: ['multiplier'],
    lotteryHasWin: ['win'],
    lotteryEarlier: ['date'],
    announce: ['name', 'gold'],
    announceMultiplied: ['name', 'gold', 'multiplier'],
    wheelHow: ['low', 'high', 'need', 'goods', 'legendary', 'mythic', 'divine'],
    wheelForPlace: ['place'],
    wheelStake: ['stake'],
    wheelSpin: ['stake'],
    wheelChance: ['chance'],
    wheelOdds: ['great', 'good', 'fair', 'weak', 'none'],
    shoesAbout: ['need'],
    shoesHave: ['have', 'need'],
    shoesSpare: ['more'],
    shoesFor: ['need'],
    shoesOnlyAbout: ['need'],
    shoesButton: ['need'],
    shoesTaken: ['prize'],
    won: ['prize'],
  };
  // A text, the lines of one or the rules of „Jak to działa?”.
  const wordsOf = (text) => [text].flat().map((one) => (typeof one === 'string' ? one : (one?.text ?? '')));
  for (const [key, words] of Object.entries(needs)) {
    for (const word of words) if (!wordsOf(texts[key]).join(' ').includes(`{${word}}`)) errors.push(`settlement.json: casino.texts.${key} nie ma {${word}}`);
  }
  for (const line of Object.values(texts).flatMap(wordsOf)) {
    if (line.replace(/\[[^[\]|]*\|[^[\]|]*\]/g, '').match(/[[\]|]/)) errors.push(`settlement.json: zła forma [kobieta|mężczyzna] w „${line}”`);
  }
  return errors;
}

// The width and the height of a PNG file of the page (src/client), from its
// header, or null when there is no such file.
// Szczodre Gody (winter.json, 1044): one reward for each day of the
// calendar, inside its month, a potion there is, a decoration with its
// picture (art/winter or, for those sold for Punkty Systemu, art/camp-decor,
// 76 × 76), its place in the camp and its category (#292), and the winter
// set's cosmetics, each of the event; the winter camp in the calendar's
// month, from its first day.
function checkWinter(data) {
  const errors = [];
  const { calendar, camp, decorations, decorationSpots = {}, decorationSpotsByLook = {}, decorationCategories = [] } = data.winter;
  const categories = new Set(decorationCategories.map((category) => category.id));
  const potions = new Set((data.professions.potions ?? []).map((potion) => potion.id));
  const cosmetics = new Map(data.cosmetics.items.map((item) => [item.id, item]));
  // The old boards (src/client/old-boards.js) keep the decorations of the look drawn on them.
  const campLooks = new Set(data.cosmetics.items.filter((item) => item.kind === 'campStyle' && !/^old(-|$)/.test(item.look)).map((item) => item.look));
  if (calendar.last < calendar.first) errors.push('winter.json: calendar.last przed calendar.first');
  if (calendar.days.length !== calendar.last - calendar.first + 1) errors.push(`winter.json: calendar.days ma ${calendar.days.length} dni, a od ${calendar.first} do ${calendar.last} jest ${calendar.last - calendar.first + 1}`);
  if (camp.month !== calendar.month || camp.first > calendar.first || camp.last < calendar.last) errors.push('winter.json: zimowy Obóz nie obejmuje dni kalendarza');
  calendar.days.forEach((day, index) => {
    const where = `winter.json: calendar.days[${index}]`;
    if (day.potion && !potions.has(day.potion)) errors.push(`${where}: nie ma mikstury ${day.potion}`);
    if (day.decoration && !decorations[day.decoration]) errors.push(`${where}: nie ma ozdoby ${day.decoration}`);
    for (const id of day.cosmetics ?? []) {
      if (cosmetics.get(id)?.event !== 'winter') errors.push(`${where}: ${id} to nie przedmiot zimowego zestawu (event: winter w cosmetics.json)`);
    }
  });
  for (const [id, decoration] of Object.entries(decorations)) {
    const size = pngSize(`art/winter/${decoration.art}.png`) ?? pngSize(`art/camp-decor/${decoration.art}.png`);
    if (!size) errors.push(`winter.json: ${id}: brak obrazka src/client/art/winter/${decoration.art}.png ani src/client/art/camp-decor/${decoration.art}.png`);
    else if (size.width !== 76 || size.height !== 76) errors.push(`winter.json: ${id}: obrazek ma ${size.width} × ${size.height}, a nie 76 × 76`);
    if (!decorationSpots[decoration.spot]) errors.push(`winter.json: ${id}: nie ma miejsca ${decoration.spot} w decorationSpots`);
    if (!data.camp.board.places[id]) errors.push(`camp.json: board.places: brak miejsca ozdoby ${id}`);
    if (!categories.has(decoration.category)) errors.push(`winter.json: ${id}: nie ma kategorii ${decoration.category} w decorationCategories`);
    if (decoration.price !== undefined && !decoration.description) errors.push(`winter.json: ${id}: ozdoba na sprzedaż bez opisu`);
    // A decoration on sale says what it is in each look of the whole camp,
    // which draws it anew, and only in looks there are (#292).
    for (const look of Object.keys(decoration.descriptionByLook ?? {})) {
      if (!campLooks.has(look)) errors.push(`winter.json: ${id}: descriptionByLook.${look}: nie ma takiego wyglądu Obozu (cosmetics.json, campStyle)`);
    }
    if (decoration.price !== undefined) {
      for (const look of campLooks) if (!decoration.descriptionByLook?.[look]) errors.push(`winter.json: ${id}: ozdoba na sprzedaż bez opisu w wyglądzie Obozu ${look}`);
    }
  }
  for (const id of Object.keys(data.camp.board.places)) if (!decorations[id]) errors.push(`camp.json: board.places: nie ma ozdoby ${id}`);
  // Each look of the whole camp has its picture on the shop's tile (src/client/camp-decorations.js).
  // A skin of one line of evolution names the line's first form, of its own class.
  for (const { id, kind, classId, line } of data.cosmetics.items) {
    const first = line === undefined ? null : data.evolutions.evolutions.find((one) => one.id === line);
    if (line !== undefined && (kind !== 'outfit' || !first || first.from || first.classId !== classId)) errors.push(`cosmetics.json: ${id}: line „${line}” to nie pierwsza forma linii klasy ${classId}`);
  }
  for (const { id, kind, look } of data.cosmetics.items) {
    if (kind === 'campStyle' && /^old-/.test(look) && !campLooks.has(look.slice(4))) errors.push(`cosmetics.json: ${id}: nie ma wyglądu Obozu ${look.slice(4)}, który miałby stare plansze`);
    if (kind === 'campStyle' && !pngSize(`art/camp-board/style-${look}.png`)) errors.push(`cosmetics.json: ${id}: brak obrazka src/client/art/camp-board/style-${look}.png`);
  }
  // A look's own names of the places name places there are (#292).
  for (const [look, names] of Object.entries(decorationSpotsByLook)) {
    for (const spot of Object.keys(names)) if (!decorationSpots[spot]) errors.push(`winter.json: decorationSpotsByLook.${look}: nie ma miejsca ${spot} w decorationSpots`);
  }
  // Each of the event's cosmetics comes from some day of the calendar.
  const given = new Set(calendar.days.flatMap((day) => day.cosmetics ?? []));
  for (const item of data.cosmetics.items) if (item.event === 'winter' && !given.has(item.id)) errors.push(`cosmetics.json: ${item.id}: żaden dzień kalendarza Szczodrych Godów go nie daje`);
  return errors;
}

function pngSize(file) {
  const url = new URL(file, CLIENT_DIR);
  if (!existsSync(url)) return null;
  const png = readFileSync(url);
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

// The Sklep Systemu (data/cosmetics.json): a frame's and a background's
// picture is there (art/cosmetics; an aura and a trail are drawn by the game), a frame's window and the points of its
// light lie inside its 180 × 240 picture, the light that needs points has
// them, a mount's look does not take the key of a Stajnia's mount, under
// which its trot would stand in walk.mounts (animations.json), and a pet's
// two sheets (art/pets) are there, each its frames side by side.
function checkCosmetics(data) {
  const errors = [];
  const FRAME = { width: 180, height: 240 };
  const where = (id) => `cosmetics.json: ${id}`;
  uniqueIds(errors, 'cosmetics', data.cosmetics.items);
  // The discounts (discounts.js): real days in their order, and goods the
  // shop sells: with a price of their own or in the calendar's sale. Since
  // the Fridays (friday-sale.js) the standing goods can be lowered too.
  uniqueIds(errors, 'cosmetics', data.cosmetics.discounts ?? []);
  const byId = new Map(data.cosmetics.items.map((item) => [item.id, item]));
  const real = (day) => new Date(`${day}T00:00:00Z`).toJSON()?.slice(0, 10) === day;
  for (const { id, from, until, goods } of data.cosmetics.discounts ?? []) {
    if (!real(from) || !real(until)) errors.push(`${where(id)}: nie ma takiego dnia`);
    else if (from > until) errors.push(`${where(id)}: from po until`);
    for (const good of goods) {
      const item = byId.get(good);
      if (!item) errors.push(`${where(id)}: nie ma przedmiotu ${good}`);
      else if (!item.price && !Object.hasOwn(data.winter.calendar.sale.prices, good)) errors.push(`${where(id)}: ${good} nie ma ceny, więc nie ma czego obniżyć`);
    }
  }
  const inside = ([x, y]) => x < FRAME.width && y < FRAME.height;
  const mounts = new Set([...(data.settlement.stable?.mounts ?? []), ...(data.settlement.stable?.kinds ?? [])].map((mount) => mount.id));
  for (const item of data.cosmetics.items) {
    // What comes with others comes with some that are sold, of its own kind.
    for (const other of item.needs ?? []) if (byId.get(other)?.kind !== item.kind || byId.get(other)?.price === undefined) errors.push(`cosmetics.json: ${item.id}: needs: ${other} to nie przedmiot tego rodzaju na sprzedaż`);
    // An aura and a trail have no picture: the game draws them.
    if ((item.kind === 'frame' || item.kind === 'background') && !existsSync(new URL(`art/cosmetics/${item.art}.png`, CLIENT_DIR))) {
      errors.push(`${where(item.id)}: brak obrazka src/client/art/cosmetics/${item.art}.png`);
    }
    // Days of its own on sale (limited-goods.js): real days, in their order.
    if (item.since && !real(item.since)) errors.push(`${where(item.id)}: since: nie ma takiego dnia`);
    if (item.sale) {
      const { from = item.sale.until, until } = item.sale;
      if (!real(from) || !real(until)) errors.push(`${where(item.id)}: sale: nie ma takiego dnia`);
      else if (from > until) errors.push(`${where(item.id)}: sale: from po until`);
      if (item.event || item.season) errors.push(`${where(item.id)}: sale nie idzie razem z event ani season, które mają swoje dni`);
    }
    if (item.kind === 'mountSkin' && (mounts.has(item.id) || mounts.has(item.art))) errors.push(`${where(item.id)} ma id albo obrazek wierzchowca ze Stajni`);
    if (item.kind === 'pet') {
      for (const key of ['walk', 'portrait']) {
        const { file, size, frames } = item.pet[key];
        const found = pngSize(file);
        if (!found) errors.push(`${where(item.id)}: brak arkusza src/client/${file}`);
        else if (found.width !== size * frames || found.height !== size) {
          errors.push(`${where(item.id)}: arkusz ${file} ma ${found.width} × ${found.height}, a ${frames} klatek po ${size} × ${size} to ${size * frames} × ${size}`);
        }
      }
      // Counted from the portrait's corner, the frame starts on the portrait.
      const { anchor, x, y } = item.pet.portrait;
      if (!anchor && !(x >= 0 && x < 96 && y >= 0 && y < 128)) errors.push(`${where(item.id)}: chowaniec poza portretem 96 × 128`);
    }
    if (item.kind !== 'frame') continue;
    const [left, top, right, bottom] = item.window;
    if (!(left < right && top < bottom && inside([right, bottom]))) errors.push(`${where(item.id)}: okno ramki musi leżeć w obrazku ${FRAME.width} × ${FRAME.height}`);
    const points = item.effect.points ?? [];
    if (points.some((point) => !inside(point))) errors.push(`${where(item.id)}: punkt animacji poza obrazkiem ${FRAME.width} × ${FRAME.height}`);
    if ((item.effect.kind === 'pulse') !== (points.length === 0)) errors.push(`${where(item.id)}: animacja ${item.effect.kind} ${item.effect.kind === 'pulse' ? 'nie ma punktów' : 'potrzebuje punktów'}`);
  }
  errors.push(...checkLiving(data));
  return errors;
}

// The epic skins (`living`, src/client/epic-fx.js): outfits behind their own
// switch, with a map as large as each of their pictures (tools/epic-maps.py),
// and with what is still to come of them told as it is (`unfinished`). Which of
// them is in the game hangs on EPIC_SKINS (epicSkinShown): only the test version
// may have "test", which shows those too whose day (`since`) the author has not
// named; and a day is named only for one that is whole.
export function checkLiving(data, game = varsOf()) {
  const errors = [];
  const epic = data.cosmetics.items.filter((item) => item.living);
  if (game.EPIC_SKINS === 'test') errors.push('wrangler.jsonc: EPIC_SKINS „test” pokazałoby graczom epickie skórki, których autor jeszcze nie wypuścił: w grze tylko „on” albo „off”');
  if (game.EPIC_SKINS === 'on' && !epic.some((item) => epicSkinShown(item, 'on'))) errors.push('wrangler.jsonc: EPIC_SKINS jest włączone w grze, a żadna epicka skórka nie ma jeszcze dnia premiery (since)');
  const tones = data.skins.skins.filter((skin) => skin.ramp).map((skin) => skin.id);
  for (const item of data.cosmetics.items) {
    if (!item.living && !item.unfinished) continue;
    const where = `cosmetics.json: ${item.id}`;
    if (item.kind !== 'outfit' || !item.living || item.switch !== 'epicSkins') errors.push(`${where}: living i unfinished ma tylko strój z przełącznikiem epicSkins`);
    const missing = new Set(item.unfinished ?? []);
    let toned = true;
    for (const appearance of ['female', 'male']) {
      for (const [kind, piece, width, height] of [['portraits', `portrait-${appearance}`, 96, 128], ['walkers', `walk-${appearance}`, 1024, 128], ['riders', `ride-${appearance}`, 96, 104]]) {
        const picture = `${kind}/${item.look}-${appearance}`;
        for (const file of [`art/${picture}.png`, `art/epic/${picture}.png`]) {
          const size = pngSize(file);
          if (missing.has(piece)) {
            if (size) errors.push(`${where}: ${piece} jest w unfinished, a obrazek src/client/${file} już jest`);
          } else if (!size) errors.push(`${where}: brak obrazka src/client/${file}`);
          else if (size.width !== width || size.height !== height) errors.push(`${where}: ${file} ma ${size.width} × ${size.height}, a nie ${width} × ${height}`);
        }
        const without = missing.has(piece) ? [] : tones.filter((tone) => !pngSize(`art/${picture}-${tone}.png`));
        if (without.length > 0) toned = false;
        if (without.length > 0 && !missing.has('tones')) errors.push(`${where}: brak odcieni ${picture}: ${without.join(', ')}`);
      }
    }
    if (toned && missing.has('tones')) errors.push(`${where}: tones jest w unfinished, a wszystkie odcienie już są`);
    if (item.unfinished && item.since) errors.push(`${where}: ma dzień premiery (since), a brakuje jeszcze: ${item.unfinished.join(', ')}`);
  }
  return errors;
}
