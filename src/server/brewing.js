// Alchemia on server time. The start takes the herbs for all the potions,
// and the ingredient beside them for those recipes that have one (a fish or
// a crop from the Spiżarnia, a part from the parts; 1.12.2026), and stores
// the recipe, the count and the seed with the activity; the claim after the
// end brews them with that seed, puts what fits into the bag and saves the
// report. Called back early, the character brings the potions done so far
// with their report, and the herbs and the ingredients for the rest go back
// where they were kept.
// Potions in the bag can be sold to the scrapper, thrown away or drunk. All
// of it waits while the professions are hidden in this deployment
// (features.js).

import {
  addQuestProgress,
  brewMinutes,
  brewPotions,
  brewingReport,
  buffLayers,
  campLevels,
  canonicalStack,
  drinkTimed,
  fightsText,
  gradeSteps,
  knownStack,
  mostPotions,
  potionHerbs,
  potionIngredients,
  potionPrice,
  potionsDone,
  minigameExtra,
  professionState,
  settleCrafting,
  timedKind,
  saleGold,
  wantsOf,
  workElapsed,
} from '../engine/index.js';
import { featGains } from './achievements.js';
import { goodsAtHand } from './at-hand.js';
import { content } from './content.js';
import { avatarMark, buffsOf, characterView, craftingState, currentHp, loadPlayer, loadSettled, questsNow, requireIdle, requirePlayer, requireWorker, workOf } from './characters.js';
import { cardSummary, cardUpserts, packGains, workCard } from './cards.js';
import { toHex } from './encoding.js';
import { raced, sameVersion } from './atomic.js';
import { takenBefore, trialProgress } from './guild-trials.js';
import { ApiError, json, readJson } from './http.js';
import { addTo, alreadyClaimed, insertWork, requireProfessions, takeFromBag, workClaim, workClaimFailed, workerFree, workGains } from './professions.js';
import { workHaste } from './guild-lab.js';
import { workFamePoints } from './fame.js';
import { herbsOf, lackText, pantryOf, potionIngredient, potionKnown, potionUsableBy, potionsOf } from './professions-view.js';
import { perkOf, sellBonusAt } from './perks.js';
import { trimReports } from './reports.js';
import { tripCrew } from './trips.js';
import { say } from '../engine/text.js';
import { withMinigame } from './minigame.js';
import { requirePlace } from './work-orders.js';

// What `stock` keeps of its counts once `take` is taken, without the empty
// ones.
const leftOf = (stock, take) => Object.fromEntries(Object.entries(stock).map(([id, count]) => [id, count - (take[id] ?? 0)]).filter(([, count]) => count > 0));

// A brewing of `count` potions of the recipe chosen, from now on, by the
// character or by its Awatar Systemu (`avatar` in the request). The herbs
// and the recipe's ingredient beside them go into the cauldron at once,
// only if the character is still as seen, so two taps at once start one
// brewing.
export async function startBrewing(context) {
  const body = await readJson(context.request);
  const { session, player: found, avatar, queued, mark } = await requireWorker(context, body, { queue: true });
  requireProfessions(found);
  const { brewing } = content();
  const { level } = professionState(JSON.parse(found.row.professions ?? '{}'), brewing.profession);
  const potion = typeof body.recipe === 'string' ? content().potionsById[body.recipe] : undefined;
  // From its level (potionKnown).
  if (!potion || !potionKnown(found.row, potion)) throw new ApiError(400, 'unknown_recipe', 'Tego przepisu jeszcze nie znasz.');
  const now = context.now;
  const db = context.env.DB;
  // The ingredients by where they are kept: a fish or a crop in the
  // Spiżarnia, a part among the parts. What the character lacks of them and
  // of the herbs comes from the Skrzynia Konta, if it is there (at-hand.js).
  const ingredients = potionIngredients(potion, body.count);
  const kept = (column) => Object.fromEntries(Object.entries(ingredients).filter(([id]) => potionIngredient(id)?.column === column));
  const wants = [...wantsOf('herb', potionHerbs(potion, body.count)), ...wantsOf('pantry', kept('pantry')), ...wantsOf('part', kept('parts'))];
  const { player, told, run } = await goodsAtHand(db, found, wants, now);
  const herbs = herbsOf(player.row);
  // The ingredient beside the herbs (1.12.2026, in place of the catalysts;
  // the author: „Trzeba usunąć katalizatory z mikstur w miarę sprawnie a
  // najlepiej zastąpić je tak, by wymagać użycia części albo ryb albo
  // upraw”): a fish or a crop of the Spiżarnia, or a part, those of the Stół
  // rozbiórki's orders done by now among them, as the Warsztat takes them.
  const pantry = pantryOf(player.row);
  const table = settleCrafting(craftingState(player.row), now);
  const stock = { ...herbs, ...pantry, ...table.parts };
  const short = (needs) => Object.keys(needs ?? {}).find((id) => (stock[id] ?? 0) < needs[id]);
  const lack = lackText({ ...potionHerbs(potion, body.count), ...ingredients }, stock);
  if (short(potion.herbs)) throw new ApiError(409, 'no_herbs', lack ?? 'Brakuje ziół na tę miksturę.');
  const missing = short(potion.ingredients);
  if (missing) throw new ApiError(409, 'no_ingredient', `Brakuje składnika na tę miksturę: ${potionIngredient(missing)?.name ?? missing}.`);
  // The Bractwo Zielarzy brews faster (589 B), for the Awatar's work too.
  const faster = perkOf(player.row, 'brewFaster');
  const most = mostPotions(potion, level, stock, content(), faster);
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > most) {
    throw new ApiError(400, 'invalid_count', lack ?? `Wybierz liczbę mikstur od 1 do ${most}.`);
  }

  const minutes = brewMinutes(body.count, level, content(), faster);
  if (queued) requirePlace(player, avatar, minutes, now);
  const used = potionHerbs(potion, body.count);
  // The parts are written with the table's queue they were counted with, as
  // the Warsztat writes them.
  const sets = [['herbs', JSON.stringify(leftOf(herbs, used))]];
  if (Object.keys(kept('pantry')).length > 0) sets.push(['pantry', JSON.stringify(leftOf(pantry, kept('pantry')))]);
  if (Object.keys(kept('parts')).length > 0) sets.push(['parts', JSON.stringify(leftOf(table.parts, kept('parts')))], ['crafting', JSON.stringify(table.queue)]);
  const { hp } = currentHp(player, now);
  const seed = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const { row } = player;
  // The batch holds only while the character is as read (atomic.js), so
  // the work starts only with what it takes taken by this request.
  const [, taken] = await run([
    sameVersion(db, row),
    // The HP rested so far is saved, and resting goes on from now; the
    // Awatar's work leaves it be.
    db
      .prepare(
        `UPDATE characters SET ${sets.map(([column]) => `${column} = ?`).join(', ')}${avatar || queued ? '' : ', hp = ?, hp_at = ?'}, version = version + 1
         WHERE id = ? AND version = ? AND ${workerFree(avatar, queued)}`,
      )
      .bind(...sets.map(([, value]) => value), ...(avatar || queued ? [] : [hp, now]), row.id, row.version, row.id),
    ...insertWork(db, avatar, row, {
      kind: 'potions',
      haste: workHaste(player),
      queued,
      mark,
      placeId: brewing.place.id,
      minutes,
      now,
      seed,
      hp,
      // `begun`: when it really began, for the Próby Gildii (takenBefore).
      options: { recipe: potion.id, count: body.count, herbs: used, ...(Object.keys(ingredients).length > 0 && { ingredients }), begun: now },
    }),
  ]);
  if (taken.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Postać zmieniła się w międzyczasie. Spróbuj ponownie.');
  return json({ ...told, character: characterView(await loadSettled(db, session.userId, now), now) }, 201);
}

// The report of a brewing (claimHunt sends a finished one here), or with
// `stop` of the part done before now (cancelHunt): the potions done, and
// the herbs for the rest back in the bag, its ingredients back in the
// Spiżarnia or among the parts. Stopped before the first potion, it only
// gives them back and makes no report (null). With `avatar`,
// the brewing of the Awatar Systemu (avatar.js), whose work brings the
// potions and its share of the XP and of the levels (workGains).
export async function finishBrewing(db, player, now, { stop = false, avatar = false, minigame = null } = {}) {
  const { row } = player;
  const { table, same, activity, key } = workOf(player, avatar);
  const { brewing } = content();
  const profession = content().professionsById[brewing.profession];
  const before = professionState(JSON.parse(row.professions ?? '{}'), profession.id);
  const options = JSON.parse(activity.options ?? '{}');
  // A recipe the data no longer has brews nothing.
  const potion = content().potionsById[options.recipe];
  const count = potion ? options.count : 0;
  // At the work's own pace: sped up by the Mechanika or helped by the
  // guild, as much is done as the share of its wait gone by.
  const elapsed = workElapsed(activity, now);
  const done = stop ? potionsDone(count, activity.minutes, elapsed) : count;
  const worked = stop ? Math.floor(elapsed / 60000) : activity.minutes;
  // The herbs for the potions not brewed, of herbs the data still has.
  const used = options.herbs ?? {};
  const back = Object.fromEntries(
    Object.entries(used)
      .filter(([id]) => content().herbsById[id])
      .map(([id, amount]) => [id, amount - Math.round((amount * done) / Math.max(1, options.count))]),
  );
  // The herbs for the rest go back whatever the bag holds: they take none
  // of its places (the author, 29.11.2026: „zioła muszą przestać zajmować
  // miejsce w plecaku”).
  const herbsBack = addTo('herbs', back);
  // The ingredients for the potions not brewed, of those the data still
  // has, back where they were kept (1.12.2026): a fish or a crop in the
  // Spiżarnia, a part among the parts.
  const ingredientsBack = { pantry: {}, parts: {} };
  for (const [id, amount] of Object.entries(options.ingredients ?? {})) {
    const column = potionIngredient(id)?.column;
    if (column) ingredientsBack[column][id] = amount - Math.round((amount * done) / Math.max(1, options.count));
  }
  const pantryBack = addTo('pantry', ingredientsBack.pantry);
  const partsBack = addTo('parts', ingredientsBack.parts);
  // Legacy, until no brewing begun with a catalyst before 1.12.2026 waits
  // (DECISIONS.md, „Mikstury bez katalizatorów”): its catalyst, a piece a
  // potion brewed, the rest back among the materials, and every grade of it
  // above its species' rarity 15% more chance of an extra potion, as the
  // brewing was begun with (brewing.catalystStep, gone from the data). Its
  // key from before #295 (a creature's own material) comes back as the
  // universal material's of that rarity (canonicalStack).
  const saved = options.catalyst ? { ...options.catalyst, key: canonicalStack(options.catalyst.key, content()) } : null;
  const catalyst = saved && knownStack(saved.key, content()) ? saved : null;
  const catalystsBack = addTo('materials', catalyst ? { [catalyst.key]: catalyst.count - Math.min(catalyst.count, done) } : {});
  const catalystChance = catalyst ? gradeSteps(catalyst.key, content()) * 0.15 : 0;
  // Only while the activity is as seen, so two calls at once give back once.
  const ongoing = `EXISTS (SELECT 1 FROM ${table} WHERE ${same})`;
  const end = db.prepare(`DELETE FROM ${table} WHERE ${same}`).bind(row.id, activity.started_at);
  // Each batch holds only while the work is still there (atomic.js), so a
  // "Wróć wcześniej" and a claim at once never leave a report without its
  // potions (the code review, as in the Warsztat), and while the character
  // is as read (workClaim), so the room counted for the potions is the
  // bag's now.
  if (done === 0) {
    try {
      await db.batch([
        workClaim(db, row, { table, same, activity }),
        db
          .prepare(`UPDATE characters SET version = version + 1${herbsBack.sql}${pantryBack.sql}${partsBack.sql}${catalystsBack.sql} WHERE id = ? AND ${ongoing}`)
          .bind(...herbsBack.binds, ...pantryBack.binds, ...partsBack.binds, ...catalystsBack.binds, row.id, row.id, activity.started_at),
        end,
      ]);
    } catch (error) {
      if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
      throw error;
    }
    return null;
  }

  // The Alchemia of the claim decides the extra potions, as Zielarstwo's
  // the herbs: past its mastery more of them (952.3 A, brewChance).
  const brewed = brewPotions({ count: done, seed: activity.seed, extraChance: catalystChance, level: before.level }, content());
  // The mini-game's hits (minigame.js; 1006): their share more of the potions.
  const made = { ...brewed, count: brewed.count + (minigameExtra({ [potion.id]: brewed.count }, minigame?.share ?? 0, activity.seed)[potion.id] ?? 0) };
  const { character, after, xp, work, sets } = workGains(player, profession, before, worked, avatar, now);
  // A card the work may leave, by the time it lasted (903, cards.js).
  const card = await workCard(db, row, activity, worked);
  const report = withMinigame({
    ...brewingReport(
      { potion, minutes: worked, startedAt: activity.started_at, endsAt: stop ? now : activity.ends_at, seed: activity.seed, made, stopped: stop, before, after, character, xp, work },
      content(),
    ),
    ...avatarMark(avatar),
    ...(card && { cards: card.cards }),
  }, minigame);
  const summary = {
    placeName: report.placeName,
    minutes: report.minutes,
    potions: [{ name: potion.name, count: made.count }],
    xp,
    professionName: profession.name,
    professionLevel: after.level,
    levelAfter: work.level,
    system: report.system,
    ...avatarMark(avatar),
    ...(card && { cards: cardSummary(card.cards) }),
  };
  const quests = JSON.stringify(addQuestProgress(questsNow(player, now), { potions: { [potion.id]: made.count } }));
  // All of them go into the bag: potions take none of its places since
  // 15.12.2026 (#337).
  const potions = addTo('potions', { [potion.id]: made.count });

  let results;
  try {
    results = await db.batch([
      // The work still there and the character as read (workClaim).
      workClaim(db, row, { table, same, activity }),
      db
        .prepare('INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(row.id, key, 'potions', now, JSON.stringify(summary), JSON.stringify(report)),
      trimReports(db, row.id, 'potions'),
      db
        .prepare(
          `UPDATE characters SET quests = CASE WHEN quests = ? THEN ? ELSE quests END${sets.sql}${herbsBack.sql}${pantryBack.sql}${partsBack.sql}${catalystsBack.sql}${potions.sql}, version = version + 1
           WHERE id = ? AND ${ongoing}`,
        )
        .bind(row.quests, quests, ...sets.binds, ...herbsBack.binds, ...pantryBack.binds, ...partsBack.binds, ...catalystsBack.binds, ...potions.binds, row.id, row.id, activity.started_at),
      // The Próby Gildii's trial too (guild-trials.js).
      // A trial taken before the brewing began (takenBefore).
      ...trialProgress(db, row.id, { potions: { [potion.id]: made.count } }, now, takenBefore(options.begun)),
      // The Punkty Sławy of the work (fame.js), the Awatar's a quarter.
      ...workFamePoints(db, row.id, worked, avatar, now),
      // The card the work left, a copy (cards.js).
      ...cardUpserts(db, row.id, card?.ids ?? [], now),
      ...packGains(db, row.id, card?.packs ?? 0),
      end,
      // Counted among the character's feats (achievements.js), last, so
      // the batch's results keep their places.
      ...featGains(db, row.id, { potions: made.count }),
    ]);
  } catch (error) {
    if (String(error?.message).includes('UNIQUE')) throw alreadyClaimed();
    if (raced(error)) throw await workClaimFailed(db, row, { table, same, activity });
    throw error;
  }
  return { id: results[1].meta.last_row_id, report };
}

// How many of a potion the request names: a whole number from 1 to what the
// character has.
function potionCount(player, body) {
  const potion = typeof body.potionId === 'string' ? content().potionsById[body.potionId] : undefined;
  if (!potion) throw new ApiError(400, 'unknown_potion', 'Nie ma takiej mikstury.');
  const have = potionsOf(player.row)[potion.id] ?? 0;
  if (have === 0) throw new ApiError(404, 'no_potion', 'Nie masz tej mikstury.');
  if (!Number.isInteger(body.count) || body.count < 1 || body.count > have) throw new ApiError(400, 'invalid_count', `Wybierz od 1 do ${have} szt.`);
  return { id: potion.id, price: potionPrice(potion, content()), have, count: body.count };
}

// The scrapper buys potions for priceFactor times their herbs, with the
// camp's Skup złomu.
export async function sellPotions(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const taken = potionCount(player, body);
  const bonus = sellBonusAt(campLevels(player.buildings, context.now, content()));
  const gold = saleGold(taken.price * (1 + bonus), taken.count);
  const result = await takeFromBag(context.env.DB, player, 'potions', taken, gold);
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Mikstury zmieniły się w międzyczasie. Spróbuj ponownie.');
  return json({ sold: { count: taken.count, gold }, character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}

// "Wypij" in the bag: a healing potion gives HP back now, and a
// strengthening potion works in its number of the next fights of
// explorations, added to those still left (potions.js), as many at once as
// chosen, each adding its fights, with no top to them (the author: "Niech nie
// bedzie maksymalnego limitu na trwanie bonusów typu z mikstur"). A healing potion
// is drunk one at a time. A mana potion, an antidote and the fern brew work
// only by themselves in fights. Any of them from its level of the character
// on, or with its recipe known (potionUsableBy, 1272).
export async function drinkPotion(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const chosen = typeof body.potionId === 'string' ? content().potionsById[body.potionId] : undefined;
  const taken = potionCount(player, { potionId: body.potionId, count: chosen && timedKind(chosen) ? (body.count ?? 1) : 1 });
  const potion = content().potionsById[taken.id];
  const kind = timedKind(potion);
  if (!potion.effect.heal && !kind) {
    throw new ApiError(409, 'fight_only', potion.effect.mana ? 'Ta mikstura działa sama w walce, gdy zabraknie many na umiejętność.' : 'Ta mikstura działa sama na wyprawie.');
  }
  // One above the character's level whose recipe it does not know waits
  // for either (1272).
  if (!potionUsableBy(player.row, potion)) {
    throw new ApiError(409, 'potion_level', `Tej mikstury użyjesz od ${potion.level}. poziomu postaci albo gdy poznasz jej przepis w Alchemii.`);
  }
  const texts = content().potionUse.texts;
  const now = context.now;
  let also;
  let text;
  if (potion.effect.heal) {
    // On an exploration the HP is the report's: healing waits for the return.
    if (player.activity?.kind === 'hunt') requireIdle(player, now);
    const { hp, maxHp, combatant } = currentHp(player, now);
    if (hp >= maxHp) throw new ApiError(409, 'full_hp', 'Postać ma pełne HP.');
    // With Mądrość's share more, as in the fights (potionBonus, combatant.js).
    const healed = Math.min(maxHp - hp, Math.round(potion.effect.heal * (1 + (combatant.potionBonus ?? 0)) * maxHp));
    // Resting goes on from the HP the potion gave.
    also = { sql: 'hp = ?, hp_at = ?', binds: [hp + healed, now] };
    text = say(texts, 'drunkHeal', 0, { potion: potion.counted[0], amount: healed });
  } else {
    let buffs = buffsOf(player.row, now);
    // The Bractwo Zielarzy: a potion for a time works longer (589 C).
    const extra = perkOf(player.row, 'potionFights');
    for (let i = 0; i < taken.count; i++) buffs = drinkTimed(buffs, potion, extra);
    also = { sql: 'buffs = ?', binds: [JSON.stringify(buffs)] };
    // drunkSpeed, drunkArmor and so on: what the kind gives now and for how
    // long; several at once by their count, as a report counts potions.
    const key = `drunk${kind[0].toUpperCase()}${kind.slice(1)}`;
    const drunk = taken.count > 1 ? `${taken.count} × ${potion.name}` : potion.counted[0];
    const layers = buffLayers(buffs[kind]);
    const own = layers.findIndex((layer) => layer.bonus === potion.effect[kind]);
    text = say(texts, key, 0, { potion: drunk, bonus: Math.round(layers[own].bonus * 100), fights: fightsText(layers[own].fights, content()) });
    // Two strengths of a kind at work: the stronger first (addBuff).
    if (own > 0) text = `${text} ${say(texts, 'drunkAfter', 0, { fights: fightsText(layers.slice(0, own).reduce((sum, layer) => sum + layer.fights, 0), content()) })}`;
    else if (layers.length > 1) text = `${text} ${say(texts, 'drunkBefore', 0)}`;
    // The fights the Bractwo Zielarzy adds, said aloud: the potion's own
    // text names only its 2 fights (a moderator, 12.12.2026: two Wywary
    // siły „miały być na 4 walki a są na 6 walk”).
    if (extra > 0) text = `${text} ${say(texts, 'drunkHerbalists', 0, { fights: fightsText(extra, content()) })}`;
    // On a Drużyna's trip, and on an exploration simulated as it set out
    // (1581 A: hunts.js, runAtStart), the fights keep the potions it set out
    // with, so what is drunk on the way works from the next exploration
    // (trips.js); one that set out before the news counts it at its claim.
    if (tripCrew(player.activity)) text = `${text} ${say(texts, 'drunkTrip', 0)}`;
    else if (player.activity?.kind === 'hunt' && (await keptOnWay(context.env.DB, player))) text = `${text} ${say(texts, 'drunkWay', 0)}`;
  }
  const result = await takeFromBag(context.env.DB, player, 'potions', taken, 0, also);
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Mikstury zmieniły się w międzyczasie. Spróbuj ponownie.');
  return json({ text, character: characterView(await loadPlayer(context.env.DB, session.userId), now) });
}

// Whether the character's exploration on its way was simulated as it set
// out (1581 A: hunt_runs), so its fights keep the potions it set out with.
const keptOnWay = async (db, player) =>
  Boolean(await db.prepare('SELECT 1 AS found FROM hunt_runs WHERE character_id = ? AND seed = ?').bind(player.row.id, player.activity.seed).first());

export async function discardPotions(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  const result = await takeFromBag(context.env.DB, player, 'potions', potionCount(player, body));
  if (result.meta.changes !== 1) throw new ApiError(409, 'conflict', 'Mikstury zmieniły się w międzyczasie. Spróbuj ponownie.');
  return json({ character: characterView(await loadPlayer(context.env.DB, session.userId), context.now) });
}
