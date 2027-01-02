// Hunts on server time: the start stores the start time, length and seed; the
// claim after the end runs the engine with that seed and saves the report.

import {
  addBuff,
  addQuestProgress,
  applyHunt,
  canonicalCounts,
  mealName,
  mealOf,
  mealRoom,
  mealStrength,
  mealTime,
  mealUse,
  mealWith,
  mealWithSide,
  sideDish,
  sideMealOf,
  boonLines,
  faintForfeit,
  areaDangers,
  areaFor,
  areasOpened,
  areaOpenFor,
  areaUnlockLevel,
  autoEquip,
  bagOverflow,
  bondBonus,
  buffWindows,
  cardExplorationBonus,
  claimWindows,
  companionAfterErrand,
  companionAfterHunt,
  companionFormId,
  companionGoes,
  companionStays,
  campLevels,
  challengeFrom,
  challengeOpen,
  countList,
  createRng,
  faintShare,
  gearKey,
  scoutChances,
  scoutedCreature,
  scouting,
  carryLimit,
  drawRumor,
  durationsUpTo,
  faintChances,
  fightKind,
  kindLine,
  hpAfterHunt,
  huntDurations,
  isUnlocked,
  huntKills,
  eventChoices,
  eventFor,
  eventMate,
  eventView,
  huntReport,
  lengthsTo,
  longestHunt,
  nextHuntUnlock,
  oakParts,
  optionCost,
  optionLock,
  potionsPerKind,
  questCreatures,
  rareCatchUp,
  rumorFactor,
  rumorToday,
  sellPrice,
  resolveEvent,
  signBonus,
  huntYield,
  huntNews,
  faintMoment,
  newsMoment,
  optionWindows,
  materialView,
  simulateHunt,
  spendFights,
  threatLevel,
  partySamples,
  threatKey,
  threatParty,
  tripLengths,
  unknownCreatures,
  withBoon,
  yardClassXp,
  fightsBeaten,
} from '../engine/index.js';
import { say } from '../engine/text.js';
import { huntWait, mountRiding, mountStage, relationShorter } from '../engine/stable.js';
import { finishBrewing } from './brewing.js';
import { content } from './content.js';
import { osadaOf } from './fresh-start.js';
import {
  bagCapacityOf,
  bagItems,
  buffsOf,
  characterView,
  currentHp,
  earlyAreaOf,
  engineCharacter,
  equippedItems,
  huntsCount,
  huntsLeft,
  loadPlayer,
  questsNow,
  blessingAfter,
  blessingOf,
  requireIdle,
  requireIdlePlayer,
  requirePlayer,
  settlementOpen,
  strangersTo,
  trophiesFor,
  trophiesWon,
  rumorOf,
} from './characters.js';
import { sha256Hex, toHex } from './encoding.js';
import { assertion, atomically, characterChanged, raced, sameVersion } from './atomic.js';
import { keeperFound } from './guild-keeper.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { cardsOn, eventDraftsOn, eventsOn, fortressOn, settlementOn } from './features.js';
import { breakRefused, echoAhead, echoRead, invadedSql, invasionClaim, invasionRead, invasionsHere, riftTrip, riftTripGone } from './invasions.js';
import { cardsDropFor, cardUpserts, droppedCards, droppedEffect, dropsOf, effectChance, effectFoundLine, effectUpserts, ownCardCollection, packGains, packViews } from './cards.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { expeditionMinutes } from './guild-expedition.js';
import { bannerBonus, landMinutes } from './guild-lands.js';
import { huntFamePoints } from './fame.js';
import { featGains } from './achievements.js';
import { favoriteIds } from './favorites.js';
import { fallenGems, gemNamed, gemsBackSql, soldGold } from './inventory.js';
import { scrapFinds } from './crafting.js';
import { acornLines, leafOf, oakDay, oakNotes, withOakNotes } from './oak.js';
import { afterEvent } from './relations.js';
import { perkOf, rareOddsOf, sellTermsWith } from './perks.js';
import { addTo, finishGathering } from './professions.js';
import { pantryOf, potionUsableBy, potionsOf, usablePotionsOf } from './professions-view.js';
import { finishCooking } from './cooking.js';
import { minigameOutcome } from './minigame.js';
import { ridingOf } from './mounts.js';
import { trimReports } from './reports.js';
import { tripCrew } from './trips.js';
import { finishCrafting } from './workshop.js';
import { finishJewels } from './jewelcraft.js';
import { finishMining } from './mining.js';
import { finishFishing } from './fishing.js';
import { finishFarming } from './farming.js';
import { cultivationShare, finishCultivation } from './cultivation.js';
import { rowLevels } from './kept.js';
import { applyPartyEvent, checkedChoice, leaderView, resolveAuto, resolvePartyRow, tripEvent, tripLine } from './party-events.js';
import { quickTrip, threatCrew } from './parties.js';
import { wantedAfterHunt, wantedGoing, wantedOnTrip } from './wanted.js';
import { keptWeek, weekFor } from './weeks.js';
import { winterGainSql } from './winter.js';

// A JSON path for a resource id with a hyphen ("iron-ore").
const resourcePath = (id) => `$."${id}"`;

// The threat's sample explorations hang only on those who go, as they stand
// in a fight, and on the place (threatKey), so the server keeps them: this
// copy of it in its memory, and all of them in the store of the place where
// the server runs (the Cache API), for a day, by the game's version. A player
// who comes back to a place, or whose ally only gained some XP, waits for
// nothing (24.12.2026: one place for a party of five takes thousands of
// fights). Not in `npm run dev` and the tests, whose version is always the
// same while the engine changes.
const samplesCache = new Map();
const SAMPLES_CACHE_SIZE = 400;
const storeAddress = async (env, key) => `https://insightrpg.com/kept/threat/${encodeURIComponent(env.APP_VERSION)}/${await sha256Hex(key)}`;
async function storedSamples(env, key) {
  if (env.APP_VERSION === 'dev') return null;
  try {
    const store = await caches.open('threat');
    return (await (await store.match(await storeAddress(env, key)))?.json()) ?? null;
  } catch {
    // Without the store the fights are fought.
    return null;
  }
}
async function storeSamples(env, key, samples) {
  if (env.APP_VERSION === 'dev') return;
  try {
    const store = await caches.open('threat');
    await store.put(await storeAddress(env, key), new Response(JSON.stringify(samples), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' } }));
  } catch {
    // The next one fights them again.
  }
}
// Two halves of the same samples, each with some of the lengths.
const joinedSamples = (one, other) => {
  if (!one || !other) return one ?? other;
  const more = other.trips.filter(({ minutes }) => !one.trips.some((went) => went.minutes === minutes));
  return more.length === 0 ? one : { ...one, trips: [...one.trips, ...more].sort((a, b) => a.minutes - b.minutes) };
};

// Whether the character has rested to full HP now, at home: the wounds of
// its companions heal with its own (companions.js).
export function restedNow(player, now) {
  if (player.activity) return false;
  const { hp, maxHp } = currentHp(player, now);
  return hp >= maxHp;
}

// The companions hired in the Osada who would go on an exploration now:
// those who do not stay in the Kwatery, a wounded one once the character
// has rested to full HP; with the character, at most parties.size. In a
// Drużyna too: the character's own explorations take them, and only the
// Drużyna's trip goes without them (beginHunt's `party`; players and the
// author, 18.11.2026: „z drużyną/z towarzyszami”). Until then a character
// in a Drużyna went on its own explorations alone (828 B).
// `rested`: whether it has, when the caller knows it already.
export function companionsGoing(player, now, rested = restedNow(player, now)) {
  const hired = JSON.parse(player.row.settlement ?? '{}').companions ?? [];
  return hired.filter((companion) => companionGoes(companion, { rested })).slice(0, content().balance.parties.size - 1);
}

// The hired companions who would go on an exploration but wait wounded for
// the character to rest to full HP (companionReady in the engine), with
// their names and looks: for the Walka screen, so nobody sets out without
// them unawares (a player, 16.11.2026: „nie wiesz klikając kolejną wyprawę i
// idziesz sam bez nich”), in a Drużyna too, whose own explorations take
// them (companionsGoing).
export function woundedWaiting(player, now) {
  if (!settlementOn()) return null;
  const hired = JSON.parse(player.row.settlement ?? '{}').companions ?? [];
  const wounded = hired.filter((companion) => companion.wounded && !companionStays(companion));
  if (wounded.length === 0 || restedNow(player, now)) return null;
  return { companions: wounded.map((companion) => ({ name: companion.name, appearance: companion.appearance })) };
}

// The companions going along as their fights count them: each with its
// gear and what its relation's standing gives it in a fight (the code
// review, 13.11.2026: a closer bond kept the threat of before); its levels
// are its character's since 1287 B, which the key holds already.
const companionsInFights = (companions) => companions.map((companion) => [companion.id, companion.gear, bondBonus(companion, content())]);

// A short mark of the companions who would go along on an exploration now,
// as the threat counts them (cachedSamples), or null for none: the same
// companions give the same mark, the first number drawn with them as the
// seed. The Walka screen asks for the threat again when it changes (its
// buildKey), with a hire, a dismissal, a wound, a closer bond, a level or
// an item given (characterView; the code review, 13.11.2026: it kept the
// threat of before until the screen was opened again).
export function companionsKey(player, now, rested) {
  const fighting = settlementOn() ? companionsInFights(companionsGoing(player, now, rested)) : [];
  return fighting.length > 0 ? createRng(JSON.stringify(fighting)).int(0, 2 ** 30).toString(36) : null;
}

// `hard`: against the creatures of a Trudna wyprawa (true, 629 A) or of a
// Piekielna ('hell'). `healing`: the healing potions taken along
// (healingFor), which the explorations drink as on the way (threatSamples'
// trips, alone too since 1429 B). `crew`: the others of a Drużyna's trip as
// it would go (parties.js: threatCrew), who fight beside the character in
// place of its companions. `hpShare`: the HP it sets out with, in tenths of its most (hpTenths).
// `wanted`: the poster in hand for this place (wantedGoing), or null.
// `week`: the week of the year it would set out in. `upTo`: only the lengths
// up to it are asked for, or null for all of the character's: the kept
// samples get the explorations of the lengths they still lack.
async function keptSamples(env, player, character, equipped, areaId, now, { hard = false, healing = null, crew = null, hpShare = 1, wanted = null, week = null, upTo = null } = {}) {
  // The companions who would go along fight beside the character
  // (companions.js); a Drużyna's trip goes without them.
  const companions = settlementOn() && !crew ? companionsGoing(player, now) : [];
  // The Sala trofeów's bonuses for the place's creatures, the copies' too,
  // as the exploration takes them (beginHunt, parties.js).
  const ids = areaDangers(content().areasById[areaId], content()).map((danger) => danger.monsterId);
  const trophies = trophiesFor(player, now, ids);
  const partners = (crew ?? []).map((one) => ({ character: one.character, equipped: one.equipped, hpShare: one.hpShare, potions: one.potions, healBelow: one.healBelow, trophies: trophiesFor(one.member, now, ids) }));
  const party = threatParty({ character, equipped, areaId, hpShare, companions, partners, hard, healing, wanted, week, trophies }, content());
  const key = threatKey(party);
  // Its explorations only up to the character's longest (#335): a longer
  // one is never shown.
  const longest = longestHunt(character.level, content());
  const lengths = upTo === null ? tripLengths(longest, content()) : lengthsTo(upTo, longest, content());
  const lacked = () => lengths.filter((minutes) => !samples?.trips.some((one) => one.minutes === minutes));
  let samples = samplesCache.get(key) ?? null;
  if (lacked().length > 0) {
    samples = joinedSamples(samples, await storedSamples(env, key));
    const missing = lacked();
    if (missing.length > 0) {
      samples = joinedSamples(samples, partySamples(party, { lengths: missing }, content()));
      await storeSamples(env, key, samples);
    }
    samplesCache.delete(key);
    if (samplesCache.size >= SAMPLES_CACHE_SIZE) samplesCache.delete(samplesCache.keys().next().value);
    samplesCache.set(key, samples);
  }
  return samples;
}

// The healing potions of ?heal=…&below=…&kind=… for the threat
// (potions.js): as many as asked of the kind chosen and, where the bag has
// fewer of it, of the weaker ones after it (kindLine, 959), the strongest
// carried without a kind, drunk below the mark asked. `potions`: the same
// by id, for the explorations of the threat (threatSamples), with the
// mana potions of ?mana=…&manaKind=… chosen the same way, which they drink
// as on the way since the mana goes on from fight to fight (1220 B). Null
// without either.
function healingFor(player, params) {
  const { healBelow, healBelowChoices } = content().potionUse;
  const asked = Number(params.get('below') ?? healBelow);
  const below = healBelowChoices.includes(asked) ? asked : healBelow;
  const line = (kind, countKey, kindKey) => {
    const count = Number(params.get(countKey) ?? 0);
    return Number.isInteger(count) && count > 0 ? kindLine(usablePotionsOf(player.row), kind, params.get(kindKey), count, content()) : [];
  };
  const heal = line('heal', 'heal', 'kind');
  const mana = line('mana', 'mana', 'manaKind');
  if (heal.length === 0 && mana.length === 0) return null;
  const amounts = heal.flatMap((one) => Array.from({ length: one.count }, () => one.amount));
  const potions = Object.fromEntries([...heal, ...mana].map((one) => [one.id, one.count]));
  return { count: amounts.length, amount: amounts[0] ?? 0, amounts, below, potions };
}

// The potions an exploration of `minutes` takes along (potions.js): those
// that work in fights and that the character may use, from their level of
// the character or with their recipes known (potionUsableBy, 1272), of each
// at most as many as the character has and as the exploration has fights,
// and one fern brew.
function takenPotions(player, asked, minutes) {
  if (asked === undefined || asked === null) return {};
  if (typeof asked !== 'object' || Array.isArray(asked)) throw new ApiError(400, 'invalid_potions', 'Wybierz mikstury na wyprawę.');
  const have = potionsOf(player.row);
  const most = potionsPerKind(minutes, content());
  const taken = {};
  for (const [id, count] of Object.entries(asked)) {
    const potion = content().potionsById[id];
    if (!potion || !fightKind(potion)) throw new ApiError(400, 'invalid_potions', 'Tej mikstury nie zabiera się na wyprawę.');
    const limit = Math.min(have[id] ?? 0, carryLimit(potion, most));
    if (!Number.isInteger(count) || count < 0 || count > limit) throw new ApiError(400, 'invalid_potions', `Zabierz od 0 do ${limit} szt.`);
    // One above the character's level whose recipe it does not know waits
    // for either (1272).
    if (count > 0 && !potionUsableBy(player.row, potion)) {
      throw new ApiError(400, 'potion_level', `${potion.counted[0]} zabierzesz na wyprawę od ${potion.level}. poziomu postaci albo gdy poznasz przepis w Alchemii.`);
    }
    if (count > 0) taken[id] = count;
  }
  return taken;
}

// The bag's potions with those set aside for the road back (`back`), less
// those drunk on it.
function potionsBack(row, back, drunk) {
  const bag = { ...potionsOf(row) };
  for (const [id, count] of Object.entries(back)) bag[id] = (bag[id] ?? 0) + count;
  for (const [id, count] of Object.entries(drunk)) bag[id] = (bag[id] ?? 0) - count;
  return Object.fromEntries(Object.entries(bag).filter(([, count]) => count > 0));
}

// The challenge an exploration or a Drużyna's trip set out with, as kept
// (beginHunt's options, parties.js's crew): 'hell' for a Piekielna wyprawa,
// true for a Trudna (629 A), false for a plain one (simulateHunt's `hard`).
const challengeOf = (kept) => (kept.hell === true ? 'hell' : kept.hard === true);

// Inner regions open with the class level (areaUnlockLevel).
const areaLocked = (area) =>
  new ApiError(403, 'area_locked', `To miejsce odblokujesz na poziomie klasy ${areaUnlockLevel(area, content())}.`);

// The elites and champions beaten on an exploration, none on one lost.
const rareBeaten = (hunt) => (hunt.forfeit ? 0 : hunt.fights.filter((fight) => fight.won === true && (fight.elite || fight.champion)).length);

// What an exploration adds to the achievements' counts (achievements.js):
// the creatures beaten (`kills`, as the quests count them), the champions
// and wanted beaten, and its gold; nothing for one lost (forfeit).
function huntFeats(hunt, kills, minutes) {
  if (hunt.forfeit) return {};
  const won = hunt.fights.filter((fight) => fight.won === true);
  return {
    monsters: Object.values(kills).reduce((sum, count) => sum + count, 0),
    champions: won.filter((fight) => fight.champion).length,
    wanted: won.filter((fight) => fight.wanted).length,
    gold: Math.max(0, Math.round(hunt.gold ?? 0)),
    // Among the character's feats (#366): the elites and
    // champions beaten and the exploration's minutes, as its quests count
    // them.
    rare: rareBeaten(hunt),
    huntMinutes: Math.max(0, Math.round(minutes ?? 0)),
  };
}

// The faint chances of each length (faintChances) as their threat levels,
// rounded to a hundredth of a percent for the page, and the lower or the
// higher of two for each length: a level of the lower or the higher chance
// is the lower or the higher level, as threatLevel only rises with it.
const levelsOf = (chances) => Object.fromEntries(Object.entries(chances).map(([minutes, chance]) => [minutes, threatLevel(chance)]));
const chancesOf = (chances) => Object.fromEntries(Object.entries(chances).map(([minutes, chance]) => [minutes, Math.round(chance * 10000) / 10000]));
const eachLength = (chances, other, pick) => Object.fromEntries(Object.entries(chances).map(([minutes, chance]) => [minutes, pick(chance, other[minutes] ?? chance)]));

// The challenge a request about an exploration asks for: a Piekielna, which
// wins when both come, a Trudna or none, and none that the character has not
// got yet (challengeOpen).
function askedChallenge(params, character) {
  const hard = params.get('hell') === '1' ? 'hell' : params.get('hard') === '1';
  return challengeOpen(hard, character, content()) ? hard : false;
}

// The character of `row` as it would set out now: with what its mount gives in
// the fights (ridingOf), which is an exploration's alone, so nothing else that
// asks for the character has it (engineCharacter).
function setOutCharacter(row) {
  const riding = ridingOf(row);
  return { ...engineCharacter(row), ...(riding && { riding }) };
}

// ?area=… asks for one inner region, which keeps each request within the CPU
// limit, ?land=… for each open inner region of one region. Without either
// the answer covers the inner region of each region that fits the
// character's level, if it is open. ?party=1: the threat of a Drużyna's
// trip, the character with the copies of the others that would go now, at
// full HP and without potions (gracz (poz. 95), 24.11.2026: „żeby system
// przeliczał ryzyko wyprawy dla drużyny razem z innymi graczami w
// drużynie”; parties.js: threatCrew), for any member since 1.12.2026, each
// area's answer with `party` true; without a copy to take, the character's
// own.
export async function huntOptions(context) {
  const { player } = await requirePlayer(context);
  const character = setOutCharacter(player.row);
  const equipped = equippedItems(player);
  const { hp, maxHp } = currentHp(player, context.now);
  const params = new URL(context.request.url).searchParams;
  const only = params.get('area') ?? params.get('region');
  const area = only !== null && areaFor(only, character.level, content());
  if (only !== null && !area) throw new ApiError(400, 'invalid_area', 'Nie ma takiego miejsca.');
  // ?land=…: every open place of one land, for the safer place the Walka
  // screen points to by a threat too high (1579).
  const landId = params.get('land');
  const land = landId !== null && content().regionsById[landId];
  if (landId !== null && !land) throw new ApiError(400, 'invalid_area', 'Nie ma takiego miejsca.');
  // A place opened early in the Sala prób is open too (trial-hall.js).
  const early = earlyAreaOf(player.row);
  if (area && !areaOpenFor(area, character.classLevel, early, content())) throw areaLocked(area);
  const opened = (candidate) => areaOpenFor(candidate, character.classLevel, early, content());
  const areas = area
    ? [area]
    : land
      ? land.areas.filter(opened)
      : content().regions.map((region) => areaFor(region.id, character.level, content())).filter(opened);
  // threatAvoiding and threatSeeking: the same exploration with the elite and
  // the champion avoided or sought, from the same sample explorations; the
  // first is never above the threat, the second never below it. Healing
  // potions taken along count too (healingFor).
  const met = JSON.parse(player.row.met ?? '[]');
  const healing = healingFor(player, params);
  const crew = params.get('party') === '1' ? await threatCrew(context.env.DB, player) : null;
  // What the exploration would set out with now, as beginHunt takes it: the
  // HP in tenths, as the page asks again (its hpStep), the week of the year,
  // a rumor and the reputation's rareOdds, which bring the elite and the
  // champion more often, and the poster in hand for the place.
  const hpShare = Math.min(1, Math.max(0.05, Math.floor((hp / maxHp) * 10) / 10));
  const week = weekFor(player.row, context.now);
  const stored = JSON.parse(player.row.settlement ?? '{}');
  const rareMore = rareOddsOf(player.row);
  // Each length the character may go on, no longer one (#335): the slider
  // offers no other, and the lengths up to 8 hours would double the work
  // and the answer for those who may not go on them yet.
  const longest = longestHunt(character.level, content());
  // ?minutes=…: only the lengths up to it, as the circles of a land show the
  // threat at one length and need no other (24.12.2026).
  const last = Number(params.get('minutes'));
  const upTo = durationsUpTo(longest, content()).includes(last) ? last : null;
  // ?hard=1: the threats of a Trudna wyprawa, ?hell=1 of a Piekielna (which
  // wins when both come), from the level each opens at (629 A; the author,
  // 19.11.2026).
  const hard = askedChallenge(params, character);
  // The Warownia's Strażnica: the chances of an elite, a champion and an
  // event for each length, plain and with the rare sought, and from its 2nd
  // level the place's creatures to track (fortress.js).
  const watch = fortressOn() ? scouting(campLevels(player.buildings, context.now, content()), content()) : null;
  const rounded = (chances) => Object.fromEntries(Object.entries(chances).map(([key, value]) => [key, Math.round(value * 1000) / 1000]));
  // With all that makes them more frequent on the exploration itself: a rumor
  // about the place and Gruba zwierzyna (rareOddsOf).
  const scoutView = (place, threat, { catchUp, rumor }) => ({
    chances: Object.fromEntries(Object.keys(threat).map((minutes) => [minutes, rounded(scoutChances(place, Number(minutes), content(), { catchUp, rumor, more: rareMore }, eventsOn()))])),
    chancesSeeking: Object.fromEntries(
      Object.keys(threat).map((minutes) => [minutes, rounded(scoutChances(place, Number(minutes), content(), { catchUp, seekRare: true, rumor, more: rareMore }, eventsOn()))]),
    ),
    ...(watch.track > 0 && {
      scout: {
        share: watch.track,
        // How many creatures at once: two with the oak's Drugi trop.
        count: Math.max(1, leafOf(player.row, 'second-trail')),
        creatures: [...new Set([...place.encounters, ...(place.tough ?? [])].flatMap((encounter) => encounter.monsters))].map((id) => ({ id, name: content().monstersById[id].name })),
      },
    }),
  });
  return json({
    hp,
    maxHp,
    areas: await Promise.all(areas.map(async (place) => {
      const { id } = place;
      const rumor = rumorFactor(rumorOf(player.row, stored, context.now), id, context.now, content());
      // The chance of a defeat for each length: on an exploration that
      // meets the place's elite or champion, whichever is stronger for the
      // character (the author, 22.12.2026), with them sought (never below
      // it), and avoided, on one without them (never above it), each with
      // its level. The Walka screen shows the chance under the level since
      // 1579 (8.12.2026).
      const chancesWith = async (wanted) => {
        const samples = await keptSamples(context.env, player, character, equipped, id, context.now, { hard, healing, crew, hpShare, wanted, week, upTo });
        const input = { character, equipped, areaId: id, longest, upTo };
        const plain = faintChances({ ...input, rumor, rareMore }, content(), samples);
        return {
          foe: samples.foe,
          plain,
          avoiding: eachLength(plain, faintChances({ ...input, avoidRare: true }, content(), samples), Math.min),
          seeking: eachLength(plain, faintChances({ ...input, seekRare: true, rumor, rareMore }, content(), samples), Math.max),
        };
      };
      // With a poster in hand for the place its target is met too, avoided
      // or not, and the page tells what the chance is without it (`wanted`).
      // Not in a safe place, where one only flees from it.
      const poster = settlementOn() && !place.safe ? wantedGoing(player.row, stored, place) : null;
      const without = poster && (await chancesWith(null));
      // Never lower with it: the samples of the two are not the same.
      const { foe, ...found } = await chancesWith(poster);
      const { plain, avoiding, seeking } = without ? Object.fromEntries(Object.entries(found).map(([choice, chances]) => [choice, eachLength(chances, without[choice], Math.max)])) : found;
      const threat = levelsOf(plain);
      return {
        id,
        ...(hard && { [hard === 'hell' ? 'hell' : 'hard']: true }),
        ...(crew && { party: true }),
        threat,
        threatAvoiding: levelsOf(avoiding),
        threatSeeking: levelsOf(seeking),
        faint: chancesOf(plain),
        faintAvoiding: chancesOf(avoiding),
        faintSeeking: chancesOf(seeking),
        ...(foe && { foe }),
        ...(without && { wanted: { name: poster.name, female: poster.female === true, faint: chancesOf(without.plain), faintAvoiding: chancesOf(without.avoiding), faintSeeking: chancesOf(without.seeking) } }),
        ...(watch && scoutView(place, threat, { catchUp: rareCatchUp(character.level, place, met, content()), rumor })),
      };
    })),
  });
}

// The sample explorations of „Co przyniesie wyprawa” (huntYieldView): as
// many as keep its averages steady and the answer quick (48 since
// 10.12.2026: with 16 the average of one place and length came out up to a
// tenth too high or too low, by the luck of its few samples), and the most
// materials it names, the most frequent first.
const YIELD_SAMPLES = 48;
const YIELD_MATERIALS = 8;

// The meal's bonus on an exploration of `minutes` for „Co przyniesie
// wyprawa” (huntYieldView): `portions` of the dish `dishId` eaten as it sets
// out, on top of the same dish at work, or else the meal at work, as
// mealAtStart counts them but without its checks; null without either, or
// where the game has no Gotowanie.
function yieldMeal(player, dishId, portions, minutes, sideId = null, sidePortions = 1) {
  const cooking = content().cooking;
  if (!cooking) return null;
  const longer = leafOf(player.row, 'hearty-meal') || 1;
  // As many of `count` portions of `dish` as there is room for, on top of `before`.
  const eaten = (dish, count, before) => {
    const room = before?.dish === dish.id ? mealRoom(before, content(), longer) : cooking.meal.most;
    const asked = Number.isInteger(count) ? Math.max(1, count) : 1;
    return room > 0 ? mealWith(dish.id, Math.min(room, asked), before, content(), longer) : before;
  };
  const before = mealOf(player.row.meal, content());
  const dish = dishId ? content().dishesById[dishId] : undefined;
  const meal = dish ? eaten(dish, portions, before) : before;
  const sideBefore = sideMealOf(player.row.meal, content());
  const chosen = sideId && leafOf(player.row, 'two-meals') > 0 ? content().dishesById[sideId] : null;
  const side = chosen && sideDish(chosen) ? eaten(chosen, sidePortions, sideBefore) : sideBefore;
  return bonusWithSide(meal && mealUse(meal, minutes, content()).bonus, side && mealUse(side, minutes, content()).bonus);
}

// What the meal and the second dish (the oak's Druga potrawa) give an
// exploration together, as simulateHunt takes it: the second beside the
// first, or in its place where there is no other; null for neither.
const bonusWithSide = (bonus, side) => (bonus ? { ...bonus, ...(side && { side }) } : (side ?? null));

// GET /api/hunts/news: the Wieści z wyprawy (1581 A; the author's choice,
// 8.12.2026) of the exploration on its way, as it was simulated when it set
// out (runAtStart): its fights and finds that have come by now, each at its
// moment, and the moment and kind of the next (huntNews in the engine),
// never more, so nothing tells a fight before its time. { news: null } for
// none on its way, one that set out before the news (simulated at its
// claim), or a Szybkie or a Błyskawiczne polowanie, over as it starts.
export async function huntNewsView(context) {
  const { player } = await requirePlayer(context);
  const activity = player.activity;
  if (activity?.kind !== 'hunt' || JSON.parse(activity.options ?? '{}').quick === true) return json({ news: null });
  const hunt = await keptRun(context.env.DB, player.row.id, activity.seed);
  if (!hunt) return json({ news: null });
  const when = { startedAt: activity.started_at, endsAt: activity.ends_at, minutes: activity.minutes, now: context.now };
  const { news, next } = huntNews(hunt, when);
  return json({ news: { startedAt: activity.started_at, items: news, next } });
}

// „Co przyniesie wyprawa” (1578, 8.12.2026): what an exploration of
// ?minutes=… at ?area=… brings on average (huntYield in the engine): the
// character as it is now, with what it would set out with as beginHunt
// keeps it and huntClaim counts it (its companions, the guild's bonuses and
// banner, the Znak dnia, the week, the Ołtarz's blessing, the Sala
// trofeów's bonuses and the cards, the rumor and the Bractwo's perks) and
// the choices asked: ?avoid=1 or ?seek=1 (the elite and the champion),
// ?hard=1 or ?hell=1, ?meal=… with ?portions=… (a dish eaten as it sets
// out, else the meal at work), and the healing and mana potions taken
// along, asked as for the threat (healingFor): without them an exploration
// that goes well only with potions had no sample that ended as planned, and
// nothing to show under a low threat (the author, 22.12.2026). Each sample
// sets out with full HP: the threat (huntOptions) tells the risk, this the
// reward of an exploration that goes as planned. The seeds come from the place and the
// length, so the same character gets the same answer. Alone with its
// companions: not a Drużyna's trip, nor the Przymierze's echoes, who take
// no XP (0.5.72). `yield` is null where no sample ended as planned.
export async function huntYieldView(context) {
  const { player } = await requirePlayer(context);
  const now = context.now;
  const row = player.row;
  const params = new URL(context.request.url).searchParams;
  const character = setOutCharacter(row);
  const area = areaFor(params.get('area') ?? '', character.level, content());
  if (!area) throw new ApiError(400, 'invalid_area', 'Nie ma takiego miejsca.');
  if (!areaOpenFor(area, character.classLevel, earlyAreaOf(row), content())) throw areaLocked(area);
  const minutes = Number(params.get('minutes'));
  if (!huntDurations(row.level, content()).includes(minutes)) throw new ApiError(400, 'invalid_duration', 'Wybierz czas wyprawy.');
  const avoidRare = params.get('avoid') === '1';
  const seekRare = !avoidRare && params.get('seek') === '1';
  const hard = askedChallenge(params, character);
  const healing = healingFor(player, params);
  const stored = JSON.parse(row.settlement ?? '{}');
  const seat = player.guildHunt ?? null;
  // The Talia Systemu's bonus of the cards won (884 A), as huntClaim counts
  // it: the character's own cards only.
  const ownCards = cardsOn() && content().cards ? (await ownCardCollection(context.env.DB, row.id)).size : null;
  const yard = fortressOn() ? yardClassXp(campLevels(player.buildings, now, content()), content()) : null;
  const found = huntYield(
    {
      character,
      equipped: equippedItems(player),
      hp: currentHp(player, now).maxHp,
      name: row.name,
      areaId: area.id,
      minutes,
      avoidRare,
      seekRare,
      rumor: avoidRare ? 1 : rumorFactor(rumorOf(player.row, stored, now), area.id, now, content()),
      rareMore: avoidRare ? 0 : rareOddsOf(row),
      materialsMore: perkOf(row, 'materialDrops'),
      seat,
      banner: await bannerBonus(context.env.DB, row.id, area.id, now),
      sign: signBonus(area.id, now, content()),
      companions: settlementOn() ? companionsGoing(player, now) : [],
      met: JSON.parse(row.met ?? '[]'),
      trophies: trophiesFor(player, now, areaDangers(area, content()).map((danger) => danger.monsterId)),
      blessing: blessingOf(row),
      hard,
      week: weekFor(row, now),
      meal: yieldMeal(player, params.get('meal'), Number(params.get('portions') ?? 1), minutes, params.get('side'), Number(params.get('sidePortions') ?? 1)),
      ...(healing && { potions: healing.potions, healBelow: healing.below }),
      cards: ownCards !== null && { maxed: [], owned: [], ...cardExplorationBonus(ownCards, content()) },
    },
    {
      seed: `yield:${area.id}:${minutes}`,
      samples: YIELD_SAMPLES,
      xpShare: cultivationShare(row)?.share ?? 0,
      classXpShare: (seat?.classXp > 0 ? seat.classXp : 0) + (yard?.share > 0 ? yard.share : 0),
    },
    content(),
  );
  return json({
    area: area.id,
    minutes,
    yield: found && {
      xp: found.xp,
      xpRange: found.xpRange,
      classXp: found.classXp,
      gold: found.gold,
      resources: found.resources,
      // The materials met, the most frequent first, of each its share of
      // the samples.
      materials: Object.entries(found.materials)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, YIELD_MATERIALS)
        .map(([key, share]) => {
          const { materialId, label, rarityName, color } = materialView(key, 0, content());
          return { key, materialId, label, rarityName, color, share: Math.round(share * 100) / 100 };
        }),
    },
  });
}

// Szybkie Polowanie: from the level of its unlock (quick-hunts in
// data/unlocks.json), `count` of them, back `refillHours` after the last
// (data/balance.json, quickHunt), an exploration of `minutes` in the inner
// region chosen, with the same choices as "Wyrusz", that ends as it starts,
// so its report comes with the answer (DECISIONS.md, "Szybkie Polowanie").
// Asked with `kind` "flash", it is a Błyskawiczne polowanie instead: a
// shorter one, counted the same way (flashHunt). Asked with `along`, it
// takes the echoes of the character's Przymierze as a "Wyrusz" with them
// does (parties.js: quickTrip; the author, 4.12.2026), and the answer says
// who went ({ went, left }).
export async function quickHunt(context) {
  const { session, player } = await requireIdlePlayer(context);
  if (!isUnlocked('quick-hunts', player.row.level, content())) {
    throw new ApiError(403, 'locked', `Szybkie Polowanie i Błyskawiczne polowanie odblokujesz na poziomie postaci ${content().unlocksById['quick-hunts'].level}.`);
  }
  const now = context.now;
  const body = await readJson(context.request);
  const flash = body.kind === 'flash';
  // The Szybkie Polowania counted by the day before 0.2.20 (day, used) go.
  const { day, used, ...stored } = JSON.parse(player.row.quick_hunts ?? 'null') ?? {};
  const kind = flash ? 'flash' : 'quick';
  const rules = content().balance[flash ? 'flashHunt' : 'quickHunt'];
  const count = huntsCount(player.row, kind);
  const { left } = huntsLeft(player.row, kind, now);
  if (left === 0) {
    if (flash) throw new ApiError(409, 'no_flash_hunts', `Błyskawiczne polowania się skończyły. Wrócą po ${rules.refillHours} godzinach od ostatniego.`);
    throw new ApiError(409, 'no_quick_hunts', `Szybkie Polowania się skończyły. Wrócą po ${rules.refillHours} godzinach od ostatniego.`);
  }
  const minutes = rules.minutes;
  const next = { ...stored, [kind]: { used: count - left + 1, at: now, of: count } };
  // Potions chosen for a longer "Wyrusz" are cut to what this length takes.
  const most = potionsPerKind(minutes, content());
  const asked = body.potions && typeof body.potions === 'object' && !Array.isArray(body.potions) ? body.potions : null;
  const potions = asked ? Object.fromEntries(Object.entries(asked).map(([id, count]) => [id, Number.isInteger(count) ? Math.min(count, most) : count])) : body.potions;
  const db = context.env.DB;
  // The hunt counted in the start's own batch, so a start never lands
  // uncounted (the code review, 0.2.72: it was a statement after it).
  const counted = db.prepare('UPDATE characters SET quick_hunts = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(next), player.row.id);
  const choices = { ...body, potions, minutes };
  const out = body.along === true ? await quickTrip(db, player, choices, now, { flash, also: [counted] }) : null;
  if (!out) await beginHunt(db, player, choices, now, { quick: true, flash, also: [counted] });
  const { id, report } = await finishHunt(db, await loadPlayer(db, session.userId), now);
  await scrapped(context, session, player.row, id, report);
  return json({ report: { id, createdAt: now, ...report }, character: characterView(await loadPlayer(db, session.userId), now), ...out });
}

// A member of a Drużyna sets out alone so too, staying in it: since
// 1.12.2026 nothing keeps its party home (parties.js). Before, it was asked
// first whether to leave the party (1178 B, 19.11.2026).
export async function startHunt(context) {
  const { session, player } = await requireIdlePlayer(context);
  const body = await readJson(context.request);
  await beginHunt(context.env.DB, player, body, context.now);
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) }, 201);
}

// An exploration of `minutes` in an inner region, from now on, avoiding the
// elite and the champion when asked (avoidRare) or seeking them (seekRare),
// and tracking the creatures the quests ask for (trackQuests) or those not
// met yet (trackUnknown): those living there are kept with it, as are the
// potions taken along (potions), the
// healing mark (healBelow) and the potions for a time drunk before
// (potions.js).
// The skipped introduction sends the first one this way too (tutorial.js).
// A Szybkie Polowanie (`quick`) is over as it starts: it began `minutes`
// ago; a Błyskawiczne polowanie is one too (`flash`, for its report's name).
// An exploration of a Drużyna (parties.js) keeps the party (its id, the
// moment its trip set out and, written with it, the trip's crew with the
// copies of the others); it goes without companions (the author: "wtedy
// nie poluje się z towarzyszem, tylko samemu/z drużyną"). `mount`: the
// stage of the Stajnia's mount the exploration goes at, which the party
// code gives a Drużyna's trip (the character's own since 1.12.2026).
// `hard`: a Trudna wyprawa (629 A), from the challenge's level, on a
// "Wyrusz" alone or with a Drużyna (the author, 19.11.2026: „Trudne i
// Piekielne wyprawy zrób tak by można je bylo robić z drużyną”), not on a
// Szybkie or a Błyskawiczne polowanie: its creatures are stronger, for more
// XP and gold (simulateHunt).
// `hell`: a Piekielna wyprawa (the author, 19.11.2026), on the same terms:
// creatures stronger still, for more gold, chests and materials; it wins
// over `hard` when both come.
// `quarry`: the creature of the Łowisko's hunt (#366, brotherhoods.js),
// every fight with it (simulateHunt), so never from the request's body: no
// rumor, no elite or champion more often, no wanted target and no
// "Wyrusz ponownie" with it.
// `haste`: the share shorter a Drużyna's boon makes its trip's wait
// (party-events.js), as a mount does. `defer`: the start is not written
// but given back with its statements, for the caller's own batch: a
// Drużyna's trip sets out in one, its crew with it (parties.js).
export async function beginHunt(
  db,
  player,
  { areaId, regionId, minutes, avoidRare = false, seekRare = false, trackQuests = false, trackUnknown = false, potions, healBelow, scout = null, scoutAlso = null, hard = false, hell = false, meal = null, mealPortions = 1, mealReplaces = null, mealSide = null, mealSidePortions = 1, mealSideReplaces = null, pact = null } = {},
  now,
  { quick = false, flash = false, party: crew = null, mount = null, haste = 0, also = [], defer = false, quarry = null } = {},
) {
  // regionId: "Wyrusz ponownie" from a report made before inner regions.
  const id = areaId ?? regionId;
  const area = typeof id === 'string' ? areaFor(id, player.row.level, content()) : undefined;
  if (!area) throw new ApiError(400, 'invalid_area', 'Wybierz miejsce wyprawy.');
  if (!areaOpenFor(area, player.row.class_level, earlyAreaOf(player.row), content())) throw areaLocked(area);
  if (!durationsUpTo(content().balance.hunt.maxMinutes, content()).includes(minutes)) {
    throw new ApiError(400, 'invalid_duration', 'Wybierz czas wyprawy.');
  }
  if (typeof avoidRare !== 'boolean') throw new ApiError(400, 'invalid_avoid', 'Zaznacz albo odznacz omijanie elit i czempionów.');
  if (typeof seekRare !== 'boolean') throw new ApiError(400, 'invalid_seek', 'Zaznacz albo odznacz tropienie elit i czempionów.');
  if (avoidRare && seekRare) throw new ApiError(400, 'invalid_rare', 'Postać nie może naraz unikać i tropić elit i czempionów.');
  if (typeof trackQuests !== 'boolean') throw new ApiError(400, 'invalid_track', 'Zaznacz albo odznacz tropienie stworów z zadań.');
  if (typeof trackUnknown !== 'boolean') throw new ApiError(400, 'invalid_track_unknown', 'Zaznacz albo odznacz tropienie nieznanych stworów.');
  if (typeof hard !== 'boolean') throw new ApiError(400, 'invalid_hard', 'Zaznacz albo odznacz Trudną wyprawę.');
  if (typeof hell !== 'boolean') throw new ApiError(400, 'invalid_hell', 'Zaznacz albo odznacz Piekielną wyprawę.');
  if (hell && quick) throw new ApiError(400, 'hell_plain_only', 'Piekielna wyprawa nie działa na Szybkim i Błyskawicznym polowaniu.');
  if (hell && !challengeOpen('hell', rowLevels(player.row), content())) throw new ApiError(403, 'hell_locked', `Piekielna wyprawa otwiera się na ${challengeFrom('hell', content())}. poziomie postaci.`);
  if (hard && quick) throw new ApiError(400, 'hard_plain_only', 'Trudna wyprawa nie działa na Szybkim i Błyskawicznym polowaniu.');
  if (hard && !challengeOpen(true, rowLevels(player.row), content())) throw new ApiError(403, 'hard_locked', `Trudna wyprawa otwiera się na ${challengeFrom(true, content())}. poziomie postaci.`);
  // The Łowisko's hunt lasts an hour for everyone.
  if (!quarry && !huntDurations(player.row.level, content()).includes(minutes)) {
    const longest = longestHunt(player.row.level, content());
    const next = nextHuntUnlock(player.row.level, content());
    throw new ApiError(
      403,
      'duration_locked',
      `Na razie eksploracja trwa najwyżej ${longest} minut. Dłuższe odblokujesz na poziomie postaci ${next?.level ?? player.row.level}.`,
    );
  }

  if (healBelow !== undefined && !content().potionUse.healBelowChoices.includes(healBelow)) {
    throw new ApiError(400, 'invalid_heal_below', 'Wybierz próg mikstury leczenia.');
  }
  const taken = takenPotions(player, potions, minutes);
  // The meal (cooking.js; 999.5 v2): a dish of the Spiżarnia chosen as it
  // sets out (`meal`, its id), `mealPortions` of it, is eaten now, in
  // place of the meal at work or on top of its portions (`mealReplaces`,
  // mealAtStart); the meal at work covers this exploration's time, as much
  // as it has left, and what is left waits for the next one. On a
  // Drużyna's trip the one's who set out (its copies eat nothing).
  const fed = mealAtStart(player, minutes, { id: meal, replaces: mealReplaces, count: mealPortions }, { id: mealSide, replaces: mealSideReplaces, count: mealSidePortions });
  // The strengthening potions drunk before cover the exploration's first
  // fights, as many as theirs; they are used up only when its report is
  // claimed (the author: "bonusy wszelkie za picie mikstur itp. nie zużywają
  // się na bieżąco, a po samej wyprawie / Odbierz raport zużywa czas
  // mikstury"), so the start leaves them as they are. Its fights are
  // simulated now (1581 A: runAtStart) with those at work as it sets out,
  // kept here; those drunk on the way work from the next exploration, as on
  // a Drużyna's trip (claimWindows in potions.js). One that set out before
  // the news covers its fights with those at work as its report is claimed,
  // drunk on the way too.
  const buffs = buffsOf(player.row, now);
  const windows = buffWindows(buffs);
  const timed = Object.keys(windows).length > 0;
  const unknown = trackUnknown ? unknownCreatures(area, JSON.parse(player.row.met ?? '[]')) : [];
  // The Warownia's Strażnica from its 2nd level: one creature of the place
  // tracked (fortress.js); not on a Drużyna's trip.
  const watched = (id) => (id !== null && fortressOn() ? scoutedCreature(campLevels(player.buildings, now, content()), area, id, content()) : null);
  const first = watched(scout);
  // And a second one with the oak's Drugi trop (oak.js).
  const second = first && leafOf(player.row, 'second-trail') > 1 && scoutAlso !== scout ? watched(scoutAlso) : null;
  const scouted = first && { ...first, ...(second && { also: second.id }) };
  if (scout !== null && (!scouted || crew)) {
    throw new ApiError(409, 'cannot_scout', 'Tropienie stwora wymaga Strażnicy Warowni na 2. poziomie i stwora z tego miejsca, a na wyprawie z przymierzem go nie ma.');
  }
  // The Sala trofeów's bonuses for the creatures of this place (up to #295
  // with the Encyklopedia's trophies), as at the start: the report comes out
  // the same whenever it is claimed.
  const trophies = trophiesFor(player, now, areaDangers(area, content()).map((danger) => danger.monsterId));
  // A rumor about this place, from the Karczma or from the beggar's song
  // (an event, also without the Osada; settlement.js): the exploration
  // meets its elite and champion rumor.factor times as often, and uses the
  // rumor up. Not a Szybkie Polowanie, nor one avoiding them.
  const stored = JSON.parse(player.row.settlement ?? '{}');
  const kept = settlementOn() ? stored : null;
  const rumor = !quick && !avoidRare && !quarry ? rumorFactor(rumorOf(player.row, stored, now), area.id, now, content()) : 1;
  // The Bractwo Łowców (591 A, B), as at the start: more materials from the
  // character's own creatures, and the elite and the champion more often (on
  // a Drużyna's trip, its leader's, as its encounters), not on a Szybkie
  // Polowanie nor on one avoiding them, as the rumor.
  const materialsMore = perkOf(player.row, 'materialDrops');
  // The privileges of the brotherhoods' oak (oak.js) that work once a day,
  // on the first exploration of the day they can: Pełne juki, more
  // materials, and from oak.shortcutFrom minutes on Krótsza droga, whose
  // wait alone is shorter, as a mount's.
  const today = oakDay(now);
  const notes = oakNotes(player.row);
  const oncePerDay = (leaf, note) => (!quick && !quarry && notes[note] !== today ? leafOf(player.row, leaf) : 0);
  const bags = oncePerDay('full-bags', 'bags');
  const shortcut = minutes >= content().oak.shortcutFrom ? oncePerDay('shortcut', 'shortcut') : 0;
  const rareMore = !quick && !avoidRare && !quarry ? rareOddsOf(player.row) : 0;
  // The Siedziba Gildii (616 A), as at the start: more XP and gold and rarer
  // items by the levels of the character's guild's buildings now
  // (guild-seat.js), or where the Gildia is a board its Laboratorium's, with
  // rarer materials and more class XP too (guild-lab.js, characters.js), on
  // a Drużyna's trip too, each member its own guild's; a character that
  // left its guild sets out without them.
  const seat = player.guildHunt;
  // The banner of the character's guild over the place's land this week
  // (1200 A, guild-lands.js), as at the start: more gold and materials from
  // its creatures, on a Drużyna's trip each member its own guild's. Asked
  // together with what the fights below read (runReads).
  const [banner, reads] = await Promise.all([bannerBonus(db, player.row.id, area.id, now), crew ? null : runReads(db, player.row.id)]);
  // The Znak dnia over the place as it sets out (1583, day-signs.js): more
  // gold and materials from its creatures, however late its report is
  // claimed; every member of a Drużyna's trip sets out now, to one place.
  const sign = signBonus(area.id, now, content());
  // The week of the year it sets out in (weeks.js), as the line on the Walka
  // screen shows it: its effects work for the whole exploration, whenever
  // its report is claimed; every member of a Drużyna's trip sets out now.
  const week = weekFor(player.row, now);
  // The companions hired in the Osada who do not stay in the Kwatery go
  // along, as they are now (companions.js), so the report comes out the same
  // whenever claimed; a wounded one once the character has rested to full
  // HP. Resting to full HP heals the wounds of them all for good, of those
  // who stay too. On a Szybkie and a Błyskawiczne polowanie too (711 A),
  // not on a Drużyna's trip.
  const healed = kept && restedNow(player, now) && (kept.companions ?? []).some((companion) => companion.wounded);
  const party = kept && !crew ? companionsGoing(player, now) : [];
  // The sołtys's wanted poster in hand, for this place (wanted.js): its
  // target may come on the way. Not on a Szybkie Polowanie. On a Drużyna's
  // trip too since 10.11.2026: the trip seeks the target most of those who
  // go hold, and a member keeps its poster only for that one (parties.js,
  // tripWanted).
  const sought = kept && !quick && !quarry ? wantedGoing(player.row, kept, area) : null;
  const settlement =
    rumor > 1 || healed || bags > 0 || shortcut > 0
      ? JSON.stringify({
          ...(bags > 0 || shortcut > 0 ? withOakNotes(stored, { ...(bags > 0 && { bags: today }), ...(shortcut > 0 && { shortcut: today }) }) : stored),
          ...(rumor > 1 && { rumor: { ...rumorOf(player.row, stored, now), used: true } }),
          ...(healed && { companions: kept.companions.map(({ wounded: _, ...companion }) => companion) }),
        })
      : null;
  // The potions taken along leave the bag for the road (the author: "Niech
  // rezerwuje również ilości tego co zabiera w trasę - mikstury itp."), so
  // the bag is free for other things while the character is away; what is
  // not drunk comes back with the report (`reserved`).
  const reserving = Object.keys(taken).length > 0;
  const bagPotions = reserving
    ? Object.fromEntries(
        Object.entries(potionsOf(player.row))
          .map(([id, count]) => [id, count - (taken[id] ?? 0)])
          .filter(([, count]) => count > 0),
      )
    : null;
  const startsAt = quick ? now - minutes * 60000 : now;
  // The Stajnia's mount (327 A, stable.js in the engine) shortens only the
  // wait: an hour with the first stage (5%) ends after 57 minutes, while
  // `minutes` stays the length chosen, so the fights, the rewards, the XP
  // and the report's minutes are those of the full hour. Not a Szybkie or a
  // Błyskawiczne polowanie, over as they start. A Drużyna's trip takes the
  // stage the party code gives (`mount`: the character's own since
  // 1.12.2026, the slowest of those who went before), and without one goes
  // the full length. With a mount, the character's relation with Mirosław
  // adds its share (#394, relationShorter): its own on a trip too, as the
  // mount is.
  const stage = quick ? 0 : (mount ?? (crew ? 0 : mountStage(kept, content())));
  const endsAt = startsAt + huntWait(minutes, stage, content(), haste, stage > 0 ? relationShorter(kept, content()) : 0) - shortcut * 60000;
  // A mount that helps in a fight does so on every exploration that sets out
  // with it, a Szybkie and a Błyskawiczne polowanie too, and is kept with it:
  // one on its way when the character gets the mount goes on without it.
  const riding = ridingOf(player.row);

  // The Ołtarz's blessing of the day, for its first fights (fortress.js): on
  // an exploration of its own and on a trip with the copies of the others,
  // the exploration of the one who set out alone since 1.12.2026 (a
  // player's report, 5.12.2026: on those it waited, its fights left as
  // they were). A trip of before, whose fights were one for all, went
  // without it.
  const blessing = blessingOf(player.row);
  // What an exploration of its own keeps and a Drużyna's trip does not: the
  // professions' levels as it sets out, whose stats its fights count: the
  // Awatar's report claimed on the way raises them (avatar.js), and its
  // fights would count the new levels (the code review, 0.2.72), as a gem or
  // a training would, which wait for the report; a trip keeps its roster as
  // it set out anyway.
  const own = { professions: JSON.parse(player.row.professions ?? '{}') };
  const options = {
    // When it really set out, which a "Przewiń" leaves as it was (started_at
    // moves back with a skip): a trial of the Próby Gildii moves on only
    // with what set out after its taking (takenBefore in guild-trials.js).
    begun: now,
    // The character's and the class's levels as it sets out, which its fights
    // count when the report is claimed (the author's 924 A, 13.11.2026), not
    // a level gained on the way (the Labirynt, a party's event): the
    // creatures, the rest after fights, the HP, the damage and the stats of
    // the levels. Kept on a Drużyna's trip too, for each member's own part.
    levels: { level: player.row.level, classLevel: player.row.class_level },
    ...(rumor > 1 && { rumor }),
    ...(rareMore > 0 && { rareMore }),
    ...(materialsMore > 0 && { materialsMore }),
    ...(bags > 0 && { bags }),
    ...(shortcut > 0 && { shortcut }),
    ...(seat && { seat }),
    ...(banner > 0 && { banner }),
    ...(sign > 0 && { sign }),
    ...(week && { week }),
    ...(party.length > 0 && { companions: party }),
    ...(crew && { party: crew }),
    ...(reserving && { potions: taken, reserved: true, healBelow: healBelow ?? content().potionUse.healBelow }),
    ...(timed && { buffs: windows, spend: 'claim' }),
    ...(unknown.length > 0 && { unknown }),
    ...(Object.keys(trophies).length > 0 && { trophies }),
    ...(scouted && { scouted }),
    ...(sought && { wanted: sought }),
    // A Piekielna wyprawa, or else a Trudna.
    ...(hell ? { hell: true } : hard && { hard: true }),
    // The meal's bonus for this exploration, and the meal as it was before,
    // for a call back, which costs nothing (cancelHunt).
    ...(fed && { meal: fed.bonus, mealBack: fed.back }),
    ...(!crew && own),
    ...(blessing && (!crew || crew.copies === true) && { blessing }),
    ...(quick && { quick }),
    ...(flash && { flash }),
    ...(quarry && { quarry }),
    ...(riding && { mount: riding }),
    // What the player chose as it set out, which "Wyrusz ponownie" on its
    // report sets out with again (#359; the author, 15.12.2026: „"Wyrusz
    // ponownie" ma obejmować te same ustawienia dokładnie (włącznie z
    // wyborem towarzysze/przymierze) co przed wyruszeniem”): the boxes of
    // "Opcje wyprawy", and in a Przymierze of two or more `pact`, "Z
    // przymierzem" (true) or "Z towarzyszami" (false), as the client
    // sends it. The Trudna or the Piekielna and the creature tracked are
    // kept above (hard, hell, scouted).
    ...(!quarry && { asked: { avoidRare, seekRare, trackQuests, trackUnknown, ...(typeof pact === 'boolean' && { pact }) } }),
  };
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const tracked = trackQuests ? questCreatures(questsNow(player, now), area) : [];
  // The activity's row as the start writes it.
  const draft = {
    region_id: area.id,
    minutes,
    started_at: startsAt,
    ends_at: endsAt,
    seed,
    hp_at_start: hp,
    avoid_rare: avoidRare ? 1 : 0,
    seek_rare: seekRare ? 1 : 0,
    tracked: tracked.length > 0 ? JSON.stringify(tracked) : null,
    options: JSON.stringify(options),
  };
  // Wieści z wyprawy (1581 A): the exploration is simulated as it sets out
  // and kept (hunt_runs), so its news on the way and its report tell the
  // same; a Drużyna's trip once its crew is made (parties.js: setOut). A
  // Szybkie or a Błyskawiczne polowanie too, though it is over as it starts
  // and claimed in the same request: one whose claim fails is claimed later,
  // and by then the character or the rules may have changed (the author,
  // 22.12.2026, of the change of the statistics: „niech wyprawa ma zapisany
  // stary tryb jakby”).
  const run = crew ? null : await runAtStart(db, player, draft, reads);
  const statements = [
    // The HP, potions, buffs and the Osada below are computed from the row
    // read: the whole start holds only while it is as read (atomic.js).
    sameVersion(db, player.row),
    db
      .prepare(
        'INSERT INTO activities (character_id, kind, region_id, minutes, started_at, ends_at, seed, hp_at_start, avoid_rare, seek_rare, tracked, options) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(
        player.row.id,
        'hunt',
        draft.region_id,
        draft.minutes,
        draft.started_at,
        draft.ends_at,
        draft.seed,
        draft.hp_at_start,
        draft.avoid_rare,
        draft.seek_rare,
        draft.tracked,
        draft.options,
      ),
    ...(run ? [runStatement(db, player.row.id, seed, run), ...riftTrip(db, player, draft, run)] : []),
    // The HP rested so far is saved now, so it is not counted again later.
    db
      .prepare(
        `UPDATE characters SET hp = ?, hp_at = ?${settlement ? ', settlement = ?' : ''}${reserving ? ', potions = ?' : ''}${fed ? fed.sets.sql : ''}, version = version + 1 WHERE id = ?`,
      )
      .bind(
        hp,
        now,
        ...(settlement ? [settlement] : []),
        ...(reserving ? [JSON.stringify(bagPotions)] : []),
        ...(fed ? fed.sets.binds : []),
        player.row.id,
      ),
    // What goes with this start alone (`also`): a Szybkie Polowanie's count,
    // a Drużyna's boon taken (parties.js).
    ...also,
  ];
  // What it set out with, for the roster of a Drużyna's trip (parties.js),
  // and when it began: a Szybkie or a Błyskawiczne polowanie `minutes` ago.
  const setup = { windows, trophies, taken, healBelow: healBelow ?? content().potionUse.healBelow, tracked, unknown, rumor, rareMore, avoidRare, seekRare, wanted: sought, startsAt, riding };
  if (defer) return { ...setup, statements, draft };
  try {
    await db.batch(statements);
  } catch (error) {
    if (raced(error)) throw characterChanged();
    if (String(error?.message).includes('constraint')) {
      throw new ApiError(409, 'busy', 'Postać jest już na wyprawie.');
    }
    throw error;
  }
  return setup;
}

// `count` portions of a dish of the Spiżarnia (`dishId`) eaten now: the
// meal at work as the row has it (`before`), and the meal they make, with
// its full time (`meal`). Another dish takes the meal's place (the author,
// 20.11.2026: „może dam opcję zjedzenia innego posiłku i zmarnowania
// poprzedniego bonusu”): the meal at work ends at once, all its portions
// and what it had left lost. The same dish adds its portions, up to
// meal.most together (the author, 20.11.2026: „maksymalnie do 3 potraw
// jednego rodzaju na raz”; 6 since #335, those past meal.portions
// lengthening the meal), and gives the meal its full time again; one with
// all its portions takes as many as it has used up (mealRoom). Only
// the meal the page showed (`replaces`: its dish's id, or { dish, portions
// }) is replaced or added to: one eaten meanwhile elsewhere is the usual
// "changed meanwhile".
function mealEaten(player, dishId, replaces = null, count = 1, before = mealOf(player.row.meal, content())) {
  const { cooking } = content();
  const dish = typeof dishId === 'string' ? content().dishesById[dishId] : undefined;
  if (!dish) throw new ApiError(400, 'unknown_dish', 'Nie ma takiej potrawy.');
  const most = cooking.meal.most;
  if (!Number.isInteger(count) || count < 1 || count > most) throw new ApiError(400, 'invalid_portions', `Wybierz od 1 do ${most} porcji.`);
  const seen = replaces !== null && typeof replaces === 'object' ? replaces : { dish: replaces };
  if (before && (seen.dish !== before.dish || (seen.portions !== undefined && seen.portions !== before.portions))) throw characterChanged();
  const longer = leafOf(player.row, 'hearty-meal') || 1;
  if (before?.dish === dish.id && count > mealRoom(before, content(), longer)) {
    throw new ApiError(409, 'meal_full', say(cooking.texts, 'mealFull', 0, { dish: mealName(dish, mealStrength(before.portions, content()), content()), time: mealTime(before.left), most }));
  }
  if (!((pantryOf(player.row)[dish.id] ?? 0) >= count)) throw new ApiError(409, 'no_dish', say(cooking.texts, 'noDish', 0));
  return { before, meal: mealWith(dish.id, count, before, content(), longer) };
}

// The SQL taking `count` dishes out of the Spiżarnia, with its binds after
// the meal's.
const dishesTaken = (dishId, count) => ({ sql: ', pantry = json_set(pantry, ?, json_extract(pantry, ?) - ?)', binds: [`$."${dishId}"`, `$."${dishId}"`, count] });

// The second dish of an exploration, with the oak's Druga potrawa (oak.js):
// the one still at work, or the one chosen (`id`) eaten now by the meal's
// rules, its portions too (ticket #0013, 30.12.2026: „mogę użyć tylko
// jednego posiłku a nie trzech jak w przypadku podstawowego”). Never one
// with a bonus to gold or XP, nor the dish of the meal (`main`). Null
// without either.
function sideAtStart(player, { id, replaces = null, count = 1 }, main) {
  const before = sideMealOf(player.row.meal, content());
  if (id === null || id === undefined) return { before, side: before };
  if (leafOf(player.row, 'two-meals') === 0) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { meal } = mealEaten(player, id, replaces, count, before);
  if (!sideDish(content().dishesById[id]) || id === main) throw new ApiError(409, 'wrong_side', 'Druga potrawa musi być inna niż pierwsza i nie może dawać złota ani XP.');
  return { before, side: meal, eaten: id };
}

// The meal an exploration of `minutes` sets out with (cooking.js): `count`
// portions of the dish chosen (`id`, or null) eaten now (mealEaten), or
// the meal still at work, and the second dish as well (`second`, the same;
// sideAtStart); null without either, or where the game has no
// Gotowanie. `bonus`: what it does on this exploration (simulateHunt);
// `back`: the meal before, and the dishes eaten, for a call back; `sets`:
// the row's changes, the meal after and the dishes taken from the
// Spiżarnia.
function mealAtStart(player, minutes, { id, replaces = null, count = 1 }, second) {
  if (!content().cooking) return null;
  const eating = id !== null && id !== undefined ? mealEaten(player, id, replaces, count) : null;
  const before = eating ? eating.before : mealOf(player.row.meal, content());
  const { bonus, after } = mealUse(eating?.meal ?? before, minutes, content());
  const beside = sideAtStart(player, second, (eating?.meal ?? before)?.dish);
  const sideUse = mealUse(beside.side, minutes, content());
  if (!bonus && !sideUse.bonus) return null;
  const left = mealWithSide(after, sideUse.after);
  // The dishes eaten now, of each how many.
  const sideCount = second.count ?? 1;
  const eaten = { ...(eating && { [eating.meal.dish]: count }), ...(beside.eaten && { [beside.eaten]: sideCount }) };
  const taken = Object.entries(eaten).map(([dish, many]) => ({ path: `$."${dish}"`, many }));
  return {
    bonus: bonusWithSide(bonus, sideUse.bonus),
    back: { before: mealWithSide(before, beside.before), ...(eating && { eaten: eating.meal.dish, count }), ...(beside.eaten && { side: beside.eaten, sideCount }) },
    sets: {
      sql: `, meal = ?${taken.length > 0 ? `, pantry = json_set(pantry${', ?, json_extract(pantry, ?) - ?'.repeat(taken.length)})` : ''}`,
      binds: [left ? JSON.stringify(left) : null, ...taken.flatMap(({ path, many }) => [path, path, many])],
    },
  };
}

// A dish of the Spiżarnia eaten now, from its card in the bag, not as an
// exploration sets out (the author, 20.11.2026: „Pozwól zjeść posiłek z
// pozycji plecaka może? To ułatwi sprawę”): `count` portions of it (`id`),
// by mealEaten's rules (`replaces`: the meal at work the page showed). Not
// while the character is on an exploration, a Drużyna's trip too: the
// exploration keeps the meal it set out with, and a call back gives back
// the meal as it was. The meal's time runs only on explorations, so nothing
// is lost by eating early. A Drużyna's trip sets out as a "Wyrusz" alone
// (parties.js: partyHunt): the one who sets out eats as there, and the
// copies of the others take no meals.
export async function eatDish(context) {
  const { session, player } = await requirePlayer(context);
  const { cooking } = content();
  if (!cooking) throw new ApiError(404, 'not_found', 'Nie ma takiej potrawy.');
  const activity = player.activity;
  if (activity?.kind === 'hunt') {
    if (activity.ends_at <= context.now) throw new ApiError(409, 'claim_first', 'Wyprawa się skończyła. Odbierz raport.');
    throw new ApiError(409, 'on_exploration', say(cooking.texts, 'eatAway', 0));
  }
  const body = await readJson(context.request);
  const count = body.count ?? 1;
  const { meal } = mealEaten(player, body.id, body.replaces ?? null, count);
  const taken = dishesTaken(meal.dish, count);
  const db = context.env.DB;
  // Only while the character is as read (atomic.js): two taps at once eat
  // once, and an exploration set out meanwhile keeps its meal.
  await atomically(db, [
    sameVersion(db, player.row),
    db.prepare(`UPDATE characters SET meal = ?${taken.sql}, version = version + 1 WHERE id = ?`).bind(JSON.stringify(mealWithSide(meal, sideMealOf(player.row.meal, content()))), ...taken.binds, player.row.id),
  ]);
  return json({ character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// Calling the character back early gives nothing and costs nothing (the
// boon of a party event it set out with waits for the next trip again), but
// an exploration whose faint its news have told (1581 A) no longer comes
// back so. A brewing keeps the potions done and an order in the Warsztat the
// items done, with their report (brewing.js, workshop.js). The
// strengthening potions lose none of their fights: they go only with a
// report claimed.
export async function cancelHunt(context) {
  const { session, player } = await requirePlayer(context);
  const activity = player.activity;
  if (!activity) throw new ApiError(409, 'no_activity', 'Postać nie jest na wyprawie.');
  if (activity.ends_at <= context.now) {
    throw new ApiError(409, 'claim_first', 'Wyprawa się skończyła. Odbierz raport.');
  }
  const db = context.env.DB;
  // A brewing, an order in the Warsztat or a work of the Szlifiernia keeps
  // what is done.
  const stop = { potions: finishBrewing, items: finishCrafting, jewels: finishJewels, dishes: finishCooking }[activity.kind];
  if (stop) {
    const stopped = await stop(db, player, context.now, { stop: true });
    return json({
      report: stopped && { id: stopped.id, createdAt: context.now, ...stopped.report },
      character: characterView(await loadPlayer(db, session.userId), context.now),
    });
  }
  // Once the Wieści z wyprawy (1581 A) have told the exploration's faint, it
  // can no longer be called back: the call back would undo the faint and
  // its cost (faintForfeit, applyHunt), told already. Before, it goes back
  // as ever, with nothing of its fights.
  // Nor can one with a Najeźdźca at its end (invasions.js).
  const invading = activity.kind === 'hunt' && invasionsHere();
  if (activity.kind === 'hunt') {
    const run = await db
      .prepare(`SELECT faint_at${invading ? `, ${invadedSql('character_id', 'seed')} AS invaded` : ''} FROM hunt_runs WHERE character_id = ? AND seed = ?`)
      .bind(player.row.id, activity.seed)
      .first();
    if (run?.invaded === 1) throw breakRefused();
    const faint = run?.faint_at ?? null;
    if (faint !== null && newsMoment(faint, { startedAt: activity.started_at, endsAt: activity.ends_at, minutes: activity.minutes }) <= context.now) {
      throw new ApiError(409, 'fainted_on_way', 'Postać omdlała w walce i wraca już do obozu, więc tej wyprawy nie da się przerwać. Odbierz raport, gdy wróci.');
    }
  }
  // The potions set aside for the road come back to the bag.
  const options = JSON.parse(activity.options ?? '{}');
  const back = options.reserved ? options.potions ?? {} : {};
  const returning = Object.keys(back).length > 0;
  // The meal as it was before the start, and the dishes eaten back in the
  // Spiżarnia (mealAtStart), one where the start kept no count.
  const mealBack = options.mealBack ?? null;
  const portionsBack = (count) => (Number.isInteger(count) && count > 0 ? count : 1);
  const dishesBack = [
    [mealBack?.eaten, portionsBack(mealBack?.count)],
    [mealBack?.side, portionsBack(mealBack?.sideCount)],
  ].filter(([dish]) => dish && content().dishesById[dish]);
  // The potions written back are computed from the row read: the call holds
  // only while the row is as read and the exploration still goes on, so a
  // claim or a sale meanwhile is not undone (atomic.js).
  await atomically(db, [
    assertion(db, `(SELECT version FROM characters WHERE id = ?) = ? AND EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND started_at = ?)${invading ? ` AND NOT ${invadedSql('?', '?')}` : ''}`, [
      player.row.id,
      player.row.version,
      player.row.id,
      activity.started_at,
      ...(invading ? [player.row.id, activity.seed] : []),
    ]),
    db.prepare('DELETE FROM activities WHERE character_id = ? AND started_at = ?').bind(player.row.id, activity.started_at),
    db.prepare('DELETE FROM hunt_runs WHERE character_id = ?').bind(player.row.id),
    ...riftTripGone(db, player.row.id),
    ...(returning
      ? [db.prepare('UPDATE characters SET potions = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(potionsBack(player.row, back, {})), player.row.id)]
      : []),
    ...(mealBack
      ? [
          db
            .prepare(`UPDATE characters SET meal = ?${dishesBack.length > 0 ? `, pantry = json_set(pantry${', ?, COALESCE(json_extract(pantry, ?), 0) + ?'.repeat(dishesBack.length)})` : ''}, version = version + 1 WHERE id = ?`)
            .bind(mealBack.before ? JSON.stringify(mealBack.before) : null, ...dishesBack.flatMap(([dish, many]) => [`$."${dish}"`, `$."${dish}"`, many]), player.row.id),
        ]
      : []),
    // What the oak's privileges gave it once a day waits for the next one
    // (oak.js).
    ...(options.bags || options.shortcut
      ? [db.prepare("UPDATE characters SET settlement = json_remove(settlement, ?, ?), version = version + 1 WHERE id = ?").bind(options.bags ? '$.oak.bags' : '$.oak.none', options.shortcut ? '$.oak.shortcut' : '$.oak.none', player.row.id)]
      : []),
    // The boon of a party event the trip took (parties.js: setOut) waits for
    // the next trip again; one given meanwhile keeps what it names
    // (party-events.js). Lost before (the code review, 10.12.2026).
    ...(options.party?.boon && typeof options.party.boon === 'object'
      ? [db.prepare("UPDATE characters SET party_boon = json_patch(?, COALESCE(party_boon, '{}')) WHERE id = ?").bind(JSON.stringify(options.party.boon), player.row.id)]
      : []),
  ]);
  return json({ character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The report of the activity that ended: an exploration, a gathering of
// herbs (professions.js), a brewing of potions (brewing.js), an order of
// items (workshop.js), a digging (mining.js), a work of the Szlifiernia
// (jewelcraft.js) or a Kultywacja (cultivation.js).
export async function claimHunt(context) {
  const { session, player } = await requirePlayer(context);
  const now = context.now;
  const db = context.env.DB;
  // The option chosen in the event at the exploration's end, if one came.
  const body = (context.request.headers.get('Content-Type') ?? '').startsWith('application/json') ? await readJson(context.request) : {};
  const done = await finishActivity(db, player, now, { choice: body.choice, minigame: body.minigame });
  // A work whose recipe or pattern the game no longer has gave back what it
  // took and made no report.
  if (!done) return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), now) });
  // The event comes first: the report waits for the player's choice.
  if (done.event) return json({ event: done.event });
  const { id, report } = done;
  if (report.kind === 'hunt') {
    await scrapped(context, session, player.row, id, report);
    // The Opiekun of its guild, run away, comes back with the first home (guild-keeper.js).
    // The exploration is claimed by now, so nothing there may keep its report.
    const found = await keeperFound(db, player, now).catch((error) => console.error(error));
    if (found) report.system = [...report.system, found];
  }
  return json({
    report: { id, createdAt: now, ...report },
    character: characterView(await loadPlayer(context.env.DB, session.userId), now),
  });
}

// The finds the oak's Automatyczna rozbiórka takes at once (scrapFinds in
// crafting.js), and its line in the report.
async function scrapped(context, session, row, id, report) {
  if (leafOf(row, 'quick-scrap') === 0 || report.items.length === 0) return;
  const line = await scrapFinds(context, session.userId, id);
  if (line) report.system = [...report.system, line];
}

// The claim of the activity that ended, as "Odbierz raport" makes it: a
// profession's work by its own finish, an exploration by finishHunt (with
// the option chosen in the event at its end, if one came).
export function finishActivity(db, player, now, { choice, minigame = null } = {}) {
  // A Kultywacja has its own claim (cultivation.js).
  if (player.activity?.kind === 'cultivation') {
    if (player.activity.ends_at > now) throw new ApiError(409, 'not_finished', 'Kultywacja jeszcze trwa.');
    return finishCultivation(db, player, now);
  }
  const finish = { herbs: finishGathering, potions: finishBrewing, items: finishCrafting, minerals: finishMining, jewels: finishJewels, fish: finishFishing, crops: finishFarming, dishes: finishCooking }[player.activity?.kind];
  // A work's mini-game, if it was begun, by the taps of the claim (minigame.js).
  return finish && player.activity.ends_at <= now ? finish(db, player, now, { minigame: minigameOutcome(player.activity, minigame, now) }) : finishHunt(db, player, now, { choice });
}

// The Osada after an exploration of `minutes`: each companion who went
// gains the relation the time together brings (296 A; no XP since 1287 B,
// as it fights at the character's levels), and one who fell is wounded
// until the character rests to full HP
// (companions.js), while a companion dismissed meanwhile is not brought
// back; an event's relation joins the residents' (question 225,
// afterEvent in relations.js); and
// the beggar's song tells today's rumor where the Karczma has not told it
// yet (`kept`), marked as the song's, so the mug still pays the innkeeper's
// relation and tells the same. Null when nothing changed.
function settlementAfterHunt(row, hunt, kept, minutes, event = null) {
  const reward = hunt.event?.reward;
  const went = hunt.companions?.length > 0;
  const heard = reward?.rumor && !kept ? reward.rumor : null;
  const stored = osadaOf(row);
  // The wanted poster in hand whose target fell (wanted.js).
  const wanted = wantedAfterHunt(stored, hunt);
  // An event met first in one case is remembered (events.js: eventCase),
  // and a brotherhood's event too, which comes once (#366, 1810 A), with the
  // choice made and what it gave: its master hears of it on the glade
  // (likedOnTheWay in brotherhood-life.js).
  const metBefore = Boolean(event) && (stored.events ?? []).includes(event.id);
  const metNow = Boolean(event?.firstCase || event?.brotherhood) && !metBefore;
  const meeting =
    event?.brotherhood && !metBefore && hunt.event?.option
      ? { id: event.id, option: hunt.event.option.id, land: content().areasById[hunt.areaId]?.regionId, ...(reward?.gold > 0 && { gold: reward.gold }), ...(reward?.herbs && { herbs: reward.herbs }) }
      : null;
  if (!went && !reward?.reputation && !reward?.relation && !reward?.companion && !heard && !wanted && !metNow) return null;
  const next = { ...stored, ...(wanted && { wanted }) };
  if (went) {
    next.companions = (stored.companions ?? []).map((companion) => {
      const one = hunt.companions.find((member) => member.id === companion.id);
      return one ? companionAfterHunt(companion, { fainted: one.fainted, minutes, week: hunt.week }, content()) : companion;
    });
  }
  // The relation with residents an event brings (818.3: help raises it, a
  // refusal never lowers it), and a companion's errand (817.7, 818.4).
  if (reward?.reputation || reward?.relation) Object.assign(next, afterEvent(row, next, reward));
  if (reward?.companion) {
    next.companions = (next.companions ?? stored.companions ?? []).map((companion) =>
      companion.id === reward.companion.id ? companionAfterErrand(companion, reward.companion, content()) : companion,
    );
  }
  if (metNow) next.events = [...(stored.events ?? []), event.id];
  if (meeting) next.meetings = [...(stored.meetings ?? []), meeting];
  if (heard) next.rumor = { ...heard, song: true };
  return JSON.stringify(next);
}

// The companions who went on an exploration, as an errand needs them
// (events.js: errandMates): their names, looks, stories, relations and
// errands from the Osada, and whether they fell on the way. A trip goes
// without them.
function huntMates(stored, hunt, setOut = []) {
  const kept = new Map((stored.companions ?? []).map((companion) => [companion.id, companion]));
  const started = new Map(setOut.map((companion) => [companion.id, companion]));
  return (hunt.companions ?? []).flatMap((one) => {
    // A companion dismissed meanwhile is left out. The others count as
    // they set out (`setOut`, the exploration's options.companions), so the
    // event drawn stays the same however often the report is opened, even
    // after a talk in the Kwatery raised a relation; one that set out
    // before they were kept counts as it is now. Its story is the one it
    // has now: one that set out with the story of another companion has a
    // story of its own since (#318, ownStories), and its errand is that
    // story's.
    const now = kept.get(one.id);
    if (!now) return [];
    const companion = started.get(one.id) ?? now;
    const { id, name, appearance, classId, relation, errand } = companion;
    // Its skills too, whose path its form follows: the errand shows it in
    // its form's look (#371, companionFormId).
    const skills = companion.skills ?? now.skills ?? [];
    return [{ id, name, appearance, classId, skills, story: now.story, relation: relation ?? 0, errand: now.errand ?? errand ?? null, fainted: Boolean(one.fainted) }];
  });
}

// The report of a finished exploration: the engine runs it with the seed
// saved at its start, and the character gets what it brought. An event at
// its end (events.js) comes first: without `choice` only the event is
// returned ({ event }), and nothing is saved; with an option of it, the
// exploration takes the option's outcome. A Drużyna's trip with the copies
// of the others (parties.js) is claimed so too, its party event
// (party-events.js) coming the same way to the one who set out
// (ownTripEvent), its result given to it alone.
export async function finishHunt(db, player, now, { choice } = {}) {
  const activity = player.activity;
  if (!activity) throw new ApiError(409, 'no_activity', 'Postać nie jest na wyprawie.');
  if (activity.ends_at > now) throw new ApiError(409, 'not_finished', 'Wyprawa jeszcze trwa.');
  let decided;
  // A Szybkie or a Błyskawiczne polowanie with the echoes ends in no party
  // event, as it ends in no event of its own: its report comes at once
  // (quickHunt).
  const quick = JSON.parse(activity.options ?? '{}').quick === true;
  const decideEvent = copiesTrip(activity) && !quick ? (context) => (decided ??= ownTripEvent(db, context, choice, now)) : null;
  const claim = await huntClaim(db, player, now, { choice, decideEvent });
  if (claim.event) return claim;
  const [id] = await commitClaims(db, [claim]);
  // The party event's result, given now; one that fails waits for the cron
  // (party-events.js): the claim stays made.
  const eventRow = await decided;
  if (eventRow?.choice && !eventRow.applied) {
    try {
      await applyPartyEvent(db, eventRow, now);
    } catch (error) {
      console.error(error);
    }
  }
  return { id, report: claim.report };
}

// A trip with the copies of the others (since 1.12.2026): the exploration
// of the one who set out alone.
const copiesTrip = (activity) => tripCrew(activity)?.copies === true;

// The party event of a trip with copies (party-events.js), decided at the
// claim of the one who set out: kept at its first claim; chosen by its
// `choice`, or { event } for its choice first; settled by itself with its
// careful option once autoHours have passed since the trip's end (or by
// the cron then). Its row, or null for none.
async function ownTripEvent(db, context, choice, now) {
  const eventRow = eventsOn() ? await tripEvent(db, context) : null;
  if (!eventRow || eventRow.choice) return eventRow;
  if (now >= eventRow.auto_at) return resolveAuto(db, eventRow, now);
  if (choice === undefined) return { event: leaderView(eventRow, context.area, context.bagPotions) };
  return resolvePartyRow(db, eventRow, { optionId: checkedChoice(eventRow, choice, context.bagPotions), chosenBy: 'leader', now });
}

// The claims made ready (huntClaim) written in one batch, with `extra`
// statements after them: all of them or none. Gives each claim's report id.
async function commitClaims(db, claims, extra = []) {
  const lists = claims.map((claim) => claim.statements());
  let results;
  try {
    results = await db.batch([...lists.flat(), ...extra]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) {
      throw new ApiError(409, 'already_claimed', 'Ten raport został już odebrany.');
    }
    if (raced(error)) throw characterChanged();
    throw error;
  }
  // Each claim's report is the second of its statements (huntClaim).
  let at = 0;
  return lists.map((list) => {
    const id = results[at + 1].meta.last_row_id;
    at += list.length;
    return id;
  });
}

// What an exploration's fights count, from its activity's row (or the row
// its start is about to write: beginHunt): its options, the character as it
// set out (`character`: with the professions' levels it set out with;
// `fighter`: and its levels too), its place and a Drużyna's trip.
function huntBasics(row, activity) {
  // The potions taken along and the windows of the potions for a time
  // (beginHunt).
  const options = JSON.parse(activity.options ?? '{}');
  // The fights count the professions' levels the exploration set out with
  // (beginHunt), not those the Awatar's report brought on the way; an
  // exploration begun before 0.2.72 keeps none and counts them as now.
  const character = { ...engineCharacter(row), ...(options.professions && { professions: options.professions }) };
  // The fights (and an event's at the end) count the character's and the
  // class's levels as it set out (beginHunt, 924 A); the XP and the levels
  // the report brings still go onto the character as it is now (applyHunt).
  // An exploration begun before 0.3.24 keeps none and counts them as now.
  // And what the mount it set out with gives in them (ridingOf).
  const riding = mountRiding(options.mount ?? null);
  const fighter = { ...character, ...(options.levels && { level: options.levels.level, classLevel: options.levels.classLevel }), ...(riding && { riding }) };
  // region_id holds the inner region (or a whole region, from before them).
  const area = areaFor(activity.region_id, fighter.level, content());
  // A Drużyna's trip: its fights from the trip's roster and seed, the same
  // for every member, as its leader leads them; what this member finds and
  // earns from its own seed (trips.js, simulateHunt).
  const trip = options.party?.seed && options.party.roster?.length > 0 ? options.party : null;
  return { options, character, fighter, area, trip };
}

// The very first exploration, before any report, goes one way (simulateHunt).
const firstExploration = async (db, characterId) => !(await db.prepare('SELECT 1 AS found FROM reports WHERE character_id = ? LIMIT 1').bind(characterId).first());

// simulateHunt's input for an exploration, from huntBasics: `windows`, the
// strengthening potions' windows its fights count; `cardsHave` and
// `ownCards`, Talia Systemu's collection as its sources weigh it (dropsOf)
// and the count of the character's own cards, or null and 0 without the cards.
function huntInput(player, activity, { options, fighter, area, trip }, { first, windows, cardsHave, ownCards }) {
  const row = player.row;
  return {
    character: fighter,
    equipped: equippedItems(player),
    hp: activity.hp_at_start,
    name: row.name,
    areaId: area.id,
    minutes: activity.minutes,
    seed: trip ? trip.seed : activity.seed,
    ...(trip && { lootSeed: activity.seed, roster: trip.roster, self: row.id }),
    first,
    avoidRare: trip ? trip.encounter.avoidRare === true : activity.avoid_rare === 1,
    seekRare: trip ? trip.encounter.seekRare === true : activity.seek_rare === 1,
    rumor: (trip ? trip.encounter.rumor : options.rumor) ?? 1,
    rareMore: (trip ? trip.encounter.rareMore : options.rareMore) ?? 0,
    materialsMore: options.materialsMore ?? 0,
    bags: options.bags ?? 0,
    // The Siedziba Gildii's bonuses the exploration set out with: its own
    // XP, gold and items, so on a trip too.
    seat: options.seat ?? null,
    // The banner of its guild over the land as it set out (1200 A).
    banner: options.banner ?? 0,
    // The Znak dnia over the place as it set out (1583).
    sign: options.sign ?? 0,
    // A trip goes without companions; one that set out before 2.11.2026
    // keeps its leader's, so its fights stay the same for everyone.
    companions: (trip ? trip.companions : options.companions) ?? [],
    tracked: trip ? (trip.encounter.tracked ?? []) : JSON.parse(activity.tracked ?? '[]'),
    unknown: (trip ? trip.encounter.unknown : options.unknown) ?? [],
    // The creatures met before this exploration: it changes them only
    // when claimed, so the report comes out the same every time (on a
    // trip, those its leader had met as it set out).
    met: trip ? (trip.encounter.met ?? []) : JSON.parse(row.met ?? '[]'),
    potions: options.potions ?? {},
    healBelow: options.healBelow,
    buffs: windows,
    trophies: options.trophies ?? {},
    // The Ołtarz's blessing it set out with (beginHunt), on a trip with
    // copies too.
    blessing: options.blessing ?? null,
    scouted: trip ? null : (options.scouted ?? null),
    // A trip's wanted target (parties.js), the member's own poster for it
    // or a foe only (wanted.js: wantedOnTrip).
    wanted: trip ? wantedOnTrip(trip, options) : (options.wanted ?? null),
    // The Łowisko's hunt (#366): every fight with its creature.
    quarry: trip ? null : (options.quarry ?? null),
    // A Trudna wyprawa (true) or a Piekielna ('hell'); on a trip the
    // trip's, kept with its crew (parties.js), so its creatures are the
    // same in every member's report, and each member's own loot and XP
    // get its bonuses. A trip that set out before 19.11.2026 has none.
    hard: challengeOf(trip ?? options),
    // The week it set out in (weeks.js), none before the weeks.
    week: keptWeek(options),
    // The meal eaten as it set out (cooking.js): its own, so on a trip too.
    meal: options.meal ?? null,
    cards: cardsHave && { ...cardsHave, ...cardExplorationBonus(ownCards, content()) },
  };
}

// An exploration simulated as it sets out (Wieści z wyprawy, 1581 A; the
// author's choice, 8.12.2026: „Walki gra policzy przy wyruszeniu, a nie przy
// odbiorze raportu”), from the activity's row its start writes
// (`activity`): its fights count what it sets out with, the strengthening
// potions at work then too (those drunk on the way work from the next
// exploration, as on a Drużyna's trip), and the character as it is now,
// whose items and points wait for the report anyway. Its report, claimed
// later, comes from it (huntClaim), so the news on the way and the report
// tell the same, whatever a deploy changes meanwhile.
export async function runAtStart(db, player, activity, reads = null) {
  const basics = huntBasics(player.row, activity);
  const { first, drops, ownCards } = reads ?? (await runReads(db, player.row.id));
  const input = huntInput(player, activity, basics, { first, windows: optionWindows(basics.options), cardsHave: drops && drops.have, ownCards });
  return simulateHunt(input, content());
}

// What it reads of the character, all at once: whether the exploration is
// the very first one and, where the game has the cards, what their sources
// weigh (dropsOf) and how many it has of its own.
async function runReads(db, characterId) {
  const cards = Boolean(cardsOn() && content().cards);
  const [first, drops, own] = await Promise.all([
    firstExploration(db, characterId),
    cards ? dropsOf(db, characterId) : null,
    cards ? ownCardCollection(db, characterId) : null,
  ]);
  return { first, drops, ownCards: own?.size ?? 0 };
}

// The statement that keeps an exploration simulated as it set out, the one
// of the character's (hunt_runs), with the moment of its faint, if any.
export const runStatement = (db, characterId, seed, hunt) =>
  db.prepare('INSERT OR REPLACE INTO hunt_runs (character_id, seed, faint_at, hunt) VALUES (?, ?, ?, ?)').bind(characterId, seed, faintMoment(hunt), JSON.stringify(hunt));

// The exploration (of its seed) as it was simulated when it set out, or null.
// One that set out before #295 (the author, 12.12.2026: one material per
// rarity) brings its creatures' own materials ("wolf-pelt:rare"), summed
// here into the universal material of each rarity (canonicalCounts), in all
// and fight by fight, so that its report writes what the game has now.
export async function keptRun(db, characterId, seed) {
  return runOf(await runRead(db, characterId, seed).first());
}
const runRead = (db, characterId, seed) => db.prepare('SELECT hunt FROM hunt_runs WHERE character_id = ? AND seed = ?').bind(characterId, seed);
function runOf(kept) {
  if (!kept) return null;
  const hunt = JSON.parse(kept.hunt);
  if (hunt.materials) hunt.materials = canonicalCounts(hunt.materials, content());
  for (const fight of hunt.fights ?? []) if (fight.materials) fight.materials = canonicalCounts(fight.materials, content());
  return hunt;
}

// One exploration's claim made ready, not written (finishHunt): the
// report, its summary for the Dziennik, and `statements()`, those that
// write it, the report's insert second (commitClaims). Or { event } when
// it waits for a choice first: the exploration's event, or on a Drużyna's
// trip the party event the one who set out chooses (`decideEvent`,
// ownTripEvent: its row, or { event }).
async function huntClaim(db, player, now, { choice, decideEvent = null } = {}) {
  const activity = player.activity;
  const row = player.row;
  const { options, character, fighter, area, trip } = huntBasics(row, activity);
  // All it reads of the character, at once. The very first exploration,
  // before any report, goes one way (simulateHunt).
  // The exploration as it was simulated when it set out (1581 A: runAtStart),
  // or null for one that set out before that was kept: simulated now, as
  // before.
  // And the Najeźdźca who came for it, if any (invasions.js), or the echo
  // that waits where nobody did: its last fight, settled by the cron or here.
  // Talia Systemu (cards.js), where the game has it on: the creatures beaten
  // may leave their cards (874 A), each fight won a card of a lower land's
  // creature, one the character has not got first (902 B), none of a card
  // at its top level before the collection is complete, and the collection's bonus gives more XP and gold
  // (884 A, card-collection.js), from the cards won before this report (one
  // simulated as it set out: before it set out). The collection as read; the
  // claim holds only while the character is, and every change of the
  // collection changes it too. As the sources weigh it (dropsOf): a
  // card at its top level held only with copies from others still comes,
  // till a copy of the character's own does (1193 B).
  const [first, [ran, came, echo], drops] = await Promise.all([
    firstExploration(db, row.id),
    db.batch([
      runRead(db, row.id, activity.seed),
      ...(invasionsHere() ? [invasionRead(db, row.id, activity.seed)] : []),
      ...(echoAhead(activity, player.echoFrom) ? [echoRead(db, row.id, activity.seed)] : []),
    ]),
    cardsOn() && content().cards ? dropsOf(db, row.id) : null,
  ]);
  const stored = runOf(ran.results[0]);
  const invasion = await invasionClaim(db, came?.results[0] ?? null, player, stored, now, echo?.results[0] ?? null);
  // The strengthening potions cover the exploration's first fights and use
  // up those they worked in as the report is claimed (potions.js): those at
  // work as it set out, kept with it (one simulated as it set out, and a
  // trip), or for one that set out before the news those at work now,
  // whenever they were drunk.
  const claimed = claimWindows(options, buffsOf(row, now), Boolean(trip) || stored !== null);
  const collection = drops && drops.collection;
  let hunt =
    stored ??
    simulateHunt(
      huntInput(player, activity, { options, fighter, area, trip }, {
        first,
        windows: claimed.windows,
        cardsHave: drops && drops.have,
        // The bonus counts its own cards only, as the Encyklopedia does:
        // those from others (the Wymiana, the Targowisko, the Skrzynia Konta)
        // add nothing to it (ownCardCollection in cards.js).
        ownCards: collection ? (await ownCardCollection(db, row.id)).size : 0,
      }),
      content(),
    );
  // The party's boon the trip set out with (parties.js; a party event's,
  // party-events.js): its share more of the trip's XP and gold, for each
  // who went, before a faint takes them.
  if (trip?.boon) hunt = withBoon(hunt, trip.boon);
  // "Testuj zdarzenia" (the test version) brings its event, and the case
  // and the ending chosen for it if any ("event:case:ending"), without the
  // draw.
  const [forcedEvent = null, forcedCase = null, forcedEnding = null] = row.event_test ? row.event_test.split(':').map((part) => part || null) : [];
  // The events the character met before (an event met first in one case,
  // events.js: eventCase) and the companions who went (a companion's errand).
  const storedSettlement = JSON.parse(row.settlement ?? '{}');
  const metEvents = storedSettlement.events ?? [];
  const mates = trip ? [] : huntMates(storedSettlement, hunt, options.companions ?? []);
  // A Drużyna's trip ends in no event (the author, 12.11.2026: „Niech
  // zdarzenia w drużynie nie występują albo wygenerujmy specjalne drużynowe
  // zdarzenia”): an event waits for its member's own choice, so the party
  // could not claim that member's report as it sets out again, and its
  // leader went alone (a player's bug report: „nie załącza się jazda w 2
  // tylko solo”). A leader left alone has no `party` (parties.js).
  const event =
    eventsOn() && !options.party
      ? eventFor({ hunt, seed: activity.seed, first, quick: options.quick === true, forced: forcedEvent, drafts: eventDraftsOn(), settlement: settlementOpen(row), strangers: settlementOpen(row) ? strangersTo(row) : [], mates, met: metEvents }, content())
      : null;
  const drawn = event?.companion ? eventMate(event, activity.seed, mates) : null;
  // The companion of an errand in its form's look at the character's levels
  // (#371), in the event and in its report.
  const mate = drawn && { ...drawn, form: companionFormId(drawn, { level: row.level, classLevel: row.class_level }, content()) };
  // An option's price comes from the purse, the character's gold with the
  // exploration's; an option of one class is greyed out for the others.
  const who = { classId: row.class_id, level: row.level, purse: row.gold + hunt.gold };
  // An event that led to a further choice goes on from there (`eventPath`,
  // the options chosen so far): the choice made stays made, whether the
  // sheet was closed or the page reloaded.
  const eventArea = content().areasById[hunt.areaId];
  const walkOptions = { seed: activity.seed, caseId: forcedCase, endingId: forcedEnding, drafts: eventDraftsOn(), met: metEvents, mate };
  const storedPath = event && Array.isArray(options.eventPath) ? options.eventPath : [];
  const before = event && (eventChoices(event, storedPath, walkOptions)?.options ? storedPath : []);
  if (event && choice === undefined) return { event: eventView(event, eventArea, who, content(), before.length > 0 ? eventChoices(event, before, walkOptions) : null, mate) };
  // A trip that ended as planned may end in a party event instead (the
  // author, 12.11.2026: „wygenerujmy specjalne drużynowe zdarzenia”;
  // party-events.js), kept at the trip's claim (ownTripEvent): the one who
  // set out chooses first, and nothing is saved before (`{ event }`);
  // otherwise it settles itself. The report has a line about it. The bag as this claim leaves it, with the potions taken along
  // and not drunk back: an option may give one away.
  const decision = trip && decideEvent ? await decideEvent({ row, activity, trip, hunt, area, now, bagPotions: potionsBack(row, options.reserved ? (options.potions ?? {}) : {}, hunt.potionsUsed) }) : null;
  if (decision?.event) return decision;
  const partyEvent = decision;
  // Today's rumor, as the Karczma told it, or as the beggar's song may.
  const kept = rumorToday(JSON.parse(row.settlement ?? '{}').rumor, now, content());
  if (event) {
    const path = [...before, choice];
    const walk = typeof choice === 'string' ? eventChoices(event, path, walkOptions) : null;
    if (!walk) throw new ApiError(400, 'invalid_choice', 'Wybierz jedną z opcji.');
    const step = walk.steps.at(-1);
    const lock = optionLock(step.option, { ...who, purse: who.purse - (walk.steps.slice(0, -1).reduce((sum, one) => sum + optionCost(one.option, row.level), 0)) }, content());
    if (lock) throw new ApiError(409, lock.code, lock.code === 'class_only' ? `Tę opcję wybiera ${lock.text}.` : 'Brakuje złota na tę opcję.');
    // A further choice: kept with the activity, and shown; nothing else is
    // saved until the event ends.
    if (walk.options) {
      const saved = await db
        .prepare('UPDATE activities SET options = ? WHERE character_id = ? AND options = ?')
        .bind(JSON.stringify({ ...options, eventPath: path }), row.id, activity.options ?? '{}')
        .run();
      if (saved.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Coś zmieniło się w międzyczasie. Spróbuj jeszcze raz.');
      return { event: eventView(event, eventArea, who, content(), walk, mate) };
    }
    const rumor = kept ?? drawRumor({ character, seed: `${row.id}:settlement` }, now, content());
    hunt = resolveEvent(
      {
        hunt,
        event,
        optionId: path,
        caseId: forcedCase,
        endingId: forcedEnding,
        drafts: eventDraftsOn(),
        character: fighter,
        equipped: equippedItems(player),
        name: row.name,
        seed: activity.seed,
        purse: row.gold,
        rumor,
        // The companions who went fight the event's foes too (a trip goes
        // without them), and the potions, the strengthening ones still
        // working and the trophies work there as on the way.
        companions: trip ? [] : (options.companions ?? []),
        potions: options.potions ?? {},
        healBelow: options.healBelow,
        buffs: claimed.windows,
        trophies: options.trophies ?? {},
        met: metEvents,
        mate,
      },
      content(),
    );
  }
  // A faint loses everything the exploration brought (faintForfeit, 651 C),
  // and costs XP, less with the Warownia's Kapliczka (427 A).
  // The oak's Ocalone łupy leave a share of it (oak.js).
  hunt = faintForfeit(hunt, { keep: leafOf(row, 'saved-loot'), seed: activity.seed });
  // The Najeźdźca beaten leaves the Skrzynia Szczeliny; the one who won
  // takes its toll.
  if (invasion) hunt = invasion.apply(hunt);
  // The Kultywacja's share more character XP (cultivation.js), and the
  // Warownia's Plac treningowy's more class XP (1493): every exploration's,
  // alone, quick, lightning or a Drużyna's trip, with the yard's level at
  // the claim, as the Kapliczka's.
  const levels = campLevels(player.buildings, now, content());
  const yard = fortressOn() ? yardClassXp(levels, content()) : null;
  const applied = applyHunt(character, hunt, content(), { faintShare: faintShare(levels, content()), cultivation: cultivationShare(row), yard });
  // The companions who went gain XP, one who fell is wounded, and an
  // event's reputation and rumor are kept (settlementAfterHunt); of an
  // older trip's, only in its leader's report.
  // A faint brings the companions no relation either (faintForfeit).
  const credited = hunt.forfeit ? 0 : activity.minutes;
  const settlementAfter = settlementAfterHunt(row, trip && trip.roster[0].id !== row.id ? { ...hunt, companions: [] } : hunt, kept, credited, event);
  // The potions taken along were set aside at the start (`reserved`): what
  // was not drunk comes back to the bag. An exploration started before that
  // takes the potions drunk from the bag, where they stayed.
  const drunk = Object.entries(hunt.potionsUsed);
  const reservedPotions = options.reserved ? options.potions ?? {} : {};
  const potionsChanged = drunk.length > 0 || Object.keys(reservedPotions).length > 0;
  const potionsLeft = potionsBack(row, reservedPotions, hunt.potionsUsed);
  // A find for a slot with nothing in it is worn at once.
  const autoEquipped = autoEquip(equippedItems(player), hunt.items, content(), gearKey(row.class_id, row.evolution, content()), row.class_level, row.level);
  // The rest goes to the bag. When it does not fit, the scrapper buys the
  // weakest items, old or new, at the camp's price. Only items take its
  // places: herbs none (the author, 29.11.2026: „zioła muszą przestać
  // zajmować miejsce w plecaku”), potions none since 15.12.2026 (#337), so
  // an event's herbs (the Kwiat paproci) and the potions all go in.
  const bag = bagItems(player);
  const capacity = bagCapacityOf(player, now);
  const sellBonus = sellTermsWith(player, levels);
  const toBag = hunt.items.map((item, index) => index).filter((index) => !autoEquipped.includes(index));
  const candidates = [...bag, ...toBag.map((index) => hunt.items[index])];
  // The favourites stay (favorites.js): the weakest of the others go. The
  // claim holds only while the character is as read, its stars too.
  const sold = bagOverflow(candidates, capacity, gearKey(row.class_id, row.evolution, content()), content(), favoriteIds(row));
  const storedSold = sold.filter((index) => index < bag.length).map((index) => bag[index]);
  const soldStored = storedSold.map((item) => item.id);
  const soldFound = sold.filter((index) => index >= bag.length).map((index) => toBag[index - bag.length]);
  const soldFoundGold = soldFound.reduce((sum, index) => sum + sellPrice(hunt.items[index], content(), sellBonus), 0);
  const overflow =
    sold.length > 0
      ? {
          capacity,
          count: sold.length,
          gold: sold.reduce((sum, index) => sum + sellPrice(candidates[index], content(), sellBonus), 0),
          sold: soldFound,
        }
      : null;
  const report = {
    ...huntReport(
      { hunt, applied, character, areaId: area.id, startedAt: activity.started_at, endsAt: activity.ends_at, autoEquipped, overflow },
      content(),
    ),
    ...(options.quick && { quick: true }),
    ...(options.flash && { flash: true }),
    // The Łowisko's hunt (#366), with its creature's name in the request's
    // language.
    ...(options.quarry && { quarry: { id: options.quarry, name: content().monstersById[options.quarry]?.name ?? options.quarry } }),
    // The Drużyna that went, by name (parties.js).
    ...(options.party && { party: options.party.names }),
    // A meal that ended before the exploration did: its minutes of it, beside
    // the gains (the System's line has them too).
    ...(hunt.meal?.share < 1 && { mealMinutes: hunt.meal.minutes }),
    // The choices it set out with, for "Wyrusz ponownie" (#359; beginHunt's
    // `asked`); none on a trip set out before 0.7.66.
    ...(options.asked && {
      again: {
        ...options.asked,
        ...(options.hell ? { hell: true } : options.hard && { hard: true }),
        ...(options.scouted && { scout: options.scouted.id, ...(options.scouted.also && { scoutAlso: options.scouted.also }) }),
      },
    }),
  };
  // The last fight with the Najeźdźca, its words and what it brought.
  invasion?.show(report);
  // The cards the creatures left (cards.js), each at its level now; none
  // after a faint (faintForfeit).
  const cardsWon = collection ? (hunt.cards ?? []) : [];
  // And the packs of cards found instead of a card (drops.packShare), kept
  // to be opened in the Salon's tab.
  const packsWon = collection ? (hunt.packs ?? 0) : 0;
  if (cardsWon.length > 0 || packsWon > 0) report.cards = [...droppedCards(cardsWon, collection), ...packViews(packsWon)];
  // A rare effect card (977.3 B): its chance by the exploration's minutes,
  // none after a faint nor below the level the cards drop from
  // (cardsDropFor, the Osada's); beside the cards in the report, with its
  // line.
  const effectWon = collection && !hunt.forfeit && cardsDropFor(row) ? await droppedEffect(db, row.id, `${activity.seed}:${activity.started_at}`, effectChance('exploration', activity.minutes)) : null;
  if (effectWon) {
    report.cards = [...(report.cards ?? []), effectWon.view];
    report.system = [...report.system, effectFoundLine(effectWon.view)];
  }
  // The gems of the bag's items the scrapper bought fall out and go back to
  // the minerals (the author's 757 B, 10.11.2026: „kamień wypada i wraca do
  // Twoich minerałów”), and the report says so.
  const gemsBack = fallenGems(storedSold);
  if (Object.keys(gemsBack).length > 0) report.system = [...report.system, ...gemLines(gemsBack)];
  // The trip's party event, as it was settled, with its result in a report
  // of its own; and the party's boon the trip set out with.
  const eventLine = partyEvent && tripLine(partyEvent);
  if (eventLine) report.system = [...report.system, eventLine];
  if (trip?.boon) report.system = [...report.system, ...boonLines(trip.boon, content())];
  // The trophies of the creatures beaten (#343), each character drawing its
  // own; none after a faint (faintForfeit).
  const trophyGain = trophiesWon(row, hunt.forfeit ? [] : fightsBeaten(hunt.fights, content()), `${activity.seed}:${row.id}`);
  if (trophyGain.line) report.system = [...report.system, trophyGain.line];
  if (trophyGain.won.length > 0) report.trophies = trophyGain.won.map((monsterId) => content().trophyByMonster[monsterId]).map(({ id, name }) => ({ id, name }));
  // The parts of the oak's Części z elit (oak.js), of every elite beaten.
  const elites = hunt.forfeit ? 0 : hunt.fights.filter((fight) => fight.elite && fight.won).length;
  const eliteParts = elites * leafOf(row, 'elite-parts');
  const partsFound = eliteParts > 0 ? oakParts(eliteParts, `${activity.seed}:${row.id}`, content()) : {};
  if (eliteParts > 0) report.system = [...report.system, say(content().texts, 'oakElites', 0, { parts: countList(partsFound, content().partsById) })];
  report.system = [...report.system, ...acornLines(row, hunt.event?.reward)];
  const setParts = addTo('parts', partsFound);
  const summary = {
    areaName: report.areaName,
    regionName: report.regionName,
    minutes: report.minutes,
    result: report.result,
    resultText: report.resultText,
    ...(hunt.forfeit && { forfeit: true, ...(hunt.kept && { kept: true }) }),
    xp: report.summary.xp,
    classXp: report.summary.classXp,
    penalty: report.summary.penalty,
    gold: report.summary.gold,
    itemsFound: report.summary.itemsFound,
    resources: report.summary.resources,
    materials: report.summary.materials.map(({ name, label, color, count }) => ({ name, label, color, count })),
    timePoints: report.summary.timePoints,
    bestFind: report.summary.bestFind && { name: report.summary.bestFind.name, color: report.summary.bestFind.color },
    ...(report.cards && { cards: report.cards.map(({ name, color, level }) => ({ name, color, level })) }),
    levelAfter: applied.level,
    system: report.system,
  };

  const insertItem = db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, ?, ?, ?)');
  const storedPrice = soldStored.length > 0 ? soldGold(row.id, storedSold, sellBonus) : { sql: '0', binds: [] };
  const found = Object.entries(hunt.resources);
  const setResources = found.length
    ? `, resources = json_set(resources, ${found.map(() => '?, COALESCE(json_extract(resources, ?), 0) + ?').join(', ')})`
    : '';
  // Materials from beaten creatures, by stack ("wolf-pelt:common").
  const left = Object.entries(hunt.materials);
  // A new level heals fully, with the finds worn from now on (hpAfterHunt).
  const worn = [...equippedItems(player), ...autoEquipped.map((index) => hunt.items[index])];
  const hp = hpAfterHunt({ character, applied, hunt, equipped: worn, name: row.name }, content());
  // The creatures of every fight join those the character has met (the
  // Bestiariusz shows them by name from now on), also a creature of an
  // event's fight (the Błędnica); the people of an event's fight are not in
  // the Bestiariusz.
  const metBefore = new Set(JSON.parse(row.met ?? '[]'));
  const met = [
    ...new Set([
      ...metBefore,
      ...hunt.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)).filter((monsterId) => !content().eventFoesById[monsterId]),
    ]),
  ];
  // Those met for the first time, with their pictures on the report's top
  // (1582, 8.12.2026: „Nowe w Bestiariuszu”).
  const firstMet = met.filter((monsterId) => !metBefore.has(monsterId));
  if (firstMet.length > 0) report.summary.firstMet = firstMet;
  // The narrator's quests count the creatures beaten, the minutes and the
  // inner regions the new class levels open, and, theirs alone, a Szybkie
  // or Błyskawiczne polowanie gone on, a wanted poster's target and the
  // elites and champions beaten;
  // after a faint nothing (faintForfeit). They are saved only as read, so a
  // reward claimed meanwhile is not undone.
  const opened = areasOpened(character.classLevel, applied.classLevel, content());
  const progress = { kills: hunt.forfeit ? {} : huntKills(hunt, content()), minutes: credited, opened };
  const quests = JSON.stringify(
    addQuestProgress(questsNow(player, now), { ...progress, quickHunts: options.quick === true && !hunt.forfeit ? 1 : 0, wanted: hunt.wanted?.beaten ? 1 : 0, rare: rareBeaten(hunt) }),
  );
  // Szczodre Gody's fir branches (winter.js, 1044.4): the minutes explored,
  // none after a faint.
  const winterGain = winterGainSql(row, now, { minutes: hunt.forfeit ? 0 : credited });
  const setMaterials = left.length
    ? `, materials = json_set(materials, ${left.map(() => '?, COALESCE(json_extract(materials, ?), 0) + ?').join(', ')})`
    : '';
  // An event's buff joins those of the potions drunk before (the blue
  // mushroom), and its free stat points those of the levels.
  const reward = hunt.event?.reward;
  // The fights of the strengthening potions used up now, as the report is
  // claimed (those they worked in), and an event's strengthening or curse
  // added after that, for its own fights.
  const spentBuffs = claimed.spends && Object.values(hunt.buffFights ?? {}).some((count) => count > 0) ? spendFights(buffsOf(row, now), claimed.windows, hunt.buffFights) : null;
  const eventBuffs = reward?.buff ? addBuff(spentBuffs ?? buffsOf(row, now), reward.buff.kind, reward.buff.fights, reward.buff.bonus) : spentBuffs;
  const eventPoints = reward?.points ?? 0;
  // The fights the Ołtarz's blessing worked in come off the day's blessing,
  // if it is still the one the exploration set out with.
  const fortressAfter = blessingAfter(row, options.blessing, hunt.blessingFights ?? 0);
  // An event's herbs, all of them.
  const storedHerbs = Object.entries(hunt.herbs ?? {}).filter(([, count]) => count > 0);
  const setHerbs = storedHerbs.length ? `, herbs = json_set(herbs, ${storedHerbs.map(() => '?, COALESCE(json_extract(herbs, ?), 0) + ?').join(', ')})` : '';
  // Each gem counted from the items still in the bag as the batch runs, as
  // their price is (the code review, 12.11.2026: one put into the Skrzynia
  // Konta meanwhile kept its gem, which came to the minerals too).
  const setGems = gemsBackSql(row.id, storedSold);
  // The statements that write the claim, made when the caller writes it:
  // the report and its summary as they are then.
  const statements = () => [
    // The level, the potions, the buffs, the Osada and the rest below are
    // computed from the row read: the claim holds only while it is as
    // read, so a potion sold or an order delivered meanwhile is not undone
    // (atomic.js); a retry claims anew. So does the exploration: "Wróć"
    // ends it, so a claim of the exploration as read, moved or gone
    // meanwhile, would pay its report and leave the moved one to be paid
    // again (the code review, 0.2.72).
    assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND started_at = ? AND ends_at = ?)', [
      row.id,
      row.version,
      row.id,
      activity.started_at,
      activity.ends_at,
    ]),
    // Then the report, so that a second claim of the same hunt fails as a whole.
    db
      .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(row.id, `${row.id}:${activity.started_at}`, 'hunt', now, JSON.stringify(summary), JSON.stringify(report)),
    // A report keeps every fight (about 40 KB for 4 hours), so only those the journal shows stay.
    trimReports(db, row.id, 'hunt'),
    db
      .prepare(
        `UPDATE characters SET level = ?, xp = ?, class_level = ?, class_xp = ?, gold = MAX(0, gold + ? + ${storedPrice.sql})${setResources}${setMaterials}${setHerbs}${setGems.sql}${trophyGain.sql}${setParts.sql},
           time_points = time_points + ?, hp = ?, hp_at = ?, met = ?, quests = CASE WHEN quests = ? THEN ? ELSE quests END${potionsChanged ? ', potions = ?' : ''}${event ? ', event_test = NULL' : ''}${eventBuffs ? ', buffs = ?' : ''}${eventPoints > 0 ? ', bonus_points = bonus_points + ?' : ''}${settlementAfter ? ', settlement = ?' : ''}${fortressAfter ? ', fortress = ?' : ''}${winterGain.sql},
           version = version + 1
         WHERE id = ?`,
      )
      .bind(
        applied.level,
        applied.xp,
        applied.classLevel,
        applied.classXp,
        // What an event took from the purse (an option's price, a thief's
        // grab) comes off the exploration's gold.
        hunt.gold + soldFoundGold - (hunt.spent ?? 0),
        ...storedPrice.binds,
        ...found.flatMap(([id, amount]) => [resourcePath(id), resourcePath(id), amount]),
        ...left.flatMap(([key, count]) => [resourcePath(key), resourcePath(key), count]),
        ...storedHerbs.flatMap(([id, count]) => [resourcePath(id), resourcePath(id), count]),
        ...setGems.binds,
        ...trophyGain.binds,
        ...setParts.binds,
        applied.timePoints,
        hp,
        activity.ends_at,
        JSON.stringify(met),
        row.quests,
        quests,
        ...(potionsChanged ? [JSON.stringify(potionsLeft)] : []),
        ...(eventBuffs ? [JSON.stringify(eventBuffs)] : []),
        ...(eventPoints > 0 ? [eventPoints] : []),
        ...(settlementAfter ? [settlementAfter] : []),
        ...(fortressAfter ? [fortressAfter] : []),
        ...winterGain.binds,
        row.id,
      ),
    // The Próby Gildii's trial too (guild-trials.js), one taken before the
    // exploration set out: a trial's progress counts from its taking, so
    // an exploration on its way when a trial is taken moves it not (the
    // author: "żeby się nie naliczała wyprawa jedna do obu zadań"). A
    // Szybkie or Błyskawiczne polowanie, over as it starts, counts from
    // the moment it is made. One that set out before this rule moves the
    // trial on as before.
    ...trialProgress(db, row.id, { ...progress, trip: options.hell ? 'hell' : options.hard ? 'hard' : null }, now, takenBefore(options.begun)),
    // The Wyprawa Gildii's route (guild-expedition.js): the exploration's
    // minutes for the guild the character is in now, as the report is
    // claimed (621 A), whenever the exploration set out.
    ...expeditionMinutes(db, row.id, credited, now),
    // The Krainy pod sztandarem (guild-lands.js, 1200 A): the same minutes
    // for the land of the place, counted the same way.
    ...landMinutes(db, row.id, activity.region_id, credited, now),
    // The Punkty Sławy of the exploration, a Drużyna's trip too (fame.js):
    // its minutes and the elites and champions beaten, none for a lost one.
    ...huntFamePoints(db, row.id, hunt, activity.minutes, now),
    // The achievements' counts (achievements.js): the creatures, champions
    // and wanted beaten, and the exploration's gold; none for a lost one.
    // The character's feats too: its elites and champions and its minutes.
    ...featGains(db, row.id, huntFeats(hunt, progress.kills, progress.minutes)),
    // Bag items the scrapper bought: paid for above, while they were still there.
    ...(soldStored.length > 0
      ? [db.prepare('DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))').bind(row.id, JSON.stringify(soldStored))]
      : []),
    // The exploration's items after it: the database may give a new item
    // the id of an item gone from the bag meanwhile, which the scrapper's
    // price, gems and deletion, counted by the ids read, would then take
    // for the one they sell (the code review, 12.11.2026). One put on at
    // once in an empty slot is bound to the account, as any worn (#418).
    ...hunt.items.flatMap((item, index) => (soldFound.includes(index) ? [] : [insertItem.bind(row.id, autoEquipped.includes(index) ? item.slot : null, JSON.stringify(autoEquipped.includes(index) ? { ...item, bound: true } : item), now)])),
    // The cards the creatures left, a copy each (cards.js).
    ...cardUpserts(db, row.id, cardsWon, now),
    ...packGains(db, row.id, packsWon),
    ...(effectWon ? effectUpserts(db, row.id, [effectWon.id], now) : []),
    db.prepare('DELETE FROM activities WHERE character_id = ? AND started_at = ?').bind(row.id, activity.started_at),
    // And the exploration as it set out (1581 A), its report made.
    db.prepare('DELETE FROM hunt_runs WHERE character_id = ?').bind(row.id),
    ...riftTripGone(db, row.id),
    // Its trophies raise the Wystrój of the character's Chata (house.js).
    ...trophyGain.house(db, now),
    // The Najeźdźca's fight settled, with the Honor and the Odłamki of a won
    // defence (invasions.js).
    ...(invasion?.statements() ?? []),
  ];
  return { row, activity, report, summary, partyEvent, statements };
}

// The report's line of the gems that fell out of items the scrapper bought
// when the bag overflowed (757 B), one line for each gem.
export const gemLines = (gems) => Object.entries(gems).flatMap(([id, count]) => Array.from({ length: count }, () => t('Kamień {gem} wypadł i wrócił do zapasu.', { gem: gemNamed(id).name })));
