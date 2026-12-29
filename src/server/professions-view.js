// The professions as the page draws them, and the herbs and potions in the
// bag. Kept apart from professions.js, which needs characters.js, so that
// characters.js can draw the view without a loop between the two.

import {
  baseClasses,
  baseFamily,
  brewCap,
  brewChance,
  carryLimit,
  companionAt,
  companionFormId,
  companionSlots,
  cookCap,
  craftChance,
  craftCost,
  craftLevels,
  craftLuck,
  craftUpgrades,
  craftableBases,
  cropsPerHour,
  dishMinutes,
  farmingMinutes,
  farmingYield,
  fightKind,
  fishPerHour,
  fishSlots,
  fishingMinutes,
  fishingYield,
  gatheringMinutes,
  gatheringYield,
  gearWearers,
  gemOf,
  gemsMovedFor,
  herbSlots,
  herbsPerHour,
  isUnlocked,
  itemMinutes,
  itemView,
  jewelBases,
  jewelChance,
  jewelMaxCount,
  jewelMinutes,
  jewelOres,
  jewelPatternLevel,
  masteryChance,
  mealBonusText,
  mealName,
  mealOf,
  mealMinutes,
  mealStacks,
  mealStrength,
  mineralsPerHour,
  movedGemLevels,
  miningMinutes,
  mostDishes,
  mostPotions,
  oreOf,
  partSource,
  patternLevel,
  plotCount,
  potionMinutes,
  potionPrice,
  potionUsable,
  professionOpen,
  professionStatBonus,
  professionState,
  professionUnlockLevel,
  professionXpToNext,
  scrollMinutes,
  setMinutes,
  settleCrafting,
  timedKind,
  usablePotions,
  veinGoldPerHour,
} from '../engine/index.js';
import { content } from './content.js';
import { craftingOn, professionsOn, settlementOn } from './features.js';
import { t } from './i18n.js';
import { leafOf } from './oak.js';
import { perkOf } from './perks.js';
import { decimalText, say } from '../engine/text.js';

// The herbs and the potions the character carries, by id, as the row keeps
// them.
export const herbsOf = (row) => JSON.parse(row.herbs ?? '{}');
export const potionsOf = (row) => JSON.parse(row.potions ?? '{}');
// The gems and ores of Górnictwo, by id, which take no room in the bag.
export const mineralsOf = (row) => JSON.parse(row.minerals ?? '{}');
// The fish of Rybołówstwo, the crops of Rolnictwo and the dishes of
// Gotowanie, by id: the Spiżarnia, which takes no room in the bag either
// (fishing.js).
export const pantryOf = (row) => JSON.parse(row.pantry ?? '{}');
// The parts of the Warsztat the character has at `now`, those of the Stół
// rozbiórki's orders done by then among them, as the Warsztat counts them
// (workshop.js; craftingState in characters.js, not imported here).
export const partsAt = (row, now) => settleCrafting({ materials: {}, parts: JSON.parse(row.parts ?? '{}'), queue: JSON.parse(row.crafting ?? '[]') }, now).parts;

// A potion's ingredient beside its herbs (1.12.2026, in place of the
// catalysts): where it is kept, the column of a part of the Warsztat
// (`parts`) or of a fish or a crop of the Spiżarnia (`pantry`), with its
// name and group (part, fish or crop); null for one the data no longer has.
export function potionIngredient(id) {
  const part = content().partsById[id];
  if (part) return { column: 'parts', name: part.name, group: 'part' };
  const good = content().pantryById[id];
  return good && good.group !== 'dish' ? { column: 'pantry', name: good.name, group: good.group } : null;
}

// What a brewing or a cooking lacks first of all it `needs`, by id, by its
// name; null when the `stock` has everything. „Powtórz ostatnie”
// (last-work.js) asks for as many pieces as the last time, whatever is left.
export function lackText(needs, stock) {
  const id = Object.keys(needs).find((one) => (stock[one] ?? 0) < needs[one]);
  if (id === undefined) return null;
  const { name } = content().herbsById[id] ?? content().partsById[id] ?? content().pantryById[id] ?? { name: id };
  return `Brakuje: ${name} (potrzeba ${needs[id]}).`;
}

// A mineral's colour: its own (Kamień Peruna and Kamień Wyraju, as rare in
// name as the Diament), a gem's rarity's, an ore's that of the first rarity whose jewellery it sets.
export const mineralColor = (mineral) => mineral.color ?? content().raritiesById[mineral.rarity ?? mineral.for[0]].color;

// The minerals in the bag, one entry for each, with the scrapper's price of
// one at the camp's Skup złomu (sellBonus), as the herbs; a gem with the
// rarity it gives jewellery and its bonus when set.
export function bagMinerals(row, sellBonus) {
  const minerals = mineralsOf(row);
  return content().minerals
    .filter((mineral) => (minerals[mineral.id] ?? 0) > 0)
    .map((mineral) => ({
      id: mineral.id,
      kind: mineral.kind,
      name: mineral.name,
      description: mineral.description,
      count: minerals[mineral.id],
      price: mineral.price * (1 + sellBonus),
      color: mineralColor(mineral),
      ...(mineral.kind === 'gem'
        ? { rarityName: content().raritiesById[mineral.rarity].name, bonus: mineral.setBonus, ...(mineral.setOnly && { setOnly: true }) }
        : { rarityNames: mineral.for.map((id) => content().raritiesById[id].name) }),
    }));
}

// The Spiżarnia's goods, one entry for each, with the innkeeper's price of
// one: Zbylut pays the price itself, as the camp's Skup złomu raises only
// the scrapper's (1057); `group`: a fish, a crop or a dish, a dish with
// its meal's bonus in words and the meals its portions make, of one up to
// the most at once (`stacks`: each one's name and bonus, mealStacks).
export function bagPantry(row) {
  const pantry = pantryOf(row);
  return content()
    .pantry.filter((good) => (pantry[good.id] ?? 0) > 0)
    .map((good) => ({
      id: good.id,
      group: good.group,
      name: good.name,
      description: good.description,
      count: pantry[good.id],
      price: good.price,
      ...(good.group === 'dish' && { bonus: mealBonusText(good, content()), stacks: mealStacks(good, content(), leafOf(row, 'hearty-meal') || 1) }),
    }));
}

// The meal at work (cooking.js; 999.5 v2): its dish, its name and bonus in
// words with its portions ("Żurek ×2", the bonuses that many times), and
// the minutes of explorations it still works for, of how many (#335: up
// to 6 portions, those past 3 lengthening it, mealMinutes); null
// without one, or where the game has no Gotowanie. `swap`: the words
// asking before another dish takes its place (hunts.js, mealAtStart), and
// `note`, the line on another dish's card in the Spiżarnia saying so
// before "Zjedz" (24.11.2026), {dish}, {current} and {time} filled in by
// the page.
export function mealView(row) {
  if (!content().cooking) return null;
  const meal = mealOf(row.meal, content());
  if (!meal) return null;
  const dish = content().dishesById[meal.dish];
  const { texts } = content().cooking;
  return {
    id: dish.id,
    name: mealName(dish, mealStrength(meal.portions, content()), content()),
    bonus: mealBonusText(dish, content(), mealStrength(meal.portions, content())),
    portions: meal.portions,
    left: meal.left,
    // Twice as long with the oak's Syta potrawa (oak.js).
    minutes: Math.max(meal.left, mealMinutes(meal.portions, content(), leafOf(row, 'hearty-meal') || 1)),
    swap: { title: texts.swapTitle[0], text: texts.swapText[0], eat: texts.swapEat[0], note: texts.swapNote[0] },
  };
}

// What a work's form says of its mastery's chance (952.3 A, 952.4 A): a
// herb's or a mineral's of one more (`texts.mastery`, {chance} in percent),
// or null while it is still 0, before the mastery's level.
function masteryText(table, texts, level) {
  const chance = masteryChance(table, level);
  return chance > 0 ? say(texts, 'mastery', 0, { chance: decimalText(chance * 100, content()) }) : null;
}

// What the page tells a character whose level is between a gem's of before
// 0.8.49 and its level now (3053 A), or null.
function movedText(texts, level) {
  if (!gemsMovedFor(level, content())) return null;
  const [a, b, c, d] = movedGemLevels(content());
  return say(texts, 'moved', 0, { a, b, c, d });
}

// Whether the character knows the recipe of a potion: Alchemia open and at
// least at the potion's level. Brewing needs it. Using a potion
// needs it or, since 1272 (26.11.2026), the potion's level of the character
// (potionUsableBy); until then only the recipe (the author's Wymiana,
// 27.10.2026: "Jeśli gracz w wyniku wymiany wejdzie w posiadanie mikstury
// jakiejś przed odblokowaniem jej receptury albo w ogóle nawet Profesji
// Alchemii to nie może jej użyć").
export function potionKnown(row, potion) {
  if (!professionsOn() || !isUnlocked('professions', row.level, content())) return false;
  const alchemy = content().professions.find((profession) => profession.id === content().brewing.profession);
  const { level } = professionState(JSON.parse(row.professions ?? '{}'), alchemy.id);
  return professionOpen(alchemy, row.level, content()) && potion.level <= level;
}

// Whether the character may use a potion (1272, potionUsable in the
// engine's potions.js): from the potion's level of the character, or with
// its recipe known (potionKnown), as before, so no one loses a potion it
// could use before, and an alchemist ahead of its character keeps all it
// brews. Drinking, taking along, a party member's potions, the threat, the
// Sala prób and the Wymiana's view all ask this.
export const potionUsableBy = (row, potion) => potionUsable(potion, row.level, potionKnown(row, potion));

// The potions the character carries that it may use (potionUsableBy).
export const usablePotionsOf = (row) => usablePotions(potionsOf(row), row.level, content(), (potion) => potionKnown(row, potion));

// The herbs in the bag, one entry for each herb, with the scrapper's price of
// one at the camp's Skup złomu (sellBonus). They take none of the bag's
// places (29.11.2026).
export function bagHerbs(row, sellBonus) {
  const herbs = herbsOf(row);
  return content().herbs
    .filter((herb) => (herbs[herb.id] ?? 0) > 0)
    .map((herb) => ({
      id: herb.id,
      name: herb.name,
      description: herb.description,
      count: herbs[herb.id],
      price: herb.price * (1 + sellBonus),
    }));
}

// The potions in the bag, as the herbs: one entry for each, with the
// scrapper's price of one (the page splits them into the stacks that take
// the bag's places), and how it is used (potions.js): `heal` and
// `mana`, `cure` or `revive` work by themselves in fights and go along on
// explorations (`carry` of them at most, null for one each fight), a healing
// potion and a potion for a time can be drunk from the bag (`drink`, with
// its `verb`), and all of it only from the potion's `level` of the character
// on or with its recipe known (`usable`, potionUsableBy, 1272).
export function bagPotions(row, sellBonus) {
  const potions = potionsOf(row);
  return content().potions
    .filter((potion) => (potions[potion.id] ?? 0) > 0)
    .map((potion) => ({
      id: potion.id,
      name: potion.name,
      description: potion.description,
      count: potions[potion.id],
      price: potionPrice(potion, content()) * (1 + sellBonus),
      fight: fightKind(potion),
      // How strong it is in a fight: the share of HP or mana it gives back.
      amount: fightKind(potion) ? potion.effect[/** @type {string} */ (fightKind(potion))] : null,
      cures: potion.cures ?? null,
      carry: carryLimit(potion, null),
      drink: Boolean(potion.effect.heal || timedKind(potion)),
      verb: potion.verb ?? t('Wypij'),
      level: potion.level,
      usable: potionUsableBy(row, potion),
    }));
}

// The Profesje tab: the System's words at its top, each profession with its
// level and the stats it gave; the gathering of Zielarstwo: its place, the
// slider, how many herbs at once, past its mastery the chance of a herb
// twice (masteryText), and each herb, known or hidden by the System; and the
// brewing of Alchemia: its place, a potion's minutes, the chance of an extra
// potion (with its mastery's, brewChance) and each recipe, known (with its
// herbs, its ingredient beside them with those at hand, and the most potions
// at once, by the parts at `now` too) or hidden; and the Warsztat of
// Rzemiosło: its place, the slots with their patterns, known (with what
// one item takes) or hidden, and the rarities, once Rzemiosło opens.
// Null while the professions are hidden in this deployment or not unlocked
// yet.
export function professionsView(row, now) {
  if (!professionsOn() || !isUnlocked('professions', row.level, content())) return null;
  const professions = JSON.parse(row.professions ?? '{}');
  const herbs = herbsOf(row);
  const potions = potionsOf(row);
  // The herbs, and for the ingredients beside them the Spiżarnia's fish and
  // crops and the parts, by id (1.12.2026).
  const stock = { ...herbs, ...pantryOf(row), ...partsAt(row, now) };
  const { gathering, brewing, workshop } = content();
  const gatherer = professionState(professions, gathering.profession);
  const brewer = professionState(professions, brewing.profession);
  const crafter = professionState(professions, workshop.profession);
  const hidden = content().professionTexts.hidden;
  // A potion's chance of an extra one, with the mastery's share past the
  // 100th level of Alchemia (952.3 A).
  const potionChance = brewChance(brewer.level, content());
  return {
    // The System's words at the top of the tab.
    intro: content().professionsIntro,
    list: content().professions.map((profession) => {
      const { level, xp } = professionState(professions, profession.id);
      return {
        id: profession.id,
        name: profession.name,
        kind: profession.kind,
        description: profession.description,
        // Rzemiosło waits locked where it is switched off.
        soon: Boolean(profession.soon) || (profession.id === workshop.profession && !craftingOn()),
        // A profession that opens later than the tab waits for its level.
        locked: !professionOpen(profession, row.level, content()),
        unlockLevel: professionUnlockLevel(profession, content()),
        level,
        xp,
        xpToNext: level < profession.maxLevel ? professionXpToNext(profession, level) : 0,
        maxLevel: profession.maxLevel,
        stats: profession.stats.map((stat) => ({ id: stat, name: content().statsById[stat].name, bonus: professionStatBonus(profession, level) })),
      };
    }),
    gathering: {
      professionId: gathering.profession,
      place: gathering.place,
      minutes: gatheringMinutes(content()),
      spread: gathering.spread,
      // How many herbs at once now, and from which levels more.
      slots: herbSlots(gatherer.level, content()),
      slotLevels: gathering.slots,
      about: gathering.about,
      // Past Zielarstwo's mastery, its chance of a herb twice (952.3 A).
      mastery: masteryText(gathering, content().professionTexts, gatherer.level),
      herbs: content().herbs.map((herb) =>
        herb.level <= gatherer.level
          ? {
              id: herb.id,
              name: herb.name,
              description: herb.description,
              level: herb.level,
              perHour: herbsPerHour(herb, gatherer.level, content(), perkOf(row, 'herbYield')) * gatheringYield(content()),
              count: herbs[herb.id] ?? 0,
            }
          : { id: herb.id, level: herb.level, hidden: true, hint: say({ hidden }, 'hidden', 0, { level: herb.level }) },
      ),
    },
    // Potions on explorations: the healing mark to choose from, and how
    // many fights (and so potions of a kind) each length has.
    potionUse: {
      healBelow: content().potionUse.healBelow,
      healBelowChoices: content().potionUse.healBelowChoices,
      fightsByMinutes: content().balance.hunt.fightsByMinutes,
    },
    brewing: {
      professionId: brewing.profession,
      place: brewing.place,
      // One potion's minutes at this level; a brewing of n takes n of them,
      // rounded up to a whole minute (brewMinutes).
      potionMinutes: potionMinutes(brewer.level, content(), perkOf(row, 'brewFaster')),
      maxMinutes: brewing.maxMinutes,
      // The most potions one brewing holds, whatever the goods at hand, for
      // the page that counts the Skrzynia Konta's too (chest-goods.js).
      cap: brewCap(brewer.level, content(), perkOf(row, 'brewFaster')),
      bonusChance: potionChance,
      recipes: content().potions.map((potion) =>
        potion.level <= brewer.level
          ? {
              id: potion.id,
              name: potion.name,
              description: potion.description,
              level: potion.level,
              herbs: Object.entries(potion.herbs).map(([id, need]) => ({ id, name: content().herbsById[id].name, need, have: herbs[id] ?? 0 })),
              // Its ingredient beside the herbs, with where it is kept
              // (`group`: fish, crop or part) and how many are at hand.
              ingredients: Object.entries(potion.ingredients ?? {}).map(([id, need]) => ({ id, name: potionIngredient(id)?.name ?? id, need, have: stock[id] ?? 0, group: potionIngredient(id)?.group ?? null })),
              count: potions[potion.id] ?? 0,
              most: mostPotions(potion, brewer.level, stock, content(), perkOf(row, 'brewFaster')),
            }
          : { id: potion.id, level: potion.level, hidden: true, hint: say(brewing.texts, 'hidden', 0, { level: potion.level }) },
      ),
    },
    workshop: craftingOn() && professionOpen(content().professionsById[workshop.profession], row.level, content()) ? workshopView(crafter.level, row) : null,
    // The squares' rows on the tab, gathering over crafting.
    rows: content().professionRows,
    // Górnictwo and Jubilerstwo, from their level (25 for both).
    mining: professionOpen(content().professionsById[content().mining.profession], row.level, content())
      ? miningView(professionState(professions, content().mining.profession).level, row)
      : null,
    jewelcrafting: professionOpen(content().professionsById[content().jewelcrafting.profession], row.level, content())
      ? jewelView(professionState(professions, content().jewelcrafting.profession).level, row)
      : null,
    // Rybołówstwo (1057), from its level.
    fishing: content().fishing && professionOpen(content().professionsById[content().fishing.profession], row.level, content())
      ? fishingView(professionState(professions, content().fishing.profession).level, row)
      : null,
    // Rolnictwo (1058), from its level.
    farming: content().farming && professionOpen(content().professionsById[content().farming.profession], row.level, content())
      ? farmingView(professionState(professions, content().farming.profession).level, row)
      : null,
    // Gotowanie (1059), from its level.
    cooking: content().cooking && professionOpen(content().professionsById[content().cooking.profession], row.level, content())
      ? cookingView(professionState(professions, content().cooking.profession).level, row)
      : null,
  };
}

// The Systemowy Staw at a level of Rybołówstwo, as the Zagajnik at one of
// Zielarstwo: its place, the slider, how many kinds of fish at once now and
// from which levels more, the words under "Jak to działa?", past its mastery
// the chance of a fish twice, and each fish, known (with how many an hour
// and in the Spiżarnia) or hidden by the System.
function fishingView(level, row) {
  const { fishing } = content();
  const pantry = pantryOf(row);
  return {
    professionId: fishing.profession,
    place: fishing.place,
    minutes: fishingMinutes(content()),
    spread: fishing.spread,
    slots: fishSlots(level, content()),
    slotLevels: fishing.slots,
    about: fishing.about.map((_, index) => say(fishing, 'about', index)),
    mastery: masteryText(fishing, fishing.texts, level),
    fish: content().fish.map((fish) =>
      fish.level <= level
        ? { id: fish.id, name: fish.name, description: fish.description, level: fish.level, perHour: fishPerHour(fish, level, content(), 1 + perkOf(row, 'fishYield')) * fishingYield(content()), count: pantry[fish.id] ?? 0 }
        : { id: fish.id, level: fish.level, hidden: true, hint: say(fishing.texts, 'hidden', 0, { level: fish.level }) },
    ),
  };
}

// The Systemowa Kuchnia at a level of Gotowanie, as the Pracownia at one of
// Alchemia: its place, the minutes of a dish and of the longest cooking,
// the words under "Jak to działa?", past its mastery the chance of a dish
// twice, and each recipe, known (its meal's bonus, its ingredients with
// those at hand, the Spiżarnia's for the fish and crops, the bag's for the
// herbs, how many are in the Spiżarnia, the most cooked at once and the
// innkeeper's price) or hidden by the System.
function cookingView(level, row) {
  const { cooking } = content();
  const pantry = pantryOf(row);
  const stock = { ...pantry, ...herbsOf(row) };
  // The Bractwo Łowców's shorter cooking (3045 A).
  const faster = perkOf(row, 'cookFaster');
  const nameOf = (id) => content().herbsById[id]?.name ?? content().pantryById[id]?.name ?? id;
  return {
    professionId: cooking.profession,
    place: cooking.place,
    dishMinutes: dishMinutes(level, content(), faster),
    maxMinutes: cooking.maxMinutes,
    // The most dishes one cooking holds, as the brewing's.
    cap: cookCap(level, content(), faster),
    mealMinutes: cooking.meal.minutes * (leafOf(row, 'hearty-meal') || 1),
    about: cooking.about.map((_, index) => say(cooking, 'about', index)),
    mastery: masteryText(cooking, cooking.texts, level),
    dishes: content().dishes.map((dish) =>
      dish.level <= level
        ? {
            id: dish.id,
            name: dish.name,
            description: dish.description,
            level: dish.level,
            kinds: dish.bonuses.map((bonus) => bonus.kind),
            bonus: mealBonusText(dish, content()),
            ingredients: Object.entries(dish.ingredients).map(([id, need]) => ({ id, name: nameOf(id), need, have: stock[id] ?? 0, group: content().herbsById[id] ? 'herb' : content().pantryById[id]?.group })),
            count: pantry[dish.id] ?? 0,
            most: mostDishes(dish, level, stock, content(), faster),
            price: content().pantryById[dish.id]?.price ?? 0,
          }
        : { id: dish.id, level: dish.level, hidden: true, hint: say(cooking.texts, 'hidden', 0, { level: dish.level }) },
    ),
  };
}

// The Systemowe Pole at a level of Rolnictwo (1005): its place, the slider,
// how many plots the field has now and from which levels more, the words
// under "Jak to działa?", past its mastery the chance of a crop twice, and
// each crop, known (with how many an hour one plot of it grows, each plot
// on its own, and how many are in the Spiżarnia) or hidden by the System.
function farmingView(level, row) {
  const { farming } = content();
  const more = leafOf(row, 'more-beds');
  const pantry = pantryOf(row);
  return {
    professionId: farming.profession,
    place: farming.place,
    minutes: farmingMinutes(content()),
    spread: farming.spread,
    // One more, and so on every level, with the oak's Nowa grządka (oak.js).
    plots: plotCount(level, content()) + more,
    plotLevels: more > 0 ? farming.plots.map((tier) => ({ ...tier, plots: tier.plots + more })) : farming.plots,
    stages: farming.texts.stages,
    about: farming.about.map((_, index) => say(farming, 'about', index)),
    mastery: masteryText(farming, farming.texts, level),
    crops: content().crops.map((crop) =>
      crop.level <= level
        ? { id: crop.id, name: crop.name, description: crop.description, level: crop.level, perHour: cropsPerHour(crop, level, content(), 1 + perkOf(row, 'cropYield')) * farmingYield(content()) * farming.plotShare, count: pantry[crop.id] ?? 0 }
        : { id: crop.id, level: crop.level, hidden: true, hint: say(farming.texts, 'hidden', 0, { level: crop.level }) },
    ),
  };
}

// The Systemowa Kopalnia at a level of Górnictwo: its place, the slider, the
// gold of the veins an hour at the character's level, the words under "Jak
// to działa?", past its mastery the chance of a mineral twice, and each
// mineral, known (with how many an hour and in the bag) or hidden by the
// System.
function miningView(level, row) {
  const { mining } = content();
  const minerals = mineralsOf(row);
  const percent = (share) => String(Math.round(share * 100));
  return {
    professionId: mining.profession,
    place: mining.place,
    minutes: miningMinutes(content()),
    spread: mining.spread,
    veinsPerHour: mining.veins.perHour,
    goldPerHour: veinGoldPerHour(row.level, content()),
    about: mining.about.map((_, index) => say(mining, 'about', index, { yield: percent(mining.yieldPerLevel), share: percent(mining.veins.share) })),
    // Past Górnictwo's mastery, its chance of a mineral twice (952.4 A).
    mastery: masteryText(mining, mining.texts, level),
    moved: movedText(mining.texts, level),
    minerals: content().minerals.map((mineral) =>
      mineral.level <= level
        ? {
            id: mineral.id,
            kind: mineral.kind,
            name: mineral.name,
            level: mineral.level,
            color: mineralColor(mineral),
            perHour: mineralsPerHour(mineral, level, content(), 1 + perkOf(row, 'mineralYield')),
            count: minerals[mineral.id] ?? 0,
          }
        : { id: mineral.id, kind: mineral.kind, level: mineral.level, hidden: true, hint: say(mining.texts, 'hidden', 0, { level: mineral.level }) },
    ),
  };
}

// The Systemowa Szlifiernia at a level of Jubilerstwo: its place and the
// words under "Jak to działa?"; the slots with their patterns, known or
// hidden; each rarity with its gem and ore (and how many the character has),
// and, once its gem is known, the chance and the minutes of one jewel; and
// the gems to set, with their bonus and the minutes of setting one, or the
// level the System shows them at. A pattern learned by taking a jewel apart
// is known before its level (`learned`), as in the Warsztat.
function jewelView(level, row) {
  const { jewelcrafting } = content();
  const minerals = mineralsOf(row);
  const learned = JSON.parse(row.patterns ?? '[]');
  const hint = (from) => say(jewelcrafting.texts, 'hidden', 0, { level: from });
  const bases = jewelBases(content());
  // The Bractwo Kowali's shorter work (3045 A).
  const faster = perkOf(row, 'jewelsFaster');
  const owned = (mineral) => ({ id: mineral.id, name: mineral.name, have: minerals[mineral.id] ?? 0 });
  return {
    professionId: jewelcrafting.profession,
    place: jewelcrafting.place,
    about: jewelcrafting.about,
    // Past Jubilerstwo's mastery, the chance to keep a jewel's gem (3047 A).
    mastery: masteryText(jewelcrafting, jewelcrafting.texts, level),
    moved: movedText(jewelcrafting.texts, level),
    // The przemiana of gems (913): how many gems give one a rarity up.
    transmute: jewelcrafting.transmute,
    // The longest order, in minutes (48 h, the author, 1.12.2026).
    maxMinutes: jewelcrafting.maxMinutes ?? null,
    // Every how many levels a jewel takes its slot's ore once more, for
    // what one takes at the jewellery's level chosen (jewelOres;
    // src/client/craft-cost.js).
    oreLevelStep: jewelcrafting.oreLevelStep ?? 0,
    slots: Object.keys(jewelcrafting.ores).map((slotId) => ({
      id: slotId,
      name: content().slotsById[slotId].name,
      // The ore one jewel takes at the character's level (jewelOres), and
      // the slot's own, which the levels multiply.
      ores: jewelOres(slotId, row.level, content()),
      oreBase: jewelcrafting.ores[slotId],
      patterns: bases
        .filter((base) => base.slot === slotId)
        .map((base) => {
          const from = jewelPatternLevel(base, content());
          const taught = from > level && learned.includes(base.id);
          if (from > level && !taught) return { id: base.id, level: from, hidden: true, hint: hint(from) };
          return {
            id: base.id,
            name: base.name,
            level: from,
            classLevel: base.classLevel ?? null,
            // The jewellery's levels an order may have, the character's own
            // the most, as in the Warsztat (the author, 13.12.2026).
            levels: craftLevels(base, row.level),
            ...(taught && { learned: true }),
          };
        }),
    })),
    rarities: content().rarities.map((rarity) => {
      const gem = gemOf(rarity.id, content());
      return {
        id: rarity.id,
        name: rarity.name,
        color: rarity.color,
        level: gem.level,
        gem: owned(gem),
        ore: owned(oreOf(rarity.id, content())),
        ...(gem.level <= level
          ? { chance: jewelChance(rarity.id, level, content()), itemMinutes: jewelMinutes(rarity.id, level, content(), faster), maxCount: jewelMaxCount(rarity.id, level, content(), faster) }
          : { hidden: true, hint: hint(gem.level) }),
      };
    }),
    gems: content().minerals
      .filter((mineral) => mineral.kind === 'gem')
      .map((gem) =>
        gem.level <= level
          ? { id: gem.id, name: gem.name, color: mineralColor(gem), bonus: gem.setBonus, have: minerals[gem.id] ?? 0, minutes: setMinutes(gem.id, level, content(), faster) }
          : { id: gem.id, level: gem.level, hidden: true, hint: hint(gem.level) },
      ),
    // The items the hired companions wear, which take a gem as the
    // character's own do (1.12.2026).
    companions: settingCompanions(row),
  };
}

// The hired companions who wear something, for the Oprawianie (the author,
// 1.12.2026: „Trzeba też jakoś zrobić tak, by przedmioty założone przez
// towarzyszy też mogły być oprawiane”; src/server/jewelcraft.js): each with
// its id, name, look and class, for its face, and the items it wears as the
// page shows an item, in the order of the slots, as it fights at the
// character's levels (companionAt: a form's own gear, 1289). None where
// the Osada is off.
function settingCompanions(row) {
  if (!settlementOn()) return [];
  const hired = JSON.parse(row.settlement ?? '{}').companions;
  if (!Array.isArray(hired)) return [];
  const owner = { level: row.level, classLevel: row.class_level };
  return hired.flatMap((companion) => {
    const gear = companionAt(companion, owner, content()).gear ?? [];
    const items = companionSlots(content()).flatMap((slot) => gear.filter((item) => item.slot === slot).slice(0, 1));
    if (items.length === 0) return [];
    return [{ id: companion.id, name: companion.name, appearance: companion.appearance, classId: companion.classId, form: companionFormId(companion, owner, content()), items: items.map((item) => itemView(item, content())) }];
  });
}

// The Warsztat at a level of Rzemiosło, for the character's row. What
// one item of a pattern takes is told for common gear at the character's
// level: the parts of the rarity chosen, and the resources times the
// rarity's step (craftCost). A rarity's minutes are of one item at this
// level; an order of n takes n of them, rounded up to a whole minute
// (orderMinutes). A pattern learned by taking an item apart is known before
// its level (`learned`). Then the upgrades a made item may come with, and
// the Zwoje ochronne: what one takes, its minutes and those the character
// has, or the level the System shows them at. The minutes and the luck are
// the character's own, with the Bractwo Kowali's perks (590).
function workshopView(level, row) {
  const { workshop } = content();
  const faster = perkOf(row, 'workshopFaster');
  const thrift = leafOf(row, 'thrifty-smith');
  const hint = (from) => say(workshop.texts, 'hidden', 0, { level: from });
  const bases = craftableBases(content());
  const learned = JSON.parse(row.patterns ?? '[]');
  // A scroll for the Kowadło as the Warsztat shows it: what one takes, its
  // minutes and those the character has, or the level it opens at.
  const scrollView = (scroll, owned) => {
    const part = content().partsById[scroll.part];
    return {
      id: scroll.id,
      name: scroll.name,
      description: scroll.description,
      level: scroll.level,
      owned,
      ...(scroll.level <= level
        ? { part: { id: part.id, name: part.name }, parts: scroll.parts, minutes: scrollMinutes(level, content(), faster, scroll) }
        : { hidden: true, hint: hint(scroll.level) }),
    };
  };
  return {
    professionId: workshop.profession,
    place: workshop.place,
    upgrades: craftUpgrades(level, content()),
    // The chances of an item one or two rarities above the ordered one.
    luck: craftLuck(level, content(), perkOf(row, 'workshopLuck')),
    upgradesFrom: workshop.upgrades[0].level,
    // What one item takes at an item level (craftCost; src/client/craft-cost.js).
    // `thrift`: the share fewer parts of the oak's Oszczędny kowal (oak.js).
    levelCost: { fullCostLevel: workshop.fullCostLevel, partsLevelStep: workshop.partsLevelStep, ...(thrift > 0 && { thrift }) },
    // Parts of a rarity for one of the next, at once (exchangeParts): each
    // part with the one it is had for.
    exchange: {
      ...workshop.exchange,
      parts: content().parts.map((part) => ({ id: part.id, from: partSource(part.id, content())?.partId })).filter((part) => part.from),
    },
    scroll: scrollView(workshop.scroll, row.scrolls),
    // The Zwój utrwalenia (the author's of 4.11.2026, 599 B).
    steadyScroll: scrollView(workshop.steadyScroll, row.steady_scrolls ?? 0),
    // The slots in the order of the parts they take, the weapon first.
    slots: Object.keys(workshop.parts)
      .map((id) => content().slotsById[id])
      .map((slot) => ({
        id: slot.id,
        name: slot.name,
        patterns: bases
          .filter((base) => base.slot === slot.id)
          .map((base) => {
            const from = patternLevel(base, content());
            const taught = from > level && learned.includes(base.id);
            // A hidden one keeps its kind and classes, so that the
            // Warsztat's tiles show its shadow under its own class only
            // (src/client/screens/professions.js, #457).
            if (from > level && !taught) return { id: base.id, level: from, hidden: true, hint: hint(from), family: baseFamily(base), classIds: baseClasses(base.id, content()) };
            const one = craftCost(base, 'common', 1, row.level, content(), thrift);
            // Of one part of its slot, for what one item takes at another
            // item level (src/client/craft-cost.js).
            const each = craftCost(base, 'common', 1, workshop.fullCostLevel, content()).resources;
            const classIds = baseClasses(base.id, content());
            const wearers = classIds ? gearWearers(baseFamily(base), content()) : null;
            return {
              id: base.id,
              name: base.name,
              // Its kind, for the pattern the character's own gear takes
              // first (988: a Nekromanta's kostur), and the forms that wear
              // it beside its classes.
              family: baseFamily(base),
              classIds,
              level: from,
              parts: Object.values(one.parts)[0],
              resources: Object.entries(one.resources).map(([id, amount]) => ({ id, name: content().resourcesById[id].name, amount, perPart: each[id] / workshop.parts[base.slot] })),
              // The items' levels an order may have, the character's own the
              // most (the author, 3.12.2026), and the parts of the slot.
              levels: craftLevels(base, row.level),
              slotParts: workshop.parts[base.slot],
              classNames: classIds && classIds.map((id) => content().classesById[id].name),
              ...(wearers?.forms.length ? { formNames: wearers.forms.map((id) => content().evolutionsById[id].name) } : {}),
              classLevel: base.classLevel ?? null,
              ...(taught && { learned: true }),
            };
          }),
      })),
    rarities: workshop.rarities.map((rarity) => {
      const { name, color } = content().raritiesById[rarity.id];
      const part = content().partsByRarity[rarity.id];
      return {
        id: rarity.id,
        name,
        color,
        level: rarity.level,
        step: content().rarities.findIndex((candidate) => candidate.id === rarity.id) + 1,
        part: { id: part.id, name: part.name },
        ...(rarity.level <= level
          ? { chance: craftChance(rarity.id, level, content()), itemMinutes: itemMinutes(rarity.id, level, content(), faster) }
          : { hidden: true, hint: hint(rarity.level) }),
      };
    }),
  };
}
