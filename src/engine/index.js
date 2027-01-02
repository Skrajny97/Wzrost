// @ts-check
// The game engine: deterministic pure functions. State, time and the random
// seed always give the same result. No Date.now(), Math.random() or I/O here.

// Names of types more than one module gives its own (a loose shape of the
// game's data, mostly): the first module's here, so that the re-exports
// below name each once.
/** @typedef {import('./items.js').Affix} Affix */
/** @typedef {import('./combatant.js').Area} Area */
/** @typedef {import('./formulas.js').Balance} Balance */
/** @typedef {import('./workshop.js').Base} Base */
/** @typedef {import('./skills.js').Block} Block */
/** @typedef {import('./camp.js').Building} Building */
/** @typedef {import('./stats.js').Character} Character */
/** @typedef {import('./stats.js').Content} Content */
/** @typedef {import('./crafting.js').Counts} Counts */
/** @typedef {import('./towers.js').Encounter} Encounter */
/** @typedef {import('./pvp-arena.js').Fighter} Fighter */
/** @typedef {import('./hunt.js').Hunt} Hunt */
/** @typedef {import('./items.js').Item} Item */
/** @typedef {import('./fortress.js').Levels} Levels */
/** @typedef {import('./mining.js').Mineral} Mineral */
/** @typedef {import('./events.js').Option} Option */
/** @typedef {import('./quests.js').Period} Period */
/** @typedef {import('./items.js').Rng} Rng */
/** @typedef {import('./evolutions.js').Span} Span */
/** @typedef {import('./camp.js').Stored} Stored */
/** @typedef {import('./casino.js').Tier} Tier */

export { buildContent } from './content.js';
export { overlayKey, overlayTexts } from './overlay.js';
export { namedLevels, withLevels, withPace } from './pace.js';
export { countEvents, createRng } from './rng.js';
export * from './formulas.js';
export * from './stats.js';
export * from './items.js';
export * from './gear.js';
export * from './side-stats.js';
export * from './stat-gives.js';
export * from './stat-points.js';
export * from './play-time.js';
export * from './progression.js';
export * from './combatant.js';
export { sharedBonus, simulateFight } from './combat.js';
export * from './damage-kinds.js';
export * from './hunt.js';
export * from './threat.js';
export * from './unlocks.js';
export * from './cultivation.js';
export * from './camp.js';
export * from './fortress.js';
export * from './fire.js';
export * from './shop.js';
export * from './exchange.js';
export * from './builder-spirit.js';
export * from './events.js';
export * from './crafting.js';
export * from './preview.js';
export { realDamage, realDamageKey } from './real-damage.js';
export * from './quests.js';
export * from './skills.js';
export * from './skill-demo.js';
export * from './notifications.js';
export * from './professions.js';
export * from './brewing.js';
export * from './potions.js';
export * from './workshop.js';
export * from './mining.js';
export * from './fishing.js';
export * from './farming.js';
export * from './blessings.js';
export * from './cooking.js';
export * from './minigame.js';
export * from './work-orders.js';
export * from './jewelcraft.js';
export * from './mail.js';
export * from './gifts.js';
export * from './encyclopedia.js';
export * from './evolutions.js';
export * from './gift-codes.js';
export * from './settlement.js';
export { acornShare, bonusAcorns, oakAcorns, oakPrivileges, privilegesTaken, relationDrops, worthDrops } from './settlement-oak.js';
export * from './brotherhood-rewards.js';
export * from './brotherhood-place.js';
export { bestOf, startGifts } from './brotherhood-start.js';
export { CARGOES, cargoOf, cargoesFor, isOnceAWeek, itemRests, wagonBrings, wagonGathered, wagonItem } from './brotherhood-wagon.js';
export * from './brotherhood-book.js';
export { areFriends, atHand, atTable, haveQuarrelled } from './brotherhood-work.js';
export { acornsOf, feastNear, feastOn, keepFeast, leavesOf, leavesReady, matesFor, oakGem, oakParts, tableFood, takeLeaf, waitsFrom } from './brotherhood-oak.js';
export { carersFor, chooseWay, giveCare, hearTaught, learnFrom, pupilsFor, waysOpen } from './brotherhood-ways.js';
export { beyondKnown, handsOf, roadBrings, roadFood, roadOf, roadsGathered, roadsMost, roadsOpen, sayingOf, takeRoad, travellersFor } from './brotherhood-roads.js';
export { answerTrouble, askCost, askHours, askOf, bedsFree, giveMedicine, handsFor, isAsAsked, likedOnTheWay, lineOf, meetAsk, nextAsk, takeIn, troubleOf, troublePlace, wayCost, wayGains, withAsk, withGuests, withTrouble } from './brotherhood-life.js';
export {
  aheadOf,
  aimRoom,
  dearNow,
  dearer,
  drivenBy,
  driverOf,
  forHouse,
  gatherRoom,
  goodOf,
  helpsItself,
  houseNeeds,
  isShut as roomIsShut,
  isTired,
  knownKeys,
  makes as roomMakes,
  minutesAnHour,
  offersOf,
  onWagon,
  personOf,
  pileOf,
  powerOf as roomPower,
  restAfter,
  roomHolds,
  roomOf,
  pupilOf,
  storeHolds,
  tradesOf,
  wagonHolds,
  wagonLeaves,
  wagonSetsOff,
  wagonWeek,
  wantsHome,
  wayOf,
  wayPower,
  waitingIn,
  workersOf,
} from './brotherhood-work.js';
export * from './parties.js';
export * from './forge.js';
export * from './ascension.js';
export * from './companions.js';
export * from './market.js';
export * from './stable.js';
export * from './casino.js';
export * from './chest-gold.js';
export * from './bandit.js';
export * from './tannery.js';
export * from './tavern-food.js';
export * from './time-chamber.js';
export * from './quality.js';
export * from './lowering.js';
export * from './resident-gifts.js';
export * from './resident-relation.js';
export * from './names.js';
export { refusedTextKind } from './chat-guard.js';
export * from './mentions.js';
export * from './towers.js';
export * from './portals.js';
export * from './labyrinth.js';
export * from './core.js';
export * from './core-power.js';
export * from './cards.js';
export * from './card-collection.js';
export * from './trophies.js';
export * from './hunting-ground.js';
export * from './card-residents.js';
export * from './trial-hall.js';
export * from './pvp-arena.js';
export * from './arena-leagues.js';
export * from './card-arena.js';
export * from './team-arena.js';
export * from './guild-beast.js';
export * from './guild-strike.js';
export * from './guild-trials.js';
export * from './guild-seat.js';
export * from './guild-laboratory.js';
export * from './guild-fame-chest.js';
export * from './guild-help.js';
export * from './guild-shrine.js';
export * from './guild-bet.js';
export * from './guild-expedition.js';
export * from './guild-gate.js';
export * from './guild-map.js';
export * from './guild-teams.js';
export * from './guild-wars.js';
export * from './guild-siege.js';
export * from './keeper.js';
export * from './keeper-night.js';
export * from './conquest.js';
export * from './reward-goods.js';
export * from './guild-heroes.js';
export * from './guild-lands.js';
export * from './guild-stall.js';
export * from './cosmetics.js';
export * from './discounts.js';
export * from './friday-sale.js';
export * from './payments.js';
export * from './insight.js';
export * from './wanted.js';
export * from './weeks.js';
export * from './fame.js';
export * from './account-chest.js';
export * from './party-events.js';
export * from './achievements.js';
export * from './winter.js';
export * from './limited-goods.js';
export * from './andrzejki.js';
export * from './wigilia.js';
export * from './newyear.js';
export * from './orbs.js';
export * from './profession-orbs.js';
export * from './world-boss.js';
export * from './day-signs.js';
export * from './hunt-yield.js';
export * from './hunt-news.js';
export * from './discord-draw.js';
