// The Osada, part I (settlement.js in the engine): the view of the board
// and the residents, delivering and rejecting an order, and reforging an
// affix at the Zaklinaczka's. It opens at the settlement unlock's level
// (unlocks.json) where the deployment has it on (SETTLEMENT, features.js).
// Each change saves only if the character is as read (its version), so two
// taps make one. On the test version "Testuj Osadę" opens it below its
// level, puts everyone at one standing and brings new orders at once.

import {
  addCounts,
  addQuestProgress,
  affixesMark,
  bareItem,
  bestGear,
  brotherhoodPerk,
  brotherhoodPerks,
  campBonus,
  campLevels,
  classNameOf,
  craftedFor,
  createRng,
  deliverBlock,
  bondBonus,
  changedOnCompanion,
  companionClassName,
  companionForm,
  companionGearKey,
  companionStanding,
  companionGift,
  companionSkillLevel,
  companionSkills,
  companionStays,
  companionsGoingMost,
  companionsSetToGo,
  companionText,
  companionAt,
  companionPreview,
  companionPower,
  companionPowers,
  canUse,
  powerJudge,
  powerPerPoint,
  companionSlots,
  companionValues,
  companionBarePowers,
  companionBareVerdicts,
  companionBetterSlots,
  companionVerdicts,
  companionWearBlock,
  powerVerdict,
  deliverOrder,
  departing,
  drawCandidates,
  drawRumor,
  ownStories,
  evolutionChangePrice,
  evolutionChanges,
  evolutionName,
  evolvedSkills,
  gearKey,
  gearPower,
  statAsOf,
  statWeightsOf,
  anyMaterialStacks,
  DAILY,
  findOrder,
  fineGold,
  freeReset,
  goodStock,
  goodsOf,
  herbalistLevelGrowth,
  herbalistPremium,
  herbalistStock,
  relationDiscount,
  hireCost,
  imbueBlock,
  imbueCost,
  imbueEffect,
  imbueResist,
  imbueShare,
  imbuable,
  isAnyMaterial,
  itemName,
  itemView,
  materialView,
  materialsTaken,
  mugCost,
  orderGold,
  storiesFor,
  orderSystemPoints,
  plainWorth,
  orderRerolls,
  parseStack,
  pathResetCost,
  piecesOfRarity,
  placeUnlock,
  potionPrice,
  professionState,
  propertyName,
  rarityNeedView,
  regenPerMinute,
  reforgeBlock,
  reforgeChoices,
  reforgeCost,
  reforgeOptions,
  rejectOrder,
  rollUpgrade,
  rumorText,
  rumorToday,
  spentPoints,
  standingOf,
  standingReward,
  standingRewardsDue,
  statResetCost,
  timePointsOffer,
  chamberEntries,
  chamberRefusal,
  chamberTaken,
  putInChamber,
  recallable,
  recallUntil,
  staying,
  talkWith,
  talkedToday,
  toldPieces,
  tradePoints,
  tradeView,
  upgradedItem,
  takeOffCompanion,
  upgradedOnCompanion,
  wantsOf,
  wearFromOf,
  wearOnCompanion,
  withAffix,
  saleGold,
  settingMark,
  skillView,
  candidateRedraw,
  periodOrder,
  questPeriod,
  residentRelation,
  residentTable,
  WEEKLY,
  isWeekly,
  oakGem,
  oakParts,
  achievementOf,
  titleOf,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { trialHallView } from './trial-hall.js';
import { content, contentIn } from './content.js';
import { giftsLeft, giftsWaiting, oldPerksUntil, osadaOf, perksBy, pointsWith } from './fresh-start.js';
import {
  bagCapacityOf,
  bagItems,
  bagPlaces,
  itemsInSetting,
  requireNotInSetting,
  requireOffRack,
  requireSimple,
  characterView,
  keptAndLoaded,
  currentHp,
  engineCharacter,
  knowingCharacter,
  loadPlayer,
  placeOpen,
  questsNow,
  requireBuildPlayer,
  requireIdle,
  requirePlayer,
  requireUnworn,
  settlementBoard,
  settlementGoods,
  settlementReroll,
  settlementSwap,
  settlementSwaps,
  simpleOn,
} from './characters.js';
import { assertion, atomically, sameVersion } from './atomic.js';
import { toHex } from './encoding.js';
import { brotherhoodsOn, cardsOn, evolutionsOn, hermitQualityOn, placeOn, settlementOn } from './features.js';
import { lowerItem } from './hermit-level.js';
import { drawQualityAnew, keepQuality, qualityView } from './hermit-quality.js';
import { ApiError, json, readJson } from './http.js';
import { t } from './i18n.js';
import { wantedToKeep, wantedView } from './wanted.js';
import { osadaOakView } from './settlement-oak.js';
import { forgeView } from './forge.js';
import { ascensionView } from './ascension.js';
import { trialProgress } from './guild-trials.js';
import { sourceFamePoints, upgradeFamePoints } from './fame.js';
import { favoriteIds } from './favorites.js';
import { fallenGem, fallenGems, gemNamed, upgradeHand, upgradePayment, upgradePlan } from './inventory.js';
import { addTo } from './professions.js';
import { goodsAtHand, wantOfRarity } from './at-hand.js';
import { chestStocks, goodsOutOfChest } from './chest.js';
import { anvilDiscountWith } from './guild-lab.js';
import { counted, foreign, takenOff, teamOf, testMarket } from './market.js';
import { settlementTestsFor } from './test-mode.js';
import { stableView } from './stable.js';
import { tanneryView } from './tannery.js';
import { foodView } from './tavern-food.js';
import { chestGifts, giftWords, residentGiftsView } from './resident-gifts.js';
import { departedBefore } from './departed-before.js';
import { say } from '../engine/text.js';
import { weekFactorFor, weekFor } from './weeks.js';
import { residentHere } from './parlour.js';
import { leafOf, osadaOakOn, tradeAcorns, worthAcorn } from './oak.js';
import { afterOrder, afterTrade, tradeGain, withRelation } from './relations.js';
import { sellBonusAt } from './perks.js';

// A JSON path for a key with a hyphen or a colon ("iron-ore", "wolf-pelt:rare").
const jsonPath = (key) => `$."${key}"`;

const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');

// The column a kind of goods is kept in; the Warsztat's items are rows.
const COLUMNS = { herb: 'herbs', potion: 'potions', material: 'materials', resource: 'resources', part: 'parts', craft: 'crafted', fish: 'pantry', crop: 'pantry', dish: 'pantry', mineral: 'minerals' };

// The relations after a service: its resident's grows by its relationGain
// (withRelation in relations.js).
const grow = (row, stored, { resident, relationGain }, now) => withRelation(row, stored, { [resident]: relationGain }, now).relations;

// The levels a character's companions count at (1287 B, companionAt in the
// engine): its own level and class level.
export const ownerLevels = (row) => ({ level: row.level, classLevel: row.class_level });

// A hired companion as the Osada keeps it: the items it wears of a kind its
// form's gear no longer takes made into the gear's own (1289: „naprawić
// zmianę broni przy ewolucji”, as regearWorn in characters.js does for the
// character's), once the character's class level has brought it to that
// form; the rest as it was (its old level and XP too, which nothing reads).
function keptCompanion(companion, row) {
  const { gear } = companionAt(companion, ownerLevels(row), content());
  return gear === companion.gear ? companion : { ...companion, gear };
}

// The service each resident gives on the page, as the data names them: the
// board's orders, the reforging, the resets, the Karczma, the Chata
// zielarki, the Kuźnia or the Garbarnia; none for the others.
const serviceOf = (residentId) =>
  ['orders', 'reforge', 'hermit', 'tavern', 'herbalist', 'forge', 'tannery'].find((service) => content().settlement[service].resident === residentId) ?? null;

// What the row keeps of the Osada: reputation and relations by id, the
// board, a reforging's affixes waiting for the player's choice (`pending`),
// the changes of evolution made at the Pustelnik's and `test` once "Testuj
// Osadę" opened it below its level. Every key the game writes into the
// Osada must be named here, or the next save of the Osada drops it (a test
// in test/settlement-keys.test.js checks the keys hunts.js writes). The
// hired companions with their worn items made into their forms' own gear
// at the character's class level (keptCompanion), each with a story of its
// own (#318, ownStories), so the next save of the Osada keeps them so.
export function settlementOf(row) {
  const stored = osadaOf(row);
  return {
    reputation: stored.reputation ?? {},
    // With the glade: the standings of before, and whether their gifts were
    // taken (fresh-start.js).
    ...(stored.before && { before: stored.before }),
    ...(stored.gifted && { gifted: stored.gifted }),
    relations: stored.relations ?? {},
    board: stored.board ?? null,
    ...(stored.pending && { pending: stored.pending }),
    ...(stored.evolutionChanges && { evolutionChanges: stored.evolutionChanges }),
    ...(stored.rumor && { rumor: stored.rumor }),
    ...(stored.companions && { companions: Array.isArray(stored.companions) ? ownStories(stored.companions.map((companion) => keptCompanion(companion, row)), content()) : stored.companions }),
    ...(stored.dismissed && { dismissed: stored.dismissed }),
    // Those sent away not long ago, whole, to be called back (departedOf).
    ...(stored.departed && { departed: stored.departed }),
    // The new draws of the Karczma's candidates paid for this week (890 B).
    ...(stored.candidateDraws && { candidateDraws: stored.candidateDraws }),
    ...(stored.trade && { trade: stored.trade }),
    // The reputation the Garbarnia's trade gave today (tannery.js).
    ...(stored.tanneryTrade && { tanneryTrade: stored.tanneryTrade }),
    // The relation the Karczma's trade in food gave today (tavern-food.js).
    ...(stored.tavernTrade && { tavernTrade: stored.tavernTrade }),
    // The legendary materials bought from Wszebor on the day of the last
    // buy (#289, tanneryLegendaryOffer).
    ...(stored.tanneryLegendary && { tanneryLegendary: stored.tanneryLegendary }),
    // The Targowisko: the residents' goods bought today and this week, and
    // the reputation its trade gave today (market.js).
    ...(stored.market && { market: stored.market }),
    ...(stored.marketTrade && { marketTrade: stored.marketTrade }),
    // The Kuźnia: the Zwoje ochronne bought today and the relation and
    // reputation its trade gave today (forge.js).
    ...(stored.forge && { forge: stored.forge }),
    ...(stored.forgeTrade && { forgeTrade: stored.forgeTrade }),
    // The Stajnia's mount, by its stage (stable.js).
    ...(stored.mount && { mount: stored.mount }),
    // The Koło Fortuny's pool of the day in the Salon Gier (casino.js).
    ...(stored.casino && { casino: stored.casino }),
    // The last standing rewarded in each brotherhood (593 A and B).
    ...(stored.rewarded && { rewarded: stored.rewarded }),
    // The sołtys's wanted posters: the day's done and the one in hand
    // (wanted.js).
    ...(stored.wanted && { wanted: stored.wanted }),
    // The Punkty Czasu bought at the Pustelnik's on the day of the last buy
    // (timePointsOffer).
    ...(stored.timePoints && { timePoints: stored.timePoints }),
    // The items lying in the Pustelnik's Komora Czasu (#548,
    // time-chamber.js), out of the bag.
    ...(stored.chamber && { chamber: stored.chamber }),
    // The quality drawn at the Pustelnik's that waits for the player's choice
    // (hermit-quality.js).
    ...(stored.quality && { quality: stored.quality }),
    // The day of the last gift to each resident and the week of the last
    // present taken from each (resident-gifts.js, 818.1 and 818.2).
    ...(stored.gifts && { gifts: stored.gifts }),
    // The events met first in one case, so the next brings the other
    // (events.js: eventCase; Jagna once, then the Topielica, 817.1).
    ...(stored.events && { events: stored.events }),
    // The Bractwa's events met, with the choice made and what it gave, for
    // the hearts of the brotherhoods' masters (hunts.js: settlementAfterHunt;
    // likedOnTheWay in brotherhood-life.js; #366, 1810 A, 3380).
    ...(stored.meetings && { meetings: stored.meetings }),
    // What the privileges of the brotherhoods' oak remember (oak.js).
    ...(stored.oak && { oak: stored.oak }),
    ...(stored.test && { test: true }),
  };
}

// The change of evolution at the Pustelnik's, where the evolutions are on
// and the character has one: its price, what the one after it will cost at
// this level (the author, 27.12.2026: „pokazuj w grze obok pierwszej darmowej
// ile będzie kosztować kolejna zmiana też”) and the evolutions it can go to,
// by the names the character's look gives them. With a second form the
// change goes to another path's second form.
function evolutionChangeView(row, stored) {
  const character = engineCharacter(row);
  if (!evolutionsOn() || !character.evolution) return null;
  const changes = stored.evolutionChanges ?? 0;
  return {
    price: evolutionChangePrice(changes, character, content()),
    next: evolutionChangePrice(changes + 1, character, content()),
    current: classNameOf(character, content()),
    choices: evolutionChanges(character, content()).map((evolution) => ({ id: evolution.id, name: evolutionName(evolution, character.appearance) })),
  };
}

// How many affixes the Zaklinaczka offers at the character's relation.
const choicesOf = (stored) => reforgeChoices(stored.relations[content().settlement.reforge.resident] ?? 0, content());

// A reforging's affixes waiting for a choice, of an item the character
// still has, not reforged since (the Kowadło's upgrades do not matter);
// null without one. Since 12.11.2026 the item holds the first of them while
// it waits, and `old` keeps the affix it had (the code review: with the old
// affix kept until the choice, the item taken into the Skrzynia Konta and
// back, a new row the choice no longer finds, kept it, and the paid
// reforging was undone). Since 1.12.2026 a choice may wait on an item a
// hired companion wears (reforgeOnCompanion): it names the companion and
// the slot, and the item there is the one while it is reforged as many
// times with the affixes the reforging left it (affixesMark); none when the
// companion was dismissed or wears nothing or another item there, as for an
// item of the character's gone. Then `item` has the id the lists give it
// (companionItemId), `worn` is the item as the Osada keeps it, and
// `companion` the companion.
export function pendingOf(stored, items) {
  const waiting = stored.pending;
  if (!waiting) return null;
  if (waiting.companionId !== undefined) {
    const companion = hiredOf(stored).find((one) => one.id === waiting.companionId);
    const worn = companion?.gear.find((one) => one.slot === waiting.slot);
    if (!worn || (worn.reforged ?? 0) !== waiting.reforged || affixesMark(worn) !== waiting.mark) return null;
    return { item: { ...worn, id: companionItemId(companion.id, waiting.slot) }, worn, companion, ...waiting };
  }
  const item = items.find((candidate) => candidate.id === waiting.itemId);
  return item && (item.reforged ?? 0) === waiting.reforged ? { item, ...waiting } : null;
}

// The item as it was before a reforging waiting for a choice: with the
// affix it had (`old`), or as it is for one drawn before 12.11.2026, which
// kept it until the choice.
const beforeReforge = (pending, item = pending.item) => (pending.old ? withAffix(item, pending.affix, pending.old) : item);

// An affix as the item card shows it, with the Kowadło's upgrade.
const affixLabel = (item, index) => {
  const affix = upgradedItem(item, content()).affixes[index];
  return `${propertyName(affix.stat, content())}: +${affix.value}`;
};

// Every way into the Osada asks here first and names what it guards: a place of
// its board (data/settlement.json), or 'settlement' for what belongs to none of
// them. The places open one module after another (data/pace.json), each for
// itself, as placeOpen in characters.js says. "Testuj Osadę" opens them all.
export function requireOpen(row, place) {
  const unlock = content().unlocksById.settlement;
  if (!settlementOn() || !content().settlement) throw new ApiError(404, 'not_found', 'Osady jeszcze nie ma.');
  if (row.level < unlock.level && !settlementOf(row).test) throw new ApiError(403, 'locked', `Osadę odblokujesz na poziomie postaci ${unlock.level}.`);
  if (place !== 'settlement' && !placeOpen(row, place)) throw new ApiError(403, 'locked', placeLock(place));
}

// When a place still closed opens, in words.
export function placeLock(place) {
  const { name } = content().settlement.places.find((one) => one.id === place);
  const { level, classLevel } = placeUnlock(place, content());
  return level === undefined ? t('{name} otworzy się na {level}. poziomie klasy.', { name, level: classLevel }) : t('{name} otworzy się na {level}. poziomie postaci.', { name, level });
}

// The place where a resident of the Osada is met.
export const placeOf = (residentId) => content().settlement.places.find((place) => place.resident === residentId).id;

// A good's name on the board.
export function goodLabel({ kind, key }) {
  if (kind === 'herb') return content().herbsById[key].name;
  if (kind === 'potion') return content().potionsById[key].name;
  if (isAnyMaterial({ kind, key })) {
    const [name] = content().settlement.orders.anyMaterial[parseStack(key).rarityId];
    return name[0].toUpperCase() + name.slice(1);
  }
  if (kind === 'material') {
    const { label } = materialView(key, 1, content());
    return label[0].toUpperCase() + label.slice(1);
  }
  if (kind === 'resource') return content().resourcesById[key].name;
  if (kind === 'jewel') return t('{name} od jubilera', { name: content().basesById[key].name });
  if (kind === 'fish' || kind === 'crop' || kind === 'dish') return content().pantryById[key].name;
  if (kind === 'mineral') return content().mineralsById[key].name;
  if (kind === 'craft') return t('{name} z Warsztatu', { name: content().basesById[key].name });
  return content().partsById[key].name;
}

// The orders pay at least overScrap times the scrapper's price with the
// camp's Skup bonus (orderGold, question 236 A).
const sellBonusOf = (player, now) => sellBonusAt(campLevels(player.buildings, now, content()));

// One of the goods an order asks for, with how many the character holds
// (`have`). Any materials of a rarity have the three forms of their
// name (`forms`: "materiał pospolity", "materiały pospolite", "materiałów
// pospolitych") and, once the character holds enough, the stacks
// delivering it would take (`takes`).
function goodView(good, stocks) {
  const have = goodStock(good, stocks, content());
  const any = isAnyMaterial(good);
  const takes =
    any && have >= good.count
      ? Object.entries(materialsTaken(good, stocks.materials, content())).map(([key, count]) => {
          const { label } = materialView(key, count, content());
          return { name: label[0].toUpperCase() + label.slice(1), count };
        })
      : null;
  return {
    kind: good.kind,
    key: good.key,
    count: good.count,
    have,
    label: goodLabel(good),
    ...(any && { forms: content().settlement.orders.anyMaterial[parseStack(good.key).rarityId] }),
    ...(takes && { takes }),
  };
}

// What a special order or one of quality pays besides (fineGold): its level's
// gold once more. With the glade it brings twice the reputation instead.
const fineGoldOf = (order) => (brotherhoodsOn() ? 0 : fineGold(order, content()));

// Who asks: for the week's order the master of its brotherhood, for any other
// one of its people (data/settlement.json, orders.people), the same as long
// as the order hangs.
function askerOf(order) {
  const { master, others } = content().settlement.orders.people[order.brotherhood];
  if (order.weekly) return { ...master, master: true };
  return others[createRng(`${order.id}:${order.kind}:${order.key}:asker`).int(0, others.length - 1)];
}

// An order for the page: its goods one by one (`goods`, goodsOf), what it
// pays now, who asks and, once the oak is awake for the character (its
// `row`), how much of an acorn the order brings (worthAcorn). The first good
// stands on the order itself besides, as before 26.12.2026, for the
// pages opened before.
function orderView(order, stocks, sellBonus, row) {
  const goods = goodsOf(order).map((good) => goodView(good, stocks));
  const { more: _, ...own } = order;
  return {
    ...own,
    ...goods[0],
    goods,
    gold: orderGold(order, sellBonus, content()) + fineGoldOf(order),
    story: storyOf(order),
    who: askerOf(order),
    brotherhoodName: content().settlement.brotherhoods.find((one) => one.id === order.brotherhood).name,
    acorn: worthAcorn(row, plainWorth(order, content())),
    // The Punkty Systemu it pays, for its "Zapłata" line: the week's order
    // its own too (the code review, 13.11.2026: its line left them out).
    systemPoints: orderSystemPoints(order, isWeekly(order.id), content()),
  };
}

// The sentence of the one who posts an order, kept in the Osada as it was
// drawn, in Polish (settlementBoard in characters.js), in the request's
// language: the one at its place among the sentences its goods may carry.
function storyOf(order) {
  return storiesFor(order, content())[storiesFor(order, contentIn('pl')).indexOf(order.story)] ?? order.story;
}

// Each brotherhood with the resident who speaks for it (`resident`): the
// character's points and standing with it, which are those of the relation
// with that resident (pointsWith in fresh-start.js; with the glade its own),
// what the standing gives now and what the next one adds; `reward`: the reward
// waiting for a standing reached, if one does, and `nextReward`: the goods the
// next standing will bring, unless they were given before.
export function brotherhoodRows(stored) {
  const all = pointsWith(stored);
  return content().settlement.brotherhoods.map((brotherhood) => {
    const points = all[brotherhood.id] ?? 0;
    const standing = standingOf(points, content());
    const now = brotherhoodPerks(brotherhood, standing.index, content());
    const next = standing.next ? brotherhoodPerks(brotherhood, standing.index + 1, content()).filter((perk) => !now.includes(perk)) : [];
    const rewarded = stored.rewarded?.[brotherhood.id] ?? 0;
    const reward = rewardView(standingRewardsDue(brotherhood.id, points, rewarded, content()));
    const nextReward = standing.next && rewarded <= standing.index ? rewardGoods(standingReward(brotherhood.id, standing.index + 1, content())) : null;
    // The standing of before the glade while its perks still count and give
    // more (fresh-start.js), and till when.
    const old = standingOf(perksBy(stored)[brotherhood.id] ?? 0, content());
    return { ...brotherhood, points, standing, perks: { now, next }, reward, nextReward, ...(old.index > standing.index && { before: { standing: old.name, until: oldPerksUntil() } }) };
  });
}

// The words of the Bractwa's rewards and, on the glade, of their standings.
export const brotherhoodsPanelWords = () => ({ ...content().settlement.brotherhoodsPanel, $comment: undefined });

// The Osada for the page: the board's places, the residents with the
// greeting of their relation's standing and the relation for the card's
// bar (its points, the next standing's and what the nearest standing that
// changes anything with them gives; resident-relation.js), the
// brotherhoods' standings and the orders on the board, each with what the
// character holds of it.
export function settlementView(player, stored, board, now) {
  const stocks = settlementGoods(player.row, player.items, now);
  const sellBonus = sellBonusOf(player, now);
  const { name, description, places, torches = [], residents } = content().settlement;
  const female = player.row.appearance === 'female';
  // Each resident's gift of the day and a friend's present of the week
  // (resident-gifts.js, 818.1 and 818.2).
  const gifts = residentGiftsView(player, stored, now);
  const hintsOf = hintsFor(player);
  const wanted = wantedView(player.row, stored, now);
  const swaps = settlementSwaps(player.row, stored, board);
  const folk = residents.map(residentHere).map((resident) => {
    const points = stored.relations[resident.id] ?? 0;
    const standing = standingOf(points, content());
    // `cards`: the resident plays Talia Systemu at its place (904 B), where
    // the game has the cards and the character the Salon they come from.
    const cards = cardsOn() && Boolean(content().cards) && Boolean(residentTable(resident.id, content())) && placeOpen(player.row, 'casino');
    // With the Bractwa module on, the Bractwa have standings of their own.
    const relation = residentRelation(resident.id, points, content(), { cards: cardsOn(), ...(brotherhoodsOn() && { reputation: perksBy(stored) }) });
    return { ...resident, service: serviceOf(resident.id), standing, relation, greeting: resident.greetings[Math.min(standing.index, resident.greetings.length - 1)], cards, ...gifts(resident.id) };
  });
  return {
    name,
    description,
    // The Arena's place only where the Arena is on (features.js).
    places: places.filter(placeOn),
    torches,
    // The Sala prób's trial of the day (trial-hall.js; 620 B).
    trialHall: trialHallView(player.row, now),
    residents: folk,
    // The words of the relation's points on the residents' cards.
    residentRelation: { points: content().settlement.residentRelation.points, pointsTop: content().settlement.residentRelation.pointsTop },
    // The words of "Podaruj" and "Odbierz" on the residents' places.
    gifts: giftWords(),
    // Each brotherhood's standing, its points, and what the standing gives
    // now and what the next one adds (the panel on the board).
    brotherhoods: brotherhoodRows(stored),
    brotherhoodsPanel: brotherhoodsPanelWords(),
    // The oak of the Bractwa, where it stands in the Osada (settlement-oak.js).
    ...(osadaOakOn() && { oak: osadaOakView(player, { stored, board, stocks, posters: wanted?.posters ?? [], folk, now }) }),
    // The gifts for the standings of before the glade, while they wait there
    // (fresh-start.js): the card of the standings speaks of them first.
    ...(giftsWaiting(player.row) && { brotherhoodsGifts: true }),
    // The same gifts here, for whoever had not taken them there (giftsLeft).
    ...giftsLeftView(player.row),
    board: {
      // With the oak's Zlecenia po Twojemu each with what it may be exchanged for.
      slots: board.slots.map(({ order, readyAt }) => (order ? { order: { ...orderView(order, stocks, sellBonus, player.row), ...(swaps[order.id]?.length > 0 && { swaps: swaps[order.id].map((one) => orderView(one, stocks, sellBonus, player.row)) }) } } : { readyAt })),
      weekly: board.weekly?.order && !board.weekly.done ? orderView({ ...board.weekly.order, id: 'weekly' }, stocks, sellBonus, player.row) : null,
      weeklyDone: board.weekly?.done ?? false,
      // When the week's order goes and the next one comes.
      weeklyEndsAt: questPeriod('weekly', now, content()).endsAt,
      // The day's order (drawDaily), and when the next one comes.
      daily: board.daily?.order && !board.daily.done ? orderView({ ...board.daily.order, id: DAILY }, stocks, sellBonus, player.row) : null,
      dailyDone: board.daily?.done ?? false,
      dailyEndsAt: questPeriod('daily', now, content()).endsAt,
      // The second of the week, with the oak's Drugie zlecenie tygodnia.
      ...(board.weeklyMore && {
        weeklyMore: board.weeklyMore.order && !board.weeklyMore.done ? orderView({ ...board.weeklyMore.order, id: 'weekly-more' }, stocks, sellBonus, player.row) : null,
      }),
      // The wait for a new order in a slot emptied (data/settlement.json).
      refillMinutes: content().settlement.orders.refillMinutes,
      // The dice's rerolls left today (orderRerolls, 24.11.2026).
      reroll: rerollsView(orderRerolls(board, now, content())),
    },
    // The items with affixes: what the character wears, what its hired
    // companions wear (1.12.2026), then the bag (serviceItems).
    reforge: {
      items: serviceItems(player, stored)
        .filter(({ item }) => item.affixes?.length > 0)
        .map((entry) => reforgeView(entry, stocks.materials, hintsOf(entry))),
      choices: choicesOf(stored),
      pending: pendingView(pendingOf(stored, player.items), player),
    },
    tavern: { ...tavernView(player.row, stored, now), food: foodView(player, stored, now) },
    // Poszukiwani: the sołtys's wanted posters of the day (wanted.js).
    wanted,
    // The Stajnia's mounts and the character's (stable.js).
    stable: stableView(player.row, stored),
    // The parcels waiting at the Targowisko (market.js), for its dot.
    market: { waiting: player.marketWaiting ?? 0 },
    companions: companionsView(player, stored, now),
    herbalist: herbalistView(player, stored, now),
    forge: forgeView(player, stored, now),
    tannery: tanneryView(player, stored, now),
    imbue: imbueView(player, stored),
    // The Zaklinaczka's stars for the items at +10 (ascension.js, 1180 B–1184 A).
    ascension: ascensionView(player, stored),
    // After an evolution the paths change with it, so no path reset. The
    // Zwój Niepamięci at its price, past the free reset's level, and
    // whether the character holds one already (hermitService).
    hermit: {
      path: player.row.evolution ? null : pathResetCost(player.row.level, content()),
      scroll: scrollView(player.row),
      evolution: evolutionChangeView(player.row, stored),
      time: timePointsView(player.row, stored, now),
      // The Komora Czasu (#548), the Losowanie jakości (hermit-quality.js)
      // where it is on, and the names and words of the hut's squares and pages.
      chamber: chamberView(stored),
      ...(hermitQualityOn() && { quality: qualityView(player, stored) }),
      spaces: hermitSpaces(),
    },
    now,
  };
}

// The Zaklinaczka's zaklęcie żywiołu for the page (part III, 101 A): the
// elements, and the weapons and armour pieces it can go on (#342; up to it
// the body armour alone), worn, worn by a hired companion (1.12.2026) or in
// the bag, each with its element now, what the zaklęcie gives it (a weapon
// its share of every blow in the element, an armour piece its resistance),
// the price in gold and the parts of its rarity it takes, with how many of
// them the character holds (#308).
function imbueView(player, stored) {
  const { imbue } = content().settlement;
  const parts = JSON.parse(player.row.parts ?? '{}');
  const entries = serviceItems(player, stored).filter(({ item }) => imbuable(item, content()));
  return {
    elements: imbue.elements.map(({ element }) => {
      const { name, damage, resist } = content().elementsById[element];
      return { element, name, damage, resist };
    }),
    items: entries.map((entry) => {
      const { item } = entry;
      const cost = imbueCost(item, content());
      return {
        id: item.id,
        name: itemName(item, content()),
        ...wearView(entry),
        slot: item.slot,
        element: item.imbue?.element ?? null,
        gold: cost.gold,
        part: { id: cost.part, name: content().partsById[cost.part].name, count: cost.count, have: parts[cost.part] ?? 0 },
        gives: item.slot === 'weapon' ? { share: imbueShare(item, content()) } : { resist: imbueResist(upgradedItem(item, content()), content()) },
      };
    }),
  };
}

// { itemId, element }: the Zaklinaczka puts an element on a weapon or an
// armour piece (#342), a worn one at home as every change of the gear, one
// in the bag also while away; one already there gives way. Gold and parts of the
// item's rarity pay (#308). With { companionId, slot } in place of the
// item, on the one a hired companion wears (imbueOnCompanion).
export async function imbueAtEnchantress(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'enchanter');
  const body = await readJson(context.request);
  if (body.companionId !== undefined) return imbueOnCompanion(context, session, player, body);
  const item = player.items.find((candidate) => String(candidate.id) === String(body.itemId));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  // An item worn is changed at home; one in the bag also while away.
  requireUnworn(player, item, context.now);
  // The parts it lacks come from the Skrzynia Konta (at-hand.js).
  const db = context.env.DB;
  const cost = imbueCost(item, content());
  const hand = await goodsAtHand(db, player, wantsOf('part', { [cost.part]: cost.count }), context.now);
  const block = imbueBlock(item, body.element, { gold: row.gold, parts: JSON.parse(hand.player.row.parts ?? '{}') }, content());
  if (block) throw new ApiError(['wrong_slot', 'invalid_element'].includes(block.code) ? 400 : 409, block.code, block.message);
  const effect = imbueEffect(item, body.element, content());
  const stored = settlementOf(row);
  const next = { ...stored, relations: grow(row, stored, content().settlement.imbue, context.now) };
  // The parts that pay, and their key in the column.
  const column = 'parts';
  const stack = jsonPath(cost.part);
  // As the reforging: the item changes only if the character is as seen
  // here, and the payment only if the item now holds this element.
  const [, paid] = await hand.run([
    db
      .prepare(`UPDATE items SET data = json_set(data, '$.imbue', json(?)) WHERE id = ? AND character_id = ? AND (SELECT version FROM characters WHERE id = ?) = ?`)
      .bind(JSON.stringify(effect), item.id, row.id, row.id, row.version),
    db
      .prepare(
        `UPDATE characters SET gold = gold - ?, settlement = ?,
           ${column} = CASE WHEN json_extract(${column}, ?) > ? THEN json_set(${column}, ?, json_extract(${column}, ?) - ?) ELSE json_remove(${column}, ?) END,
           version = version + 1
         WHERE id = ? AND version = ? AND gold >= ? AND COALESCE(json_extract(${column}, ?), 0) >= ?
           AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.imbue.element') = ?)`,
      )
      .bind(cost.gold, JSON.stringify(next), stack, cost.count, stack, stack, cost.count, stack, row.id, row.version, cost.gold, stack, cost.count, item.id, body.element),
  ], changed);
  // Saved and paid, whatever gold came in meanwhile without a change of the
  // version (an outbid's refund at the Targowisko, the Loteria's pot): the
  // check of the gold after it answered "try again" to an imbue done (the
  // code review, 12.11.2026).
  if (paid.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({
    ...hand.told,
    imbued: { item: itemName(item, content()), element: content().elementsById[body.element].name },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// The zaklęcie żywiołu on the weapon or the body armour a hired companion
// wears (gracz (poz. 213), 1.12.2026: „możliwość ulepszania zaklinania
// przedmiotów prosto z ekwipunku towarzyszy”), by the rules of the
// character's own items: the slots, the price, what pays and the relation's
// growth. While the companion is away on an exploration it waits, as at
// the Kowadło on its page; one in the Kwatery is served also while the
// character explores. The item, kept in the Osada's record, and the payment
// are saved in one statement, only while the character is as read, so two
// taps at once make and pay one zaklęcie.
async function imbueOnCompanion(context, session, player, body) {
  const { row } = player;
  const stored = settlementOf(row);
  const { companion, slot, item } = companionItemOf(stored, body);
  requireCompanionHome(player, companion, context.now);
  const db = context.env.DB;
  const cost = imbueCost(item, content());
  const hand = await goodsAtHand(db, player, wantsOf('part', { [cost.part]: cost.count }), context.now);
  const block = imbueBlock(item, body.element, { gold: row.gold, parts: JSON.parse(hand.player.row.parts ?? '{}') }, content());
  if (block) throw new ApiError(['wrong_slot', 'invalid_element'].includes(block.code) ? 400 : 409, block.code, block.message);
  const imbued = { ...item, imbue: imbueEffect(item, body.element, content()) };
  const next = { ...companionChanged(stored, companion, slot, imbued), relations: grow(row, stored, content().settlement.imbue, context.now) };
  // The parts of the item's rarity that pay (#308).
  const column = 'parts';
  const taken = takenOff(column, { [cost.part]: cost.count });
  const saved = JSON.stringify(next);
  const [result] = await hand.run([
    db
      .prepare(`UPDATE characters SET gold = gold - ?, settlement = ?, ${column} = ${taken.sql}, version = version + 1 WHERE id = ? AND version = ? AND gold >= ? AND ${taken.enough}`)
      .bind(cost.gold, saved, ...taken.binds, row.id, row.version, cost.gold, ...taken.enoughBinds),
    ...settingFollows(db, row, companion.id, slot, item, imbued, saved),
  ], changed);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({
    ...hand.told,
    imbued: { item: itemName(item, content()), element: content().elementsById[body.element].name },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// What Jagna pays for one herb or potion now (part III, 121 A): the
// scrapper's price with the camp's Skup bonus, and her premium on top.
function herbalistPrices(player, stored, now) {
  const premium = herbalistPremium(stored.relations[content().settlement.herbalist.resident] ?? 0, content());
  const bonus = sellBonusAt(campLevels(player.buildings, now, content()));
  const scrap = (kind, id) => (kind === 'herb' ? content().herbsById[id].price : potionPrice(content().potionsById[id], content())) * (1 + bonus);
  return { premium, scrap, price: (kind, id) => scrap(kind, id) * (1 + premium) };
}

// The Chata zielarki for the page: each herb and potion in the bag with
// Jagna's price of one and the scrapper's beside it, her premium, and the
// trade's reputation today out of the day's limit (120 A). `shop` has the
// herbs she sells at the relation with her, each with its price for the
// character's level (#428; no bag room to count: herbs take none of its
// places since 29.11.2026), and the standing that brings more.
function herbalistView(player, stored, now) {
  const { premium, scrap, price } = herbalistPrices(player, stored, now);
  const held = { herb: JSON.parse(player.row.herbs ?? '{}'), potion: JSON.parse(player.row.potions ?? '{}') };
  const goods = (kind, list) =>
    list.filter((good) => (held[kind][good.id] ?? 0) > 0).map((good) => ({ kind, id: good.id, name: good.name, count: held[kind][good.id], price: price(kind, good.id), scrap: scrap(kind, good.id) }));
  const points = stored.relations[content().settlement.herbalist.resident] ?? 0;
  const { herbs, next } = herbalistStock(points, player.row.level, content());
  return {
    premium,
    // At her best price already: no "more with a better relation".
    best: premium >= Math.max(...content().settlement.herbalist.premium),
    goods: [...goods('herb', content().herbs), ...goods('potion', content().potions)],
    trade: tradeAcorns(player.row, tradeView(stored.trade, player.row.level, now, content())),
    shop: {
      goods: herbs.map(({ id, price: cost }) => {
        const herb = content().herbsById[id];
        return { kind: 'herb', key: id, name: herb.name, description: herb.description, scrap: herb.price, gatherLevel: herb.level, price: cost };
      }),
      next: next && { standing: next.standing, herbs: next.herbs.map((id) => content().herbsById[id].name) },
      discount: relationDiscount(points, content()),
      // How much slower than a stranger's her prices rise with the
      // character's level (#428), as Gościwit's material prices.
      slower: 1 - herbalistLevelGrowth(points, content()),
    },
  };
}

// { kind: herb or potion, id, count }: Jagna buys herbs or potions from the
// bag, also while the character is away, as the scrapper does (DECISIONS.md,
// "Plecak pod ręką"); the trade raises the relation with her and the
// reputation with the herbalists, up to the day's limit.
export async function sellToHerbalist(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'herbalist');
  const body = await readJson(context.request);
  // Only the two kinds: "constructor" found Object in a plain object's
  // lookup (the code review, 12.11.2026: an error of the server).
  const goods = { herb: ['herbs', content().herbsById], potion: ['potions', content().potionsById] };
  const [column, byId] = Object.hasOwn(goods, body.kind) ? goods[body.kind] : [null, null];
  const known = byId?.[body.id];
  if (!column || !known) throw new ApiError(400, 'invalid_goods', 'Zielarka kupuje tylko zioła i mikstury.');
  const held = JSON.parse(row[column] ?? '{}')[body.id] ?? 0;
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > held) throw new ApiError(409, 'not_enough', 'Nie masz tylu w plecaku.');
  const stored = settlementOf(row);
  const gold = saleGold(herbalistPrices(player, stored, context.now).price(body.kind, body.id), body.count);
  const { herbalist } = content().settlement;
  const day = tradePoints(gold, row.level, stored.trade, context.now, content(), herbalist.reputation, weekFor(row, context.now));
  const points = tradeGain(day);
  const next = { ...afterTrade(row, stored, herbalist, day), trade: day.trade };
  const key = jsonPath(body.id);
  const db = context.env.DB;
  // The gold of the sale, counted among the character's feats,
  // first, under the sale's own condition, so it counts only with it.
  const sale = featGains(db, row.id, { sales: gold }, { sql: `version = ? AND COALESCE(json_extract(${column}, ?), 0) >= ?`, binds: [row.version, key, body.count] });
  const saved = await db.batch([
    ...sale,
    db
      .prepare(
        `UPDATE characters SET gold = gold + ?, settlement = ?,
           ${column} = CASE WHEN json_extract(${column}, ?) > ? THEN json_set(${column}, ?, json_extract(${column}, ?) - ?) ELSE json_remove(${column}, ?) END,
           version = version + 1
         WHERE id = ? AND version = ? AND COALESCE(json_extract(${column}, ?), 0) >= ?`,
      )
      .bind(gold, JSON.stringify(next), key, body.count, key, key, body.count, key, row.id, row.version, key, body.count),
  ]);
  if (saved.at(-1).meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    sold: { count: body.count, gold, points },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// { id, count }: Jagna sells herbs (the author: "Zielarce trzeba dać też
// taką funkcję żeby to ona zioła sprzedawała"), those she has at the
// relation with her, into the bag, where herbs take no places (29.11.2026),
// as bought goods the Encyklopedia leaves out. The trade raises the relation with her and
// the herbalists' reputation as selling does, in the same day's limit.
export async function buyFromHerbalist(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'herbalist');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const { herbalist } = content().settlement;
  const good = herbalistStock(stored.relations[herbalist.resident] ?? 0, row.level, content()).herbs.find((one) => one.id === body.id);
  if (!good) throw new ApiError(404, 'no_goods', 'Jagna nie sprzedaje Ci jeszcze tego zioła.');
  if (!Number.isInteger(body.count) || body.count < 1) throw new ApiError(400, 'invalid_count', 'Podaj, ile sztuk kupić.');
  const gold = good.price * body.count;
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const day = tradePoints(gold, row.level, stored.trade, context.now, content(), herbalist.reputation, weekFor(row, context.now));
  const points = tradeGain(day);
  const next = { ...afterTrade(row, stored, herbalist, day), trade: day.trade };
  const herbs = counted('herbs', { [good.id]: body.count });
  const others = foreign({ herb: { [good.id]: body.count } });
  const result = await context.env.DB.prepare(
    `UPDATE characters SET gold = gold - ?, herbs = ${herbs.sql}, foreign_stacks = ${others.sql}, settlement = ?, version = version + 1
     WHERE id = ? AND version = ? AND gold >= ?`,
  )
    .bind(gold, ...herbs.binds, ...others.binds, JSON.stringify(next), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    bought: { name: content().herbsById[good.id].name, count: body.count, gold, points },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// The Karczma: the names of its tabs (the author, 5.11.2026: "zrób
// zakładki, bo też trzeba scrollować"), the mug's price and today's rumor
// once the innkeeper told it (not the beggar's song: the mug still tells
// it, for the relation).
function tavernView(row, stored, now) {
  const rumor = rumorToday(stored.rumor, now, content());
  return {
    tabs: content().settlement.tavern.tabs,
    mug: mugCost(row.level, content()),
    // The innkeeper's words only: the place and what it means are the
    // player's to work out.
    rumor: rumor && !rumor.song ? { text: rumorText(rumor, content()) } : null,
  };
}

// A companion or a candidate as the Karczma, the Kwatery and the
// companion's own page show it (companions.js, companion-page.js), at its
// character's levels (1287 B, companionAt; `row`, the character's): its
// class (its form's name once it has evolved, 896 A, with the class's
// beside it), the levels it fights at, its numbers in a fight (1288:
// companionValues, `stats`), its traits in its own form (and its form's
// trait after them), its skills at its class level as the Umiejętności show
// a skill (skillView), what it wears in each of its slots, its profession
// and story. With `upgradeCap` (the Kowadło's level, for a hired one) each
// item it wears has the Kowadło's part of its card, paid from the
// character's `materials` too, and `lastRoll`, the seed of its last try on the
// Kowadło, which the next try names (upgradeCompanionItem); `anvilWeek`,
// the factor of the week's upgrade chance (weeks.js).
function companionView(companion, row, { upgradeCap, materials, anvilDiscount = 0, anvilWeek = 1 } = {}) {
  const at = companionAt(companion, ownerLevels(row), content());
  const values = companionValues(at, ownerLevels(row), content());
  const female = companion.appearance === 'female';
  const { traits, professions, stories } = content().settlement.companions;
  const form = companionForm(at, content());
  const named = companionClassName(at, content());
  return {
    id: companion.id,
    name: companion.name,
    appearance: companion.appearance,
    classId: companion.classId,
    // The form it has, whose look its bust and figures show where drawn
    // (#371), or null before its first evolution.
    form: form?.id ?? null,
    className: named.name,
    ...(named.base && { baseClassName: named.base }),
    // The levels it fights at: its character's (1287 B).
    level: at.level,
    classLevel: at.classLevel,
    maxHp: values.maxHp,
    armor: values.armor,
    stats: values,
    traits: [
      ...companion.traits.map((id) => {
        const trait = traits.find((one) => one.id === id);
        return { name: trait.names[female ? 0 : 1], text: trait.text };
      }),
      ...(form ? [{ name: form.trait.name, text: form.trait.text, brief: form.trait.brief ?? null, form: true }] : []),
    ],
    skills: companionSkills(at, content()).map((id) => skillView(content().skillsById[id], companionSkillLevel(id, at.classLevel, content()), content(), values.mana, values.wisdomForce, values.critical, values.skillPower, values.summonForce)),
    gear: at.gear.map((item) => itemName(item, content())),
    // What it wears in each of its slots (1287 B: all the character's but
    // the Rdzeń), and whether the item came from the character's bag.
    wear: companionSlots(content()).map((slot) => {
      const worn = at.gear.find((item) => item.slot === slot);
      const shown = worn && { ...itemView(worn, content(), { upgradeCap, materials, anvilDiscount, anvilWeek }), given: Boolean(worn.given), ...(upgradeCap !== undefined && { lastRoll: worn.lastRoll ?? '' }) };
      return { slot, slotName: content().slotsById[slot].name, item: shown || null };
    }),
    profession: professions.find((one) => one.id === companion.profession)?.name ?? null,
    story: stories[companion.story % stories.length],
  };
}

// When the character will have rested to full HP, the moment its wounded
// companions heal (companions.js): now when it is full, null while it is
// away, as it rests only at home.
function restedAt(player, now) {
  if (player.activity) return null;
  const { hp, maxHp, vitality, rest } = currentHp(player, now);
  if (hp >= maxHp) return now;
  return Math.ceil(now + ((maxHp - hp) / regenPerMinute(maxHp, vitality, content(), rest.change?.bonus ?? rest.bonus)) * 60000);
}

// A companion's gift of the week (question 112 A), with the goods' name: of
// what the character knows, as an order (knowingCharacter).
function giftOf(companion, row, now) {
  const gift = companionGift(companion, { character: knowingCharacter(row), seed: `${row.id}:settlement` }, now, content());
  if (!gift) return null;
  const goods = { herb: content().herbsById, potion: content().potionsById, part: content().partsById }[gift.kind];
  return { ...gift, name: goods[gift.key].name };
}

// The places for companions: a bed in the camp's Kwatery for each (104 A:
// the companion lives in the camp), and how many beds the Kwatery have at
// their highest level. The relation with the innkeeper sets the price only.
function placesOf(player, now) {
  const beds = campBonus(campLevels(player.buildings, now, content()), 'companionPlaces', content());
  const most = content().buildings.filter((building) => building.effect.kind === 'companionPlaces').reduce((sum, building) => sum + building.effect.perLevel * building.maxLevel, 0);
  return { places: beds, most };
}

// The innkeeper's relation points, which set the price of hiring.
const innkeeperPoints = (stored) => stored.relations[content().settlement.tavern.resident] ?? 0;

// How many new draws of candidates the character paid for this week (890 B):
// `candidateDraws` keeps the week's key with the count, so a new week starts
// at none.
const candidateDrawsOf = (stored, now) => {
  const week = questPeriod('weekly', now, content()).key;
  return stored.candidateDraws?.week === week ? stored.candidateDraws.count : 0;
};

// The companions sent away not long ago that can still be called back, the
// oldest first ({ until, companion }; recallable in the engine). Until the
// first one sent away or called back since 0.8.63 writes the list, those
// sent away earlier this week, drawn again (departed-before.js, for a while
// only).
const departedOf = (row, stored, now) =>
  stored.departed ? recallable(stored.departed, now) : departedBefore(stored, { character: engineCharacter(row), seed: `${row.id}:settlement` }, now, content());

// This week's candidates not hired yet, of the character's last draw, none
// with a story one hired already has (#318), or one who may be called back.
const candidatesOf = (row, stored, now) =>
  drawCandidates(
    { character: engineCharacter(row), seed: `${row.id}:settlement` },
    now,
    content(),
    [...(stored.companions ?? []).map((companion) => companion.id), ...(stored.dismissed ?? [])],
    candidateDrawsOf(stored, now),
    [...(stored.companions ?? []), ...departedOf(row, stored, now).map((one) => one.companion)].map((companion) => companion.story),
  );

// One sent away not long ago as the Kwatery show it: its look, name and
// class, and until when it can be called back.
function departedView({ until, companion }, row) {
  const at = companionAt(companion, ownerLevels(row), content());
  const named = companionClassName(at, content());
  return {
    id: companion.id,
    name: companion.name,
    appearance: companion.appearance,
    classId: companion.classId,
    form: companionForm(at, content())?.id ?? null,
    className: named.name,
    ...(named.base && { baseClassName: named.base }),
    until,
  };
}

// The Karczma's werbunek (questions 104–106) and the Kwatery: the places
// the Kwatery give, the companions hired with this week's gift and this
// week's candidates not hired yet, each with its price at the standing with
// the innkeeper.
function companionsView(player, stored, now) {
  const { row } = player;
  const bag = bagItems(player);
  const rested = (stored.companions ?? []).some((companion) => companion.wounded) ? restedAt(player, now) : now;
  const { places, most } = placesOf(player, now);
  const upgradeCap = campBonus(campLevels(player.buildings, now, content()), 'upgradeCap', content());
  const materials = JSON.parse(row.materials ?? '{}');
  const hired = stored.companions ?? [];
  const points = innkeeperPoints(stored);
  const candidates = candidatesOf(row, stored, now);
  const slots = companionSlots(content());
  const fitting = bag.filter((item) => slots.includes(item.slot));
  return {
    places,
    // Whether the Kwatery can give another bed, and whether a higher
    // standing with the innkeeper would make hiring cheaper.
    moreBeds: places < most,
    cheaper: hireCost({ level: 1 }, content(), points) > hireCost({ level: 1 }, content(), Infinity),
    // Each with this week's gift and the items in the bag for its slots.
    hired: hired.map((companion) => {
      const away = companionAway(player, companion);
      const blocks = fitting.map((item) => [item, companionWearBlock(companion, item, content(), ownerLevels(row))]);
      const wearable = blocks.filter(([, block]) => !block).map(([item]) => item);
      // In the character's simplified mode (1690 A for the companions; the
      // author, 12.12.2026: „trzeba jeszcze Towarzyszy tak samo uprościć”):
      // its Moc, what each of those items would give it (companionPowers)
      // and the verdicts by that alone.
      const powers = simpleOn(row) ? companionPowers(companion, ownerLevels(row), content()) : null;
      const itemPowers = powers && Object.fromEntries(wearable.map((item) => [item.id, powers.of(item)]));
      const verdicts = itemPowers
        ? Object.fromEntries(Object.entries(itemPowers).map(([id, one]) => [id, powerVerdict(one.change)]))
        : companionVerdicts(companion, wearable, ownerLevels(row), content());
      // And as if nothing had been put into either of the two, for the box on
      // the page that says so (compare-bare.js).
      const barePowers = powers && companionBarePowers(companion, wearable, ownerLevels(row), content());
      const bareVerdicts = barePowers
        ? Object.fromEntries(Object.entries(barePowers).map(([id, one]) => [id, powerVerdict(one.change)]))
        : companionBareVerdicts(companion, wearable, ownerLevels(row), content());
      return {
        // The Kowadło's price with the Bractwo Kowali (590) and the guild's
        // Kuźnia Gildii (616 A) or Kowalstwo (guild-lab.js), as for the
        // character's own items.
        ...companionView(companion, row, {
          upgradeCap,
          materials,
          anvilDiscount: anvilDiscountWith(player, brotherhoodPerk('anvilDiscount', perksBy(stored), content())),
          anvilWeek: weekFactorFor(player.row, now, 'upgrade'),
        }),
        // Wounded until the character rests to full HP, and when that is.
        ...(companion.wounded && rested !== now && { wounded: true, healsAt: rested }),
        gift: giftOf(companion, row, now),
        // The bag's items for its slots (1287 B), as the character's slot
        // sheet lists its own: those it can put on now, by id, and those it
        // cannot yet, with why (`block`: its gear, the class level of the
        // item's Tier or the level lock, companionWearBlock).
        wearable: wearable.map((item) => item.id),
        // The verdict on each of those, by id, along its class's path as the
        // character's own bag items have theirs (companionVerdicts): by each
        // item of its slot's list at once (a player, 2.12.2026).
        verdicts,
        bareVerdicts,
        later: blocks.filter(([, block]) => block).map(([item, block]) => ({ id: item.id, block: block.code })),
        // The slots it wears something in that one of those it can put on
        // now beats (companionBetterSlots), marked on its page in the
        // companions' colour (the author, 2.12.2026).
        better: companionBetterSlots(companion, wearable, ownerLevels(row), content(), verdicts),
        bareBetter: companionBetterSlots(companion, wearable, ownerLevels(row), content(), { ...verdicts, ...bareVerdicts }),
        // The simplified mode's numbers: its Moc now and the own Moc of what
        // it wears in each slot, and what each item of `wearable` would give
        // it (its own Moc and the change of the companion's).
        ...(powers && {
          power: { now: powers.now, worn: Object.fromEntries((companion.gear ?? []).map((item) => [item.slot, powers.worn(item.slot)])) },
          powers: itemPowers,
          barePowers,
        }),
        bond: bondView(companion, now),
        // Out on the character's exploration: its gear waits for its return,
        // in its words; null at home.
        away: away ? companionText('away', companion, content()) : null,
        // The line of its item's card: who wears it and who pays.
        wornBy: companionText('wornBy', companion, content()),
        stay: stayView(companion, hired, away),
      };
    }),
    // In the simplified mode each with its Moc as it would fight once hired
    // (#287), as the hired ones have theirs.
    candidates: candidates.map((candidate) => ({
      ...companionView(candidate, row),
      price: hireCost(candidate, content(), points),
      ...(simpleOn(row) && { power: companionPower(candidate, ownerLevels(row), content()) }),
    })),
    // Those sent away not long ago, the last first, and until when one sent
    // away now could be called back.
    departed: departedOf(row, stored, now)
      .map((one) => departedView(one, row))
      .reverse(),
    recallUntil: recallUntil(now, content()),
    // "Nowi kandydaci" (890 B): the next draw's gold and how many are left
    // this week, or none left ({ left: 0 }).
    redraw: candidateRedraw(row.level, candidateDrawsOf(stored, now), content()) ?? { gold: null, left: 0, perWeek: content().settlement.companions.redraws.perWeek },
  };
}

// Whether a hired companion is out on the character's exploration now: it
// set out with it (the exploration keeps it as it went, hunts.js) and comes
// back with its report. One who stayed in the Kwatery, or stayed behind
// wounded, is at home.
function companionAway(player, companion) {
  if (player.activity?.kind !== 'hunt') return false;
  return (JSON.parse(player.activity.options ?? '{}').companions ?? []).some((one) => one.id === companion.id);
}

// While a companion is away, the changes of its gear wait for its return,
// as the character's own equipment waits on an exploration (characters.js):
// putting on an item from the bag, upgrading one it wears, and since
// 1.12.2026 the Zaklinaczka's and the Kuźnia's services on it.
export function requireCompanionHome(player, companion, now) {
  if (companionAway(player, companion)) requireIdle(player, now);
}

// The hired companions as the Osada `stored` keeps them: a list, or none
// for one kept otherwise (settlementOf leaves such a record as it is).
const hiredOf = (stored) => (Array.isArray(stored.companions) ? stored.companions : []);

// The id of an item a hired companion wears in the lists of the Osada's
// services, beside the character's own items (gracz (poz. 213), 1.12.2026:
// „możliwość ulepszania zaklinania przedmiotów prosto z ekwipunku
// towarzyszy”): such an item has no number of its own, as it lives in the
// Osada's record, so it is named by its companion and its slot, the slot
// last (a companion's id has colons of its own, „2026-W48:1”), in a form no
// number of the items' table takes, and the page finds it among the others
// by its id as it does theirs.
export const companionItemId = (companionId, slot) => `c:${companionId}:${slot}`;

// The items an Osada service lists, as the author ordered them: those the
// character wears, those its hired companions wear (the companions in the
// order hired, each one's items in the order of the slots), then the bag.
// Each as { item }, a companion's with its `companion` and `slot` and with
// the id companionItemId gives it.
export function serviceItems(player, stored) {
  const slots = companionSlots(content());
  const worn = hiredOf(stored).flatMap((companion) =>
    slots.flatMap((slot) => {
      const item = companion.gear.find((one) => one.slot === slot);
      return item ? [{ item: { ...item, id: companionItemId(companion.id, slot) }, companion, slot }] : [];
    }),
  );
  return [...player.items.filter((item) => item.equippedSlot).map((item) => ({ item })), ...worn, ...player.items.filter((item) => !item.equippedSlot).map((item) => ({ item }))];
}

// Who wears an item of a service's list (an entry of serviceItems), for
// its chip on the page: the character (`equipped`, „Założony”), or a hired
// companion, by its id and name, with the slot („Nosi Dobrogost”).
export const wearView = ({ item, companion, slot }) => (companion ? { equipped: false, companion: { id: companion.id, name: companion.name }, slot } : { equipped: Boolean(item.equippedSlot) });

// The item a hired companion wears that a service of the Osada works on
// ({ companionId, slot } of the request in place of the character's
// `itemId`): the companion, the slot, the item as the Osada `stored` keeps
// it and its id in the lists; refused, in the Kowadło's words on the
// companion's page, for a companion the character does not have or a slot
// it wears nothing in.
export function companionItemOf(stored, body) {
  const companion = hiredOf(stored).find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const slot = companionSlots(content()).includes(body.slot) ? body.slot : null;
  const item = slot ? companion.gear.find((one) => one.slot === slot) : null;
  if (!item) throw new ApiError(404, 'item_not_found', companionText('noItem', companion, content()));
  return { companion, slot, item, id: companionItemId(companion.id, slot) };
}

// The Osada `stored` with `item` in place of what `companion` (one of its
// hired) wears in `slot`.
export const companionChanged = (stored, companion, slot, item) => ({ ...stored, companions: hiredOf(stored).map((one) => (one === companion ? changedOnCompanion(one, slot, item) : one)) });

// A setting of a gem ordered before 26.12.2026 in the item a companion wears
// in `slot` (Jubilerstwo, by the character or an Awatar) finds the item at
// its end by its mark (settingMark), which a service of the Osada changes
// with its affixes, element, stars or rarity: the statements that move the
// setting's mark from the item as it was (`before`) to the item as the
// service leaves it (`after`), so the gem still goes into it, as into an item
// of the character's a service changed meanwhile (found by its id). They
// change a setting only once the service's own save went through (the Osada
// `saved`), and none when the mark stays. A setting ordered since then knows
// the item by a number the item keeps (companionSettingItem), so once none of
// the older ones is left, this and the mark can go.
export function settingFollows(db, row, companionId, slot, before, after, saved) {
  const from = settingMark(before);
  const to = settingMark(after);
  if (from === to) return [];
  return ['activities', 'avatar_activities', 'avatar2_activities', 'work_orders'].map((table) =>
    db
      .prepare(
        `UPDATE ${table} SET options = json_set(options, '$.mark', ?)
         WHERE character_id = ? AND kind = 'jewels' AND json_extract(options, '$.companion') = ? AND json_extract(options, '$.slot') = ?
           AND json_extract(options, '$.mark') = ? AND (SELECT settlement FROM characters WHERE id = ?) = ?`,
      )
      .bind(to, row.id, companionId, slot, from, row.id, saved),
  );
}

// The Zaklinaczka changed affixes of stats outside the class free, once
// each (3338), from 0.8.69 till 0.8.96 (the author, 27.12.2026: „Usuń też te
// darmowe zamienianie afiksów”). A page still open from then that asks for
// one free gets this word, never a price it did not show.
function requirePaid(body) {
  if (body.free === true) throw new ApiError(409, 'not_free', 'Tego afiksu nie zmienisz już za darmo.');
}

// The key of the class whose stats the Zaklinaczka's hints on an item's
// affixes weigh (affixHints), the form, and what a point of each attribute
// gives (`gains`, powerPerPoint): the character's, or for an item a hired
// companion wears the companion's, at its form (companionGearKey), as it is
// the one who wears it. Each wearer is counted once for all its items.
function hintsFor({ row, items }) {
  const own = {
    key: gearKey(row.class_id, row.evolution, content()),
    form: row.evolution ?? null,
    gains: powerPerPoint((gear) => gearPower(engineCharacter(row), gear, content()), items.filter((one) => one.equippedSlot), content()),
  };
  const companions = new Map();
  const companionHints = (companion) => {
    const grown = companionAt(companion, ownerLevels(row), content());
    return {
      key: companionGearKey(grown, content()),
      form: companionForm(grown, content())?.id ?? null,
      gains: powerPerPoint((gear) => companionPower(companion, ownerLevels(row), content(), gear), companion.gear ?? [], content()),
    };
  };
  return ({ companion }) => {
    if (!companion) return own;
    if (!companions.has(companion.id)) companions.set(companion.id, companionHints(companion));
    return companions.get(companion.id);
  };
}

// Whether a companion goes on the explorations or stays in the Kwatery (the
// author: "[Zostań w kwaterze]"), in its words, with the switch to the
// other (`action`: the label and the `stays` to send). In a Drużyna as
// out of one: only the Drużyna's trip goes without the companions (hunts.js
// companionsGoing; until 18.11.2026 every one stayed while the character
// was in a Drużyna, with no switch, 828 B). One set to stay while out on an
// exploration stays from its return on. One who stays while as many as may
// go already go (`hired`: all the hired) is the reserve of the Kwatery's
// third bed, with no switch until one of them stays.
function stayView(companion, hired, away) {
  const stays = companionStays(companion);
  if (stays && companionsSetToGo(hired) >= companionsGoingMost(content())) return { stays: true, reserve: true, text: companionText('reserve', companion, content()), action: null };
  return {
    stays,
    text: companionText(stays ? (away ? 'stayingAfter' : 'staying') : 'going', companion, content()),
    action: { stays: !stays, label: companionText(stays ? 'go' : 'stay', companion, content()) },
  };
}

// The relation with a hired companion (296 A) and its talks (295 A): its
// standing and the next, its bonus in a fight, the pieces of its story it
// has told, and whether it was talked to today.
function bondView(companion, now) {
  const standing = companionStanding(companion, content());
  return {
    standing: standing.name,
    points: standing.points,
    next: standing.next && { name: standing.next.name, points: standing.next.points },
    bonus: bondBonus(companion, content()),
    told: toldPieces(companion, content()),
    talked: talkedToday(companion, now, content()),
  };
}

// An item the Zaklinaczka can reforge: its affixes as the item card shows
// them (with the Kowadło's upgrade) and the price, with the pieces of the
// materials' rarity the character holds in all and those it would take
// (rarityNeedView), and which affixes matter to its class and evolution
// (`key`, gearKey; for an item a hired companion wears, the companion's,
// hintsFor). `entry`: one of serviceItems, with who wears the item.
function reforgeView(entry, materials, { key, form, gains }) {
  const { item } = entry;
  const shown = upgradedItem(item, content());
  const cost = reforgeCost(item, item.reforged ?? 0, content());
  const need = cost.materials;
  // What the player's own form counts as another stat (`as`): a gracz asked
  // on 25.12.2026 why the Intelekt of a Wielki Inkwizytor has the star.
  const counted = entry.companion ? {} : statAsOf(key, content());
  return {
    id: item.id,
    name: itemName(item, content()),
    rarity: item.rarity,
    ...wearView(entry),
    affixes: shown.affixes.map((affix) => `${propertyName(affix.stat, content())}: +${affix.value}`),
    hints: affixHints(shown.affixes, key, form, gains).map((hint, index) => {
      const as = counted[shown.affixes[index].stat];
      return { ...hint, ...(as && { as: content().statsById[as].name }) };
    }),
    gold: cost.gold,
    materials: need && { ...rarityNeedView(materials, need, content()), rarityName: content().raritiesById[need.rarity].name },
  };
}

// Which of an item's affixes matter to a class and which is worth
// reforging (the author: 319 A), by the spread of points of the class's
// evolution, a stat it counts as another weighed as that one (statWeightsOf:
// the Nekromanta's Zręczność as its Intelekt): a stat it puts much
// into is important; of the stats, the one it puts least into, the smallest
// of them on a tie, is worth reforging unless it is important too. Armor and
// magic resistance help every class and are neither. The author, 17.11.2026, of a
// Nekromanta told to reforge Intelekt: „nie zmieniłeś u zaklinaczki warto
// zakląć, to sie pokazuje nekromancie, a nie powinno i tym wielu innym
// klasom które miały rework statystyk” and „Zręczność liczy jako Intelekt
// przecież”. A form whose summons take their HP from its mana (`form`, #506)
// counts Mądrość as important (statWeightsOf).
//
// Since 22.12.2026 what a point of each stat really gives the wearer counts
// too (`gains`, powerPerPoint): a gracz asked why the Zręczność that gave his
// Kleryk 3000 Moc was to be reforged. The spread of points knows only what a
// class puts points into, and no Kleryk puts any into Zręczność, though its
// speed and dodge do more for one than anything else (with it a Kleryk won
// every duel against its own copy without). So a stat is important when the
// class puts much into it or it gives at least half of what the best one
// gives, and the one worth reforging is the one that gives least of those
// not important. Without `gains` (nothing worn) the spread alone decides.
export function affixHints(affixes, key, form = null, gains = null) {
  const weights = statWeightsOf(key, content(), form);
  const isStat = (affix) => content().statIds.includes(affix.stat);
  const much = (values, stat) => {
    const top = Math.max(0, ...Object.values(values));
    return top > 0 && (values[stat] ?? 0) * 2 >= top;
  };
  const important = (affix) => isStat(affix) && (much(weights, affix.stat) || (gains !== null && much(gains, affix.stat)));
  const gives = (affix) => (gains ?? weights)[affix.stat] ?? 0;
  const worst = affixes
    .map((affix, index) => ({ affix, index }))
    .filter(({ affix }) => isStat(affix) && !important(affix))
    .sort((a, b) => gives(a.affix) - gives(b.affix) || a.affix.value - b.affix.value)[0];
  return affixes.map((affix, index) => ({ important: important(affix), worth: worst?.index === index }));
}

// The affixes to choose from after a reforging: the item, the affix they
// replace and each new one as the item would show it; for an item a hired
// companion wears, who wears it and where (wearView).
function pendingView(pending, player = null) {
  if (!pending) return null;
  const { item, affix, options } = pending;
  // What each counts as for the player's own form (`as`), as in reforgeView.
  const counted = pending.companion || !player ? {} : statAsOf(gearKey(player.row.class_id, player.row.evolution, content()), content());
  const as = options.map((option) => (counted[option.stat] ? content().statsById[counted[option.stat]].name : null));
  return {
    itemId: item.id,
    name: itemName(item, content()),
    ...wearView(pending),
    old: affixLabel(beforeReforge(pending), affix),
    options: options.map((option) => affixLabel(withAffix(item, affix, option), affix)),
    ...(as.some(Boolean) && { as }),
    ...optionPowers(pending, player),
  };
}

// In the simplified mode, what each affix drawn gives the item: the change
// of its own Moc against the affix it replaces (`powers`, in the order of
// the options), for the one who wears it: the character (powerJudge) or a
// hired companion (companionPowers). For an item out of the bag, for the
// character where it can wear it, and beside it (`others`: the name and the
// same numbers) for each companion who can put it on now (the author,
// 12.12.2026: „I pewnie wiele innych spraw, poszukaj ich”). A player,
// 27.12.2026, about an archer: Mądrość +4800 and Zręczność −250, the numbers
// of another one of the team, and nothing said whose they were.
function optionPowers(pending, player) {
  if (!player || !simpleOn(player.row)) return {};
  const { item, affix, options } = pending;
  const { row } = player;
  const owner = { level: row.level, classLevel: row.class_level };
  /** @param {(one: any) => number} own */
  const changes = (own) => {
    const before = own(beforeReforge(pending));
    return options.map((option) => own(withAffix(item, affix, option)) - before);
  };
  const companionChanges = (companion) => {
    const powers = companionPowers(companion, owner, content());
    return changes((one) => powers.of(one).item);
  };
  if (pending.companion) return { powers: companionChanges(pending.companion) };
  const own = {};
  if (canUse(item.base, gearKey(row.class_id, row.evolution, content()), content()) && !content().slotsById[item.slot].locked) {
    const judge = powerJudge(engineCharacter(row), player.items.filter((one) => one.equippedSlot), content());
    own.powers = changes((one) => judge.of(one).item);
  }
  if (item.equippedSlot) return own;
  const team = teamOf(row);
  const cannot = wearFromOf(item, team, content());
  const others = team.companions
    .filter((companion) => !cannot.some((from) => from.id === companion.id))
    .map((companion) => ({ id: companion.id, name: companion.name, powers: companionChanges(companion) }));
  return { ...own, ...(others.length > 0 && { others }) };
}

// The reward waiting for a brotherhood's new standings (593 A and B), as
// its card lists it: the standings' names and the goods with their names and counts, Punkty Systemu and
// gold first; null when nothing waits.
function rewardView(due) {
  if (!due) return null;
  return { standings: due.standings.map((index) => content().settlement.standings[index].name), goods: rewardGoods(due) };
}

// The goods of such a reward ({ systemPoints, gold, herbs, parts, materials })
// with their names and counts.
export function rewardGoods(due) {
  const words = content().settlement.brotherhoodsPanel;
  const material = (key) => materialView(key, 1, content());
  return [
    ...(due.systemPoints > 0 ? [{ kind: 'systemPoints', name: words.systemPoints, count: due.systemPoints }] : []),
    ...(due.gold > 0 ? [{ kind: 'gold', name: words.gold, count: due.gold }] : []),
    ...Object.entries(due.herbs).map(([id, count]) => ({ kind: 'herb', key: id, name: content().herbsById[id].name, count })),
    ...Object.entries(due.parts).map(([id, count]) => ({ kind: 'part', key: id, name: content().partsById[id].name, count })),
    ...Object.entries(due.materials).map(([key, count]) => ({ kind: 'material', key, name: material(key).name, color: material(key).color, count })),
  ];
}

// The write that gives such a reward to a character with the Osada's state
// `next`, and the achievement `title` (an id) as claimed, its title to be
// worn; only while the character is as read.
export function rewardPaid(db, row, due, next, { title = null, now = 0 } = {}) {
  const herbs = counted('herbs', due.herbs);
  const parts = counted('parts', due.parts);
  const materials = counted('materials', due.materials);
  const others = foreign({ herb: due.herbs, material: due.materials, part: due.parts });
  const claimed = title ? [JSON.stringify({ ...JSON.parse(row.achievements ?? '{}'), [title]: now })] : [];
  return db
    .prepare(
      `UPDATE characters SET system_points = system_points + ?, gold = gold + ?, herbs = ${herbs.sql}, parts = ${parts.sql}, materials = ${materials.sql},
       foreign_stacks = ${others.sql}, settlement = ?${title ? ', achievements = ?' : ''}, version = version + 1
     WHERE id = ? AND version = ?`,
    )
    .bind(due.systemPoints, due.gold, ...herbs.binds, ...parts.binds, ...materials.binds, ...others.binds, JSON.stringify(next), ...claimed, row.id, row.version);
}

// The gifts for the standings with the Bractwa that wait here for whoever had
// not taken them on the Teren Bractw (giftsLeft in fresh-start.js), as the
// card over the standings shows them: the goods and the title; nothing for
// the others.
function giftsLeftView(row) {
  const gifts = giftsLeft(row);
  if (!gifts) return {};
  return { standingGifts: { goods: rewardGoods(gifts.all), title: gifts.title && titleOf(achievementOf(gifts.title, content()), row.appearance) } };
}

// POST /api/settlement/brotherhoods/gifts: „Odbierz” on that card: all of
// them, once. The Osada remembers it (`gifted`), so another opening of the
// glade gives them to nobody twice.
export async function claimStandingGifts(context) {
  const { row } = (await requirePlayer(context)).player;
  requireOpen(row, 'settlement');
  const gifts = giftsLeft(row);
  if (!gifts) throw new ApiError(409, 'no_gifts', 'Te podarunki są już odebrane.');
  const db = context.env.DB;
  const next = { ...settlementOf(row), gifted: context.now };
  const { standingGifts } = giftsLeftView(row);
  const after = await keptAndLoaded(db, row.id, [
    sameVersion(db, row),
    rewardPaid(db, row, gifts.all, next, { title: gifts.title, now: context.now }),
    db.prepare('DELETE FROM standing_gifts WHERE character_id = ?').bind(row.id),
  ]);
  return json({
    gifts: standingGifts,
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// { brotherhood }: "Odbierz" for a Bractwo's standings, on the card of the
// resident who speaks for it (593 A and B): the Punkty Systemu and the gift of
// every standing reached and not rewarded yet, at once. Its herbs go into the bag whatever
// it holds, as they take none of its places (29.11.2026). What comes is
// kept out of the Encyklopedia, as bought goods are.
export async function claimStandingReward(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'settlement');
  const body = await readJson(context.request);
  const brotherhood = content().settlement.brotherhoods.find((one) => one.id === body.brotherhood);
  if (!brotherhood) throw new ApiError(404, 'no_brotherhood', 'Nie ma takiego Bractwa.');
  requireOpen(row, placeOf(brotherhood.resident));
  const stored = settlementOf(row);
  const due = standingRewardsDue(brotherhood.id, pointsWith(stored)[brotherhood.id] ?? 0, stored.rewarded?.[brotherhood.id] ?? 0, content());
  if (!due) throw new ApiError(409, 'no_reward', 'Nagroda za ten stopień jest już odebrana.');
  const next = { ...stored, rewarded: { ...stored.rewarded, [brotherhood.id]: due.standings.at(-1) } };
  const result = await rewardPaid(context.env.DB, row, due, next).run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    reward: { brotherhood: brotherhood.name, ...rewardView(due) },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// Saves a board drawn anew (new orders came), and the day's wanted record
// first kept, if the Osada is still as read. It moves the character's
// version, as every other write of the Osada does, so an Osada action that
// read the character before it is refused instead of writing its older
// Osada over the record, which the next look would draw anew (the code
// review, 13.11.2026).
async function saveBoard(db, row, stored, board) {
  const next = JSON.stringify({ ...stored, board });
  if (next === (row.settlement ?? '{}')) return;
  await db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND settlement IS ?').bind(next, row.id, row.settlement ?? null).run();
}

// The goods of the Skrzynia Konta an order may take (#534, the author,
// 20.12.2026: „przy różnych oddaniach - np. zleceniach na tablicy zleceń -
// niech wliczają się przedmioty ze Skrzyni Konta, ale gdy będzie konieczne
// skorzystanie ze wspomnianej skrzyni - niech gra pyta czy to zrobić”): the
// chest's stacks of its good as [kind, good, count], the pantry's for fish,
// crops and dishes, and for any materials of a rarity every stack of that
// rarity; none for the Warsztat's and the jeweler's items, which go from
// the bag, nor while the chest is shut (`chest` null, chestStocks).
const CHEST_KINDS = { herb: 'herb', potion: 'potion', material: 'material', resource: 'resource', part: 'part', fish: 'pantry', crop: 'pantry', dish: 'pantry', mineral: 'mineral' };
function chestShares(good, chest) {
  const kind = CHEST_KINDS[good.kind];
  if (!kind || !chest) return [];
  if (isAnyMaterial(good)) return anyMaterialStacks(good.key, chest.material ?? {}, content()).map(([key, count]) => ['material', key, count]);
  const count = chest[kind]?.[good.key] ?? 0;
  return count > 0 ? [[kind, good.key, count]] : [];
}
const heldInChest = (good, chest) => chestShares(good, chest).reduce((sum, [, , count]) => sum + count, 0);

// What the chest has for the Osada's page (screens/settlement.js), read once.
// `orderChest`: how many pieces of each of its goods an order on the board could
// take from it, by the order's id ('daily' for the day's, 'weekly' for the
// week's), for its "Masz 3 z 10 (w Skrzyni Konta: 8)"; `giftChest`: what the
// residents like of it (chestGifts).
export async function chestForOsada(db, userId, player, board) {
  const chest = await chestStocks(db, userId, player.row);
  const apart = [[DAILY, board.daily], ...Object.entries(WEEKLY).map(([id, field]) => [id, board[field]])];
  const swaps = settlementSwaps(player.row, settlementOf(player.row), board);
  const orders = [...board.slots.flatMap(({ order }) => (order ? [order, ...(swaps[order.id] ?? [])] : [])), ...apart.flatMap(([id, period]) => (period?.order && !period.done ? [{ ...period.order, id }] : []))];
  return { orderChest: Object.fromEntries(orders.map((order) => [order.id, goodsOf(order).map((good) => heldInChest(good, chest))])), giftChest: chestGifts(player.row, chest) };
}

// "Oddaj" with the chest's pieces (`fromChest`, after the page asked): what
// the character lacks of each good moves from the chest to it first, its own
// pieces first (goodsOutOfChest), stack by stack, each move its own batch
// while the character is as read. A delivery that fails after it leaves
// the pieces with the character. Nothing moves while the character holds
// enough of everything, and "not enough" when the chest holds too few of any
// good as well.
async function takeOrderShortfall(db, userId, player, orderId, now) {
  const { row } = player;
  const board = settlementBoard(row, settlementOf(row), now);
  const order = findOrder(board, orderId);
  if (!order) return;
  const stocks = settlementGoods(row, player.items, now);
  const lacking = goodsOf(order)
    .map((good) => ({ good, missing: good.count - goodStock(good, stocks, content()) }))
    .filter(({ missing }) => missing > 0);
  if (lacking.length === 0) return;
  const chest = await chestStocks(db, userId, row);
  if (lacking.some(({ good, missing }) => heldInChest(good, chest) < missing)) {
    throw new ApiError(409, 'not_enough', 'Brakuje Ci jeszcze tego, o co proszą, także w Skrzyni Konta.');
  }
  const moves = lacking.flatMap(({ good, missing }) => {
    let left = missing;
    return chestShares(good, chest).flatMap(([kind, id, count]) => {
      const take = Math.min(count, left);
      left -= take;
      return take > 0 ? [{ kind, id, count: take }] : [];
    });
  });
  let current = row;
  for (const [index, move] of moves.entries()) {
    if (index > 0) current = (await loadPlayer(db, userId)).row;
    await goodsOutOfChest(db, userId, current, move);
  }
}

export async function getSettlement(context) {
  const { player } = await requirePlayer(context);
  requireOpen(player.row, 'settlement');
  const read = settlementOf(player.row);
  const board = settlementBoard(player.row, read, context.now);
  // The day's first look keeps what the day's wanted posters are drawn
  // from, with the board (wanted.js).
  const wanted = wantedToKeep(player.row, read, context.now);
  const stored = wanted ? { ...read, wanted } : read;
  await saveBoard(context.env.DB, player.row, stored, board);
  return json({
    settlement: settlementView(player, stored, board, context.now),
    character: characterView(player, context.now),
    ...(await chestForOsada(context.env.DB, player.row.user_id, player, board)),
  });
}

// What the privileges of the brotherhoods' oak (oak.js) add to an order
// delivered: now and then twice its gold (Hojny klient), parts (Części za
// zlecenie), and for the week's a gem (Kamień tygodnia). Drawn from the order
// itself, so the same whenever it is delivered. `gains`: the parts and the
// gem by their column, for the delivery's write (handOver); `view`: what the
// answer tells of them.
function oakPayment(row, board, orderId) {
  const order = findOrder(board, orderId);
  const field = periodOrder(orderId);
  const seed = `${row.id}:order:${field ? `${orderId}:${board[field].period}` : order.id}`;
  const generous = createRng(`${seed}:client`).chance(leafOf(row, 'generous-client'));
  const count = leafOf(row, 'order-parts');
  const parts = count > 0 ? oakParts(count, seed, content()) : {};
  const gem = isWeekly(orderId) && leafOf(row, 'weekly-gem') > 0 ? oakGem(seed, content()) : null;
  return {
    generous,
    gains: { parts, minerals: gem ? { [gem]: 1 } : {} },
    view: {
      ...(generous && { generous: true }),
      ...(count > 0 && { parts: Object.entries(parts).map(([id, many]) => ({ name: content().partsById[id].name, count: many })) }),
      ...(gem && { gem: content().mineralsById[gem].name }),
    },
  };
}

// { orderId }: hands over what an order asks for, for its gold, the
// brotherhood's reputation, the relation with the resident who posts the
// orders and maybe Punkty Systemu.
export async function deliverSettlementOrder(context) {
  const found = await requirePlayer(context);
  const { session } = found;
  requireOpen(found.player.row, 'board');
  const body = await readJson(context.request);
  // With `fromChest` what the order lacks comes from the Skrzynia Konta
  // first (#534), and the delivery goes on with the character as it is then.
  const player = body.fromChest === true ? (await takeOrderShortfall(context.env.DB, session.userId, found.player, body.orderId, context.now), await loadPlayer(context.env.DB, session.userId)) : found.player;
  const { row } = player;
  const stored = settlementOf(row);
  const board = settlementBoard(row, stored, context.now);
  const goods = settlementGoods(row, player.items, context.now);
  const block = deliverBlock(board, body.orderId, goods, content());
  if (block) throw new ApiError(block.code === 'no_order' ? 404 : 409, block.code, block.message);
  // With the glade the brotherhood's reputation, with the week's share (weeks.js).
  const done = deliverOrder(board, body.orderId, context.now, content(), sellBonusOf(player, context.now), weekFor(row, context.now));
  done.gold += fineGoldOf(findOrder(board, body.orderId));
  const extra = oakPayment(row, board, body.orderId);
  if (extra.generous) done.gold *= 2;
  const delivered = { gold: done.gold, systemPoints: done.systemPoints, ...(brotherhoodsOn() && { reputation: done.reputation }), ...extra.view };
  const next = { ...withRelation(row, afterOrder(row, stored, plainWorth(findOrder(board, body.orderId), content()), done.reputation), done.relation, context.now), board: done.board };
  // The narrator's quests "Wykonaj N zleceń w Osadzie" (question 95).
  const quests = JSON.stringify(addQuestProgress(questsNow(player, context.now), { orders: 1 }));
  const db = context.env.DB;
  // The Próby Gildii's trial too (guild-trials.js): set in the delivery's
  // batch just before its save, under that save's own condition (`where`,
  // about the character as read), so it moves only with the save, once for
  // two taps at once (the week's order makes the same Osada for both).
  // The order's Punkty Sławy too (fame.js), under the same condition, and
  // the achievements' count.
  const trial = (where) => [
    ...trialProgress(db, row.id, { orders: 1 }, context.now, where),
    ...sourceFamePoints(db, row.id, 'order', 1, context.now, where),
    ...featGains(db, row.id, { orders: 1 }, where),
  ];
  await handOver(db, player, done, { settlement: JSON.stringify(next), quests, trial, gains: extra.gains });
  const after = await loadPlayer(db, session.userId);
  return json({
    delivered,
    settlement: settlementView(after, next, done.board, context.now),
    character: characterView(after, context.now),
    ...(await chestForOsada(db, session.userId, after, done.board)),
  });
}

// The goods of a delivered order, one or several (deliverOrder's `take`),
// leave the character, and the order pays, all of it or nothing. Counted
// goods go from their columns, materials of any rarity from the stacks of it
// (materialsTaken). The Warsztat's items and the jeweler's jewels (#459)
// leave the bag, the weakest first: a favourite is never taken
// (favorites.js), and a gem set in a delivered item falls out and goes back
// to the minerals (757 B). Each column is written whole, so the payment goes
// only if the character is as read (its version and those columns) and every
// item is still in the bag, and the Próby Gildii's `trial` (a function of
// that condition) just before it, under the same; the items leave only with
// the payment.
async function handOver(db, player, done, { settlement, quests, trial = () => [], gains = {} }) {
  const { row } = player;
  const short = () => new ApiError(409, 'not_enough', 'Brakuje Ci jeszcze tego, o co proszą.');
  const favorites = favoriteIds(row);
  const columns = {};
  const held = (column) => (columns[column] ??= JSON.parse(row[column] ?? '{}'));
  const items = [];
  for (const good of done.take) {
    if (good.kind === 'craft' || good.kind === 'jewel') {
      const free = bagItems(player).filter((item) => !favorites.has(item.id) && !items.includes(item));
      const taken = craftedFor(free, good.key, good.count, content(), good.kind === 'jewel' ? 'jewel' : 'crafted');
      if (taken.length < good.count) throw short();
      items.push(...taken);
      continue;
    }
    const column = COLUMNS[good.kind];
    const taken = good.kind === 'material' ? materialsTaken(good, held(column), content()) : { [good.key]: good.count };
    if (Object.values(taken).reduce((sum, count) => sum + count, 0) < good.count) throw short();
    // What the page counted and the column has not yet: changed meanwhile.
    if (Object.entries(taken).some(([key, count]) => (held(column)[key] ?? 0) < count)) throw changed();
    columns[column] = addCounts(held(column), Object.fromEntries(Object.entries(taken).map(([key, count]) => [key, -count])));
  }
  // What comes back: the gems fallen out, and what the oak's privileges add.
  for (const [column, more] of [['minerals', fallenGems(items)], ...Object.entries(gains)]) {
    if (Object.keys(more).length > 0) columns[column] = addCounts(held(column), more);
  }
  const touched = Object.keys(columns);
  // One list however many: D1 takes a hundred bound values a query.
  const list = JSON.stringify(items.map((item) => item.id));
  const inBag = items.length > 0 ? ` AND (SELECT COUNT(*) FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))) = ?` : '';
  const bagBinds = items.length > 0 ? [row.id, list, items.length] : [];
  const saved = await db.batch([
    ...trial({
      sql: `(SELECT version FROM characters WHERE id = ?) = ?${touched.map((column) => ` AND (SELECT ${column} FROM characters WHERE id = ?) IS ?`).join('')}${inBag}`,
      binds: [row.id, row.version, ...touched.flatMap((column) => [row.id, row[column] ?? null]), ...bagBinds],
    }),
    db
      .prepare(
        `UPDATE characters SET gold = gold + ?, system_points = system_points + ?, settlement = ?, quests = ?${touched.map((column) => `, ${column} = ?`).join('')}, version = version + 1
         WHERE id = ? AND version = ?${touched.map((column) => ` AND ${column} IS ?`).join('')}${inBag}`,
      )
      .bind(done.gold, done.systemPoints, settlement, quests, ...touched.map((column) => JSON.stringify(columns[column])), row.id, row.version, ...touched.map((column) => row[column] ?? null), ...bagBinds),
    ...(items.length > 0
      ? [
          db
            .prepare(`DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?)) AND (SELECT settlement FROM characters WHERE id = ?) = ?`)
            .bind(row.id, list, row.id, settlement),
        ]
      : []),
  ]);
  if (saved.at(items.length > 0 ? -2 : -1).meta.changes !== 1) throw changed();
}

// A mug at the Karczma (question 116): for gold, the innkeeper tells
// today's rumor (settlement.js in the engine), and the relation with him
// grows. One a day: the day's rumor stays told until midnight.
export async function buyMug(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const stored = settlementOf(row);
  // The day's rumor the beggar's song told is the same the innkeeper tells,
  // still unused or used as it was.
  const today = rumorToday(stored.rumor, context.now, content());
  if (today && !today.song) throw new ApiError(409, 'told', 'Zbylut nie słyszał dziś nic nowego. Zajrzyj jutro.');
  const { song: _, ...rumor } = today ?? drawRumor({ character: engineCharacter(row), seed: `${row.id}:settlement` }, context.now, content()) ?? {};
  if (!rumor.areaId) throw new ApiError(409, 'no_rumor', 'Zbylut nie słyszał o niczym groźnym w miejscach, do których chodzisz.');
  const gold = mugCost(row.level, content());
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota na kufel.');
  const next = { ...stored, rumor, relations: grow(row, stored, content().settlement.tavern, context.now) };
  const result = await context.env.DB.prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
    .bind(gold, JSON.stringify(next), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  const board = settlementBoard(after.row, next, context.now);
  return json({ settlement: settlementView(after, next, board, context.now), character: characterView(after, context.now) });
}

// { candidateId }: hires one of this week's candidates for gold, when the
// camp's Kwatery have a free bed. Any standing with the innkeeper may hire,
// a lower one for more gold. The companion goes on the next exploration,
// unless as many as may go already go: then it is the Kwatery's reserve.
export async function hireCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  if (hired.length >= placesOf(player, context.now).places) throw new ApiError(409, 'no_bed', 'W Kwaterach w obozie nie ma wolnego posłania.');
  const candidate = candidatesOf(row, stored, context.now).find((one) => one.id === body.candidateId);
  if (!candidate) throw new ApiError(404, 'no_candidate', 'Tego kandydata już nie ma w Karczmie.');
  const gold = hireCost(candidate, content(), innkeeperPoints(stored));
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota na werbunek.');
  // One hired while as many as may go already go waits in the Kwatery as
  // their reserve (the third bed of their 3rd level).
  const reserve = companionsSetToGo(hired) >= companionsGoingMost(content());
  const next = { ...stored, companions: [...hired, reserve ? staying(candidate, true) : candidate] };
  const result = await context.env.DB.prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
    .bind(gold, JSON.stringify(next), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    ...(reserve && { text: companionText('hiredReserve', candidate, content()) }),
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// "Nowi kandydaci" (890 B): four other candidates for the rest of the
// week, for the gold candidateRedraw asks, up to redraws.perWeek times a
// week. The companions hired stay; the four before are gone.
export async function redrawCandidates(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const stored = settlementOf(row);
  const week = questPeriod('weekly', context.now, content()).key;
  const done = candidateDrawsOf(stored, context.now);
  const redraw = candidateRedraw(row.level, done, content());
  if (!redraw) throw new ApiError(409, 'no_redraws', 'W tym tygodniu nie wylosujesz już nowych kandydatów. Nowi przyjdą w poniedziałek.');
  if (row.gold < redraw.gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota na nowych kandydatów.');
  const next = { ...stored, candidateDraws: { week, count: done + 1 } };
  const result = await context.env.DB.prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
    .bind(redraw.gold, JSON.stringify(next), row.id, row.version, redraw.gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({ settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) });
}

// { companionId }: the companion leaves and does not come back as a
// candidate this week. It gives back the items it got from the bag, so
// they need free places there, and takes its own gear along. For a week it
// can be called back whole (`departed`, recallCompanion). Also while it is
// out on an exploration: it is not brought back from it (hunts.js).
export async function dismissCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const given = companion.gear.filter((item) => item.given);
  if (bagPlaces(player) + given.length > bagCapacityOf(player, context.now)) {
    throw new ApiError(
      409,
      'bag_full',
      given.length === 1
        ? `${companion.name} odda przedmiot z Twojego plecaka, a brakuje w nim miejsca.`
        : `${companion.name} odda przedmioty z Twojego plecaka, a brakuje w nim miejsca.`,
    );
  }
  const next = { ...stored, companions: hired.filter((one) => one !== companion), dismissed: [...(stored.dismissed ?? []), body.companionId], departed: departing(departedOf(row, stored, context.now), companion, context.now, content()) };
  const saved = JSON.stringify(next);
  const db = context.env.DB;
  const [, result] = await atomically(
    db,
    [
      sameVersion(db, row),
      db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(saved, row.id, row.version),
      ...given.map((item) => backToBag(db, row, item, saved, context.now)),
    ],
    changed,
  );
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) });
}

// { companionId }: one sent away not long ago comes back whole, free, to a
// free bed of the Kwatery: with its relation, talks and own gear, and its
// gift of the week taken if it was. It goes on the explorations or waits as
// the reserve, as one hired does.
export async function recallCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const departed = departedOf(row, stored, context.now);
  const back = departed.find((one) => one.companion.id === body.companionId)?.companion;
  if (!back) throw new ApiError(404, 'not_departed', 'Tego towarzysza nie można już zawołać z powrotem.');
  if (hired.length >= placesOf(player, context.now).places) throw new ApiError(409, 'no_bed', 'W Kwaterach w obozie nie ma wolnego posłania.');
  const reserve = companionsSetToGo(hired) >= companionsGoingMost(content());
  const next = {
    ...stored,
    companions: [...hired, staying(back, reserve)],
    dismissed: (stored.dismissed ?? []).filter((id) => id !== back.id),
    departed: departed.filter((one) => one.companion !== back),
  };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), row.id, row.version).run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    ...(reserve && { text: companionText('hiredReserve', back, content()) }),
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// An item a companion wore goes back to the bag, only after the batch's
// change of the Osada, saved as `saved`, went through. Each such batch
// begins with the assertion that the character is as read (sameVersion,
// atomic.js): another tap at the same moment saves the very same Osada, so
// this guard alone let the item come back once for each tap (#444's search,
// 17.12.2026).
const backToBag = (db, row, item, saved, now) => {
  const { given, ...data } = item;
  return db
    .prepare('INSERT INTO items (character_id, slot, data, created_at) SELECT ?, NULL, ?, ? WHERE EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND settlement = ?)')
    .bind(row.id, JSON.stringify(data), now, row.id, row.version + 1, saved);
};

// { companionId, itemId }: the companion puts on an item from the bag in
// its place (question 108 A), and what it wore there goes back to the bag.
// At home or at a profession's work, as the character's own equipment
// (inventory.js); an exploration keeps what it set out with, so one away
// on it waits for its return (one who stayed in the Kwatery does not).
export async function equipCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  requireCompanionHome(player, companion, context.now);
  const item = player.items.find((one) => one.id === body.itemId && !one.equippedSlot);
  if (!item) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma w plecaku.');
  requireOffRack(player, item);
  requireNotInSetting(player, item);
  const block = companionWearBlock(companion, item, content(), ownerLevels(row));
  if (block) throw new ApiError(403, block.code, block.message);
  const { id, equippedSlot, ...data } = item;
  const { companion: dressed, off } = wearOnCompanion(companion, data);
  const next = { ...stored, companions: hired.map((one) => (one === companion ? dressed : one)) };
  const saved = JSON.stringify(next);
  const db = context.env.DB;
  const [, result] = await atomically(
    db,
    [
      sameVersion(db, row),
      db
        .prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND EXISTS (SELECT 1 FROM items WHERE id = ? AND character_id = ? AND slot IS NULL)')
        .bind(saved, row.id, row.version, item.id, row.id),
      db
        .prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND settlement = ?)')
        .bind(item.id, row.id, row.id, row.version + 1, saved),
      ...off.map((one) => backToBag(db, row, one, saved, context.now)),
    ],
    changed,
  );
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) });
}

// „Załóż najlepsze” for a companion in the character's simplified mode
// (#287; the author, 12.12.2026: „trzeba jeszcze Towarzyszy tak samo
// uprościć”): what bestGear in the engine picks for it from the bag by its
// Moc (companionPower, the number on its page), of the items it may put on
// now (companionWearBlock), none a gem is being set in, the weapon first,
// as for the character's own (inventory.js).
function companionBestPicks(player, companion) {
  const owner = ownerLevels(player.row);
  const slots = companionSlots(content());
  const setting = itemsInSetting(player);
  const candidates = bagItems(player).filter((item) => slots.includes(item.slot) && !setting.has(item.id) && companionWearBlock(companion, item, content(), owner) === null);
  const judgeOf = (gear) => ({
    now: companionPower(companion, owner, content(), gear),
    power: (item) => companionPower(companion, owner, content(), [...gear.filter((worn) => worn.slot !== item.slot), item]),
  });
  const order = [...slots.filter((slot) => slot === 'weapon'), ...slots.filter((slot) => slot !== 'weapon')];
  return bestGear(judgeOf, companion.gear ?? [], candidates, order);
}

const nothingBetter = (companion) =>
  new ApiError(409, 'nothing_better', companion.appearance === 'female' ? 'Nic w plecaku nie podniesie Mocy towarzyszki.' : 'Nic w plecaku nie podniesie Mocy towarzysza.');

// ?companionId=…: what „Załóż najlepsze” would put on the companion: each
// pick's slot, its id and its share of the rise of the companion's Moc
// (`change`), with its Moc now (`before`) and after (`after`).
export async function companionBestPlan(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  requireSimple(player);
  const companion = (settlementOf(row).companions ?? []).find((one) => one.id === new URL(context.request.url).searchParams.get('companionId'));
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const { picks, before, after } = companionBestPicks(player, companion);
  return json({ companionId: companion.id, before, after, picks: picks.map(({ item, change }) => ({ slot: item.slot, id: item.id, change })) });
}

// { companionId, ids }: the companion puts on what companionBestPlan
// showed, the same items only: when the bag or its gear changed meanwhile
// and the picks differ, nothing is put on and the page asks again (409).
// Each pick comes from the bag in place of what the companion wore in its
// slot, which goes back to the bag, so the bag never needs more room. As
// equipCompanion: at home or at a profession's work, in one batch while the
// character is as read and every pick still in its bag.
export async function equipCompanionBest(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  requireSimple(player);
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  requireCompanionHome(player, companion, context.now);
  const { picks } = companionBestPicks(player, companion);
  if (picks.length === 0) throw nothingBetter(companion);
  const ids = picks.map(({ item }) => item.id);
  const asked = Array.isArray(body.ids) ? body.ids : [];
  if (asked.length !== ids.length || !ids.every((id) => asked.includes(id))) {
    throw new ApiError(409, 'picks_changed', 'Plecak albo założone przedmioty się zmieniły. Sprawdź jeszcze raz.');
  }
  let dressed = companion;
  /** @type {Record<string, any>[]} */
  const off = [];
  for (const { item } of picks) {
    const { id: _id, equippedSlot: _slot, ...data } = item;
    const worn = wearOnCompanion(dressed, data);
    dressed = worn.companion;
    off.push(...worn.off);
  }
  const next = { ...stored, companions: hired.map((one) => (one === companion ? dressed : one)) };
  const saved = JSON.stringify(next);
  const list = JSON.stringify(ids);
  const db = context.env.DB;
  const [, result] = await atomically(
    db,
    [
      sameVersion(db, row),
      db
        .prepare(`UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND (SELECT COUNT(*) FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?))) = ?`)
        .bind(saved, row.id, row.version, row.id, list, ids.length),
      db
        .prepare(`DELETE FROM items WHERE character_id = ? AND slot IS NULL AND id IN (SELECT value FROM json_each(?)) AND EXISTS (SELECT 1 FROM characters WHERE id = ? AND version = ? AND settlement = ?)`)
        .bind(row.id, list, row.id, row.version + 1, saved),
      ...off.map((one) => backToBag(db, row, one, saved, context.now)),
    ],
    changed,
  );
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) });
}

// ?companionId=…&itemId=…: what putting the bag's item on the companion
// would change (1288: „przy wyborze przedmiotu, jak zmienią się te
// liczby”), as an item's card in the bag shows it for the character
// (inventory.js, previewItem): the companion's numbers now and after, each
// change and a verdict on the whole (companionPreview in the engine), and
// what it wears in that slot now (`worn`, for the bag item's card, which
// has no companion's gear). With `slot` in place of the item, what taking
// off what it wears there would.
export async function previewCompanionItem(context) {
  const { player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const params = new URL(context.request.url).searchParams;
  const companion = (settlementOf(row).companions ?? []).find((one) => one.id === params.get('companionId'));
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const asked = params.get('itemId');
  const item = asked === null ? null : (player.items.find((one) => String(one.id) === asked && !one.equippedSlot) ?? null);
  if (asked !== null && !item) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma w plecaku.');
  const slot = item ? item.slot : params.get('slot');
  if (!companionSlots(content()).includes(slot)) throw new ApiError(400, 'wrong_slot', 'Towarzysz nie nosi przedmiotów w tym miejscu.');
  const { id: _id, equippedSlot: _slot, ...data } = item ?? {};
  const worn = companionAt(companion, ownerLevels(row), content()).gear.find((one) => one.slot === slot) ?? null;
  // `upgrades=off` ("Bez ulepszeń i kamieni" on the companion's page, a
  // player through the author, 15.12.2026): the item and what the companion
  // wears in its slot both without what was put into them, as the bag's
  // preview counts them (bareItem, compareWithoutUpgrades).
  const bare = params.get('upgrades') === 'off';
  const judged = bare ? { ...companion, gear: (companion.gear ?? []).map((one) => (one.slot === slot ? bareItem(one) : one)) } : companion;
  return json({
    companionId: companion.id,
    ...(item && { itemId: item.id }),
    slot,
    worn: worn ? itemView(worn, content()) : null,
    ...companionPreview(judged, ownerLevels(row), { item: item ? (bare ? bareItem(data) : data) : null, slot }, content(), { simple: simpleOn(row) }),
  });
}

// { companionId, slot }: the companion takes off what it wears in `slot`
// (the author, 6.11.2026: "Brakuje też opcji zdjęcia ekwipunku
// towarzyszowi, powinna być"), and the item goes to the bag: when and where
// an item may be put on it (at home or at a profession's work, not while
// the companion is away on an exploration), with room in the bag. The slot
// stays empty; the companion fights without it, as the character does
// without a weapon.
export async function unequipCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const slot = companionSlots(content()).includes(body.slot) ? body.slot : null;
  const { companion: bare, off } = slot ? takeOffCompanion(companion, slot) : { companion, off: [] };
  if (off.length === 0) throw new ApiError(404, 'item_not_found', companionText('noItem', companion, content()));
  requireCompanionHome(player, companion, context.now);
  if (bagPlaces(player) + off.length > bagCapacityOf(player, context.now)) {
    throw new ApiError(409, 'bag_full', 'Plecak jest pełny. Zrób w nim miejsce, żeby zdjąć przedmiot.');
  }
  const next = { ...stored, companions: hired.map((one) => (one === companion ? bare : one)) };
  const saved = JSON.stringify(next);
  const db = context.env.DB;
  const [, result] = await atomically(
    db,
    [
      sameVersion(db, row),
      db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(saved, row.id, row.version),
      ...off.map((one) => backToBag(db, row, one, saved, context.now)),
    ],
    changed,
  );
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now), character: characterView(after, context.now) });
}

// { companionId, slot, roll, ward }: one try at upgrading the item
// a hired companion wears in `slot` on the camp's Kowadło (the author:
// "niech tu będzie opcja kliknięcia w przedmiot i ulepszania go jak na
// Kowadle"), by the same rules as the character's own items (inventory.js):
// the Kowadło's levels, the chances, the price in the character's gold, iron
// ore and materials, and a Zwój ochronny where the item may break. Only the
// companion's item changes, kept in the Osada; a broken one is gone from
// its place. While the companion is away on an exploration it waits, as
// "Załóż z plecaka" does. The Osada and the payment are saved in one
// statement, only while the character is as read (its version), so two
// taps at once make and pay one try; and `roll`, the seed of the item's
// last try as the card showed it, makes a second tap of the same card no
// try even when it comes after the first is done.
export async function upgradeCompanionItem(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = hiredOf(stored);
  const { companion, item } = companionItemOf(stored, body);
  const changedItem = () => new ApiError(409, 'item_changed', 'Przedmiot albo zapasy zmieniły się w międzyczasie. Spróbuj jeszcze raz.');
  if (typeof body.roll === 'string' && body.roll !== (item.lastRoll ?? '')) throw changedItem();
  requireCompanionHome(player, companion, context.now);
  const db = context.env.DB;
  const hand = await upgradeHand(db, player, item, body, context.now);
  const plan = upgradePlan(hand.player, item, body, context.now);
  const pay = upgradePayment(plan);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const outcome = rollUpgrade(item, createRng(roll), content(), { warded: plan.warded, steady: plan.steady, week: plan.week });
  const next = { ...stored, companions: hired.map((one) => (one === companion ? upgradedOnCompanion(one, body.slot, outcome, roll) : one)) };
  const saved = JSON.stringify(next);
  // A broken item's gem falls out and goes back to the character's
  // minerals (the author's 757 B, 10.11.2026: „kamień wypada i wraca do
  // Twoich minerałów”), as from its own items (inventory.js).
  const gem = outcome.result === 'broken' ? fallenGem(item) : null;
  const gemSet = gem ? addTo('minerals', { [gem]: 1 }) : { sql: '', binds: [] };
  const [result] = await hand.run([
    db
      .prepare(`UPDATE characters SET settlement = ?, ${pay.set}${gemSet.sql}, version = version + 1 WHERE id = ? AND version = ? AND ${pay.enough}`)
      .bind(saved, ...pay.binds, ...gemSet.binds, row.id, row.version, ...pay.enoughBinds),
    // An upgrade that came off moves the Próby Gildii's trial on, as one of
    // the character's own items does, only with this try saved (its seed
    // makes the Osada saved its own).
    ...trialProgress(db, row.id, { upgrades: outcome.result === 'success' ? 1 : 0 }, context.now, {
      sql: '(SELECT settlement FROM characters WHERE id = ?) = ?',
      binds: [row.id, saved],
    }),
    // Its Punkty Sławy (fame.js), the same way.
    ...upgradeFamePoints(db, row.id, outcome, context.now, { sql: '(SELECT settlement FROM characters WHERE id = ?) = ?', binds: [row.id, saved] }),
  ], changedItem);
  if (result.meta.changes !== 1) throw changedItem();
  const after = await loadPlayer(db, session.userId);
  return json({
    ...hand.told,
    upgrade: {
      companionId: companion.id,
      slot: body.slot,
      name: itemName(item, content()),
      result: outcome.result,
      from: plan.view.level,
      to: outcome.upgrade,
      cost: plan.cost,
      // The pieces of materials it took, by key.
      ...(Object.keys(plan.taken).length > 0 && { materials: plan.taken }),
      ...(plan.warded && { warded: true }),
      ...(outcome.saved && { saved: true }),
      ...(plan.steady && { steadied: true }),
      ...(outcome.kept && { kept: true }),
      ...(gem && { gem: gemNamed(gem) }),
    },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// { companionId, stays }: the companion stays in the Kwatery (`stays`
// true, "Zostań w kwaterze") or goes on the explorations again ("Idź na
// wyprawy"), from the next one on. In a Drużyna every companion stays by
// itself (828 B), so none is sent out again while the character is in one;
// out of it each goes back to the setting kept here. Saved only while the
// character is as read.
export async function setCompanionStay(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  if (typeof body.stays !== 'boolean') throw new ApiError(400, 'invalid_stay', companionText('invalidStay', companion, content()));
  // At most as many go as a party has places beside the character; the
  // others wait in the Kwatery as reserves.
  if (!body.stays && companionStays(companion) && companionsSetToGo(hired) >= companionsGoingMost(content()))
    throw new ApiError(409, 'full_going', companionText('fullGoing', companion, content()));
  const next = { ...stored, companions: hired.map((one) => (one === companion ? staying(one, body.stays) : one)) };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    text: companionText(body.stays ? 'stayed' : 'goes', companion, content()),
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// { companionId }: the companion's gift of the week from its profession
// (question 112 A) goes to the character's goods, also while the
// character is away, as the bag stays at hand (DECISIONS.md, "Plecak pod
// ręką").
export async function takeCompanionGift(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  const gift = giftOf(companion, row, context.now);
  if (!gift) throw new ApiError(409, 'gift_taken', 'Prezent z tego tygodnia jest już odebrany. Następny w poniedziałek.');
  const next = { ...stored, companions: hired.map((one) => (one === companion ? { ...one, giftWeek: gift.week } : one)) };
  const column = COLUMNS[gift.kind];
  // Herbs and potions take none of the bag's places (herbs since 29.11.2026,
  // potions since 15.12.2026, #337): the gift always goes in.
  const key = jsonPath(gift.key);
  const result = await context.env.DB.prepare(
    `UPDATE characters SET settlement = ?, ${column} = json_set(${column}, ?, COALESCE(json_extract(${column}, ?), 0) + ?), version = version + 1 WHERE id = ? AND version = ?`,
  )
    .bind(JSON.stringify(next), key, key, gift.count, row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    gift: { name: gift.name, count: gift.count },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}

// { companionId }: a talk with a companion in the Kwatery, once a day (295
// A): it tells the next piece of its story once the relation has reached
// it, else a word of the day, and the relation grows (296 A).
export async function talkWithCompanion(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const companion = hired.find((one) => one.id === body.companionId);
  if (!companion) throw new ApiError(404, 'no_companion', 'Nie masz takiego towarzysza.');
  if (talkedToday(companion, context.now, content())) throw new ApiError(409, 'talked', 'Na dziś wystarczy. Porozmawiacie jutro.');
  // The relation with the week's share (weeks.js).
  const { talk, companion: after } = talkWith(companion, { seed: `${row.id}:settlement`, now: context.now, week: weekFor(row, context.now) }, content());
  const next = { ...stored, companions: hired.map((one) => (one === companion ? after : one)) };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const loaded = await loadPlayer(context.env.DB, session.userId);
  return json({
    talk,
    settlement: settlementView(loaded, next, settlementBoard(loaded.row, next, context.now), context.now),
    character: characterView(loaded, context.now),
  });
}

// „Porozmawiaj ze wszystkimi” in the Kwatery (1491 B, the author's choice,
// 5.12.2026, at a player's proposal to make the daily tasks take less
// time): a talk with each companion not talked to today, each as
// talkWithCompanion's (its own day's line, the same as a talk one by one),
// all saved at once over the character as read, so two taps talk once.
// Answered with each talk, by the companions' order in the Kwatery.
export async function talkWithAll(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'tavern');
  const stored = settlementOf(row);
  const hired = stored.companions ?? [];
  const week = weekFor(row, context.now);
  const talks = [];
  const companions = hired.map((companion) => {
    if (talkedToday(companion, context.now, content())) return companion;
    const { talk, companion: after } = talkWith(companion, { seed: `${row.id}:settlement`, now: context.now, week }, content());
    talks.push({ companionId: companion.id, talk });
    return after;
  });
  if (talks.length === 0) throw new ApiError(409, 'talked', 'Na dziś wystarczy. Porozmawiacie jutro.');
  const next = { ...stored, companions };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const loaded = await loadPlayer(context.env.DB, session.userId);
  return json({
    talks,
    settlement: settlementView(loaded, next, settlementBoard(loaded.row, next, context.now), context.now),
    character: characterView(loaded, context.now),
  });
}

// The rerolls of a board's dice for the page: the day's and those left.
const rerollsView = ({ daily, left }) => ({ daily, left });

// { orderId }: the order's die (24.11.2026): the order drawn anew at once,
// for free, while today's rerolls last (orderRerolls), one at a time: the
// board saved only if the character is as read, so two taps at once draw
// once.
export async function rerollSettlementOrder(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'board');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const settled = settlementBoard(row, stored, context.now);
  if (orderRerolls(settled, context.now, content()).left === 0) throw new ApiError(409, 'reroll_limit', 'Dziś nie masz już przelosowań zleceń. Nowe o północy.');
  const board = settlementReroll(row, stored, settled, body.orderId, context.now);
  if (!board) throw new ApiError(404, 'no_order', 'Tego zlecenia nie da się przelosować.');
  const next = { ...stored, board };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(context.env.DB, session.userId);
  return json({
    settlement: settlementView(player, next, board, context.now),
    character: characterView(after, context.now),
    ...(await chestForOsada(context.env.DB, session.userId, after, board)),
  });
}

// { orderId, choice }: the oak's Zlecenia po Twojemu: an order exchanged for one
// of those it may be (settlementSwaps), once, in its place and until its term;
// `choice` names what it asks for, so one gone meanwhile is never taken for
// another. Saved only if the character is as read.
export async function swapSettlementOrder(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'board');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const board = settlementSwap(row, stored, settlementBoard(row, stored, context.now), body.orderId, body.choice);
  if (!board) throw new ApiError(409, 'no_swap', 'Na to nie da się już zmienić. Zobacz propozycje jeszcze raz.');
  const next = { ...stored, board };
  const db = context.env.DB;
  const result = await db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), row.id, row.version).run();
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  return json({ settlement: settlementView(after, next, board, context.now), character: characterView(after, context.now), ...(await chestForOsada(db, session.userId, after, board)) });
}

// { orderId }: takes an order off the board for free; a new one comes later.
export async function rejectSettlementOrder(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'board');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const board = rejectOrder(settlementBoard(row, stored, context.now), body.orderId, context.now, content());
  if (!board) throw new ApiError(404, 'no_order', 'Tego zlecenia nie da się odrzucić.');
  const next = { ...stored, board };
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return json({ settlement: settlementView(player, next, board, context.now), character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

// { itemId, affix }: the Zaklinaczka draws one affix of an item anew, for
// gold and creatures' materials of a rarity, any of them added up, the most
// plentiful material first (piecesOfRarity in the engine).
// From a closer relation she draws two or three and the player keeps one
// (chooseReforged); until then they wait in the Osada and no other affix
// can be reforged. A worn item waits for the character at home, as at the
// Kowadło; one in the bag is reforged also while it is away. With
// { companionId, slot } in place of the item, the one a hired companion
// wears (reforgeOnCompanion).
export async function reforgeAtEnchantress(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'enchanter');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  if (pendingOf(stored, player.items)) throw new ApiError(409, 'choose_first', 'Najpierw wybierz afiks z poprzedniego zaklęcia.');
  if (body.companionId !== undefined) return reforgeOnCompanion(context, session, player, stored, body);
  const item = player.items.find((candidate) => String(candidate.id) === String(body.itemId));
  if (!item) throw new ApiError(404, 'item_not_found', 'Nie masz takiego przedmiotu.');
  requireUnworn(player, item, context.now);
  const times = item.reforged ?? 0;
  requirePaid(body);
  // The materials it lacks come from the Skrzynia Konta (at-hand.js).
  const db = context.env.DB;
  const cost = reforgeCost(item, times, content());
  const hand = await goodsAtHand(db, player, wantOfRarity(cost.materials), context.now);
  const materials = JSON.parse(hand.player.row.materials ?? '{}');
  const block = reforgeBlock(item, body.affix, { gold: row.gold, materials, times }, content());
  if (block) throw new ApiError(block.code.startsWith('invalid') || block.code === 'no_affixes' ? 400 : 409, block.code, block.message);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const options = reforgeOptions(item, body.affix, choicesOf(stored), createRng(roll), content());
  // The first new affix goes on the item at once; with more, the player
  // may take another of them instead (chooseReforged), and the old one is
  // kept only to show what they replace.
  const affixes = options.length > 0 ? withAffix(item, body.affix, options[0]).affixes : item.affixes;
  const { pending: _, ...rest } = stored;
  const next = {
    ...rest,
    relations: grow(row, stored, content().settlement.reforge, context.now),
    ...(options.length > 1 && { pending: { itemId: item.id, affix: body.affix, options, roll, reforged: times + 1, old: item.affixes[body.affix] } }),
  };
  const pay = takenOff('materials', cost.materials ? piecesOfRarity(materials, cost.materials, content()) : {});
  // As at the Kowadło: the item changes only if it and the character are as
  // seen here, and the payment only if this roll was saved.
  await hand.run([
    db
      .prepare(
        `UPDATE items SET data = json_set(data, '$.affixes', json(?), '$.reforged', ?, '$.lastRoll', ?)
         WHERE id = ? AND character_id = ? AND COALESCE(json_extract(data, '$.reforged'), 0) = ?
           AND (SELECT version FROM characters WHERE id = ?) = ?`,
      )
      .bind(JSON.stringify(affixes), times + 1, roll, item.id, row.id, times, row.id, row.version),
    db
      .prepare(
        `UPDATE characters SET gold = gold - ?, settlement = ?, materials = ${pay.sql}, version = version + 1
         WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough} AND EXISTS (SELECT 1 FROM items WHERE id = ? AND json_extract(data, '$.lastRoll') = ?)`,
      )
      .bind(cost.gold, JSON.stringify(next), ...pay.binds, row.id, row.version, cost.gold, ...pay.enoughBinds, item.id, roll),
  ], changed);
  const after = await loadPlayer(db, session.userId);
  const saved = after.items.find((candidate) => candidate.id === item.id);
  if (saved?.lastRoll !== roll) throw changed();
  const pending = pendingView(pendingOf(settlementOf(after.row), after.items), after);
  return json({
    ...hand.told,
    item: saved,
    gold: cost.gold,
    pending,
    // What the affix became, shown at once (the author: "zaklinaczka
    // przekuwa afiks a nie pokazuje na jaki").
    result: pending ? null : reforgeResult(item, saved, body.affix),
    character: characterView(after, context.now),
  });
}

// The reforging of an affix of the item a hired companion wears (gracz
// (poz. 213), 1.12.2026: „możliwość ulepszania zaklinania przedmiotów prosto
// z ekwipunku towarzyszy”), by the rules of the character's own items: the
// price, the materials, the two or three affixes to choose from at a closer
// relation and the relation's growth. While the companion is away on an
// exploration it waits, as at the Kowadło on its page (requireCompanionHome);
// one in the Kwatery is served also while the character explores. The item,
// kept in the Osada's record, and the payment are saved in one statement,
// only while the character is as read, so two taps at once make and pay one
// reforging. A choice waiting on the item names the companion, the slot and
// the mark of the affixes the reforging left it (pendingOf).
async function reforgeOnCompanion(context, session, player, stored, body) {
  const { row } = player;
  const { companion, slot, item, id } = companionItemOf(stored, body);
  requireCompanionHome(player, companion, context.now);
  const times = item.reforged ?? 0;
  requirePaid(body);
  // The materials it lacks come from the Skrzynia Konta (at-hand.js).
  const db = context.env.DB;
  const cost = reforgeCost(item, times, content());
  const hand = await goodsAtHand(db, player, wantOfRarity(cost.materials), context.now);
  const materials = JSON.parse(hand.player.row.materials ?? '{}');
  const block = reforgeBlock(item, body.affix, { gold: row.gold, materials, times }, content());
  if (block) throw new ApiError(block.code.startsWith('invalid') || block.code === 'no_affixes' ? 400 : 409, block.code, block.message);
  const roll = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const options = reforgeOptions(item, body.affix, choicesOf(stored), createRng(roll), content());
  // The first new affix goes on the item at once, as on the character's.
  const reforged = { ...(options.length > 0 ? withAffix(item, body.affix, options[0]) : item), reforged: times + 1, lastRoll: roll };
  const { pending: _, ...rest } = companionChanged(stored, companion, slot, reforged);
  const next = {
    ...rest,
    relations: grow(row, stored, content().settlement.reforge, context.now),
    ...(options.length > 1 && {
      pending: { companionId: companion.id, slot, mark: affixesMark(reforged), affix: body.affix, options, roll, reforged: times + 1, old: item.affixes[body.affix] },
    }),
  };
  const pay = takenOff('materials', cost.materials ? piecesOfRarity(materials, cost.materials, content()) : {});
  const saved = JSON.stringify(next);
  const [result] = await hand.run([
    db
      .prepare(`UPDATE characters SET gold = gold - ?, settlement = ?, materials = ${pay.sql}, version = version + 1 WHERE id = ? AND version = ? AND gold >= ? AND ${pay.enough}`)
      .bind(cost.gold, saved, ...pay.binds, row.id, row.version, cost.gold, ...pay.enoughBinds),
    ...settingFollows(db, row, companion.id, slot, item, reforged, saved),
  ], changed);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  const pending = pendingView(pendingOf(settlementOf(after.row), after.items), after);
  const shown = { ...reforged, id };
  return json({
    ...hand.told,
    item: shown,
    gold: cost.gold,
    pending,
    result: pending ? null : reforgeResult({ ...item, id }, shown, body.affix),
    character: characterView(after, context.now),
  });
}

// An affix before and after a reforging, as the item card shows them.
const reforgeResult = (before, after, affix) => ({ itemId: after.id, name: itemName(after, content()), old: affixLabel(before, affix), new: affixLabel(after, affix) });

// { option }: the affix the player keeps of those a reforging drew.
export async function chooseReforged(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'enchanter');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const pending = pendingOf(stored, player.items);
  if (!pending) throw new ApiError(404, 'no_choice', 'Nie ma afiksów do wyboru.');
  if (pending.companion) return chooseOnCompanion(context, session, player, stored, pending, body);
  requireUnworn(player, pending.item, context.now);
  const option = pending.options[body.option];
  if (!Number.isInteger(body.option) || !option) throw new ApiError(400, 'invalid_option', 'Wybierz jeden z afiksów.');
  const { affixes } = withAffix(pending.item, pending.affix, option);
  const db = context.env.DB;
  // Both only while this choice still waits, so it is made once, and while
  // the character is as read: the item's list of affixes is written whole,
  // so a raise at the Kuźnia saved meanwhile would lose its new affix (the
  // code review, 12.11.2026).
  await atomically(
    db,
    [
      sameVersion(db, row),
      db
        .prepare(
          `UPDATE items SET data = json_set(data, '$.affixes', json(?))
           WHERE id = ? AND character_id = ? AND COALESCE(json_extract(data, '$.reforged'), 0) = ?
             AND json_extract((SELECT settlement FROM characters WHERE id = ?), '$.pending.roll') = ?`,
        )
        .bind(JSON.stringify(affixes), pending.item.id, row.id, pending.reforged, row.id, pending.roll),
      db
        .prepare(`UPDATE characters SET settlement = json_remove(settlement, '$.pending'), version = version + 1 WHERE id = ? AND json_extract(settlement, '$.pending.roll') = ?`)
        .bind(row.id, pending.roll),
    ],
    changed,
  );
  const after = await loadPlayer(db, session.userId);
  if (settlementOf(after.row).pending?.roll === pending.roll) throw changed();
  const saved = after.items.find((candidate) => candidate.id === pending.item.id);
  if (JSON.stringify(saved?.affixes) !== JSON.stringify(affixes)) throw changed();
  return json({ item: saved, result: reforgeResult(beforeReforge(pending), saved, pending.affix), character: characterView(after, context.now) });
}

// The affix kept of those a reforging drew for the item a hired companion
// wears (pendingOf): written into the item in the Osada's record, the choice
// gone with it, in one statement, only while the character is as read, so
// the choice is made once. While the companion is away on an exploration it
// waits, as its other changes do.
async function chooseOnCompanion(context, session, player, stored, pending, body) {
  const { row } = player;
  requireCompanionHome(player, pending.companion, context.now);
  const option = pending.options[body.option];
  if (!Number.isInteger(body.option) || !option) throw new ApiError(400, 'invalid_option', 'Wybierz jeden z afiksów.');
  const chosen = withAffix(pending.worn, pending.affix, option);
  const { pending: _, ...next } = companionChanged(stored, pending.companion, pending.slot, chosen);
  const saved = JSON.stringify(next);
  const db = context.env.DB;
  const [result] = await db.batch([
    db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(saved, row.id, row.version),
    ...settingFollows(db, row, pending.companion.id, pending.slot, pending.worn, chosen, saved),
  ]);
  if (result.meta.changes !== 1) throw changed();
  const after = await loadPlayer(db, session.userId);
  const shown = { ...chosen, id: pending.item.id };
  return json({ item: shown, result: reforgeResult(beforeReforge(pending), shown, pending.affix), character: characterView(after, context.now) });
}

// The Zwój Niepamięci at the Pustelnik's for the page: its price past the
// free reset's level (null below it, where the reset is free in the
// Statystyki) and the scrolls the character holds, as he sells one only to
// a character without one.
function scrollView(row) {
  const gold = freeReset({ level: row.level, classLevel: row.class_level }, content()) ? null : statResetCost(row.level, content());
  return gold === null ? null : { gold, owned: row.oblivion_scrolls ?? 0 };
}

// { service: "path" | "scroll" | "evolution", evolutionId }: the
// Pustelnik's services for gold. "path" gives back the Skill Points of the
// class's skills, so the paths can be chosen anew (question 122 A), not
// after an evolution, whose paths change with it; "scroll" sells a Zwój
// Niepamięci, which resets the stat points in the Statystyki, at the price
// his reset of them had (question 124 A; the author, 15.11.2026: „niech
// sprzedaje go Sambor (tak jakby to robi, ale nadajmy temu taką formę)”),
// past the free reset's level and only to a character without one, so no
// scrolls are laid up at a low level's price; "evolution" changes the
// evolution for another of the class (question 123 A), with its skills from
// the start, the free reset of the stat points as after the first one and a
// Zwój Niepamięci, as every evolution brings. At home only, like the stat
// points and the skills.
export async function hermitService(context) {
  const body = await readJson(context.request);
  if (body.service === 'time') return buyTimePoints(context, body);
  if (body.service === 'chamber-put') return putIntoChamber(context, body);
  if (body.service === 'chamber-take') return takeFromChamber(context, body);
  if (hermitQualityOn() && body.service === 'quality') return drawQualityAnew(context, body);
  if (hermitQualityOn() && body.service === 'quality-keep') return keepQuality(context, body);
  if (body.service === 'level') return lowerItem(context, body);
  const { session, player } = await requireBuildPlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const character = engineCharacter(row);
  if (body.service === 'evolution') return changeEvolution(context, session, player, body);
  let gold;
  // What the service changes, with its value if it has one.
  let change;
  let binds = [];
  if (body.service === 'path') {
    if (character.evolution) throw new ApiError(409, 'evolved', 'Po ewolucji ścieżki zmieniają się razem z nią.');
    const skills = Object.fromEntries(Object.entries(character.skills).filter(([id]) => content().skillsById[id]?.evolution));
    if (Object.keys(skills).length === Object.keys(character.skills).length) throw new ApiError(409, 'nothing_to_reset', 'Nie masz jeszcze żadnej ścieżki do wyzerowania.');
    gold = pathResetCost(row.level, content());
    change = 'skills = ?';
    binds = [JSON.stringify(skills)];
  } else if (body.service === 'scroll') {
    const offer = scrollView(row);
    if (!offer) throw new ApiError(409, 'free_reset', 'Na Twoim poziomie punkty wyzerujesz za darmo w Statystykach.');
    if (offer.owned > 0) throw new ApiError(409, 'scroll_owned', 'Masz już Zwój Niepamięci. Pustelnik sprzeda Ci kolejny, gdy go zużyjesz.');
    gold = offer.gold;
    change = 'oblivion_scrolls = oblivion_scrolls + 1';
  } else {
    throw new ApiError(400, 'invalid_service', 'Pustelnik tego nie robi.');
  }
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const stored = settlementOf(row);
  const relations = grow(row, stored, content().settlement.hermit, context.now);
  const db = context.env.DB;
  const result = await db
    .prepare(`UPDATE characters SET gold = gold - ?, ${change}, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?`)
    .bind(gold, ...binds, JSON.stringify({ ...stored, relations }), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return json({ gold, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The Pustelnik's Punkty Czasu for the page: the price of one at the
// character's level (#548), the day's limit and what is left of it today
// (timePointsOffer).
function timePointsView(row, stored, now) {
  const { gold, daily, left } = timePointsOffer(stored.timePoints, now, content(), row.level);
  return { gold, daily, left };
}

// The names and words of the hut's squares and pages. Those of the Losowanie
// jakości only where it is on, and then the Przestrzeń Czasu names it too.
function hermitSpaces() {
  const { quality, time, ...spaces } = content().settlement.hermit.spaces;
  const { withQuality, ...plain } = time;
  return hermitQualityOn() ? { ...spaces, time: { ...plain, description: withQuality }, quality } : { ...spaces, time: plain };
}

// The Komora Czasu for the page (#548, time-chamber.js in the engine): its
// places, the hours of each rarity, and the items in it, each as the page
// shows an item, with when it went in and when its time is up.
function chamberView(stored) {
  const { places, hours } = content().settlement.hermit.chamber;
  return {
    places,
    hours,
    items: chamberEntries(stored.chamber).map(({ id, item, since, until }) => ({ id, item: { id, ...itemView(item, content()) }, since, until })),
  };
}

// { service: "chamber-put", itemId }: an item of the bag bound to the
// account goes into a free place of the Komora Czasu for its rarity's hours
// (#548). Not one worn, on a rack of the Zbrojownia or with a setting under
// way. Saved only while the character is as read and the item is still in
// its bag, so two taps at once put it in once.
async function putIntoChamber(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const item = bagItems(player).find((one) => one.id === Number(body.itemId)) ?? null;
  if (!item) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma już w plecaku.');
  requireOffRack(player, item);
  requireNotInSetting(player, item);
  const stored = settlementOf(row);
  const entries = chamberEntries(stored.chamber);
  const refusal = chamberRefusal(entries, item, content());
  if (refusal === 'not_bound') throw new ApiError(409, 'not_bound', 'Ten przedmiot nie jest przypisany do konta.');
  if (refusal === 'lowered') throw new ApiError(409, 'lowered', 'Pustelnik obniżył poziom tego przedmiotu, więc zostaje on przypisany do konta na stałe.');
  if (refusal === 'wheel') throw new ApiError(409, 'wheel', 'To nagroda z Koła Fortuny, więc zostaje przypisana do konta na stałe.');
  if (refusal === 'chamber_full') throw new ApiError(409, 'chamber_full', 'Wszystkie miejsca w Komorze Czasu są zajęte.');
  if (refusal) throw new ApiError(409, refusal, 'Tego przedmiotu Komora Czasu nie przyjmie.');
  const { id, equippedSlot, ...data } = item;
  const next = { ...stored, chamber: putInChamber(entries, id, data, context.now, content()) };
  const db = context.env.DB;
  await atomically(db, [
    sameVersion(db, row),
    assertion(db, '(SELECT COUNT(*) FROM items WHERE id = ? AND character_id = ? AND slot IS NULL) = 1', [id, row.id]),
    db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), row.id, row.version),
    db.prepare('DELETE FROM items WHERE id = ? AND character_id = ? AND slot IS NULL').bind(id, row.id),
  ]);
  return json({ put: { id }, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// { service: "chamber-take", id, ready }: an item of the Komora Czasu back
// to the bag, while it has a free place: without the binding once its time
// is up (chamberTaken), else bound as it went in, its time lost. „Odbierz”
// sends `ready`: then only once its time is up by the server's clock, as a
// page with a clock ahead of it shows an item ready too soon.
async function takeFromChamber(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const stored = settlementOf(row);
  const entries = chamberEntries(stored.chamber);
  const entry = entries.find((one) => one.id === Number(body.id));
  if (!entry) throw new ApiError(404, 'item_not_found', 'Tego przedmiotu nie ma już w Komorze Czasu.');
  if (bagCapacityOf(player, context.now) - bagPlaces(player) < 1) throw new ApiError(409, 'bag_full', 'Zrób miejsce w plecaku.');
  const { item, unbound } = chamberTaken(entry, context.now);
  if (body.ready === true && !unbound) throw new ApiError(409, 'not_ready', 'Znamię jeszcze nie zeszło z tego przedmiotu. Spróbuj za chwilę.');
  // The relation grows with an item collected once ready, never with one put
  // in, or putting and taking out would raise it for nothing.
  const relations = unbound ? grow(row, stored, content().settlement.hermit, context.now) : stored.relations;
  const next = { ...stored, chamber: entries.filter((one) => one !== entry), relations };
  const db = context.env.DB;
  await atomically(db, [
    sameVersion(db, row),
    db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), row.id, row.version),
    db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify(item), context.now),
  ]);
  return json({ taken: { unbound }, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// { service: "time", count }: Punkty Czasu for gold at the Pustelnik's (the
// author, 10.11.2026: "do 30 dziennie, 3000 złota za sztukę"), up to what
// is left of the day's limit. Also on an exploration, where they are of most
// use: they change nothing the report is counted with.
async function buyTimePoints(context, body) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'hermitage');
  const { count } = body;
  if (!Number.isInteger(count) || count < 1) throw new ApiError(400, 'invalid_count', 'Wybierz, ile Punktów Czasu kupić.');
  const stored = settlementOf(row);
  const offer = timePointsOffer(stored.timePoints, context.now, content(), row.level);
  if (offer.left < 1) throw new ApiError(409, 'daily_limit', 'Na dziś to już wszystkie Punkty Czasu od Pustelnika. Wróć jutro.');
  if (count > offer.left) throw new ApiError(409, 'daily_limit', 'Tyle Punktów Czasu Pustelnik dziś już nie sprzeda.');
  const gold = count * offer.gold;
  if (row.gold < gold) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const next = { ...stored, timePoints: offer.after(count), relations: grow(row, stored, content().settlement.hermit, context.now) };
  const db = context.env.DB;
  const result = await db
    .prepare('UPDATE characters SET gold = gold - ?, time_points = time_points + ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
    .bind(gold, count, JSON.stringify(next), row.id, row.version, gold)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return json({ gold, timePoints: count, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// The Pustelnik's change of evolution (hermitService).
async function changeEvolution(context, session, player, body) {
  const { row } = player;
  const stored = settlementOf(row);
  const offer = evolutionChangeView(row, stored);
  if (!offer) throw new ApiError(409, 'not_evolved', 'Najpierw wybierz ewolucję w zakładce Ewolucja.');
  if (!offer.choices.some((choice) => choice.id === body.evolutionId)) throw new ApiError(400, 'unknown_evolution', 'Ta ewolucja nie jest dla tej postaci.');
  if (row.gold < offer.price) throw new ApiError(409, 'not_enough_gold', 'Brakuje złota.');
  const next = { ...stored, evolutionChanges: (stored.evolutionChanges ?? 0) + 1, relations: grow(row, stored, content().settlement.hermit, context.now) };
  const db = context.env.DB;
  const result = await db
    .prepare(
      `UPDATE characters SET gold = gold - ?, evolution = ?, skills = ?, evolution_reset = ?, oblivion_scrolls = oblivion_scrolls + 1, settlement = ?, version = version + 1
       WHERE id = ? AND version = ? AND gold >= ? AND evolution IS NOT NULL`,
    )
    .bind(offer.price, body.evolutionId, JSON.stringify(evolvedSkills(body.evolutionId, content())), spentPoints(engineCharacter(row)) > 0 ? 1 : 0, JSON.stringify(next), row.id, row.version, offer.price)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return json({ gold: offer.price, oblivionScroll: true, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// "Testuj Osadę" on the test version, for the accounts with test mode
// (test-mode.js), where the deployment has the Osada.
async function requireTester(context) {
  const { session, player } = await requirePlayer(context);
  if (!settlementOn() || !content().settlement || !settlementTestsFor(context.env, session.user.login)) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  return { session, player };
}

// The standings to put everyone at.
export async function settlementTests(context) {
  await requireTester(context);
  return json({ standings: content().settlement.standings.map(({ id, name }) => ({ id, name })) });
}

// { action }: "open" opens the Osada below its level, "standing" (with
// `standing`) puts every brotherhood's reputation and every resident's
// relation at that standing's points, "orders" brings new orders to every
// slot of the board and this week's big one back, and "market" and
// "marketEnd" try the Targowisko (market.js).
export async function testSettlement(context) {
  const { session, player } = await requireTester(context);
  const { row } = player;
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  let next;
  if (body.action === 'open') {
    next = { ...stored, test: true };
  } else if (body.action === 'standing') {
    const standing = content().settlement.standings.find((one) => one.id === body.standing);
    if (!standing) throw new ApiError(400, 'invalid_standing', 'Nie ma takiego stopnia.');
    const everyone = (list) => Object.fromEntries(list.map(({ id }) => [id, standing.points]));
    next = { ...stored, reputation: everyone(content().settlement.brotherhoods), relations: everyone(content().settlement.residents) };
  } else if (body.action === 'orders') {
    next = { ...stored, board: stored.board && { ...stored.board, slots: stored.board.slots.map(() => ({ readyAt: context.now })), weekly: null } };
  } else if (body.action === 'market' || body.action === 'marketEnd') {
    next = await testMarket(context.env.DB, player, stored, body.action, context.now);
  } else {
    throw new ApiError(400, 'invalid_action', 'Nie ma takiego testu.');
  }
  const db = context.env.DB;
  const result = await db
    .prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw changed();
  return json({ character: characterView(await loadPlayer(db, session.userId), context.now) });
}
