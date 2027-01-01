// @ts-check
// Osiągnięcia z tytułami (1030; the list and the window 1036.1–1036.2
// accepted, the title only in the profile and the Ranking: 1036.3 B; data in
// data/achievements.json): each achievement's count from the character's
// facts (what the server gathers: src/server/achievements.js), whether it is
// done, those whose rewards wait to be claimed by hand (the author,
// 3.12.2026: „nagrody będą ręcznie do odebrania”), the view of them all,
// and the title worn.

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {Record<string, any>} Achievement An achievement as the data has it. */
/** @typedef {Record<string, any>} Facts What counts, by the achievements' `count` (`count:land` for one of a land: achievementFact); `shown` the count and target a bar shows instead (a land's cards). */

/**
 * @param {Content} content
 * @returns {Achievement[]}
 */
export const achievementList = (content) => content.achievements.groups.flatMap((/** @type {{ list: Achievement[] }} */ group) => group.list);

/**
 * The achievement of an id, or one of the titles Najazdy give for the
 * Odłamki Szczeliny (invasions.json, shop), which go among the claimed ones
 * and are worn like theirs.
 * @param {string} id
 * @param {Content} content
 * @returns {Achievement | null}
 */
export function achievementOf(id, content) {
  const own = achievementList(content).find((one) => one.id === id);
  if (own) return own;
  const good = content.invasions?.shop.find((/** @type {{ id: string, kind: string }} */ one) => one.id === id && one.kind === 'title');
  return good ? /** @type {any} */ ({ id, title: good.name }) : null;
}

/**
 * The fact an achievement counts: its `count`, and for one of a land
 * (landPlaces, landReached) that land's own, `count:land`, so that two of
 * the same count, the explorers of the Łysogóry and of Nawia, each count
 * their land; the same for one of a profession (professionLevel),
 * `count:profession`, the Zielarz's and the Górnik's each their own.
 * @param {Achievement} one
 * @returns {string}
 */
export const achievementFact = (one) => {
  const of = one.land ?? one.profession;
  return of ? `${one.count}:${of}` : one.count;
};

/**
 * The chain an achievement is a step of: those of one count, and those that
 * follow one another though each counts its own: the forms, the lands and as
 * many professions at the next level. The window shows the next step of each
 * chain and folds the rest away (31.12.2026, with the much higher goals).
 * @param {Achievement} one
 * @returns {string}
 */
export const achievementChain = (one) => (one.count.endsWith('Form') ? 'form' : one.land ? 'land' : achievementFact(one).replace(/\d+$/, ''));

/**
 * An achievement's count, at most its target.
 * @param {Achievement} one
 * @param {Facts} facts
 */
export const achievementCount = (one, facts) => Math.min(one.target, Math.max(0, Math.floor(Number(facts[achievementFact(one)]) || 0)));

/**
 * @param {Achievement} one
 * @param {Facts} facts
 */
export const achievementDone = (one, facts) => achievementCount(one, facts) >= one.target;

/**
 * The title of an achievement for a character of `appearance`.
 * @param {Achievement} one
 * @param {string} appearance
 */
export const titleOf = (one, appearance) => one.title[appearance === 'female' ? 1 : 0];

/**
 * The achievements reached now whose rewards wait to be claimed
 * (`claimed`: those claimed, by id, with the moment; before 3.12.2026 the
 * rewards were given at a look at the window, and those given then count
 * as claimed). One whose count fell under its target again before its
 * claim, as the Arena's rating, waits for its goal again. A retired one
 * (`retired`, „Wojownik ligi” since the Oblężenia took the league's place,
 * 3.12.2026) waits never.
 * @param {Facts} facts
 * @param {Record<string, number>} claimed
 * @param {Content} content
 * @returns {Achievement[]}
 */
export const waitingAchievements = (facts, claimed, content) => achievementList(content).filter((one) => !one.retired && !claimed[one.id] && achievementDone(one, facts));

/**
 * The title a character wears: its worn achievement's, once that is
 * claimed; else null.
 * @param {string | null} worn
 * @param {Record<string, number>} claimed
 * @param {string} appearance
 * @param {Content} content
 * @returns {string | null}
 */
export function wornTitle(worn, claimed, appearance, content) {
  const one = worn && claimed[worn] ? achievementOf(worn, content) : null;
  return one ? titleOf(one, appearance) : null;
}

/**
 * The window of the achievements: the title worn and the groups, each
 * achievement with its count and target (or those `shown` for its bar), its
 * title for the character, its reward and picture, done (claimed), ready
 * (reached, its reward waiting for "Odbierz"), and whether its count began
 * with the version that brought it (`since`), and its chain
 * (achievementChain); how many wait (`waiting`)
 * and the window's words (`texts`).
 * @param {Facts} facts
 * @param {Record<string, number>} claimed
 * @param {string | null} worn
 * @param {string} appearance
 * @param {Content} content
 * @param {string[]} [coming] The events (`switch`) that have not come yet: their achievements stay unseen.
 */
export function achievementsView(facts, claimed, worn, appearance, content, coming = []) {
  const { since, texts } = content.achievements;
  const shown = /** @type {Record<string, { count: number, target: number }>} */ (facts.shown ?? {});
  const waiting = new Set(waitingAchievements(facts, claimed, content).map((one) => one.id));
  return {
    texts: { claimedAll: texts.claimedAll },
    waiting: waiting.size,
    worn: wornTitle(worn, claimed, appearance, content),
    wornId: worn && claimed[worn] && achievementOf(worn, content) ? worn : null,
    groups: content.achievements.groups.map((/** @type {{ id: string, name: string, since?: string, list: Achievement[] }} */ group) => ({
      id: group.id,
      name: group.name,
      ...(group.since && { since: group.since }),
      // A retired one only where claimed, its title still worn (3.12.2026);
      // one of a module that has left (`gone`) also where it waits to be claimed.
      list: group.list.filter((one) => (!one.retired && !coming.includes(one.switch ?? '') && (!one.gone || waiting.has(one.id))) || claimed[one.id]).map((one) => {
        const done = Boolean(claimed[one.id]);
        const ready = waiting.has(one.id);
        const bar = !done && !ready && shown[one.count] ? shown[one.count] : { count: done || ready ? one.target : achievementCount(one, facts), target: one.target };
        return {
          id: one.id,
          name: one.name,
          goal: one.goal,
          count: bar.count,
          target: bar.target,
          done,
          ready,
          title: titleOf(one, appearance),
          reward: one.reward,
          art: one.art,
          since: since.includes(one.count),
          chain: achievementChain(one),
        };
      }),
    })),
  };
}
