// The player's character: creation, the full view the page draws, and free
// stat points.

import {
  chamberReady,
  choiceOfQuality,
  createRng,
  areaFor,
  autoDistribute,
  bagCapacity,
  feastNear,
  spacePlaces,
  builderSpirit,
  buildsUnderWay,
  campBonus,
  campLevels,
  classLevelRate,
  blessingPlan,
  gearKey,
  gearLists,
  gearSetCount,
  gearSetIds,
  greenhouseCollectorTakes,
  greenhouseGroveHours,
  greenhouseHours,
  greenhouseStore,
  knownHerbs,
  playView,
  professionState,
  regearItem,
  trainingPlan,
  trainingLevelShare,
  trainingXp,
  familyDiscoveries,
  familyHallShares,
  familyProgress,
  keptFamilies,
  heldTrophies,
  trophyDiscoveries,
  trophyDrops,
  trophyHallBonus,
  trophyHallBonuses,
  trophiesAtCount,
  trophiesWonLine,
  fortressReady,
  fortressStands,
  buildingTop,
  bareIn,
  bareItem,
  campNeeds,
  canUse,
  classNameOf,
  classXpToNext,
  collect,
  collectWithFills,
  combatValues,
  extraValues,
  computeStats,
  construction,
  craftLevelFor,
  craftMinutes,
  craftTable,
  openedChests,
  patternFrom,
  jewelPatternFrom,
  craftTakes,
  currentQuests,
  effectText,
  equipVerdict,
  powerJudge,
  powerVerdict,
  challengeMode,
  challengeOpen,
  evolutionPanel,
  fireTrade,
  fireUnitsMade,
  freePoints,
  freeReset,
  earnedPoints,
  mainStatsOf,
  ownStatsOf,
  pointsMissing,
  pointSpreadOf,
  pointValues,
  bySuggestion,
  spreadBefore,
  statSentence,
  gainedTimePoints,
  orderStocked,
  standingRewardsDue,
  ownDiscoveries,
  canonicalCounts,
  canonicalForeign,
  hoursToNext,
  isUnlocked,
  labyrinthDay,
  labyrinthLeft,
  huntDurations,
  isImproved,
  itemView,
  materialPrice,
  materialView,
  mealsOnTrip,
  mergeDiscoveries,
  nextHuntUnlock,
  placeUnlocked,
  plannedLevel,
  playerCombatant,
  production,
  professionOpen,
  ordersBefore,
  ordersReady,
  QUEST_PERIODS,
  questPeriod,
  samePeriod,
  questsStale,
  questsView,
  readyChests,
  regenPerMinute,
  resourceExchange,
  restBonus,
  restedHp,
  salvageOdds,
  salvageWork,
  settleBoard,
  swapOrder,
  orderSwaps,
  rerollOrder,
  settleCrafting,
  orderCancellable,
  countedAtEnd,
  addQuestProgress,
  tableBuilding,
  shopBought,
  shopLeft,
  shopOffer,
  skillsView,
  spentPoints,
  spiritLeast,
  pointSources,
  propertiesAs,
  statShares,
  nextPointGains,
  pointGains,
  realDamage,
  realDamageKey,
  unlockedFeatures,
  upgradeCost,
  buildMinutes,
  campEffectText,
  campLevel,
  xpToNext,
  buffLayers,
  storedBuffs,
  TIMED_KINDS,
  timedKind,
  cosmeticsOf,
  formLooksView,
  nameColor,
  wornLook,
  collectorTakes,
  addCounts,
  weekAt,
  weekRest,
  equipBlock,
  levelFits,
  wearerLevel,
  coreSockets,
  freeSockets,
  gemView,
  knownArtifact,
  withRoll,
  gendered,
  wantedName,
  wantedOf,
  wearFromOf,
  companionPowers,
  companionVerdicts,
  companionBareVerdicts,
  companionFormId,
  companionGift,
  daySigns,
  arenaRules,
  cardArenaRules,
  cardMatchesLeft,
  casinoDay,
  fightsLeft,
  drawRumor,
  rumorToday,
  sideStats,
} from '../engine/index.js';
import { say } from '../engine/text.js';
import { keyCard, keysOf } from '../engine/edge-keys.js';
import { cardGameOf, cardRemoval, cardsHere } from './cards.js';
import { cardArenaHere } from './card-arena.js';
import { storedPlay } from './play-time.js';
import { duelOpen, duelRemoval } from './card-duel.js';
import { chatRole, veteranPart } from './chat.js';
import { isAuthor } from './author.js';
import { relationTo } from './community.js';
import { content, contentIn } from './content.js';
import { characterDescriptionAsked, descriptionView } from './descriptions.js';
import { giftsLeft, giftsWaiting, osadaOf, perksBy, pointsWith } from './fresh-start.js';
import { achievementsWaiting, featGains, titleText } from './achievements.js';
import { favoriteIds } from './favorites.js';
import { arenaOn, brotherhoodsOn, buildingOn, craftingOn, fortressOn, guildKeeperOn, hermitQualityOn, houseOn, labyrinthOn, professionsOn, settlementOn, statsByHandOn, thisServer, weeksOn } from './features.js';
import { anewJson, anewState, givenAnew, newPoints, pointsJson, pointsOf, settleStatPoints } from './stat-points.js';
import { ApiError, json, readJson } from './http.js';
import { language, t } from './i18n.js';
import { questContentHere } from './parlour.js';
import { noticeForIos } from './platform.js';
import { assertion, atomically, characterChanged, raced, sameVersion } from './atomic.js';
import { bagMarket, marketRemoval, teamOf, teamView } from './market.js';
import { refuseHeld } from './held-names.js';
import { ACCOUNT_NAMES, ALL_CHARACTERS, looksTaken, nameKey, validateName, withPoints } from './names.js';
import { endWait, nameEverywhere, nameShown, refuseOrdered, waitingNamesSql } from './refused-names.js';
import { championOf } from './guild-fame.js';
import { badgesOf, badgeView } from './guild-heroes.js';
import { echoAhead, echoFromOf, invasionNews, invasionNewsSql } from './invasions.js';
import { houseBuilding, houseNews, houseNewsSql, houseOnCard, houseRecount } from './house.js';
import { booksGone } from './house-visits.js';
import { keptLevel, rowLevels, rowUnlocked } from './kept.js';
import { keep, keptCounts, once } from './kept-counts.js';
import { worldBossChestCount, worldBossTitleOf } from './world-boss.js';
import { bannersNow } from './guild-lands.js';
import { fameNotice } from './fame.js';
import { applicationsOf } from './guild-applications.js';
import { talksRemoval } from './insight-topics.js';
import { crestOf, tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { forumRemoval } from './guild-topics.js';
import { mayIn } from './guild-rights.js';
import { betsLeft } from './guild-bet.js';
import { guildOf, guildRemoval } from './guilds.js';
import { campShare, guildPerks, workHaste } from './guild-lab.js';
import { guildKeeperSql, keeperNews, withKeeper } from './guild-keeper.js';
import { guildSeatSql } from './guild-seat.js';
import { guildPatronSql } from './guild-shrine.js';
import { companionsKey, woundedWaiting } from './hunts.js';
import { cultivationBusy, cultivationPlace, cultivationView, cultivationWork } from './cultivation.js';
import { mountFor, mountKept } from './mounts.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { partyOf, partyRemoval } from './parties.js';
import { acornWaits, boardOak, leafOf, oakNotes, oakView, osadaLeaves, osadaOakOn } from './oak.js';
import { anvilDiscountOf, sellBonusAt, sellTermsWith } from './perks.js';
import { bagHerbs, bagMinerals, bagPantry, bagPotions, mealView, professionsView } from './professions-view.js';
import { scrollById, scrollsOf } from './scroll-goods.js';
import { OWN_CHARACTERS } from './roles.js';
import { OF_SESSION, requirePlayable, requirePlayableWith } from './sessions.js';
import { tradeBlockOf, tradesEnded } from './trades.js';
import { skipIntroduction } from './tutorial.js';
import { restOmens, weekFactorFor, weekOfCharacter } from './weeks.js';
import { campLooksView, winterQuestsPeriod } from './winter.js';
import { loweredGoodsNow } from './friday-sale.js';
import { limitedGoodsNow } from './limited-goods.js';
import { wantedLeft } from './wanted.js';
import { andrzejkiView } from './andrzejki.js';
import { newYearOfCharacter } from './newyear.js';
import { orbsView } from './orbs.js';
import { workOrbsView } from './profession-orbs.js';
import { allWorks, isWork, ordersOf, queueView, settleWorks, workBy } from './work-orders.js';

// A character's name (names.js): 2 to 20 signs, the filter of words, and no
// two players share one, whatever the letter case; neither does a character
// take the name another player chose for its account (832 A, the chat shows
// it before the character's name).
const accountNameTaken = async (db, name, userId) =>
  Boolean(await db.prepare('SELECT 1 FROM users WHERE account_name_key = ? AND id != ?').bind(nameKey(name), userId).first()) ||
  looksTaken(db, ACCOUNT_NAMES, name, [userId]);
const accountNameError = () => new ApiError(409, 'name_taken', content().chat.accounts.takenByAccount);

// Throws when the name looks like another character's: the same letters
// but for some signs that look alike, of another alphabet, a digit or a
// capital I (names.js lookKey). Names that differ are told apart by the
// unique key. Whichever of the two came first (the code review of
// 12.11.2026: a Latin "Sasha" went through beside a Cyrillic one made
// before it, and a Greek name beside a Cyrillic one).
async function refuseLookAlike(db, name, except = 0) {
  if (await looksTaken(db, ALL_CHARACTERS, name, [except])) throw new ApiError(409, 'name_taken', 'To imię nosi już inna postać w grze. Wybierz inne.');
}

// The character the account plays, with all it has, or null.
// `now`: the moment its guild's Opiekun stands at (guild-keeper.js).
export async function loadPlayer(db, userId, now = Date.now()) {
  return playerOf(db, await db.batch(playerStatements(db, OF_ACCOUNT, userId)), {}, now);
}

// Any character by its id, played or aside, as loadPlayer gives it (a
// member of a Drużyna, parties.js), or null.
export async function loadCharacter(db, id) {
  return playerOf(db, await db.batch(playerStatements(db, BY_ID, id)));
}

// Whose character is read: its id and its account's in SQL, from the one
// value bound (?1), so the character comes with all it has in one go with
// the database.
const OF_ACCOUNT = { id: "(SELECT id FROM characters WHERE user_id = ?1 AND role = 'player')", account: '?1' };
const BY_ID = { id: '?1', account: '(SELECT user_id FROM characters WHERE id = ?1)' };
// And by its name, as name_key holds it (characterProfile).
const BY_NAME = {
  id: `(SELECT id FROM characters WHERE name_key = ?1 AND ${OWN_CHARACTERS})`,
  account: `(SELECT user_id FROM characters WHERE name_key = ?1 AND ${OWN_CHARACTERS})`,
};

// The worn weapon and off-hand of a family the character's gear does not
// use, made once into the gear's own (regearItem in the engine) and kept
// so, at the first look after an evolution into a form with another
// class's gear (988: the Nekromanta's kostury and fokusy) and back after a
// change of evolution at the Pustelnik's (the author, 15.11.2026: „żeby
// postać nie zostawała bez broni”); the bag's items stay as they are.
async function regearWorn(db, row, items) {
  const key = gearKey(row.class_id, row.evolution, content());
  const statements = [];
  const next = items.map((item) => {
    if (!item.equippedSlot) return item;
    const { id, equippedSlot, ...data } = item;
    const made = regearItem(data, key, content());
    if (!made) return item;
    statements.push(db.prepare('UPDATE items SET data = ? WHERE id = ? AND character_id = ?').bind(JSON.stringify(made), id, row.id));
    return { id, equippedSlot, ...made };
  });
  if (statements.length > 0) await db.batch(statements);
  return next;
}

// The gems an Awatar's setting brought into a worn item or the Rdzeń while
// the character was on an exploration wait beside them (`pendingGem`, finishJewels in jewelcraft.js)
// and go in at the first look at the character back home (gracz (poz. 43),
// 20.11.2026): the
// exploration's row stays until its report is claimed, so that report is
// made with what it wore, without them. Each gem once: only while the
// character is as read and on neither, and only where a gem still waits;
// a look that loses the race leaves them to the next.
async function settlePendingGems(db, row, items, activity) {
  if (activity?.kind === 'hunt') return items;
  const waiting = items.filter((item) => typeof item.pendingGem === 'string');
  const core = typeof row.core === 'string' && row.core.includes('pendingGem') && Boolean(coreOf(row).pendingGem);
  if (waiting.length === 0 && !core) return items;
  let results;
  try {
    results = await db.batch([
      assertion(db, "(SELECT version FROM characters WHERE id = ?) = ? AND NOT EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND kind = 'hunt')", [row.id, row.version, row.id]),
      ...waiting.map((item) =>
        db
          .prepare("UPDATE items SET data = json_remove(json_set(data, '$.gem', json_extract(data, '$.pendingGem')), '$.pendingGem') WHERE id = ? AND character_id = ? AND json_type(data, '$.pendingGem') = 'text'")
          .bind(item.id, row.id),
      ),
      db
        .prepare(`UPDATE characters SET version = version + 1${core ? ", core = json_remove(json_set(core, '$.gem', json_extract(core, '$.pendingGem')), '$.pendingGem')" : ''} WHERE id = ?`)
        .bind(row.id),
      db.prepare('SELECT version, core FROM characters WHERE id = ?').bind(row.id),
    ]);
  } catch (error) {
    if (raced(error)) return items;
    throw error;
  }
  Object.assign(row, results.at(-1).results[0]);
  return items.map((item) => {
    if (typeof item.pendingGem !== 'string') return item;
    const { pendingGem, ...kept } = item;
    return { ...kept, gem: pendingGem };
  });
}

// The worn items above the level lock (levelFits in the engine; the
// author, 24.11.2026: „założone już za wysokie przedmioty będą zdjęte
// wtedy”) taken off at the first look at the character, once, as the gear
// of a form is made anew at it (regearWorn): into the bag, past its
// capacity too, as nothing of the character's may be lost (an exploration's
// claim then sells the weakest of a full bag, as it does), or onto the
// Zbrojownia's rack when a saved set keeps it. Not on an exploration, which
// goes on with what it set out with (its fights count no such item,
// wornNow in the engine): at the first look after it. Only while the character is as read; a look that loses the
// race leaves it to the next. The version moves with what it wears, as at
// "Załóż" (inventory.js).
async function unwearTooHigh(db, row, items, activity) {
  if (activity?.kind === 'hunt') return items;
  const level = wearerLevel({ level: row.level, classLevel: row.class_level });
  const off = items.filter((item) => item.equippedSlot && !levelFits(item, level, content()));
  if (off.length === 0) return items;
  let results;
  try {
    results = await db.batch([
      assertion(db, "(SELECT version FROM characters WHERE id = ?) = ? AND NOT EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND kind = 'hunt')", [row.id, row.version, row.id]),
      ...off.map((item) => db.prepare('UPDATE items SET slot = NULL WHERE id = ? AND character_id = ?').bind(item.id, row.id)),
      db.prepare('UPDATE characters SET version = version + 1 WHERE id = ?').bind(row.id),
      db.prepare('SELECT version FROM characters WHERE id = ?').bind(row.id),
    ]);
  } catch (error) {
    if (raced(error)) return items;
    throw error;
  }
  Object.assign(row, results.at(-1).results[0]);
  return items.map((item) => (off.includes(item) ? { ...item, equippedSlot: null } : item));
}

// The materials of before #295 (the author, 12.12.2026: one material per
// rarity, not one per creature) left in the row: a stack of a creature's
// own material ("wolf-pelt:rare"), as the old version wrote it in the
// seconds between migration 0205 and the new Worker or as a report set out
// before brought it in, summed into the universal material of its rarity at
// the first look (canonicalCounts), with its pieces got in a trade
// (foreign_stacks). One batch, valid only while the character is as read;
// one that raced waits for the next look.
async function canonicalMaterials(db, row) {
  const materials = JSON.parse(row.materials ?? '{}');
  const foreign = JSON.parse(row.foreign_stacks ?? '{}');
  const summed = canonicalCounts(materials, content());
  const marks = canonicalForeign(foreign, content());
  if (summed === materials && marks === foreign) return;
  let results;
  try {
    results = await db.batch([
      sameVersion(db, row),
      db.prepare('UPDATE characters SET materials = ?, foreign_stacks = ?, version = version + 1 WHERE id = ?').bind(JSON.stringify(summed), JSON.stringify(marks), row.id),
      db.prepare('SELECT materials, foreign_stacks, version FROM characters WHERE id = ?').bind(row.id),
    ]);
  } catch (error) {
    if (raced(error)) return;
    throw error;
  }
  Object.assign(row, results.at(-1).results[0]);
}

// The statements that read a character, its row first, with its items,
// activities and camp buildings (playerOf puts them together).
function playerStatements(db, whose, value) {
  return [
    `SELECT * FROM characters WHERE id = ${whose.id}`,
    `SELECT id, slot, data FROM items WHERE character_id = ${whose.id} ORDER BY id`,
    `SELECT * FROM activities WHERE character_id = ${whose.id}`,
    `SELECT * FROM avatar_activities WHERE character_id = ${whose.id}`,
    `SELECT * FROM avatar2_activities WHERE character_id = ${whose.id}`,
    `SELECT building_id, level, started_at, ends_at, collected_at, cost FROM buildings WHERE character_id = ${whose.id}`,
    // With the tag of its guild, for its own name (guilds.js), the members of
    // its Przymierze and their players, and whether it stands whole (the party
    // is there, with another member or an invitation waiting; partyOf in
    // parties.js mends one that is not), and the donations to its guild's
    // Siedziba, whose levels give it its bonuses (guild-seat.js).
    // The patron of its guild from the Kącina, the latest counted
    // (guild-shrine.js, 1201 A), whose effects weekFor gives it while its
    // week lasts. When its open offers at the Targowisko end, for the
    // places left there (bagMarket in market.js). Whether it has the
    // Większy Plecak (bagCapacityOf), the Dłuższa kolejka budowy
    // (queueSizeOf) and its account the Większa Skrzynia Konta
    // (chestSlots), and the places it bought for its queues of orders in the
    // Profesje (work-orders.js). The day of its last duel on the Arena and of its last
    // match of cards there, with how many fell on it, for the quests'
    // limits (activitiesLeft). The names its player has to change
    // (refused-names.js). The standings its gifts from the Bractwa are for,
    // till it takes them (giftsLeft in fresh-start.js). What lights the
    // dot of the Najazdy, where they are (invasions.js), and that of the
    // Chata, where HOUSE is on (house.js).
    `SELECT (SELECT COUNT(*) FROM market_parcels WHERE character_id = one.id) AS waiting, ${tagAndCrestSql('one.id')} AS tag_and_crest,
       (SELECT json_object('members', COUNT(*), 'players', COUNT(DISTINCT c.user_id),
            'whole', EXISTS (SELECT 1 FROM parties WHERE id = mine.party_id) AND (COUNT(*) > 1 OR EXISTS (SELECT 1 FROM party_invites WHERE party_id = mine.party_id)))
          FROM party_members mine JOIN party_members m ON m.party_id = mine.party_id JOIN characters c ON c.id = m.character_id
          WHERE mine.character_id = one.id) AS party,
       ${guildSeatSql('one.id')} AS guild_seat,
       ${guildPatronSql('one.id')} AS guild_patron,
       (SELECT json_group_array(ends_at) FROM market_offers WHERE seller_id = one.id AND state = 'open') AS market_ends,
       EXISTS (SELECT 1 FROM bag_space WHERE character_id = one.id) AS bag_space,
       EXISTS (SELECT 1 FROM queue_space WHERE character_id = one.id) AS queue_space,
       (SELECT chest_space FROM users WHERE id = one.account) AS chest_space,
       (SELECT json_group_array(step) FROM work_places WHERE character_id = one.id) AS work_places,
       (SELECT MIN(bought_at) FROM work_places WHERE character_id = one.id) AS work_places_since,
       (SELECT json_object('day', day, 'fights', fights) FROM arena_ratings WHERE character_id = one.id) AS arena_day,
       (SELECT json_object('day', day, 'matches', matches) FROM card_arena_ratings WHERE character_id = one.id) AS card_arena_day,
       (SELECT json_object('level', level, 'reputation', json(reputation)) FROM standing_gifts WHERE character_id = one.id) AS standing_gifts,
       ${waitingNamesSql('one.account')} AS renames${invasionNewsSql('one.id')}${houseNewsSql('one.id')}${guildKeeperSql('one.id')}
     FROM (SELECT ${whose.id} AS id, ${whose.account} AS account) one`,
    // What the Warsztat and the Szlifiernia made, waiting in the
    // Przechowalnia out of the bag (storage.js).
    `SELECT id, data FROM storage_items WHERE character_id = ${whose.id} ORDER BY id`,
    // The orders of its queues in the Profesje (work-orders.js).
    `SELECT * FROM work_orders WHERE character_id = ${whose.id} ORDER BY id`,
    // From when something waits on the brotherhoods' glade, and which feasts
    // were kept there (brotherhood-place.js), only with the Bractwa module.
    ...(brotherhoodsOn()
      ? [
          `SELECT json_extract(state, '$.waits') AS waits, json_extract(state, '$.feasts') AS feasts, json_extract(state, '$.feastFood') AS feastFood, json_extract(state, '$.leaves') AS leaves
           FROM brotherhood_places WHERE character_id = ${whose.id}`,
        ]
      : []),
  ].map((sql) => db.prepare(sql).bind(value));
}

// A character's row with its items, activities and camp buildings, from what
// playerStatements read, or null for none. `also`: more on the row.
async function playerOf(db, [found, items, activities, avatarActivities, avatar2Activities, buildings, parcels, stored, orders, glade], also = {}, now = Date.now()) {
  if (!found.results[0]) return null;
  const row = { ...found.results[0], ...also };
  await canonicalMaterials(db, row);
  const party = JSON.parse(parcels.results[0]?.party ?? '{}');
  // Its guild's patron goes with the row, as weekFor reads the row alone.
  if (parcels.results[0]?.guild_patron) row.guild_patron = parcels.results[0].guild_patron;
  // So do the standings its gifts from the Bractwa are for (fresh-start.js).
  if (parcels.results[0]?.standing_gifts) row.standing_gifts = parcels.results[0].standing_gifts;
  // The privileges taken under the brotherhoods' oak go with the row too (oak.js).
  if (osadaOakOn()) row.leaves = osadaLeaves(row);
  else if (glade?.results[0]?.leaves) row.leaves = JSON.parse(glade.results[0].leaves);
  // Its guild's Siedziba, or where the Gildia is a board its Laboratorium
  // (guild-lab.js), from the same donations.
  const guild = withKeeper(guildPerks(JSON.parse(parcels.results[0]?.guild_seat ?? '{}')), parcels.results[0]?.guild_keeper, now);
  // How much sooner its guild's Opiekun alone ends a work, for the one begun now to keep
  // (insertWork in professions.js).
  if (guild.keeper?.work) row.keeper_work = guild.keeper.work;
  return {
    row,
    // equippedSlot is where the item is worn (null in the bag); item.slot is where it can go.
    items: await unwearTooHigh(
      db,
      row,
      await settlePendingGems(
        db,
        row,
        await regearWorn(db, row, items.results.map((item) => ({ id: item.id, equippedSlot: item.slot, ...JSON.parse(item.data) }))),
        activities.results[0] ?? null,
      ),
      activities.results[0] ?? null,
    ),
    // What waits on the brotherhoods' glade (gladeWaiting), null before the first visit there.
    glade: glade?.results[0] ?? null,
    // The items of the Przechowalnia, the oldest first, each with its own id
    // there (not an item's of the bag).
    stored: stored.results.map((item) => ({ id: item.id, ...JSON.parse(item.data) })),
    activity: activities.results[0] ?? null,
    // The work of the Awatar Systemu, kept as the character's own (avatar.js),
    // and of the second Awatar (1066).
    avatarActivity: avatarActivities.results[0] ?? null,
    avatar2Activity: avatar2Activities.results[0] ?? null,
    // The orders before and after those works, and the places bought for
    // them (work-orders.js).
    orders: orders.results,
    workPlaces: JSON.parse(parcels.results[0]?.work_places ?? '[]'),
    workPlacesSince: parcels.results[0]?.work_places_since ?? null,
    // What waits to be collected at the Targowisko (market.js), and when
    // each of its offers open there ends.
    marketWaiting: parcels.results[0]?.waiting ?? 0,
    marketEnds: JSON.parse(parcels.results[0]?.market_ends ?? '[]'),
    ...tagAndCrest(parcels.results[0]?.tag_and_crest),
    // The names its player has to change first: [{ kind, name }].
    renames: JSON.parse(parcels.results[0]?.renames ?? '[]'),
    // What lights the dot of the Najazdy on the Walka (invasions.js).
    invasionNews: invasionNews(row, parcels.results[0]),
    // And from when on its explorations end with an echo, if they do.
    echoFrom: echoFromOf(parcels.results[0]),
    keeperNews: keeperNews(parcels.results[0]?.guild_keeper, now),
    // Its Chata as kept, for the dot of the guest at its door (house.js).
    house: parcels.results[0]?.house ?? null,
    // Whether it bought the Większy Plecak in the Sklep Systemu (1634 A;
    // bagCapacityOf) and the Dłuższa kolejka budowy (queueSizeOf), and its
    // account the Większa Skrzynia Konta (1633 A; chestSlots).
    bagSpace: Boolean(parcels.results[0]?.bag_space),
    queueSpace: Boolean(parcels.results[0]?.queue_space),
    chestSpace: Boolean(parcels.results[0]?.chest_space),
    // The day of its last duel on the Arena ({ day, fights }) and of its
    // last match of cards there ({ day, matches }), or null (activitiesLeft).
    arenaDay: JSON.parse(parcels.results[0]?.arena_day ?? 'null'),
    cardArenaDay: JSON.parse(parcels.results[0]?.card_arena_day ?? 'null'),
    // The characters of its Przymierze, itself counted, 0 outside one, read
    // with the row while the party is whole and of different players. Else
    // partyOf mends it: a party of one, with no invitation waiting, ends here
    // too, as soon as the character is loaded. Since 18.11.2026 a Drużyna no longer
    // keeps the companions home but from its own trips (hunts.js
    // companionsGoing); the page learns from it whether the character has
    // allies (characterView's `allies`).
    partyMembers: !party.members || (party.whole && party.players === party.members) ? (party.members ?? 0) : ((await partyOf(db, row.id))?.memberIds.length ?? 0),
    // The levels of its guild's Siedziba, by building, or of its
    // Laboratorium, by technology, all 0 outside a guild (guild-lab.js):
    // the bonuses it has as a member ({ xp, gold, anvil, rarity, materials,
    // work, camp, classXp }) and those an exploration takes along (or null).
    guildSeat: guild.levels,
    guildBonuses: guild.bonuses,
    guildHunt: guild.hunt,
    // { campfire: { level, startedAt, endsAt, collectedAt } }: see camp.js in
    // the engine; `cost`, what a build was paid, once kept (camp.js).
    buildings: Object.fromEntries(
      buildings.results.map((building) => [
        building.building_id,
        {
          level: building.level,
          startedAt: building.started_at,
          endsAt: building.ends_at,
          collectedAt: building.collected_at,
          ...(building.cost && { cost: JSON.parse(building.cost) }),
        },
      ]),
    ),
  };
}

// Gold and resources together, as building costs name them.
export function walletOf(row) {
  const stored = JSON.parse(row.resources ?? '{}');
  return { gold: row.gold, ...Object.fromEntries(content().resources.map((resource) => [resource.id, stored[resource.id] ?? 0])) };
}

// The account's character with all it has, settled. `beside(id)`: more
// questions the request has of it, asked along by the session's id
// (OF_SESSION in sessions.js), whose results come as `read`.
export async function requirePlayer(context, beside = () => []) {
  const db = context.env.DB;
  const more = [];
  const { session, read } = await requirePlayableWith(context, (id) => {
    more.push(...beside(id));
    return [...playerStatements(db, OF_SESSION, id), ...more];
  });
  const player = await playerOf(db, read, {}, context.now);
  if (!player) throw new ApiError(404, 'no_character', 'Nie masz jeszcze postaci.');
  await settleCharacter(db, player, context.now);
  return { session, player, read: read.slice(read.length - more.length) };
}

// Keeps a change (the statements of one batch, atomic.js) and reads the
// character it changed as it is after it, in one go with the database.
export async function keptAndLoaded(db, id, statements) {
  const after = playerStatements(db, BY_ID, id);
  return playerOf(db, (await atomically(db, [...statements, ...after])).slice(-after.length));
}

// What every request of the player settles first, of what time brought
// (requirePlayer); also for a Drużyna's member whose report its party's
// setting out claims, as its own "Odbierz raport" would (parties.js).
export async function settleCharacter(db, player, now) {
  // The queues of orders first: a work that ended gives its place to the
  // next (work-orders.js).
  await settleWorks(db, player, now);
  await settleBuilds(db, player, now);
  // The Zbieracz Systemu collects here, where every request of the player
  // settles what time brought: so GET /api/character and every action see
  // the stores collected, and the answers built from a character read again
  // after the action too. loadPlayer itself has no time and reads also the
  // other side of a Wymiana, and loadCharacter the members of a Drużyna:
  // their stores wait for their own requests. After the builds, as a build
  // that began meanwhile took its store along at its start.
  await settleCollector(db, player, now);
  await settleGreenhouseCollector(db, player, now);
  await settleTimePoints(db, player.row, now);
  await settleTable(db, player, now);
  await settleQuests(db, player, now);
  await settleDiscoveries(db, player, now);
  await settleStatPoints(db, player, now, () => engineCharacter(player.row));
}

// The Encyklopedia's record with what the character holds now: its items,
// those waiting in the Przechowalnia too, potions, herbs, the Spiżarnia's
// goods (since 0.8.49, 3048 A: what a character held then counted at once),
// materials and parts, those of the Stół rozbiórki's finished orders too (encyclopedia.js
// in the engine). So whatever passes through the bag or the Przechowalnia
// between two requests is written down, but for what came from a Wymiana
// or the Skrzynia Konta (ownDiscoveries): of the stacks from a trade, only
// what the character still holds stays counted out. What the Warsztat and
// the Szlifiernia make waits in the Przechowalnia and may be sold or taken
// apart from there, so until 0.6.79 it never counted (the author, 9.12.2026:
// „nie powinno tak byc, powinno sie liczyc do Encyklopedii”).
export async function settleDiscoveries(db, player, now) {
  const { row } = player;
  const { materials, parts } = settleCrafting(craftingState(row), now);
  const stored = JSON.parse(row.foreign_stacks ?? '{}');
  const holdings = { items: [...player.items, ...(player.stored ?? [])], potions: JSON.parse(row.potions ?? '{}'), herbs: JSON.parse(row.herbs ?? '{}'), pantry: JSON.parse(row.pantry ?? '{}'), materials, parts, minerals: JSON.parse(row.minerals ?? '{}') };
  const { found, foreign } = ownDiscoveries(holdings, stored, content());
  // The trade pieces used up meanwhile are written down as gone.
  if (Object.keys(stored).some((key) => foreign[key] !== stored[key])) {
    const kept = JSON.stringify(foreign);
    const result = await db.prepare('UPDATE characters SET foreign_stacks = ? WHERE id = ? AND foreign_stacks = ?').bind(kept, row.id, row.foreign_stacks ?? '{}').run();
    if (result.meta.changes === 1) row.foreign_stacks = kept;
  }
  // For the Warownia's Sala trofeów: the creature families known in full
  // now, with the Bractwa module too (3369 E).
  const before = JSON.parse(row.discovered ?? '{}');
  const hall = familyDiscoveries(JSON.parse(row.met ?? '[]'), content());
  const merged = mergeDiscoveries(before, { ...found, ...hall });
  if (!merged) return;
  const discovered = JSON.stringify(merged);
  const result = await db.prepare('UPDATE characters SET discovered = ? WHERE id = ? AND discovered = ?').bind(discovered, row.id, row.discovered ?? '{}').run();
  row.discovered = result.meta.changes === 1 ? discovered : (await db.prepare('SELECT discovered FROM characters WHERE id = ?').bind(row.id).first()).discovered;
}

// The pattern an item taken apart teaches, or null, with where it is used
// ("w Szlifierni"): one the Warsztat does not show yet, with
// Rzemiosło (patternFrom), or one the Szlifiernia does not show yet,
// with the professions (jewelPatternFrom). The character's `learned`
// patterns hold both, as the two make different slots.
export function taughtPattern(item, learned) {
  const id = (craftingOn() && patternFrom(item, learned, content())) || (professionsOn() && jewelPatternFrom(item, learned, content())) || null;
  if (!id) return null;
  const base = content().basesById[id];
  const texts = content().workshop.parts[base.slot] ? content().workshop.texts : content().jewelcrafting.texts;
  return { id, name: base.name, at: say(texts, 'patternAt', 0) };
}

// The character as it is now, with the builds and the orders of the
// Profesje whose time has come started: for an answer after something moved
// the camp's time or a work's (Przewiń, a work called back).
export async function loadSettled(db, userId, now) {
  const player = await loadPlayer(db, userId);
  await settleWorks(db, player, now);
  await settleBuilds(db, player, now);
  return player;
}

// The camp's waiting builds (camp.js in the engine), as the row keeps them.
export const buildQueue = (row) => JSON.parse(row.build_queue ?? '[]');

const path = (id) => `$."${id}"`;

// Gathering herbs, brewing potions, making items, digging, the work of the
// Szlifiernia, fishing, farming and cooking are no fights: the character
// rests meanwhile, as at home.
// So does one meditating in a Kultywacja (cultivation.js).
export const restsDuring = (activity) => !activity || ['herbs', 'potions', 'items', 'minerals', 'jewels', 'fish', 'crops', 'dishes', 'cultivation'].includes(activity.kind);

// A character's buffs in fights (storedBuffs in potions.js): those kept in
// time before 0.1.26 count as the fights of their minutes.
export const buffsOf = (row, now) => storedBuffs(JSON.parse(row.buffs ?? '{}'), now, content());

// The strengthening potions drunk from the bag and the strengthenings of
// events (the blue mushroom's) that still work (potions.js), by kind: the
// fights of explorations they have left, their bonus, the words for it and
// the first potion of the kind for its picture. The fights go when a report
// is claimed, so they stay as they are on an exploration, and one with each
// entry of the Wieże (towers.js, #525). The Ołtarz Systemu's blessing works the
// same way, so it stands among them (the author, 28.12.2026: „powinno wyświetlać się
// tam gdzie buffy i nerfy z mikstur czy zdarzeń”).
function activeBuffs(player, now) {
  const buffs = buffsOf(player.row, now);
  const active = [];
  for (const kind of TIMED_KINDS) {
    // Two strengths of a kind are two lines, the stronger, which works
    // first, above.
    const potions = content().potions.filter((one) => timedKind(one) === kind);
    for (const { fights, bonus } of buffLayers(buffs[kind])) {
      const potion = (potions.find((one) => one.effect[kind] === bonus) ?? potions[0])?.id ?? null;
      active.push({ kind, fights, bonus, label: content().potionUse.buffLabels[kind].replace('{bonus}', Math.round(bonus * 100)), potion });
    }
  }
  const blessing = blessingOf(player.row);
  if (blessing) {
    const { blessings, atWork } = content().buildings.find((building) => building.effect.kind === 'blessing');
    const name = blessing.kind === 'all' ? atWork.all : blessings.find((one) => one.id === blessing.kind)?.name;
    active.push({ kind: 'blessing', fights: blessing.fights, bonus: blessing.bonus, label: atWork.label.replace('{blessing}', name), potion: null });
  }
  return active;
}

// The Zbrojownia's saved gear sets (characters.fortress), null for one not
// saved (421 A).
export const gearSetsOf = (row) => JSON.parse(row.fortress ?? '{}').sets ?? [];

// The ids of the items the Zbrojownia's sets keep, where the Warownia works
// (with FORTRESS off its racks are gone and their items back in the bag).
export const rackedIds = (row) => (fortressOn() ? gearSetIds(gearSetsOf(row)) : new Set());

// The items in the bag: neither worn nor on the Zbrojownia's racks, where
// the items of its sets hang while not worn.
export function bagItems(player) {
  const racked = rackedIds(player.row);
  return player.items.filter((item) => !item.equippedSlot && !racked.has(item.id));
}

// An item on a rack leaves it only through the Zbrojownia: worn with its
// set, or brought down to the bag by a change of the sets. It is not sold,
// given, put away or taken apart from the rack.
export function requireOffRack(player, ...items) {
  const racked = rackedIds(player.row);
  if (items.some((item) => item && !item.equippedSlot && racked.has(item.id))) {
    throw new ApiError(409, 'on_rack', 'Ta rzecz wisi na stojaku w Zbrojowni. Usuń jej zestaw albo zapisz go bez niej.');
  }
}

// The ids of the character's items a gem is being set in now, by the
// character or by its Awatary Systemu (jewelcraft.js: a setting's options
// name its item), or will be: in an order of the queue, or in one that
// ended and waits for its report.
export function itemsInSetting(player) {
  const ids = new Set();
  for (const work of allWorks(player)) {
    if (work.kind !== 'jewels') continue;
    const options = JSON.parse(work.options ?? '{}');
    if (options.set === true && options.item !== undefined) ids.add(options.item);
  }
  return ids;
}

// An item a gem is being set in stays with the character till the setting
// ends: it is not put into the Skrzynia Konta, offered on the Targowisko or
// in a Wymiana, or put on a companion meanwhile (the guild chest takes none
// either, guild-chest.js). Else the setting finds it gone and gives its gem
// back, and the item, back in the bag later with another id, has none (a
// moderator (poz. 265), 4.12.2026: a night's setting of a diamond in boots,
// „nie ma w nich diamentu”). Sold or taken apart it may be: then it is gone
// for good, and the gem comes back as the report says.
export function requireNotInSetting(player, ...items) {
  const setting = itemsInSetting(player);
  if (items.some((item) => item && setting.has(item.id))) {
    throw new ApiError(409, 'setting_under_way', 'W tym przedmiocie trwa oprawianie kamienia. Poczekaj, aż się skończy.');
  }
}

// An item bound to the account (#418, the author 17.12.2026: made in a
// Profession, or worn once by a character or a companion; since #453, the
// author 18.12.2026: „Zmień to gdzie jest przypisanie przedmiotu do postaci
// wszędzie na przypisanie do konta”) never leaves the account: no Wymiana,
// Targowisko or Skrzynia Gildii. It goes through the Skrzynia Konta to the
// account's other characters, and may still be sold to a merchant, taken
// apart, thrown away, kept in the Przechowalnia or given to companions.
// `UNBOUND` is the same test in SQL, for the statements that move an item
// to another account, so one bound between the look and the move stays.
export function requireUnbound(...items) {
  if (items.some((item) => item?.bound)) {
    throw new ApiError(409, 'item_bound', 'Ten przedmiot jest przypisany do konta i nie może go opuścić.');
  }
}
export const UNBOUND = "json_extract(data, '$.bound') IS NULL";

// The statement that puts an item on: in its slot, and bound to the
// account from then on (#418: „przedmiot z wypraw czy innych skrzyń niech
// tak samo przypisuje się do postaci po założeniu”, to the account since
// #453).
export const WEAR_ITEM = "UPDATE items SET slot = ?, data = json_set(data, '$.bound', json('true')) WHERE id = ? AND character_id = ?";

// The bag's places taken: one an item. Herbs take none since 29.11.2026
// (the author: „zioła muszą przestać zajmować miejsce w plecaku”), potions
// none since 15.12.2026 (#337, the author: „nie będą liczone do pojemności
// plecaka - tak jak cała reszta itemów poza przedmiotami ekwipowalnymi”).
export const bagPlaces = (player) => bagItems(player).length;

// The places of the character's bag (bagCapacity in the engine): the
// data's, its Magazyn's and, once it bought it in the Sklep Systemu, the
// Większy Plecak's (1634 A, cosmetics.js). Each change of the bag counts
// them so, the bag's places taken against them (bagPlaces).
export const bagCapacityOf = (player, now) =>
  bagCapacity(campLevels(player.buildings, now, content()), content(), spacePlaces('bag', Boolean(player.bagSpace), content()));

// The places of the Skrzynia Konta for the character (chest.js): as many as
// its bag without the Większy Plecak (the author, 16.11.2026: „Zwiększ
// pojemność skrzyni konta na taką jaka aktualnie ma plecak”), and the
// Większa Skrzynia Konta's where its account bought it (1633 A).
export const chestSlots = (player, now) =>
  bagCapacity(campLevels(player.buildings, now, content()), content(), spacePlaces('chest', Boolean(player.chestSpace), content()));

// How many builds the character's Obóz has at most, the one under way too
// (camp.js): the data's, and the Dłuższa kolejka budowy's once it bought it
// in the Sklep Systemu (cosmetics.js).
export const queueSizeOf = (player) => content().camp.queue + spacePlaces('queue', Boolean(player.queueSpace), content());

// The keys to the gates of the Skraj Wszechświata the character has (edge-keys.js), by the
// levels of its Profesje and its Kultywacja; nothing while it has none.
function keysView(row) {
  const levels = Object.fromEntries(Object.entries(JSON.parse(row.professions ?? '{}')).map(([id, { level }]) => [id, level]));
  const keys = keysOf({ ...levels, cultivation: row.cultivation_level ?? 0 }, content());
  return keys.length > 0 ? { keys: keys.map((key) => keyCard(key, content())) } : {};
}

// The Skrzynia Konta's padlock (843, the author: „miec kłódkę i być
// zablokowana do 20 poziomu postaci”): below the character level of
// balance.account.chestLevel a character puts nothing in and takes nothing
// out (chest.js), and the page shows the level it opens at. Null once open.
export function chestLock(row) {
  const level = content().balance.account.chestLevel;
  return row.level < level ? { level } : null;
}

// What adds a gathered store to the character: gold has its own column, the
// other resources sit in the JSON of `resources`.
export function gainSql(resource, amount) {
  return resource === 'gold'
    ? { sql: 'gold = gold + ?', values: [amount] }
    : { sql: 'resources = json_set(resources, ?, COALESCE(json_extract(resources, ?), 0) + ?)', values: [path(resource), path(resource), amount] };
}

// The same gain on the row as read, so the answer shows it.
function gainRow(row, { resource, amount }) {
  if (resource === 'gold') {
    row.gold += amount;
    return;
  }
  const resources = JSON.parse(row.resources ?? '{}');
  resources[resource] = (resources[resource] ?? 0) + amount;
  row.resources = JSON.stringify(resources);
}

// The writes of a store collected, by "Zbierz" (camp.js: collectProduction)
// or by the Zbieracz Systemu (settleCollector): the resources come only if
// the store still starts where it was seen (`seen`), and then the store
// moves on to `gathered.collectedAt`. Two requests at once compute the same
// new store, so the check is on the store before: the second finds it moved
// and gets nothing. For one db.batch.
export function storeCollection(db, characterId, buildingId, seen, gathered, now) {
  const gain = gainSql(gathered.resource, gathered.amount);
  return [
    db
      .prepare(
        `UPDATE characters SET ${gain.sql}, version = version + 1
         WHERE id = ? AND EXISTS (
           SELECT 1 FROM buildings WHERE character_id = ? AND building_id = ? AND COALESCE(collected_at, ends_at) = ? AND ends_at <= ?
         )`,
      )
      .bind(...gain.values, characterId, characterId, buildingId, seen, now),
    db
      .prepare(
        `UPDATE buildings SET collected_at = ?
         WHERE character_id = ? AND building_id = ? AND COALESCE(collected_at, ends_at) = ? AND ends_at <= ?`,
      )
      .bind(gathered.collectedAt, characterId, buildingId, seen, now),
  ];
}

// The Zbieracz Systemu (camp.js: buyCollector; DECISIONS.md, „Zbieracz
// Systemu”): once the character has him, every production building's store
// gives all it made by now, its whole fills and the whole units of the next
// (collectorTakes in the engine; the author's 753 A), at most about once a
// collector.everySeconds, as "Zbierz" takes a store, all in one batch. So
// production never stands, also while the player is away: what was made
// waits for the next request. `player` shows what came.
// A store another request collected meanwhile gives nothing here: the
// character is read again, and what is left is collected from there.
export async function settleCollector(db, player, now) {
  for (let tries = 0; tries < 3; tries++) {
    const { row } = player;
    if (!row.collector_at) return;
    const every = content().camp.collector.everySeconds * 1000;
    const fills = content().buildings
      .filter((building) => building.effect.kind === 'production')
      .map((building) => {
        const stored = player.buildings[building.id];
        // With the week's share of what the buildings give and the
        // guild's patron's from the Kącina (weeks.js; Mokosz since
        // 20.11.2026).
        // And the Laboratorium's Gospodarka's (guild-lab.js, campShare).
        return { building, stored, gathered: collectorTakes(building, stored, now, row.level, content(), row.collector_at, every, weekFactorFor(row, now, 'camp') * (1 + campShare(player, building))) };
      })
      .filter((fill) => fill.gathered);
    if (fills.length === 0) return;
    const results = await db.batch(fills.flatMap(({ building, stored, gathered }) => storeCollection(db, row.id, building.id, stored.collectedAt ?? stored.endsAt, gathered, now)));
    let missed = false;
    for (const [index, { building, stored, gathered }] of fills.entries()) {
      if (results[2 * index].meta.changes !== 1) {
        missed = true;
        continue;
      }
      gainRow(row, gathered);
      row.version += 1;
      player.buildings[building.id] = { ...stored, collectedAt: gathered.collectedAt };
    }
    if (!missed) return;
    Object.assign(player, await loadPlayer(db, row.user_id));
  }
}

// The Zbieracz Systemu at the Szklarnia of the Warownia (the author,
// 11.12.2026: „Niech Zbieracz Systemu zbiera też zioła ze szklarni”): its
// herbs as they grow, as the stores above (greenhouseCollectorTakes in the
// engine), into the herbs, which take no places in the bag (0.5.51). Saved
// only if the character is as read; otherwise it is read again and what is
// left is collected from there.
async function settleGreenhouseCollector(db, player, now) {
  for (let tries = 0; tries < 3; tries++) {
    const { row } = player;
    if (!row.collector_at || !fortressOn()) return;
    const state = JSON.parse(row.fortress ?? '{}');
    const herbalism = professionState(JSON.parse(row.professions ?? '{}'), content().gathering.profession).level;
    const levels = campLevels(player.buildings, now, content());
    const takes = (store, share) => greenhouseCollectorTakes(levels, store, herbalism, now, row.collector_at, content().camp.collector.everySeconds * 1000, content(), share);
    const taken = takes(state.greenhouse, 1);
    // And the second herb, with the oak's privilege (oak.js).
    const slow = leafOf(row, 'second-herb');
    const second = slow > 0 ? takes(state.greenhouse?.second, slow) : null;
    if (!taken && !second) return;
    const fortress = JSON.stringify({ ...state, greenhouse: { ...state.greenhouse, ...(taken && { since: taken.since }), ...(second && { second: { ...state.greenhouse.second, since: second.since } }) } });
    const herbs = JSON.stringify([taken, second].filter(Boolean).reduce((all, one) => addCounts(all, { [one.herb]: one.count }), JSON.parse(row.herbs ?? '{}')));
    const result = await db
      .prepare('UPDATE characters SET fortress = ?, herbs = ?, version = version + 1 WHERE id = ? AND version = ?')
      .bind(fortress, herbs, row.id, row.version)
      .run();
    if (result.meta.changes === 1) {
      row.fortress = fortress;
      row.herbs = herbs;
      row.version += 1;
      return;
    }
    Object.assign(player, await loadPlayer(db, row.user_id));
  }
}

// The waiting builds whose time has come start, one after another, each as
// if it had started at its own time, as a build started by hand does
// (camp.js: beginBuilding): a production building's store goes to the
// resources then, and the HP rested by then is saved. Each start saves only
// if the character is as seen here; when another request moved first, the
// character is read again and its queue goes on from there. With the
// Zbieracz Systemu the store gives the whole fills made by then as well
// (settleCollector), as he would have collected them.
async function settleBuilds(db, player, now) {
  for (let tries = 0; tries < 10; tries++) {
    const [entry, ...rest] = buildQueue(player.row);
    if (!entry || entry.startsAt > now) return;
    const { row } = player;
    const at = entry.startsAt;
    const building = content().buildingsById[entry.buildingId];
    const producing = building?.effect?.kind === 'production';
    const stored = player.buildings[building?.id];
    // The store goes as the build begins, with that week's share and the
    // guild's patron's if it reigned then (weeks.js: the row brings the
    // latest patron), at the character's level of now.
    const week = weekFactorFor(row, at, 'camp') * (1 + campShare(player, building));
    const gathered = !producing ? null : row.collector_at ? collectWithFills(building, stored, at, row.level, content(), row.collector_at, week) : collect(building, stored, at, row.level, content(), week);
    const resting = restsDuring(player.activity);
    const hp = resting ? currentHp(player, at).hp : null;
    const gain = gathered && gainSql(gathered.resource, gathered.amount);
    const statements = [
      db
        .prepare(
          `UPDATE characters SET build_queue = ?${gain ? `, ${gain.sql}` : ''}${resting ? ', hp = ?, hp_at = ?' : ''}, version = version + 1
           WHERE id = ? AND version = ?`,
        )
        .bind(
          JSON.stringify(rest),
          ...(gain ? gain.values : []),
          ...(resting ? [hp, at] : []),
          row.id,
          row.version,
        ),
    ];
    // A build of a building the game no longer has only leaves the queue.
    // One that starts keeps the cost it was paid in the queue, for
    // "Przerwij budowę" (camp.js).
    if (building) {
      statements.push(
        db
          .prepare(
            `INSERT INTO buildings (character_id, building_id, level, started_at, ends_at, collected_at, cost)
             SELECT ?, ?, ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ?)
             ON CONFLICT (character_id, building_id) DO UPDATE
               SET level = excluded.level, started_at = excluded.started_at, ends_at = excluded.ends_at, collected_at = excluded.collected_at, cost = excluded.cost`,
          )
          .bind(row.id, building.id, entry.level, at, entry.endsAt, producing ? entry.endsAt : null, entry.cost ? JSON.stringify(entry.cost) : null, row.id, row.version + 1),
      );
    }
    // The batch holds only while the character is as read (atomic.js), so
    // the building starts only with its queue moved by this request.
    let moved = null;
    try {
      [, moved] = await db.batch([sameVersion(db, row), ...statements]);
    } catch (error) {
      if (!raced(error)) throw error;
    }
    if (moved?.meta.changes !== 1) {
      Object.assign(player, await loadPlayer(db, row.user_id));
      continue;
    }
    row.build_queue = JSON.stringify(rest);
    row.version += 1;
    if (gathered) gainRow(row, gathered);
    if (resting) Object.assign(row, { hp, hp_at: at });
    if (building) {
      player.buildings[building.id] = { level: entry.level, startedAt: at, endsAt: entry.endsAt, collectedAt: producing ? entry.endsAt : null, ...(entry.cost && { cost: entry.cost }) };
    }
  }
}

// The Punkty Czasu that came with time since time_points_at join the stored
// ones (gainedTimePoints), and `row` shows them. The version stays: a change
// sent at the same moment still saves, and the condition on time_points_at
// adds each point once.
async function settleTimePoints(db, row, now) {
  const { points, since } = gainedTimePoints(row.time_points_at, now, content());
  if (points === 0) return;
  const result = await db
    .prepare('UPDATE characters SET time_points = time_points + ?, time_points_at = ? WHERE id = ? AND time_points_at = ?')
    .bind(points, since, row.id, row.time_points_at)
    .run();
  if (result.meta.changes === 1) Object.assign(row, { time_points: row.time_points + points, time_points_at: since });
  else Object.assign(row, await db.prepare('SELECT time_points, time_points_at FROM characters WHERE id = ?').bind(row.id).first());
}

// The Stół rozbiórki's orders done by now leave the queue for their parts,
// so whatever reads the parts sees them: the Osada's orders, the Targowisko,
// the Wymiana (the code review: they waited for the next action at the
// table). Their work counts now (countedAtEnd; the author: „zrób też tak
// zeby zadania rozbiórki przedmiotów liczyły się po zakończonej rozbiórce
// bo inaczej bedzie mozna anulować rozbiórkę a zadanie zaliczone”): for the
// narrator's quests of the periods of now, and for the Próby Gildii of the
// guild the character is in now and of this week, a trial taken by the
// time the order was made, as an exploration's counts from its start. All
// in one write that holds only while the parts, the queue and the quests
// are as read, so two requests settling at once count an order once; the
// version moves on with it, so a change read before cannot put the order
// back. With nothing to count (orders made before work counted at the end)
// the version stays, as nothing the player did changed, and the result is
// the same whoever settles it. When another request moved first, the
// character is read again and its queue settled from there.
export async function settleTable(db, player, now) {
  for (let tries = 0; tries < 10; tries++) {
    const { row } = player;
    const state = craftingState(row);
    if (!state.queue.some((order) => order.endsAt <= now)) return;
    const { parts, queue, done } = settleCrafting(state, now);
    const work = countedAtEnd(done);
    const next = { parts: JSON.stringify(parts), crafting: JSON.stringify(queue) };
    if (work.length === 0) {
      const result = await db
        .prepare('UPDATE characters SET parts = ?, crafting = ? WHERE id = ? AND parts IS ? AND crafting IS ?')
        .bind(next.parts, next.crafting, row.id, row.parts, row.crafting)
        .run();
      if (result.meta.changes === 1) {
        Object.assign(row, next);
        return;
      }
    } else {
      const pieces = (kind) => work.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.pieces, 0);
      const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { processed: pieces('process'), salvaged: pieces('salvage') }));
      const gains = (one) => (one.kind === 'process' ? { processed: one.pieces } : { salvaged: one.pieces });
      try {
        await db.batch([
          assertion(db, 'EXISTS (SELECT 1 FROM characters WHERE id = ? AND parts IS ? AND crafting IS ? AND quests IS ?)', [row.id, row.parts, row.crafting, row.quests]),
          db.prepare('UPDATE characters SET parts = ?, crafting = ?, quests = ?, version = version + 1 WHERE id = ?').bind(next.parts, next.crafting, quests, row.id),
          ...work.flatMap((one) => trialProgress(db, row.id, gains(one), now, takenBefore(one.orderedAt))),
          // The items taken apart, counted among the character's feats.
          ...featGains(db, row.id, { salvaged: pieces('salvage') }),
        ]);
        Object.assign(row, { ...next, quests, version: row.version + 1 });
        return;
      } catch (error) {
        if (!raced(error)) throw error;
      }
    }
    Object.assign(player, await loadPlayer(db, row.user_id));
  }
  throw characterChanged();
}

// The Osada opened below its level by "Testuj Osadę" (settlement.js).
const settlementTest = (row) => settlementOn() && JSON.parse(row.settlement ?? '{}').test === true;

// Whether the character has the Osada: where the deployment has it on, from
// its level, or opened by "Testuj Osadę".
export const settlementOpen = (row) =>
  settlementOn() && Boolean(content().settlement) && (row.level >= content().unlocksById.settlement.level || settlementTest(row));

// Whether one place of its board is open for the character (its id in
// data/settlement.json): from the level of the place's module, or as long as
// it has been open to it (placeUnlocked in the engine, kept.js); "Testuj
// Osadę" opens them all. Whatever means one place (the market, the board, the
// Karczma's Kwatery) asks this, and settlementOpen only what means the Osada
// itself.
export const placeOpen = (row, placeId) => settlementOpen(row) && (settlementTest(row) || placeUnlocked(placeId, rowLevels(row), content()));

// The Ołtarz Systemu's blessing an exploration sets out with: the one of the
// day with fights left (fortress.js), where the Warownia is on.
export function blessingOf(row) {
  const { blessing } = JSON.parse(row.fortress ?? '{}');
  return fortressOn() && blessing?.left > 0 ? { day: blessing.day, kind: blessing.kind, bonus: blessing.bonus, fights: blessing.left } : null;
}

// The Warownia's state after an exploration's report: the fights its
// blessing worked in come off the day's, while it is still the one it set
// out with; null when nothing changes.
export function blessingAfter(row, taken, used) {
  if (!taken || used <= 0) return null;
  const state = JSON.parse(row.fortress ?? '{}');
  if (state.blessing?.day !== taken.day || state.blessing.kind !== taken.kind) return null;
  return JSON.stringify({ ...state, blessing: { ...state.blessing, left: Math.max(0, state.blessing.left - used) } });
}

// The bonus to the damage dealt to each of the creatures `ids`: the
// Warownia's Sala trofeów (fortress.js), against the families known in the
// Bestiariusz, by how much of each is, with the Bractwa module too (3369 E: its trophies are
// for the Encyklopedia only). Up to
// #295 the Encyklopedia's trophies of the creatures' materials added
// theirs (1758 A: none since).
export function trophiesFor(player, now, ids) {
  const discovered = JSON.parse(player.row.discovered ?? '{}');
  const shares = familyHallShares(JSON.parse(player.row.met ?? '[]'), keptFamilies(discovered), content());
  return trophyHallBonuses(campLevels(player.buildings, now, content()), shares, content(), ids);
}

// The trophies the character wins of the creatures it beat (#343, 1870 A;
// `beaten` as trophyDrops takes them, none of a lost or forfeited run), by
// the drawing seeded with `seed`: the creatures, the report's line (null
// for none) and the record's update, one bind however many fell (D1 takes
// up to 100 binds a statement). They join the record as it is when the
// statement runs, so nothing written meanwhile is undone. `house`: what the
// same batch writes for the Wystrój of the character's Chata, which each of
// them raises (house.js).
export function trophiesWon(row, beaten, seed) {
  const discovered = JSON.parse(row.discovered ?? '{}');
  const lucky = trophyDrops(beaten, discovered, createRng(`${seed}:trophies`), content());
  // And with Pewne trofeum (oak.js) one that has been long in coming.
  const most = leafOf(row, 'sure-trophy');
  const sure = most > 0 ? trophiesAtCount(beaten, discovered, lucky, most, content()) : { won: [], counts: {} };
  const won = [...lucky, ...sure.won];
  const record = { ...sure.counts, ...trophyDiscoveries(won, content()) };
  return {
    won,
    line: trophiesWonLine(won, content()),
    sql: Object.keys(record).length > 0 ? ", discovered = json_patch(COALESCE(discovered, '{}'), ?)" : '',
    binds: Object.keys(record).length > 0 ? [JSON.stringify(record)] : [],
    house: (db, now) => (won.length > 0 && houseOn() ? [houseRecount(db, row.id, now)] : []),
  };
}

// A camp building of the Osada's (the Kwatery, `settlement` in
// buildings.json) stands once the character has the Karczma, whose people it
// houses, and one of the Warownia's (`fortress`) once the camp has turned
// into one, where the Warownia is on (fortress.js); without `stored` and
// `now`, never. The others always. (The Obóz's own `fortress` is its
// transformation, not this mark.)
export const buildingOpen = (building, row, stored = null, now = 0) =>
  (!building.settlement || placeOpen(row, 'tavern')) && (building.fortress !== true || (fortressOn() && Boolean(stored) && fortressStands(stored, now, content())));

// What the character holds of the goods the Osada's orders ask for, by the
// column each kind is kept in, the parts of the Stół rozbiórki's orders
// done by `now` among them, and how many of the Warsztat's items and of the
// jeweler's jewels (#459) there are in the bag by pattern (`crafted`, `jewels`),
// but for its favourites, which no order takes (favorites.js).
export function settlementGoods(row, items, now) {
  const stocks = Object.fromEntries(['herbs', 'potions', 'materials', 'resources', 'pantry', 'minerals'].map((column) => [column, JSON.parse(row[column] ?? '{}')]));
  stocks.parts = settleCrafting(craftingState(row), now).parts;
  const favorites = favoriteIds(row);
  const crafted = {};
  const jewels = {};
  for (const item of bagItems({ row, items })) {
    if (favorites.has(item.id)) continue;
    if (item.crafted) crafted[item.base] = (crafted[item.base] ?? 0) + 1;
    if (item.jewel) jewels[item.base] = (jewels[item.base] ?? 0) + 1;
  }
  return { ...stocks, crafted, jewels };
}

// The character as an order of the Osada and a companion's gift see it: what
// it knows, with the creatures it met and the patterns it learned.
export const knowingCharacter = (row) => ({ ...engineCharacter(row), met: JSON.parse(row.met ?? '[]'), patterns: JSON.parse(row.patterns ?? '[]') });

// What the day's order may ask for, as much as the character holds of it
// (drawDaily: it asks for what there is plenty of).
const plentyOf = (row) => Object.fromEntries(['materials', 'parts', 'resources'].map((column) => [column, JSON.parse(row[column] ?? '{}')]));

// The Osada's board at `now` for the character as it is: the stored one
// (settlement.js) with the orders whose time has come. Settled in Polish
// whatever the request's language: an order keeps the sentence of the one
// who posts it as it was drawn, and one not among the data's sentences is
// rewritten (freshStory in the engine), so a board settled in English would
// rewrite every sentence at each change of the language. The page gets it
// in its own language (orderView in settlement.js).
export function settlementBoard(row, stored, now) {
  return settleBoard(stored.board, { character: knowingCharacter(row), reputation: perksBy(stored), seed: `${row.id}:settlement`, oak: boardOak(row), stocks: plentyOf(row) }, now, contentIn('pl'));
}

// Whose board it is, as the engine draws its orders: for the character as it
// is, from its seed. Drawn in Polish, as the board is settled (settlementBoard).
const boardOwner = (row, stored) => ({ character: knowingCharacter(row), reputation: perksBy(stored), seed: `${row.id}:settlement`, oak: boardOak(row) });

// The board with one order drawn anew by its die (rerollOrder in the
// engine). Null when that order cannot be drawn anew.
export const settlementReroll = (row, stored, board, orderId, now) => rerollOrder(board, orderId, boardOwner(row, stored), now, contentIn('pl'));

// The orders each order of the board's slots may be exchanged for, with the
// oak's Zlecenia po Twojemu, by its id (orderSwaps in the engine), and the board
// with one exchanged (swapOrder), null when it cannot be.
export function settlementSwaps(row, stored, board) {
  const owner = boardOwner(row, stored);
  if (!owner.oak.swaps) return {};
  return Object.fromEntries(board.slots.flatMap(({ order }) => (order ? [[order.id, orderSwaps(order, owner, contentIn('pl'))]] : [])));
}
export const settlementSwap = (row, stored, board, orderId, choice) => swapOrder(board, orderId, choice, boardOwner(row, stored), contentIn('pl'));

// Whether a choice of quality waits for an item the character has on or in its
// bag, or one of its companions wears.
const qualityWaiting = (stored, items) =>
  hermitQualityOn() && Boolean(stored.quality) && [...items, ...(Array.isArray(stored.companions) ? stored.companions : []).flatMap(({ gear }) => gear ?? [])].some((item) => choiceOfQuality(item, stored.quality, content()));

// Whether an order on the board, the week's included, can be delivered
// now, something waits at the Targowisko, a brotherhood's reward for a
// new standing (593 A and B), an acorn of the oak to spend, or a wanted
// poster's bounty waits: the dot on the Osada tab. The bag stays
// at hand while the character is away, so every order counts then too.
// With the Bractwa module the brotherhoods' rewards wait on the Teren Bractw,
// where the standings are then (gladeWaiting).
function settlementWaiting(row, items, now, parcels = 0) {
  if (!settlementOpen(row)) return false;
  if (parcels > 0 && placeOpen(row, 'market')) return true;
  const stored = osadaOf(row);
  // An item of the Pustelnik's Komora Czasu with its time up (#548), or a
  // quality he drew that waits for the player's choice (hermit-quality.js).
  if (chamberReady(stored.chamber, now) && placeOpen(row, 'hermitage')) return true;
  if (qualityWaiting(stored, items) && placeOpen(row, 'hermitage')) return true;
  if (!brotherhoodsOn() && (standingWaiting(row) || giftsLeft(row) || acornWaits(row, stored))) return true;
  if (!placeOpen(row, 'board')) return false;
  // A wanted poster's bounty waits at the sołtys's (wanted.js).
  if (stored.wanted?.taken?.beaten) return true;
  const board = settlementBoard(row, stored, now);
  const goods = settlementGoods(row, items, now);
  const apart = [board.daily, board.weekly, board.weeklyMore].map((period) => (period && !period.done ? period.order : null));
  return [...board.slots.map((slot) => slot.order), ...apart].some((order) => order && orderStocked(order, goods, content()));
}

// Today's rumor of an elite or a champion: the one the Karczma or the
// beggar's song told, or with the oak's Ślad elity (oak.js) the day's own,
// told by nobody (`song`, so the Karczma still tells it over a mug).
export function rumorOf(row, stored, now) {
  const told = rumorToday(stored.rumor, now, content());
  if (told || leafOf(row, 'elite-mark') === 0 || !settlementOpen(row)) return told;
  const drawn = drawRumor({ character: engineCharacter(row), seed: `${row.id}:settlement` }, now, content());
  return drawn && { ...drawn, song: true };
}

// What the page tells of the oak's privileges (oakView), with that place.
const withMark = (oak, row, now) => oak && { ...oak, mark: eliteMark(row, now) };

// The place on the map with the oak's Ślad elity, while an exploration there
// still meets the elite and the champion more often today; null otherwise.
function eliteMark(row, now) {
  if (leafOf(row, 'elite-mark') === 0) return null;
  const rumor = rumorOf(row, JSON.parse(row.settlement ?? '{}'), now);
  return rumor && !rumor.used ? rumor.areaId : null;
}

// Whether a brotherhood's reward for a new standing (593 A and B) waits with
// the resident who speaks for it, once that resident's place is open: part of
// the Osada tab's dot, or of the Teren Bractw's with the Bractwa module.
function standingWaiting(row) {
  const stored = osadaOf(row);
  const rewarded = stored.rewarded ?? {};
  const points = pointsWith(stored);
  const away = strangersTo(row);
  return content().settlement.brotherhoods.some((one) => !away.includes(one.resident) && standingRewardsDue(one.id, points[one.id] ?? 0, rewarded[one.id] ?? 0, content()));
}

// The residents of the Osada whose places are still closed to the character.
export const strangersTo = (row) =>
  content().settlement.places.filter((place) => place.opens && place.resident && !placeOpen(row, place.id)).map((place) => place.resident);

// Whether something waits on the brotherhoods' glade (the Bractwa module,
// brotherhood-place.js), for the Teren Bractw's square on the Świat: the
// first visit, a brotherhood's reward for a new standing, whatever its people
// wait with (waitsFrom, reckoned when the place was last kept), or an old
// feast not kept yet, once the house has the food for its table (`feastFood`).
function gladeWaiting({ row, glade }, now) {
  if (!settlementOpen(row) || !content().brotherhoodPlace) return false;
  if (!glade || standingWaiting(row) || giftsWaiting(row)) return true;
  if (glade.waits !== null && glade.waits <= now) return true;
  const day = questPeriod('daily', now, content()).key;
  return Boolean(glade.feastFood) && feastNear({ feasts: JSON.parse(glade.feasts ?? '{}') }, day, content())?.in === 0;
}

// What a period's quests are drawn from: the character as it is, whether its
// Stół rozbiórki stands, which professions it has (Rzemiosło where it
// works and from its own level, and each profession open at its level, as
// Górnictwo and Jubilerstwo from 25), whether its Osada is open, the
// activities it has and how many times it can still do each
// (activitiesLeft), its id for the seed and the moment it came, for its
// first week (quests.js).
export function questContext(player, now) {
  const hasProfessions = professionsOn() && isUnlocked('professions', player.row.level, content());
  const crafting = content().professionsById[content().workshop.profession];
  return {
    // With whether its Rdzeń is open: only then may a quest bring Odłamki
    // Rdzenia (#458).
    character: { ...engineCharacter(player.row), ...(labyrinthOn() && coreOf(player.row).open && { coreOpen: true }) },
    hasTable: craftTable(campLevels(player.buildings, now, content()), content()).pace > 0,
    hasProfessions,
    hasCrafting: hasProfessions && craftingOn() && professionOpen(crafting, player.row.level, content()),
    openProfessions: hasProfessions ? content().professions.filter((profession) => professionOpen(profession, player.row.level, content())).map((profession) => profession.id) : [],
    hasSettlement: placeOpen(player.row, 'board'),
    // How many orders the Osada's board can still give before each period
    // ends: no quest asks for more (quests.js, questOptions); and how many
    // wait on it now: a day's quest is drawn only for those.
    ...(placeOpen(player.row, 'board') && { ordersLeft: ordersLeft(player.row, now), ordersReady: ordersReady(JSON.parse(player.row.settlement ?? '{}').board, now, content(), boardOak(player.row)) }),
    ...activitiesLeft(player, now),
    seed: player.row.id,
    createdAt: player.row.created_at,
  };
}

/** @returns {Record<string, number>} */
function ordersLeft(row, now) {
  const { board } = JSON.parse(row.settlement ?? '{}');
  return Object.fromEntries(QUEST_PERIODS.map((periodId) => [periodId, ordersBefore(board, questPeriod(periodId, now, content()).endsAt, now, content(), boardOak(row))]));
}

// The activities of the quests' activity kinds (`activity` in quests.json)
// the character has now, and how many times it can still do each before
// each period ends (`left`, by activity and period; questOptions in
// quests.js draws no quest asking for more, as with the Osada's orders):
// the Szybkie and Błyskawiczne polowania, those left and those that come
// back meanwhile, the Postrach Krainy's attacks and the Kultywacja (their
// levels are for the drawing to check), the Kowadło's upgrades once it
// stands (no limit); with the Osada the day's wanted posters whose target
// still stands, the Arena's duels where it is on (from its level, which the
// drawing checks too) and the matches of cards for a stake, at the tables
// of Szczęsny and the residents, and on the Arena from its level, where
// Talia Systemu is on, and the Labirynt Systemu's fights (`labyrinth`) and
// levels (`labyrinth-levels`, the limit of its kind of levels) where it is
// on (from its level, which the drawing checks): what its day still holds
// (labyrinthLeft), none once it is over. Each day after today brings a
// whole day's worth. The matches with other players for a stake count too,
// but have no limit to give here: they need a player at the other side.
function activitiesLeft(player, now) {
  const { row } = player;
  const today = questPeriod('daily', now, content());
  const ends = Object.fromEntries(QUEST_PERIODS.map((periodId) => [periodId, questPeriod(periodId, now, content()).endsAt]));
  // Whole days after today, the change of the clocks rounded off.
  const later = (periodId) => Math.max(0, Math.round((ends[periodId] - today.endsAt) / (24 * 3600000)));
  const byPeriod = (left, perDay) => Object.fromEntries(QUEST_PERIODS.map((periodId) => [periodId, left + perDay * later(periodId)]));
  const activities = ['quick-hunts', 'world-boss', 'cultivation'];
  const left = {
    // The Postrach's attacks of the days after today; today's may be used.
    'world-boss': byPeriod(0, content().worldBosses.attacksPerDay),
    'quick-hunts': Object.fromEntries(QUEST_PERIODS.map((periodId) => [periodId, huntsBefore(row, 'quick', now, ends[periodId]) + huntsBefore(row, 'flash', now, ends[periodId])])),
  };
  // The Kowadło's upgrades once it stands in the Obóz.
  if (campLevels(player.buildings, now, content()).anvil > 0) activities.push('anvil');
  if (!settlementOpen(row)) return { activities, left };
  const wanted = placeOpen(row, 'board') ? wantedLeft(row, now) : null;
  if (wanted) {
    activities.push('wanted');
    left.wanted = byPeriod(wanted.left, wanted.perDay);
  }
  const arena = arenaOn() && placeOpen(row, 'arena') ? arenaRules(content()) : null;
  if (arena) {
    activities.push('arena');
    left.arena = byPeriod(fightsLeft(player.arenaDay, now, content()), arena.fightsPerDay);
  }
  if (cardsHere() && placeOpen(row, 'casino')) {
    activities.push('cards');
    const { perDay } = content().cards.stakes;
    const staked = Math.max(0, perDay - cardGameOf(row, casinoDay(now, content()).key).staked);
    const onArena = cardArenaHere() && placeOpen(row, 'arena') && rowUnlocked('arena', row);
    const arenaPerDay = onArena ? cardArenaRules(content()).matchesPerDay : 0;
    left.cards = byPeriod(staked + (onArena ? cardMatchesLeft(player.cardArenaDay, now, content()) : 0), perDay + arenaPerDay);
  }
  if (labyrinthOn() && content().labyrinth && placeOpen(row, 'trial-hall')) {
    activities.push('labyrinth');
    const today = labyrinthLeft(labyrinthToday(row, now), content());
    const day = labyrinthLeft(null, content());
    left.labyrinth = byPeriod(today.fights, day.fights);
    left['labyrinth-levels'] = byPeriod(today.levels, day.levels);
  }
  return { activities, left };
}

// The character's Labirynt of today as kept in its row, or null before its
// first room (storedState in labyrinth.js).
function labyrinthToday(row, now) {
  let stored;
  try {
    stored = JSON.parse(row.labyrinth ?? 'null');
  } catch {
    return null;
  }
  return stored?.day === labyrinthDay(now, content()) ? stored : null;
}

// How many Szybkie (`kind` "quick") or Błyskawiczne ("flash") polowania the
// character can still go on before `endsAt`: those left now and, once all
// are used, all of them again every refillHours (huntsLeft).
function huntsBefore(row, kind, now, endsAt) {
  const { refillHours } = content().balance[kind === 'flash' ? 'flashHunt' : 'quickHunt'];
  const count = huntsCount(row, kind);
  const { left, backAt } = huntsLeft(row, kind, now);
  const from = backAt ?? now;
  const refills = from < endsAt ? Math.floor((endsAt - from) / (refillHours * 3600000)) + (backAt === null ? 0 : 1) : 0;
  return left + count * refills;
}

// The statement that moves the character's quests by `work`
// (addQuestProgress) for an activity whose batch writes nothing else of
// the character (the Arena's duels, the matches of cards), only over the
// quests as read, with the version moved as other work's claims do; none
// when no quest moves. With `when` ({ sql, binds }) only where it holds, as
// featGains.
export function questStatements(db, player, now, work, when = null) {
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), work));
  if (quests === player.row.quests) return [];
  return [
    db
      .prepare(`UPDATE characters SET quests = CASE WHEN quests = ? THEN ? ELSE quests END, version = version + 1 WHERE id = ?${when ? ` AND ${when.sql}` : ''}`)
      .bind(player.row.quests, quests, player.row.id, ...(when?.binds ?? [])),
  ];
}

// The quests of both periods at `now`.
export const questsNow = (player, now) => currentQuests(JSON.parse(player.row.quests ?? '{}'), questContext(player, now), now, content());

// A new day or week draws its quests and saves them at once, so they stay
// the same however the character changes that day; so are the lost quests
// drawn anew in their place (quests.js). As with the Punkty Czasu, the
// version stays, and only the first of two requests at once saves them.
export async function settleQuests(db, player, now) {
  const { row } = player;
  const stored = JSON.parse(row.quests ?? '{}');
  const settled = questsNow(player, now);
  if (!questsStale(stored, now, content()) && JSON.stringify(settled) === JSON.stringify(stored)) return;
  const quests = JSON.stringify(settled);
  const result = await db.prepare('UPDATE characters SET quests = ? WHERE id = ? AND quests = ?').bind(quests, row.id, row.quests).run();
  row.quests = result.meta.changes === 1 ? quests : (await db.prepare('SELECT quests FROM characters WHERE id = ?').bind(row.id).first()).quests;
}

// For changes that need the character at home.
export async function requireIdlePlayer(context) {
  const found = await requirePlayer(context);
  requireIdle(found.player, context.now);
  return found;
}

// The character at home, with no exploration or work of a profession going
// on: its bag and its equipment wait for its return.
export function requireIdle(player, now) {
  const activity = player.activity;
  if (!activity) return;
  // A Kultywacja says so in its own words (cultivation.js).
  if (activity.kind === 'cultivation') throw cultivationBusy(activity.ends_at <= now);
  // A profession's work says so in its own words.
  const texts = { herbs: content().professionTexts, potions: content().brewing?.texts, items: content().workshop?.texts, minerals: content().mining?.texts, jewels: content().jewelcrafting?.texts, fish: content().fishing?.texts, crops: content().farming?.texts, dishes: content().cooking?.texts }[activity.kind];
  throw activity.ends_at <= now
    ? new ApiError(409, 'claim_first', texts ? texts.claimFirst[0] : 'Wyprawa się skończyła. Najpierw odbierz raport.')
    : new ApiError(409, 'busy', texts ? texts.busy[0] : 'Postać jest na wyprawie. Poczekaj na jej koniec.');
}

// While the character is away, its bag stays at hand (the author: "Niech
// system pozwala na Wymianę i różne działania na przedmiotach w czasie
// zbierania ziół itp."). What it wears waits only for the return from an
// exploration, whose report is made with it; at a profession's work the
// equipment is at hand too (the author: "W trakcie wykonywania Profesji..
// w sumie powinniśmy być w stanie zarządzać Ekwipunkiem? Czemu to miałoby
// przeszkadzać w gruncie rzeczy?"), as nothing of the work depends on it.
export function requireUnworn(player, item, now) {
  if (item?.equippedSlot) requireNotExploring(player, now);
}

// On an exploration also what its fights are counted with waits: the
// equipment, the stat points, the skills and the evolution, since the report
// is made with them when it is claimed (hunts.js). The work of a profession
// needs none of it.
export function requireNotExploring(player, now) {
  if (player.activity?.kind === 'hunt') requireIdle(player, now);
}

// The character for a change of its stat points, skills or evolution (above).
export async function requireBuildPlayer(context) {
  const found = await requirePlayer(context);
  requireNotExploring(found.player, context.now);
  return found;
}

// Who does a work, as the code passes it on: the character (false), its
// Awatar Systemu (true) or its second Awatar (2, 1066). The tables their
// works sit in, their texts, the mark their reports carry and their work.
export const workTable = (avatar) => (avatar === 2 ? 'avatar2_activities' : avatar ? 'avatar_activities' : 'activities');
export const avatarTexts = (avatar) => (avatar === 2 ? content().avatar.second.texts : content().avatar.texts);
export const avatarMark = (avatar) => (avatar === 2 ? { avatar: 2 } : avatar ? { avatar: true } : {});
export const avatarWorkOf = (player, avatar) => (avatar === 2 ? player.avatar2Activity : player.avatarActivity);
// The Awatar a request names: `avatar: true` the first, `avatar: 2` the
// second, anything else none.
export const avatarAsked = (body) => (body?.avatar === 2 ? 2 : body?.avatar === true);

// Who does a profession's work: the character at home, or with `avatar` in
// the request its Awatar Systemu (true) or its second Awatar (2), bought and
// free (avatar.js), while the character may be away or at work itself.
// The same for a Kultywacja (cultivation.js): an Awatar meditating is busy
// for a work too, as it is one slot (the author, 26.11.2026: „żeby użycie
// go zajmowało też slot tego z Profesji”), and says so in its own words.
//
// With `queue` (every work of a profession, and a Kultywacja) a worker busy
// with one of them takes the next as an order of its queue (work-orders.js)
// when the request asks for it: `queue` in the body is the order's mark, a
// word the page makes anew for each order. The mark stays with the order, so
// a request sent twice adds it once. The answer has `queued`, whether the
// work waits in the queue, and `mark`.
export async function requireWorker(context, body, { queue = false } = {}) {
  const avatar = avatarAsked(body);
  const found = await requirePlayer(context);
  const { row } = found.player;
  if (avatar && (avatar === 2 ? !row.avatar2_at : !row.avatar_at)) throw new ApiError(409, 'no_avatar', avatar === 2 ? 'Nie masz jeszcze drugiego Awatara Systemu.' : 'Nie masz jeszcze Awatara Systemu.');
  const mark = queue && typeof body.queue === 'string' && /^[\w-]{8,64}$/.test(body.queue) ? body.queue : null;
  if (mark) {
    const { done, waiting } = ordersOf(found.player, avatar);
    const running = workBy(found.player, avatar);
    if ([...done, running, ...waiting].some((work) => work && JSON.parse(work.options ?? '{}').mark === mark)) throw new ApiError(409, 'already_added', 'To zlecenie jest już w kolejce.');
    if (isWork(running) || (!running && waiting.length > 0)) return { ...found, avatar, queued: true, mark };
  }
  if (!avatar) {
    requireIdle(found.player, context.now);
    return { ...found, avatar, queued: false, mark };
  }
  const work = avatarWorkOf(found.player, avatar);
  if (work) {
    const texts = avatarTexts(avatar);
    const [ended, going] = work.kind === 'cultivation' ? [texts.meditated, texts.meditating] : [texts.claimFirst, texts.busy];
    throw work.ends_at <= context.now ? new ApiError(409, 'claim_first', ended[0]) : new ApiError(409, 'busy', going[0]);
  }
  return { ...found, avatar, queued: false, mark };
}

// The work of the character or, with `avatar`, of its Awatar Systemu (true)
// or second Awatar (2): the table it sits in, the activity, the condition
// that finds its row (`same`, over the character's id and its start) and the
// key of its report. While the ended orders of a queue are collected
// (work-queue.js), the one collected now is `player.order`.
export function workOf(player, avatar) {
  const { order } = player;
  const activity = order ?? (avatar ? avatarWorkOf(player, avatar) : player.activity);
  const own = avatar === 2 ? ':avatar2' : avatar ? ':avatar' : '';
  // An order of the queue begins to the millisecond the one before it ends,
  // so one skipped by as many minutes as that one lasted has its very start:
  // its seed tells the two apart.
  const queued = JSON.parse(activity.options ?? '{}').queued ? `:${activity.seed.slice(0, 16)}` : '';
  return {
    table: order ? 'work_orders' : workTable(avatar),
    // An ended order is told from another worker's by its own row.
    same: `character_id = ? AND started_at = ?${order ? ` AND id = ${Number(order.id)}` : ''}`,
    activity,
    key: `${player.row.id}${own}:${activity.started_at}${queued}`,
  };
}

// The place a character opened early in the Sala prób (trial-hall.js;
// the author's 620 B), or null.
export function earlyAreaOf(row) {
  try {
    return JSON.parse(row.trial_hall ?? '{}').early ?? null;
  } catch {
    return null;
  }
}

// The character's Rdzeń (src/server/core.js; 858–865): whether it is
// open, the Odłamki, the gem set in it and the Artefakty absorbed, each a
// kind the game knows (a row from before a change of the data does
// nothing), each with its place in its rarity's range (withRoll: one
// absorbed before the ranges takes it from its id, 16.12.2026).
export function coreOf(row) {
  let stored;
  try {
    stored = JSON.parse(row.core ?? '{}');
  } catch {
    stored = {};
  }
  return {
    open: stored.open === true,
    shards: Number.isSafeInteger(stored.shards) && stored.shards > 0 ? stored.shards : 0,
    gem: typeof stored.gem === 'string' ? stored.gem : null,
    absorbed: (Array.isArray(stored.absorbed) ? stored.absorbed : []).filter((artifact) => knownArtifact(artifact, content())).map(withRoll),
    // A gem waiting for the character's return (settlePendingGems), kept
    // by every write of the Rdzeń made from this; in no fight before then.
    ...(typeof stored.pendingGem === 'string' && { pendingGem: stored.pendingGem }),
  };
}

// How the character of a row looks wherever its portrait or figure shows,
// to the player and to others: the outfit it wears (skórka) and its look of
// evolution (`form`: its class's or an earlier form's id, in the Sklep
// Systemu's Skórki), at most one of them, or neither (wornLook in the
// engine's cosmetics.js).
export const lookOfRow = (row) => wornLook(JSON.parse(row.cosmetics ?? '{}'), { classId: row.class_id, evolution: row.evolution ?? null }, content());

export function engineCharacter(row) {
  const { points, more, byClass, advised } = pointsOf(row);
  const { outfit, form } = row.cosmetics ? lookOfRow(row) : { outfit: null, form: null };
  // The Rdzeń's Artefakty and its gem work in the character's fights and
  // stats (core.js in the engine), where the Labirynt is on.
  const core = labyrinthOn() ? coreOf(row) : null;
  const kept = keptLevel(row);
  const character = {
    classId: row.class_id,
    level: row.level,
    xp: row.xp,
    classLevel: row.class_level,
    classXp: row.class_xp,
    points,
    // Free stat points an event gave beyond those of the levels, and those
    // the change of the rule left missing (stat-points.js).
    bonusPoints: (row.bonus_points ?? 0) + (more ?? 0),
    position: row.position,
    appearance: row.appearance,
    skin: row.skin ?? content().defaultSkin,
    // The skills learned and their levels (skills.js).
    skills: JSON.parse(row.skills ?? '{}'),
    // The evolution taken at class level 50 (evolutions.js), or null.
    evolution: row.evolution ?? null,
    // The professions' levels and XP (professions.js).
    professions: JSON.parse(row.professions ?? '{}'),
    // The level it had when some of the openings went up (kept.js).
    ...(kept !== null && { kept }),
    // The Sklep Systemu's skórka worn (cosmetics.js), for the fights' busts,
    // or the look of evolution worn there (its class's or an earlier form's).
    ...(outfit && { outfit }),
    ...(form && { form }),
    ...(core && core.absorbed.length > 0 && { core: { absorbed: core.absorbed, gem: core.gem } }),
  };
  // In the simplified mode (1692 B; Ustawienia) its free points go out by
  // the class's path as soon as it has them, as "Rozdaj według klasy" would
  // spread them, in every fight and on every screen: kept with the
  // character only when the mode is switched (setSimpleMode).
  // The report's lines then say so (levelUpMessages in hunt.js). So do they
  // with „Rozdawaj punkty automatycznie” (autoPointsOn).
  const simple = simpleOn(row);
  if (simple) character.simple = true;
  else if (autoPointsOn(row)) character.autoPoints = true;
  // A character that has not given its points anew yet counts with all of
  // them spread by its class (stat-points.js).
  if (byClass) character.bonusPoints += pointsMissing(character, content());
  // Points that lie as the game suggested before it changed its mind go out
  // anew by the suggestion of today: all of them where the game gives them
  // out by itself, and as many as were given where the player does, once
  // (`advised`: given since then), and the Statystyki say so (`movedPoints`).
  if (spreadBefore(character, content())) {
    if (simple || character.autoPoints) character.points = {};
    else if (!advised) {
      character.points = bySuggestion(character, content());
      character.movedPoints = true;
    }
  }
  if ((simple || character.autoPoints || byClass) && freePoints(character, content()) > 0) character.points = autoDistribute(character, content());
  return character;
}

// The character's small settings (migration 0203), {} until the player
// changes one: `simple`, the simplified mode (Ustawienia, 1693 A).
export const prefsOf = (row) => JSON.parse(row.prefs ?? '{}');
export const simpleOn = (row) => prefsOf(row).simple === true;
// „Rozdawaj punkty automatycznie” on the Statystyki, where the players give
// the points by hand (`autoPoints`; stat-points.js): the free points go out by
// the class after every level, as in the simplified mode.
export const autoPointsOn = (row) => statsByHandOn() && prefsOf(row).autoPoints === true;

// What only the simplified mode offers („Załóż najlepsze”, #287).
export function requireSimple(player) {
  if (!simpleOn(player.row)) throw new ApiError(403, 'not_simple', 'Ta opcja działa w trybie uproszczonym.');
}

export const equippedItems = (player) => player.items.filter((item) => item.equippedSlot);

// HP now: frozen at the start of an exploration, otherwise rested since
// hp_at (also while gathering herbs), faster with the camp's Ognisko, and
// faster or slower in a week of resting (weekRest in weeks.js): `rest`
// gives the pace from hp_at and from its last change on, for the page and
// the pace of now too.
export function currentHp(player, now) {
  const character = engineCharacter(player.row);
  const { totals } = computeStats(character, equippedItems(player), content());
  const combatant = playerCombatant({ character, equipped: equippedItems(player), name: player.row.name }, content());
  const camp = restBonus(player.buildings, player.row.hp_at, now, content());
  const rest = weeksOn() ? weekRest(camp, player.row.hp_at, now, content(), restOmens(player.row)) : camp;
  const hp = !restsDuring(player.activity)
    ? player.activity.hp_at_start
    : restedHp(
        { hp: player.row.hp, since: player.row.hp_at, now, maxHp: combatant.maxHp, vitality: totals.vitality, ...rest },
        content(),
      );
  return { hp: Math.min(hp, combatant.maxHp), maxHp: combatant.maxHp, vitality: totals.vitality, combatant, rest };
}

// The training as the yard's screen shows it: what one gives now and the
// share of the class's level that is (1493), whether one may start, and the
// one of the day under way or done.
function trainingView(player, levels, now) {
  const plan = trainingPlan(levels, content());
  if (!fortressOn() || !plan) return null;
  const { training } = JSON.parse(player.row.fortress ?? '{}');
  const day = questPeriod('daily', now, content());
  const today = samePeriod(training?.day, day.key);
  const xp = trainingXp(player.row.level, player.row.class_level, plan, content());
  return {
    hours: plan.hours,
    xp,
    levelShare: trainingLevelShare(player.row.class_level, xp, content()),
    canStart: !today && (!training || training.claimed),
    nextDayAt: today ? day.endsAt : null,
    current: training && !training.claimed ? { startedAt: training.startedAt, endsAt: training.endsAt, xp: training.xp, done: training.endsAt <= now } : null,
  };
}

// The Ołtarz's blessing as its screen shows it: the three to choose from,
// for how many fights, and the one of the day with the fights left.
function blessingView(player, levels, now, building) {
  const plan = blessingPlan(levels, content());
  if (!fortressOn() || !plan) return null;
  const { blessing } = JSON.parse(player.row.fortress ?? '{}');
  const today = samePeriod(blessing?.day, questPeriod('daily', now, content()).key);
  return {
    fights: plan.fights,
    choices: building.blessings,
    // All three at once, once a week, with the oak's privilege (oak.js):
    // whether they wait this week; null without it.
    all: leafOf(player.row, 'two-blessings') > 0 ? { waits: oakNotes(player.row).blessings !== questPeriod('weekly', now, content()).key } : null,
    canChoose: !today,
    current: blessing?.left > 0 ? { kind: blessing.kind, left: blessing.left, today } : null,
  };
}

// The Szklarnia as its screen shows it: the herbs it may grow (those known
// from Zielarstwa), how much of the chosen one a day, and its store now.
function greenhouseView(player, levels, now) {
  if (!fortressOn() || greenhouseHours(levels, content()) <= 0) return null;
  const herbalism = professionState(JSON.parse(player.row.professions ?? '{}'), content().gathering.profession).level;
  const { greenhouse } = JSON.parse(player.row.fortress ?? '{}');
  const storeOf = (state, share) => greenhouseStore(levels, state, herbalism, now, content(), share);
  const shown = (store) => store && { herb: store.herb, name: content().herbsById[store.herb].name, perDay: store.perDay, limit: store.limit, capacity: store.capacity, amount: store.amount, since: store.since };
  const slow = leafOf(player.row, 'second-herb');
  return {
    // As hours in the Zagajnik (greenhouseGroveHours): what the page says.
    hours: greenhouseGroveHours(levels, content()),
    herbs: knownHerbs(herbalism, content()).map((herb) => ({ id: herb.id, name: herb.name, perDay: greenhouseStore(levels, { herb: herb.id, since: now }, herbalism, now, content()).perDay })),
    // Those still to come, with the level of Zielarstwo each one opens at.
    coming: content().herbs.filter((herb) => herb.level > herbalism).map((herb) => ({ id: herb.id, name: herb.name, level: herb.level })),
    current: shown(storeOf(greenhouse, 1)),
    // The second herb of the oak's privilege, how many times slower it grows,
    // or null without it (oak.js).
    second: slow > 0 ? { slower: Math.round(1 / slow), current: shown(storeOf(greenhouse?.second, slow)) } : null,
  };
}

// The Sala trofeów (the Chata's Sala Bestiariusza) as its screen shows it: the
// damage it adds, and how far the character knows each family of creatures.
function hallView({ row }, levels, building) {
  return {
    bonus: trophyHallBonus(levels, content()),
    families: familyProgress(JSON.parse(row.met ?? '[]'), keptFamilies(JSON.parse(row.discovered ?? '{}')), building.families, content()),
  };
}

// The Zbrojownia's sets as its screen shows them: as many as the building
// keeps, each with its name, the items of it still had (on a rack or worn)
// and whether the character wears it now, all of it and nothing else.
function gearSetsView(player, levels, building) {
  const count = gearSetCount(levels, content());
  if (!fortressOn() || count <= 0) return null;
  const sets = gearSetsOf(player.row);
  const byId = new Map(player.items.map((item) => [item.id, item]));
  const worn = equippedItems(player);
  return {
    count,
    nameLength: building.gearSets.nameLength,
    sets: Array.from({ length: count }, (_, index) => {
      const items = (sets[index]?.items ?? []).map((id) => byId.get(id)).filter(Boolean);
      return {
        index,
        name: sets[index]?.name ?? null,
        items: items.map((item) => ({ id: item.id, worn: Boolean(item.equippedSlot), ...itemView(item, content()) })),
        worn: items.length > 0 && items.length === worn.length && items.every((item) => item.equippedSlot),
      };
    }),
  };
}

// The transformation into a Warownia as the Kamień węgielny's window shows
// it: whether it may begin (every camp building and the Obóz at the top),
// what it costs and takes, the build under way or waiting, and once done
// that the Warownia stands.
function fortressView(player, open, queue, now) {
  const fortress = content().camp.fortress;
  const stored = player.buildings[fortress.id];
  const stands = fortressStands(player.buildings, now, content());
  return {
    id: fortress.id,
    name: fortress.name,
    description: fortress.description,
    ready: fortressReady(player.buildings, now, open, content()) && !queue.some((entry) => entry.buildingId === fortress.id),
    cost: upgradeCost(fortress, 1),
    minutes: buildMinutes(fortress, 1, campLevel(player.buildings, now, content()), content()),
    building: stored && !stands ? { startedAt: stored.startedAt, endsAt: stored.endsAt } : null,
    queued: queue.some((entry) => entry.buildingId === fortress.id),
    stands,
    texts: { start: fortress.start, building: fortress.building, done: fortress.done },
  };
}

// A building with looks of its own (the Kwatery): the look at its level, the first
// one while it is not built yet.
export const buildingLook = (building, level) => building.looks && { look: building.looks[Math.min(Math.max(level, 1), building.looks.length) - 1] };

// The camp as the page shows it: its own level, and each building with its
// level and, below its highest level, what the next one gives, costs and
// takes in a camp of this level.
function campView(player, levels, now) {
  const running = construction(player.buildings, now);
  const queue = buildQueue(player.row);
  const { camp } = content();
  const own = campLevel(player.buildings, now, content());
  // What the buildings give counts these levels: the production buildings the
  // character's (effectText and production in the engine).
  const character = { level: player.row.level, classLevel: player.row.class_level };
  // The next level of each building comes after the builds under way and
  // waiting, and builds in the camp they leave behind.
  const campThen = plannedLevel(camp, player.buildings, queue);
  const following = campThen < camp.maxLevel ? campThen + 1 : null;
  const queued = (id) => queue.filter((entry) => entry.buildingId === id).map((entry) => entry.level);
  // The Kamień węgielny Warowni: how many of the camp's buildings stand at
  // their highest level, and the camp's own level, out of all.
  // The Warownia's buildings, once they stand, count for the spirit but not
  // for the stone's rows: the transformation needs the camp's alone.
  // Every camp building of the game, the Osada's Kwatery too where the
  // Osada is, as the transformation counts them (camp.js beginBuilding).
  const built = content().buildings.filter((building) => buildingOpen(building, player.row, player.buildings, now));
  const open = content().buildings.filter((building) => !building.fortress && buildingOn(building));
  const finished = open.filter((building) => levels[building.id] >= building.maxLevel).length;
  return {
    cornerstone: {
      name: camp.cornerstone.name,
      label: camp.cornerstone.label,
      text: camp.cornerstone.text,
      rows: [
        { label: camp.cornerstone.buildings, done: finished, of: open.length },
        { label: camp.cornerstone.camp, done: own, of: camp.maxLevel },
      ],
      ready: finished === open.length && own >= camp.maxLevel ? camp.cornerstone.ready : null,
      // The transformation into a Warownia, where it is on (fortress.js).
      fortress: fortressOn() ? fortressView(player, open, queue, now) : null,
      spirit: spiritView(player, built, queue, now),
    },
    collector: collectorView(player.row),
    // The Chata, raised with the camp's buildings but not one of those the
    // Kamień węgielny counts (house.js), only where HOUSE is on.
    ...(houseOn() && { house: houseBuilding(player, now) }),
    level: {
      id: camp.id,
      name: camp.name,
      description: camp.description,
      level: own,
      maxLevel: camp.maxLevel,
      effect: campEffectText(own, content()),
      // At the highest level only the evolution to come is left.
      evolution: following ? null : camp.evolution,
      next: following && {
        level: following,
        effect: campEffectText(following, content()),
        minutes: buildMinutes(camp, following, campThen, content()),
        cost: upgradeCost(camp, following),
      },
      queued: queued(camp.id),
    },
    construction: running && {
      buildingId: running.buildingId,
      // A build the next version began, as both answer for some minutes: this
      // one does not know the building, and calls it by its id.
      name: content().buildingsById[running.buildingId]?.name ?? running.buildingId,
      level: running.level,
      startedAt: running.startedAt,
      endsAt: running.endsAt,
      // What "Przerwij budowę" gives back: what the build was paid, or for
      // one from before that was kept, the price of its level now.
      cost: running.cost ?? upgradeCost(content().buildingsById[running.buildingId], running.level),
    },
    // The builds waiting after it, each with the time it starts, and how
    // many builds the camp has at most, the one under way too
    // (queueSizeOf).
    queue: queue.map((entry) => ({ ...entry, name: content().buildingsById[entry.buildingId]?.name ?? entry.buildingId })),
    queueSize: queueSizeOf(player),
    underWay: buildsUnderWay(player.buildings, queue, now),
    buildings: content().buildings.filter((building) => buildingOpen(building, player.row, player.buildings, now)).map((building) => {
      const level = levels[building.id];
      const planned = plannedLevel(building, player.buildings, queue);
      // Past level 10 in the Warownia for the resource buildings (618).
      const top = buildingTop(building, player.buildings, now, content());
      const next = planned < top ? planned + 1 : null;
      const stored = player.buildings[building.id];
      // A production building's store, once the building stands: the page
      // counts it up from `since`.
      const store = level > 0 ? production(building, stored, now, character.level, content()) : null;
      return {
        id: building.id,
        name: building.name,
        description: building.description,
        // The simplified mode's line instead of the description (#299).
        brief: building.brief ?? null,
        level,
        maxLevel: top,
        // At the camp's top with more to come in the Warownia (618): the hint.
        beyond: building.beyond && top === building.maxLevel && level >= building.maxLevel ? building.beyond.hint : null,
        ...buildingLook(building, level),
        // The Stół rozbiórki: its screen shows the table (crafting).
        crafts: building.effect.kind === 'craftSpeed',
        // The Kowadło: its screen lists the items to upgrade.
        upgrades: building.effect.kind === 'upgradeCap',
        effect: level > 0 ? effectText(building, level, content(), character) : null,
        production: store && {
          resource: store.resource,
          perHour: store.perHour,
          capacity: store.capacity,
          amount: store.amount,
          since: store.since,
          paused: stored.endsAt > now,
        },
        next: next && {
          level: next,
          effect: effectText(building, next, content(), character),
          minutes: buildMinutes(building, next, campThen, content()),
          cost: upgradeCost(building, next),
        },
        queued: queued(building.id),
        trade: building.trade && level > 0 ? fireView(building, level, player.row, now) : null,
        shop: building.shop && level > 0 ? shopView(building, level, player.row, now) : null,
        exchange: building.exchange && level > 0 ? exchangeView(building, level) : null,
        // The Warownia's Plac treningowy: the training of the day.
        training: building.effect.kind === 'training' && level > 0 ? trainingView(player, levels, now) : null,
        // The Szklarnia: its herb and store.
        greenhouse: building.effect.kind === 'greenhouse' && level > 0 ? greenhouseView(player, levels, now) : null,
        // The Sala trofeów: its bonus and the families of the Bestiariusz.
        hall: building.effect.kind === 'trophyHall' && level > 0 ? hallView(player, levels, building) : null,
        // The Zbrojownia: the saved gear sets.
        gearSets: building.effect.kind === 'gearSets' && level > 0 ? gearSetsView(player, levels, building) : null,
        // The Ołtarz Systemu: the blessing of the day.
        blessing: building.effect.kind === 'blessing' && level > 0 ? blessingView(player, levels, now, building) : null,
        // The Kwatery: a companion has its gift of the week there.
        ...(building.effect.kind === 'companionPlaces' && level > 0 && giftWaits(player.row, now) && { gift: true }),
      };
    }),
  };
}

// Whether one of the character's companions has its gift of the week for it
// (takeCompanionGift in settlement.js), for the gold dot over the Kwatery (a
// player through the author, 1.01.2027: „Czy da się ustawić w kwaterach żółtą
// kropeczkę jak czeka na nas prezent od towarzyszy?”).
function giftWaits(row, now) {
  const { companions = [] } = settlementOn() ? JSON.parse(row.settlement ?? '{}') : {};
  const week = questPeriod('weekly', now, content()).key;
  const waiting = companions.filter((companion) => !samePeriod(companion.giftWeek, week));
  if (waiting.length === 0) return false;
  const taker = { character: knowingCharacter(row), seed: `${row.id}:settlement` };
  return waiting.some((companion) => companionGift(companion, taker, now, content()) !== null);
}

// The Zbieracz Systemu (camp.js: buyCollector): his icon, name, price and
// words, and whether the character has him; the board shows him by the
// Skrzynia Konta until he is bought.
function collectorView(row) {
  const { art, name, price, everySeconds, texts } = content().camp.collector;
  return { art, name, price, everySeconds, owned: Boolean(row.collector_at), texts: { offer: texts.offer, bought: texts.bought, hint: texts.hint, herbHint: texts.herbHint } };
}

// The Duch budowniczego at the Kamień węgielny Warowni (builder-spirit.js):
// who he is and, for each resource he buys, what the character has, his
// gold for a lot of pieces, the fewest pieces that bring a coin, and what
// the camp's builds not paid yet still need of it (`open`: the buildings
// the character has), so the page can tell the surplus. Null where the
// game has no spirit.
function spiritView(player, open, queue, now) {
  const spirit = builderSpirit(content());
  if (!spirit) return null;
  const wallet = walletOf(player.row);
  // With the Warownia in the game, what its transformation still needs too,
  // and once it stands the resource buildings' levels up to 20 (618).
  // And the Chata's (house.js), where the character may have one.
  const house = houseOn() && rowUnlocked('house', player.row) ? [content().house.building] : [];
  const needs = campNeeds(
    [...open, ...(fortressOn() && content().camp.fortress ? [content().camp.fortress] : []), ...house],
    player.buildings,
    queue,
    content(),
    (building) => buildingTop(building, player.buildings, now, content()),
  );
  return {
    art: spirit.art,
    name: spirit.name,
    line: spirit.line,
    lot: spirit.lot,
    texts: { price: spirit.texts.price, need: spirit.texts.need, least: spirit.texts.least, sold: spirit.texts.sold },
    goods: Object.entries(spirit.gold).map(([id, gold]) => ({
      id,
      name: content().resourcesById[id].name,
      have: wallet[id] ?? 0,
      gold,
      least: spiritLeast(id, content()),
      need: needs[id] ?? 0,
    })),
  };
}

// The fire spirit's trade at the Ognisko's level: the price of a piece,
// the pieces a day and those left today, and the same at the next level.
function fireView(building, level, row, now) {
  const trade = fireTrade(level, content());
  const made = fireUnitsMade({ day: row.fire_day, units: row.fire_units }, now, content());
  const next = level < building.maxLevel ? fireTrade(level + 1, content()) : null;
  return {
    title: building.trade.title,
    text: building.trade.text,
    resources: trade.resources,
    unitGold: trade.unitGold,
    perDay: trade.perDay,
    left: Math.max(0, trade.perDay - made),
    next: next && { level: level + 1, unitGold: next.unitGold, perDay: next.perDay },
  };
}

// The Stół rozbiórki's exchange at its level: the pieces of a resource
// given for one of another, and fewer at the next level.
function exchangeView(building, level) {
  const exchange = resourceExchange(level, content());
  const next = level < building.maxLevel ? resourceExchange(level + 1, content()) : null;
  return {
    title: building.exchange.title,
    text: building.exchange.text,
    resources: exchange.resources,
    rate: exchange.rate,
    next: next && next.rate < exchange.rate ? { level: level + 1, rate: next.rate } : null,
  };
}

// The scrap dealer's counter at the Skup złomu's level: the parts with
// their prices (the page takes their names and counts from crafting), and
// what the next level adds.
function shopView(building, level, row, now) {
  const offer = shopOffer(level, content());
  const later = level < building.maxLevel ? shopOffer(level + 1, content()) : null;
  const bought = shopBought({ day: row.shop_day, parts: JSON.parse(row.shop_parts ?? '{}') }, now, content());
  return {
    title: building.shop.title,
    text: building.shop.text,
    // Each part with its price, the parts a day and those left today.
    parts: offer.map(({ partId, price }) => ({
      id: partId,
      price,
      daily: building.shop.daily[content().partsById[partId].rarity],
      left: shopLeft(partId, bought, content()),
    })),
    next: later && {
      level: level + 1,
      added: later
        .filter(({ partId }) => !offer.some((entry) => entry.partId === partId))
        .map(({ partId }) => ({ id: partId, name: content().partsById[partId].name, gender: content().partsById[partId].gender })),
      discount: building.shop.discountPerLevel,
    },
  };
}

// What the character row keeps: materials, parts and the queue, as JSON.
export function craftingState(row) {
  return { materials: JSON.parse(row.materials ?? '{}'), parts: JSON.parse(row.parts ?? '{}'), queue: JSON.parse(row.crafting ?? '[]') };
}

const rarityIndex = (id) => content().rarities.findIndex((rarity) => rarity.id === id);

// The table as the page shows it, settled at `now`. `pace` 0: no table yet.
function craftingView(row, levels, now) {
  const table = craftTable(levels, content());
  const { pace } = table;
  const { materials, parts, queue } = settleCrafting(craftingState(row), now);
  // What the scrapper pays for a piece, with the camp's Skup złomu.
  const sellBonus = sellBonusAt(levels);
  return {
    pace,
    // The table's level, the highest rarity it takes and the chance of an
    // extra part for each part made.
    level: table.level,
    maxRarity: table.maxRarity < 0 ? null : content().rarities[table.maxRarity].id,
    bonusChance: table.bonusChance,
    limit: content().balance.crafting.queueLimit,
    // The oak's Automatyczna rozbiórka (scrapFinds in crafting.js): the
    // rarities chosen, of those there are, or null without it.
    auto: leafOf(row, 'quick-scrap') > 0 ? { chosen: oakNotes(row).scrap ?? [], rarities: content().rarities.map(({ id, name, color }) => ({ id, name, color, takes: pace > 0 && craftTakes(table, id, content()) })) } : null,
    // The words of "Usuń z kolejki", "Usuń wszystkie" and the ≡ that moves
    // an order waiting (data/buildings.json).
    texts: queueTexts(),
    materials: Object.entries(materials)
      .map(([key, count]) => {
        const view = materialView(key, count, content());
        // `needs`: the table's level that takes this rarity, when it is not built up to it yet.
        const takes = pace > 0 && craftTakes(table, view.rarity, content());
        return {
          ...view,
          price: materialPrice(view.rarity, content()) * (1 + sellBonus),
          minutes: takes ? craftMinutes(view.rarity, count, pace, content()) : null,
          needs: pace > 0 && !takes ? craftLevelFor(view.rarity, content()) : null,
        };
      })
      .sort((a, b) => rarityIndex(a.rarity) - rarityIndex(b.rarity) || a.name.localeCompare(b.name, 'pl')),
    parts: content().parts.map((part) => ({
      id: part.id,
      name: part.name,
      description: part.description,
      rarity: part.rarity,
      color: content().raritiesById[part.rarity].color,
      count: parts[part.id] ?? 0,
    })),
    queue: queue.map((order) => {
      const material = order.kind === 'material' ? materialView(order.key, order.count, content()) : null;
      const rarity = material ? material.rarity : order.rarity;
      return {
        id: order.id,
        kind: order.kind,
        materialId: material?.materialId ?? null,
        // A handful taken apart at once ("Rozbierz kilka") has no one name.
        name: material ? material.name : (order.name ?? t('Przedmioty')),
        count: order.count ?? 1,
        rarity,
        color: content().raritiesById[rarity].color,
        part: content().partsById[order.partId].name,
        parts: order.parts,
        // No extra parts here: drawn with the order, they show only once it
        // ends, among the parts (taken off and ordered again, an order would
        // draw them anew).
        startsAt: order.startsAt,
        endsAt: order.endsAt,
        // "Usuń z kolejki" (cancelOrders in crafting.js): whether the order
        // can leave the queue, whether its work counted already (`counted`:
        // one made before work counted at the end, so the quests and the
        // Próby Gildii lose it), and what it gave at once that would go back
        // with it: jewellery's gems and ores, the patterns its items taught.
        cancellable: orderCancellable(order),
        counted: order.countsAtEnd !== true,
        minerals: Object.entries(order.minerals ?? {}).map(([id, count]) => ({ name: content().mineralsById[id]?.name ?? id, count })),
        patterns: (order.patterns ?? []).map((id) => content().basesById[id]?.name).filter(Boolean),
        // Its items came from the Przechowalnia and go back there (storage.js).
        ...((order.items ?? []).some((item) => item.fromStorage === true) && { stored: true }),
      };
    }),
  };
}

// The words of the table's queue for the page, without the server's answers.
function queueTexts() {
  const { errors: _, ...texts } = tableBuilding(content())?.queue ?? {};
  return texts;
}

// Where an activity takes place. region_id holds the inner region, or a whole
// region for an activity started before inner regions; a gathering, its
// place and the herbs chosen; a brewing, its place, the potion and how many;
// an order of items, its place, the pattern, the rarity and how many; a
// digging, its place; a work of the Szlifiernia, its place and the jewels
// ordered, or the gem set and the item's id.
function activityPlace(activity, level) {
  if (activity.kind === 'herbs') {
    const herbs = (JSON.parse(activity.options ?? '{}').herbs ?? []).filter((id) => content().herbsById[id]);
    return { profession: content().gathering.profession, placeName: content().gathering.place.name, herbs: herbs.map((id) => ({ id, name: content().herbsById[id].name })) };
  }
  if (activity.kind === 'potions') {
    const { recipe, count } = JSON.parse(activity.options ?? '{}');
    const potion = content().potionsById[recipe];
    return { profession: content().brewing.profession, placeName: content().brewing.place.name, potion: potion ? { id: potion.id, name: potion.name } : null, count: count ?? 0 };
  }
  if (activity.kind === 'items') {
    const { base: baseId, rarity, count, scroll } = JSON.parse(activity.options ?? '{}');
    // A scroll order names its scroll: the Zwój ochronny, or the Zwój
    // utrwalenia for one of "steady".
    const base = scroll ? (scroll === 'steady' ? content().workshop.steadyScroll : content().workshop.scroll) : content().basesById[baseId];
    return {
      profession: content().workshop.profession,
      placeName: content().workshop.place.name,
      base: base ? { id: base.id, name: base.name } : null,
      rarityName: content().raritiesById[rarity]?.name ?? '',
      count: count ?? 0,
      ...(scroll && { scroll: true }),
    };
  }
  if (activity.kind === 'minerals') return { profession: content().mining.profession, placeName: content().mining.place.name };
  // A fishing, its place and the fish chosen (1057).
  if (activity.kind === 'fish') {
    const fish = (JSON.parse(activity.options ?? '{}').fish ?? []).filter((id) => content().fishById[id]);
    return { profession: content().fishing.profession, placeName: content().fishing.place.name, fish: fish.map((id) => ({ id, name: content().fishById[id].name })) };
  }
  // A farming, its place and the crop of each plot, null for one left empty
  // (1058).
  if (activity.kind === 'crops') {
    const plots = (JSON.parse(activity.options ?? '{}').plots ?? []).map((id) => (typeof id === 'string' && content().cropsById[id] ? id : null));
    return {
      profession: content().farming.profession,
      placeName: content().farming.place.name,
      plots: plots.map((id) => (id ? { id, name: content().cropsById[id].name } : null)),
    };
  }
  // A cooking, its place, the dish and how many (1059).
  if (activity.kind === 'dishes') {
    const { recipe, count } = JSON.parse(activity.options ?? '{}');
    const dish = content().dishesById[recipe];
    return { profession: content().cooking.profession, placeName: content().cooking.place.name, dish: dish ? { id: dish.id, name: dish.name } : null, count: count ?? 0 };
  }
  // A Kultywacja (cultivation.js).
  if (activity.kind === 'cultivation') return cultivationPlace();
  if (activity.kind === 'jewels') {
    const { base: baseId, rarity, count, set, gem, itemName, companionName, companion, slot, item, core } = JSON.parse(activity.options ?? '{}');
    const base = content().basesById[baseId];
    return {
      profession: content().jewelcrafting.profession,
      placeName: content().jewelcrafting.place.name,
      // A setting in an item a companion wears names the companion after
      // the item (jewelcraft.js, 1.12.2026); with the gem and which item it
      // is, for their pictures in the queue of orders and so the page asks
      // for no second gem in it.
      ...(set
        ? {
            set: {
              gem: content().mineralsById[gem]?.name ?? '',
              item: companionName ? `${itemName ?? ''} (${companionName})` : (itemName ?? ''),
              gemId: gem,
              ...(core ? { core: true } : companion !== undefined ? { companionId: companion, slot } : { itemId: item }),
            },
          }
        : { base: base ? { id: base.id, name: base.name } : null, rarityName: content().raritiesById[rarity]?.name ?? '', count: count ?? 0 }),
    };
  }
  const area = areaFor(activity.region_id, level, content());
  return { areaId: area.id, areaName: area.name, regionId: area.regionId, regionName: area.regionName };
}

// An activity as the page shows it, of the character or of its Awatar.
function activityView(activity, level, now, classLevel = null) {
  // A Drużyna's exploration (parties.js): who went (the copies of the
  // others, `copies`), said on the Walka screen.
  const kept = JSON.parse(activity?.options ?? '{}');
  const options = activity?.kind === 'hunt' ? kept : {};
  // The mount that helps in its fights (hunts.js: beginHunt), or makes the
  // work shorter (professions.js: insertWork).
  const mount = mountKept(kept.mount);
  // And its guild's Opiekun's part in that.
  const { keeper = 0 } = kept;
  return (
    activity && {
      kind: activity.kind,
      ...(options.party && {
        party: {
          names: options.party.names ?? [],
          ...(options.party.copies && { copies: true }),
          // The others who went, as they look on the way: they walk beside
          // the character in the Walka scene (640 A). A trip that set out
          // before 0.1.69 has none.
          walkers: (options.party.looks ?? []).filter((look) => look.id !== activity.character_id).map(({ id, ...look }) => look),
        },
      }),
      // The companions from the Kwatery who went along, as the exploration
      // keeps them from its start (hunts.js: beginHunt; never on a Drużyna's
      // trip): they walk beside the character in the Walka scene too (640 A,
      // 648), each in its fixed look: its form's at the character's levels
      // (`classLevel`, #371) where it has evolved.
      ...(options.companions?.length > 0 && {
        companions: options.companions.map((companion) => ({
          name: companion.name,
          classId: companion.classId,
          appearance: companion.appearance,
          form: classLevel ? companionFormId(companion, { level, classLevel }, content()) : null,
        })),
      }),
      ...activityPlace(activity, level),
      minutes: activity.minutes,
      startedAt: activity.started_at,
      endsAt: activity.ends_at,
      avoidRare: activity.avoid_rare === 1,
      seekRare: activity.seek_rare === 1,
      // A Trudna wyprawa (629 A, hunts.js), or a Piekielna.
      ...(options.hard && { hard: true }),
      ...(options.hell && { hell: true }),
      // The dishes that work on this exploration (cooking.js, mealsOnTrip).
      ...(options.meal && { meals: mealsOnTrip(options, content()) }),
      // The oak's Krótsza droga, in minutes (oak.js).
      ...(options.shortcut && { shortcut: options.shortcut }),
      ...(mount && { mount }),
      ...(keeper > 0 && { keeper }),
      // The creatures the exploration tracks for the quests (hunts.js).
      tracksQuests: activity.tracked !== null && activity.tracked !== undefined,
      finished: activity.ends_at <= now,
    }
  );
}

// An activity's view with its orbs (orbsView), where it has any.
const withOrbs = (view, orbs) => (view && orbs ? { ...view, orbs } : view);
// And with the echo that waits at an exploration's end (echoAhead).
const withEcho = (view, waits) => (view && waits ? { ...view, echo: true } : view);

// The Szybkie (`kind` "quick") or Błyskawiczne ("flash") polowania left,
// and when they come back once all are used: `refillHours` after the last
// one (the author: "resetowane co 12h po zużyciu"; 7.11.2026: "Zmieniamy
// Błyskawiczne wyprawy na reset co 6 godzin, a Szybkie wyprawy na reset co
// 12 godzin", five of each). Stored in quick_hunts as { quick: { used, at,
// of }, flash: { used, at, of } }, `of` how many there were in all when the
// last one was used (before 0.8.87 not kept: the game's own five); the
// Szybkie Polowania counted by the day before (day, used) start anew. Once
// all there were are used they come back at their time, however many there
// are now: Szóste polowanie taken after the fifth of yesterday's counted
// them as five of six, and left one (a player, 26.12.2026).
export function huntsLeft(row, kind, now) {
  const { count: own, refillHours } = content().balance[kind === 'flash' ? 'flashHunt' : 'quickHunt'];
  const count = huntsCount(row, kind);
  const done = JSON.parse(row.quick_hunts ?? 'null')?.[kind];
  if (!done) return { left: count, backAt: null };
  const backAt = done.at + refillHours * 3600000;
  if (done.used >= Math.min(done.of ?? own, count) && now >= backAt) return { left: count, backAt: null };
  return done.used < count ? { left: count - done.used, backAt: null } : { left: 0, backAt };
}

// How many of them there are in all: one more with Szóste polowanie (oak.js).
export const huntsCount = (row, kind) => content().balance[kind === 'flash' ? 'flashHunt' : 'quickHunt'].count + leafOf(row, 'sixth-hunt');

// The Szybkie and the Błyskawiczne polowania left, or null below their
// level.
function quickHuntsView(row, now) {
  const quick = content().balance.quickHunt;
  const flash = content().balance.flashHunt;
  return isUnlocked('quick-hunts', row.level, content())
    ? {
        ...huntsLeft(row, 'quick', now),
        count: huntsCount(row, 'quick'),
        minutes: quick.minutes,
        refillHours: quick.refillHours,
        flash: { ...huntsLeft(row, 'flash', now), count: huntsCount(row, 'flash'), minutes: flash.minutes, refillHours: flash.refillHours },
      }
    : null;
}

// The wanted poster in hand from the Osada's Tablica zleceń (wanted.js),
// for the strip on the Walka screen (a player's remark, 12.11.2026: „w
// okienku wypraw fajnie byłoby widzieć, które zlecenie na elitę obecnie
// mamy wybrane z tablicy zleceń”): its target, its place and whether it
// has fallen already, with the poster's words of the data in the page's
// language; null with no poster in hand.
function wantedInHand(row) {
  const rules = settlementOn() ? wantedOf(content()) : null;
  const taken = rules && JSON.parse(row.settlement ?? '{}').wanted?.taken;
  const area = taken && content().areasById[taken.areaId];
  if (!area) return null;
  const words = (text) => gendered(text, taken.female ? 'female' : 'male');
  return {
    kind: taken.kind,
    monsterId: taken.monsterId,
    name: wantedName(taken, content()),
    label: words(taken.kind === 'outlaw' ? rules.texts.outlaw : taken.harsh ? rules.texts.harsh : rules.texts.wanted),
    areaId: area.id,
    beaten: Boolean(taken.beaten),
    note: words(taken.beaten ? rules.texts.beaten : rules.texts.hunting.replaceAll('{area}', area.name)),
  };
}

// The Awatar Systemu (avatar.js): its price and words until it is bought,
// then its work under way, or null; and the same of the second Awatar
// (1066), on sale once the first is bought.
function avatarView(player, now) {
  const { name, price, description, brief, second } = content().avatar;
  return {
    name,
    price,
    description,
    // The simplified mode's line instead of the description (#299).
    brief: brief ?? null,
    owned: Boolean(player.row.avatar_at),
    activity: activityView(player.avatarActivity, player.row.level, now),
    second: { name: second.name, price: second.price, description: second.description, brief: second.brief ?? null, owned: Boolean(player.row.avatar2_at), activity: activityView(player.avatar2Activity, player.row.level, now) },
  };
}

// Szczodre Gody's winter quests (winter.js, 1044.4) as a fourth period of
// the narrator's quests, while the winter camp stands.
function withWinterQuests(quests, row, now) {
  const winter = winterQuestsPeriod(row, now);
  return winter ? { ...quests, winter } : quests;
}

// A stat's row on the stats screen where the character's form counts a
// stat as another (`as`, 988; `moved` of computeStats): on the stat counted
// so, `countsAs`, the stat it counts as, with its points there by where they
// come from; on that other stat, `counted`, the stats counted as it, with
// their points. Nothing on the others. A gracz at level 86, 26.11.2026: the
// Wielki Inkwizytor's Intelekt showed 0 from everywhere and „nie zmienia
// dziś Twoich wartości bojowych”, its helmet's Intelekt hidden in Siła.
function countedStat(id, moved) {
  const parts = (one) => ({ class: one.class, character: one.character, professions: one.professions, equipment: one.equipment });
  const sum = (one) => one.class + one.character + one.professions + one.equipment;
  const out = moved[id];
  const into = Object.entries(moved).filter(([, one]) => one.to === id);
  return {
    ...(out && { countsAs: { id: out.to, name: content().statsById[out.to].name, total: sum(out), sources: parts(out) } }),
    ...(into.length > 0 && { counted: into.map(([from, one]) => ({ id: from, name: content().statsById[from].name, total: sum(one) })) }),
  };
}

// The points given by the player as the page shows them: `each`, the points a
// character level gives; `auto`, whether they go out by the class by
// themselves; every stat, the class's own first (`own`, the main ones with
// `main`): what the class gives of a main one (`fixed`), what the player gave
// before (`had`), its share of the suggested spread and what it does for this
// character; and `anew`, the points to give anew before anything else: when
// ('now', 'loot' once the loot is collected, 'trip' once the exploration is
// over) and how many.
function givingView(player, character, sources, now) {
  const { row } = player;
  const game = content();
  const state = anewState(row, player.activity, now);
  const waits = state !== null && state !== 'quiet';
  const main = mainStatsOf(character, game);
  const shares = pointSpreadOf(character, game);
  const own = ownStatsOf(character, game);
  const suggested = game.statIds.filter((id) => shares[id] > 0 && !main.includes(id)).sort((a, b) => shares[b] - shares[a]);
  const order = [...new Set([...main, ...suggested, ...own, ...game.statIds])];
  return {
    each: pointSources({ level: 2, classLevel: 1 }, game).character,
    auto: autoPointsOn(row),
    // Given out by the new suggestion of the game in place of the old one.
    moved: character.movedPoints === true,
    stats: order.map((id) => ({
      id,
      accusative: game.statsById[id].accusative,
      text: statSentence(id, character, game),
      own: own.includes(id),
      main: main.includes(id),
      share: shares[id] ?? 0,
      fixed: main.includes(id) ? sources[id].class : 0,
      had: waits ? 0 : (character.points[id] ?? 0),
    })),
    anew: waits ? { when: state, points: earnedPoints(character, game) } : null,
  };
}

// `make` once, and only when asked for.
const lazily = (make) => {
  let made = null;
  return () => (made ??= { value: make() }).value;
};

// A companion's verdicts on `items`, by the id of each it has one for
// (`count`: companionVerdicts or companionBareVerdicts in the engine), those
// not counted yet for the companion as it is counted at once (kept-counts.js).
function keptVerdicts(count, companion, items, owner, simple) {
  const counts = keptCounts([count.name, language(), simple, owner, companion]);
  const missing = items.filter((item) => !counts.has(JSON.stringify(item)));
  if (missing.length > 0) {
    const found = count(companion, missing, owner, content(), { simple });
    for (const item of missing) keep(counts, JSON.stringify(item), found[item.id] ?? null);
  }
  return Object.fromEntries(items.map((item) => [item.id, counts.get(JSON.stringify(item))]).filter(([, verdict]) => verdict !== null));
}

export function characterView(player, now) {
  const { row, items, activity } = player;
  // With the Bractwa module (#366) what waits on the Teren Bractw and what
  // in the Osada itself apart, for the Świat's two squares; the tab's dot
  // is either. Without it, the Osada's dot as before.
  const grounds = brotherhoodsOn() ? gladeWaiting(player, now) : null;
  const osada = settlementWaiting(row, items, now, player.marketWaiting);
  const character = engineCharacter(row);
  const spent = spentPoints(character);
  const equipped = equippedItems(player);
  const professions = professionsView(row, now);
  const { totals, sources, moved } = computeStats(character, equipped, content());
  const { hp, maxHp, combatant, rest } = currentHp(player, now);
  const values = combatValues(character, equipped, content());
  const shares = statShares(character, equipped, content());
  const levels = campLevels(player.buildings, now, content());
  const sellBonus = sellBonusAt(levels);
  const sellTerms = sellTermsWith(player, levels);
  // The Kowadło's level is the highest upgrade it allows.
  const upgradeCap = campBonus(levels, 'upgradeCap', content());
  // What the Stół rozbiórki makes of an item taken apart and how long it
  // takes, or the table's level its rarity needs.
  // Also the pattern the item teaches, and where (taughtPattern).
  const table = craftTable(levels, content());
  const learned = JSON.parse(row.patterns ?? '[]');
  const salvage = (item) => {
    const { partId, count, minerals, chance, gem } = salvageOdds(item, content());
    const part = content().partsById[partId];
    const takes = table.pace > 0 && craftTakes(table, item.rarity, content());
    const pattern = taughtPattern(item, learned);
    const share = (value) => Math.round(value * 1000) / 10;
    return {
      part: part.name,
      color: content().raritiesById[part.rarity].color,
      // The sure parts, 0 for a small item with a chance alone.
      parts: count,
      // An item rarer than it was ordered: the parts put in for one back.
      ...(item.crafted && content().partsByRarity[item.crafted.rarity] && item.crafted.rarity !== item.rarity && { rate: content().balance.crafting.luckyParts }),
      // The chance of a part more, and what comes when it fails.
      ...(chance && { chance: { percent: share(chance.chance), ...(chance.otherwise && { otherwise: { part: content().partsById[chance.otherwise.partId].name, parts: chance.otherwise.count } }) } }),
      // The chance of jewellery's gem.
      ...(gem && { gem: { name: content().mineralsById[gem.id].name, percent: share(gem.chance) } }),
      minutes: takes ? craftMinutes(item.rarity, salvageWork(item, content()), table.pace, content()) : null,
      needs: table.pace > 0 && !takes ? craftLevelFor(item.rarity, content()) : null,
      ...(pattern && { pattern: pattern.name, patternAt: pattern.at }),
      // Jewellery's gem and ore for Jubilerstwo, given at once.
      ...(minerals && { minerals: Object.entries(minerals).map(([id, mineralCount]) => ({ id, name: content().mineralsById[id].name, count: mineralCount })) }),
    };
  };
  // The materials that pay for the Kowadło's upgrades from +5 on.
  const materials = JSON.parse(row.materials ?? '{}');
  // Less gold on the Kowadło with the Bractwo Kowali (590) and the guild's
  // Kuźnia Gildii (616 A).
  const anvilDiscount = anvilDiscountOf(player);
  // The chance of an upgrade with the week's share of it and the guild's
  // patron's from the Kącina (weeks.js, 1201 A).
  const anvilWeek = weekFactorFor(row, now, 'upgrade');
  // The items the player marked with a star (favorites.js), which are not
  // taken apart nor sold to the scrapper.
  const favorites = favoriteIds(row);
  // On an item its form wears, the lines of a stat the form counts as
  // another (988), with the name of that one (propertiesAs in the engine),
  // for its card: „Intelekt: +70, u Ciebie jako Siła”.
  const key = gearKey(row.class_id, row.evolution, content());
  const countedLines = (item) => {
    const lines = propertiesAs(item, key, content());
    return lines && canUse(item.base, key, content()) ? { propertiesAs: lines } : {};
  };
  // An item as the page shows it; one of the bag or worn also with its star.
  const itemOf = (item) => ({
    id: item.id,
    ...itemView(item, content(), { sellBonus: sellTerms, upgradeCap, materials, anvilDiscount, anvilWeek }),
    ...countedLines(item),
    salvage: salvage(item),
  });
  const toItem = (item) => ({ ...itemOf(item), ...(favorites.has(item.id) && { favorite: true }) });
  // Whether a bag item would make the character stronger in place of what
  // its slot holds, every attribute by what it gives in a fight (equipVerdict
  // in preview.js, 1713 A), for the marks on the bag and on finds; null for
  // an item the class cannot wear.
  // In the simplified mode (Ustawienia), by the Moc alone, better or worse,
  // never "coś za coś", with what each bag item gives (`power`: its own Moc
  // and the change of the character's) and the own Moc of what it wears
  // (powerJudge, 1690 A).
  // Each of them counted once as long as neither the character nor its gear
  // nor the item changes (kept-counts.js): an answer with the character is
  // asked for every few seconds, and its bag changes seldom.
  const simple = simpleOn(row);
  const counts = keptCounts(['bag', language(), simple, character, equipped]);
  const counter = simple ? lazily(() => powerJudge(character, equipped, content())) : null;
  const judge = counter && {
    get now() {
      return once(counts, 'now', () => counter().now);
    },
    of: (item) => once(counts, `of ${JSON.stringify(item)}`, () => counter().of(item)),
    worn: (slot) => once(counts, `worn ${slot}`, () => counter().worn(slot)),
  };
  const valuesNow = lazily(() => combatValues(character, equipped, content()));
  const wearable = (item) => canUse(item.base, gearKey(row.class_id, row.evolution, content()), content()) && !content().slotsById[item.slot].locked;
  const verdict = (item) =>
    wearable(item) ? once(counts, `verdict ${JSON.stringify(item)}`, () => equipVerdict(character, item, content(), equipped, valuesNow())) : null;
  // The same as if nothing had been put into the item nor into the one worn in
  // its place ("Bez ulepszeń i kamieni", which the page has ticked at first),
  // so that the bag's arrows say what the item's card does (the author,
  // 1.01.2027: „niby moc przedmiotu do góry a się okazuje ze nie do końca
  // wedlug strzałek”); null where nothing was put into either. Each slot's
  // gear is counted once for the whole bag.
  /** @type {Map<string, (item: any) => { verdict: string, power?: { item: number, change: number } }>} */
  const bareSlots = new Map();
  const bareOn = (item) => once(counts, `bare ${JSON.stringify(item)}`, () => bareCounted(item));
  const bareCounted = (item) => {
    const worn = equipped.find((one) => one.slot === item.slot);
    if (!worn || !(isImproved(item) || isImproved(worn))) return null;
    if (!bareSlots.has(item.slot)) {
      const gear = bareIn(equipped, item.slot);
      const bareJudge = simple ? powerJudge(character, gear, content()) : null;
      const values = simple ? null : combatValues(character, gear, content());
      bareSlots.set(item.slot, (one) => {
        if (!bareJudge) return { verdict: equipVerdict(character, one, content(), gear, values) };
        const power = bareJudge.of(one);
        return { verdict: powerVerdict(power.change), power };
      });
    }
    return bareSlots.get(item.slot)(bareItem(item));
  };
  // In the simplified mode, what the Kowadło's next upgrade gives an item
  // the character can wear: its own Moc after it (`item`) and the change
  // against now (`change`), for the line on the Kowadło's part of its card
  // (the author, 12.12.2026: „I pewnie wiele innych spraw, poszukaj ich”).
  /** @param {any} item @param {any} view */
  const withAnvilPower = (item, view) => {
    const next = view.anvil?.next;
    if (!judge || !next || !wearable(item)) return view;
    const now = judge.of(item).item;
    const after = judge.of({ ...item, upgrade: next.level }).item;
    return { ...view, anvil: { ...view.anvil, next: { ...next, power: { item: after, change: after - now } } } };
  };
  // The character with its hired companions where the Osada is on, for who
  // of them can put each bag item on (teamOf in market.js, as the
  // Targowisko asks it).
  const team = settlementOn() ? teamOf(row) : null;
  const companions = team?.companions ?? [];
  // The bag, the newest first. With companions hired, who of them can put
  // each item on now (`wearers`, their ids) and from when the others can
  // (`wearFrom`, wearFromOf, as on the Targowisko's cards): wearFromOf names
  // every companion who cannot put it on now, so the others can; one pass
  // of the engine for each item, as the bag holds many. Then each
  // companion's verdict on the items it can put on now, as its page has them
  // (companionVerdicts: along its class's path at the character's levels),
  // for those it is better for than what it wears in their slot (the
  // author, 10.12.2026: „Niech różowe rogi pokazujące, że towarzysz może
  // założyć przedmiot pokazuje się tylko wtedy, gdy ten przedmiot jest
  // lepszy od założonego”).
  const bag = bagItems(player).reverse();
  // The worn items a saved set of the Zbrojownia keeps (`inSet` below):
  // taken off, they go back onto its rack and not into the bag, as their
  // cards say (#444, 17.12.2026).
  const kept = rackedIds(row);
  const wearing = new Map(
    companions.length > 0
      ? bag.map((item) => {
          const wearFrom = wearFromOf(item, team, content());
          return [item, { wearers: companions.filter((companion) => !wearFrom.some((from) => from.id === companion.id)).map((companion) => companion.id), wearFrom }];
        })
      : [],
  );
  const owner = { level: row.level, classLevel: row.class_level };
  const fitting = (companion) => bag.filter((item) => wearing.get(item)?.wearers.includes(companion.id));
  const companionVerdict = new Map(companions.map((companion) => [companion.id, keptVerdicts(companionVerdicts, companion, fitting(companion), owner, simple)]));
  const companionBare = new Map(companions.map((companion) => [companion.id, keptVerdicts(companionBareVerdicts, companion, fitting(companion), owner, simple)]));
  const { gold, ...resources } = walletOf(row);
  const weapon = combatant.weapon;
  const cosmetics = JSON.parse(row.cosmetics ?? '{}');

  return {
    // Its id: what the page keeps on the device for one character (the
    // chat's marks of what it read, chat-news.js) goes with it.
    id: row.id,
    name: row.name,
    // Its guild's tag, in square brackets beside its name (guilds.js), and its
    // crest, on the Ramka Sztandaru it wears.
    guildTag: player.guildTag ?? null,
    ...(player.guildCrest && { guildCrest: player.guildCrest }),
    // Its name in its frame's colour, or null (cosmetics.js).
    nameColor: nameColor(cosmetics, content()),
    classId: row.class_id,
    // The class goes by its evolution's name; the class itself stays a note
    // on the character card.
    className: classNameOf(character, content()),
    baseClassName: content().classesById[row.class_id].name,
    // The look: the portrait and the voice in fights, and the portrait's
    // skin tone.
    appearance: row.appearance,
    skin: row.skin ?? content().defaultSkin,
    level: row.level,
    xp: row.xp,
    xpToNext: xpToNext(row.level, content()),
    hoursToNext: Math.round(hoursToNext(row.level, row.xp, content()) * 100) / 100,
    classLevel: row.class_level,
    classXp: row.class_xp,
    classXpToNext: classXpToNext(row.class_level, content()),
    // The place opened early in the Sala prób (trial-hall.js), or null.
    earlyArea: earlyAreaOf(row),
    gold,
    systemPoints: row.system_points,
    // The Sklep Systemu (cosmetics.js): the cosmetics bought for Punkty
    // Systemu and those worn, the look of evolution worn (`form`: its
    // class's or an earlier form's id, or null for its current form's), and
    // whether the name shows in the frame's colour.
    cosmetics: { ...cosmeticsOf(cosmetics, content()), ...wornLook(cosmetics, character, content()) },
    // The looks of evolution the Skórki tab offers (formLooksView): its
    // class's own and each form of its line, with their names and class
    // levels; none before the first evolution.
    formLooks: formLooksView(character, content()),
    // Punkty Czasu: 1 point skips 1 minute of a wait (time.js). One more
    // comes every `minutes` from `since`; the page counts them up the same way.
    timePoints: row.time_points,
    timePointsGain: { since: row.time_points_at, minutes: content().balance.timePoints.generateMinutes },
    // Today's time in the game and the Punkty Czasu it gave (993 A,
    // play-time.js), under the Punkty Czasu in the wallet (994).
    play: playView(storedPlay(row), now, content()),
    resources,
    position: row.position,
    hp,
    maxHp,
    // While resting, the page counts HP up the same way the server does. A
    // camp upgrade that sped up resting since hp_at changes the pace at `at`.
    regen: !restsDuring(activity)
      ? null
      : {
          hp: row.hp,
          since: row.hp_at,
          perMinute: regenPerMinute(maxHp, totals.vitality, content(), rest.bonus),
          change: rest.change && { at: rest.change.at, perMinute: regenPerMinute(maxHp, totals.vitality, content(), rest.change.bonus) },
        },
    mana: values.mana,
    maxMana: values.mana,
    // An evolution tried below its class level on the test version opens
    // its tab too, and so does the Osada opened by "Testuj Osadę".
    // The Rdzeń opens with the first guardian of the Labirynt beaten (855 A).
    features: [
      ...new Set([
        ...unlockedFeatures(row.level, content(), row.class_level, keptLevel(row)),
        ...(row.evolution ? ['evolution'] : []),
        ...(settlementTest(row) ? content().unlocks.filter((unlock) => unlock.feature === 'settlement').map((unlock) => unlock.id) : []),
        ...(labyrinthOn() && coreOf(row).open ? ['core'] : []),
      ]),
    ],
    // The Rdzeń at a glance, once it is open (core.js): its sockets and how
    // many are free, the Odłamki and the gem set in it.
    core: labyrinthOn() && coreOf(row).open ? coreSummary(row) : null,
    // Whether the character has the Osada (the narrator's Osada chapter).
    settlementOpen: settlementOpen(row),
    // The Targowisko for "Wystaw na Targowisku" on the bag's cards: its
    // numbers and the offers open now (bagMarket in market.js), or null
    // before it opens.
    market: placeOpen(row, 'market') ? bagMarket(row, player.marketEnds ?? [], now) : null,
    // The names the game does not allow or the author ordered changed, of
    // the character, its account and the guild it leads (refused-names.js):
    // the page asks for new ones, and nothing else goes on until they are
    // there. [{ kind, name }], the name as it was.
    renames: player.renames ?? [],
    // The one change of the name the Ustawienia offer, and the System's
    // word after it gave the character a new name itself.
    canRename: !row.name_changed,
    nameNotice: noticeForIos(row.name_notice ?? null),
    // An order of the Osada that can be delivered now lights its tab.
    settlementWaiting: osada || Boolean(grounds),
    // With the Bractwa module (#366), what waits on the Teren Bractw and
    // what in the Osada itself.
    ...(grounds !== null && { brotherhoodsWaiting: grounds, osadaWaiting: osada }),
    huntDurations: huntDurations(row.level, content()),
    // The Kultywacja's tab of the Walka (cultivation.js), or null before its
    // unlock: its level always, its plans for whoever may meditate (the
    // character at home or at a work, an Awatar), and the meditations going on.
    cultivation: cultivationView(player),
    // The Trudna wyprawa's creatures and rewards (629 A), and the Piekielna's
    // (the author, 19.11.2026), from the level each opens at; null before it.
    hardHunt: challengeOpen(true, rowLevels(row), content()) ? challengeMode(true, row.level, content()) : null,
    hellHunt: challengeOpen('hell', rowLevels(row), content()) ? challengeMode('hell', row.level, content()) : null,
    // Szybkie Polowania left today (hunts.js), or null below their level.
    quickHunts: quickHuntsView(row, now),
    // The next longer exploration and its level, for the hint under the slider.
    huntNext: nextHuntUnlock(row.level, content()),
    // The Stajnia's mount, which shortens the wait under the slider too and
    // may help in the fights or at work (stable.js in the engine), or null.
    mount: mountFor(row),
    // What the brotherhoods' oak gives outside the glade (oak.js), or null.
    oak: withMark(oakView(row, now), row, now),
    // A short mark of the companions who would go along on an exploration
    // now, for the Walka screen to ask for the threat again when they
    // change (companionsKey in hunts.js), or null for none.
    companionsKey: companionsKey(player, now, !activity && hp >= maxHp),
    // The companions who wait wounded and would not go along now
    // (woundedWaiting in hunts.js), or null.
    woundedCompanions: woundedWaiting(player, now),
    // The wanted poster in hand, for its strip on the Walka screen, or null.
    wanted: wantedInHand(row),
    freePoints: freePoints(character, content()),
    // The simplified mode (1690 A, 1692 B, 1693 A): switched in Ustawienia,
    // off at first.
    simpleMode: simple,
    // The Umiejętności tab: the choices, the skills learned and the Skill Points.
    skills: skillsView(character, content(), values.mana, values.wisdomForce, 1 + values.critPower, values.skillPower, values.summonForce),
    // The evolution taken, or the two to choose from at class level 50.
    evolution: evolutionPanel(character, content(), equipped),
    // On the test version, a test evolution can be undone (evolutions.js).
    evolutionUndo: Boolean(row.evolution_undo),
    // The free reset of the stat points after an evolution, while the player
    // has not decided: all the points there will be to give out again, from
    // the character's levels, the class's levels and events.
    evolutionReset: row.evolution_reset && spent > 0 && givenAnew(row) ? pointSources(character, content()) : null,
    canResetPoints: givenAnew(row) && (freeReset(character, content()) || (row.oblivion_scrolls ?? 0) > 0) && spent > 0,
    // The Zwoje Niepamięci it holds (989): each resets the points once, free,
    // past the level of the free reset; `resetWithScroll`, whether "Wyzeruj
    // punkty" takes one now.
    oblivionScrolls: row.oblivion_scrolls ?? 0,
    resetWithScroll: !freeReset(character, content()) && (row.oblivion_scrolls ?? 0) > 0,
    stats: content().stats.map((stat) => ({
      id: stat.id,
      name: stat.name,
      effect: stat.combat,
      total: totals[stat.id],
      sources: sources[stat.id],
      gives: shares[stat.id],
      ...countedStat(stat.id, moved),
    })),
    // Where the players give the points by hand (stat-points.js): what the
    // sliders and the Statystyki show of them.
    ...(statsByHandOn() && { giving: givingView(player, character, sources, now) }),
    combat: {
      damage: `${values.damageMin}–${values.damageMax}`,
      damageKind: weapon.category === 'physical' ? t('fizyczne') : t('magiczne, {element}', { element: content().elementsById[weapon.element].name }),
      reduction: Math.round(values.reduction * 100),
      // The Odporność na magię's share off magic damage (#193), in per cent
      // to a tenth.
      magicResist: Math.round(values.magicResist * 1000) / 10,
      maxHp,
      maxMana: values.mana,
      // The Moc of the simplified mode's Statystyki (1692 B), only then.
      ...(judge && { power: judge.now }),
      // From the first evolution, where the forms part, a short mark of the
      // character as it stands in a fight: „Średnio w walce” is counted only
      // when the Statystyki ask for it (getRealDamage), once for each mark.
      ...(character.evolution && { mark: damageMark(combatant) }),
      // What the next class level adds to both, without any points: the
      // current form's (classLevelRate in the engine).
      perClassLevel: classLevelRate(character, content()),
      // The Parametry dodatkowe window: the total armour, the chances with
      // their ratings, the magic resistance (preview.js); the HP at rest at the
      // Ognisko's pace of now.
      extra: extraValues(character, equipped, content(), { rest: rest.change?.bonus ?? rest.bonus }),
    },
    equipment: Object.fromEntries(
      content().slots.map((slot) => {
        const item = equipped.find((candidate) => candidate.equippedSlot === slot.id);
        return [
          slot.id,
          item ? { ...withAnvilPower(item, toItem(item)), ...(judge && !slot.locked && { power: { item: judge.worn(slot.id) } }), ...(kept.has(item.id) && { inSet: true }) } : null,
        ];
      }),
    ),
    // The kinds of weapons, off-hands and armour its gear takes, its class's
    // or its form's own (gearLists, 988: the Nekromanta's kostury), for what
    // the pages say it can wear (classFits in the client).
    gear: Object.values(gearLists(gearKey(row.class_id, row.evolution, content()), content())).flat(),
    // With why the character cannot wear one now, if it cannot, as "Załóż"
    // refuses it (equipBlock in the engine): for the list of a slot's items.
    // One above the level lock has no verdict: no fight would count it.
    // With companions hired, who of them can put it on now (`wearers`) and
    // from when the others can (`wearFrom`), for the frame on its card (the
    // author, 2.12.2026: „Zrób ramkę w plecaku wokół dostępnych przedmiotów
    // dla towarzyszy”), and who of those it is better for (`betterFor`), for
    // the corners around its tile; and each of those's verdict on it
    // (`companionVerdicts`), for the folds of what it would give each of them
    // on its card (a player's idea through the author, 11.12.2026: „jakie
    // staty daje to towarzyszom żeby nie musieć wchodzić w ekwipunek każdego
    // z towarzyszy”).
    bag: bag.map((item) => {
      const block = equipBlock(item, gearKey(row.class_id, row.evolution, content()), row.class_level, content(), row.level);
      const wear = wearing.get(item);
      const counted = block !== 'item_level' && wearable(item);
      const power = judge && counted ? judge.of(item) : null;
      const bare = counted ? bareOn(item) : null;
      return {
        ...withAnvilPower(item, toItem(item)),
        verdict: block === 'item_level' || (judge && !power) ? null : power ? powerVerdict(power.change) : verdict(item),
        ...(power && { power }),
        ...(bare && { bare }),
        ...(block && { equipBlock: block }),
        ...(wear && {
          ...wear,
          betterFor: wear.wearers.filter((id) => companionVerdict.get(id)?.[item.id] === 'better'),
          companionVerdicts: Object.fromEntries(wear.wearers.map((id) => [id, companionVerdict.get(id)?.[item.id] ?? null])),
          companionBare: Object.fromEntries(wear.wearers.filter((id) => companionBare.get(id)?.[item.id]).map((id) => [id, companionBare.get(id)[item.id]])),
        }),
      };
    }),
    // The companions those ids name, with the names of their classes or
    // forms, for the frame on the bag item's card (wearersFrame in
    // market.js); none without companions.
    team: team ? teamView(team, { wear: false }) : [],
    // The herbs in the bag, which take none of its places (29.11.2026), and
    // the potions, which take them by the stack.
    herbs: bagHerbs(row, sellBonus),
    potions: bagPotions(row, sellBonus),
    // The gems and ores of Górnictwo, which take no room in it.
    minerals: bagMinerals(row, sellBonus),
    // The fish of Rybołówstwo, the crops of Rolnictwo and the dishes of
    // Gotowanie in the Spiżarnia, which take no room in it either (1057,
    // 1058, 1059), and the meal at work (cooking.js), or null.
    pantry: bagPantry(row),
    meal: mealView(row),
    // The pieces of one potion a tile of the bag's Mikstury tab shows (they
    // take no places since 15.12.2026, #337; the name from when herbs took
    // places too).
    herbStack: content().professionRules.stack,
    bagUsed: bagPlaces(player),
    bagCapacity: bagCapacity(levels, content(), spacePlaces('bag', Boolean(player.bagSpace), content())),
    // The Sklep Systemu's Rozszerzenia (1633 A, 1634 A; shop.js): whether
    // the character has the Większy Plecak and the Dłuższa kolejka budowy
    // and its account the Większa Skrzynia Konta, and the Skrzynia Konta's
    // places for it (chestSlots).
    space: { bag: Boolean(player.bagSpace), queue: Boolean(player.queueSpace), chest: Boolean(player.chestSpace), chestSlots: chestSlots(player, now) },
    // The Profesje tab, or null while it is hidden or locked (professions-view.js),
    // with the Awatar Systemu and, once the Warsztat or the Szlifiernia is
    // open, the Przechowalnia of what they made, the newest first, each as
    // the bag shows it (storage.js; no favourites there), and whether what
    // they make goes into the bag while it has room (`toBag`, 30.11.2026)
    // rather than there.
    professions: professions && {
      ...professions,
      avatar: avatarView(player, now),
      // The queues of orders (work-orders.js): the character's and each
      // Awatar's.
      queue: queueView(player, (order) => activityView(order, row.level, now), now),
      // The share sooner every work of the professions ends (guild-lab.js,
      // workHaste), said on their screens (gracz (poz. 135), 3.12.2026: 8 h
      // of herbs ending in 7 h 12 min): the Laboratorium Gildii's Mechanika's
      // and the mount's (`work` of `mount` above) together, with the guild's Opiekun's
      // (`keeperHaste`).
      haste: workHaste(player),
      ...(row.keeper_work && { keeperHaste: row.keeper_work }),
      // The share of its minutes a work begun now gives its profession: the week's, a side
      // Intelekt's and the Kultywacja's (workGains in professions.js), for what the order says
      // it brings.
      xpShare: weekFactorFor(row, now, 'profession-xp') * (1 + sideStats(character, totals, content()).professionXp) * (1 + (cultivationWork(row)?.share ?? 0)),
      ...((professions.workshop || professions.jewelcrafting) && {
        storage: { items: (player.stored ?? []).map(itemOf).reverse(), toBag: Boolean(row.made_to_bag) },
      }),
    },
    // The keys to the gates of the Skraj Wszechświata (edge-keys.js), with their words; a
    // character that has none is told nothing of them.
    ...keysView(row),
    camp: campView(player, levels, now),
    // The winter camp of Szczodre Gody (1044.3) and the camp's looks
    // (winter.js, campLooksView): `winterCamp` in December, else null;
    // `winterLook`, the boards under snow (December, or the switch earned by
    // all the calendar's windows and on); `winterLookSwitch`, that switch in
    // the Ustawienia, null until earned; `campDecorations`, the camp's
    // decorations owned for good, each on the board or turned off.
    ...campLooksView(row, now),
    // What the Sklep Systemu sells only until some day (limited-goods.js):
    // each cosmetic's id, price and the Polish midnight it leaves at, the
    // soonest first, for its tab „Limitowane” and the labels on its cards;
    // the same for every character.
    limitedGoods: limitedGoodsNow(now),
    // Its standing goods cheaper now, on a Friday (friday-sale.js), for the
    // tab „Przecenione” and their cards; the same for every character too.
    loweredGoods: loweredGoodsNow(now),
    // Andrzejki's fortune evening and the omens running (andrzejki.js, 1082
    // C): the card on the Walka screen and the line by the week; null
    // outside them.
    andrzejki: andrzejkiView(row, now),
    // The Niebo życzeń (newyear.js): whether its two days are on, for the
    // fireworks over the camp's and the Osada's boards, and the wishes
    // running, for their lines by the week; null outside them.
    newyear: newYearOfCharacter(row, now),
    // The Skrzynia Konta's padlock while the character is below the level
    // it opens at (chestLock), for the camp's board; absent once it opens.
    ...(chestLock(row) && { chestLock: chestLock(row) }),
    // The Stół rozbiórki: materials, parts and the queue (crafting.js).
    crafting: craftingView(row, levels, now),
    // The Zwoje ochronne made in the Warsztat for the Kowadło.
    scrolls: row.scrolls,
    steadyScrolls: row.steady_scrolls ?? 0,
    // Every scroll it holds as goods (1061): for the Targowisko, the
    // Wymiana, the Skrzynia Konta and the Prośby Gildii.
    scrollGoods: Object.entries(scrollsOf(row)).map(([id, count]) => ({ id, name: scrollById(id).name, description: scrollById(id).description, count })),
    // The creatures met in fights, by id: the others are shadows on the
    // lists of an inner region's dangers.
    met: JSON.parse(row.met ?? '[]'),
    // The creatures whose trophies the character holds (#343, trophies.js):
    // none without the Bractwa module or the Chata.
    trophies: heldTrophies(JSON.parse(row.discovered ?? '{}'), content()),
    // The inner regions and lands whose Bestiariusz chest is open for their
    // lists as they are now (bestiary.js).
    bestiary: openedChests(JSON.parse(row.bestiary ?? '[]'), content()),
    // The Encyklopedia's chests ready to open, for the top bar's light
    // (encyclopedia.js).
    encyclopedia: { ready: readyChests(JSON.parse(row.discovered ?? '{}'), JSON.parse(row.encyclopedia ?? '[]'), content()) },
    // The potions for a time still working (potions.js).
    buffs: activeBuffs(player, now),
    // The narrator's daily, weekly and monthly quests (quests.js).
    quests: withWinterQuests(questsView(questsNow(player, now), now, questContentHere(), JSON.parse(row.met ?? '[]'), row.level), row, now),
    // The narrator's cards seen so far, or null for a character made before
    // the introduction (tutorial.js).
    tutorial: row.tutorial === null ? null : JSON.parse(row.tutorial),
    // With the Kulki Systemu of an exploration under way, or the Kulki
    // Profesji of a work of the character's own: when they come, never
    // what they give (orbs.js, profession-orbs.js). `echo`: one waits at the
    // exploration's end, unless somebody invades it (invasions.js).
    activity: withOrbs(withEcho(activityView(activity, row.level, now, row.class_level), echoAhead(activity, player.echoFrom)), orbsView(activity, row, now) ?? workOrbsView(activity, row, now)),
    // How many allies the character has in its Przymierze, 0 outside one
    // and in a party of one waiting for an answer to its invitation: an
    // exploration of a member that would set out without the echoes when
    // the Przymierze itself did not load asks first (screens/party.js,
    // partyEchoes).
    allies: Math.max(0, (player.partyMembers ?? 0) - 1),
    // The week of the year and the three after it, for the line on the
    // Walka screen and the sheet Tygodnie, with the notice of a new week not
    // told yet (weeks.js), or null where the weeks are off.
    week: weekOfCharacter(row, now),
    serverTime: now,
  };
}

// With the tag of last week's best guild, in gold wherever a guild's tag
// shows (380 C): asking for it the first time in a new week freezes the
// Sława of the week before (guild-fame.js). And the Punkty Sławy's best
// character of last week, its name in gold, with the character's reward
// waiting (fame.js, 760 A), the week before closed the same way. And the
// lands' banners of the week, by land, for every land's card (1200 A,
// guild-lands.js), raised first by championOf when the week is new. And
// how many Skrzynie Bossa the character may open, for the dot of the
// Postrach Krainy's tab in the Walka (world-boss.js, 24.11.2026). And how
// many achievements reached wait for their rewards, for the dot on Postać
// and on its "Osiągnięcia" (achievements.js, 3.12.2026): asked beside the
// rest, so the answer comes no later, and only here and in the
// Osiągnięcia's own answers, not with every action (the page keeps it).
// And the day's Znak dnia in every land, for the lands' places (1583,
// day-signs.js), the same for everyone until the Polish midnight. And what the guild's
// Opiekun has to tell the character: that it is hungry, or what its last rage took
// (guild-keeper.js).
export async function getCharacter(context) {
  const { player } = await requirePlayer(context);
  const [champion, banners, fame, worldBossChests, waiting] = await Promise.all([
    championOf(context.env.DB, context.now),
    bannersNow(context.env.DB, context.now),
    fameNotice(context.env.DB, player.row.id, context.now),
    worldBossChestCount(context.env.DB, player.row, context.now),
    achievementsWaiting(context.env.DB, player.row, context.now),
  ]);
  // None yet: the week may be new, and championOf has just raised them.
  const landBanners = Object.keys(banners).length > 0 ? banners : await bannersNow(context.env.DB, context.now);
  return json({ character: characterView(player, context.now), championTag: champion?.tag ?? null, fame, landBanners, daySigns: daySigns(context.now, content()), worldBossChests, achievementsWaiting: waiting, invasionNews: player.invasionNews, ...(guildKeeperOn() && { keeperNews: player.keeperNews }), ...(houseOn() && { houseNews: houseNews(player, context.now) }) });
}

// A character's numbers as a rival on the Arena sees them (#473; the
// author, 18.12.2026, of a rival whose armour came from its professions:
// „daj graczom wgląd na Arenie w statystyki przeciwnika”): its combat
// values as its own Statystyki and Parametry dodatkowe show them, the
// armour with what it comes from, and the eight stats with their points
// from the class, the character's points, the professions, the gear and the
// Rdzeń. Only in a fight, no longer on the character's card (#479; a
// player: „To był ten jedyny rąbek tajemnicy kto jak buduje postać”, and
// the author: „zrobię tak by to było widoczne dopiero w trakcie walki”).
const profileStats = (/** @type {any} */ view) => {
  const { combat } = view;
  const { armor, magicResist, dodge, crit, speed } = combat.extra;
  return {
    maxHp: combat.maxHp,
    maxMana: combat.maxMana,
    damage: combat.damage,
    damageKind: combat.damageKind,
    armor: { total: armor.total, equipment: armor.equipment, stats: armor.stats, trait: armor.trait, core: armor.core },
    magicResist: magicResist.total,
    dodge: dodge.chance,
    crit: crit.chance,
    speed,
    attributes: view.stats.map((/** @type {any} */ stat) => ({ id: stat.id, name: stat.name, total: stat.total, sources: stat.sources })),
  };
};

// A fighter's numbers as it goes into a fight on the Arena (#479), kept
// with the fight's log for its playback (pvp-arena.js): the same numbers
// it fights with (#469).
export const fightStats = (/** @type {any} */ player, /** @type {number} */ now) => profileStats(characterView(player, now));

// GET /api/profile/:name: another player's character as everyone may see
// it, from a tap on its name in the chat: its look, levels, what it wears
// and the skills it has learned, with its account's role in the chat and
// the account's other characters (#388).
export async function characterProfile(context) {
  const db = context.env.DB;
  const key = nameKey(String(context.params.name ?? ''));
  // The session, who looks, and the character with its account's columns, in
  // one go with the database. Those columns in a question of their own: with
  // the character's they would pass D1's 100 columns of one result
  // (migration 0203). Its seen_at stands for the character's.
  const { session, read } = await requirePlayableWith(context, (id) => [
    db.prepare(`SELECT ${OF_SESSION.id} AS id`).bind(id),
    db.prepare(`SELECT login, google_sub, chat_moderator, chat_veteran, seen_at FROM users WHERE id = ${BY_NAME.account}`).bind(key),
    // What it says of itself (descriptions.js), to the session bound as ?2.
    characterDescriptionAsked(db, BY_NAME.id, OF_SESSION.account.replace('?1', '?2'), key, id),
    ...playerStatements(db, BY_NAME, key),
  ]);
  const [looks, accounts, described, ...rows] = read;
  const own = looks.results[0]?.id ? looks.results[0] : null;
  const account = accounts.results[0];
  const player = await playerOf(db, rows, account);
  if (!player) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci.');
  const found = { ...rows[0].results[0], ...account };
  const view = characterView(player, context.now);
  // Another character of the same account is the player's own.
  const mine = found.user_id === session.userId;
  // The rest does not wait for one another: its guild and the guild of the
  // one who looks, with its invitation there; the player's other characters
  // (#388; the author, 16.12.2026: „Wchodząc na profil gracza (postaci)
  // powinna być opcja podejrzenia innych jego postaci”), the oldest first,
  // each as a row of the Znajomi shows one: its class, its name in its colour
  // and its level; a tap opens its card; its badges and title; whether the
  // one who looks is its friend (community.js) or has blocked its trades.
  const asOther = own && !mine;
  const [guild, viewerGuild, invited, others, heroes, worldBossTitle, relation, tradeBlocked] = await Promise.all([
    guildOf(db, found.id),
    asOther ? guildOf(db, own.id) : null,
    asOther
      ? db
          .prepare('SELECT 1 FROM guild_invites WHERE guild_id = (SELECT guild_id FROM guild_members WHERE character_id = ?) AND character_id = ?')
          .bind(own.id, found.id)
          .first()
      : null,
    db.prepare(`SELECT name, class_id, level, cosmetics FROM characters WHERE user_id = ? AND id != ? AND ${OWN_CHARACTERS} ORDER BY id`).bind(found.user_id, found.id).all(),
    badgesOf(db, found.id, context.now),
    worldBossTitleOf(db, found, context.now),
    asOther ? relationTo(db, own.id, found.id, context.now) : null,
    tradeBlockOf(db, session.userId, found.user_id),
  ]);
  // "Zaproś do gildii" (the author: "w karcie postaci powinno być Zaproś do
  // gildii, jeśli jeszcze nie ma"): for the leader or a deputy of a guild, or
  // whoever else takes people in (guild-rights.js),
  // to a character of another player in no guild that has the Społeczność;
  // 'sent' once its invitation waits (guilds.js, inviteToGuild).
  const guildInvite =
    !guild && mayIn(viewerGuild, 'recruit', context.now) && isUnlocked('community', found.level, content()) ? (invited ? 'sent' : 'can') : null;
  const worn = (item) =>
    item && {
      name: item.name,
      base: item.base,
      slot: item.slot,
      slotName: item.slotName,
      level: item.level,
      upgrade: item.upgrade,
      // The Zaklinaczka's stars, after its upgrade ("+10 ★★").
      ...(item.stars ? { stars: item.stars } : {}),
      rarity: item.rarity,
      rarityName: item.rarityName,
      color: item.color,
      properties: item.properties,
      // The gem set in it, which its numbers include (the author,
      // 13.11.2026: „Spraw by w karcie postaci (jak gracz podgląda innego
      // gracza) wyswietlalo sie jaki kamień jest oprawiony w przedmiocie”),
      // with its numbers without the gem and with it, as on the item's own
      // card (906 B).
      ...(item.gem ? { gem: item.gem, gemProperties: item.gemProperties } : {}),
      classNames: item.classNames,
      // Everything its own card tells, the Tier first (#365; the author,
      // 15.12.2026: „Niech pokazuje na karcie postaci jak się sprawdza
      // przedmiot danej osoby wszystko włącznie z tierem tego
      // przedmiotu”): the forms it is for or not for, what wearing it
      // asks for, and what Żelisław and the Pustelnik did to it. Not the
      // scrapper's price, which is its owner's.
      tier: item.tier,
      ...(item.formNames ? { formNames: item.formNames } : {}),
      ...(item.exceptNames ? { exceptNames: item.exceptNames } : {}),
      classLevel: item.classLevel,
      wearLevel: item.wearLevel,
      ...(item.raised ? { raised: true } : {}),
      ...(item.leveled ? { leveled: true } : {}),
      ...(item.lowered ? { lowered: true } : {}),
    };
  return json({
    profile: {
      id: found.id,
      name: view.name,
      // The title of an achievement it wears (achievements.js, 1036.3 B).
      title: titleText(found),
      // What it says of itself (descriptions.js), or null, and whether the
      // one who looks may say it: the character's player while it plays it,
      // once the character has the Społeczność.
      description: descriptionView(described.results[0], { env: context.env, userId: session.userId }),
      canDescribe: own?.id === found.id && isUnlocked('community', found.level, content()),
      classId: view.classId,
      className: view.className,
      appearance: view.appearance,
      skin: view.skin,
      // The evolution's portrait (art.js), once the character has one.
      evolution: view.evolution.current?.id ?? null,
      // The frame, the background, the aura and the pet of its portrait,
      // and its name's colour from the frame (cosmetics.js).
      frame: view.cosmetics.frame,
      background: view.cosmetics.background,
      aura: view.cosmetics.aura,
      pet: view.cosmetics.pet,
      // The outfit worn (skórka), in place of its class's look, or the look
      // of evolution worn (its class's or an earlier form's id).
      outfit: view.cosmetics.outfit,
      form: view.cosmetics.form,
      nameColor: view.nameColor,
      level: view.level,
      classLevel: view.classLevel,
      role: chatRole(context.env, found),
      ...veteranPart(context.env, found),
      // Its guild, by name, tag and crest (guilds.js), or null.
      guild: guild && { id: guild.id, name: guild.name, tag: guild.tag, ...crestOf(guild) },
      // Its Chata to look into, with its Wystrój (house.js), null without one;
      // nothing of it where HOUSE is off.
      ...(houseOn() && { house: houseOnCard(player, context.now) }),
      // Its badges of the Bohaterowie tygodnia of the week before (1198 A,
      // guild-heroes.js), worn the whole week, whatever its guild now.
      heroes: heroes.map((kind) => badgeView(kind, found.appearance)),
      // The title of a fallen World Boss it wears for a week (1224 A,
      // world-boss.js), or null.
      worldBossTitle: worldBossTitle?.text ?? null,
      guildInvite,
      others: others.results.map((row) => ({
        name: row.name,
        classId: row.class_id,
        level: row.level,
        nameColor: nameColor(JSON.parse(row.cosmetics ?? '{}'), content()),
      })),
      relation: mine ? { state: 'self' } : relation,
      tradeBlocked,
      // „Zagraj w karty” (908.1): a live card match, while its player is in
      // the game now (card-duel.js); never with one's own characters.
      cardDuel: !mine && duelOpen(found, context.now),
      // The Rdzeń once open, with the gem set in it (the author, 10.12.2026:
      // „Na karcie postaci nie pokazuje się teraz kamień oprawiony w Rdzeń a
      // powinien”), in its slot's place.
      equipment: content().slots.map((slot) => ({
        slot: slot.id,
        slotName: slot.name,
        item: worn(view.equipment[slot.id]),
        ...(slot.id === 'core' && view.core ? { core: { gem: view.core.gem ?? null } } : {}),
      })),
      // Each with what its card on the Umiejętności tab tells, in this
      // character's numbers, for a tap on it (a player, 29.11.2026:
      // „gdyby dałoby sie kliknac w skill wyswietlalo by jego opis”).
      skills: view.skills.pools.flatMap((pool) =>
        pool.options
          .filter((skill) => skill.state === 'main' || skill.state === 'second')
          .map(({ id, name: skillName, from, style, description, brief, strong, weak, level, maxLevel, state, effect, next, cost }) => ({
            id,
            name: skillName,
            from,
            style,
            description,
            // The simplified mode's short card (#299), for a viewer in it.
            brief,
            strong,
            weak,
            level,
            maxLevel,
            path: state,
            effect,
            next,
            cost,
          })),
      ),
      // For the author only (1019, the author: „1019 tak”): the character's
      // own numbers as its player sees them, to check what players report
      // (as the HP after a new level, 16.11.2026). Anyone else gets none.
      ...(isAuthor(context.env, session.user) && {
        inspect: {
          hp: view.hp,
          maxHp: view.maxHp,
          mana: view.mana,
          maxMana: view.maxMana,
          damage: view.combat.damage,
          damageKind: view.combat.damageKind,
          realDamage: realDamage(fighterOf(player), content()),
          reduction: view.combat.reduction,
          stats: view.stats.map((stat) => ({ name: stat.name, total: stat.total })),
          freePoints: view.freePoints,
          gold: view.gold,
          timePoints: view.timePoints,
          systemPoints: view.systemPoints,
          activity: view.activity && { kind: view.activity.kind, place: view.activity.areaName ?? view.activity.placeName ?? null, endsAt: view.activity.endsAt },
          seenAt: found.seen_at ?? null,
        },
      }),
    },
  });
}

// A new character starts without gear: its first comes from the hunts. The
// narrator gives it Time Points, and an abandoned camp some gold and wood
// (data/balance.json: timePoints.start, startingSupply).
export async function createCharacter(context) {
  const session = await requirePlayable(context);
  const body = await readJson(context.request);
  const name = validateName(body.name);
  const cls = typeof body.classId === 'string' ? content().classesById[body.classId] : undefined;
  if (!cls) throw new ApiError(400, 'invalid_class', 'Wybierz klasę postaci.');
  const appearance = validAppearance(body.appearance);
  const skin = body.skin === undefined ? content().defaultSkin : validSkin(body.skin);

  const db = context.env.DB;
  await refuseOrdered(db, ['character', 'account'], { userId: session.userId }, name);
  if (await accountNameTaken(db, name, session.userId)) throw accountNameError();
  const max = content().balance.account.characters;
  const full = () => new ApiError(409, 'characters_full', `Masz już ${max} postaci. Usuń jedną z nich, żeby stworzyć nową.`);
  const [counted, played, parked] = await db.batch([
    db.prepare(`SELECT COUNT(*) AS count FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS}`).bind(session.userId),
    db.prepare("SELECT 1 FROM characters WHERE user_id = ? AND role = 'player'").bind(session.userId),
    db.prepare("SELECT 1 FROM characters WHERE user_id = ? AND role = 'parked'").bind(session.userId),
  ]);
  if (counted.results[0].count >= max) throw full();
  // The test version's introduction makes its character while the player's
  // own waits parked, and no other until that one is back (testing.js).
  if (played.results.length > 0 && parked.results.length > 0) throw new ApiError(409, 'parked', PARKED_TEXT);

  await refuseLookAlike(db, name);
  await refuseHeld(context, session.userId, name);
  const character = { classId: cls.id, level: 1, classLevel: 1, points: {}, position: cls.position };
  const hp = playerCombatant({ character, equipped: [], name }, content()).maxHp;
  const now = context.now;
  const supply = content().balance.startingSupply;
  // Another server's characters are numbered from a million of its own
  // (server 2's from two; tools/servers.mjs), so that no number is on two of
  // them: a phone keeps its marks by it. The game's own go on as ever.
  const first = Number(thisServer()) * 1000000;
  try {
    // Only while the account has room, checked first (the code review of
    // 12.11.2026): of two creations at once with one place left, the second
    // set aside the character the first had just made, and made none, so
    // the account was left with no character to play.
    await atomically(db, [
      assertion(db, `(SELECT COUNT(*) FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS}) < ?`, [session.userId, max]),
      // The character played until now waits aside, with its exploration or
      // work going on.
      ...setAside(db, session.userId, now),
      // Punkty Systemu earned while the account had no character to play,
      // for the e-mail confirmed (email.js), come with the new one. The
      // statement counts the room again, so two taps at once cannot make a
      // character over the limit.
      db
        .prepare(
          `INSERT INTO characters (${first ? 'id, ' : ''}user_id, role, name, name_key, class_id, appearance, skin, position, hp, hp_at, created_at, gold, resources, time_points, time_points_at, points, tutorial, system_points)
           SELECT ${first ? `(SELECT MAX(COALESCE(MAX(id), 0) + 1, ${first}) FROM characters), ` : ''}?, 'player', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', (SELECT system_points_waiting FROM users WHERE id = ?)
           WHERE (SELECT COUNT(*) FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS}) < ?`,
        )
        .bind(
          session.userId, name, nameKey(name), cls.id, appearance, skin, cls.position, hp, now, now,
          supply.gold, JSON.stringify(supply.resources), content().balance.timePoints.start, now, newPoints(), session.userId, session.userId, max,
        ),
      db.prepare("UPDATE users SET system_points_waiting = 0 WHERE id = ? AND EXISTS (SELECT 1 FROM characters WHERE user_id = ? AND role = 'player')").bind(session.userId, session.userId),
    ], full);
  } catch (error) {
    if (String(error?.message).includes('name_key')) throw new ApiError(409, 'name_taken', 'To imię nosi już inna postać w grze. Wybierz inne.');
    throw error;
  }
  const player = await loadPlayer(db, session.userId);
  if (!player) throw full();
  await settleQuests(db, player, now);
  if (!session.user.skipTutorials) return json({ character: characterView(player, now) }, 201);
  // "Pomijaj objaśnienia narratora" on the account (tutorial.js): the new
  // character starts as after "Pomiń wprowadzenie", its first steps played.
  // Should they fail, the character is made all the same, and the page
  // passes the introduction itself (narrator.js).
  await skipIntroduction(db, session.userId, now).catch((error) => console.error(error));
  return json({ character: characterView(await loadPlayer(db, session.userId), now) }, 201);
}

const PARKED_TEXT = 'Najpierw wróć do swojej postaci w „Testuj samouczki”.';

// The statements that set the character the account plays aside: it keeps
// its exploration or work, which go on (the author's 176 A), and its live
// Wymiana ends, as the trade needs the character played (trades.js).
function setAside(db, userId, now) {
  return [
    tradesEnded(db, userId, now),
    db.prepare("UPDATE characters SET role = 'aside' WHERE user_id = ? AND role = 'player'").bind(userId),
  ];
}

// GET /api/characters: the account's characters to choose the one to play,
// each with its look, levels and what it is doing, how many the account
// may have, and the name of the one parked for the test version's
// introduction.
export async function listCharacters(context) {
  const session = await requirePlayable(context);
  const db = context.env.DB;
  const own = `SELECT id FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS}`;
  // The count of every class reads every character of the game, so only the
  // screens that lead to the creation of a character ask for it (?with=
  // classes; 1031, the load test: the Postać tab asked it at each visit).
  const withClasses = new URL(context.request.url).searchParams.get('with') === 'classes';
  const [rows, works, avatarWorks, avatar2Works, parked, perClass] = await db.batch([
    // What the busts show and nothing else of the rows: whole they are tens of
    // kilobytes each, read at every visit of the Postać tab (24.12.2026).
    db
      .prepare(`SELECT id, name, class_id, appearance, skin, evolution, cosmetics, level, class_level, role FROM characters WHERE user_id = ? AND ${OWN_CHARACTERS} ORDER BY id`)
      .bind(session.userId),
    db.prepare(`SELECT * FROM activities WHERE character_id IN (${own})`).bind(session.userId),
    // The Awatar Systemu's profession work, for the time over each bust on
    // the Postać tab (screens/character.js, 0.2.27).
    db.prepare(`SELECT character_id, kind, ends_at FROM avatar_activities WHERE character_id IN (${own})`).bind(session.userId),
    // And the second Awatar's (1066).
    db.prepare(`SELECT character_id, kind, ends_at FROM avatar2_activities WHERE character_id IN (${own})`).bind(session.userId),
    db.prepare("SELECT name FROM characters WHERE user_id = ? AND role = 'parked'").bind(session.userId),
    // All the game's characters of each class, played or set aside, for the
    // creation screen (the author: "po to by gracz wiedział jakiej klasy może
    // brakować w grze komuś (w przyszlosci) do druzyny, jaka jest popularna").
    ...(withClasses ? [db.prepare(`SELECT class_id, COUNT(*) AS count FROM characters WHERE ${OWN_CHARACTERS} GROUP BY class_id`)] : []),
  ]);
  const activities = new Map(works.results.map((row) => [row.character_id, row]));
  const avatars = new Map(avatarWorks.results.map((row) => [row.character_id, { kind: row.kind, endsAt: row.ends_at }]));
  const avatars2 = new Map(avatar2Works.results.map((row) => [row.character_id, { kind: row.kind, endsAt: row.ends_at }]));
  const counts = new Map((perClass?.results ?? []).map((row) => [row.class_id, row.count]));
  return json({
    characters: rows.results.map((row) => ({
      id: row.id,
      name: row.name,
      classId: row.class_id,
      className: classNameOf({ classId: row.class_id, evolution: row.evolution, appearance: row.appearance }, content()),
      appearance: row.appearance,
      skin: row.skin ?? content().defaultSkin,
      evolution: content().evolutionsById[row.evolution] ? row.evolution : null,
      // The outfit worn (skórka), or the look of evolution worn, for its bust.
      ...lookOfRow(row),
      level: row.level,
      classLevel: row.class_level,
      played: row.role === 'player',
      activity: activityView(activities.get(row.id) ?? null, row.level, context.now, row.class_level),
      avatarActivity: avatars.get(row.id) ?? null,
      avatar2Activity: avatars2.get(row.id) ?? null,
    })),
    max: content().balance.account.characters,
    parked: parked.results[0]?.name ?? null,
    ...(withClasses && { classes: Object.fromEntries(content().classes.map((cls) => [cls.id, counts.get(cls.id) ?? 0])) }),
  });
}

// POST /api/characters/choose { id }: the account plays that character of
// its own from now on, and the one played until then waits aside. Punkty
// Systemu earned while the account played none come with the chosen one.
export async function chooseCharacter(context) {
  const session = await requirePlayable(context);
  const body = await readJson(context.request);
  const db = context.env.DB;
  const chosen = Number.isInteger(body.id)
    ? await db.prepare(`SELECT id, role FROM characters WHERE id = ? AND user_id = ? AND ${OWN_CHARACTERS}`).bind(body.id, session.userId).first()
    : null;
  if (!chosen) throw new ApiError(404, 'no_character', 'Nie ma takiej postaci na Twoim koncie.');
  if (chosen.role === 'player') return json({ ok: true });
  if (await db.prepare("SELECT 1 FROM characters WHERE user_id = ? AND role = 'parked'").bind(session.userId).first()) throw new ApiError(409, 'parked', PARKED_TEXT);
  await db.batch([
    ...setAside(db, session.userId, context.now),
    db
      .prepare("UPDATE characters SET role = 'player', system_points = system_points + (SELECT system_points_waiting FROM users WHERE id = ?), version = version + 1 WHERE id = ? AND role = 'aside'")
      .bind(session.userId, chosen.id),
    db.prepare("UPDATE users SET system_points_waiting = 0 WHERE id = ? AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND role = 'player')").bind(session.userId, chosen.id),
  ]);
  return json({ ok: true });
}

// POST /api/character/name { name, paid }: the new name, checked as a new
// character's is; the chat's messages it wrote take it too. A character
// whose name the game does not allow (refused-names.js) must take one, and any character
// may change its name once in the Ustawienia for free (the author:
// "jednorazowo, po czym opcja się blokuje"); the change the filter forces
// does not count. Every next change costs chat.names.price Punkty Systemu
// (#434, the author, 17.12.2026: "Wprowadźmy też możliwość zmiany nazwy
// postaci [...] za Punkty Systemu. Powiedzmy 100 Punktów Systemu"), paid
// only when the page asked to pay (`paid`), so no tap pays unawares, and
// only from the row as it was read, the points won in the game first.
// The name may change during an exploration: nothing there depends on it.
export async function renameCharacter(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const words = content().chat.names;
  const { row } = player;
  const forced = player.renames.some((one) => one.kind === 'character');
  const price = forced || !row.name_changed ? 0 : words.price;
  if (price > 0 && body.paid !== true) throw new ApiError(409, 'name_locked', withPoints(words.locked, price));
  const name = validateName(body.name);
  if (name === row.name) throw new ApiError(409, 'same_name', words.same);
  if (row.system_points < price) throw new ApiError(409, 'not_enough_points', withPoints(words.poor, price, row.system_points));
  const db = context.env.DB;
  await refuseOrdered(db, ['character', 'account'], { userId: session.userId }, name);
  await refuseLookAlike(db, name, row.id);
  if (await accountNameTaken(db, name, session.userId)) throw accountNameError();
  await refuseHeld(context, session.userId, name);
  const pay = price > 0 ? ', system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?))' : '';
  try {
    await atomically(db, [
      ...(price > 0
        ? [assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT system_points FROM characters WHERE id = ?) >= ?', [row.id, row.version, row.id, price])]
        : // Free only while the name still waits: the author may give it back.
          forced
          ? [assertion(db, "EXISTS (SELECT 1 FROM refused_names WHERE kind = 'character' AND subject_id = ? AND ended_at IS NULL)", [row.id])]
          : []),
      db
        .prepare(`UPDATE characters SET name = ?, name_key = ?, name_changed = name_changed + ?, name_notice = NULL${pay}, version = version + 1 WHERE id = ?`)
        .bind(name, nameKey(name), forced ? 0 : 1, ...(price > 0 ? [price, price] : []), row.id),
      ...(forced ? [...nameEverywhere(db, row.id, session.userId, row.name, name), endWait(db, 'character', row.id, 'changed', context.now)] : nameShown(db, row.id, name)),
    ]);
  } catch (error) {
    if (String(error?.message).includes('name_key')) throw new ApiError(409, 'name_taken', 'To imię nosi już inna postać w grze. Wybierz inne.');
    throw error;
  }
  return json({ character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// POST /api/character/name/seen: the player read the System's word about
// the name it gave the character.
export async function nameNoticeSeen(context) {
  const { session, player } = await requirePlayer(context);
  await context.env.DB.prepare('UPDATE characters SET name_notice = NULL WHERE id = ?').bind(player.row.id).run();
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

// The new week of the year told on the page (weekOfCharacter in weeks.js):
// not told again until the next one. The character's version stays, as
// for the name's notice, so no action of the same moment is refused.
export async function weekNoticeSeen(context) {
  const { session, player } = await requirePlayer(context);
  const { startsAt } = weekAt(context.now, content());
  await context.env.DB.prepare('UPDATE characters SET week_seen = ? WHERE id = ? AND COALESCE(week_seen, 0) < ?').bind(startsAt, player.row.id, startsAt).run();
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

const validAppearance = (id) => {
  if (typeof id !== 'string' || !content().appearancesById[id]) throw new ApiError(400, 'invalid_appearance', 'Wybierz wygląd postaci.');
  return id;
};

// The look can change at any time, also during an exploration: it changes
// nothing but the portrait and the voice.
export async function setAppearance(context) {
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const appearance = validAppearance(body.appearance);
  await context.env.DB.prepare('UPDATE characters SET appearance = ?, version = version + 1 WHERE id = ?').bind(appearance, player.row.id).run();
  const updated = { ...player, row: { ...player.row, appearance, version: player.row.version + 1 } };
  return json({ character: characterView(updated, context.now) });
}

const validSkin = (id) => {
  if (typeof id !== 'string' || !content().skinsById[id]) throw new ApiError(400, 'invalid_skin', 'Wybierz kolor skóry.');
  return id;
};

// The skin tone changes the portrait only, so it too can change at any time.
export async function setSkin(context) {
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const skin = validSkin(body.skin);
  await context.env.DB.prepare('UPDATE characters SET skin = ?, version = version + 1 WHERE id = ?').bind(skin, player.row.id).run();
  const updated = { ...player, row: { ...player.row, skin, version: player.row.version + 1 } };
  return json({ character: characterView(updated, context.now) });
}

// "Usuń postać" (once "Zacznij od nowa"): the character, its items, hunt, reports and messages in
// the chat are removed; the account stays, with its other characters, what
// it hides in the chat and its silence there (chat.js), and the player
// chooses another character or creates a new one.
export async function deleteCharacter(context) {
  const { player } = await requirePlayer(context);
  const db = context.env.DB;
  await db.batch(characterRemoval(db, player.row.id, context.now));
  return json({ ok: true });
}

// The rows that outlive the characters `which` (SQL after `character_id`,
// with `binds`), kept with the id made negative, as the purchases are: the
// database gives the highest id of a removed character again. The goods
// they put in the Skrzynia Konta join their account's no one's pieces of
// each good (character 0, chest.js), as one character's goods are a row to
// a good.
export const detachedRows = (db, which, binds) => [
  ...['chest_items', 'lottery_draws', 'gift_codes_used', 'discord_wins'].map((table) =>
    db.prepare(`UPDATE ${table} SET character_id = -character_id WHERE character_id ${which}`).bind(...binds),
  ),
  db
    .prepare(
      `INSERT INTO chest_goods (user_id, character_id, kind, good, count, traded)
       SELECT user_id, 0, kind, good, SUM(count), SUM(traded) FROM chest_goods WHERE character_id ${which} GROUP BY user_id, kind, good
       ON CONFLICT (user_id, character_id, kind, good) DO UPDATE SET count = count + excluded.count, traded = traded + excluded.traded`,
    )
    .bind(...binds),
  db.prepare(`DELETE FROM chest_goods WHERE character_id ${which}`).bind(...binds),
  // Its donations to the Siedziba Gildii stay with the guild (guild-seat.js),
  // no one's own: summed with those of a character removed before with the
  // same id.
  db
    .prepare(
      `INSERT INTO guild_seat_donations (guild_id, character_id, week, building_id, gold, resource)
       SELECT guild_id, -character_id, week, building_id, gold, resource FROM guild_seat_donations WHERE character_id ${which}
       ON CONFLICT (guild_id, character_id, week, building_id) DO UPDATE SET gold = gold + excluded.gold, resource = resource + excluded.resource`,
    )
    .bind(...binds),
  db.prepare(`DELETE FROM guild_seat_donations WHERE character_id ${which}`).bind(...binds),
  // So does the Sława it brought its guild in the weeks gone (the members'
  // ranking, guild-members.js).
  db
    .prepare(
      `INSERT INTO guild_member_fame (guild_id, character_id, week, beast, expedition, trials, requests, exchange, war, lands, help)
       SELECT guild_id, -character_id, week, beast, expedition, trials, requests, exchange, war, lands, help FROM guild_member_fame WHERE character_id ${which}
       ON CONFLICT (guild_id, character_id, week) DO UPDATE SET beast = beast + excluded.beast, expedition = expedition + excluded.expedition,
         trials = trials + excluded.trials, requests = requests + excluded.requests, exchange = exchange + excluded.exchange, war = war + excluded.war,
         lands = lands + excluded.lands, help = help + excluded.help`,
    )
    .bind(...binds),
  db.prepare(`DELETE FROM guild_member_fame WHERE character_id ${which}`).bind(...binds),
  // What it did for its guilds by weeks shows on its card alone (guild-deeds.js).
  db.prepare(`DELETE FROM guild_member_weeks WHERE character_id ${which}`).bind(...binds),
  // Its seats in the fives of the Mapa za Bramą and the great chests it
  // opened (guild-map.js); a five it set out in goes on with its copy.
  db.prepare(`DELETE FROM guild_five_members WHERE character_id ${which}`).bind(...binds),
  db.prepare(`DELETE FROM guild_map_chests WHERE character_id ${which}`).bind(...binds),
];

// The Rdzeń at a glance (characterView): its sockets, those free, the
// Odłamki and its gem.
function coreSummary(row) {
  const core = coreOf(row);
  return {
    open: true,
    sockets: coreSockets(row.level, content()),
    free: freeSockets(core, row.level, content()),
    shards: core.shards,
    gem: gemView(core.gem, content()),
    // The gem waiting for the character's return (settlePendingGems).
    ...(core.pendingGem && { pendingGem: gemView(core.pendingGem, content()) }),
  };
}

// The statements that remove a character with all it has, at `now`.
export function characterRemoval(db, id, now) {
  return [
    db.prepare('DELETE FROM friends WHERE character_id = ? OR friend_id = ?').bind(id, id),
    db.prepare('DELETE FROM gifts WHERE sender_id = ? OR receiver_id = ?').bind(id, id),
    db.prepare('DELETE FROM trades WHERE from_id = ? OR to_id = ?').bind(id, id),
    // Its posts in the talks with the author go with its messages, and their
    // topics know it (insight-topics.js).
    ...talksRemoval(db, 'character_id', id),
    // Its posts in its guilds' Forums the same (guild-topics.js).
    ...forumRemoval(db, 'character_id', id),
    db.prepare('DELETE FROM chat_reports WHERE message_id IN (SELECT id FROM chat_messages WHERE character_id = ? OR recipient_id = ?)').bind(id, id),
    // Its tags in the chat, and the tags in its messages (mentions.js).
    db.prepare('DELETE FROM chat_mentions WHERE character_id = ? OR message_id IN (SELECT id FROM chat_messages WHERE character_id = ? OR recipient_id = ?)').bind(id, id, id),
    db.prepare('DELETE FROM chat_messages WHERE character_id = ? OR recipient_id = ?').bind(id, id),
    // The guest book of its Chata (house-visits.js).
    booksGone(db, '= ?', id),
    db.prepare('DELETE FROM chat_closed WHERE character_id = ? OR other_id = ?').bind(id, id),
    db.prepare('DELETE FROM reports WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM activities WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM hunt_runs WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM avatar_activities WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM avatar2_activities WHERE character_id = ?').bind(id),
    // Its queues of orders and the places it bought for them (work-orders.js).
    db.prepare('DELETE FROM work_orders WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM work_places WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM items WHERE character_id = ?').bind(id),
    // What waits in its Przechowalnia (storage.js).
    db.prepare('DELETE FROM storage_items WHERE character_id = ?').bind(id),
    // The Artefakty of its Skrytka Rdzenia (core.js).
    db.prepare('DELETE FROM core_artifacts WHERE character_id = ?').bind(id),
    // Its live card matches, ended as lost (card-duel.js), before its rows go.
    ...duelRemoval(db, '= ?', [id]),
    // Its cards, deck and matches of the Talia Systemu (cards.js).
    ...cardRemoval(db, '= ?', [id]),
    db.prepare('DELETE FROM buildings WHERE character_id = ?').bind(id),
    // Its Większy Plecak and Dłuższa kolejka budowy (cosmetics.js): not for
    // a new character given its id.
    db.prepare('DELETE FROM bag_space WHERE character_id = ?').bind(id),
    db.prepare('DELETE FROM queue_space WHERE character_id = ?').bind(id),
    // Its place of the brotherhoods (brotherhood-place.js).
    db.prepare('DELETE FROM brotherhood_places WHERE character_id = ?').bind(id),
    // The gifts from the Bractwa it has not taken (fresh-start.js).
    db.prepare('DELETE FROM standing_gifts WHERE character_id = ?').bind(id),
    // Its fireworks in the sky of New Year's Eve (newyear.js).
    db.prepare('DELETE FROM newyear_fireworks WHERE character_id = ?').bind(id),
    // Its tickets of the Loteria not drawn yet (casino.js).
    db.prepare('DELETE FROM lottery_tickets WHERE character_id = ?').bind(id),
    ...marketRemoval(db, '?', [id]),
    ...partyRemoval(db, '?', [id]),
    // Its signature under a bet of its guild not begun yet (guild-bet.js).
    betsLeft(db, '?', [id]),
    ...guildRemoval(db, '?', [id], now),
    // Its applications to guilds (guild-applications.js).
    applicationsOf(db, '?', [id]),
    // Its purchases of Punkty Systemu stay for the bookkeeping, detached
    // (the id made negative), as its id may be given again (payments.js).
    db.prepare('UPDATE purchases SET character_id = -character_id WHERE character_id = ?').bind(id),
    // So do the items it put in the Skrzynia Konta (for the account's other
    // characters, no one's own any more: chest.js), the Loteria draw it won
    // and the gift codes it took for the account (11.11.2026): else a new
    // character given its id would take them as its own.
    ...detachedRows(db, '= ?', [id]),
    // The names taken off it (refused-names.js) stay as the record, detached
    // the same way.
    db.prepare("UPDATE refused_names SET subject_id = -subject_id, ended_at = COALESCE(ended_at, ?), outcome = COALESCE(outcome, 'removed') WHERE kind = 'character' AND subject_id = ?").bind(now, id),
    db.prepare('DELETE FROM characters WHERE id = ?').bind(id),
  ];
}

// `scroll`: a Zwój Niepamięci goes with it (989), only while there is one.
// `prefs`: its small settings changed with it (setAutoPoints).
async function savePoints(context, player, points, { scroll = false, prefs = null } = {}) {
  const kept = pointsJson(player.row, points);
  const result = await context.env.DB.prepare(
    `UPDATE characters SET points = ?, ${scroll ? 'oblivion_scrolls = oblivion_scrolls - 1, ' : ''}${prefs ? 'prefs = ?, ' : ''}version = version + 1 WHERE id = ? AND version = ?${scroll ? ' AND oblivion_scrolls > 0' : ''}`,
  )
    .bind(kept, ...(prefs ? [prefs] : []), player.row.id, player.row.version)
    .run();
  if (result.meta.changes !== 1) {
    throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  }
  const updated = {
    ...player,
    row: { ...player.row, points: kept, version: player.row.version + 1, ...(prefs && { prefs }), ...(scroll && { oblivion_scrolls: player.row.oblivion_scrolls - 1 }) },
  };
  return json({ character: characterView(updated, context.now) });
}

// The points a request gives, { stat: whole number }, with their sum, or a
// refusal.
function pointsAsked(body) {
  const added = body?.points;
  const invalid = new ApiError(400, 'invalid_points', 'Nieprawidłowy podział punktów.');
  if (added === null || typeof added !== 'object' || Array.isArray(added)) throw invalid;
  let total = 0;
  for (const [stat, value] of Object.entries(added)) {
    if (!Object.hasOwn(content().statsById, stat) || !Number.isSafeInteger(value) || value < 0) throw invalid;
    total += value;
  }
  return { added, total, invalid };
}

// POST /api/character/points/anew { points } or { auto: true }: all the
// points given anew, once, on the day the players began to give them by hand
// (stat-points.js): every one of them, by the sliders or by the class
// („Rozdaj według klasy”). Kept beside the old ones, which an exploration
// begun before the change still counts (hunts.js). The free reset an
// evolution left waiting is this one.
export async function givePointsAnew(context) {
  if (!statsByHandOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const { row } = player;
  const state = anewState(row, player.activity, context.now);
  if (state === null || state === 'quiet') throw new ApiError(409, 'points_given', 'Te punkty są już rozdane.');
  if (state !== 'now') throw new ApiError(409, state === 'loot' ? 'loot_first' : 'busy', state === 'loot' ? 'Najpierw odbierz łupy z wyprawy, a potem rozdaj punkty na nowo.' : 'Punkty rozdasz na nowo po tej wyprawie.');
  const character = engineCharacter(row);
  let points;
  if (body?.auto === true) points = character.points;
  else {
    const { added, total } = pointsAsked(body);
    const pool = earnedPoints(character, content());
    if (total > pool) throw new ApiError(400, 'not_enough_points', 'Nie masz tylu wolnych punktów.');
    if (total < pool) throw new ApiError(400, 'points_left', 'Najpierw rozdaj wszystkie punkty.');
    points = Object.fromEntries(Object.entries(added).filter(([, value]) => value > 0));
  }
  const kept = anewJson(row, character, points, context.now);
  const result = await context.env.DB.prepare(
    "UPDATE characters SET points = ?, evolution_reset = 0, version = version + 1 WHERE id = ? AND version = ? AND json_extract(points, '$.anew') IS NULL AND NOT EXISTS (SELECT 1 FROM activities WHERE character_id = ? AND kind = 'hunt')",
  )
    .bind(kept, row.id, row.version, row.id)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ character: characterView({ ...player, row: { ...row, points: kept, evolution_reset: 0, version: row.version + 1 } }, context.now) });
}

// POST /api/character/points/auto-always { on }: „Rozdawaj punkty
// automatycznie” on the Statystyki (autoPointsOn), kept with the character.
// Switched either way the points stay where they went, as with the
// simplified mode (setSimpleMode).
export async function setAutoPoints(context) {
  if (!statsByHandOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  if (typeof body?.on !== 'boolean') throw new ApiError(400, 'invalid_settings', 'Nieprawidłowe ustawienie.');
  const { row } = player;
  if (body.on === autoPointsOn(row)) return json({ character: characterView(player, context.now) });
  if (body.on && freePoints(engineCharacter(row), content()) > 0) requireNotExploring(player, context.now);
  const prefs = JSON.stringify({ ...prefsOf(row), autoPoints: body.on });
  // With the switch turned on or still on, as it counts: by the class.
  const { points } = engineCharacter(body.on ? { ...row, prefs } : row);
  if (givenAnew(row)) return savePoints(context, player, points, { prefs });
  const result = await context.env.DB.prepare('UPDATE characters SET prefs = ?, version = version + 1 WHERE id = ? AND version = ?').bind(prefs, row.id, row.version).run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ character: characterView({ ...player, row: { ...row, prefs, version: row.version + 1 } }, context.now) });
}

export async function spendPoints(context) {
  const { player } = await requireBuildPlayer(context);
  const { added, total, invalid } = pointsAsked(await readJson(context.request));

  const character = engineCharacter(player.row);
  const points = { ...character.points };
  for (const [stat, value] of Object.entries(added)) if (value > 0) points[stat] = (points[stat] ?? 0) + value;
  if (total === 0) throw invalid;
  if (!(total <= freePoints(character, content()))) {
    throw new ApiError(400, 'not_enough_points', 'Nie masz tylu wolnych punktów.');
  }
  return savePoints(context, player, points);
}

// POST /api/character/points/preview (#533): what the points chosen on the
// stats screen and not given yet would add, for each stat on its own
// (pointGains in the engine), in the keys of a stat's `gives`. Nothing is
// saved; points the character no longer has are refused as by "Zatwierdź".
// Where the players give the points by hand also `values`, the HP, the
// damage, the armour (and the mana) with them, for the sliders' foot.
export async function previewPoints(context) {
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const { added, total } = pointsAsked(body);
  const { row } = player;
  const equipped = equippedItems(player);
  const state = anewState(row, player.activity, context.now);
  const anew = state !== null && state !== 'quiet';
  const character = engineCharacter(row);
  // The points given anew start from none.
  const base = anew ? { ...character, points: {} } : character;
  if (!(total <= freePoints(base, content()))) {
    throw new ApiError(400, 'not_enough_points', 'Nie masz tylu wolnych punktów.');
  }
  const gains = pointGains(base, equipped, added, content());
  if (!statsByHandOn()) return json({ gains, each: nextPointGains(base, equipped, added, content(), gains) });
  // The sliders' numbers with the points chosen, beside those of now
  // (pointValues in the engine): of a character that gives them anew, those
  // of the spread by its class, by which it counts until then.
  const points = { ...base.points };
  for (const [stat, value] of Object.entries(added)) points[stat] = (points[stat] ?? 0) + value;
  const from = pointValues(character, equipped, content());
  // The mana where Mądrość is one of the class's own.
  const wise = ownStatsOf(character, content()).includes('wisdom');
  const to = pointValues({ ...base, points }, equipped, content()).filter((one) => one.id !== 'mana' || wise);
  return json({ values: to.map((one) => ({ ...one, from: from.find((other) => other.id === one.id)?.value ?? one.value })), ...(!anew && { gains, each: nextPointGains(base, equipped, added, content(), gains) }) });
}

// The character as its fights take it, at full HP.
const fighterOf = (player) => playerCombatant({ character: engineCharacter(player.row), equipped: equippedItems(player), name: player.row.name }, content());

// A short mark of what „Średnio w walce” hangs on (realDamageKey): the same
// mark, the same number.
const damageMark = (combatant) => createRng(realDamageKey(combatant)).int(0, 2 ** 30).toString(36);

// GET /api/character/real-damage: „Średnio w walce” of the Statystyki, what the
// character takes on average from a usual creature between two moves of it
// (realDamage in the engine). Counted here and not with every answer, as its fights take some
// milliseconds: the page asks once for each mark of the character.
export async function getRealDamage(context) {
  const { player } = await requirePlayer(context);
  return json({ realDamage: realDamage(fighterOf(player), content()) });
}

export async function autoPoints(context) {
  const { player } = await requireBuildPlayer(context);
  const character = engineCharacter(player.row);
  if (freePoints(character, content()) === 0) {
    throw new ApiError(400, 'no_free_points', 'Nie masz wolnych punktów.');
  }
  return savePoints(context, player, autoDistribute(character, content()));
}

// POST /api/character/points/reset: every point given out back in the pool,
// free as long as freeReset in the engine says, and then for a Zwój
// Niepamięci (989).
export async function resetPoints(context) {
  const { player } = await requireBuildPlayer(context);
  const free = freeReset({ level: player.row.level, classLevel: player.row.class_level }, content());
  if (!free && (player.row.oblivion_scrolls ?? 0) <= 0) {
    const { freeResetMaxLevel, freeResetBelowClass } = content().balance.progression;
    throw new ApiError(
      403,
      'reset_locked',
      freeResetBelowClass === undefined
        ? `Darmowe zerowanie punktów jest dostępne do poziomu ${freeResetMaxLevel}. Na wyższych poziomach do zerowania potrzebny jest Zwój Niepamięci.`
        : t('Darmowe zerowanie punktów kończy się na {level}. poziomie klasy. Od tego poziomu potrzebny jest Zwój Niepamięci.', { level: freeResetBelowClass }),
    );
  }
  // With „Rozdawaj punkty automatycznie” on they would go out again at once:
  // who takes them back gives them by hand.
  const prefs = autoPointsOn(player.row) ? JSON.stringify({ ...prefsOf(player.row), autoPoints: false }) : null;
  return savePoints(context, player, {}, { scroll: !free, prefs });
}

// Counts of Moc for many items at once, for `who`: the character ('me') or one
// of its companions by id (the Targowisko's lists, market-pages.js). `of` an
// item it can put on: its Moc and the change from what is worn; `worn` a
// slot's Moc, null where nothing is worn there; `now` the wearer's, with the
// gear an item for the slot is set beside; `key`, all that these come from,
// the same as long as they are. `bare`, "Bez ulepszeń i kamieni": without what
// was put into the item or into the one worn in its place (bareItem), as the
// bag's arrows have it (bareOn in characterView), each slot's gear counted once
// for all its items. An item for an empty slot has nothing to be set beside,
// so it counts as it is either way.
export const powerCounter = (player, who = 'me', { bare = false } = {}) => counterOf(player, who === 'me' ? null : teamOf(player.row).companions.find((one) => one.id === who), bare);
// For a companion as teamOf gives it, or the character (`companion` null).
function counterOf(player, companion, bare) {
  const { row } = player;
  const levels = { level: row.level, classLevel: row.class_level };
  const character = companion ? null : engineCharacter(row);
  const gear = companion ? (companion.gear ?? []) : equippedItems(player);
  const judgeOf = (worn) => (companion ? companionPowers({ ...companion, gear: worn }, levels, content()) : powerJudge(character, worn, content()));
  const holds = (slot) => gear.some((one) => one.slot === slot);
  const judges = new Map();
  const judge = (slot) => {
    const stripped = bare && holds(slot) ? slot : null;
    if (!judges.has(stripped)) judges.set(stripped, judgeOf(stripped ? bareIn(gear, stripped) : gear));
    return judges.get(stripped);
  };
  return {
    key: JSON.stringify([bare, companion ?? character, companion ? levels : gear]),
    of: (item) => judge(item.slot).of(bare && holds(item.slot) ? bareItem(item) : item),
    worn: (slot) => (holds(slot) ? judge(slot).worn(slot) : null),
    now: (slot) => judge(slot).now,
  };
}

// The simplified mode's Moc of an item out of the bag (1690 A: the
// Targowisko's offers, the Skrzynia Gildii's and the Przechowalnia's items,
// asked for when one of them is unfolded, as the bag's items have theirs at
// once): for the character, where its class can wear it and its level
// lets it, what the item gives as the bag's do (`power`: characterPower),
// and so for each hired companion who can put it on now (`companions`, by
// id). `power` null where the character cannot wear it.
// Where something was put into the item or into one worn in its place, all of
// them without it too (`bare`, "Bez ulepszeń i kamieni"): the numbers of the
// Targowisko's lists of the same offer, as both come from counterOf.
export function itemPowers(player, item) {
  const { row } = player;
  const key = gearKey(row.class_id, row.evolution, content());
  const usable = canUse(item.base, key, content()) && !content().slotsById[item.slot]?.locked;
  const wears = usable && equipBlock(item, key, row.class_level, content(), row.level) !== 'item_level';
  const team = settlementOn() ? teamOf(row) : null;
  const cannot = team && team.companions.length > 0 ? wearFromOf(item, team, content()) : [];
  const wearers = (team?.companions ?? []).filter((companion) => !cannot.some((from) => from.id === companion.id));
  const counted = (bare = false) => ({
    power: wears ? characterPower(player, item, bare) : null,
    companions: Object.fromEntries(wearers.map((companion) => [companion.id, powerWith(counterOf(player, companion, bare), item)])),
  });
  const beside = [...(wears ? equippedItems(player) : []), ...wearers.flatMap((companion) => companion.gear ?? [])].filter((one) => one.slot === item.slot);
  return { ...counted(), ...(beside.length > 0 && [item, ...beside].some(isImproved) && { bare: counted(true) }) };
}

// The marks of items out of the bag, in their order, as the bag's items have
// theirs (characterView): each one's `verdict` against what its slot holds,
// by the Moc in the simplified mode (`power`), and the same without what was
// put into the two of them (`bare`), where something was. Null for one the
// character cannot wear.
export function itemMarks(player, items) {
  const { row } = player;
  const key = gearKey(row.class_id, row.evolution, content());
  const character = engineCharacter(row);
  const equipped = equippedItems(player);
  const simple = simpleOn(row);
  const valuesNow = lazily(() => combatValues(character, equipped, content()));
  const wearable = (item) => canUse(item.base, key, content()) && !content().slotsById[item.slot]?.locked && equipBlock(item, key, row.class_level, content(), row.level) !== 'item_level';
  const marked = (item, bare) => {
    if (simple) {
      const power = characterPower(player, item, bare);
      return { verdict: powerVerdict(power.change), power };
    }
    if (!bare) return { verdict: equipVerdict(character, item, content(), equipped, valuesNow()) };
    const gear = bareIn(equipped, item.slot);
    return { verdict: equipVerdict(character, bareItem(item), content(), gear, combatValues(character, gear, content())) };
  };
  return items.map((item) => {
    if (!wearable(item)) return { verdict: null };
    const worn = equipped.find((one) => one.slot === item.slot);
    return { ...marked(item, false), ...(worn && (isImproved(item) || isImproved(worn)) && { bare: marked(item, true) }) };
  });
}

// The Moc of an item for the character: its own, the change of the character's
// (`now`) and that of what its slot holds (null for an empty one); `bare`,
// without what was put into the two of them.
export const characterPower = (player, item, bare = false) => powerWith(counterOf(player, null, bare), item);
const powerWith = (counter, item) => ({ now: counter.now(item.slot), ...counter.of(item), worn: counter.worn(item.slot) });

// POST /api/character/simple { on }: the simplified mode (1690 A, 1692 B,
// 1693 A) on or off, kept with the character so that it holds on every
// device. While it is on, the free points go out by the class's path at once
// and, where what the class suggests has changed since, all of them go out
// anew (engineCharacter); switched either way, they are kept as the mode
// counted them, so the character is just as strong after it. Switched on
// where that moves its points, not while it is out exploring, as "Rozdaj
// według klasy" itself.
export async function setSimpleMode(context) {
  const { player } = await requirePlayer(context);
  const body = await readJson(context.request);
  if (typeof body?.on !== 'boolean') throw new ApiError(400, 'invalid_settings', 'Nieprawidłowe ustawienie.');
  const { row } = player;
  const prefs = JSON.stringify({ ...prefsOf(row), simple: body.on });
  // Its points as it counts now, and as the mode counts them, switched on
  // or still on. Until 23.12.2026 the points kept were those without the
  // mode's, so leaving the mode put a character back on the suggestion of
  // before, weaker and without a word (the audit of the statistics).
  const now = engineCharacter(row).points;
  const counted = body.on ? engineCharacter({ ...row, prefs }).points : now;
  const differ = (one, other) => Object.keys({ ...one, ...other }).some((stat) => (one[stat] ?? 0) !== (other[stat] ?? 0));
  if (body.on && differ(counted, now)) requireNotExploring(player, context.now);
  const points = (body.on || simpleOn(row)) && givenAnew(row) && differ(counted, pointsOf(row).points) ? pointsJson(row, counted) : null;
  const result = await context.env.DB.prepare(`UPDATE characters SET prefs = ?, ${points ? 'points = ?, ' : ''}version = version + 1 WHERE id = ? AND version = ?`)
    .bind(prefs, ...(points ? [points] : []), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) {
    throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  }
  const updated = { ...player, row: { ...row, prefs, ...(points && { points }), version: row.version + 1 } };
  return json({ character: characterView(updated, context.now) });
}
