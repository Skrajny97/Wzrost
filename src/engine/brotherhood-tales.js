// @ts-check
// The masters' tales (the Bractwa module, #366; DECISIONS.md, „Moduł Bractw:
// plan przyjęty do budowy”, 9): each of the four masters has seven
// chapters, one for each standing in the master's brotherhood, Obcy to
// Mistrz (data/settlement.json brotherhoodsModule.masters). A chapter opens
// once the character has its standing and has claimed the chapter before
// it. Its trial (Próba) counts what the character does from then on, by
// the character's feats (featGains in src/server/achievements.js: the
// herbs gathered, the potions brewed, the orders delivered…), so nothing is
// tracked by hand and nothing is lost while away. A trial whose count
// needs what the character has not got open yet, as Górnictwo before
// level 25 or a Stół rozbiórki not built, takes the chapter's fallback,
// hours on explorations, so a trial always counts what the character can
// already do. When the count is reached one „Odbierz” gives the chapter's
// reputation in the master's brotherhood and, in the chapters of Brat and
// Mistrz, the master's gift, and the next chapter opens where its standing
// is there.
//
// The character keeps in its Osada (settlement.masters), for each master,
// the chapters claimed (`done`) and the open chapter's trial: the feat it
// counts, the feat's number when it opened (`base`), whether it took the
// fallback, and when it opened (`at`).

import { brotherhoodStandingOf } from './settlement.js';

/** @typedef {Record<string, any>} Content The game's data, as content.js builds it. */
/** @typedef {{ fact: string, base: number, fallback?: true, at: number }} OpenTrial */
/** @typedef {{ done: number, open?: OpenTrial }} MasterRecord */
/** @typedef {Record<string, MasterRecord>} Masters */
/** @typedef {{ fact: string, count: number, text: string, fallback: boolean }} TaleTrial */

// What a trial's feat needs open (the names `unlocked` holds): a
// profession, the Warsztat (crafting), the camp's Stół rozbiórki (table)
// and Kowadło (anvil). The other feats count what the Osada itself and the
// explorations give: creatures, wanted posters, the board's orders, the
// sales to the residents, the Targowisko's offers and the explorations'
// gold and hours.
/** @type {Readonly<Record<string, string>>} */
export const TRIAL_NEEDS = Object.freeze({
  herbs: 'herbalism',
  potions: 'alchemy',
  dishes: 'cooking',
  harvests: 'farming',
  fish: 'fishing',
  minerals: 'mining',
  jewels: 'jewelcrafting',
  made: 'crafting',
  salvaged: 'table',
  upgrades: 'anvil',
});

/**
 * The masters of the Bractwa module, none without it.
 * @param {Content} content
 * @returns {Record<string, any>[]}
 */
export const mastersOf = (content) => content.settlement.brotherhoodsModule?.masters ?? [];

/**
 * @param {Record<string, any> | null | undefined} stored the character's Osada (settlementOf)
 * @param {string} masterId
 * @returns {MasterRecord}
 */
const recordOf = (stored, masterId) => stored?.masters?.[masterId] ?? { done: 0 };

// The trial a chapter takes when it opens: its own, or, where its feat
// needs what the character has not got open, the fallback of the
// chapter's place (brotherhoodsModule.fallbacks).
/**
 * @param {number} index the chapter's place, 0 for Obcy
 * @param {Record<string, any>} chapter
 * @param {ReadonlySet<string>} unlocked
 * @param {Content} content
 * @returns {TaleTrial}
 */
export function trialFor(index, chapter, unlocked, content) {
  const need = TRIAL_NEEDS[chapter.trial.fact];
  if (!need || unlocked.has(need)) return { fact: chapter.trial.fact, count: chapter.trial.count, text: chapter.trial.text, fallback: false };
  const fallback = content.settlement.brotherhoodsModule.fallbacks[index];
  return { fact: fallback.fact, count: fallback.count, text: fallback.text, fallback: true };
}

// The trial of an opened chapter, as it opened: its count and text as the
// data has them now, so the two always agree.
/**
 * @param {number} index
 * @param {Record<string, any>} chapter
 * @param {OpenTrial} open
 * @param {Content} content
 * @returns {TaleTrial}
 */
function openedTrial(index, chapter, open, content) {
  const trial = open.fallback ? content.settlement.brotherhoodsModule.fallbacks[index] : chapter.trial;
  return { fact: open.fact, count: trial.count, text: trial.text, fallback: Boolean(open.fallback) };
}

/**
 * Each master's tale as it stands for the character: the chapters done,
 * the chapter it is at (`chapter`, null when all are done), whether the
 * standing for it is there (`reached`), whether it has opened, its trial
 * and how far it has counted, and whether its reward waits (`ready`).
 * @param {Record<string, any> | null | undefined} stored the character's Osada (settlementOf)
 * @param {Record<string, number> | null | undefined} feats the character's feats
 * @param {Content} content
 */
export function talesOf(stored, feats, content) {
  return mastersOf(content).map((master) => {
    const record = recordOf(stored, master.id);
    const done = Math.min(Math.max(0, record.done ?? 0), master.chapters.length);
    const standing = brotherhoodStandingOf(stored?.reputation?.[master.brotherhood] ?? 0, content);
    if (done >= master.chapters.length) {
      return { master, done, standing, index: done, chapter: null, reached: true, opened: false, trial: null, progress: 0, ready: false };
    }
    const chapter = master.chapters[done];
    const reached = standing.index >= done;
    const open = record.open ?? null;
    if (!open) return { master, done, standing, index: done, chapter, reached, opened: false, trial: null, progress: 0, ready: false };
    const trial = openedTrial(done, chapter, open, content);
    const progress = Math.max(0, Math.min(trial.count, (feats?.[open.fact] ?? 0) - (open.base ?? 0)));
    return { master, done, standing, index: done, chapter, reached, opened: true, trial, progress, ready: reached && progress >= trial.count };
  });
}

/**
 * Opens each master's next chapter whose standing the character has: its
 * trial counts from the feats as they are now. The masters' record for the
 * Osada with the chapters opened, or null when none opened.
 * @param {Record<string, any> | null | undefined} stored the character's Osada (settlementOf)
 * @param {Record<string, number> | null | undefined} feats the character's feats
 * @param {ReadonlySet<string>} unlocked what the character has open (TRIAL_NEEDS)
 * @param {Content} content
 * @param {number} now
 * @returns {Masters | null}
 */
export function openChapters(stored, feats, unlocked, content, now) {
  /** @type {Masters | null} */
  let next = null;
  for (const master of mastersOf(content)) {
    const record = recordOf(stored, master.id);
    const done = Math.max(0, record.done ?? 0);
    if (record.open || done >= master.chapters.length) continue;
    if (brotherhoodStandingOf(stored?.reputation?.[master.brotherhood] ?? 0, content).index < done) continue;
    const trial = trialFor(done, master.chapters[done], unlocked, content);
    /** @type {Masters} */
    const masters = next ?? { ...(stored?.masters ?? {}) };
    masters[master.id] = { done, open: { fact: trial.fact, base: feats?.[trial.fact] ?? 0, ...(trial.fallback && { fallback: /** @type {true} */ (true) }), at: now } };
    next = masters;
  }
  return next;
}

/**
 * Claims the reward of a master's chapter whose trial is done: the chapter
 * counts as done and its reputation (brotherhoodsModule.chapterReputation)
 * goes to the master's brotherhood. The Osada after it, with the next
 * chapter opened where its standing is there, and what the chapter gave;
 * null when no reward waits.
 * @param {Record<string, any>} stored the character's Osada (settlementOf)
 * @param {string} masterId
 * @param {Record<string, number> | null | undefined} feats
 * @param {ReadonlySet<string>} unlocked
 * @param {Content} content
 * @param {number} now
 */
export function claimChapter(stored, masterId, feats, unlocked, content, now) {
  const tale = talesOf(stored, feats, content).find((one) => one.master.id === masterId);
  if (!tale || !tale.ready || !tale.chapter) return null;
  const reputation = content.settlement.brotherhoodsModule.chapterReputation[tale.index] ?? 0;
  const { brotherhood } = tale.master;
  const claimed = {
    ...stored,
    reputation: { ...(stored.reputation ?? {}), [brotherhood]: (stored.reputation?.[brotherhood] ?? 0) + reputation },
    masters: { ...(stored.masters ?? {}), [masterId]: { done: tale.index + 1 } },
  };
  const masters = openChapters(claimed, feats, unlocked, content, now);
  return {
    next: masters ? { ...claimed, masters } : claimed,
    master: tale.master,
    chapter: tale.chapter,
    index: tale.index,
    reputation,
    gift: tale.chapter.gift ?? null,
  };
}

/**
 * Whether a chapter's reward waits for the character: the dot at the
 * Świat and at the master's seat.
 * @param {Record<string, any> | null | undefined} stored
 * @param {Record<string, number> | null | undefined} feats
 * @param {Content} content
 */
export const talesWaiting = (stored, feats, content) => talesOf(stored, feats, content).some((tale) => tale.ready);

/**
 * The masters' gifts the character holds: those of its claimed chapters
 * (the chapters of Brat and Mistrz, 1812), by id.
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 * @returns {string[]}
 */
export function giftsOf(stored, content) {
  return mastersOf(content).flatMap((master) =>
    master.chapters
      .slice(0, Math.max(0, recordOf(stored, master.id).done ?? 0))
      .filter((/** @type {Record<string, any>} */ chapter) => chapter.gift)
      .map((/** @type {Record<string, any>} */ chapter) => chapter.gift.id),
  );
}

/**
 * The Księga Bractw's pages of the masters' tales: for each master the
 * chapters the character has read, those claimed and the one open now,
 * whose scene it has met at the master's seat.
 * @param {Record<string, any> | null | undefined} stored
 * @param {Content} content
 * @returns {{ master: Record<string, any>, chapters: Record<string, any>[] }[]}
 */
export function bookOf(stored, content) {
  return mastersOf(content).map((master) => {
    const record = recordOf(stored, master.id);
    const read = Math.min(master.chapters.length, Math.max(0, record.done ?? 0) + (record.open ? 1 : 0));
    return { master, chapters: master.chapters.slice(0, read) };
  });
}
