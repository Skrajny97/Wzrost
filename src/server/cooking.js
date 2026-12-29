// Gotowanie on server time (src/engine/cooking.js; 999.3, 1059), as Alchemia
// (brewing.js): the start takes the ingredients for all the dishes (the
// fish and crops from the Spiżarnia, the herbs from the bag) and stores the
// recipe, the count and the seed with the activity; the claim after the end
// cooks them with that seed, puts them in the Spiżarnia and saves the
// report. Called back early, the character brings the dishes done so far
// with their report, and the ingredients for the rest go back. The meal a
// dish makes is eaten as an exploration sets out (hunts.js, mealAtStart).

import { addQuestProgress, cookDishes, cookingReport, cookMinutes, dishesDone, dishIngredients, minigameExtra, mostDishes, professionState, wantsOf, workElapsed } from '../engine/index.js';
import { featGains } from './achievements.js';
import { goodsAtHand } from './at-hand.js';
import { content } from './content.js';
import { avatarMark, characterView, currentHp, loadSettled, questsNow, requireWorker, workOf } from './characters.js';
import { cardSummary, cardUpserts, packGains, workCard } from './cards.js';
import { toHex } from './encoding.js';
import { raced, sameVersion } from './atomic.js';
import { ApiError, json, readJson } from './http.js';
import { perkOf } from './perks.js';
import { addTo, alreadyClaimed, insertWork, requireProfessions, workClaim, workClaimFailed, workerFree, workGains } from './professions.js';
import { workHaste } from './guild-lab.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { workFamePoints } from './fame.js';
import { herbsOf, lackText, pantryOf } from './professions-view.js';
import { requireOpen } from './mining.js';
import { trimReports } from './reports.js';
import { withMinigame } from './minigame.js';
import { requirePlace } from './work-orders.js';
import { winterGainSql } from './winter.js';

// The ingredients of `amounts` split by where they are kept: the herbs in
// the bag, the rest (fish and crops) in the Spiżarnia.
function byStore(amounts) {
  const herbs = {};
  const pantry = {};
  for (const [id, amount] of Object.entries(amounts)) (content().herbsById[id] ? herbs : pantry)[id] = amount;
  return { herbs, pantry };
}

// A cooking of `count` dishes of the recipe chosen, from now on, by the
// character or by its Awatar Systemu (`avatar` in the request). The
// ingredients go into the pot at once, only if the character is still as
// seen, so two taps at once start one cooking.
export async function startCooking(context) {
  const body = await readJson(context.request);
  const { session, player: found, avatar, queued, mark } = await requireWorker(context, body, { queue: true });
  requireProfessions(found);
  const { cooking } = content();
  requireOpen(found, content().professionsById[cooking.profession]);
  const { level } = professionState(JSON.parse(found.row.professions ?? '{}'), cooking.profession);
  const dish = typeof body.recipe === 'string' ? content().dishesById[body.recipe] : undefined;
  if (!dish || dish.level > level) throw new ApiError(400, 'unknown_recipe', 'Tego przepisu jeszcze nie znasz.');
  const now = context.now;
  const db = context.env.DB;
  const used = dishIngredients(dish, body.count);
  const taken = byStore(used);
  // What the character lacks of them comes from the Skrzynia Konta, if it
  // is there (at-hand.js).
  const { player, told, run } = await goodsAtHand(db, found, [...wantsOf('herb', taken.herbs), ...wantsOf('pantry', taken.pantry)], now);
  const pantry = pantryOf(player.row);
  const herbs = herbsOf(player.row);
  // The Bractwo Łowców cooks sooner (3045 A).
  const faster = perkOf(player.row, 'cookFaster');
  const most = mostDishes(dish, level, { ...pantry, ...herbs }, content(), faster);
  const lack = lackText(used, { ...pantry, ...herbs });
  if (most === 0) throw new ApiError(409, 'no_ingredients', lack ?? 'Brakuje składników na tę potrawę.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > most) {
    throw new ApiError(400, 'invalid_count', lack ?? `Wybierz liczbę potraw od 1 do ${most}.`);
  }

  const minutes = cookMinutes(body.count, level, content(), faster);
  if (queued) requirePlace(player, avatar, minutes, now);
  const left = (stock, take) => Object.fromEntries(Object.entries(stock).map(([id, count]) => [id, count - (take[id] ?? 0)]).filter(([, count]) => count > 0));
  const herbsTaken = Object.keys(taken.herbs).length > 0;
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const { row } = player;
  // The batch holds only while the character is as read (atomic.js), so
  // the work starts only with what it takes taken by this request.
  const [, started] = await run([
    sameVersion(db, row),
    // The HP rested so far is saved, and resting goes on from now; the
    // Awatar's work leaves it be.
    db
      .prepare(
        `UPDATE characters SET pantry = ?${herbsTaken ? ', herbs = ?' : ''}${avatar || queued ? '' : ', hp = ?, hp_at = ?'}, version = version + 1
         WHERE id = ? AND version = ? AND ${workerFree(avatar, queued)}`,
      )
      .bind(JSON.stringify(left(pantry, taken.pantry)), ...(herbsTaken ? [JSON.stringify(left(herbs, taken.herbs))] : []), ...(avatar || queued ? [] : [hp, now]), row.id, row.version, row.id),
    ...insertWork(db, avatar, row, {
      kind: 'dishes',
      haste: workHaste(player),
      queued,
      mark,
      placeId: cooking.place.id,
      minutes,
      now,
      seed,
      hp,
      // `begun`: when it really began.
      options: { recipe: dish.id, count: body.count, ingredients: used, begun: now },
    }),
  ]);
  if (started.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ ...told, character: characterView(await loadSettled(db, session.userId, now), now) }, 201);
}

// The report of a cooking (claimHunt sends a finished one here), or with
// `stop` of the part done before now (cancelHunt): the dishes done, and the
// ingredients for the rest back where they were. Stopped before the first
// dish, it only gives the ingredients back and makes no report (null). With
// `avatar`, the cooking of the Awatar Systemu (avatar.js), whose work brings
// the dishes and its share of the XP and of the levels (workGains).
export async function finishCooking(db, player, now, { stop = false, avatar = false, minigame = null } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const { cooking } = content();
  const profession = content().professionsById[cooking.profession];
  const before = professionState(JSON.parse(row.professions ?? '{}'), profession.id);
  const options = JSON.parse(activity.options ?? '{}');
  // A recipe the data no longer has cooks nothing.
  const dish = content().dishesById[options.recipe];
  const count = dish ? options.count : 0;
  // At the work's own pace: sped up by the Mechanika or helped by the
  // guild, as much is done as the share of its wait gone by.
  const elapsed = workElapsed(activity, now);
  const done = stop ? dishesDone(count, activity.minutes, elapsed) : count;
  const worked = stop ? Math.floor(elapsed / 60000) : activity.minutes;
  // The ingredients for the dishes not cooked, of those the data still has.
  const back = byStore(
    Object.fromEntries(
      Object.entries(options.ingredients ?? {})
        .filter(([id]) => content().herbsById[id] || content().pantryById[id])
        .map(([id, amount]) => [id, amount - Math.round((amount * done) / Math.max(1, options.count))]),
    ),
  );
  // The herbs for the rest go back whatever the bag holds, as a brewing's
  // do (brewing.js): they take none of its places (29.11.2026).
  const herbsBack = addTo('herbs', back.herbs);
  // Only while the activity is as seen, so two calls at once give back once.
  const ongoing = `EXISTS (SELECT 1 FROM ${table} WHERE ${same})`;
  const end = db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at);
  if (done === 0) {
    const pantryBack = addTo('pantry', back.pantry);
    try {
      await db.batch([
        workClaim(db, row, { table, same, activity }),
        db
          .prepare(`UPDATE characters SET version = version + 1${herbsBack.sql}${pantryBack.sql} WHERE id = ? AND ${ongoing}`)
          .bind(...herbsBack.binds, ...pantryBack.binds, row.id, row.id, activity.started_at),
        end,
      ]);
    } catch (error) {
      if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
      throw error;
    }
    return null;
  }

  // The Gotowanie of the claim decides the extra dishes, past its mastery.
  const cooked = cookDishes({ count: done, seed: activity.seed, level: before.level }, content());
  // The mini-game's hits (minigame.js; 1006): their share more of the dishes.
  const made = { ...cooked, count: cooked.count + (minigameExtra({ [dish.id]: cooked.count }, minigame?.share ?? 0, activity.seed)[dish.id] ?? 0) };
  const { character, after, xp, work, sets } = workGains(player, profession, before, worked, avatar, now);
  // A card the work may leave, by the time it lasted (903, cards.js).
  const card = await workCard(db, row, activity, worked);
  const report = withMinigame({
    ...cookingReport(
      { dish, minutes: worked, startedAt: activity.started_at, endsAt: stop ? now : activity.ends_at, seed: activity.seed, made, stopped: stop, before, after, character, xp, work },
      content(),
    ),
    ...avatarMark(avatar),
    ...(card && { cards: card.cards }),
  }, minigame);
  const summary = {
    placeName: report.placeName,
    minutes: report.minutes,
    dishes: [{ name: dish.name, count: made.count }],
    xp,
    professionName: profession.name,
    professionLevel: after.level,
    levelAfter: work.level,
    system: report.system,
    ...avatarMark(avatar),
    ...(card && { cards: cardSummary(card.cards) }),
  };
  // The dishes made and the ingredients for the rest, in the Spiżarnia.
  const pantry = addTo('pantry', { ...back.pantry, [dish.id]: made.count });
  // Szczodre Gody's dish (winter.js, 1044.4).
  const winterGain = winterGainSql(row, now, { dishes: made.count });
  // Every dish made moves the quests of cooking (cookAny), the Awatar's
  // too, also those of a cooking stopped early.
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { dishes: made.count }));
  let results;
  try {
    results = await db.batch([
      // The work still there and the character as read (workClaim).
      workClaim(db, row, { table, same, activity }),
      db
        .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, key, 'dishes', now, JSON.stringify(summary), JSON.stringify(report)),
      trimReports(db, row.id, 'dishes'),
      db
        .prepare(`UPDATE characters SET version = version + 1, quests = CASE WHEN quests = ? THEN ? ELSE quests END${sets.sql}${herbsBack.sql}${pantry.sql}${winterGain.sql} WHERE id = ? AND ${ongoing}`)
        .bind(row.quests, quests, ...sets.binds, ...herbsBack.binds, ...pantry.binds, ...winterGain.binds, row.id, row.id, activity.started_at),
      // The Próby Gildii's trial too, taken before the work began (3049 A).
      ...trialProgress(db, row.id, { dishes: made.count }, now, takenBefore(options.begun)),
      // The Punkty Sławy of the work (fame.js), the Awatar's a quarter.
      ...workFamePoints(db, row.id, worked, avatar, now),
      // The card the work left, a copy (cards.js).
      ...cardUpserts(db, row.id, card?.ids ?? [], now),
      ...packGains(db, row.id, card?.packs ?? 0),
      end,
      // Counted among the character's feats (achievements.js), last, so
      // the batch's results keep their places.
      ...featGains(db, row.id, { dishes: made.count }),
    ]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
    if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
    throw error;
  }
  return { id: results[1].meta.last_row_id, report };
}
