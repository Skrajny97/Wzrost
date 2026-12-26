// @ts-check
// The pace of a server (data/pace.json; DECISIONS.md, „Tempo serwera w jednym
// miejscu”): how long its levels take, from which level each part of the game
// opens, and what has to change with them. Server 0 is the game as it is: it
// has no entry there, so its data goes on untouched. Another server's numbers
// are laid over the raw data before buildContent reads it, and from there on
// nothing asks which server it is. Only what server 0 has no need of has a
// name of its own, which the schemas refuse in the data files themselves:
// `need` and `freeResetBelowClass` in balance.progression, `fromLevel` of the
// Trudna and of the Piekielna wyprawa, `opens` of a place of the Osada and
// `onlyOpen` of the rewards.
//
// And the levels the game's texts name ({arenaLevel}), which come from the
// same data, so that no text says the level of another server.
// Pure: the caller names the server.

/** @typedef {Record<string, any>} Raw The data files by name, as loaded. */
/** @typedef {Record<string, any>} Entry An entry of a data file's list. */

/**
 * The raw data as the server `id` plays it: itself where the server has no
 * pace of its own.
 * @param {Raw} raw
 * @param {string} id
 * @returns {Raw}
 */
export function withPace(raw, id) {
  const servers = raw.pace?.servers ?? {};
  if (!Object.hasOwn(servers, id)) return raw;
  /** @type {Raw} */
  const pace = servers[id];
  /** @type {Entry[]} */
  const modules = pace.settlement.modules;
  // A module with a level of its own is one more entry of the unlocks, after
  // the Osada's, so the System tells of it as of every other.
  const added = modules.filter((module) => module.message).map(({ places: _, ...entry }) => ({ ...entry, feature: 'settlement' }));
  /** @type {Entry[]} */
  const unlocks = raw.unlocks.flatMap((/** @type {Entry} */ unlock) => {
    const here = { ...unlock, ...pace.unlocks[unlock.id] };
    return unlock.id === 'settlement' ? [here, ...added] : [here];
  });
  /** @type {Record<string, string>} */
  const opens = Object.fromEntries(modules.flatMap((module) => module.places.map((/** @type {string} */ place) => [place, module.id])));
  const opening = (/** @type {string} */ place) => /** @type {Entry} */ (unlocks.find((unlock) => unlock.id === opens[place]));
  const { balance, settlement, professions, quests, cards, guilds } = raw;
  return {
    ...raw,
    unlocks,
    balance: {
      ...balance,
      progression: { ...balance.progression, need: pace.levels, freeResetBelowClass: opening(pace.freeResetUntil).classLevel },
      challenge: {
        ...balance.challenge,
        hard: { ...balance.challenge.hard, fromLevel: pace.harder.hard },
        hell: { ...balance.challenge.hell, fromLevel: pace.harder.hell },
      },
      rewards: { ...balance.rewards, youngChests: pace.youngChests },
    },
    settlement: {
      ...settlement,
      places: settlement.places.map((/** @type {Entry} */ place) => (opens[place.id] ? { ...place, opens: opens[place.id] } : place)),
      stable: { ...settlement.stable, mounts: settlement.stable.mounts.map((/** @type {Entry} */ mount) => ({ ...mount, level: pace.mounts[mount.id] })) },
    },
    professions: {
      ...professions,
      // Zielarstwo and Alchemia have no level of their own: they open with the tab.
      professions: professions.professions.map((/** @type {Entry} */ profession) => ({
        ...profession,
        ...(profession.unlockLevel !== undefined && { unlockLevel: pace.unlocks[profession.id]?.level ?? profession.unlockLevel }),
        levelMinutes: pace.professionMinutes,
      })),
      rewardGoods: { ...professions.rewardGoods, onlyOpen: pace.rewardsOnlyOpen },
    },
    quests: { ...quests, rewards: { ...quests.rewards, onlyOpen: pace.rewardsOnlyOpen } },
    // The cards drop once the Salon Gier is there to play them in, as on
    // server 0 once the Osada is, and the live matches for gold come with it.
    cards: { ...cards, drops: { ...cards.drops, requires: opens.casino }, live: { ...cards.live, minLevel: Math.max(cards.live.minLevel, opening('casino').level) } },
    guilds: { ...guilds, found: { ...guilds.found, level: pace.unlocks.guild?.level ?? guilds.found.level } },
  };
}

/**
 * The levels the texts name, by the word that stands for each in them. `data`:
 * the raw data or the content made of it.
 * @param {Raw} data
 * @returns {Record<string, number | undefined>}
 */
export function namedLevels(data) {
  const entry = (/** @type {string} */ id) => data.unlocksById?.[id] ?? data.unlocks?.find((/** @type {Entry} */ unlock) => unlock.id === id);
  const place = (/** @type {string} */ id) => entry(data.settlement?.places?.find((/** @type {Entry} */ one) => one.id === id)?.opens ?? 'settlement');
  return {
    communityLevel: entry('community')?.level,
    partyLevel: entry('party')?.level,
    guildLevel: entry('guild')?.level,
    settlementLevel: entry('settlement')?.level,
    marketLevel: place('market')?.level,
    arenaLevel: entry('arena')?.level,
    // The Najazdy fight by the Arena's rules and open with it (invasions.js).
    invasionsLevel: entry('arena')?.level,
    labyrinthLevel: entry('labyrinth')?.level,
    oakLevel: entry('oak')?.level,
    chestLevel: data.balance?.account?.chestLevel,
    // Of the character's level, or of the class's (freeReset in progression.js).
    freeResetLevel: data.balance?.progression?.freeResetBelowClass ?? data.balance?.progression?.freeResetMaxLevel,
    cardStakeLevel: data.cards?.live?.minLevel,
  };
}

/**
 * A text, or a piece of data with its texts, with the levels put in; what names
 * none is the same piece, shared.
 * @template T
 * @param {T} value
 * @param {Record<string, number | undefined>} levels
 * @returns {T}
 */
export function withLevels(value, levels) {
  if (typeof value === 'string') {
    return /** @type {T} */ (value.includes('Level}') ? value.replace(/\{(\w+Level)\}/g, (whole, name) => String(levels[name] ?? whole)) : value);
  }
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const items = value.map((item) => withLevels(item, levels));
    return /** @type {T} */ (items.every((item, index) => item === value[index]) ? value : items);
  }
  /** @type {Record<string, any> | null} */
  let filled = null;
  for (const [key, item] of Object.entries(value)) {
    const there = withLevels(item, levels);
    if (there !== item) (filled ??= /** @type {Record<string, any>} */ ({ ...value }))[key] = there;
  }
  return /** @type {T} */ (filled ?? value);
}
