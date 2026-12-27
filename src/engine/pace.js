// @ts-check
// The pace of a server (data/pace.json; DECISIONS.md, „Tempo serwera w jednym
// miejscu” and „Dwa razy wolniejsze poziomy i ograniczenia poziomów na
// serwerze 0”): what its levels cost, from which level each part of the game
// opens, and what has to change with them. The server's numbers are laid over
// the raw data before buildContent reads it, and from there on nothing asks
// which server it is. What only a pace has goes by a name of its own, which
// the schemas refuse in the data files themselves: `need` and
// `freeResetBelowClass` in balance.progression, `fromLevel` of the Trudna and
// of the Piekielna wyprawa, `opens` of a place of the Osada, `onlyOpen` of
// the rewards, and `before`, the level a thing opened at until the pace
// raised it: whoever had that level by then keeps it open (unlocks.js). The
// data without a pace is the game as it was until 0.8.95, which the modules'
// own tests still read.
//
// And the levels the game's texts name ({arenaLevel}), which come from the
// same data, so that no text says the level of another server.
// Pure: the caller names the server.

/** @typedef {Record<string, any>} Raw The data files by name, as loaded. */
/** @typedef {Record<string, any>} Entry An entry of a data file's list. */

/**
 * The raw data as the server `id` plays it: itself where there is no pace of
 * that name.
 * @param {Raw} raw
 * @param {string} id
 * @returns {Raw}
 */
export function withPace(raw, id) {
  const servers = raw.pace?.servers ?? {};
  if (!Object.hasOwn(servers, id)) return raw;
  const pace = paceOf(servers, id);
  /** @type {Entry[]} */
  const modules = pace.settlement.modules;
  // An opening raised above the level the data has for it, or given to the
  // class's level, keeps that level as `before`.
  const raised = (/** @type {number | undefined} */ now, /** @type {number | undefined} */ was) => (was !== undefined && (now === undefined || now > was) ? { before: was } : {});
  const osada = raw.unlocks.find((/** @type {Entry} */ unlock) => unlock.id === 'settlement').level;
  // A module with a level of its own is one more entry of the unlocks, after
  // the Osada's, so the System tells of it as of every other. Its places
  // opened with the Osada before.
  const added = modules.filter((module) => module.message).map(({ places: _, ...entry }) => ({ ...entry, ...raised(entry.level, osada), feature: 'settlement' }));
  /** @type {Entry[]} */
  const unlocks = raw.unlocks.flatMap((/** @type {Entry} */ unlock) => {
    const here = { ...unlock, ...pace.unlocks[unlock.id], ...raised(pace.unlocks[unlock.id]?.level ?? unlock.level, unlock.level) };
    return unlock.id === 'settlement' ? [here, ...added] : [here];
  });
  /** @type {Record<string, string>} */
  const opens = Object.fromEntries(modules.flatMap((module) => module.places.map((/** @type {string} */ place) => [place, module.id])));
  const opening = (/** @type {string} */ place) => /** @type {Entry} */ (unlocks.find((unlock) => unlock.id === opens[place]));
  const { balance, settlement, professions, quests, cards, guilds } = raw;
  const harder = (/** @type {'hard' | 'hell'} */ mode) => ({ ...balance.challenge[mode], fromLevel: pace.harder[mode], ...raised(pace.harder[mode], balance.challenge.fromLevel) });
  const stakesFrom = Math.max(cards.live.minLevel, opening('casino').level);
  return {
    ...raw,
    unlocks,
    balance: {
      ...balance,
      progression: { ...balance.progression, need: pace.levels, freeResetBelowClass: opening(pace.freeResetUntil).classLevel },
      challenge: { ...balance.challenge, hard: harder('hard'), hell: harder('hell') },
      rewards: { ...balance.rewards, youngChests: pace.youngChests },
    },
    settlement: {
      ...settlement,
      places: settlement.places.map((/** @type {Entry} */ place) => (opens[place.id] ? { ...place, opens: opens[place.id] } : place)),
      stable: { ...settlement.stable, mounts: settlement.stable.mounts.map((/** @type {Entry} */ mount) => ({ ...mount, level: pace.mounts[mount.id], ...raised(pace.mounts[mount.id], mount.level) })) },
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
    // The cards drop once the Salon Gier is there to play them in, as they
    // did once the Osada was, and the live matches for gold come with it.
    cards: { ...cards, drops: { ...cards.drops, requires: opens.casino }, live: { ...cards.live, minLevel: stakesFrom, ...raised(stakesFrom, cards.live.minLevel) } },
    guilds: { ...guilds, found: { ...guilds.found, level: pace.unlocks.guild?.level ?? guilds.found.level } },
  };
}

/**
 * A server's whole entry: its own numbers and, where it says so (`like`), the
 * other server's in place of those it does not have, the unlocks one by one.
 * @param {Record<string, Raw>} servers
 * @param {string} id
 * @returns {Raw}
 */
export function paceOf(servers, id) {
  const own = servers[id];
  const other = own.like && servers[own.like];
  return { ...other, ...own, unlocks: { ...other?.unlocks, ...own.unlocks } };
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
    houseLevel: entry('house')?.level,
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
