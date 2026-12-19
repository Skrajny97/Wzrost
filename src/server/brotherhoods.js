// The Teren Bractw of the Bractwa module (#366; DECISIONS.md, „Moduł
// Bractw: plan przyjęty do budowy”): the masters' tales, their chapters
// and trials (brotherhood-tales.js in the engine), the reward of a
// chapter whose trial is done („Odbierz”), the Księga Bractw and the
// Łowisko's hunts (hunting-ground.js in the engine). Only
// where BROTHERHOODS is on (features.js); elsewhere these addresses are
// not there.

import {
  bookOf,
  brotherhoodRank,
  brotherhoodStandings,
  campBonus,
  campLevels,
  claimChapter,
  giftsOf,
  huntingGroundQuarries,
  longestHunt,
  openChapters,
  standingName,
  talesOf,
} from '../engine/index.js';
import { characterView, earlyAreaOf, loadPlayer, questContext, requireIdlePlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { brotherhoodsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { beginHunt } from './hunts.js';
import { brotherhoodRows, brotherhoodsPanelWords, requireOpen, settlementOf } from './settlement.js';

const featsOf = (row) => JSON.parse(row.feats ?? '{}');

// What the character has open of what the trials count (TRIAL_NEEDS in
// the engine): its professions open at its level, the Warsztat, the
// camp's Stół rozbiórki and its Kowadło, as the quests and the guild's
// trials see them (questContext, trialAccess in guild-trials.js).
export function talesUnlocked(player, now) {
  const quests = questContext(player, now);
  return new Set([
    ...quests.openProfessions,
    ...(quests.hasCrafting ? ['crafting'] : []),
    ...(quests.hasTable ? ['table'] : []),
    ...(campBonus(campLevels(player.buildings, now, content()), 'upgradeCap', content()) > 0 ? ['anvil'] : []),
  ]);
}

// The character's Osada with each master's next chapter opened where its
// standing is there (openChapters), or the Osada as it was.
export function withTalesOpened(player, stored, now) {
  if (!brotherhoodsOn()) return stored;
  const masters = openChapters(stored, featsOf(player.row), talesUnlocked(player, now), content(), now);
  return masters ? { ...stored, masters } : stored;
}

// Keeps the chapters opened by a look, if the Osada is still as read. It
// moves the character's version, as every write of the Osada does
// (saveBoard in settlement.js).
async function saveOpened(db, row, stored) {
  const next = JSON.stringify(stored);
  if (next === (row.settlement ?? '{}')) return;
  await db.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND settlement IS ?').bind(next, row.id, row.settlement ?? null).run();
}

const giftView = (gift) => gift && { id: gift.id, name: gift.name, text: gift.text };

// The Teren Bractw for the page: each master with the brotherhood's
// standing and rank, the chapters done of seven and the chapter it is at:
// its title, its scene once it has opened (before, the standing it waits
// for), its trial and what it has counted (minutes for the hours on
// explorations), the reputation and the gift it gives, and whether its
// reward waits. Then the masters' gifts held and the Księga Bractw. With
// each master the row of its brotherhood in the Akceptacja Bractw
// (`standing`: the points, the standing and the next, the rank, the perks
// now and next and a standing's reward waiting), which moves from the
// Osada's board to the seats, and the panel's words (`panel`).
export function brotherhoodsView(player, stored) {
  const female = player.row.appearance === 'female';
  const rows = brotherhoodRows(stored, female);
  const standings = brotherhoodStandings(content());
  const { chapterReputation } = content().settlement.brotherhoodsModule;
  const byId = Object.fromEntries(content().settlement.brotherhoods.map((one) => [one.id, one]));
  const giftsHeld = new Set(giftsOf(stored, content()));
  const named = (standing) => standing && { id: standing.id, name: standingName(standing, female), index: standings.indexOf(standings.find((one) => one.id === standing.id)) };
  return {
    masters: talesOf(stored, featsOf(player.row), content()).map((tale) => {
      const { master, chapter } = tale;
      const points = stored.reputation?.[master.brotherhood] ?? 0;
      return {
        id: master.id,
        name: master.name,
        title: master.title,
        seat: master.seat,
        description: master.description,
        brotherhood: { id: master.brotherhood, name: byId[master.brotherhood]?.name ?? master.brotherhood, points, standing: named(tale.standing), rank: brotherhoodRank(points, content()) },
        done: tale.done,
        chapters: master.chapters.length,
        chapter: chapter && {
          id: chapter.id,
          index: tale.index,
          title: chapter.title,
          scene: tale.opened ? chapter.story : null,
          standing: named(standings[tale.index]),
          reached: tale.reached,
          trial: tale.trial && { text: tale.trial.text, count: tale.trial.count, progress: tale.progress, fallback: tale.trial.fallback, minutes: tale.trial.fact === 'huntMinutes' },
          reputation: chapterReputation[tale.index] ?? 0,
          gift: giftView(chapter.gift ?? null),
          ready: tale.ready,
        },
        gifts: master.chapters.filter((one) => one.gift && giftsHeld.has(one.gift.id)).map((one) => giftView(one.gift)),
        standing: rows.find((row) => row.id === master.brotherhood) ?? null,
      };
    }),
    // The panel's words, with the glade's „how”: the chapters give reputation too.
    panel: { ...brotherhoodsPanelWords(), ...(content().settlement.brotherhoodsModule.glade?.how && { how: content().settlement.brotherhoodsModule.glade.how }) },
    // The Księga Bractw: by master, the chapters read and the events of its
    // brotherhood met on explorations (meetingsOf).
    book: bookOf(stored, content())
      .filter((page) => page.chapters.length > 0 || page.meetings.length > 0)
      .map((page) => ({
        master: page.master.id,
        name: page.master.name,
        chapters: page.chapters.map((one) => ({ id: one.id, title: one.title, scene: one.story })),
        meetings: page.meetings.map(({ title, text, choice, outcome }) => ({ title, text, choice, outcome })),
      })),
  };
}

function requireBrotherhoods(row) {
  if (!brotherhoodsOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(row);
}

// The Teren Bractw: a look opens each master's chapter whose standing the
// character has reached, and keeps it.
export async function getBrotherhoods(context) {
  const { player } = await requirePlayer(context);
  requireBrotherhoods(player.row);
  const stored = withTalesOpened(player, settlementOf(player.row), context.now);
  await saveOpened(context.env.DB, player.row, stored);
  return json({ brotherhoods: brotherhoodsView(player, stored), character: characterView(player, context.now) });
}

// { master }: „Odbierz” of a master's chapter whose trial is done: the
// chapter's reputation in the master's brotherhood (and its gift in the
// chapters of Brat and Mistrz), the next chapter opened where its standing
// is there. The chapter claimed comes back with its scene for the page.
export async function claimBrotherhoodChapter(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireBrotherhoods(row);
  const body = await readJson(context.request);
  if (typeof body.master !== 'string' || !content().settlement.brotherhoodsModule.masters.some((one) => one.id === body.master)) {
    throw new ApiError(404, 'no_master', 'Nie ma takiego mistrza.');
  }
  const stored = withTalesOpened(player, settlementOf(row), context.now);
  const claimed = claimChapter(stored, body.master, featsOf(row), talesUnlocked(player, context.now), content(), context.now);
  if (!claimed) throw new ApiError(409, 'trial_not_done', 'Próba tego rozdziału nie jest jeszcze gotowa.');
  const result = await context.env.DB.prepare('UPDATE characters SET settlement = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(JSON.stringify(claimed.next), row.id, row.version)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  const after = await loadPlayer(context.env.DB, session.userId);
  const next = settlementOf(after.row);
  return json({
    claimed: {
      master: claimed.master.name,
      id: claimed.chapter.id,
      title: claimed.chapter.title,
      scene: claimed.chapter.story,
      reputation: claimed.reputation,
      brotherhood: content().settlement.brotherhoods.find((one) => one.id === claimed.master.brotherhood)?.name ?? claimed.master.brotherhood,
      gift: giftView(claimed.gift),
    },
    brotherhoods: brotherhoodsView(after, next),
    character: characterView(after, context.now),
  });
}

// The Łowisko (#366; 2249 B with the author's change, DECISIONS.md „Moduł
// Bractw”, 16; hunting-ground.js in the engine): the creatures it offers
// the character, each with the place of its hunt, from what the character
// has met and the trophies it holds.
const quarriesOf = (row) =>
  huntingGroundQuarries(
    { met: JSON.parse(row.met ?? '[]'), discovered: JSON.parse(row.discovered ?? '{}'), level: row.level, classLevel: row.class_level, early: earlyAreaOf(row) },
    content(),
  );

// The hunt's length: the data's, at most the longest exploration the
// character has open.
const groundMinutes = (row) => Math.min(content().settlement.brotherhoodsModule.huntingGround?.minutes ?? 60, longestHunt(row.level, content()));

// The Łowisko for the page: the hunt's length and the creatures, each with
// its rarity, its trophy (for its picture, name and words) and its place.
export function huntingGroundView(row) {
  return {
    minutes: groundMinutes(row),
    creatures: quarriesOf(row).map(({ monsterId, area }) => {
      const monster = content().monstersById[monsterId];
      const trophy = content().trophyByMonster[monsterId];
      return {
        id: monsterId,
        name: monster.name,
        rarity: monster.rarity,
        trophy: { id: trophy.id, name: trophy.name, description: trophy.description },
        area: { id: area.id, name: area.name, minLevel: area.minLevel, maxLevel: area.maxLevel },
      };
    }),
  };
}

export async function getHuntingGround(context) {
  const { player } = await requirePlayer(context);
  requireBrotherhoods(player.row);
  return json({ huntingGround: huntingGroundView(player.row), character: characterView(player, context.now) });
}

// { monsterId, potions?, healBelow? }: the character sets out on the
// Łowisko's hunt for a creature it offers, as on an exploration of the
// hunt's length in that creature's place (beginHunt with its `quarry`),
// with the potions chosen; it is away till the hunt ends.
export async function huntOnHuntingGround(context) {
  const { session, player } = await requireIdlePlayer(context);
  requireBrotherhoods(player.row);
  const body = await readJson(context.request);
  const quarry = quarriesOf(player.row).find((one) => one.monsterId === body.monsterId);
  if (!quarry) throw new ApiError(409, 'no_quarry', 'Na tego stwora nie zapolujesz teraz na Łowisku.');
  await beginHunt(
    context.env.DB,
    player,
    { areaId: quarry.area.id, minutes: groundMinutes(player.row), potions: body.potions, healBelow: body.healBelow },
    context.now,
    { quarry: quarry.monsterId },
  );
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) }, 201);
}
