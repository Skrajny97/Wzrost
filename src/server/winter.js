// Szczodre Gody (1044; the author's 1028, decisions of 17.11.2026 in
// DECISIONS.md; data/winter.json, src/engine/winter.js): the calendar of
// 1–24 December, one reward a day for coming into the game, each character
// its own (as the series of days, streak.js), a day missed lost; the 24th
// gives the winter set, cosmetics of the event that the Sklep Systemu does
// not sell. Where WINTER is "test" (the test version, features.js) every
// day plays as a day of the calendar, so it can be tried before December.

import {
  campDecorationBlock,
  campDecorationBought,
  campDecorationSwitched,
  campDecorations,
  professionOpen,
  professionState,
  questPeriod,
  cosmeticsOf,
  looksOld,
  winterBoughtState,
  winterCalendar,
  winterCampPeriod,
  winterDecorationsOwned,
  winterFull,
  winterLookEarned,
  winterLookShown,
  winterLookSwitched,
  winterQuestList,
  winterQuestsGain,
  winterQuestsTaken,
  winterRefund,
  winterRefundAnswer,
  winterRefundQuestion,
  winterReward,
  winterSale,
  winterSaleBlock,
  winterTaken,
  winterTakenState,
  winterToday,
} from '../engine/index.js';
import { atomically, characterChanged, sameVersion } from './atomic.js';
import { characterView, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { campBoardOn, winterTestOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { limitedGood } from './limited-goods.js';
import { foreign } from './market.js';
import { addTo } from './professions.js';
import { scrollAdds, scrollById } from './scroll-goods.js';

const winter = () => content().winter;
const words = () => winter().texts;

// Today's place in the calendar at `now` (Polish time), or null outside it.
export const winterNow = (now) => winterToday(questPeriod('daily', now, content()).key, winter().calendar, winterTestOn());

// The character's stored calendar (characters.winter).
const storedOf = (row) => {
  try {
    return JSON.parse(row.winter ?? 'null');
  } catch {
    return null;
  }
};

// A day of the calendar as the window shows it: its rewards with the names
// of the potion, the scroll, the decoration and the winter set's cosmetics.
function dayView(day) {
  const potion = day.potion ? { ...day.potion, name: content().potionsById[day.potion.id]?.name ?? day.potion.id } : null;
  const scroll = day.scroll ? { id: day.scroll, name: scrollById(day.scroll)?.name ?? day.scroll } : null;
  const decoration = day.decoration ? { id: day.decoration, name: winter().decorations[day.decoration]?.name ?? day.decoration, art: winter().decorations[day.decoration]?.art ?? null } : null;
  const cosmetics = day.cosmetics.map((id) => ({ id, name: content().cosmeticsById[id]?.name ?? id }));
  return { ...day, potion, scroll, decoration, cosmetics };
}

// The cosmetics the character owns (characters.cosmetics).
const ownedOf = (row) => cosmeticsOf(JSON.parse(row.cosmetics ?? '{}'), content()).owned;

// A piece of the winter set with its name and kind, for its card.
const named = (piece) => ({ ...piece, name: content().cosmeticsById[piece.id]?.name ?? piece.id, kind: content().cosmeticsById[piece.id]?.kind ?? null });

// The day's discount on a piece of the set, as the Sklep Systemu sells it
// (limited-goods.js, discounts.js), or nothing: one price in both places.
function loweredNow(id, now) {
  const { was, price, percent, lowest } = limitedGood(id, now) ?? {};
  return was ? { price, was, percent, lowest } : {};
}

// The calendar of the character's row at `now`, or null outside it, with
// the winter set's sale (its pieces, prices and those owned, names too).
function viewOf(row, now) {
  const today = winterNow(now);
  if (!today) return null;
  const calendar = winterCalendar(storedOf(row), today, row.level, content());
  const owned = ownedOf(row);
  const sale = winterSale(today, owned, content());
  // What comes back with the set for its pieces bought before, while the
  // character still has all the windows and has not taken the last one.
  const set = calendar.days.find((day) => day.cosmetics.length > 0 && !day.setLost && day.state !== 'taken')?.cosmetics ?? [];
  return {
    ...calendar,
    refund: winterRefund(storedOf(row), today, set, owned, content()).points,
    days: calendar.days.map(dayView),
    sale: { ...sale, items: sale.items.map((item) => named({ ...item, ...loweredNow(item.id, now) })) },
    systemPoints: row.system_points,
  };
}

// The character's calendar once the piece `id` of the winter set is bought
// for `price`, as JSON for its row (winterBoughtState; also for the Sklep
// Systemu, cosmetics.js); null for any other cosmetic, and outside the
// calendar's days.
export function winterBought(row, id, price, now) {
  const today = winterNow(now);
  return today && Object.hasOwn(winter().calendar.sale.prices, id) ? JSON.stringify(winterBoughtState(storedOf(row), today.period, id, price)) : null;
}

// What the character is asked about the winter set bought before its last
// window gave it for nothing (3441 A; winterRefundQuestion in the engine),
// after the calendar's days too, or null.
function refundQuestionOf(row) {
  const question = winterRefundQuestion(storedOf(row), content());
  return question && { items: question.items.map(named), back: question.back.map(named) };
}

// GET /api/winter: the calendar for its window (winter-calendar.js), null
// outside its days, and the question of the winter set bought before, null
// for almost everyone.
export async function getWinter(context) {
  const { player } = await requirePlayer(context);
  return json({ winter: viewOf(player.row, context.now), refundQuestion: refundQuestionOf(player.row) });
}

// POST /api/winter/refund { ids }: the answer to that question, once and for
// good: the pieces ticked as bought before, none of them too, whose whole
// price comes back in Punkty Systemu. What was ticked stays with the
// character. In one statement that holds only while the character is as read,
// so two taps at once give the points once.
export async function answerWinterRefund(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const row = player.row;
  const { ids } = await readJson(context.request);
  const stored = storedOf(row);
  if (!winterRefundQuestion(stored, content())) throw new ApiError(409, 'refund_closed', words().refundClosed);
  const answer = winterRefundAnswer(stored, ids, content());
  if (!answer) throw new ApiError(400, 'refund_unknown', words().refundUnknown);
  const { meta } = await db
    .prepare('UPDATE characters SET system_points = system_points + ?, winter = ?, version = version + 1 WHERE id = ? AND version = ?')
    .bind(answer.points, JSON.stringify(answer.state), row.id, row.version)
    .run();
  if (meta.changes !== 1) throw characterChanged();
  return json({ refund: answer.points, character: characterView(await loadPlayer(db, session.userId), context.now) });
}

// POST /api/winter: today's reward of the character played, once. The
// potions go into the bag (and count as got from others, so not as the
// character's own discovery in the Encyklopedia), all of them, as they take
// none of its places since 15.12.2026 (#337). The scroll goes to its column, the
// winter set among the cosmetics owned. In one statement that holds only
// while the character is as read, so two tabs at once take it once.
export async function takeWinter(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const row = player.row;
  const today = winterNow(context.now);
  if (!today) throw new ApiError(409, 'winter_closed', words().closed);
  const stored = storedOf(row);
  if (winterTaken(stored, today.period).includes(today.day)) throw new ApiError(409, 'winter_taken', words().alreadyTaken);
  const { days, first } = winter().calendar;
  const reward = winterReward(days[today.day - first], row.level, content());
  // The winter set only for all the windows taken (the author, 18.11.2026).
  if (!winterFull(stored, today, content())) reward.cosmetics = [];
  // Its pieces bought before come back in Punkty Systemu (the author,
  // 24.12.2026); kept in the calendar, none too, as `refunded`.
  const refund = winterRefund(stored, today, reward.cosmetics, ownedOf(row), content());
  const next = { ...winterTakenState(stored, today, content()), ...(reward.cosmetics.length > 0 && { refunded: { period: today.period, points: refund.points } }) };

  const potions = addTo('potions', reward.potion ? { [reward.potion.id]: reward.potion.count } : {});
  const others = reward.potion ? foreign({ potion: { [reward.potion.id]: reward.potion.count } }) : null;
  const scrolls = scrollAdds(reward.scroll ? { [reward.scroll]: 1 } : {});
  // The winter set among the cosmetics owned, the rest of them as they are.
  const cosmetics = JSON.parse(row.cosmetics ?? '{}');
  const set = reward.cosmetics.length > 0 ? JSON.stringify({ ...cosmetics, owned: [...new Set([...(Array.isArray(cosmetics.owned) ? cosmetics.owned : []), ...reward.cosmetics])] }) : null;
  const { meta } = await db
    .prepare(
      `UPDATE characters SET gold = gold + ?, time_points = time_points + ?, system_points = system_points + ?, card_packs = card_packs + ?${potions.sql}${scrolls.sql}${
        others ? `, foreign_stacks = ${others.sql}` : ''
      }${set ? ', cosmetics = ?' : ''}, winter = ?, version = version + 1
       WHERE id = ? AND version = ?`,
    )
    .bind(
      reward.gold,
      reward.timePoints,
      reward.systemPoints + refund.points,
      reward.packs,
      ...potions.binds,
      ...scrolls.binds,
      ...(others ? others.binds : []),
      ...(set ? [set] : []),
      JSON.stringify(next),
      row.id,
      row.version,
    )
    .run();
  if (meta.changes !== 1) throw new ApiError(409, 'winter_changed', words().changed);
  const fresh = await loadPlayer(db, session.userId);
  const day = viewOf(fresh.row, context.now)?.days.find((one) => one.day === today.day) ?? null;
  return json({ winter: viewOf(fresh.row, context.now), reward: day && { ...day, refund: refund.points }, character: characterView(fresh, context.now) });
}

// POST /api/winter/buy { id }: a piece of the winter set bought for Punkty
// Systemu in the calendar's window, from its sale's day to its last (the
// author, 18.11.2026): among the cosmetics owned, the points paid, in one
// statement that holds only while the character is as read and has the
// points (the paid ones spent last, as the Sklep Systemu spends them). The
// price paid stays in the calendar (winterBought), as in the Sklep Systemu.
export async function buyWinterSet(context) {
  const { session, player } = await requirePlayer(context);
  const db = context.env.DB;
  const row = player.row;
  const body = await readJson(context.request);
  const owned = ownedOf(row);
  const good = typeof body.id === 'string' ? limitedGood(body.id, context.now) : null;
  const block = winterSaleBlock(winterNow(context.now), body.id, owned, row.system_points, content(), good?.price);
  if (block) {
    const texts = words();
    const say = { sale_closed: texts.saleClosed, sale_unknown: texts.saleUnknown, sale_owned: texts.saleOwned, sale_points: texts.salePoints.replace('{price}', String(block.price)) };
    throw new ApiError(block.code === 'sale_unknown' ? 400 : 409, block.code, say[block.code]);
  }
  const price = good?.price ?? winter().calendar.sale.prices[body.id];
  const stored = JSON.parse(row.cosmetics ?? '{}');
  const next = JSON.stringify({ ...stored, owned: [...new Set([...(Array.isArray(stored.owned) ? stored.owned : []), body.id])] });
  const { meta } = await db
    .prepare(
      `UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), cosmetics = ?, winter = ?, version = version + 1
       WHERE id = ? AND version = ? AND system_points >= ?`,
    )
    .bind(price, price, next, winterBought(row, body.id, price, context.now), row.id, row.version, price)
    .run();
  if (meta.changes !== 1) throw characterChanged();
  const fresh = await loadPlayer(db, session.userId);
  const name = content().cosmeticsById[body.id]?.name ?? body.id;
  return json({ winter: viewOf(fresh.row, context.now), text: words().bought.replace('{name}', name), character: characterView(fresh, context.now) });
}

// The camp's looks in the character's view (1044.3; engine/winter.js):
// `winterCamp`, true while the winter camp stands (all of December; on test
// every day), for what goes with the season (its music, the Sklep
// Systemu's winter goods), else null; `winterLook`, whether the game shows
// its winter look (the Obóz, the Warownia and the Osada under snow, the
// lights by the campfire, the falling snow): in December, and outside it
// for a character that earned the look and switched it on;
// `winterLookSwitch`, its switch in the Ustawienia ({ on }), null until
// earned; `campDecorations`, the camp's decorations owned for good, each
// with its name, picture, calendar day and whether it stands on the board
// („Ozdoby Obozu”).
export function campLooksView(row, now) {
  const key = questPeriod('daily', now, content()).key;
  const period = winterCampPeriod(key, winter().camp, winterTestOn());
  const stored = storedOf(row);
  const earned = winterLookEarned(stored, content());
  return {
    winterCamp: period ? true : null,
    winterLook: winterLookShown(stored, period, content()),
    winterLookSwitch: earned ? { on: stored?.lookOn === true } : null,
    campDecorations: campDecorations(stored, content(), eachItsPlace(row)).map((one) => {
      const decoration = winter().decorations[one.id];
      // A decoration from outside the calendar (the Wigilia's sleigh) says where it came from.
      return { ...one, name: decoration.name, art: decoration.art, gender: decoration.gender, ...(decoration.from ? { from: decoration.from } : {}) };
    }),
    // The look of the whole camp worn (#292; data/cosmetics.json, kind
    // campStyle): its `look` for the board (camp-art.js), null for the
    // camp's own.
    campStyle: campStyleOf(row),
  };
}

// Saves the character's stored calendar `next` (characters.winter) on the
// row as it was read (its version), and gives the character as it is now.
async function saveStored(context, session, row, next) {
  const db = context.env.DB;
  const { meta } = await db.prepare('UPDATE characters SET winter = ?, version = version + 1 WHERE id = ? AND version = ?').bind(JSON.stringify(next), row.id, row.version).run();
  if (meta.changes !== 1) throw characterChanged();
  return characterView(await loadPlayer(db, session.userId), context.now);
}

// POST /api/camp/decorations { id, on }: a decoration of the camp the
// character owns turned on, to stand on the board, or off, out of sight
// („Ozdoby Obozu”; the author, 1.12.2026: „osobny moduł rozwijany z opcją
// włączania konkretnych ozdób i wyłączania jak ktoś je zdobędzie”).
export async function switchCampDecoration(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  if (typeof body.on !== 'boolean') throw new ApiError(400, 'invalid_switch', 'Wybierz: włączony albo wyłączony.');
  const stored = storedOf(player.row);
  if (!winterDecorationsOwned(stored, content()).includes(body.id)) throw new ApiError(404, 'no_decoration', words().decorNone);
  const character = await saveStored(context, session, player.row, campDecorationSwitched(stored, body.id, body.on, content(), eachItsPlace(player.row)));
  return json({ character });
}

// The look of the whole camp the character wears (cosmetics.js, kind
// campStyle): its `look` (the board's code in camp-art.js), or null.
function campStyleOf(row) {
  const { campStyle } = cosmeticsOf(JSON.parse(row.cosmetics ?? '{}'), content());
  return campStyle ? (content().cosmeticsById[campStyle]?.look ?? null) : null;
}

// Whether each of the camp's decorations has a place of its own, as on the new board
// (CAMP_BOARD): not for a character that wears „Stary Obóz” or „Stary obóz przyszłości”
// (src/client/old-boards.js), whose old board has one decoration in a place at a time.
const eachItsPlace = (row) => campBoardOn() && !looksOld(campStyleOf(row));

// POST /api/camp/decorations/buy { id }: a decoration of the camp for its
// Punkty Systemu (#292; the author, 12.12.2026: „Będą one tanie po 50-100
// Punktów Systemu i działały będą tak jak wszystkie ozdoby do tej pory”),
// owned for good and standing in its place at once, the others of its place
// turned off. The points go only from the row as it was read, those won in
// the game first (as the Sklep Systemu's, cosmetics.js): a second tap, or a
// change in between, finds the version moved and changes nothing.
export async function buyCampDecoration(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  const body = await readJson(context.request);
  const stored = storedOf(row);
  const block = campDecorationBlock(stored, body.id, row.system_points, content());
  if (block) throw new ApiError(block.code === 'not_enough_points' || block.code === 'owned' ? 409 : 404, block.code, block.message);
  const decoration = winter().decorations[body.id];
  const db = context.env.DB;
  const { meta } = await db
    .prepare(
      `UPDATE characters SET system_points = system_points - ?, system_points_paid = MAX(0, MIN(system_points_paid, system_points - ?)), winter = ?, version = version + 1
       WHERE id = ? AND version = ? AND system_points >= ?`,
    )
    .bind(decoration.price, decoration.price, JSON.stringify(campDecorationBought(stored, body.id, content(), eachItsPlace(row))), row.id, row.version, decoration.price)
    .run();
  if (meta.changes !== 1) throw characterChanged();
  const character = characterView(await loadPlayer(db, session.userId), context.now);
  return json({ bought: { id: body.id, name: decoration.name, price: decoration.price }, character });
}

// POST /api/winter/look { on }: „Zimowy wygląd” in the Ustawienia, for a
// character that took all the windows of a calendar (the author,
// 1.12.2026): the winter look of the game outside December, the look only.
export async function switchWinterLook(context) {
  const { session, player } = await requirePlayer(context);
  const body = await readJson(context.request);
  if (typeof body.on !== 'boolean') throw new ApiError(400, 'invalid_switch', 'Wybierz: włączony albo wyłączony.');
  const stored = storedOf(player.row);
  if (!winterLookEarned(stored, content())) throw new ApiError(403, 'look_locked', words().lookLocked);
  const character = await saveStored(context, session, player.row, winterLookSwitched(stored, body.on));
  return json({ character });
}

// The winter quests (1044.4; engine/winter.js): the day's key on their days
// (data/winter.json; on test every day), else null. In 2026 they end on the
// 27th of December, a few days before the winter camp does.
export function winterQuestsKey(now) {
  const key = questPeriod('daily', now, content()).key;
  return winterCampPeriod(key, winter().quests.days, winterTestOn()) ? key : null;
}

// Whether the winter's goods of the Sklep Systemu are on sale: as long as
// the winter camp stands, all of December, as the shop says (limited-goods.js).
export const winterSeason = (now) => winterCampPeriod(questPeriod('daily', now, content()).key, winter().camp, winterTestOn()) !== null;

// What closes the quests for the character: Rybołówstwo and Gotowanie open
// (their character level).
function winterFacts(row) {
  const professions = JSON.parse(row.professions ?? '{}');
  const fishing = content().professionsById.fishing;
  const cooking = content().professionsById.cooking;
  const fishingLevel = professionState(professions, 'fishing').level;
  return {
    fishingOpen: Boolean(fishing) && professionOpen(fishing, row.level, content()),
    cookingOpen: Boolean(cooking) && professionOpen(cooking, row.level, content()),
    fishingLevel,
    cookingLevel: professionState(professions, 'cooking').level,
  };
}

// The winter quests as a period of the narrator's quests for the page
// (quests.js on the page draws them in a tab of their own), or null outside
// the winter camp's days.
export function winterQuestsPeriod(row, now) {
  const key = winterQuestsKey(now);
  if (!key) return null;
  const facts = winterFacts(row);
  const { quests, chest } = winterQuestList(storedOf(row), key, facts, row.level, content());
  const texts = words();
  const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (name in vars ? String(vars[name]) : whole));
  const unlock = (id) => content().professionsById[id]?.unlockLevel ?? content().unlocksById.professions.level;
  return {
    name: texts.questsTab,
    // Whether the calendar still runs: after Christmas Eve the narrator says
    // no more of the days to it (narrator.js).
    calendar: winterNow(now) !== null,
    fixed: true,
    endsAt: questPeriod('daily', now, content()).endsAt,
    note: texts.questsNote,
    quests: quests.map((quest, index) => ({
      index,
      id: quest.id,
      kind: `winter-${quest.kind}`,
      text: quest.kind === 'explore' ? fill(texts.questFir, { count: quest.count }) : quest.kind === 'fish' ? texts.questFish : texts.questDish,
      hint: quest.kind === 'explore' ? fill(texts.questFirHint, { minutes: quest.minutesPerPiece }) : null,
      closed: quest.closed ? fill(texts.questLocked, { level: unlock(quest.kind === 'fish' ? 'fishing' : 'cooking') }) : null,
      count: quest.count,
      progress: quest.progress,
      done: quest.done,
      claimed: quest.claimed,
      reward: { kind: 'gold', amount: quest.gold },
      rewards: [{ kind: 'gold', amount: quest.gold }, { kind: 'timePoints', amount: quest.timePoints }],
    })),
    chest: { ready: chest.ready, opened: chest.opened, packs: chest.packs, text: texts.questsChest },
  };
}

// The part of an UPDATE of the characters row that adds the winter quests'
// gains (minutes of exploring, fish, dishes) at `now`: none outside the
// winter camp's days. Computed from the row as read: the UPDATE it goes
// into must hold only while the character is as read.
export function winterGainSql(row, now, { minutes = 0, fish = {}, dishes = 0 }) {
  const key = winterQuestsKey(now);
  if (!key) return { sql: '', binds: [] };
  // Every fish counts (#309; up to 0.7.36 only a carp from the carp's level).
  const fishCount = Object.values(fish).reduce((sum, count) => sum + count, 0);
  if (minutes <= 0 && fishCount <= 0 && dishes <= 0) return { sql: '', binds: [] };
  return { sql: ', winter = ?', binds: [JSON.stringify(winterQuestsGain(storedOf(row), key, { minutes: Math.max(0, minutes), fish: fishCount, dishes }))] };
}

// A winter quest's reward (its gold and Punkty Czasu), or the chest's packs,
// once; in one statement that holds only while the character is as read.
async function takeWinterQuests(context, { session, player }, pick) {
  const row = player.row;
  const db = context.env.DB;
  const key = winterQuestsKey(context.now);
  if (!key) throw new ApiError(404, 'no_quest', 'Nie ma takiego zadania.');
  const view = winterQuestList(storedOf(row), key, winterFacts(row), row.level, content());
  const quests = pick.chest ? [] : view.quests.filter((quest) => (pick.all ? quest.done && !quest.claimed : quest.id === pick.id));
  if (pick.chest) {
    if (view.chest.opened) throw new ApiError(409, 'opened', 'Ta skrzynia jest już otwarta.');
    if (!view.chest.ready) throw new ApiError(409, 'not_ready', 'Skrzynia otworzy się po wszystkich zadaniach.');
  } else {
    if (quests.length === 0 && !pick.all) throw new ApiError(404, 'no_quest', 'Nie ma takiego zadania.');
    if (!pick.all && quests[0].claimed) throw new ApiError(409, 'claimed', 'Ta nagroda jest już odebrana.');
    if (!pick.all && !quests[0].done) throw new ApiError(409, 'not_done', 'To zadanie nie jest jeszcze wykonane.');
    if (quests.length === 0) throw new ApiError(409, 'not_done', 'Żadne zadanie nie czeka na odebranie.');
  }
  const gold = quests.reduce((sum, quest) => sum + quest.gold, 0);
  const timePoints = quests.reduce((sum, quest) => sum + quest.timePoints, 0);
  const packs = pick.chest ? view.chest.packs : 0;
  const stored = quests.reduce((next, quest) => winterQuestsTaken(next, key, { quest: quest.id }), pick.chest ? winterQuestsTaken(storedOf(row), key, { chest: true }) : storedOf(row));
  const [, result] = await atomically(db, [
    sameVersion(db, row),
    db
      .prepare('UPDATE characters SET gold = gold + ?, time_points = time_points + ?, card_packs = card_packs + ?, winter = ?, version = version + 1 WHERE id = ? AND version = ?')
      .bind(gold, timePoints, packs, JSON.stringify(stored), row.id, row.version),
  ]);
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  const rewards = [...(gold > 0 ? [{ kind: 'gold', amount: gold }] : []), ...(timePoints > 0 ? [{ kind: 'timePoints', amount: timePoints }] : [])];
  return { rewards, packs, character: characterView(await loadPlayer(db, session.userId), context.now) };
}

// The narrator's quests' routes call these for the period "winter"
// (quests.js): a quest's reward by its index, all those done, the chest.
export async function claimWinterQuest(context, index, signed) {
  const key = winterQuestsKey(context.now);
  const { row } = signed.player;
  const quest = key && Number.isInteger(index) ? winterQuestList(storedOf(row), key, winterFacts(row), row.level, content()).quests[index] : undefined;
  if (!quest) throw new ApiError(404, 'no_quest', 'Nie ma takiego zadania.');
  const { rewards, character } = await takeWinterQuests(context, signed, { id: quest.id });
  return json({ reward: rewards[0] ?? null, rewards, character });
}
export async function claimAllWinterQuests(context, signed) {
  const { rewards, character } = await takeWinterQuests(context, signed, { all: true });
  return json({ rewards, character });
}
export async function openWinterChest(context, signed) {
  const { packs, character } = await takeWinterQuests(context, signed, { chest: true });
  return json({ chest: { packs }, character });
}
