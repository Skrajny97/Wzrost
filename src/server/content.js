// Game content bundled into the Worker from data/ (validated against
// data/schemas before every deploy), in the request's language (i18n.js):
// content() is the content as the engine uses it, publicContent() what the
// page labels things with. The Polish is built as the Worker starts; the
// English, the Polish with the texts of data/en/ laid over it
// (src/engine/overlay.js), the first time a request asks for it. Each
// language has its own content, so what the engine keeps once for a
// content (skill-demo.js, encyclopedia.js) is kept for each language apart.

import { RECOMMENDED_BELOW, THREAT_LIMITS, areaDangers, areaUnlockLevel, bestiaryChest, buildContent, challengeFrom, conquestShares, creatureArmor, creatureMagicResist, damageOf, encyclopediaWithTrophies, evolutionArt, landBestiaryChest, meetingChances, oakPrivileges, overlayTexts, regionDangers, weeksContent, withBrotherhoodsModule, withLevels, withPace, withTrophyWords } from '../engine/index.js';
import { withDenWords, withGateWords, withGuildWords, withMapWords, withTeamWords } from '../engine/index.js';
import { arenaOn, brotherhoodsOn, buildingOn, campBoardOn, chatJudgeOn, conquestOn, courtBoardOn, craftingOn, evolutionsOn, fifthEvolutionOn, fourthEvolutionOn, gameFxOn, guildBoardOn, guildFxOn, guildWarsOn, labyrinthOn, osadaBoardOn, placeOn, settlementOn, thirdEvolutionOn, uiFxOn } from './features.js';
import { cardPartOn, guildBetOn, guildDenOn, guildForumOn, guildGateOn, guildKeeperOn, guildMapOn, guildPeopleOn, guildTeamsOn, noticeTilesOn, siegesOn } from './features.js';
import { conquestBarsOn, epicSkinOn, epicSkinsState, exploreCompactOn, houseOn, insightOn, insightOnlyForAuthors, invasionsOn, newYearOn, serverPace, trophiesOn } from './features.js';
import { weekEffectText } from '../engine/weeks.js';
import { rulesFor } from './guild-how.js';
import { language, languageOffered, pageDictionary } from './i18n.js';
import { iosApp, lineHere, noticeForIos, parlourClosed } from './platform.js';
import affixes from '../../data/affixes.json' with { type: 'json' };
import balance from '../../data/balance.json' with { type: 'json' };
import classes from '../../data/classes.json' with { type: 'json' };
import effects from '../../data/effects.json' with { type: 'json' };
import elements from '../../data/elements.json' with { type: 'json' };
import itemBases from '../../data/item-bases.json' with { type: 'json' };
import monsters from '../../data/monsters.json' with { type: 'json' };
import rarities from '../../data/rarities.json' with { type: 'json' };
import regions from '../../data/regions.json' with { type: 'json' };
import slots from '../../data/slots.json' with { type: 'json' };
import stats from '../../data/stats.json' with { type: 'json' };
import texts from '../../data/texts.json' with { type: 'json' };
import unlocks from '../../data/unlocks.json' with { type: 'json' };
import resources from '../../data/resources.json' with { type: 'json' };
import buildings from '../../data/buildings.json' with { type: 'json' };
import camp from '../../data/camp.json' with { type: 'json' };
import appearances from '../../data/appearances.json' with { type: 'json' };
import skins from '../../data/skins.json' with { type: 'json' };
import animations from '../../data/animations.json' with { type: 'json' };
import music from '../../data/music.json' with { type: 'json' };
import sounds from '../../data/sounds.json' with { type: 'json' };
import tutorial from '../../data/tutorial.json' with { type: 'json' };
import materials from '../../data/materials.json' with { type: 'json' };
import quests from '../../data/quests.json' with { type: 'json' };
import skills from '../../data/skills.json' with { type: 'json' };
import professions from '../../data/professions.json' with { type: 'json' };
import chat from '../../data/chat.json' with { type: 'json' };
import community from '../../data/community.json' with { type: 'json' };
import events from '../../data/events.json' with { type: 'json' };
import partyEvents from '../../data/party-events.json' with { type: 'json' };
import encyclopedia from '../../data/encyclopedia.json' with { type: 'json' };
import evolutions from '../../data/evolutions.json' with { type: 'json' };
import giftCodes from '../../data/gift-codes.json' with { type: 'json' };
import settlement from '../../data/settlement.json' with { type: 'json' };
import towers from '../../data/towers.json' with { type: 'json' };
import portals from '../../data/portals.json' with { type: 'json' };
import labyrinth from '../../data/labyrinth.json' with { type: 'json' };
import cards from '../../data/cards.json' with { type: 'json' };
import guilds from '../../data/guilds.json' with { type: 'json' };
import cosmetics from '../../data/cosmetics.json' with { type: 'json' };
import weeks from '../../data/weeks.json' with { type: 'json' };
import achievements from '../../data/achievements.json' with { type: 'json' };
import winter from '../../data/winter.json' with { type: 'json' };
import brotherhoodPlace from '../../data/brotherhood-place.json' with { type: 'json' };
import brotherhoodWords from '../../data/brotherhood-words.json' with { type: 'json' };
import fame from '../../data/fame.json' with { type: 'json' };
import orbs from '../../data/orbs.json' with { type: 'json' };
import worldBosses from '../../data/world-bosses.json' with { type: 'json' };
import daySigns from '../../data/day-signs.json' with { type: 'json' };
import edge from '../../data/edge.json' with { type: 'json' };
import invasions from '../../data/invasions.json' with { type: 'json' };
import insight from '../../data/insight.json' with { type: 'json' };
import house from '../../data/house.json' with { type: 'json' };
import keeper from '../../data/keeper.json' with { type: 'json' };
import trophies from '../../data/trophies.json' with { type: 'json' };
import names from '../../data/names.json' with { type: 'json' };
import statPoints from '../../data/stat-points.json' with { type: 'json' };
import servers from '../../data/servers.json' with { type: 'json' };
import formPower from '../../data/form-power.json' with { type: 'json' };
import pace from '../../data/pace.json' with { type: 'json' };
// The English texts (data/en/), by the data file they translate. A file
// added there is named here too (tools/i18n-check.mjs checks it).
import enAffixes from '../../data/en/affixes.json' with { type: 'json' };
import enAppearances from '../../data/en/appearances.json' with { type: 'json' };
import enBalance from '../../data/en/balance.json' with { type: 'json' };
import enBuildings from '../../data/en/buildings.json' with { type: 'json' };
import enCamp from '../../data/en/camp.json' with { type: 'json' };
import enChat from '../../data/en/chat.json' with { type: 'json' };
import enClasses from '../../data/en/classes.json' with { type: 'json' };
import enCommunity from '../../data/en/community.json' with { type: 'json' };
import enCosmetics from '../../data/en/cosmetics.json' with { type: 'json' };
import enEffects from '../../data/en/effects.json' with { type: 'json' };
import enElements from '../../data/en/elements.json' with { type: 'json' };
import enEncyclopedia from '../../data/en/encyclopedia.json' with { type: 'json' };
import enEvents from '../../data/en/events.json' with { type: 'json' };
import enPartyEvents from '../../data/en/party-events.json' with { type: 'json' };
import enEvolutions from '../../data/en/evolutions.json' with { type: 'json' };
import enFame from '../../data/en/fame.json' with { type: 'json' };
import enGiftCodes from '../../data/en/gift-codes.json' with { type: 'json' };
import enGuilds from '../../data/en/guilds.json' with { type: 'json' };
import enItemBases from '../../data/en/item-bases.json' with { type: 'json' };
import enMaterials from '../../data/en/materials.json' with { type: 'json' };
import enMonsters from '../../data/en/monsters.json' with { type: 'json' };
import enMusic from '../../data/en/music.json' with { type: 'json' };
import enNews from '../../data/en/news.json' with { type: 'json' };
import enFaq from '../../data/en/faq.json' with { type: 'json' };
import enProfessions from '../../data/en/professions.json' with { type: 'json' };
import enQuests from '../../data/en/quests.json' with { type: 'json' };
import enRarities from '../../data/en/rarities.json' with { type: 'json' };
import enRegions from '../../data/en/regions.json' with { type: 'json' };
import enResources from '../../data/en/resources.json' with { type: 'json' };
import enSettlement from '../../data/en/settlement.json' with { type: 'json' };
import enSkills from '../../data/en/skills.json' with { type: 'json' };
import enSkins from '../../data/en/skins.json' with { type: 'json' };
import enSlots from '../../data/en/slots.json' with { type: 'json' };
import enStats from '../../data/en/stats.json' with { type: 'json' };
import enTexts from '../../data/en/texts.json' with { type: 'json' };
import enTowers from '../../data/en/towers.json' with { type: 'json' };
import enPortals from '../../data/en/portals.json' with { type: 'json' };
import enLabyrinth from '../../data/en/labyrinth.json' with { type: 'json' };
import enCards from '../../data/en/cards.json' with { type: 'json' };
import enTutorial from '../../data/en/tutorial.json' with { type: 'json' };
import enUnlocks from '../../data/en/unlocks.json' with { type: 'json' };
import enWeeks from '../../data/en/weeks.json' with { type: 'json' };
import enAchievements from '../../data/en/achievements.json' with { type: 'json' };
import enWinter from '../../data/en/winter.json' with { type: 'json' };
import enBrotherhoodPlace from '../../data/en/brotherhood-place.json' with { type: 'json' };
import enBrotherhoodWords from '../../data/en/brotherhood-words.json' with { type: 'json' };
import enOrbs from '../../data/en/orbs.json' with { type: 'json' };
import enWorldBosses from '../../data/en/world-bosses.json' with { type: 'json' };
import enDaySigns from '../../data/en/day-signs.json' with { type: 'json' };
import enEdge from '../../data/en/edge.json' with { type: 'json' };
import enInvasions from '../../data/en/invasions.json' with { type: 'json' };
import enKeeper from '../../data/en/keeper.json' with { type: 'json' };
import enHouse from '../../data/en/house.json' with { type: 'json' };
import enTrophies from '../../data/en/trophies.json' with { type: 'json' };
import enNames from '../../data/en/names.json' with { type: 'json' };
import enStatPoints from '../../data/en/stat-points.json' with { type: 'json' };
import enServers from '../../data/en/servers.json' with { type: 'json' };
import enPace from '../../data/en/pace.json' with { type: 'json' };

// The data files by their names, as data/en/ names its translations.
const polishData = {
  stats,
  elements,
  effects,
  rarities,
  slots,
  classes,
  'item-bases': itemBases,
  affixes,
  monsters,
  regions,
  balance,
  texts,
  unlocks,
  resources,
  buildings,
  camp,
  appearances,
  skins,
  materials,
  quests,
  skills,
  professions,
  chat,
  community,
  events,
  'party-events': partyEvents,
  encyclopedia,
  evolutions,
  'gift-codes': giftCodes,
  settlement,
  towers,
  portals,
  labyrinth,
  cards,
  guilds,
  cosmetics,
  fame,
  tutorial,
  music,
  sounds,
  animations,
  weeks,
  achievements,
  winter,
  'brotherhood-place': brotherhoodPlace,
  'brotherhood-words': brotherhoodWords,
  orbs,
  'world-bosses': worldBosses,
  'day-signs': daySigns,
  edge,
  invasions,
  house,
  keeper,
  trophies,
  names,
  'stat-points': statPoints,
  'form-power': formPower,
  pace,
  servers,
};

export const OVERLAYS = {
  en: {
    affixes: enAffixes,
    appearances: enAppearances,
    balance: enBalance,
    buildings: enBuildings,
    camp: enCamp,
    chat: enChat,
    classes: enClasses,
    community: enCommunity,
    cosmetics: enCosmetics,
    effects: enEffects,
    elements: enElements,
    encyclopedia: enEncyclopedia,
    events: enEvents,
    'party-events': enPartyEvents,
    evolutions: enEvolutions,
    fame: enFame,
    'gift-codes': enGiftCodes,
    guilds: enGuilds,
    'item-bases': enItemBases,
    materials: enMaterials,
    monsters: enMonsters,
    music: enMusic,
    // What's new? drafts: not game data sent to the page, laid over by news.js.
    news: enNews,
    // The FAQ's topics and starting questions, laid over by faq.js.
    faq: enFaq,
    professions: enProfessions,
    quests: enQuests,
    rarities: enRarities,
    regions: enRegions,
    resources: enResources,
    settlement: enSettlement,
    skills: enSkills,
    skins: enSkins,
    slots: enSlots,
    stats: enStats,
    texts: enTexts,
    towers: enTowers,
    tutorial: enTutorial,
    portals: enPortals,
    labyrinth: enLabyrinth,
    cards: enCards,
    unlocks: enUnlocks,
    weeks: enWeeks,
    achievements: enAchievements,
    winter: enWinter,
    'brotherhood-place': enBrotherhoodPlace,
    'brotherhood-words': enBrotherhoodWords,
    orbs: enOrbs,
    'world-bosses': enWorldBosses,
    'day-signs': enDaySigns,
    edge: enEdge,
    invasions: enInvasions,
    keeper: enKeeper,
    house: enHouse,
    trophies: enTrophies,
    names: enNames,
    'stat-points': enStatPoints,
    pace: enPace,
    servers: enServers,
  },
};

const dataByLanguage = { pl: polishData };
// The data files in a language: the Polish ones with its texts over them.
export function dataIn(lang) {
  dataByLanguage[lang] ??= Object.fromEntries(Object.entries(polishData).map(([name, data]) => [name, overlayTexts(data, OVERLAYS[lang]?.[name])]));
  return dataByLanguage[lang];
}

// Whether the oak of the Bractwa stands in the Osada: where the glade, which
// has it otherwise, is off (settlement-oak.js).
const oakThere = () => settlementOn() && !brotherhoodsOn();

// The content of one language, with the deployment's switches.
function prepare(built, lang) {
  // Its language, and the English of the texts the engine writes itself
  // (word() in src/engine/text.js): the engine takes nothing from the
  // server, so its words come with the content, none for Polish.
  built.language = lang;
  built.words = pageDictionary(lang);

  // The parts of the game this deployment has on, for the System's messages
  // about them (unlocks.json `feature`): read when asked, as the switches are
  // read for each request (features.js).
  Object.defineProperty(built, 'features', {
    get: () => [...(craftingOn() ? ['crafting'] : []), ...(settlementOn() ? ['settlement'] : []), ...(arenaOn() ? ['arena'] : []), ...(labyrinthOn() ? ['labyrinth'] : []), ...(oakThere() ? ['oak'] : []), ...(houseOn() ? ['house'] : [])],
  });

  // The class evolutions, where the deployment has them on (features.js).
  // Where they are off the game plays as before them: the class grows past
  // the first evolution level once its skills are ready, no evolution is
  // offered and there is no Ewolucja tab (the unlock "evolution"). Their
  // third forms (stage 3, class level 200) only where THIRD_EVOLUTION is on
  // too; without them the second forms are the last ("second"), as before
  // them: the class waits at 200 only for its Skill Points. Their fourth
  // forms (stage 4, class level 300) only where FOURTH_EVOLUTION is on as
  // well; without them the third forms are the last ("third"). Their fifth
  // forms (stage 5, class level 400) only where FIFTH_EVOLUTION is on too;
  // without them the fourth forms are the last ("fourth"): the class waits
  // at 400 only for its Skill Points.
  const upTo = (/** @type {number} */ stage) => {
    const forms = built.evolutions.filter((evolution) => evolution.stage <= stage);
    return {
      evolutions: forms,
      evolutionsById: Object.assign(Object.create(null), Object.fromEntries(forms.map((evolution) => [evolution.id, evolution]))),
      evolutionSkills: built.evolutionSkills.filter((skill) => forms.some((evolution) => evolution.id === skill.evolution)),
      unlocks: built.unlocks,
    };
  };
  const evolutionParts = {
    on: { evolutions: built.evolutions, evolutionsById: built.evolutionsById, evolutionSkills: built.evolutionSkills, unlocks: built.unlocks },
    fourth: upTo(4),
    third: upTo(3),
    second: upTo(2),
    off: { evolutions: [], evolutionsById: {}, evolutionSkills: [], unlocks: built.unlocks.filter((unlock) => unlock.id !== 'evolution') },
  };
  // The Arena's unlock only where the Arena is on, and the Labirynt's only
  // where the Labirynt is (features.js), so their levels show nowhere else;
  // the oak's only where it stands in the Osada, and the Chata's only where
  // there are houses.
  const unlocksOf = (parts, without) => parts.unlocks.filter((unlock) => !without.includes(unlock.id));
  const unlocksWithout = {};
  const state = () => (!evolutionsOn() ? 'off' : fifthEvolutionOn() ? 'on' : fourthEvolutionOn() ? 'fourth' : thirdEvolutionOn() ? 'third' : 'second');
  const unlocksNow = () => {
    const without = [...(arenaOn() ? [] : ['arena']), ...(labyrinthOn() ? [] : ['labyrinth']), ...(oakThere() ? [] : ['oak']), ...(houseOn() ? [] : ['house'])];
    const key = `${state()}:${without.join(',')}`;
    unlocksWithout[key] ??= unlocksOf(evolutionParts[state()], without);
    return unlocksWithout[key];
  };
  for (const key of Object.keys(evolutionParts.on)) {
    Object.defineProperty(built, key, { get: () => (key === 'unlocks' ? unlocksNow() : evolutionParts[state()][key]) });
  }

  // The brotherhoods' place (brotherhood-place.js), only where BROTHERHOODS is on.
  const place = built.brotherhoodPlace;
  Object.defineProperty(built, 'brotherhoodPlace', { get: () => (brotherhoodsOn() ? place : null) });
  // The numbers of its gifts for the standings of before, which wait in the
  // Osada without it (giftsLeft in fresh-start.js).
  built.brotherhoodStart = place?.start ?? null;
  // The Chata (house.js), only where HOUSE is on.
  const own = built.house;
  Object.defineProperty(built, 'house', { get: () => (houseOn() ? own : null) });
  // From the day the trophies hang in the Chata the Warownia's hall, whose bonus
  // is for the families known in the Bestiariusz, is called after it (the
  // author's 3696-A).
  if (own?.hall) {
    const { buildings, buildingsById } = built;
    const hall = { ...buildingsById[own.hall.id], ...own.hall };
    const hallParts = {
      on: { buildings: buildings.map((one) => (one.id === hall.id ? hall : one)), buildingsById: Object.assign(Object.create(null), buildingsById, { [hall.id]: hall }) },
      off: { buildings, buildingsById },
    };
    for (const key of ['buildings', 'buildingsById']) Object.defineProperty(built, key, { get: () => hallParts[houseOn() ? 'on' : 'off'][key] });
  }

  // The Osada with the Bractwa module (#366; withBrotherhoodsModule) where BROTHERHOODS is on (features.js), and
  // without anything of it elsewhere, as before it.
  if (built.settlement?.brotherhoodsModule) {
    const { brotherhoodsModule, ...before } = built.settlement;
    const { trophies } = brotherhoodsModule;
    const settlementParts = { on: withBrotherhoodsModule(built.settlement), house: withTrophyWords(before, trophies, own?.posters), off: before };
    Object.defineProperty(built, 'settlement', { get: () => settlementParts[brotherhoodsOn() ? 'on' : houseOn() ? 'house' : 'off'] });
    // The creatures' trophies (#343) come with it (the module's `trophies`),
    // and with the Chata, whose Wystrój they raise: what the creatures leave,
    // the Encyklopedia's tab Trofea after the Bestiariusz with the chests of
    // its thresholds, and the words of the wanted posters. Without both no
    // creature leaves one. The Sala trofeów counts the families known in full
    // either way (3369 E, characters.js).
    if (trophies && built.encyclopedia) {
      const trophyParts = {
        on: {
          trophies: built.trophies,
          trophyByMonster: built.trophyByMonster,
          encyclopedia: encyclopediaWithTrophies(built.encyclopedia, trophies),
        },
        off: { trophies: [], trophyByMonster: Object.create(null), encyclopedia: built.encyclopedia },
      };
      for (const key of Object.keys(trophyParts.on)) {
        Object.defineProperty(built, key, { get: () => trophyParts[trophiesOn() ? 'on' : 'off'][key] });
      }
    }
  }
  // The Bractwa's events on explorations (#366, 1810 A: an event's
  // `brotherhood`) come with the module too: without it neither the draw
  // nor "Testuj zdarzenia" knows them.
  if (built.events?.list.some((event) => event.brotherhood)) {
    const without = built.events.list.filter((event) => !event.brotherhood);
    const eventParts = {
      on: { events: built.events, eventsById: built.eventsById },
      off: { events: { ...built.events, list: without }, eventsById: Object.assign(Object.create(null), Object.fromEntries(without.map((event) => [event.id, event]))) },
    };
    for (const key of Object.keys(eventParts.on)) {
      Object.defineProperty(built, key, { get: () => eventParts[brotherhoodsOn() ? 'on' : 'off'][key] });
    }
  }

  // The Gildia's words where the Brama Wypraw brings a week of bosses
  // (GUILD_GATE; withGateWords): the Sława's, the rally's and the others'
  // that speak of the Wyprawa's route elsewhere; and where the Leże Bestii
  // has them (GUILD_DEN; withDenWords), and the Brama the Mapa (GUILD_MAP;
  // withMapWords), and it its teams (GUILD_TEAMS; withTeamWords).
  const guildParts = { teams: withTeamWords(built.guilds), map: withMapWords(built.guilds), den: withDenWords(built.guilds), on: withGateWords(built.guilds), off: built.guilds };
  // Over all of them, and over the chat's and the Opiekun's, the words of who does
  // what where a guild has ranks of its own (GUILD_PEOPLE; people.ranks.words): not the
  // leader and the deputies any more, but those whose rank allows it.
  const { words: rankWords } = built.guilds.people?.ranks ?? {};
  const byRanks = (file, read) => {
    const made = new Map();
    return () => {
      const data = read();
      if (!data || !rankWords?.[file] || !guildPeopleOn()) return data;
      if (!made.has(data)) made.set(data, withGuildWords(data, rankWords[file]));
      return made.get(data);
    };
  };
  Object.defineProperty(built, 'guilds', { get: byRanks('guilds', () => guildParts[guildTeamsOn() ? 'teams' : guildMapOn() ? 'map' : guildDenOn() ? 'den' : guildGateOn() ? 'on' : 'off']) });
  for (const file of ['chat', 'keeper']) Object.defineProperty(built, file, { get: byRanks(file, ((data) => () => data)(built[file])) });

  // What has a switch of its own (`switch` of a cosmetic and of an
  // achievement: "newyear" for the Niebo życzeń, NEWYEAR, and "guildMap" for
  // the gifts of the Mapa za Bramą, GUILD_MAP, "invasions" for the rewards
  // of the Najazdy, INVASIONS, "epicSkins" for the outfits that live by
  // themselves, EPIC_SKINS, "insight" for the months' things of the
  // „Autorski Wgląd”, INSIGHT, "campBoard" for „Stary Obóz”, which changes
  // nothing without the camp's new board, CAMP_BOARD, "house" for the gifts
  // of the Chata's Wystrój, HOUSE, and "guildKeeper" for the achievements of
  // the Opiekun Grodu, GUILD_KEEPER) is not in the Sklep Systemu,
  // on the page nor among the Osiągnięcia while its switch is off, also on
  // the days of its sale. `cosmeticsById` keeps them all, for a character
  // that owns one. An achievement of a module that has left (`until`: the
  // sieges, once the Opiekun has their place) is `gone` (achievementsView).
  const switches = { newyear: newYearOn, guildMap: guildMapOn, invasions: invasionsOn, epicSkins: epicSkinOn, insight: insightOn, campBoard: campBoardOn, house: houseOn, guildKeeper: guildKeeperOn };
  const lasting = { sieges: () => !guildKeeperOn() };
  const shownNow = (one) => !one.switch || switches[one.switch](one);
  const lastingNow = (one) => (one.until && !lasting[one.until]() ? { ...one, gone: true } : one);
  // The line that says since when a group counts names such a module while it is there (`sinceWith`).
  const sinceNow = ({ sinceWith = {}, ...group }) => Object.entries(sinceWith).reduce((told, [id, since]) => (lasting[id]() ? { ...told, since } : told), group);
  const without = (all, filter) => {
    const kept = new WeakMap();
    return () => {
      const whole = all();
      const on = [newYearOn(), guildMapOn(), invasionsOn(), epicSkinsState(), insightOn(), campBoardOn(), houseOn(), guildKeeperOn()].join();
      if (!kept.has(whole)) kept.set(whole, new Map());
      if (!kept.get(whole).has(on)) kept.get(whole).set(on, filter(whole));
      return kept.get(whole).get(on);
    };
  };
  const now = (key) => Object.getOwnPropertyDescriptor(built, key)?.get ?? (({ [key]: value }) => () => value)(built);
  const cosmetics = without(now('cosmetics'), (all) => all.filter(shownNow));
  const achievements = without(now('achievements'), (all) => ({ ...all, groups: all.groups.map(sinceNow).map((group) => (group.list.some((one) => one.switch || one.until) ? { ...group, list: group.list.filter(shownNow).map(lastingNow) } : group)) }));
  Object.defineProperty(built, 'cosmetics', { get: cosmetics, configurable: true });
  Object.defineProperty(built, 'achievements', { get: achievements, configurable: true });
  return built;
}

// The content by the pace of the game (PACE, features.js), one of them for a
// deployment, and by the language: its numbers are laid over the data
// before anything reads it (withPace in the engine).
/** @type {Record<string, Record<string, any>>} */
const contentByPace = { 0: { pl: prepare(buildContent(withPace(polishData, '0')), 'pl') } };
export function contentIn(lang, pace = serverPace()) {
  const contents = (contentByPace[pace] ??= {});
  contents[lang] ??= prepare(buildContent(withPace(dataIn(lang), pace)), lang);
  return contents[lang];
}

// The game's content in the request's language.
export const content = () => contentIn(language());

// The chat's channels on this server (data/chat.json): one of a language
// (`language`, the English one) only where the server speaks it (i18n.js),
// so the live game keeps its two. With `own`, as the page gets them: the
// channel of the request's language first, as the chat opens on its first
// channel and lights the Społeczność for its messages
// (src/client/chat-news.js), so a page in English opens on the English
// one; everyone may read and write in it.
export function chatChannels({ own = false } = {}) {
  const channels = content().chat.channels.filter((channel) => !channel.language || languageOffered(channel.language));
  const first = own ? channels.find((channel) => channel.language === language()) : null;
  return first ? [first, ...channels.filter((channel) => channel !== first)] : channels;
}

// What the page is told of those on the way: of an epic skin that is not there
// (EPIC_SKINS) nothing, neither how wide its walkers are nor its riders' boxes,
// and while none is, nor where a mount's hooves come down.
function wayPictures(all, game) {
  const living = Object.values(game.cosmeticsById).filter((item) => item.living);
  const looks = living.filter((item) => !epicSkinOn(item)).map((item) => `${item.look}-`);
  if (looks.length === 0) return all;
  const known = (id) => !looks.some((look) => id.startsWith(look));
  const others = (list) => Object.fromEntries(Object.entries(list).filter(([id]) => known(id)));
  const { walker, rider, mounts } = all.walk;
  return {
    ...all,
    walk: {
      ...all.walk,
      walker: { ...walker, drawn: others(walker.drawn) },
      rider: { ...rider, large: { ...rider.large, ids: rider.large.ids.filter(known) }, scales: others(rider.scales) },
      ...(looks.length === living.length && { mounts: Object.fromEntries(Object.entries(mounts).map(([id, mount]) => [id, { ...mount, hooves: undefined }])) }),
    },
  };
}

// The narrator's lines that are read once, in their order: cards and
// pointers, and a lead marked `once`, whose tap changes no screen. Another
// lead or a tap is done when the game moves on, so it is not kept.
const keptLines = tutorial.lines.filter((line) => line.kind === 'card' || line.kind === 'point' || line.once);
export const tutorialLines = keptLines.map((line) => line.id);

// The kept lines of one part: the introduction (no chapter) or one of the
// chapters after it, such as the Umiejętności.
export const tutorialPart = (chapter = null) => keptLines.filter((line) => (line.chapter ?? null) === chapter).map((line) => line.id);
export const tutorialChapters = Object.keys(tutorial.chapters);
// The chapters the narrator may tell again from the Samouczki (1039.2 B).
export const replayChapters = new Set(Object.entries(tutorial.chapters).filter(([, chapter]) => chapter.replay).map(([id]) => id));

// The first steps of the introduction, which a skipped one plays for the player.
export const firstSteps = tutorial.firstSteps;

// A creature on a Bestiariusz list, with its name and family for the page,
// and its weak points and its Odporność na magię (1074 A; the author: „I
// skąd wiedzieć na co jest podatny stwór?”; #193): `weak` the share of more
// damage from an element, `armor` and `magicResist` its armour and its magic
// resistance at the middle of its levels as in a fight (creatureArmor,
// creatureMagicResist), which the page turns into percents at the
// character's level (resistK).
//
// `attack`: the elements of its blows (#342, the author on 1874 A), each
// with the share of extra damage of the element its blows add
// (balance.monsters.elementExtra), 0 where all its levels are below it.
// `deals`: the kinds of damage of its blows as a fight's log names them
// (#405, damageOf): 'physical' or an element.
const dangerView = (game) => (danger) => {
  const monster = game.monstersById[danger.monsterId];
  const level = Math.round((danger.minLevel + danger.maxLevel) / 2);
  const magicResist = creatureMagicResist(monster, level, game.balance);
  const armor = creatureArmor(monster, level, game);
  const extra = game.balance.monsters.elementExtra;
  const share = extra && danger.maxLevel >= extra.fromLevel ? extra.share : 0;
  const attacks = [monster.attack, ...(monster.shapes ?? []).map((shape) => shape.attack)].filter(Boolean);
  const elements = [...new Set(attacks.map((attack) => attack.element).filter(Boolean))];
  const deals = [...new Set(attacks.flatMap((attack) => damageOf(attack.category, attack.element)))];
  return {
    ...danger,
    name: monster.name,
    family: monster.family,
    ...(monster.weaknesses && { weak: monster.weaknesses }),
    ...(armor > 0 && { armor }),
    ...(magicResist > 0 && { magicResist }),
    ...(elements.length > 0 && { attack: Object.fromEntries(elements.map((element) => [element, share])) }),
    deals,
    // The creature's trophy (#343), the icon of its old material: the
    // Bestiariusz shows it beside the creature, dimmed until the character
    // has it.
    ...(game.trophyByMonster[danger.monsterId] && { trophy: game.trophyByMonster[danger.monsterId].id }),
  };
};

// The Zaklinaczka's stars for the page (data/settlement.json `ascension`).
function ascensionContent(game) {
  const { chances, texts } = game.settlement.ascension;
  const { errors: _refusals, ...words } = texts;
  return { max: chances.length, upgrade: game.balance.upgrades.chances.length, bonus: game.balance.upgrades.bonusPerStar, texts: words };
}

// Niebo życzeń for the page (data/winter.json `newyear`, newyear.js): its
// words, its four wishes with their premiums, what a firework gives and the
// sky's picture.
function newYearContent(game) {
  const { texts, wishes, rewards, value, hours, scene, sky, background } = game.winter.newyear;
  const { name, art } = game.cosmeticsById[background];
  return {
    texts,
    rewards,
    hours,
    scene,
    sky,
    background: { id: background, name, art },
    wishes: wishes.map(({ id, name: wish, kind, color, burst }) => ({ id, name: wish, color, burst, short: weekEffectText({ kind, value }, game, true) })),
  };
}

// The guilds' crests for the page, without the comment and the server's answers.
function guildCrestContent({ default: unchosen, signs, colours, texts: { title, sign, colour, save, rule, change } }) {
  return { default: unchosen, signs, colours, texts: { title, sign, colour, save, rule, change } };
}

// The ranks of a guild for the page: without the server's answers and refusals, and without
// the right of a module that is off.
function guildPeopleContent({ people, ranks, leaderAway }) {
  const { own, rights, seals, ranks: words } = people;
  const on = { siege: siegesOn, keeper: guildKeeperOn };
  return {
    own,
    rights: rights.filter((right) => !right.on || on[right.on]()).map(({ id, name, line, art }) => ({ id, name, line, art, proper: words.proper.includes(id) })),
    seals,
    texts: { ...words.texts, how: rulesFor(words.texts.how, { days: ranks.probationDays, away: leaderAway.days }) },
    elsewhere: words.elsewhere,
    noviceDays: ranks.probationDays,
  };
}

// The members' page and a member's card for the page (data/guilds.json
// `people.card`): the card's squares whose part of the guild is here, and the words,
// with the rules' numbers in them.
function guildCardContent({ people: { card }, ranks, leaderAway, trials }) {
  const { awayDays, tiles, texts, how } = card;
  return {
    awayDays,
    tiles: tiles.filter(({ id }) => cardPartOn(id)).map(({ id, name, art }) => ({ id, name, art })),
    texts,
    how: rulesFor(how, { trials: trials.cap, novice: ranks.probationDays, leaderAway: leaderAway.days }),
  };
}

// Podbój for the page (data/guilds.json `conquest`, 1415–1436): the map's
// picture, the nine kinds with their places on it, their loot in words and
// their guardians' names, the Skarbiec's Time Points (#535), the rules'
// numbers the page writes, and its words without the server's refusals.
function conquestContent(rules) {
  const game = content();
  const { art, attacksPerDay, maxHeld, takingsPerDay, holdHours, bonusHours, protectionHours, defenders, minActive, activeDays, kinds, texts } = rules;
  const { errors: _refusals, bars, ...words } = texts;
  const { errors: _barRefusals, ...barWords } = bars;
  return {
    art,
    // The defenders struck as the guardian, each with a bar (CONQUEST_BARS):
    // whether, and the page's words for it over its own.
    defenderBars: conquestBarsOn(),
    attacksPerDay,
    maxHeld,
    takingsPerDay,
    holdHours,
    bonusHours,
    protectionHours,
    defenders,
    // The hours of loot a taking, an hour and an attack bring, and a chest
    // opens with (4032-A).
    shares: conquestShares(game),
    minActive,
    activeDays,
    kinds: kinds.map(({ id, name, loot, description, monster, rare = false, timePoints = null, area }) => ({ id, name, loot, description, guardian: monster, guardianName: game.monstersById[monster]?.name ?? monster, rare, timePoints, area })),
    texts: { ...words, how: rulesFor(words.how, { attacksPerDay, maxHeld, takingsPerDay, holdHours, bonusHours, defenders }), ...(conquestBarsOn() && barWords) },
  };
}

// The Teren Bractw for the page (data/settlement.json brotherhoodsModule):
// its name, the Łowisko's words and „Jak to działa?” (brotherhood-words.json).
const gladeContent = ({ glade, huntingGround: { name, description } }, { rules }) => ({ name: glade.name, huntingGround: { name, description }, rules });

// The privileges of the Osada's oak in words, by the boughs they hang on
// (oakPrivileges in the engine): what they do is the server's own. `groups`: the
// tabs of the window's list.
const oakContent = (game) => {
  const all = oakPrivileges(game);
  return { boughs: [...new Set(all.map((one) => one.brotherhood))].map((id) => ({ id, leaves: all.filter((one) => one.brotherhood === id).map(({ id: leaf, name, text, today, with: after, where }) => ({ id: leaf, name, text, today, with: after, where })) })), groups: game.settlement.oak.groups };
};

// A place of the Gildia's board as the page has it: its parts without the
// Wojna where the guild wars are off, without Podbój where CONQUEST is
// off (1434 A: the Namiot Wojenny's third part) and without the Forum where
// GUILD_FORUM is, its line naming what it holds then. The Tablica opens on its
// two squares where NOTICE_TILES is on (the part `notice`, before the pages
// they open).
// The Opiekun Grodu has a home of its own where GUILD_KEEPER is on, and the Namiot
// Wojenny no Oblężenia then; a place left with no part is not on the board. The
// Kącina's line names the bet with the Czart where GUILD_BET is on.
function boardPlace({ lineConquest, lineForum, lineLands, lineBet, ...place }) {
  const on = { war: guildWarsOn(), conquest: conquestOn(), forum: guildForumOn(), siege: siegesOn(), keeper: guildKeeperOn() };
  const kept = place.parts.filter((part) => on[part] ?? true);
  const parts = noticeTilesOn() && place.id === 'notice' ? [place.id, ...kept] : kept;
  const line = (!siegesOn() && lineLands) || (parts.includes('conquest') && lineConquest) || (parts.includes('forum') && lineForum) || (guildBetOn() && lineBet) || place.line;
  return { ...place, parts, line };
}

// The draw's rules (data/community.json, discord.draw.rules) with its own
// numbers in them.
const drawRules = ({ rules, daily, weekly, hour }) => rules.map((rule) => ({ ...rule, text: rule.text.replace('{daily}', daily).replace('{weekly}', weekly).replace('{hour}', `${hour}:00`) }));

// „Jak to działa?” (src/client/how.js) of the Osada, of the Profesje and of the players' pages, by
// page, where the rules are the same for everybody: here once, and not in every answer of the
// page. What a page counts for its player alone it puts in by itself.
function townRules({ settlement, community, encyclopedia, professionsHow, gathering, mining, fishing, farming, cooking, jewelcrafting, namedLevels }) {
  const numbers = { yield: Math.round(mining.yieldPerLevel * 100), share: Math.round(mining.veins.share * 100) };
  const { how: mined } = mining;
  return withLevels(
    {
      companions: settlement.companions.how,
      herbalist: settlement.herbalist.how,
      tannery: settlement.tannery.how,
      stitch: settlement.tannery.stitch.how,
      stable: settlement.stable.how,
      market: settlement.market.how,
      professions: professionsHow,
      herbalism: gathering.how,
      mining: mined.map((rule) => ({ ...rule, text: rule.text.replace(/\{(yield|share)\}/g, (_, name) => String(numbers[name])) })),
      fishing: fishing.how,
      farming: farming.how,
      cooking: cooking.how,
      jewelcrafting: jewelcrafting.craftHow,
      setting: jewelcrafting.setHow,
      transmute: jewelcrafting.transmuteHow,
      party: community.party.how,
      gifts: community.gift.how,
      encyclopedia: encyclopedia.how,
    },
    namedLevels,
  );
}

// „Jak to działa?” of the pages whose rules are the same for everybody (src/client/how.js), by
// page: here once, and not in every answer of the page. What a page counts for its player alone
// it puts in by itself.
function howContent({ towers, portals, labyrinth, texts }) {
  return {
    towers: towers?.how,
    portals: portals?.how,
    labyrinth: labyrinth?.how,
    core: labyrinth?.core.how,
    cultivation: texts.cultivationHow,
    supplies: texts.suppliesHow,
    average: texts.averageHow,
  };
}

// What the page needs to label things; no balance numbers.
export function publicContent() {
  const game = content();
  const data = dataIn(language());
  // The words of the bag's "Zaznacz do sprzedaży" (the Skup złomu's `pick`),
  // without the server's refusals.
  const { errors: _refusals, ...scrapperPick } = game.buildings.find((building) => building.effect.kind === 'sellPrice')?.pick ?? {};
  return {
    stats: game.stats.map(({ id, name, combat }) => ({ id, name, effect: combat })),
    classes: game.classes.map(({ id, name, short, role, start, description, position, autoPoints }) => ({
      id,
      name,
      short,
      role,
      start,
      description,
      position,
      // The attributes of its path ("Rozdaj według klasy"), the main one
      // first, which the verdict on items counts (pathItem in preview.js).
      path: Object.entries(autoPoints ?? {})
        .filter(([, weight]) => weight > 0)
        .sort((a, b) => b[1] - a[1])
        .map(([stat]) => stat),
    })),
    // The words of the class evolutions' choice and ceremony, and the
    // picture behind the Ewolucja tab's heading.
    evolutionTexts: game.evolutionTexts,
    evolutionPlace: game.evolutionPlace,
    // The art a second or third form and its skills take until they have
    // their own (the portrait, walk and ride of the form before it; the
    // icon, sound and look of the skill grown from, or of the earlier form's
    // in its place, a third form's through its second form's to the first
    // evolution's): the page's art.js finds them by these ids.
    evolutionArt: evolutionArt(game),
    // The picture behind the Gildia page's heading, once one is chosen.
    guildPlace: game.guilds.place ?? null,
    // The tabs of the Gildia page: its members, the Siedziba, the Wyprawa,
    // the Bestia, the Próby, the Prośby Gildii, the Wymiana, the Skrzynia
    // and, where the guild wars are on (features.js), the Wojna.
    guildTabs: game.guilds.tabs.filter((tab) => tab.id !== 'war' || guildWarsOn()),
    // Whether the Brama Wypraw has its week of bosses (GUILD_GATE), for the
    // narrator's line about it.
    guildGate: guildGateOn(),
    // Whether they stand in the Leże Bestii (GUILD_DEN): its tab has them.
    guildDen: guildDenOn(),
    // And whether the Brama has the Mapa in their place (GUILD_MAP).
    guildMap: guildMapOn(),
    // And whether it has teams with roles and a leader (GUILD_TEAMS).
    ...(guildTeamsOn() && { guildTeams: true }),
    // And whether the guild raises its Opiekun in place of the Oblężenia (GUILD_KEEPER).
    ...(guildKeeperOn() && { guildKeeper: true }),
    // And whether it bets with the Czart in its Kącina (GUILD_BET): the words of the way
    // there; the rest comes with the page (guild-bet.js).
    ...(guildBetOn() && { guildBet: { title: game.guilds.bet.texts.title, line: game.guilds.bet.texts.way } }),
    // Its members as portraits and a card for each (src/client/guild-people.js), only
    // where GUILD_PEOPLE is on.
    ...(guildPeopleOn() && { guildCard: guildCardContent(game.guilds) }),
    // The Gildia as a board instead of the tabs, where GUILD_BOARD is on
    // (1348 A; screens/guild.js): the court's picture, its places, each with
    // the parts of the page it opens (the Wojna only where the guild wars
    // are on), the names of the parts that are no tab, the Kącina's picture
    // and the board's words. Null where it is off: the page has its tabs.
    guildBoard: guildBoardOn()
      ? {
          art: game.guilds.board.art,
          places: game.guilds.board.places.map(boardPlace).filter((place) => place.parts.length > 0),
          partNames: game.guilds.board.partNames,
          // The words of the Sala Narad's first page (src/client/guild-hall.js).
          hall: game.guilds.board.hall.texts,
          shrineArt: game.guilds.shrine.id,
          texts: game.guilds.board.texts,
        }
      : null,
    // The effects of the Oblężenia's, the Podbój's and the Laboratorium's
    // actions (src/client/guild-fx.js), where GUILD_FX is on with the board
    // (features.js). False where it is off: no effect plays.
    guildFx: guildFxOn(),
    // The effects of actions in the game's other modules (src/client/
    // game-fx.js), where GAME_FX is on (features.js): a mock-up for the
    // author. False where it is off: no effect of them plays.
    gameFx: gameFxOn(),
    // The interface in motion (src/client/ui-fx.js), where UI_FX is on.
    uiFx: uiFxOn(),
    // The condensed screens of the Eksploracja (src/client/
    // explore-compact.js), where EXPLORE_COMPACT is on (features.js). False
    // where it is off: the long screens of before 0.8.46.
    exploreCompact: exploreCompactOn(),
    // Whether the Walka has its Najazdy (src/client/invasions.js), where
    // INVASIONS is on (features.js); their words come with the module.
    invasions: invasionsOn() && Boolean(game.invasions),
    // The Skraj Wszechświata's wide square in the Walka, closed till the
    // module comes (data/edge.json, combat-modes.js).
    edge: game.edge && { seenFrom: game.edge.seenFrom, level: game.edge.level, classLevel: game.edge.classLevel },
    // Whether a character may have a Chata (house.js), only where HOUSE is on
    // (features.js): elsewhere the page is told nothing of it. The rest
    // comes with the house itself.
    ...(houseOn() && { house: true }),
    // The camp's new board (src/client/camp-board.js), only where CAMP_BOARD is
    // on: where each decoration stands on it, and the words over them.
    ...(campBoardOn() && { campBoard: game.camp.board }),
    // The Osada's (osada-board-plan.js), only where OSADA_BOARD is on.
    ...(osadaBoardOn() && { osadaBoard: true }),
    // And the guild's gród's (guild-court-plan.js), only where COURT_BOARD is on.
    ...(courtBoardOn() && { courtBoard: true }),
    // The words of the guild's Tablica in squares and notes (src/client/
    // guild-notice-board.js), only where NOTICE_TILES is on: without them it has
    // its two tabs.
    ...(noticeTilesOn() && { guildNotice: game.guilds.board.notice.texts }),
    // The words of "Poproś gildię", shown where pieces are missing, before
    // the Prośby Gildii answer (src/client/guild-requests.js).
    guildAsk: game.guilds.requests.texts.ask,
    // The words of the help's bubble over the game (src/client/guild-help.js,
    // guildHelpBubble; #364).
    guildHelp: { waiting: game.guilds.help.texts.bubble, all: game.guilds.help.texts.bubbleAll },
    // The Ranking's tabs and the periods of its "Gildie", and the words of
    // the best guild of last week by its gold tag (guild-fame.js, 380 C).
    guildFame: { tabs: game.guilds.fame.texts.tabs, periods: game.guilds.fame.texts.periods, champion: game.guilds.fame.texts.champion },
    // The ranks of a guild (src/client/guild-ranks.js), only where GUILD_PEOPLE is on: the
    // rights and the seals with their pictures, how many a guild may have of its own and
    // how long a name, and the words, also those of who does what on the other pages.
    ...(guildPeopleOn() && { guildPeople: guildPeopleContent(game.guilds) }),
    // The guilds' crests (guild-crest.js, src/client/crest.js): the signs and
    // the colours to choose from, in the order of the sheets of their
    // pictures, the crest of a guild that has not chosen one, and the words.
    guildCrest: guildCrestContent(game.guilds.crest),
    // The Wieże of the Ranking's tab (screens/ranking.js, #531).
    rankingTowers: game.towers.towers.map(({ id, name }) => ({ id, name })),
    // The words of a banner over a land's card, for every player (1200 A,
    // guild-lands.js; src/client/guild-lands.js), with the bonus in percent.
    guildLands: {
      chip: game.guilds.lands.texts.chip,
      ownBanner: game.guilds.lands.texts.ownBanner,
      otherBanner: game.guilds.lands.texts.otherBanner,
      bonusPercent: Math.round(game.guilds.lands.bonus * 100),
    },
    // The Znak dnia's omens and words for the lands' places (1583,
    // day-signs.js; src/client/day-signs.js), with the bonus in percent; the
    // day's signs come with the character (characters.js, getCharacter).
    daySigns: game.daySigns
      ? {
          omens: game.daySigns.omens,
          texts: { title: game.daySigns.texts.title, line: game.daySigns.texts.line, chip: game.daySigns.texts.chip },
          bonusPercent: Math.round(game.daySigns.bonus * 100),
        }
      : null,
    // Podbój, the Ziemie Niczyje (1415–1436; src/client/guild-conquest.js),
    // where CONQUEST is on (features.js): the map, its nine kinds of
    // territories with their guardians and places on it, the rules' numbers
    // and the page's words. Null where it is off: nothing of it shows.
    conquest: conquestOn() ? conquestContent(game.guilds.conquest) : null,
    // The words of the best character of last week's Punkty Sławy by its
    // gold name (fame.js, 760 A).
    fame: { champion: game.fame.texts.champion },
    // The Sklep Systemu (cosmetics.js): its cosmetics with their prices and
    // looks, for the shop and for every portrait and name that wears one,
    // its Rozszerzenia (1633 A, 1634 A), how many pets go along on an
    // exploration and the words of its page.
    cosmetics: { items: game.cosmetics, space: game.cosmeticSpace, petsOnTrip: game.petsOnTrip, texts: game.cosmeticTexts },
    // „Autorski Wgląd” (screens/insight-pass.js), only where INSIGHT is on,
    // and never in the iPhone app: what its card in the shop says, and the id of
    // its subscription in Google Play for the app. `waits`: kept for the
    // author's accounts for now (INSIGHT_FOR).
    insight:
      insightOn() && !iosApp()
        ? { price: insight.price, currency: insight.currency, days: insight.days, pointsPerDay: insight.pointsPerDay, playId: insight.playId, ...(insightOnlyForAuthors() && { waits: true }) }
        : null,
    // Szczodre Gody (winter.js, 1044): the words of the calendar's window and
    // tab, the winter camp's decorations and the falling snow's density
    // (snowfall.js, 1065 A). Andrzejki's fortune evening (andrzejki.js, 1082
    // C): its words and its omens' names. Wigilia (wigilia.js): the words of
    // Mikołaj's gift and its film.
    winter: {
      texts: game.winter.texts,
      decorations: game.winter.decorations,
      // The decorations' places and their categories in „Ozdoby Obozu”
      // (#292, camp-decorations.js).
      decorationSpots: game.winter.decorationSpots,
      // Their places' names in a look of the whole camp worn, where it
      // sets them elsewhere (#292, the camp of the future).
      decorationSpotsByLook: game.winter.decorationSpotsByLook ?? {},
      decorationCategories: game.winter.decorationCategories,
      snow: game.winter.snow ?? null,
      andrzejki: { texts: game.winter.andrzejki.texts, omens: game.winter.andrzejki.omens.map(({ id, name, kind }) => ({ id, name, kind })) },
      wigilia: { texts: game.winter.wigilia.texts, film: game.winter.wigilia.film, filmSeconds: game.winter.wigilia.filmSeconds, poster: game.winter.wigilia.poster, curtain: game.winter.wigilia.curtain },
      // Niebo życzeń (newyear.js), only where it is on (features.js).
      newyear: newYearOn() ? newYearContent(game) : null,
    },
    // The iPhone app without the Salon Gier's games (parlour.js): the quests
    // of cards lead to the Arena (src/client/quests.js).
    ...(parlourClosed() && { parlour: false }),
    // Without them no field for a code: none in the iPhone app (platform.js).
    giftTexts: iosApp() ? null : game.giftTexts,
    elements: game.elements.map(({ id, name, from, color }) => ({ id, name, from, color })),
    effects: game.effects.map(({ id, name, color }) => ({ id, name, color })),
    slots: game.slots,
    rarities: game.rarities.map(({ id, name, forms, color, shine }) => ({ id, name, forms, color, ...(shine && { shine }) })),
    regions: game.regions.map((region) => ({
      id: region.id,
      land: region.land,
      name: region.name,
      minLevel: region.minLevel,
      maxLevel: region.maxLevel,
      safe: region.safe,
      description: region.description,
      trait: { name: region.trait.name, description: region.trait.description },
      // The board under the formation of the land's fights in a report's
      // playback (src/client/art/boards).
      fightBoard: region.fightBoard ?? null,
      // The land's Bestiariusz: every creature of its inner regions, with
      // a chest of its own.
      dangers: regionDangers(region, game).map(dangerView(game)),
      chest: landBestiaryChest(region, game),
      areas: region.areas.map((area) => {
        const chances = meetingChances(area, game);
        return {
          id: area.id,
          name: area.name,
          minLevel: area.minLevel,
          maxLevel: area.maxLevel,
          description: area.description,
          unlockClassLevel: areaUnlockLevel(area, game),
          // From the strong inner regions on, the card says to go with two
          // companions (the author: 438.2 A).
          ...(area.minLevel >= game.balance.hunt.companionsAdvice.fromLevel && { companionsAdvice: game.balance.hunt.companionsAdvice.text }),
          // The Bestiariusz: the page shows a creature by name only once
          // the character has met it (`met` in the character's view), with
          // its chance of coming in a fight from the start, and its chest
          // opens once all are met.
          dangers: areaDangers(area, game).map((danger) => ({ ...dangerView(game)(danger), chance: chances.get(danger.monsterId) ?? 0 })),
          chest: bestiaryChest(area, game),
        };
      }),
    })),
    // A few stages of a portal at one tap (portals.js, 19.11.2026): the
    // buttons beside "Walcz o stopień N", on the Portale and at the top of a
    // report, the words of the page and the last stage of the portals.
    portalSeries: {
      options: game.portals.series.options.map(({ id, label, hint }) => ({ id, label, hint })),
      page: game.portals.series.page,
      maxStage: game.portals.maxStage,
    },
    durations: { min: game.balance.hunt.minMinutes, step: game.balance.hunt.stepMinutes, max: game.balance.hunt.maxMinutes },
    // How much the choices of "Opcje wyprawy" change the encounters, for
    // the sentence under each (1580): the elite and the champion sought
    // come so many times as often, the quests' creatures and those not met
    // yet a share more often.
    huntOdds: { seekRare: game.balance.hunt.rareSeekFactor, questTrack: game.balance.hunt.questTrackBonus, unknownTrack: game.balance.hunt.unknownTrackBonus },
    // The highest chance of a faint for the threat "niskie", "umiarkowane"
    // and "wysokie", where the gauge of the Walka screen puts its marker
    // (1579).
    threatLimits: THREAT_LIMITS,
    recommendedBelow: RECOMMENDED_BELOW,
    lengths: game.texts.lengths,
    how: { ...howContent(game), ...townRules(game) },
    // The words of the page beyond its screens: the name of "Na górę"
    // (src/client/back-to-top.js).
    page: game.texts.page,
    unlocks: game.unlocks.map(({ id, name, level, classLevel, condition, locked }) => ({ id, name, level, classLevel, condition, locked })),
    resources: game.resources.map(({ id, name, genitive, description, system }) => ({ id, name, genitive, description, system: Boolean(system) })),
    buildings: game.buildings.filter(buildingOn).map(({ id, name, description, maxLevel }) => ({ id, name, description, maxLevel })),
    // The Kowadło's "Sortuj:" over its items (camp.js) and the scrapper's
    // "Zaznacz do sprzedaży" in the bag (character.js), from
    // data/buildings.json (a player's idea the author wants, 19.11.2026).
    anvilSort: game.buildings.find((building) => building.effect.kind === 'upgradeCap')?.sort ?? null,
    scrapperPick,
    // The places of the Osada's board, for their shortcuts under the Osada
    // in the computer's menu (src/client/layout.js); `opens`: the unlock of a
    // place that opens later than the Osada itself, by the pace (pace.js).
    settlementPlaces: (game.settlement?.places ?? []).filter(placeOn).map(({ id, name, soon, opens }) => ({ id, name, ...(soon && { soon: true }), ...(opens && { opens }) })),
    // The oak of the Bractwa in the Osada (settlement-oak.js,
    // src/client/oak.js): its privileges in words, by their boughs, in the
    // order they hang; null where it is the glade's.
    oak: game.settlement?.oak && !brotherhoodsOn() ? oakContent(game) : null,
    // The Teren Bractw's glade (#366; 1797, 2243) where BROTHERHOODS is on:
    // the Osada's tab becomes the Świat, a board of the Osada and of the
    // Teren Bractw (src/client/screens/brotherhoods.js). Null elsewhere,
    // and the Osada's tab stays as it was.
    brotherhoodsGlade: game.settlement?.brotherhoodsModule?.glade && brotherhoodsOn() ? gladeContent(game.settlement.brotherhoodsModule, game.brotherhoodWords) : null,
    // The Zaklinaczka's stars (1180 B–1184 A, src/server/ascension.js): how
    // many an item at the Kowadło's highest upgrade takes, what each adds of
    // its base numbers, and the words of her "Gwiazdki" and the item card,
    // without the server's refusals.
    ascension: game.settlement?.ascension ? ascensionContent(game) : null,
    // The universal material (#295) with its name in each rarity (`names`);
    // up to #295 one material for each creature, with the creature's
    // family for its icon and `trophy` for an elite's or a champion's.
    materials: game.materials.map(({ id, name, gender, rarity, names, description }) => ({ id, name, gender, rarity, names, description })),
    parts: game.parts.map(({ id, name, rarity, description }) => ({ id, name, rarity, description })),
    // The creatures' trophies (#343) for the Encyclopedia's Trofea, each
    // with its creature: none without the Bractwa module or the Chata.
    trophies: game.trophies.map(({ id, monster, name, description }) => ({ id, monster, name, description })),
    appearances: game.appearances,
    // The skin tones: `drawn` is the portrait as drawn, the others have their
    // own recoloured files (art.js).
    skins: { default: game.defaultSkin, tones: game.skins.map(({ id, name, swatch, ramp }) => ({ id, name, swatch, drawn: !ramp })) },
    // Up to which level the stat points are taken back free, or below which
    // class level (freeReset in the engine).
    freeResetMaxLevel: game.balance.progression.freeResetMaxLevel,
    ...(game.balance.progression.freeResetBelowClass !== undefined && { freeResetBelowClass: game.balance.progression.freeResetBelowClass }),
    // The character level the Trudna wyprawa opens at (challengeFrom).
    hardFrom: challengeFrom(true, game),
    // Levels a character may have above a place's strongest creatures
    // before their XP drops: then the Walka screen warns of an easy place.
    easyAbove: game.balance.hunt.lowLevelFreeDiff,
    // Punkty Systemu for a confirmed e-mail (email.js).
    emailReward: game.balance.account.emailSystemPoints,
    // Punkty Systemu for linking a Discord account, once an account
    // (discord.js), for the Ustawienia's line on them.
    discordReward: game.balance.account.discordSystemPoints,
    // The character level the Skrzynia Konta opens at (chestLock): from it
    // an item's card has "Włóż do Skrzyni Konta".
    chestLevel: game.balance.account.chestLevel,
    classEvolutionLevels: game.balance.progression.classEvolutionLevels,
    // A resistance's percent against an attacker of a level: value / (value
    // + base + perLevel × level), as reduction in formulas.js; the
    // Bestiariusz shows it at the character's level (1074 A).
    resistK: { base: game.balance.combat.kBase, perLevel: game.balance.combat.kPerLevel },
    // Background music: the client plays it on every screen (music.js).
    music: data.music,
    // Recorded combat sounds and voices (sound.js).
    sounds: data.sounds,
    // The looping scenes while the character works or explores (scenes.js).
    animations: { ...wayPictures(data.animations, game), $comment: undefined },
    // The Kulki Systemu over the Walka scene of an exploration (orbs.js):
    // the orb's picture, the sound of a catch, how long one flies and the
    // words of its button; when they come is in the character's view. The
    // Kulki Profesji over a work's scene (profession-orbs.js) fly so too,
    // with words of their own.
    orbs: game.orbs && {
      art: game.orbs.art,
      sound: game.orbs.sound,
      flightSeconds: game.orbs.flightSeconds,
      texts: { label: game.orbs.texts.label },
      ...(game.orbs.professions && { professions: { texts: { label: game.orbs.professions.texts.label } } }),
    },
    // The World Bosses' pictures for the page (art.js), by their ids: their
    // own once drawn (`art`), else the creature's in their place
    // (`sprite`), also in a fight's playback.
    worldBossArt: Object.fromEntries((game.worldBosses?.bosses ?? []).map((boss) => [boss.id, { art: boss.art, sprite: boss.sprite }])),
    // The narrator's introduction for a new character (narrator.js), with
    // the Time Points the narrator gives; without the line of the Brama's teams
    // where they are off, and that of the Opiekun Grodu.
    tutorial: { ...data.tutorial, lines: data.tutorial.lines.filter((line) => lineHere(line) && (line.id !== 'guild-teams' || guildTeamsOn()) && (line.id !== 'guild-keeper' || guildKeeperOn())), $comment: undefined, startTimePoints: game.balance.timePoints.start },
    // The chat of the Społeczność tab (chat.js): its channels on this
    // server, the page's language's first (chatChannels), how long a
    // message may be, how often the open chat asks for new ones, and the
    // rules accepted before the first message.
    chat: {
      channels: chatChannels({ own: true }),
      maxLength: game.chat.rules.maxLength,
      // The admin's: its words as shown (the counter by the line,
      // chat-length.js), and with the addresses of its links (chat.js,
      // cleanText), and its window "Dodaj link".
      adminMaxLength: game.chat.rules.adminMaxLength,
      linkMaxLength: game.chat.rules.linkMaxLength,
      // An announcement's on a guild's board (screens/guild.js).
      noticeMaxLength: game.chat.rules.noticeMaxLength,
      // A guild's description's and a character's (descriptions.js).
      descriptions: game.chat.rules.descriptions,
      link: game.chat.texts.link,
      itemsMax: game.chat.rules.items,
      stacksMax: game.chat.rules.stacks,
      pollSeconds: game.chat.rules.pollSeconds,
      // Where an AI reads the public channels, with a word on it (chat-judge.js), and
      // in the iPhone app with one on the machine translation, which gets the messages
      // (chat.js, translateChat).
      rules: [...game.chat.texts.rules, ...(chatJudgeOn() ? [game.chat.texts.judged] : []), ...(iosApp() && languageOffered('en') ? [game.chat.texts.translated] : [])],
      // The change of a character's name (rename.js).
      names: iosApp() ? { ...game.chat.names, renamed: noticeForIos(game.chat.names.renamed) } : game.chat.names,
      // The account's name for the chat (832 A, account-name.js).
      accounts: game.chat.accounts,
      // Tagging with "@" (mentions.js): how many names the line suggests,
      // and the words of the page.
      mentions: {
        suggestions: game.chat.mentions.suggestions,
        texts: { button: game.chat.mentions.texts.button, suggestions: game.chat.mentions.texts.suggestions, tagged: game.chat.mentions.texts.tagged, news: game.chat.mentions.texts.news },
      },
    },
    // The window of the names the game does not allow (rename.js): its
    // words, and how long a guild's name and tag may be. The lists stay here.
    names: { texts: game.names.texts, guild: { name: game.guilds.name.max, tag: game.guilds.tag.max } },
    // The weeks of the year (weeks.js): the words of the line on the Walka
    // screen and of the sheet Tygodnie, and every week with its effects.
    weeks: weeksContent(game),
    // The Społeczność's drop-down list, and the limits of the Znajomi, the
    // Upominek and the Wymiana the page tells of (community.js, trade.js).
    community: {
      sections: game.community.sections,
      friendsMax: game.community.friends.max,
      // The words of the Propozycje Systemu in the Znajomi (1455,
      // screens/friends.js).
      suggestions: { texts: game.community.friends.suggestions.texts },
      // The Pojedynki towarzyskie's board and words (1586, screens/friends.js),
      // shown only where the server gives the Znajomi their duels
      // (friend-duels.js).
      duels: game.community.friends.duels && { fightBoard: game.community.friends.duels.fightBoard, texts: game.community.friends.duels.texts },
      gift: { name: game.community.gift.name, claimsPerDay: game.community.gift.claimsPerDay, keepDays: game.community.gift.keepDays, timePoints: game.community.gift.timePoints },
      trade: { proposalSeconds: game.community.trade.proposalSeconds, maxItems: game.community.trade.maxItems },
      // The game's Discord server: its invite link and the page's words
      // (src/client/discord.js); in the iPhone app also the rules of the draw
      // on it, which Apple wants there (platform.js).
      discord: { invite: game.community.discord.invite, texts: game.community.discord.texts, ...(iosApp() && { rules: drawRules(game.community.discord.draw) }) },
      // The game's Facebook, TikTok and Wattpad, the players' wiki and the
      // soundtrack: their links and the words of their buttons
      // (src/client/social.js). A place that names a language shows only in
      // the game in it (#367): the novel on Wattpad, in Polish, in the Polish
      // game, and the one on Royal Road, in English, in the English game.
      social: { places: game.community.social.places.filter((place) => !place.lang || place.lang === language()).map(({ id, url, label }) => ({ id, url, label })) },
      // Poleć grę (referrals.js): the start points and the milestones for
      // the invitation on the sign-up, and the words of the card.
      referral: { start: game.community.referral.start, milestones: game.community.referral.milestones, texts: game.community.referral.texts },
      // The Drużyna's button and question of the hand-over of the lead
      // (screens/party.js), without the server's answer and refusals, and
      // the words of the shared reports of the trips of before 1.12.2026
      // still kept in a Dziennik (screens/report.js and journal.js).
      party: {
        texts: (({ notLeader: _notLeader, self: _self, led: _led, ...shown }) => shown)(game.community.party.texts),
      },
      // The request to rate the game in the Sklep Play (#396,
      // src/client/rating.js): the character's level it comes from, and its
      // words.
      rating: iosApp() ? null : { level: game.community.rating.level, texts: game.community.rating.texts },
    },
  };
}
