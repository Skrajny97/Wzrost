// The place of the brotherhoods over the API (brotherhood-place.js and
// brotherhood-work.js in the engine; DECISIONS.md, „Bractwa: zarządzanie na
// co dzień”, 3340 and 3346): the four huts of the Teren Bractw with their
// rooms and people, what goes wrong there and what the people ask, only
// where BROTHERHOODS is on (features.js). A
// character's place is made at the first look (startPlace, from the
// reputation held) and kept in a table of its own, brotherhood_places.
// Every change is saved in one batch with what it gives or takes, only
// while the place and the character are as read (atomic.js), so two taps
// give once.

import {
  achievementOf,
  acornsOf,
  aimRoom,
  answerTrouble,
  areFriends,
  askCost,
  askHours,
  askOf,
  atHand,
  atTable,
  beginWork,
  bookOf,
  bookPages,
  buildable,
  buildersFor,
  canUse,
  cargoOf,
  cargoesFor,
  carersFor,
  chaptersOf,
  chooseInScene,
  chooseWay,
  dearNow,
  dearer,
  drivenBy,
  driverOf,
  explorationGold,
  feastNear,
  feastOn,
  feedHouse,
  forHouse,
  gatherRoom,
  gearKey,
  giveBrew,
  giveCare,
  giveMedicine,
  giveTo,
  goodOf,
  goodPrice,
  handsFor,
  haveQuarrelled,
  haveSupper,
  hearTale,
  hearTaught,
  heartFills,
  heartsOf,
  helpsItself,
  houseNeeds,
  isAsAsked,
  isTired,
  keepFeast,
  knownKeys,
  learnFrom,
  leavesOf,
  leavesReady,
  likedOnTheWay,
  materialView,
  matesFor,
  meetAsk,
  minutesAnHour,
  moveTo,
  offersOf,
  onWagon,
  personOf,
  pileOf,
  placeAt,
  professionState,
  prospectOf,
  pupilOf,
  pupilsFor,
  questPeriod,
  roadFood,
  roadOf,
  roadsGathered,
  roadsMost,
  roadsOpen,
  roomHolds,
  roomIsShut,
  roomMakes,
  roomOf,
  roomPower,
  sceneWaits,
  sitesMost,
  skipAhead,
  startPlace,
  storeHolds,
  tableFood,
  takeIn,
  takeLeaf,
  taleGift,
  takeRoad,
  taleOf,
  talkTo,
  talkers,
  tradesOf,
  travellersFor,
  troubleOf,
  tryAhead,
  wagonBrings,
  wagonGathered,
  wagonHolds,
  wagonItem,
  wagonSetsOff,
  wagonWeek,
  waitingIn,
  waitsFrom,
  wantsHome,
  wayCost,
  wayGains,
  wayOf,
  wayPower,
  waysOpen,
  workCost,
  workersOf,
  isOnceAWeek,
  itemName,
  titleOf,
  itemRests,
  standingOf,
} from '../engine/index.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, equippedItems, keptAndLoaded, requirePlayer } from './characters.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { giftsWaiting, oldPerksUntil } from './fresh-start.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { addTo } from './professions.js';
import { OF_SESSION } from './sessions.js';
import { brotherhoodRows, brotherhoodsPanelWords, requireOpen, rewardGoods, rewardPaid, settlementOf } from './settlement.js';
import { testMode, testModeFor } from './test-mode.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const rules = () => content().brotherhoodPlace;
// Where a character keeps each kind of the rooms' goods and the wagon's.
const STORES = { herb: 'herbs', potion: 'potions', mineral: 'minerals', material: 'materials', part: 'parts', fish: 'pantry', crop: 'pantry', dish: 'pantry', resource: 'resources' };
const HOUSE = ['food', 'tools', 'medicine'];

function requireHuts(row) {
  if (!brotherhoodsOn() || !rules()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row, 'settlement');
}

// The narrator's day now, „2026-12-22” (Polish time), as the quests have it.
const dayOf = (now) => questPeriod('daily', now, content()).key;

// The character's own level and its Professions', which say what the rooms
// can make for it.
function levelsOf(row) {
  const professions = JSON.parse(row.professions ?? '{}');
  return { character: row.level, ...Object.fromEntries(content().professions.map(({ id }) => [id, professionState(professions, id).level])) };
}

// How far the character stands with each brotherhood, from 0 (settlement.js).
function standingsOf(row) {
  const { reputation = {} } = settlementOf(row);
  return Object.fromEntries(rules().huts.map(({ brotherhood }) => [brotherhood, standingOf(reputation[brotherhood] ?? 0, content()).index]));
}

// What a request reads of the place in one go with its character
// (requirePlayer in characters.js): the place as it was kept, no row before
// the first look, and the glades of the account's other characters, as some
// things come to one of them a week: a rare find, and on the wagon a gem, an
// item or anything legendary (brotherhood-wagon.js).
const KEPT = (whose) => `SELECT state, version FROM brotherhood_places WHERE character_id = ${whose.id}`;
const ACCOUNT = (whose) => `SELECT c.id, c.name, c.level, c.professions, json_object('reputation', json(COALESCE(json_extract(c.settlement, '$.reputation'), '{}')), 'before', json(COALESCE(json_extract(c.settlement, '$.before'), 'null'))) AS settlement, p.version, json_extract(p.state, '$.foundIn') AS foundIn, json_extract(p.state, '$.wagon') AS wagon
  FROM brotherhood_places p JOIN characters c ON c.id = p.character_id WHERE c.user_id = ${whose.account}`;

async function atPlace(context) {
  const db = context.env.DB;
  const { session, player, read } = await requirePlayer(context, (id) => [KEPT, ACCOUNT].map((sql) => db.prepare(sql(OF_SESSION)).bind(id)));
  requireHuts(player.row);
  const [[kept], account] = read.map((one) => one.results);
  return { session, player, row: player.row, others: account.filter((one) => one.id !== player.row.id).map(otherGlade), read: readPlace(kept, player.row, context.now) };
}

// Another glade of the account, as far as it matters here: whether its wagon
// is told to bring something of once a week (`waits`), or has it on the way
// or on the glade, and the week of the last that was taken off it (`only`).
// It is as it was at its last look, so a wagon that has left since still
// waits.
function otherGlade(one) {
  const wagon = JSON.parse(one.wagon);
  const whose = { levels: levelsOf(one), standings: standingsOf(one) };
  return { name: one.name, version: one.version, foundIn: one.foundIn, waits: isOnceAWeek(wagon.back, whose, content()), brings: Boolean(wagon.comes) && isOnceAWeek(wagon.comes.back, whose, content()), only: wagon.only ?? null };
}
// Only while the account's other glades are as they were read: none has been
// changed or begun since.
const othersSame = (db, row, others) =>
  assertion(db, '(SELECT COALESCE(SUM(p.version + 1), 0) FROM brotherhood_places p JOIN characters c ON c.id = p.character_id WHERE c.user_id = ? AND c.id <> ?) = ?', [row.user_id, row.id, others.reduce((sum, one) => sum + one.version + 1, 0)]);

// Whose the wagon's goods are, and whether those of once a week may come from
// the Monday it left on, and more of them by luck.
const wagonFor = (row, place, others) => ({
  levels: levelsOf(row),
  standings: place.standings,
  seed: String(row.id),
  once: others.every((one) => one.only === null || one.only !== place.wagon.comes?.week),
  alone: others.every((one) => !one.waits && !one.brings && (one.only === null || one.only !== place.wagon.comes?.week)),
});

// The place as it stands now: the one kept, with the hours counted since
// and who has come, or a new one. `version` is null for one not kept yet.
// `moved`: a look has to keep it, on a new day, with events met since, or
// when the dot at the Świat would show otherwise than by the place kept. The
// hours alone it need not: counted again from the same place they come to
// the same (brotherhood-work.js).
function readPlace(kept, row, now) {
  const day = dayOf(now);
  // The events of the brotherhoods met on explorations (hunts.js).
  const { meetings = [] } = settlementOf(row);
  const standings = standingsOf(row);
  if (kept) {
    const stored = JSON.parse(kept.state);
    const place = likedOnTheWay(placeAt(stored, { now, day, levels: levelsOf(row), seed: String(row.id), standings }, content()), meetings, content());
    return { place, version: kept.version, moved: place.day.id !== stored.day.id || place.meetings !== stored.meetings || !sameMarks(stored, marksOf(place), now) };
  }
  return { place: likedOnTheWay(startPlace({ now, day, levels: levelsOf(row), seed: String(row.id), standings }, content()), meetings, content()), version: null, moved: true };
}

// The moment something there waits for the player from (`waits`) and whether
// the house has the food for a feast's table (`feastFood`), kept with the
// place: the character's view reads these alone, for the dot at the Świat
// (gladeWaiting in characters.js).
const marksOf = (place) => ({ waits: waitsFrom(place, content()), feastFood: place.stores.food >= tableFood(place, content()) });
const waitsNow = (marks, now) => marks.waits !== null && marks.waits <= now;
const sameMarks = (kept, marks, now) => kept.feastFood === marks.feastFood && (kept.waits === marks.waits || (waitsNow(kept, now) && waitsNow(marks, now)));

// The writes that keep a place with its marks, only while the one read is
// still there.
function placeWrites(db, row, now, version) {
  const place = { ...now, ...marksOf(now) };
  if (version === null) return [db.prepare('INSERT INTO brotherhood_places (character_id, state) VALUES (?, ?)').bind(row.id, JSON.stringify(place))];
  return [
    assertion(db, '(SELECT version FROM brotherhood_places WHERE character_id = ?) = ?', [row.id, version]),
    db.prepare('UPDATE brotherhood_places SET state = ?, version = version + 1 WHERE character_id = ?').bind(JSON.stringify(place), row.id),
  ];
}

// The Księga Bractw's pages of a brotherhood in its master's window: the
// events met on explorations, of how many (brotherhood-book.js).
const bookView = (row, brotherhood) => ({ of: bookPages(brotherhood, content()), pages: bookOf(settlementOf(row).meetings ?? [], brotherhood, content()) });

// A good as the page shows it: its kind, its key for the picture and its
// name, a material's with the material itself.
function goodView({ kind, key, count = null }) {
  const game = content();
  const named = { herb: game.herbsById, potion: game.potionsById, mineral: game.mineralsById, part: game.partsById, fish: game.pantryById, crop: game.pantryById, dish: game.pantryById, resource: game.resourcesById }[kind];
  const material = kind === 'material' ? materialView(key, count ?? 1, game) : null;
  // So many of them in words, as the wagon's goods are told.
  const said = game.brotherhoodWords.cargo[kind === 'item' ? `item:${key}` : key];
  const rarity = material?.rarity ?? named?.[key]?.rarity ?? (kind === 'item' ? key : null);
  return { kind, key, name: material ? material.label : (named?.[key]?.name ?? said ?? null), ...(rarity && { rarity }), ...(material && { material }), ...(said && kind !== 'item' && { said }), ...(count !== null && { count }) };
}

// The seed of a room's next goods: the same till they are gathered, whatever
// else happens in the huts, so the good shown over the room stays there,
// grows and is the one it gives.
const roomSeed = (row, place, roomId) => `${row.id}:${roomId}:${place.rooms[roomId].round}`;

// What a room has ready to gather now: after some hours (`work.readyHours`),
// so nothing calls for a tap every few minutes.
const readyIn = (row, place, roomId, now) => (roomMakes(roomId, content()) && now - place.rooms[roomId].gathered >= rules().work.readyHours * HOUR ? waitingIn(place, roomId, goodsOptions(row, place, roomId), content()) : []);
// The character's level, the room's seed and the goods of its kind known,
// for whoever mixes them up.
const goodsOptions = (row, place, roomId) => ({ level: row.level, seed: roomSeed(row, place, roomId), known: knownKeys(roomOf(roomId, content()).kind, levelsOf(row), content()) });

// What a room can make for this character this week.
const offersIn = (row, place, roomId, now) =>
  offersOf(roomId, { roomLevel: place.rooms[roomId].level, levels: levelsOf(row), week: wagonWeek(now, content()), seed: String(row.id), any: roomOf(roomId, content()).kind === 'mineral' && wayPower(place, 'anyGem', content()) > 0 }, content());

// What of the Spiżarnia goes into the house's food, and how many portions
// one gives, the commonest goods first.
const FOOD = () => [['crop', content().crops], ['fish', content().fish], ['dish', content().dishes]];
function foodOf(row) {
  const held = JSON.parse(row.pantry ?? '{}');
  const { portions } = rules().house.food;
  return FOOD()
    .flatMap(([kind, list]) => list.map((good) => ({ id: good.id, kind, name: good.name, count: held[good.id] ?? 0, portions: portions[kind], level: good.level })))
    .filter((good) => good.count > 0)
    .sort((a, b) => a.level - b.level)
    .map(({ level, ...good }) => good);
}

// What of one good a character holds.
const heldOf = (row, column, key) => Math.floor(JSON.parse(row[column] ?? '{}')[key] ?? 0);

// What of a character's bag can be given to somebody: everything the rooms'
// people know what to do with, and the camp's ore.
const GIFTS = () => ({ herb: content().herbs, crop: content().crops, fish: content().fish, dish: content().dishes, potion: content().potions, mineral: content().minerals, resource: content().resources.filter((one) => one.id === 'iron-ore') });
const giftName = (key) => Object.values(GIFTS()).flat().find((good) => good.id === key)?.name ?? null;
const bagOf = (row) => {
  const held = {};
  return Object.entries(GIFTS()).flatMap(([kind, list]) => {
    const counts = (held[STORES[kind]] ??= JSON.parse(row[STORES[kind]] ?? '{}'));
    return list.filter((good) => counts[good.id] >= 1).map((good) => ({ kind, key: good.id, name: good.name, count: Math.floor(counts[good.id]) }));
  });
};

// A price (brotherhood-life.js) for this character: each thing it takes
// against what there is, and `takes`, what goes from which column. „Any” good
// of a kind is taken from the commonest up.
function priceOf(row, { goods, anyOf, resources = {}, gold = 0 }) {
  const costs = [];
  const takes = {};
  const take = (column, key, count) => count > 0 && ((takes[column] ??= {})[key] = (takes[column][key] ?? 0) + count);
  if (goods) {
    costs.push({ ...goodView({ kind: goods.kind, key: goods.key }), count: goods.count, held: heldOf(row, STORES[goods.kind], goods.key) });
    take(STORES[goods.kind], goods.key, goods.count);
  }
  if (anyOf) {
    const own = bagOf(row).filter((good) => good.kind === anyOf.kind);
    const held = own.reduce((sum, good) => sum + good.count, 0);
    costs.push({ kind: 'any', key: anyOf.kind, count: anyOf.count, held });
    let left = anyOf.count;
    for (const good of own) {
      const now = Math.min(left, good.count);
      take(STORES[good.kind], good.key, now);
      left -= now;
    }
  }
  for (const [key, count] of Object.entries(resources)) {
    costs.push({ kind: 'resource', key, name: content().resourcesById[key].name, count, held: heldOf(row, 'resources', key) });
    take('resources', key, count);
  }
  if (gold > 0) costs.push({ kind: 'gold', key: 'gold', count: Math.round(gold * explorationGold(row.level, content())), held: row.gold });
  return { costs, takes, gold: costs.find((cost) => cost.kind === 'gold')?.count ?? 0 };
}

// The write that takes a price from the character and gives it `gives` gold,
// only while the character is as read; none where nothing changes hands.
function payment(db, row, { costs, takes, gold }, gives = 0) {
  if (costs.some((cost) => cost.held < cost.count)) throw new ApiError(409, 'not_enough', 'Nie masz tego, czego potrzeba.');
  if (costs.length === 0 && gives === 0) return [];
  const sets = Object.entries(takes).map(([column, amounts]) => {
    let sql = column;
    const binds = [];
    for (const [key, count] of Object.entries(amounts)) {
      const path = `$."${key}"`;
      if (heldOf(row, column, key) > count) {
        sql = `json_set(${sql}, ?, json_extract(${column}, ?) - ?)`;
        binds.push(path, path, count);
      } else {
        sql = `json_remove(${sql}, ?)`;
        binds.push(path);
      }
    }
    return { sql: `, ${column} = ${sql}`, binds };
  });
  return [
    sameVersion(db, row),
    db.prepare(`UPDATE characters SET version = version + 1, gold = gold + ?${sets.map((one) => one.sql).join('')} WHERE id = ?`).bind(gives - gold, ...sets.flatMap((one) => one.binds), row.id),
  ];
}

// The house's stores a thing takes, against what there is.
const storeCosts = (place, stores) => Object.entries(stores).map(([key, count]) => ({ kind: 'store', key, count, held: Math.floor(place.stores[key]) }));
const enough = (costs) => costs.every((cost) => cost.held >= cost.count);

// What has gone wrong and the two ways out, with what each takes and who
// would go.
function troubleView(row, place) {
  const { trouble } = place;
  if (!trouble) return null;
  const game = content();
  const words = game.brotherhoodWords.troubles[trouble.id];
  return {
    id: trouble.id,
    room: trouble.room,
    person: trouble.person,
    says: trouble.person ? words.says.replace('{name}', personOf(trouble.person, game).name) : words.says,
    ways: troubleOf(trouble.id, game).ways.map((way, nth) => {
      const { stores, price } = wayCost(place, way, game);
      const costs = [...storeCosts(place, stores), ...priceOf(row, price).costs];
      const free = way.hands ? handsFor(place, way, game) : [];
      const shut = way.shut === 'here' ? trouble.room : way.shut;
      return { do: words.ways[nth].do, costs, gains: Object.entries(wayGains(place, way, game)).map(([key, count]) => ({ kind: 'store', key, count })), hands: way.hands ?? 0, free, quick: way.quick ?? [], who: way.who ?? [], tires: way.tires ?? 0, sleeps: way.sleeps ?? 0, rests: Boolean(way.rests), cures: Boolean(way.cures), potion: Boolean(way.gains?.potion), shut: shut && place.rooms[shut] ? roomOf(shut, game).name : null, enough: enough(costs) && free.length >= (way.hands ?? 0) };
    }),
  };
}

// What somebody asks of the player: the words, what it takes or how it is
// to be, how much of that is done, and their thanks once it is.
function askView(row, place, personId) {
  const ask = place.asks.find((one) => one.person === personId);
  if (!ask) return null;
  const game = content();
  const { need } = askOf(ask, game);
  const words = game.brotherhoodWords.people[personId].asks[ask.id];
  const cost = askCost(need);
  const costs = cost ? [...storeCosts(place, cost.stores), ...priceOf(row, cost.price).costs] : [];
  return { id: ask.id, says: words.says, need: words.need ?? null, button: words.button ?? null, costs, tap: Boolean(cost), enough: enough(costs), done: ask.done, now: isAsAsked(place, need, ask, game) === true, waits: Boolean(need.away) && ask.hours > 0, hours: ask.hours, of: askHours(need, game) };
}

// Somebody's scene with a choice, as it stands before the player chooses.
function sceneView(place, personId) {
  if (place.day.scenes >= rules().scene.perDay || !sceneWaits(place, personId, content())) return null;
  const { when, says, choices } = content().brotherhoodWords.people[personId].scene;
  const { glade = null, dark = 0, cold = false } = personOf(personId, content()).sceneAt ?? {};
  return { when, says, choices: choices.map((choice) => choice.you), glade, dark, cold };
}

// Who waits under the oak to be taken in: what they can do and where, and
// whom they like to work with or do not.
function guestView(place, id) {
  const game = content();
  const person = personOf(id, game);
  const named = (what) => rules().people.filter((one) => place.people[one.id] && (person[what].includes(one.id) || one[what].includes(id))).map((one) => one.name);
  return { id, name: person.name, trade: person.trade, rooms: rules().rooms.filter((room) => room.trades.includes(person.trade)).map((room) => ({ name: room.name, stands: Boolean(place.rooms[room.id]) })), friends: named('friends'), quarrels: named('quarrels') };
}

// One of a hut's two ways, as the page shows it.
const wayView = (id) => ({ id, ...content().brotherhoodWords.ways[id] });

// What a room is for in one word, for the page's texts: its goods' kind or
// the first of its powers.
const givesOf = (room) => room.kind ?? Object.keys(room.powers)[0];
const opensAt = (room, level) => room.opens[String(level)] ?? null;

// Everything that can be built now, for the page: a new room or a level of
// one, what it opens, what it takes against what there is, and how long.
function buildsOf(row, place) {
  if (place.sites.length >= sitesMost(place, content())) return [];
  const { stores, resources, hours } = workCost(place, content());
  const costs = [...storeCosts(place, stores), ...priceOf(row, { resources }).costs];
  return buildable(place, content()).map(({ room: roomId, level }) => {
    const room = roomOf(roomId, content());
    // Once everybody lives here a bed more is only for sleeping.
    const opens = room.powers?.beds && Object.keys(place.people).length === rules().people.length ? t('Więcej osób będzie mogło spać w tym samym czasie.') : opensAt(room, level);
    return { room: roomId, hut: room.hut, name: room.name, of: room.of, at: room.at, gives: givesOf(room), level, opens, hours, costs, enough: enough(costs) };
  });
}

// How a person would do in every room they can go to, theirs too.
const prospectsOf = (place, personId) =>
  Object.fromEntries(
    Object.keys(place.rooms).flatMap((roomId) => {
      const one = prospectOf(place, personId, roomId, content());
      return one ? [[roomId, one]] : [];
    }),
  );


// What a room with its people as they are now makes in a day, for each it
// could work for: the house's stores, the good chosen, and on the wagon goods
// worth so much gold on the market.
function aDayOf(row, place, roomId, pace) {
  const game = content();
  const minutes = minutesAnHour(place, roomId, pace, game) * 24;
  const { kind } = roomOf(roomId, game);
  const good = (key) => goodOf({ kind, key, minutes, level: row.level, seed: 'day' }, game)?.count ?? 0;
  return {
    house: Object.fromEntries(Object.entries(forHouse(place, roomId, minutes, game)).map(([store, count]) => [store, Math.round(count * 10) / 10])),
    you: good,
    wagon: Math.round(Math.min(wagonHolds(place, content()), onWagon(place, kind, minutes, game)) * explorationGold(row.level, game)),
  };
}

// The wagon's load as the player can weigh it: what it would bring in gold
// leaving now and on Monday, with the rooms that work for it as they are now,
// and what it could come back with instead, by Monday's load.
function loadView(row, place, pace, others) {
  const game = content();
  const holds = wagonHolds(place, game);
  // On the market it all fetches a little more with a hut's way (wagonMore).
  const more = 1 + wayPower(place, 'wagonMore', game);
  const gold = (hours) => Math.round(hours * more * explorationGold(row.level, game));
  const loading = Object.keys(place.rooms).filter((id) => place.rooms[id].aim === 'wagon' && roomMakes(id, game) && !helpsItself(place, id, game) && !roomIsShut(place, id));
  const aDay = loading.reduce((sum, id) => sum + onWagon(place, roomOf(id, game).kind, minutesAnHour(place, id, pace, game) * 24, game), 0);
  const load = Math.min(holds, place.wagon.load);
  const monday = Math.min(holds, load + (aDay * (wagonSetsOff(place, game) - place.at)) / DAY);
  return {
    load: load / holds,
    monday: monday / holds,
    gold: gold(load),
    goldMonday: gold(monday),
    full: monday >= holds - 1e-6,
    cargo: cargoesFor(levelsOf(row), game).map((back) => cargoView(row, place, back, monday * more, others)),
    // Whether another glade of the account shares what comes once a week.
    shared: others.length > 0,
  };
}

// A cargo to choose: what so many hours on the wagon come back as with it, a
// piece of it for the picture (`good`), with its rarity, the gold still
// lacking to the first piece, the chance of something better, from which
// standing with whom it is a rarity better, for how many Mondays yet there is
// no item, and whose wagon of the account brings its goods this week already.
function cargoView(row, place, back, hours, others) {
  const game = content();
  const { luck, better, cargo } = rules().wagon;
  const whose = { levels: levelsOf(row), standings: place.standings };
  const { good, rarity, price, lucky, once } = cargoOf(back, whose, game);
  const of = cargo[back]?.of;
  const enoughOf = hours >= price - 1e-9;
  return {
    back,
    goods: hours > 0 ? wagonBrings({ back, hours }, whose, game).map(goodView) : [],
    good: good && { ...goodView({ ...good, count: 1 }), ...(back === 'item' && { base: gearShown(row) }) },
    rarity,
    lacks: enoughOf ? 0 : Math.max(1, Math.round((price - hours) * explorationGold(row.level, game))),
    luck: lucky && { share: luck, rarity: lucky },
    better: of && (place.standings?.[of] ?? 0) < better ? { of, standing: game.settlement.standings[better].name } : null,
    weeks: back === 'item' ? cargo.item.weeks : null,
    rests: back === 'item' ? itemRests(place) : 0,
    taken: once ? (others.find((one) => one.waits)?.name ?? null) : null,
  };
}
// The weapon of the character's class, for the picture of an item to come.
function gearShown(row) {
  const key = gearKey(row.class_id, row.evolution, content());
  const own = content().bases.filter((base) => base.slot === 'weapon' && canUse(base.id, key, content(), row.class_level));
  return own.at(-1)?.id ?? null;
}

// When a room that works for the player will be full, with its people as they
// are now; null where it is already, or works for somebody else.
function fullAt(place, roomId, pace) {
  const record = place.rooms[roomId];
  const left = roomHolds(place, roomId, content()) - pileOf(record);
  const made = minutesAnHour(place, roomId, pace, content());
  return record.aim === 'you' && record.make && made > 0 && left > 1e-9 ? place.at + Math.ceil(left / made) * HOUR : null;
}

// What the glade goes without for a day while somebody is on the road: their
// room, and what it would give with them and does not without them.
function missedOf(row, place, id, pace) {
  const game = content();
  const { room: roomId } = place.people[id];
  if (!roomId || !workersOf(place, roomId).includes(id)) return null;
  const { name, kind } = roomOf(roomId, game);
  const record = place.rooms[roomId];
  if (!roomMakes(roomId, game)) return { room: name, idle: workersOf(place, roomId).length === 1 };
  const without = { ...place, people: { ...place.people, [id]: { ...place.people[id], away: place.at + 24 * HOUR } } };
  const [now, then] = [place, without].map((one) => aDayOf(row, one, roomId, pace));
  if (record.aim === 'you' && record.make && !helpsItself(place, roomId, game)) return { room: name, good: goodView({ kind, key: record.make, count: Math.max(0, now.you(record.make) - then.you(record.make)) }) };
  if (record.aim === 'wagon' && !helpsItself(place, roomId, game)) return { room: name, wagon: Math.max(0, now.wagon - then.wagon) };
  return { room: name, house: Object.fromEntries(Object.entries(now.house).map(([store, count]) => [store, Math.round(Math.max(0, count - (then.house[store] ?? 0)))])) };
}

// The roads into the lands: where one can go and what one person of the
// road's trade brings, who can go, who is out, and whether somebody has come
// back with something.
function roadsView(row, place) {
  const game = content();
  const { roads: most, party } = roadsMost(place, game);
  const { hours, other, together, ways } = rules().roads;
  if (most === 0) return { most: 0, opens: roomOf('hunters-store', game).name };
  const words = game.brotherhoodWords.roads;
  const more = 1 + wayPower(place, 'roadsMore', game);
  const perHour = rules().wagon.cargo.timber.perLevelHour * row.level * more;
  const free = travellersFor(place, ways[0].id, game);
  const back = roadsGathered(place, { levels: levelsOf(row), seed: String(row.id), mayFind: false, week: 0 }, game)?.roads ?? [];
  return {
    most,
    party,
    hours,
    other,
    together,
    food: roadFood(place, 1, game),
    free: Math.max(0, most - place.roads.length),
    going: place.roads.filter((road) => !road.back).map((road) => ({ toward: words[road.way].toward, who: road.who, until: road.until })),
    ready: back.map((road) => (road.goods[0] ? goodView(road.goods[0]) : { kind: 'store', key: Object.keys(road.stores)[0], count: 1 }))[0] ?? null,
    // Who is back with it.
    back: back.map((road) => ({ name: words[road.way].name, who: road.who.map((id) => ({ id, name: personOf(id, game).name, she: Boolean(personOf(id, game).she) })) })),
    ways: roadsOpen(place, game).map((way) => ({
      id: way.id,
      name: words[way.id].name,
      gives: words[way.id].gives,
      brings: [...Object.entries(way.gives.resources ?? {}).map(([key, share]) => ({ kind: 'resource', key, name: game.resourcesById[key].name, count: share * perHour })), ...Object.entries(way.gives.house ?? {}).map(([key, count]) => ({ kind: 'store', key, count: count * roomPower(place, 'haul', game) * more }))],
      own: free.filter((id) => tradesOf(place, id, game).some((trade) => way.trades.includes(trade))),
      rests: Boolean(way.rests),
    })),
    who: free.map((id) => ({ id, friends: free.filter((one) => one !== id && areFriends(place, id, one, game)), quarrels: free.filter((one) => haveQuarrelled(place, id, one, game)) })),
  };
}

// The feast of these days, or the one to come within a week: what the table
// takes, whether it can be laid now (`ready`: only then the oak calls the
// player), and with whom it can be kept.
function feastView(place, day) {
  const game = content();
  const near = feastNear(place, day, game);
  if (!near || atTable(place)) return null;
  const { feast } = near;
  return { id: feast.id, ...game.brotherhoodWords.feasts[feast.id], in: near.in, left: near.left, food: tableFood(place, game), ready: near.in === 0 && place.stores.food >= tableFood(place, game), beside: Object.keys(place.people).filter((id) => atHand(place, id)), mates: feast.friends ? matesFor(place, game) : null };
}

// The place for the page: the huts with their rooms from the ground up, the
// cellar apart, each with whom it works for, who works there and what is
// ready; the people with where they are and how they would do elsewhere; the
// house's stores; the wagon; the works under way and what can be built.
export function placeView(player, place, now, others = []) {
  const { row } = player;
  const game = content();
  const { huts, rooms, house, wagon, weekly, gift, learning, work } = rules();
  const day = dayOf(now);
  const dots = talkers(place, { day, seed: String(row.id) }, game);
  const need = houseNeeds(place, game);
  const pace = { fed: place.stores.food > 0 ? 1 : 0, sharp: place.stores.tools > 0 ? 1 : 0 };
  const week = wagonWeek(now, game);
  const roomView = (room) => {
    const record = place.rooms[room.id];
    const makes = roomMakes(room.id, game);
    const aDay = makes && aDayOf(row, place, room.id, pace);
    const offers = makes ? offersIn(row, place, room.id, now) : [];
    const ready = readyIn(row, place, room.id, now).map(goodView);
    return {
      id: room.id,
      name: room.name,
      in: room.in,
      of: room.of,
      does: room.does ?? null,
      level: record.level,
      places: room.trades.length > 0 ? work.places[record.level - 1] : 0,
      gives: givesOf(room),
      people: workersOf(place, room.id),
      asleep: Object.keys(place.people).filter((id) => (place.people[id].asleep || place.people[id].sick) && place.people[id].bed === room.id),
      shut: roomIsShut(place, room.id) && place.trouble?.room !== room.id,
      ready: ready[0] ?? null,
      more: Math.max(0, ready.length - 1),
      opened: [2, 3].filter((level) => level <= record.level).map((level) => opensAt(room, level)),
      ...(makes && {
        aim: record.aim,
        told: record.told,
        helps: helpsItself(place, room.id, game) && record.aim !== 'house',
        care: record.care ?? null,
        home: Boolean(record.care) && record.aim !== 'house' && wantsHome(place, room.id, game),
        carers: record.care ? [] : carersFor(place, room.id, game),
        house: room.house,
        makes: record.make && goodView({ kind: room.kind, key: record.make }),
        fullAt: fullAt(place, room.id, pace),
        aDay: { house: aDay.house, wagon: aDay.wagon },
        dear: dearer(place, room.kind, game) > 1,
        // What it makes now stays among them when the week's offers change.
        offers: (record.make && !offers.includes(record.make) ? [record.make, ...offers] : offers).map((key) => goodView({ kind: room.kind, key, count: aDay.you(key) })),
      }),
    };
  };
  // What the wagon has brought, or while it is away what it left for: whether
  // the market was lucky shows when it is back.
  const { once, alone, ...whose } = wagonFor(row, place, others);
  const wagonGoods = place.wagon.comes && (wagonGathered(place, { ...whose, once, alone }, game)?.goods ?? wagonBrings(place.wagon.comes, { ...whose, once }, game)).map((good) => ({ ...goodView(good), ...(good.kind === 'item' && { base: gearShown(row) }) }));
  return {
    huts: huts.map((hut) => {
      const own = rooms.filter((room) => room.hut === hut.id && place.rooms[room.id]);
      const cellar = own.find((room) => room.at === 'cellar');
      return { id: hut.id, brotherhood: hut.brotherhood, name: hut.name, floors: own.filter((room) => room.at === 'floor').map(roomView), cellar: cellar ? roomView(cellar) : null, way: wayOf(place, hut) ? wayView(place.ways[hut.id]) : null, ways: waysOpen(place, hut.id, game).map((way) => wayView(way.id)) };
    }),
    people: Object.entries(place.people).map(([id, one]) => {
      const person = personOf(id, game);
      const site = place.sites.find((work) => work.by === id);
      return {
        id,
        name: person.name,
        of: person.of,
        she: Boolean(person.she),
        hut: person.hut,
        trades: tradesOf(place, id, game),
        learns: one.learns ? { master: one.learns.master, left: Math.ceil((learning.hours - one.learns.hours) / (24 * (learning.quick.includes(id) ? learning.quickTimes : 1))) } : null,
        ...(person.master && { teaches: Object.keys(place.people).find((other) => place.people[other].learns?.master === id) ?? null, teachesNow: pupilOf(place, id, game) !== null, pupils: pupilsFor(place, id, game), taught: place.taught.some((news) => news.master === id), teachesTrade: person.trade }),
        master: Boolean(person.master),
        room: one.room,
        isNew: !one.room && !one.placed,
        tired: isTired(place, id, game),
        asleep: one.asleep ?? null,
        sick: one.sick ?? null,
        busy: one.busy ?? one.away ?? null,
        busyAt: one.busyAt ?? null,
        out: place.wagon.by === id ? 'wagon' : place.roads.some((road) => !road.back && road.who.includes(id)) ? 'road' : null,
        unwell: place.unwell === id,
        bed: one.bed ?? null,
        hearts: heartsOf(one.points, game) + heartFills(one.points, game),
        dots: dots.includes(id),
        ask: askView(row, place, id),
        scene: sceneView(place, id),
        // A master's tale and the pages of the Księga Bractw: the events of
        // the brotherhood met on explorations, of how many.
        ...(person.master && { tale: taleOf(place, id, game), book: bookView(row, huts.find((hut) => hut.id === person.hut).brotherhood) }),
        wish: place.wish?.person === id && place.day.gifts < gift.perDay ? goodView(place.wish) : null,
        birthday: person.birthday === day.slice(5),
        tastes: Object.entries(one.known ?? {}).map(([key, taste]) => ({ key, taste, name: giftName(key) })),
        builds: site?.room ?? null,
        standsIn: one.from !== undefined,
        prospects: prospectsOf(place, id),
      };
    }),
    house: Object.fromEntries(HOUSE.map((store) => [store, { have: Math.floor(place.stores[store]), most: storeHolds(place, store, game), aDay: Math.round(need[store] * 10) / 10, helps: place.lack[store] === -1 }])),
    pantry: foodOf(row),
    // The privileges taken and those that can be, and the acorns not spent yet
    // with how far each bough is on its way to the next, and what a moment
    // with somebody, a request done, a work finished and a feast add to it.
    oak: { leaves: leavesOf(place, game), ready: leavesReady(place, game), ...acornsOf(place, game), gives: { talk: rules().talk.points, gift: gift.points, ask: rules().life.askPoints, scene: rules().oak.scene, work: rules().oak.work, feast: rules().oak.feast } },
    // The four brotherhoods as the Osada has them: the standing with each,
    // its reward waiting, and what it gives.
    guilds: brotherhoodRows(settlementOf(row)),
    panel: brotherhoodsPanelWords(),
    feast: feastView(place, day),
    evening: atTable(place) ? { ...place.feast, name: game.brotherhoodWords.feasts[place.feast.id].name } : null,
    trouble: troubleView(row, place),
    roads: roadsView(row, place),
    // What the glade goes without for each day somebody is away.
    missed: Object.fromEntries(buildersFor(place, game).map((id) => [id, missedOf(row, place, id, pace)])),
    guests: place.guests.map((id) => guestView(place, id)),
    bag: place.day.gifts < gift.perDay ? bagOf(row) : null,
    wagon: {
      ...loadView(row, place, pace, others),
      back: cargoesFor(levelsOf(row), game).includes(place.wagon.back) ? place.wagon.back : 'gold',
      away: place.wagon.until,
      by: place.wagon.by ?? null,
      driver: driverOf(place, game),
      drivers: buildersFor(place, game),
      quick: wagon.driver.quick,
      dear: dearNow(place, game).filter(Boolean),
      times: wagon.dearer + wayPower(place, 'dearer', game),
      next: roomPower(place, 'foresight', game) ? place.wagon.next : null,
      ready: place.wagon.until ? null : wagonGoods,
      // What it comes back with, known from the moment it left.
      comes: place.wagon.until ? wagonGoods : null,
      leaves: wagonSetsOff(place, game),
    },
    sites: place.sites.map((site) => ({ ...site, hut: roomOf(site.room, game).hut, at: roomOf(site.room, game).at, name: roomOf(site.room, game).name, of: roomOf(site.room, game).of })),
    builds: buildsOf(row, place),
    // How many works were finished, and how many open the cellars.
    works: place.works,
    cellarAfter: rules().cellarAfter,
    builders: buildersFor(place, game),
    supper: roomPower(place, 'supper', game) ? { ready: place.weekly.supper !== week, food: Object.keys(place.people).length * weekly.supperFood } : null,
    brew: roomPower(place, 'brew', game) ? { ready: place.weekly.brew !== week } : null,
    portions: house.food.portions,
    skip: rules().skip,
    // The first visit's window is still to come (huts-arrival.js), and what
    // the brotherhoods give once for the standings of before (fresh-start.js).
    arrives: !place.arrived,
    start: startView(row),
    now,
  };
}

// GET /api/brotherhoods/place: a look at the huts, which keeps what a later
// one could not count again (`moved` in readPlace).
export async function getPlace(context) {
  const { player, row, others, read } = await atPlace(context);
  const db = context.env.DB;
  const { place, version, moved } = read;
  if (moved) {
    try {
      await atomically(db, placeWrites(db, row, place, version));
    } catch (error) {
      // Another look kept it a moment ago: this one only shows it.
      if (!(error instanceof ApiError) && !/UNIQUE/.test(String(error?.message))) throw error;
    }
  }
  return json({ place: placeView(player, place, context.now, others), character: characterView(player, context.now) });
}

// POST /api/brotherhoods/place/arrive: the first visit's window, that the
// brotherhoods of the Osada live here now, has been closed.
export const arriveAtPlace = (context) => changePlace(context, (place) => ({ place: { ...place, arrived: true }, extra: {} }));

// What waits for the standings of before: each Bractwo's gifts with the
// standing they are for, the title, and till when the perks of before go on;
// null for whoever had none, or has taken it.
function startView(row) {
  const gifts = giftsWaiting(row);
  if (!gifts) return null;
  const { settlement } = content();
  return {
    rows: gifts.rows.map(({ brotherhood, index, ...gift }) => ({ id: brotherhood, name: settlement.brotherhoods.find((one) => one.id === brotherhood).short, standing: settlement.standings[index].name, goods: rewardGoods(gift) })),
    title: gifts.title && titleOf(achievementOf(gifts.title, content()), row.appearance),
    until: oldPerksUntil(),
  };
}

// POST /api/brotherhoods/place/start: „Odbierz” in „Nowy początek”: what the
// four of them give for the standings of before, once.
export async function takeStart(context) {
  const { row, others, read } = await atPlace(context);
  const db = context.env.DB;
  const gifts = giftsWaiting(row);
  if (!gifts) throw new ApiError(409, 'no_start', 'Te podarunki są już odebrane.');
  const stored = settlementOf(row);
  const next = { ...stored, before: { ...stored.before, paid: context.now } };
  const place = { ...read.place, arrived: true };
  const title = gifts.title && titleOf(achievementOf(gifts.title, content()), row.appearance);
  return changed(context, { row, others }, [sameVersion(db, row), rewardPaid(db, row, gifts.all, next, { title: gifts.title, now: context.now }), ...placeWrites(db, row, place, read.version)], place, { started: { goods: rewardGoods(gifts.all), title } });
}

// Keeps a change and answers with the place and the character as they are
// now, read in the same go as the writes.
async function changed(context, { row, others }, writes, place, extra) {
  const after = await keptAndLoaded(context.env.DB, row.id, writes);
  return json({ ...extra, place: placeView(after, place, context.now, others), character: characterView(after, context.now) });
}

// A change of the place: `change` takes the place as it is now and what the
// player sent, and gives the new one with what to answer, what the character
// pays for it (`price`) and the gold it gets (`gives`).
async function changePlace(context, change) {
  const { player, row, others, read } = await atPlace(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const { place, extra, checks = [], price = {}, gives = 0, goods = [] } = change(read.place, body, row, { db, now: context.now, player, others });
  return changed(context, { row, others }, [...checks, ...payment(db, row, priceOf(row, price), gives), ...(goods.length > 0 ? [given(db, row, goods)] : []), ...placeWrites(db, row, place, read.version)], place, extra);
}

// The write that puts goods with the character's own.
function given(db, row, goods) {
  const stores = {};
  let gold = 0;
  for (const { kind, key, count } of goods) {
    if (kind === 'gold') gold += count;
    else {
      const store = (stores[STORES[kind]] ??= {});
      store[key] = (store[key] ?? 0) + count;
    }
  }
  const parts = Object.entries(stores).map(([column, amounts]) => addTo(column, amounts));
  return db.prepare(`UPDATE characters SET version = version + 1, gold = gold + ?${parts.map((part) => part.sql).join('')} WHERE id = ?`).bind(gold, ...parts.flatMap((part) => part.binds), row.id);
}

// POST /api/brotherhoods/place/gather { room } or { all: true }: what is
// ready in a room, or in every room and on the wagon, goes to the
// character's goods; `room` is „wagon” for the wagon alone and „roads” for
// whoever has come back from the lands.
export async function gatherPlace(context) {
  const { player, row, others, read } = await atPlace(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  let { place } = read;
  const wanted = body.all === true ? ['wagon', 'roads', ...Object.keys(place.rooms)] : typeof body.room === 'string' && (['wagon', 'roads'].includes(body.room) || Object.hasOwn(place.rooms, body.room)) ? [body.room] : null;
  if (!wanted) throw new ApiError(404, 'no_room', 'Nie ma takiej izby.');
  const got = [];
  const checks = [];
  let told = [];
  let lucky = false;
  let bagFull = false;
  for (const roomId of wanted) {
    if (roomId === 'roads') {
      if (!place.roads.some((road) => road.back)) continue;
      // A rare find comes to one character of an account once a week.
      const week = wagonWeek(context.now, content());
      const back = roadsGathered(place, { levels: levelsOf(row), seed: String(row.id), mayFind: place.foundIn !== week && others.every((one) => one.foundIn !== week), week }, content());
      ({ place } = back);
      if (back.found) checks.push(assertion(db, "(SELECT COUNT(*) FROM brotherhood_places p JOIN characters c ON c.id = p.character_id WHERE c.user_id = ? AND json_extract(p.state, '$.foundIn') = ?) = 0", [row.user_id, week]));
      for (const road of back.roads) for (const good of road.goods) got.push({ room: 'roads', ...good });
      const words = content().brotherhoodWords.roads;
      told = back.roads.map((road) => ({ name: words[road.way].name, who: road.who, goods: road.goods.map(goodView), stores: road.stores, says: road.says === null ? null : words[road.way].said[road.says] }));
      continue;
    }
    if (roomId === 'wagon') {
      const brought = wagonGathered(place, wagonFor(row, place, others), content());
      if (!brought) continue;
      // An item needs a place in the bag, and till there is one the wagon
      // stands as it came.
      const item = brought.goods.some(({ kind }) => kind === 'item') ? itemBrought(row, place, player, brought.goods[0].key) : null;
      if (item && bagPlaces(player) >= bagCapacityOf(player, context.now)) {
        bagFull = true;
        continue;
      }
      if (item) checks.push(db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(item), context.now));
      if (brought.place.wagon.only !== place.wagon.only) checks.push(othersSame(db, row, others));
      ({ place, lucky } = brought);
      for (const good of brought.goods) got.push({ room: 'wagon', ...good, ...(good.kind === 'item' && { item }) });
      continue;
    }
    if (readyIn(row, place, roomId, context.now).length === 0) continue;
    const taken = gatherRoom(place, roomId, { now: context.now, ...goodsOptions(row, place, roomId) }, content());
    if (!taken) continue;
    place = taken.place;
    for (const good of taken.goods) got.push({ room: roomId, ...good });
  }
  if (got.length === 0 && told.length === 0) throw bagFull ? new ApiError(409, 'bag_full', 'Zrób miejsce w plecaku, bo wóz przywiózł Ci przedmiot.') : new ApiError(409, 'nothing_ready', 'Nie ma tu jeszcze nic do zebrania.');
  const gathered = got.map(({ room, item, ...good }) => ({ room, ...goodView(good), ...(item && { base: item.base, name: itemName(item, content()), rarity: item.rarity, color: content().raritiesById[item.rarity].color }) }));
  return changed(context, { row, others }, [...checks, ...placeWrites(db, row, place, read.version), given(db, row, got.filter(({ kind }) => kind !== 'item'))], place, { gathered, roads: told, ...(lucky && { lucky }), ...(bagFull && { bagFull }) });
}

// The item on the wagon, as it goes into the bag: of the trip it came with,
// so it is the same however often one looks.
const itemBrought = (row, place, player, rarity) =>
  wagonItem({ level: row.level, key: gearKey(row.class_id, row.evolution, content()), classLevel: row.class_level, wornSlots: equippedItems(player).map((worn) => worn.slot), rarity, seed: `${row.id}:${place.wagon.comes.nth ?? 0}` }, content());

// POST /api/brotherhoods/place/feed { id, count }: so many of a crop, a fish
// or a dish of the Spiżarnia into the house's food, no more than it takes.
export async function feedPlace(context) {
  const { row, others, read } = await atPlace(context);
  const body = await readJson(context.request);
  const kind = FOOD().find(([, list]) => list.some((good) => good.id === body.id))?.[0];
  if (!kind) throw new ApiError(400, 'not_food', 'Tego nie dołożysz do zapasów jedzenia.');
  const have = JSON.parse(row.pantry ?? '{}')[body.id] ?? 0;
  if (have < 1) throw new ApiError(409, 'no_good', 'Nie masz tego w Spiżarni.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  const db = context.env.DB;
  // What there is no room for stays in the Spiżarnia.
  const most = storeHolds(read.place, 'food', content());
  const count = Math.min(body.count, Math.floor((most - read.place.stores.food) / rules().house.food.portions[kind]));
  const place = count > 0 ? feedHouse(read.place, { kind, count }, most, content()) : null;
  if (!place) throw new ApiError(409, 'pot_full', 'Zapas jedzenia jest pełny.');
  const path = `$."${body.id}"`;
  const writes = [
    sameVersion(db, row),
    ...placeWrites(db, row, place, read.version),
    db
      .prepare('UPDATE characters SET version = version + 1, pantry = CASE WHEN json_extract(pantry, ?) > ? THEN json_set(pantry, ?, json_extract(pantry, ?) - ?) ELSE json_remove(pantry, ?) END WHERE id = ?')
      .bind(path, count, path, path, count, path, row.id),
  ];
  return changed(context, { row, others }, writes, place, { fed: { ...goodView({ kind, key: body.id }), count } });
}

// POST /api/brotherhoods/place/send { person, room }: somebody goes to work
// in another room, or to bed.
export const sendPerson = (context) =>
  changePlace(context, (place, body) => {
    const known = typeof body.person === 'string' && Object.hasOwn(place.people, body.person) && typeof body.room === 'string' && Object.hasOwn(place.rooms, body.room);
    if (!known) throw new ApiError(404, 'not_there', 'Nie ma tu takiej osoby albo izby.');
    const next = moveTo(place, body.person, body.room, content());
    if (!next) throw new ApiError(409, 'no_place', 'W tej izbie nie ma teraz dla niej miejsca.');
    return { place: next, extra: { sent: { person: body.person, room: body.room } } };
  });

// POST /api/brotherhoods/place/skip { minutes }: „Przewiń czas”: the whole
// glade lives through so many minutes at once (skipAhead in the engine), a
// Punkt Czasu for each, as everywhere (time.js).
export async function skipAtPlace(context) {
  const { row, others, read } = await atPlace(context);
  const minutes = skipMinutes(await readJson(context.request), rules().skip.most);
  if (row.time_points < minutes) throw new ApiError(409, 'no_time_points', 'Nie masz tylu Punktów Czasu.');
  const db = context.env.DB;
  const place = skipAhead(read.place, minutes, context.now, content());
  const paid = db.prepare('UPDATE characters SET time_points = time_points - ?, version = version + 1 WHERE id = ? AND time_points >= ?').bind(minutes, row.id, minutes);
  return changed(context, { row, others }, [sameVersion(db, row), assertion(db, '(SELECT time_points FROM characters WHERE id = ?) >= ?', [row.id, minutes]), paid, ...placeWrites(db, row, place, read.version)], place, { skipped: { minutes, points: minutes } });
}

// `most` in hours.
function skipMinutes({ minutes }, most) {
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > most * 60) throw new ApiError(400, 'invalid_minutes', 'Wybierz, ile czasu przewinąć.');
  return minutes;
}

// POST /api/test/skip-glade { minutes }: the same in test mode (test-mode.js),
// for nothing and with the days and the Mondays going by too (tryAhead), up
// to a week at once.
export async function tryAtPlace(context) {
  if (!testMode(context.env)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { session, row, others, read } = await atPlace(context);
  if (!testModeFor(context.env, session.user.login)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const minutes = skipMinutes(await readJson(context.request), 7 * 24);
  const db = context.env.DB;
  const place = tryAhead(read.place, minutes, context.now, { levels: levelsOf(row), seed: String(row.id) }, content());
  return changed(context, { row, others }, placeWrites(db, row, place, read.version), place, { skipped: { minutes, points: 0 } });
}

// POST /api/brotherhoods/place/aim { room, aim, make? }: whom a room works
// for from now on, and what it makes for the player.
export const aimPlace = (context) =>
  changePlace(context, (place, body, row) => {
    if (typeof body.room !== 'string' || !Object.hasOwn(place.rooms, body.room) || !roomMakes(body.room, content())) throw new ApiError(404, 'no_room', 'Nie ma takiej izby.');
    const next = aimRoom(place, body.room, { aim: body.aim, make: body.make ?? null, offers: offersIn(row, place, body.room, context.now) }, content());
    if (!next) throw new ApiError(400, 'not_made', 'Tego ta izba teraz nie robi.');
    return { place: next, extra: { aimed: { room: body.room, aim: body.aim } } };
  });

// POST /api/brotherhoods/place/wagon { back } or { driver }: what the wagon
// is to come back with, or who is to drive it. A gem, an item and anything
// legendary come to one character of an account a week, so to one that waits
// for them at a time; an item every fourth Monday, and after it the wagon goes
// back to what it brought before.
export const loadWagon = (context) =>
  changePlace(context, (place, body, row, { db, others }) => {
    if (body.driver !== undefined) {
      const driven = typeof body.driver === 'string' ? drivenBy(place, body.driver, content()) : null;
      if (!driven) throw new ApiError(400, 'no_driver', 'Ta osoba nie poprowadzi wozu.');
      return { place: driven, extra: {} };
    }
    const { back } = body;
    if (!cargoesFor(levelsOf(row), content()).includes(back)) throw new ApiError(400, 'no_cargo', 'Wóz tego nie przywiezie.');
    if (back === 'item' && itemRests(place) > 0) throw new ApiError(409, 'item_rests', 'Przedmiot wóz przywozi co cztery tygodnie. Na następny trzeba jeszcze poczekać.');
    const { wagon } = place;
    const next = { ...place, wagon: { ...wagon, back, ...(back === 'item' && wagon.back !== 'item' && { was: wagon.back }) } };
    if (!isOnceAWeek(back, { levels: levelsOf(row), standings: place.standings }, content())) return { place: next, extra: {} };
    const other = others.find((one) => one.waits);
    if (other) throw new ApiError(409, 'once_elsewhere', `Klejnot, przedmiot albo legendarny towar może w tygodniu dostać jedna postać na koncie. Teraz czeka na niego ${other.name}.`);
    return { place: next, extra: {}, checks: [othersSame(db, row, others)] };
  });

// POST /api/brotherhoods/place/supper: a supper for everybody, once a week.
export const supperAtPlace = (context) =>
  changePlace(context, (place) => {
    const next = haveSupper(place, wagonWeek(context.now, content()), content());
    if (!next) throw new ApiError(409, 'no_supper', 'Kolacji nie da się teraz zrobić.');
    return { place: next, extra: { supper: true } };
  });

// POST /api/brotherhoods/place/brew { person }: the Warzelnia's brew puts
// one tired person on their feet, once a week.
export const brewAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = typeof body.person === 'string' ? giveBrew(place, body.person, wagonWeek(context.now, content()), content()) : null;
    if (!next) throw new ApiError(409, 'no_brew', 'Tego naparu nie da się teraz podać.');
    return { place: next, extra: { brewed: body.person } };
  });

// POST /api/brotherhoods/place/build { room, by }: somebody begins a new room
// or the next level of one, for the house's stores and some wood and stone.
export async function buildPlace(context) {
  const { row, others, read } = await atPlace(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  if (read.place.sites.length >= sitesMost(read.place, content())) throw new ApiError(409, 'building', 'Trwa już inna budowa.');
  const build = buildsOf(row, read.place).find((one) => one.room === body.room);
  if (!build) throw new ApiError(404, 'no_build', 'Tego nie można teraz zbudować.');
  const by = body.by ?? buildersFor(read.place, content())[0];
  if (!buildersFor(read.place, content()).includes(by)) throw new ApiError(409, 'no_builder', 'Ta osoba nie może teraz budować.');
  const place = build.enough ? beginWork(read.place, body.room, by, content()) : null;
  if (!place) throw new ApiError(409, 'not_enough', 'Nie masz jeszcze wszystkiego, czego trzeba do budowy.');
  const taken = build.costs.filter((cost) => cost.kind === 'resource').map(({ key, count }) => [`$."${key}"`, count]);
  const writes = [
    sameVersion(db, row),
    ...placeWrites(db, row, place, read.version),
    db.prepare(`UPDATE characters SET version = version + 1, resources = json_set(resources, ${taken.map(() => '?, json_extract(resources, ?) - ?').join(', ')}) WHERE id = ?`).bind(...taken.flatMap(([path, count]) => [path, path, count]), row.id),
  ];
  return changed(context, { row, others }, writes, place, { begun: { room: body.room, level: build.level, by } });
}

const isHere = (place, id) => typeof id === 'string' && Object.hasOwn(place.people, id);
const wordsOf = (id) => content().brotherhoodWords.people[id];
const NOT_NOW = 'Tego nie da się teraz zrobić.';

// POST /api/brotherhoods/place/trouble { way, sent }: one of the two ways
// out of what has gone wrong, with whom the player sends.
export const settleTrouble = (context) =>
  changePlace(context, (place, body) => {
    const sent = Array.isArray(body.sent) ? body.sent.filter((id) => isHere(place, id)) : [];
    const done = answerTrouble(place, body.way, sent, content());
    if (!done) throw new ApiError(409, 'not_settled', NOT_NOW);
    return { place: done.place, price: done.price, extra: { settled: { id: place.trouble.id, room: place.trouble.room, after: content().brotherhoodWords.troubles[place.trouble.id].ways[body.way].after } } };
  });

// POST /api/brotherhoods/place/ask { person }: what somebody asked for is
// given, or their thanks for what is done are heard.
export const answerAsk = (context) =>
  changePlace(context, (place, body, row) => {
    const done = isHere(place, body.person) ? meetAsk(place, body.person, content()) : null;
    if (!done) throw new ApiError(409, 'not_met', NOT_NOW);
    const { goods } = done.price;
    const gives = done.gives > 0 && goods ? Math.round(done.gives * goods.count * goodPrice(goods, content(), row.level)) : 0;
    return { place: done.place, price: done.price, gives, extra: { met: { person: body.person, thanks: done.thanks ? wordsOf(body.person).asks[done.thanks].thanks : null, ...(gives > 0 && { gold: gives }) } } };
  });

// POST /api/brotherhoods/place/talk { person }: somebody with something new
// to say says it.
export const talkAtPlace = (context) =>
  changePlace(context, (place, body, row) => {
    const said = isHere(place, body.person) ? talkTo(place, body.person, { day: dayOf(context.now), seed: String(row.id) }, content()) : null;
    if (!said) throw new ApiError(409, 'nothing_new', 'Ta osoba nie ma dziś nic nowego do powiedzenia.');
    const words = wordsOf(body.person);
    return { place: said.place, extra: { said: { person: body.person, text: words[said.says] ?? words.lines[said.says] } } };
  });

// POST /api/brotherhoods/place/gift { person, kind, key }: the day's gift.
export const giveAtPlace = (context) =>
  changePlace(context, (place, body, row) => {
    const good = bagOf(row).find((one) => one.kind === body.kind && one.key === body.key);
    if (!good) throw new ApiError(409, 'no_good', 'Nie masz tego w plecaku.');
    const day = dayOf(context.now);
    const given = isHere(place, body.person) ? giveTo(place, body.person, good, { day, today: day.slice(5) }, content()) : null;
    if (!given) throw new ApiError(409, 'no_gift', 'Dziś ktoś już dostał od Ciebie podarunek albo tej osoby teraz tu nie ma.');
    return { place: given.place, price: { goods: { kind: good.kind, key: good.key, count: 1 } }, extra: { given: { person: body.person, taste: given.taste, good: goodView(good) } } };
  });

// POST /api/brotherhoods/place/medicine { person }: a medicine for whoever
// feels unwell, before they fall ill.
export const cureAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = isHere(place, body.person) ? giveMedicine(place, body.person, content()) : null;
    if (!next) throw new ApiError(409, 'no_medicine', NOT_NOW);
    return { place: next, extra: { cured: body.person } };
  });

// POST /api/brotherhoods/place/scene { person, choice }: a scene's choice,
// for good.
export const chooseAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = isHere(place, body.person) ? chooseInScene(place, body.person, body.choice, content()) : null;
    if (!next) throw new ApiError(409, 'no_scene', NOT_NOW);
    const { then, speaker = body.person, after } = wordsOf(body.person).scene.choices[body.choice];
    return { place: next, extra: { chose: { person: body.person, then, speaker, after } } };
  });

// POST /api/brotherhoods/place/tale { person, chapter? }: a master tells the
// next chapter of their tale, or one told already once more (`chapter`, its
// number from 0). Where the chapter says that they give the player a thing,
// the player gets it the first time (taleGift in the engine); an item waits
// for a place in the bag, and the chapter with it.
export const hearAtPlace = (context) =>
  changePlace(context, (place, body, row, { db, now, player }) => {
    const told = isHere(place, body.person) ? (place.people[body.person].tale ?? 0) : 0;
    const again = Number.isInteger(body.chapter) && body.chapter >= 0 && body.chapter < told;
    const next = again ? place : body.chapter === undefined && isHere(place, body.person) ? hearTale(place, body.person, content()) : null;
    if (!next) throw new ApiError(409, 'no_tale', NOT_NOW);
    const index = again ? body.chapter : told;
    const { id, title, story } = chaptersOf(body.person, content())[index];
    const levels = levelsOf(row);
    const gift = again ? null : taleGift(body.person, id, { level: row.level, herbalism: levels[content().gathering.profession], seed: String(row.id) }, content());
    if (gift?.item && bagPlaces(player) >= bagCapacityOf(player, now)) throw new ApiError(409, 'bag_full', 'Zrób miejsce w plecaku, bo w tym rozdziale dostaniesz przedmiot.');
    return {
      place: next,
      goods: gift?.goods ?? [],
      checks: gift?.item ? [db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(gift.item), now)] : [],
      extra: { told: { person: body.person, id, index, title, scene: story, ...(gift && { gift: { goods: gift.goods.map(goodView), item: gift.item && { base: gift.item.base, rarity: gift.item.rarity, name: itemName(gift.item, content()), color: content().raritiesById[gift.item.rarity].color } } }) } },
    };
  });

// POST /api/brotherhoods/place/welcome { person }: one of those under the
// oak comes to live here.
export const welcomeAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = typeof body.person === 'string' ? takeIn(place, body.person, content()) : null;
    if (!next) throw new ApiError(409, 'no_guest', 'Ta osoba teraz tu nie czeka.');
    return { place: next, extra: { welcomed: body.person } };
  });

// POST /api/brotherhoods/place/road { way, who }: somebody goes into the
// lands for a day.
export const sendOnRoad = (context) =>
  changePlace(context, (place, body) => {
    const next = takeRoad(place, body.way, Array.isArray(body.who) ? body.who.filter((id) => isHere(place, id)) : [], content());
    if (!next) throw new ApiError(409, 'no_road', NOT_NOW);
    return { place: next, extra: { gone: { way: roadOf(body.way, content()).id, who: body.who } } };
  });

// POST /api/brotherhoods/place/way { hut, way }: what a hut becomes, for good.
export const chooseHutWay = (context) =>
  changePlace(context, (place, body) => {
    const next = typeof body.hut === 'string' ? chooseWay(place, body.hut, body.way, content()) : null;
    if (!next) throw new ApiError(409, 'no_way', NOT_NOW);
    return { place: next, extra: { way: wayView(body.way) } };
  });

// POST /api/brotherhoods/place/teach { master, person }: somebody goes to
// learn beside a master; without a person the master tells who has learnt.
export const teachAtPlace = (context) =>
  changePlace(context, (place, body) => {
    if (!isHere(place, body.master)) throw new ApiError(404, 'not_there', 'Nie ma tu takiej osoby albo izby.');
    if (body.person === undefined) {
      const heard = hearTaught(place, body.master, content());
      if (!heard) throw new ApiError(409, 'nothing_new', 'Ta osoba nie ma dziś nic nowego do powiedzenia.');
      return { place: heard.place, extra: { taught: { master: body.master, person: heard.person, text: wordsOf(body.master).ends } } };
    }
    const next = isHere(place, body.person) ? learnFrom(place, body.person, body.master, content()) : null;
    if (!next) throw new ApiError(409, 'no_pupil', NOT_NOW);
    return { place: next, extra: { learns: { master: body.master, person: body.person, text: wordsOf(body.master).starts } } };
  });

// POST /api/brotherhoods/place/care { room, person }: a room is given into
// the care of somebody with ten hearts, or (person null) taken back.
export const careAtPlace = (context) =>
  changePlace(context, (place, body) => {
    const next = typeof body.room === 'string' && (body.person === null || isHere(place, body.person)) ? giveCare(place, body.room, body.person, content()) : null;
    if (!next) throw new ApiError(409, 'no_care', NOT_NOW);
    return { place: next, extra: { care: { room: body.room, person: body.person, text: body.person ? wordsOf(body.person).care : null } } };
  });

// GET /api/brotherhoods/place/oak: the oak's boughs with their privileges in
// words and pictures, the same for everybody; which are taken comes with the
// place.
export async function getOak(context) {
  const { player } = await requirePlayer(context);
  requireHuts(player.row);
  const { brotherhoodPlace, brotherhoodWords, settlement } = content();
  const { leaves, joints, side } = brotherhoodPlace.oak;
  const shared = leaves.filter((leaf) => leaf.brotherhood === 'joints');
  return json({
    side,
    boughs: [...brotherhoodPlace.huts.map((hut) => hut.brotherhood), 'joints'].map((id) => ({
      id,
      name: settlement.brotherhoods.find((one) => one.id === id)?.short ?? null,
      leaves: leaves.filter((leaf) => leaf.brotherhood === id).map(({ brotherhood, ...leaf }) => ({ ...leaf, ...brotherhoodWords.leaves[leaf.id], ...(id === 'joints' && { of: joints[shared.findIndex((one) => one.id === leaf.id)] }) })),
    })),
  });
}

// POST /api/brotherhoods/place/leaf { leaf }: a privilege of the oak is taken
// for an acorn, for good.
export const takeAtOak = (context) =>
  changePlace(context, (place, body) => {
    const next = takeLeaf(place, body.leaf, content());
    if (!next) throw new ApiError(409, 'no_acorn', 'Tego przywileju nie możesz teraz wybrać.');
    return { place: next, extra: { leaf: body.leaf } };
  });

// POST /api/brotherhoods/place/feast { beside, pair? }: today's old feast is
// kept under the oak, the player beside one of the people; on Noc Kupały two
// others (`pair`) become friends.
export const keepAtOak = (context) =>
  changePlace(context, (place, body, row, { now }) => {
    const kept = keepFeast(place, { day: dayOf(now), beside: body.beside, pair: body.pair, levels: levelsOf(row), seed: String(row.id) }, content());
    if (!kept) throw new ApiError(409, 'no_feast', NOT_NOW);
    return { place: kept.place, goods: kept.goods, extra: { feast: { id: kept.place.feast.id, beside: body.beside, says: kept.says ? wordsOf(body.beside).sits : null, goods: kept.goods.map(goodView), pair: feastOn(dayOf(now).slice(5), content()).friends ? body.pair : null } } };
  });
