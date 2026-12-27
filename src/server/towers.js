// The Wieże Systemu (data/towers.json, src/engine/towers.js; DECISIONS.md,
// "Wieże Systemu i Gildia" and "Nowe Wieże: przebudowa"), from character
// level 50: the Wieża Solo and the Wieża Przymierzy, both on the same
// endless floors, each with its own climb (1400 B). An entry is one fight on
// the first floor not won yet in that tower (towerTop), whatever the
// character's level and class level (1398 A: no cap since the rework), with
// its report at once, up to the floors open at the moment (towerOpenFloors,
// 1396 A: a hundred more every month). The entries have no daily limit
// since 0.5.93 (the author, 2.12.2026: "W wieżach usuń dzienny limit
// wejść."). The climb does not keep the character from anything (the
// author: "wspinaczka nie zajmuje postaci"): it goes in also while it works
// in a profession, at full HP and with no potions to drink (the
// strengthening potions, the events' bonuses and curses and the Ołtarz
// Systemu's blessing at work count, one fight of each an entry, #525), and
// its HP stays as it was, unless a new level heals it. Not while it is on an exploration, nor
// before its report is claimed: the report is made with the character as it
// is then (the author: "by nie można było robić natychmiastowych Wież w
// trakcie Wypraw (bo może to zmienić stan Postaci przed ukończeniem
// Wyprawy)"). A win pays as a fight of an exploration and writes into the
// Bestiariusz the creatures of the lands the character's level has reached
// (towerMet, 1399 A); a floor of every chestEvery won the first time in a
// tower brings the tower's chest, and a champion's floor won the first time
// there a champion's trophy (483 A). Everything is saved in one batch only
// while the character is as read (atomic.js).

import {
  addQuestProgress,
  applyHunt,
  areasOpened,
  autoEquip,
  bagOverflow,
  buffWindows,
  campLevels,
  companionReady,
  companionStays,
  gearKey,
  hpAfterHunt,
  huntKills,
  huntReport,
  isUnlocked,
  artifactView,
  createRng,
  makeArtifact,
  partyFits,
  sellPrice,
  spendFights,
  towerChance,
  towerChestFloor,
  towerFight,
  towerFloor,
  towerGold,
  towerHelp,
  towerMet,
  towerNextFloors,
  towerOpenFloors,
  towerStrength,
  towerTop,
  towerTrophyFloor,
  trialTowerFloor,
  fightsBeaten,
} from '../engine/index.js';
import { atomically, sameVersion } from './atomic.js';
import {
  bagCapacityOf,
  bagItems,
  blessingAfter,
  blessingOf,
  buffsOf,
  characterView,
  engineCharacter,
  equippedItems,
  loadCharacter,
  loadPlayer,
  questsNow,
  requireNotExploring,
  requirePlayer,
  trophiesFor,
  trophiesWon,
} from './characters.js';
import { content } from './content.js';
import { sha256Hex, toHex } from './encoding.js';
import { trialProgress } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { favoriteIds } from './favorites.js';
import { fallenGems, gemsBackSql, soldGold } from './inventory.js';
import { gemLines } from './hunts.js';
import { partyOf } from './parties.js';
import { goodsWrite } from './reward-goods.js';
import { trimReports } from './reports.js';
import { weekFor } from './weeks.js';
import { artifactData } from './core.js';
import { labyrinthOn } from './features.js';
import { say } from '../engine/text.js';
import { sellTermsWith } from './perks.js';

const rules = () => content().towers;
const path = (key) => `$."${key}"`;

function requireUnlocked(row) {
  if (!isUnlocked('towers', row.level, content())) {
    throw new ApiError(403, 'locked', `Wieże odblokujesz na poziomie postaci ${content().unlocksById.towers.level}.`);
  }
}

// The character's record of the towers: the highest floor won in each
// tower and when it was first won there (since 0.8.37, #531), the floors
// whose chest it has taken there and the champions'
// floors it has won there, whose trophy comes only with the first win (the
// author: 483 A). The rework of 2.12.2026 started every record anew (1394 A,
// migrations/0182_towers_endless.sql), so every chest and trophy can be won
// again. A record from before 0.5.93 also has the day and the entries used
// on it, which nothing reads any more.
function recordOf(row) {
  let stored;
  try {
    stored = JSON.parse(row.towers ?? '{}');
  } catch {
    stored = {};
  }
  return { best: stored.best ?? {}, reached: stored.reached ?? {}, chests: stored.chests ?? {}, champions: stored.champions ?? {} };
}

// Who climbs a tower beside the character: in the Wieża Przymierzy the
// other players of its Drużyna first, as they are, those whose class levels
// fit with its own (engine partyFits: since 1.12.2026 a member out of that
// range stays in the party, and goes along neither on a trip nor here;
// parties.js), then its companions in the places left (a wounded one too:
// the tower takes nobody's HP), up to the most fighters of `size`; in the
// Wieża Solo nobody. Since 10.11.2026 the character goes in with its
// companions alone too (the author: „Wieża Drużyn niech będzie możliwa
// także z towarzyszami.”): the tower asks only for the fewest fighters of
// `size` on its side, players and companions together, and the fewest
// players of `members`, itself counted. The creatures' strength grows with
// every fighter by its share of the character's Moc (towerHelp in the
// engine, #435). `top` is the floor the climb
// goes on at (one above the highest the character has won in this tower),
// `missing` why the tower is shut: its floor not open yet (`shut`, 1396 A),
// or too few beside the character. No class level holds the climb back
// since the rework (1398 A; from 0.5.97 a floor waited until the class
// level reached its level). `way` 'companions' leaves the Drużyna out: the
// character climbs with its companions alone, though it is in a Przymierze
// (#325, the author, 13.12.2026: „Wieża Przymierzy powinna pozwalać wybierać
// czy chcemy próbować ją podejmować z towarzyszami czy z przymierzem”).
async function climbersFor(db, player, tower, now, way = 'party') {
  const row = player.row;
  const top = towerTop(recordOf(row).best[tower.id]);
  const shut = top > towerOpenFloors(now, content()) ? t('Piętro {floor} jeszcze się nie otworzyło. Nowe piętra dochodzą z początkiem każdego miesiąca.', { floor: top }) : null;
  const [least, most] = tower.size;
  if (most === 1) return { partners: [], companions: [], top, shut, missing: shut };
  const party = way === 'party' && tower.members[1] > 1 ? await partyOf(db, row.id) : null;
  const others = party
    ? (await Promise.all(party.memberIds.filter((id) => id !== row.id).map((id) => loadCharacter(db, id)))).filter((other) => other && partyFits(row.class_level, other.row.class_level, content()))
    : [];
  const partners = others.slice(0, Math.min(tower.members[1], most) - 1).map((other) => ({ id: other.row.id, name: other.row.name, level: other.row.level, character: engineCharacter(other.row), equipped: equippedItems(other) }));
  const places = Math.max(0, most - 1 - partners.length);
  // Those who go on explorations first, then the Kwatery's reserves.
  const ready = tower.companions ? (JSON.parse(row.settlement ?? '{}').companions ?? []).filter((companion) => companionReady(companion, true)) : [];
  const hired = [...ready.filter((companion) => !companionStays(companion)), ...ready.filter((companion) => companionStays(companion))];
  const companions = hired.slice(0, places);
  const missing =
    1 + partners.length < tower.members[0]
      ? t('Do Wieży Przymierzy wchodzi się z przymierzem: co najmniej {count} postacie graczy. Przymierze założysz w Społeczności.', { count: tower.members[0] })
      : 1 + partners.length + companions.length < least
        ? t('Do Wieży Przymierzy nie wchodzi się w pojedynkę: obok Ciebie musi walczyć co najmniej {count} z Twoich sprzymierzeńców albo towarzyszy z Kwater. Przymierze założysz w Społeczności, a towarzysza zwerbujesz w Karczmie w Osadzie.', {
            count: least - 1,
          })
        : null;
  return { partners, companions, top, shut, missing: shut ?? missing };
}

// A floor as the page shows it, the same for everyone (1393 A): its number,
// its creatures' level, its kind (regular, elite, champion or boss, with
// several champions), the System's strength there, its creatures with
// their names and levels, an elite and a champion marked, whether its first
// win in a tower brings the tower's chest and its champions' trophies, and
// the gold a win pays a character of class level `classLevel`.
function floorView(floor, classLevel) {
  const game = content();
  const plan = towerFloor(floor, game);
  return {
    floor,
    level: plan.level,
    kind: plan.kind,
    strength: Math.round(towerStrength(floor, game) * 100) / 100,
    members: plan.encounter.members.map((member) => ({
      monsterId: member.monsterId,
      name: game.monstersById[member.monsterId].name,
      level: member.level,
      elite: Boolean(member.elite),
      champion: Boolean(member.champion),
    })),
    chest: towerChestFloor(floor, game),
    trophy: towerTrophyFloor(floor, game),
    gold: towerGold(floor, game, classLevel),
  };
}

// The floors open at `now` (1396 A), and the next ones with the moment they
// open.
const openView = (now) => ({ floors: towerOpenFloors(now, content()), next: towerNextFloors(now, content()) });

// The towers for the page: what a win pays (the gold of each floor up to
// the highest the character climbs at, the materials' pieces and the
// rarities of a piece and of an item by the floor, the chance of an item by
// the floor, the sure items of an elite's and a champion's floor and the
// bundles of supplies by the floor's kind),
// how the floors go (an elite every eliteEvery floor, a champion every
// championEvery, several every bossEvery, a chest every chestEvery, the
// floors' level from which a champion leaves its trophy), the floors open,
// and each tower with the floor its climb goes on at (`top`, and `next`,
// that floor as floorView shows it), the highest won, the chests taken, the
// champions' floors won (their trophies taken) and who climbs with the
// character, with how many times stronger they make the creatures (`help`,
// towerHelp's times, #435).
async function towersView(db, player, now) {
  const row = player.row;
  const record = recordOf(row);
  const { towers, chestEvery, loot, floors } = rules();
  const climbs = await Promise.all(towers.map((tower) => climbersFor(db, player, tower, now)));
  const character = engineCharacter(row);
  const equipped = equippedItems(player);
  const helpOf = (climbers) => Math.round(towerHelp({ character, equipped, partners: climbers.partners, companions: climbers.companions }, content()).times * 1000) / 1000;
  // With players of the Przymierze beside it, the climb with its companions
  // alone too, for the choice before „Wejdź” (#325), where it has any.
  const alone = await Promise.all(
    towers.map(async (tower, index) => {
      if (!tower.companions || climbs[index].partners.length === 0) return null;
      const climbers = await climbersFor(db, player, tower, now, 'companions');
      return climbers.companions.length > 0 ? climbers : null;
    }),
  );
  const top = Math.max(1, ...climbs.map((climbers) => climbers.top));
  return {
    loot: {
      gold: Array.from({ length: top }, (_, index) => towerGold(index + 1, content(), row.class_level)),
      pieces: loot.materials.pieces,
      rarities: loot.materials.rarities,
      items: loot.items,
      floorItems: loot.floorItems,
      goods: loot.goods,
    },
    chestEvery,
    firstFloorLevel: rules().firstFloorLevel,
    levelCap: rules().levelCap,
    // The floors' level from which a champion leaves its trophy (trophiesAt
    // in src/engine/crafting.js).
    trophiesFrom: content().balance.rewards.trophiesFrom ?? 0,
    eliteEvery: floors.eliteEvery,
    championEvery: floors.championEvery,
    bossEvery: floors.bossEvery,
    perFighter: rules().perFighter,
    open: openView(now),
    towers: towers.map((tower, index) => {
      const climbers = climbs[index];
      return {
        id: tower.id,
        name: tower.name,
        place: tower.place ?? null,
        // The fewest and the most fighters on the character's side, itself
        // counted (the board shows the creatures' strength with them).
        size: tower.size,
        top: climbers.top,
        next: floorView(climbers.top, row.class_level),
        best: record.best[tower.id] ?? 0,
        chests: record.chests[tower.id] ?? [],
        champions: record.champions[tower.id] ?? [],
        partners: climbers.partners.map((partner) => ({ name: partner.name, level: partner.level })),
        companions: climbers.companions.map((companion) => companion.name),
        help: helpOf(climbers),
        missing: climbers.missing,
        // The climb with the companions alone, when the player may choose it
        // instead of the one with the Przymierze (#325), else null.
        alone: alone[index] && { companions: alone[index].companions.map((companion) => companion.name), help: helpOf(alone[index]), missing: alone[index].missing },
      };
    }),
  };
}

export async function getTowers(context) {
  const { player } = await requirePlayer(context);
  requireUnlocked(player.row);
  return json({ towers: await towersView(context.env.DB, player, context.now) });
}

// The way of an entry: with the Przymierze ('party', as before #325) or
// with the companions alone ('companions').
function wayOf(way) {
  if (way === undefined || way === null) return 'party';
  if (way !== 'party' && way !== 'companions') throw new ApiError(400, 'invalid_way', t('Wybierz: z przymierzem albo z towarzyszami.'));
  return way;
}

// The fight of an entry on floor `floor` with `climbers` (climbersFor), as
// towerFight takes it, without its seed: the character as it is, the Sala
// trofeów's bonuses for the floor's creatures, the week of the entry, and
// the character's potions and events' bonuses in fights and the Ołtarz
// Systemu's blessing of the day, of which the entry is one fight (#525).
function entryOf(player, floor, climbers, now) {
  const { row } = player;
  // The Sala trofeów's bonuses for the floor's creatures (up to #295 with
  // the Encyklopedia's trophies).
  const fought = towerFloor(floor, content()).encounter.members.map((member) => member.monsterId);
  return {
    character: engineCharacter(row),
    equipped: equippedItems(player),
    name: row.name,
    floor,
    partners: climbers.partners,
    companions: climbers.companions,
    trophies: trophiesFor(player, now, fought),
    // The week of the year of the entry (weeks.js).
    week: weekFor(row, now),
    buffs: buffsOf(row, now),
    blessing: blessingOf(row),
  };
}

// The chances of towerChance while the climbers stay as they are: the
// Worker keeps them in memory, by a digest of the whole fight (as hunts.js
// keeps its threat samples).
const chanceCache = new Map();
const CHANCE_CACHE_SIZE = 200;

// GET /api/towers/chance?tower=&way=: the chance to win the next floor of
// the tower with those who would go in now, as enterTower would fight it
// (towerChance: { won, fights }), or null while the tower is shut or there
// are too few to go in. A request of its own, after the board, as the
// sample fights take a moment (a player's idea from Discord, the author,
// 13.12.2026: „liczenie prawdopodobieństwa pokonania danego poziomu”).
export async function getTowerChance(context) {
  const { player } = await requirePlayer(context);
  requireUnlocked(player.row);
  const now = context.now;
  const query = new URL(context.request.url).searchParams;
  const tower = rules().towers.find((one) => one.id === query.get('tower'));
  if (!tower) throw new ApiError(400, 'invalid_tower', 'Wybierz wieżę.');
  const way = wayOf(query.get('way'));
  const climbers = await climbersFor(context.env.DB, player, tower, now, way);
  const floor = climbers.top;
  if (climbers.missing) return json({ tower: tower.id, way, floor, chance: null });
  const entry = entryOf(player, floor, climbers, now);
  const key = await sha256Hex(JSON.stringify(entry));
  let chance = chanceCache.get(key);
  if (!chance) {
    chance = towerChance(entry, content());
    if (chanceCache.size >= CHANCE_CACHE_SIZE) chanceCache.delete(chanceCache.keys().next().value);
    chanceCache.set(key, chance);
  }
  return json({ tower: tower.id, way, floor, chance });
}

// The most floors one asking for them gets (getTowerFloors).
export const FLOORS_AT_ONCE = 100;

// GET /api/towers/floors?from=&to=: the floors from `from` to `to` as
// floorView shows them, for the board of the Wieże, at most FLOORS_AT_ONCE
// of them and none above those open, with the floors open. Without `to`, as
// many as may come from `from`.
export async function getTowerFloors(context) {
  const { player } = await requirePlayer(context);
  requireUnlocked(player.row);
  const now = context.now;
  const open = towerOpenFloors(now, content());
  const query = new URL(context.request.url).searchParams;
  const from = query.has('from') ? Number(query.get('from')) : 1;
  const to = query.has('to') ? Number(query.get('to')) : Math.min(open, from + FLOORS_AT_ONCE - 1);
  if (![from, to].every(Number.isInteger) || from < 1 || to < from || to > open || to - from + 1 > FLOORS_AT_ONCE) {
    throw new ApiError(400, 'invalid_floors', t('Podaj piętra od 1 do {open}, najwyżej {most} naraz.', { open, most: FLOORS_AT_ONCE }));
  }
  return json({ floors: Array.from({ length: to - from + 1 }, (_, index) => floorView(from + index, player.row.class_level)), open: openView(now) });
}

// { tower, floor?, way? }: an entry, on the first floor not won yet, in the
// Wieża Przymierzy with the Przymierze (`way` 'party', as before) or with
// the companions alone ('companions', #325). The report
// comes at once; the character's gains, the chest's item (worn at once in
// an empty slot, else in the bag, where the scrapper buys the weakest items
// that do not fit, as after an exploration), the Bestiariusz and the quests
// are saved with the entry.
export async function enterTower(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireUnlocked(row);
  const db = context.env.DB;
  const now = context.now;
  requireNotExploring(player, now);
  const body = await readJson(context.request);
  const tower = rules().towers.find((one) => one.id === body.tower);
  if (!tower) throw new ApiError(400, 'invalid_tower', 'Wybierz wieżę.');
  const way = wayOf(body.way);
  const record = recordOf(row);
  const climbers = await climbersFor(db, player, tower, now, way);
  if (climbers.shut) throw new ApiError(409, 'not_open', climbers.shut);
  if (climbers.missing) throw new ApiError(409, 'no_party', climbers.missing);
  // Always the first floor not won yet, never one lower or higher (the
  // author, 7.11.2026: "stopień po prostu masz konkretny i nie mozesz zejsc
  // nizej ani wyżej"). A page that names another floor saw an old state.
  const floor = climbers.top;
  if (body.floor !== undefined && body.floor !== floor) throw new ApiError(400, 'invalid_floor', `Wejść można tylko na piętro ${floor}.`);

  const entry = entryOf(player, floor, climbers, now);
  const { character, equipped } = entry;
  const taken = record.chests[tower.id] ?? [];
  const chest = towerChestFloor(floor, content()) && !taken.includes(floor);
  // A champion's trophy only at the first win of its floor in this tower.
  const beaten = record.champions[tower.id] ?? [];
  const championTrophy = !beaten.includes(floor);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const hunt = towerFight({ ...entry, seed, chest, championTrophy }, content());
  const won = hunt.tower.won;
  const applied = applyHunt(character, hunt, content());
  // The first win of a champion's floor brings an Artefakt for the Rdzeń
  // too (864 A), of the rarities of a level of the Labirynt (core.tower),
  // where the Labirynt is on; it waits in the Skrytka Rdzenia.
  const labyrinth = labyrinthOn() ? content().labyrinth : null;
  const towerLevel = labyrinth?.levels.find((level) => level.id === labyrinth.core.tower.level);
  const artifact = towerLevel && won && hunt.tower.champion && championTrophy ? makeArtifact(towerLevel.artifact, createRng(`${seed}:artifact`), content()) : null;

  // The chest's item: in an empty slot it is worn at once, else it goes to
  // the bag, and what does not fit there the scrapper buys, the weakest
  // first (as after an exploration).
  const autoEquipped = autoEquip(equipped, hunt.items, content(), gearKey(row.class_id, row.evolution, content()), row.class_level, row.level);
  const levels = campLevels(player.buildings, now, content());
  const bag = bagItems(player);
  const capacity = bagCapacityOf(player, now);
  const sellBonus = sellTermsWith(player, levels);
  const toBag = hunt.items.map((_, index) => index).filter((index) => !autoEquipped.includes(index));
  const candidates = [...bag, ...toBag.map((index) => hunt.items[index])];
  // The favourites stay, as after an exploration (favorites.js).
  const sold = toBag.length > 0 ? bagOverflow(candidates, capacity, gearKey(row.class_id, row.evolution, content()), content(), favoriteIds(row)) : [];
  const storedSold = sold.filter((index) => index < bag.length).map((index) => bag[index]);
  const soldFound = sold.filter((index) => index >= bag.length).map((index) => toBag[index - bag.length]);
  const soldFoundGold = soldFound.reduce((sum, index) => sum + sellPrice(hunt.items[index], content(), sellBonus), 0);
  const overflow = sold.length > 0 ? { capacity, count: sold.length, gold: sold.reduce((sum, index) => sum + sellPrice(candidates[index], content(), sellBonus), 0), sold: soldFound } : null;
  // The win's supplies (loot.goods), all of them, as they take none of the
  // bag's places (reward-goods.js).
  const goods = goodsWrite(hunt.goods);
  // The entry is one fight of each potion and event bonus at work and of the
  // Ołtarz's blessing (#525, the author: „jedna próba Wieży to 1 walka i
  // zużywa tyle z bonusu/mikstury”), won or lost; null where nothing
  // changes.
  const spentBuffs = Object.values(hunt.buffFights ?? {}).some((count) => count > 0) ? spendFights(entry.buffs, buffWindows(entry.buffs), hunt.buffFights) : null;
  const fortressAfter = blessingAfter(row, entry.blessing, hunt.blessingFights ?? 0);

  const report = {
    ...huntReport({ hunt, applied, character, areaId: hunt.areaId, startedAt: now, endsAt: now, autoEquipped, overflow }, content()),
    kind: 'tower',
    resultText: hunt.tower.text,
    tower: {
      id: tower.id,
      name: tower.name,
      floor,
      level: hunt.tower.level,
      floorKind: hunt.tower.kind,
      won,
      chest: hunt.tower.chest,
      lootItem: hunt.tower.lootItem,
      sureItems: hunt.tower.sureItems,
      partners: climbers.partners.map((partner) => partner.name),
      companions: climbers.companions.map((companion) => companion.name),
      // With the companions alone by the player's choice: so „Następny
      // poziom” on the report goes on that way (#325).
      ...(way === 'companions' && tower.companions && { way }),
      ...(artifact && { artifact: artifactView(artifact, content()) }),
    },
  };
  if (artifact) report.system = [...report.system, say(labyrinth.texts, 'towerArtifact', 0, { artifact: artifactView(artifact, content()).name })];
  if (goods.list.length > 0) report.summary.goods = goods.list;
  // The gems of the bag's items the scrapper bought fall out and go back to
  // the minerals (757 B), as after an exploration (hunts.js).
  // Each counted from the items still in the bag as the batch runs, as their
  // price is (the code review, 12.11.2026: a gem given back for an item
  // put into the Skrzynia Konta meanwhile stayed in it too).
  const gemsBack = fallenGems(storedSold);
  if (Object.keys(gemsBack).length > 0) report.system = [...report.system, ...gemLines(gemsBack)];
  const setGems = gemsBackSql(row.id, storedSold);
  // The trophies of the creatures beaten (#343), only of those the
  // Bestiariusz takes from a floor (towerMet, 1399 A): a floor mixes
  // creatures of every land.
  const reached = new Set(towerMet(hunt.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)), row.level, content()));
  const trophyGain = trophiesWon(row, fightsBeaten(hunt.fights, content()).filter((one) => reached.has(one.monsterId)), `${seed}:${row.id}`);
  if (trophyGain.line) report.system = [...report.system, trophyGain.line];
  const summary = {
    tower: { name: tower.name, floor },
    areaName: report.areaName,
    minutes: 0,
    result: report.result,
    resultText: report.resultText,
    xp: report.summary.xp,
    classXp: report.summary.classXp,
    penalty: 0,
    gold: report.summary.gold,
    itemsFound: report.summary.itemsFound,
    resources: {},
    materials: report.summary.materials.map(({ name, label, color, count }) => ({ name, label, color, count })),
    timePoints: report.summary.timePoints,
    bestFind: report.summary.bestFind && { name: report.summary.bestFind.name, color: report.summary.bestFind.color },
    levelAfter: applied.level,
    system: report.system,
  };

  const higher = won && floor > (record.best[tower.id] ?? 0);
  const next = {
    best: { ...record.best, [tower.id]: higher ? floor : (record.best[tower.id] ?? 0) },
    // When the highest floor was first won, for the order of the Ranking's
    // Wieże (community.js, #531): of two characters on the same floor, the
    // one there first stands higher.
    reached: higher ? { ...record.reached, [tower.id]: now } : record.reached,
    chests: { ...record.chests, [tower.id]: won && chest ? [...taken, floor].sort((a, b) => a - b) : taken },
    champions: { ...record.champions, [tower.id]: won && hunt.tower.champion && championTrophy ? [...beaten, floor].sort((a, b) => a - b) : beaten },
  };
  // The creatures fought join those the character has met (the
  // Bestiariusz), only those of the lands its level has reached (1399 A):
  // a floor mixes creatures of every land, the first one already.
  const beatenHere = hunt.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId));
  const met = [...new Set([...JSON.parse(row.met ?? '[]'), ...towerMet(beatenHere, row.level, content())])];
  const opened = areasOpened(character.classLevel, applied.classLevel, content());
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { kills: huntKills(hunt, content()), opened }));
  const found = Object.entries(hunt.materials);
  const setMaterials = found.length ? `, materials = json_set(materials, ${found.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')})` : '';
  // A new level heals fully, with the chest's item worn if it went on.
  const worn = [...equipped, ...autoEquipped.map((index) => hunt.items[index])];
  const healed = applied.levelled ? hpAfterHunt({ character, applied, hunt, equipped: worn, name: row.name }, content()) : null;
  const storedPrice = storedSold.length > 0 ? soldGold(row.id, storedSold, sellBonus) : { sql: '0', binds: [] };
  const insertItem = db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, ?)');

  const results = await atomically(db, [
    sameVersion(db, row),
    db
      .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(row.id, `${row.id}:tower:${seed}`, 'tower', now, JSON.stringify(summary), JSON.stringify(report)),
    trimReports(db, row.id, 'tower'),
    db
      .prepare(
        `UPDATE characters SET level = ?, xp = ?, class_level = ?, class_xp = ?, gold = MAX(0, gold + ? + ${storedPrice.sql})${setMaterials}${setGems.sql}${goods.sql}${trophyGain.sql},
           time_points = time_points + ?, met = ?, quests = CASE WHEN quests = ? THEN ? ELSE quests END, towers = ?${spentBuffs ? ', buffs = ?' : ''}${fortressAfter ? ', fortress = ?' : ''}${healed !== null ? ', hp = ?, hp_at = ?' : ''},
           version = version + 1
         WHERE id = ?`,
      )
      .bind(
        applied.level,
        applied.xp,
        applied.classLevel,
        applied.classXp,
        hunt.gold + soldFoundGold,
        ...storedPrice.binds,
        ...found.flatMap(([key, count]) => [path(key), path(key), count]),
        ...setGems.binds,
        ...goods.binds,
        ...trophyGain.binds,
        applied.timePoints,
        JSON.stringify(met),
        row.quests,
        quests,
        JSON.stringify(next),
        ...(spentBuffs ? [JSON.stringify(spentBuffs)] : []),
        ...(fortressAfter ? [fortressAfter] : []),
        ...(healed !== null ? [healed, now] : []),
        row.id,
      ),
    // The Próby Gildii's trial too: the creatures and the fight won, on a
    // floor of a level at most so many below the character's
    // (guild-trials.js; the author: 488 A).
    ...trialProgress(db, row.id, { kills: huntKills(hunt, content()), towerWins: won && floor >= trialTowerFloor(row.level, content()) ? 1 : 0 }, now),
    ...(storedSold.length > 0 ? [db.prepare('DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))').bind(row.id, JSON.stringify(storedSold.map((item) => item.id)))] : []),
    ...trophyGain.house(db, now),
    // The champion's Artefakt into the Skrytka Rdzenia (core.js).
    ...(artifact ? [db.prepare('INSERT INTO core_artifacts (character_id, data, created_at) VALUES (?, ?, ?)').bind(row.id, artifactData(artifact), now)] : []),
    // The win's items last: the database may give a new item the id of an
    // item gone from the bag meanwhile, which the scrapper's price, gems and
    // deletion above, counted by the ids read, would then take for the one
    // they sell (the code review, 12.11.2026). One put on at once in an
    // empty slot is bound to the account, as any worn (#418).
    ...hunt.items.flatMap((item, index) => (soldFound.includes(index) ? [] : [insertItem.bind(row.id, autoEquipped.includes(index) ? item.slot : null, JSON.stringify(autoEquipped.includes(index) ? { ...item, bound: true } : item), now)])),
  ]);
  const after = await loadPlayer(db, session.userId);
  return json({
    report: { id: results[1].meta.last_row_id, createdAt: now, ...report },
    towers: await towersView(db, after, now),
    character: characterView(after, now),
  });
}
