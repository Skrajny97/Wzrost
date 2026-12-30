// @ts-check
// Turns the raw data files into lookups used by the engine. Pure: the caller
// loads the JSON (the Worker bundles it, tools read it from disk), with the
// pace of the game laid over it (withPace in pace.js).

import { namedLevels, withLevels } from './pace.js';

/** @typedef {Record<string, any>} Raw The data files by name, as loaded. */
/** @typedef {Record<string, any>} Entry An entry of a data file's list. */

// A lookup without the object prototype, so an id from a request such as
// "constructor" or "toString" finds nothing in it (the code review: free stat
// points through `{"points": {"constructor": 1}}`).
/**
 * @param {Iterable<readonly any[]>} entries
 * @returns {Record<string, any>}
 */
const lookup = (entries) => Object.assign(Object.create(null), Object.fromEntries(entries));
// The Spiżarnia's goods (characters.pantry): the fish of Rybołówstwo, the
// crops of Rolnictwo and the dishes of Gotowanie, each with its group; a
// dish's price, the innkeeper's, is priceFactor times its ingredients'
// (fish, crops and herbs; cooking.js, dishPrice).
/**
 * @param {Record<string, any>} raw
 * @returns {Record<string, any>[]}
 */
function pantryOf(raw) {
  const professions = raw.professions ?? {};
  /** @type {Record<string, number>} */
  const prices = Object.fromEntries([...(professions.fish ?? []), ...(professions.crops ?? []), ...(professions.herbs ?? [])].map((/** @type {Record<string, any>} */ good) => [good.id, good.price]));
  /** @param {Record<string, number>} ingredients */
  const cost = (ingredients) => Object.entries(ingredients).reduce((sum, [id, count]) => sum + (prices[id] ?? 0) * count, 0);
  return [
    ...(professions.fish ?? []).map((/** @type {Record<string, any>} */ fish) => ({ ...fish, group: 'fish' })),
    ...(professions.crops ?? []).map((/** @type {Record<string, any>} */ crop) => ({ ...crop, group: 'crop' })),
    ...(professions.dishes ?? []).map((/** @type {Record<string, any>} */ dish) => ({ ...dish, group: 'dish', price: Math.round((professions.cooking?.priceFactor ?? 1) * cost(dish.ingredients)) })),
  ];
}
/**
 * @param {Entry[]} list
 * @returns {Record<string, any>}
 */
const byId = (list) => lookup(list.map((item) => [item.id, item]));

// The evolutions with their stage: 1 for the first, chosen at the first
// class level of balance.progression.classEvolutionLevels, 2 for the second
// form that grows out of one (`from`), at the second, 3 for the third form
// that grows out of a second one, at the third, and so on: 4 for the fourth
// (300) and 5 for the fifth (400).
/**
 * @param {Raw} raw
 * @returns {Entry[]}
 */
function stagedEvolutions(raw) {
  /** @type {Entry[]} */
  const list = raw.evolutions?.evolutions ?? [];
  const byOwnId = new Map(list.map((evolution) => [evolution.id, evolution]));
  /**
   * @param {Entry} evolution
   * @returns {number}
   */
  const stageOf = (evolution) => (evolution.from && byOwnId.has(evolution.from) ? stageOf(/** @type {Entry} */ (byOwnId.get(evolution.from))) + 1 : 1);
  return list.map((evolution) => ({ ...evolution, stage: stageOf(evolution) }));
}

// The rules of each stage's skills and points: the first evolution's, then
// the second, third, fourth and fifth forms' (data/evolutions.json,
// secondForms, thirdForms, fourthForms and fifthForms).
/**
 * @param {Raw} raw
 * @returns {Entry[]}
 */
function stageRules(raw) {
  if (!raw.evolutions) return [];
  const { skillMaxLevel, lastPointClassLevel, pointsPerClassLevel, secondForms, thirdForms, fourthForms, fifthForms } = raw.evolutions;
  return [{ skillMaxLevel, lastPointClassLevel, pointsPerClassLevel }, ...[secondForms, thirdForms, fourthForms, fifthForms].filter(Boolean)];
}

// The evolutions' skills with what they take from their evolution: its class
// and name (as a path), the class level of its stage and that stage's top
// skill level.
/**
 * @param {Raw} raw
 * @param {Entry[]} evolutions
 * @param {Entry[]} stages
 * @returns {Entry[]}
 */
function evolutionSkills(raw, evolutions, stages) {
  if (!raw.evolutions) return [];
  const byOwnId = byId(evolutions);
  const levels = raw.balance.progression.classEvolutionLevels;
  return raw.evolutions.skills.map((/** @type {Entry} */ skill) => {
    const evolution = byOwnId[skill.evolution];
    const stage = evolution?.stage ?? 1;
    return {
      ...skill,
      classId: evolution?.classId,
      path: evolution?.name,
      classLevel: levels[stage - 1],
      maxLevel: stages[stage - 1]?.skillMaxLevel ?? raw.evolutions.skillMaxLevel,
      rarity: 'epic',
    };
  });
}

// Each region is split into inner regions (areas) of a few levels. An area is
// what a character explores: it has its own levels and encounters, and takes
// the safety and trait of its region, and its elite unless it has its own.
// The region's champion lives in one area only.
/**
 * @param {Entry} region
 * @returns {Entry[]}
 */
function areasOf(region) {
  return region.areas.map((/** @type {Entry} */ area) => ({
    ...area,
    tough: area.tough ?? [],
    regionId: region.id,
    regionName: region.name,
    land: region.land,
    safe: region.safe,
    trait: region.trait,
    elite: area.elite ?? region.elite,
    champion: area.champion ?? null,
    resources: area.resources ?? region.resources,
  }));
}

// The creatures living in an area, as on its list of dangers (areaDangers):
// those of its encounters, its elite and its champion.
/**
 * @param {Entry} area
 * @returns {Set<string>}
 */
const creaturesOf = (area) =>
  new Set([...area.encounters, ...area.tough].flatMap((/** @type {Entry} */ encounter) => encounter.monsters).concat(area.elite ?? [], area.champion ?? []));

/**
 * @param {Raw} raw
 * @returns {Record<string, any>}
 */
export function buildContent(raw) {
  const { prefixes, suffixes, names } = raw.affixes;
  // The levels the texts name ({labyrinthLevel}) are this data's own.
  const levels = namedLevels(raw);
  const unlocks = withLevels(raw.unlocks, levels);
  const evolutions = stagedEvolutions(raw);
  const stages = stageRules(raw);
  const evolved = evolutionSkills(raw, evolutions, stages);
  // An item found in an area takes the names of its affixes from the
  // creatures living there: a prefix from those with an adjective, a suffix
  // from any of them.
  /** @param {Set<string>} creatures */
  const affixNames = (creatures) => {
    /** @type {Entry[]} */
    const here = names.filter((/** @type {Entry} */ name) => creatures.has(name.monster));
    return { prefix: here.filter((name) => name.prefix), suffix: here };
  };
  // A land still being made (`soon` in regions.json: its places and trait
  // are written, its creatures not yet) is not in the game: no character
  // goes there, and the Wieże, the Bestiariusz, the Encyklopedia, the cards
  // and the World Boss see only the lands that are ready.
  /** @type {Entry[]} */
  const regions = raw.regions
    .filter((/** @type {Entry} */ region) => !region.soon)
    .map((/** @type {Entry} */ region) => ({
      ...region,
      areas: areasOf(region).map((area) => ({ ...area, affixNames: affixNames(creaturesOf(area)) })),
    }));
  const areas = regions.flatMap((region) => region.areas);
  return {
    stats: raw.stats,
    statIds: raw.stats.map((/** @type {Entry} */ stat) => stat.id),
    statsById: byId(raw.stats),
    elements: raw.elements,
    elementsById: byId(raw.elements),
    effects: raw.effects,
    effectsById: byId(raw.effects),
    rarities: raw.rarities,
    raritiesById: byId(raw.rarities),
    slots: raw.slots,
    slotsById: byId(raw.slots),
    classes: raw.classes,
    classesById: byId(raw.classes),
    bases: raw['item-bases'],
    basesById: byId(raw['item-bases']),
    prefixes,
    suffixes,
    affixesById: byId([...prefixes, ...suffixes]),
    affixNamesByMonster: lookup(names.map((/** @type {Entry} */ name) => [name.monster, name])),
    // The creatures, and the foes of the events' fights (events.json), who
    // fight the same way but live in no region and have no Bestiariusz.
    monstersById: byId([...raw.monsters, ...(raw.events?.foes ?? [])]),
    // The events' foes alone: people, whom the Bestiariusz and the quests
    // leave out.
    eventFoesById: byId(raw.events?.foes ?? []),
    regions,
    regionsById: byId(regions),
    areas,
    areasById: byId(areas),
    balance: raw.balance,
    texts: raw.texts,
    unlocks,
    unlocksById: byId(unlocks),
    namedLevels: levels,
    resources: raw.resources,
    resourcesById: byId(raw.resources),
    buildings: raw.buildings,
    // The camp's own level (camp.json) builds like a building, so it is found
    // by its id too, but it has no plot on the board; so does its
    // transformation into a Warownia (fortress.js).
    camp: raw.camp,
    buildingsById: byId([...raw.buildings, ...(raw.camp ? [raw.camp] : []), ...(raw.camp?.fortress ? [raw.camp.fortress] : []), ...(raw.house ? [raw.house.building] : [])]),
    // What creatures leave and the parts the Stół rozbiórki makes from
    // materials and from taken-apart items, one per rarity. Since #295 (the
    // author, 12.12.2026: „Powinny być uniwersalne, bo nie mają osobnych
    // zastosowań. Zróbmy po prostu materiał pospolity, rzadki, unikalny
    // itd.”) there is one material, the same from every creature: by a
    // creature, at the rarity of its species (its `rarity` in monsters.json),
    // with the creature's id as `monster`.
    materials: raw.materials.materials,
    materialsById: byId(raw.materials.materials),
    materialsByMonster: lookup(
      raw.monsters
        .filter((/** @type {Entry} */ monster) => monster.rarity)
        .map((/** @type {Entry} */ monster) => [monster.id, { ...raw.materials.materials[0], rarity: monster.rarity, monster: monster.id }]),
    ),
    parts: raw.materials.parts,
    partsById: byId(raw.materials.parts),
    // Each creature's trophy (#343): the icon and name of its own material
    // of before #295, in the Encyklopedia's tab Trofea (trophies.js), by
    // creature. The server keeps them only with the Bractwa module.
    trophies: raw.trophies?.trophies ?? [],
    trophyByMonster: lookup((raw.trophies?.trophies ?? []).map((/** @type {Entry} */ trophy) => [trophy.monster, trophy])),
    trophyTexts: raw.trophies?.texts ?? {},
    partsByRarity: lookup(raw.materials.parts.map((/** @type {Entry} */ part) => [part.rarity, part])),
    appearances: raw.appearances ?? [],
    appearancesById: byId(raw.appearances ?? []),
    // The skin tones of the portrait and the one a new character starts with.
    skins: raw.skins?.skins ?? [],
    skinsById: byId(raw.skins?.skins ?? []),
    defaultSkin: raw.skins?.default,
    // The narrator's daily and weekly quests (quests.js).
    quests: raw.quests,
    // The skills the classes choose from (skills.js), and the class
    // evolutions with their own skills (evolutions.js), known by id with the
    // rest: each evolution skill takes its class, the class level of its
    // evolution's stage and that stage's top skill level. The evolutions,
    // the first ones, their second forms and the third forms, carry their
    // stage.
    skills: raw.skills ?? [],
    skillsById: byId([...(raw.skills ?? []), ...evolved]),
    evolutions,
    evolutionsById: byId(evolutions),
    evolutionSkills: evolved,
    // The first evolution's skills and points (evolutionRules) and every
    // stage's, the second forms' and the third forms' after them
    // (evolutionStages).
    evolutionRules: stages[0] ?? null,
    evolutionStages: stages,
    evolutionTexts: raw.evolutions?.texts ?? null,
    evolutionPlace: raw.evolutions?.place ?? null,
    // The gift codes typed in the settings (gift-codes.js); only their
    // texts go to the page.
    giftCodes: raw['gift-codes']?.codes ?? [],
    giftTexts: raw['gift-codes']?.texts ?? null,
    // A code's rewards moved by the author's word from one character of an
    // account to another (giftMovePair, src/server/gift-codes.js).
    giftMoves: raw['gift-codes']?.moves ?? [],
    giftReturns: raw['gift-codes']?.returns ?? [],
    // The professions, the System's words over them, the herbs gathered in
    // them, the gathering and the texts of their reports (professions.js),
    // and the brewing with its potions (brewing.js).
    professions: raw.professions?.professions ?? [],
    professionsById: byId(raw.professions?.professions ?? []),
    professionRules: raw.professions?.rules,
    professionsIntro: raw.professions?.intro,
    // The Awatar Systemu (src/server/avatar.js).
    avatar: raw.professions?.avatar,
    // The chat of the Społeczność tab (src/server/chat.js).
    chat: raw.chat,
    // The names the game does not allow (names.js; data/names.json).
    names: raw.names,
    // The Społeczność's list, Ranking, Znajomi and Upominek (community.json).
    community: raw.community,
    gathering: raw.professions?.gathering,
    herbs: raw.professions?.herbs ?? [],
    herbsById: byId(raw.professions?.herbs ?? []),
    professionTexts: raw.professions?.texts,
    brewing: raw.professions?.brewing,
    potions: raw.professions?.potions ?? [],
    potionsById: byId(raw.professions?.potions ?? []),
    // How potions are drunk on explorations (potions.js).
    potionUse: raw.professions?.potionUse,
    // The gear Rzemiosło makes (workshop.js).
    workshop: raw.professions?.workshop,
    // Górnictwo with the gems and ores it digs (mining.js), Jubilerstwo,
    // which makes jewellery of them and sets gems (jewelcraft.js), and the
    // rows of the Profesje tab's squares.
    mining: raw.professions?.mining,
    // Rybołówstwo with its fish (fishing.js; 999.1), and the Spiżarnia: the
    // goods of the new professions a character keeps outside the bag's room
    // (characters.pantry), the fish, the crops and the dishes, each with its
    // group.
    fishing: raw.professions?.fishing,
    fish: raw.professions?.fish ?? [],
    fishById: byId(raw.professions?.fish ?? []),
    // Rolnictwo with its crops (farming.js; 999.2).
    farming: raw.professions?.farming,
    crops: raw.professions?.crops ?? [],
    cropsById: byId(raw.professions?.crops ?? []),
    // Gotowanie with its dishes (cooking.js; 999.3-999.5 v2).
    cooking: raw.professions?.cooking,
    // The queue of orders (work-orders.js; 3197).
    orders: raw.professions?.orders,
    // The mini-game at a work's report (minigame.js; 1006).
    minigame: raw.professions?.minigame,
    dishes: raw.professions?.dishes ?? [],
    dishesById: byId(raw.professions?.dishes ?? []),
    pantry: pantryOf(raw),
    pantryById: byId(pantryOf(raw)),
    // The professions' goods in rewards: the Wieże's floors and the guild's
    // chests (reward-goods.js).
    rewardGoods: raw.professions?.rewardGoods,
    jewelcrafting: raw.professions?.jewelcrafting,
    minerals: raw.professions?.minerals ?? [],
    mineralsById: byId(raw.professions?.minerals ?? []),
    professionRows: raw.professions?.rows ?? [],
    // The events at the end of an exploration (events.js).
    events: raw.events ?? null,
    eventsById: byId(raw.events?.list ?? []),
    // The events at the end of a Drużyna's trip (party-events.js).
    partyEvents: raw['party-events'] ?? null,
    partyEventsById: byId(raw['party-events']?.list ?? []),
    // The Encyklopedia's tabs, tiers, chests and trophies (encyclopedia.js).
    encyclopedia: raw.encyclopedia ?? null,
    // The Osada: its places, residents, brotherhoods, standings, board of
    // orders, Zaklinaczka and Pustelnik (settlement.js).
    settlement: raw.settlement ?? null,
    // The Wieże Systemu (towers.js).
    towers: raw.towers ?? null,
    // The Portale Systemu (portals.js).
    portals: raw.portals ?? null,
    // The Labirynt Systemu (labyrinth.js) and the Rdzeń with its Artefakty
    // (core.js).
    labyrinth: raw.labyrinth ?? null,
    // Talia Systemu, the Salon Gier's card game (cards.js).
    cards: withLevels(raw.cards, levels) ?? null,
    // The players' Gildie (src/server/guilds.js).
    guilds: raw.guilds ?? null,
    // The characters' Punkty Sławy (fame.js).
    fame: raw.fame ?? null,
    // The Sklep Systemu's cosmetics (cosmetics.js) and the words of its page.
    cosmetics: raw.cosmetics?.items ?? [],
    cosmeticsById: byId(raw.cosmetics?.items ?? []),
    cosmeticTexts: withLevels(raw.cosmetics?.texts, levels) ?? null,
    // Its Rozszerzenia (1633 A, 1634 A): the Większy Plecak and the Większa
    // Skrzynia Konta, their prices, places and words (spaceBlock).
    cosmeticSpace: raw.cosmetics?.space ?? null,
    // The shop's discounts by their days (discounts.js).
    cosmeticDiscounts: raw.cosmetics?.discounts ?? [],
    // Its Fridays, five standing goods cheaper for the day (friday-sale.js).
    cosmeticFridays: raw.cosmetics?.fridays ?? null,
    // How many pets go along on an exploration (petsBlock).
    petsOnTrip: raw.cosmetics?.petsOnTrip ?? 1,
    residentsById: byId(raw.settlement?.residents ?? []),
    // The weeks of the year with their effects (weeks.js), by their number.
    weeks: raw.weeks ?? null,
    weeksByNumber: lookup((raw.weeks?.weeks ?? []).map((/** @type {Entry} */ week) => [week.number, week])),
    // The achievements with their titles (achievements.js, 1036).
    achievements: raw.achievements ?? null,
    // Szczodre Gody: the calendar, the winter camp and their words (winter.js, 1044).
    winter: raw.winter ?? null,
    // The brotherhoods' place (brotherhood-place.js), where the module is.
    brotherhoodPlace: raw['brotherhood-place'] ?? null,
    brotherhoodWords: raw['brotherhood-words'] ?? null,
    // The brotherhoods' oak: its privileges and what they draw, on the glade
    // or, where that is not, in the Osada (settlement-oak.js).
    oak: raw['brotherhood-place']?.oak ?? null,
    // The Kulki Systemu over the Walka scene of an exploration (orbs.js).
    orbs: raw.orbs ?? null,
    // The World Bosses (world-boss.js; 1222–1226 A): the rules, a boss for
    // each band of levels, and the bosses by id. They fight as creatures
    // but live in no region and have no Bestiariusz, so they are not among
    // the creatures (monstersById).
    worldBosses: raw['world-bosses'] ?? null,
    worldBossesById: byId(raw['world-bosses']?.bosses ?? []),
    // The Znak dnia (day-signs.js; 1583): its bonus, its omens and the
    // report's line.
    daySigns: raw['day-signs'] ?? null,
    // Najazdy (invasions.js): who may be invaded, the strengths, the Kara
    // Najeźdźcy, the rewards and the words.
    invasions: raw.invasions ?? null,
    // The Opiekun Grodu (keeper.js): its needs, forms, kinds, adventures and words.
    keeper: raw.keeper ?? null,
    // The Skraj Wszechświata's tile in the Walka (data/edge.json).
    edge: raw.edge ?? null,
    // The Chata (house.js): the rooms with their costs, the looks, the Wystrój
    // and the guests from the road.
    house: raw.house ?? null,
    // The points of the statistics given by the player (stat-points.js):
    // what the rule before gave, and what each stat does in one sentence.
    statPoints: raw['stat-points'] ?? null,
    // How much each form's skills and trait add to the Moc, and each class's
    // own skills before the first evolution (formPower in preview.js).
    formPower: raw['form-power']?.forms ?? {},
    classPower: raw['form-power']?.classes ?? {},
    // The part of the damage of a form whose summons its mana or its
    // Percepcja strengthens that they do (summonBlows in preview.js).
    formCalls: raw['form-power']?.calls ?? {},
    // The part of a character's blows struck without a skill, for the Moc.
    plainShare: raw['form-power']?.plain ?? 0.5,
  };
}
