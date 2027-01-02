// The Salon Gier in the Osada (answers 523–526; the rules are in the
// engine's casino.js and bandit.js): Szczęsny's Loteria, Koło Fortuny and
// Jednoręki bandyta (#350).
//
// The Loteria's tickets wait in their own table, one a character a day, each
// with its multiplier (×1, ×10 or ×100, 1453 A), and the minute's cron draws
// each day gone by once (drawLotteries): the winner gets the pot times its
// ticket's multiplier, the draw is written down, and the Globalny gets the
// System's message about it. The character's Wheel of the day (the basis
// its one pool is drawn from and the prizes won) is kept in its Osada
// (`casino` in characters.settlement), from the first time the character
// looks at the Salon that day; the pool is drawn from it again when asked,
// so what the character puts on or how it grows changes nothing of it till
// midnight. A spin and a prize taken for horseshoes name the day of the pool
// they saw: one from yesterday's page is refused, and the page asks for the
// new pool. Every purchase and spin is one batch whose first statement fails
// it unless the character is still as read, so two taps never pay twice nor
// win twice.

import {
  banditBlock,
  banditHitChance,
  banditReturn,
  banditStakes,
  banditSymbols,
  brotherhoodPerk,
  campLevels,
  casinoDay,
  dayStakes,
  forShoes,
  gearKey,
  gendered,
  itemName,
  itemView,
  lotteryPot,
  lotteryPrice,
  lotteryPrize,
  lotteryWinner,
  prizeWorth,
  prizesLeft,
  shoesBlock,
  shoesNeeded,
  spinBandit,
  spinBlock,
  spinWheel,
  tanneryPremium,
  ticketBlock,
  weakestPlaces,
  wheelDay,
  wheelOdds,
  wheelPool,
  wheelSpun,
  wheelTaken,
} from '../engine/index.js';
import { assertion, atomically, raced } from './atomic.js';
import { bagCapacityOf, bagPlaces, characterView, coreOf, engineCharacter, equippedItems, itemMarks, itemPowers, loadPlayer, requirePlayer } from './characters.js';
import { content } from './content.js';
import { perksBy } from './fresh-start.js';
import { toHex } from './encoding.js';
import { cardsOn } from './features.js';
import { ApiError, json, readJson } from './http.js';
import { numberText, runInLanguage } from './i18n.js';
import { tagAndCrest, tagAndCrestSql } from './tag-and-crest.js';
import { counted, foreign, goodsView } from './market.js';
import { requireParlour } from './parlour.js';
import { parlourAnswer, parlourClosed } from './platform.js';
import { withRelation } from './relations.js';
import { requireOpen, settlementOf } from './settlement.js';
import { sellBonusAt } from './perks.js';

const tuning = () => content().settlement.casino;
const changed = () => new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
const newSeed = () => toHex(crypto.getRandomValues(new Uint8Array(16)));
const goldText = (gold) => numberText(gold);

// The words of a draw, in the chat and in the Salon: "Loterię wygrała
// Dobromira: 650 zł." (the author: „Loterię wygrał X: 650 zł”), and for a
// ticket above ×1 with its multiplier, "Loterię wygrała Dobromira: 11 000 zł
// losem ×10." (1453 A). The gold is the pot times the ticket's multiplier.
const announcement = ({ name, appearance, pot, multiplier = 1 }) => {
  const { texts } = tuning();
  return gendered(multiplier > 1 ? texts.announceMultiplied : texts.announce, appearance)
    .replaceAll('{name}', name)
    .replaceAll('{gold}', goldText(lotteryPrize(pot, multiplier)))
    .replaceAll('{multiplier}', goldText(multiplier));
};

// The character's own prices, which set what a prize is worth to it: the
// camp's Skup złomu, and the Garbarnia's premium at its relation with the
// tanner.
function bonusesOf(player, stored, now) {
  const { tannery } = content().settlement;
  return {
    sellBonus: sellBonusAt(campLevels(player.buildings, now, content())),
    tanneryPremium: tannery ? tanneryPremium(stored.relations[tannery.resident] ?? 0, content()) + brotherhoodPerk('tanneryPremium', perksBy(stored), content()) : 0,
  };
}

// The character's own seed of the Wheel's pools.
const seedOf = (row) => `${row.id}:casino`;

// The character's Wheel of the day: the one kept in its Osada, or a new one
// from the character as it is now, with the places where it wears its
// weakest items and whether its Rdzeń is open.
function wheelOf(player, stored, now) {
  const { level, classLevel } = engineCharacter(player.row);
  // The Wheel's item is of the character's own gear (gear.js, 988).
  const classId = gearKey(player.row.class_id, player.row.evolution, content());
  const places = weakestPlaces(equippedItems(player), { classId, classLevel }, content());
  return wheelDay(stored.casino, { level, classId, classLevel, ...bonusesOf(player, stored, now), places, core: coreOf(player.row).open }, now, content());
}

// Whether the Osada keeps this very Wheel of the day already.
const keptAs = (stored, wheel) => stored.casino?.day === wheel.day && Boolean(stored.casino.basis?.places);

// The character with its Wheel of the day, a new one kept in the Osada at
// once, as the Tablica's board is (settlement.js), only over the Osada as
// read: where another request has written there meanwhile, all is read
// again, so the pool a page shows is always the one kept.
async function wheelKept(db, userId, player, now) {
  let current = player;
  for (let tries = 0; tries < 3; tries += 1) {
    const stored = settlementOf(current.row);
    const wheel = wheelOf(current, stored, now);
    if (keptAs(stored, wheel)) return { player: current, stored, wheel };
    const settlement = JSON.stringify({ ...stored, casino: wheel });
    const { meta } = await db.prepare('UPDATE characters SET settlement = ? WHERE id = ? AND settlement IS ?').bind(settlement, current.row.id, current.row.settlement ?? null).run();
    if (meta.changes > 0) return { player: { ...current, row: { ...current.row, settlement } }, stored: { ...stored, casino: wheel }, wheel };
    current = await loadPlayer(db, userId);
  }
  throw changed();
}

// The stake asked for when it is one of the day's, or else the lowest.
function stakeOf(wheel, asked) {
  const stakes = dayStakes(wheel, content());
  return stakes.includes(asked) ? asked : stakes[0];
}

// The bag's free places, for an item of the pool.
const bagFree = (player, now) => Math.max(0, bagCapacityOf(player, now) - bagPlaces(player));

// A prize as the Salon shows it, with its tier: an item with its card (its
// price at the character's scrapper), materials, a potion and a dish as the
// Targowisko shows a stack, Punkty Czasu and Odłamki Rdzenia with the Salon's
// own words on them, or the camp's resources; `worth` is what it is worth to
// the character (prizeWorth), and `onlyWon` marks a mythic item, which no
// horseshoes buy.
function prizeView(prize, won, bonuses) {
  const head = { tier: prize.tier, won, worth: Math.floor(prizeWorth(prize, bonuses, content())) };
  if (prize.kind === 'item') {
    const { item } = prize;
    return {
      kind: 'item',
      ...head,
      name: itemName(item, content()),
      // The thing itself, without the creatures its affixes are named after.
      plain: content().basesById[item.base].name,
      rarity: item.rarity,
      level: item.level,
      item: itemView(item, content(), { sellBonus: bonuses.sellBonus }),
      ...(!forShoes(prize, content()) && { onlyWon: true }),
    };
  }
  const { kind, key, count } = prize;
  if (kind === 'resource') return { kind, ...head, key, count, name: content().resourcesById[key].name };
  if (kind === 'time' || kind === 'shards') {
    const { texts } = tuning();
    return { kind, ...head, key, count, name: texts[`${kind}Name`], description: texts[`${kind}About`] };
  }
  const goods = goodsView(kind === 'dish' ? 'pantry' : kind, key, count);
  // The innkeeper Zbylut buys a dish, the scrapper the rest, with the Skup.
  return { ...goods, ...head, ...(kind !== 'dish' && { scrap: goods.scrap * (1 + bonuses.sellBonus) }) };
}

// What a prize adds to the character's row: the columns to set, and their
// binds. Materials, potions and dishes as bought ones, which the
// Encyklopedia leaves out. An item goes to the bag instead (prizeStatements).
function prizeSets(prize) {
  if (!prize || prize.kind === 'item') return { sets: [], binds: [] };
  const { kind, key, count } = prize;
  if (kind === 'resource') return { sets: ['resources = json_set(resources, ?, COALESCE(json_extract(resources, ?), 0) + ?)'], binds: [`$.${key}`, `$.${key}`, count] };
  if (kind === 'time') return { sets: ['time_points = time_points + ?'], binds: [count] };
  if (kind === 'shards') return { sets: ["core = json_set(COALESCE(core, '{}'), '$.shards', COALESCE(json_extract(COALESCE(core, '{}'), '$.shards'), 0) + ?)"], binds: [count] };
  const [column, as] = { material: ['materials', 'material'], potion: ['potions', 'potion'], dish: ['pantry', 'pantry'] }[kind];
  const own = counted(column, { [key]: count });
  const others = foreign({ [as]: { [key]: count } });
  return { sets: [`${column} = ${own.sql}`, `foreign_stacks = ${others.sql}`], binds: [...own.binds, ...others.binds] };
}

// The statements that give the character a prize (or none) for `cost` gold
// and keep its Osada as `next`, while it is as read.
function prizeStatements(db, row, { prize = null, cost = 0, next }, now) {
  const { sets, binds } = prizeSets(prize);
  return [
    assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT gold FROM characters WHERE id = ?) >= ?', [row.id, row.version, row.id, cost]),
    db.prepare(`UPDATE characters SET ${['gold = gold - ?', ...sets, 'settlement = ?', 'version = version + 1'].join(', ')} WHERE id = ?`).bind(cost, ...binds, JSON.stringify(next), row.id),
    // As one from the Wymiana: the Encyklopedia leaves it out.
    ...(prize?.kind === 'item' ? [db.prepare('INSERT INTO items (character_id, slot, data, created_at) VALUES (?, NULL, ?, ?)').bind(row.id, JSON.stringify({ ...prize.item, traded: 1 }), now)] : []),
  ];
}

// The page names the day of the pool it shows (`day`): where the Wheel has
// another by now, it asks for it instead of spinning a pool nobody has seen.
// A page from before 0.8.130 names none.
function requireSeen(wheel, body) {
  if (body?.day === wheel.day) return;
  if (body?.day === undefined) throw new ApiError(409, 'old_page', 'Koło Fortuny się zmieniło. Odśwież stronę, a zobaczysz nową pulę.');
  throw new ApiError(409, 'new_day', 'Minęła północ i Koło ma już nową pulę.');
}

// The Loteria for the page: today's tickets and pot, the tickets on sale
// (1453 A), each with its price and what it takes when it wins with today's
// pot, who holds a ticket (the author: "Dodaj do loterii możliwość dla
// gracza, żeby widzieć kto bierze w niej udział"), in the order bought, with
// their guilds' tags and multipliers, whether the character has its ticket
// and which (`myTicket`, with what it takes when it wins; it grows with
// each ticket bought), and the last draw, with the winning ticket's
// multiplier, the prize and the System's words of it. `ticket` stays the
// price of a ticket ×1, and `mine` whether the character has one of any
// multiplier.
async function lotteryView(db, row, now) {
  const day = casinoDay(now, content());
  const yesterday = casinoDay(day.startsAt - 1, content()).key;
  const [holders, last] = await db.batch([
    db
      .prepare(
        `SELECT t.character_id, t.multiplier, c.name, ${tagAndCrestSql('t.character_id')} AS tag_and_crest FROM lottery_tickets t JOIN characters c ON c.id = t.character_id
         WHERE t.day = ? ORDER BY t.created_at, t.character_id`,
      )
      .bind(day.key),
    db.prepare('SELECT * FROM lottery_draws ORDER BY day DESC LIMIT 1'),
  ]);
  const tickets = holders.results.length;
  const pot = lotteryPot(tickets, content());
  const draw = last.results[0] ?? null;
  const own = holders.results.find((holder) => holder.character_id === row.id);
  const { lottery } = tuning();
  return {
    name: lottery.name,
    how: lottery.how,
    ticket: lottery.ticket,
    base: lottery.base,
    tickets,
    pot,
    multipliers: lottery.multipliers.map((multiplier) => ({ multiplier, price: lotteryPrice(multiplier, content()), win: lotteryPrize(pot, multiplier) })),
    players: holders.results.map((holder) => ({ name: holder.name, ...tagAndCrest(holder.tag_and_crest), multiplier: holder.multiplier })),
    mine: Boolean(own),
    myTicket: own ? { multiplier: own.multiplier, win: lotteryPrize(pot, own.multiplier) } : null,
    endsAt: day.endsAt,
    last: draw && {
      day: draw.day,
      yesterday: draw.day === yesterday,
      tickets: draw.tickets,
      pot: draw.pot,
      multiplier: draw.multiplier,
      prize: lotteryPrize(draw.pot, draw.multiplier),
      name: draw.name,
      text: announcement(draw),
      own: draw.character_id === row.id,
    },
  };
}

// The Jednoręki bandyta for the page (bandit.js): the stakes per line at the
// character's level, the numbers of lines, the lines' rows and the reels'
// strips (the page turns them), the pictures with their creatures' names and
// what their lines take, how often a line wins and what it gives back, and
// its rules.
function banditView(row) {
  const tuned = tuning().bandit;
  return {
    name: tuned.name,
    how: tuned.how,
    stakes: banditStakes(row.level, content()),
    lineChoices: tuned.lineChoices,
    lines: tuned.lines,
    reels: tuned.reels,
    symbols: banditSymbols(content()).map(({ monster, pays, wild }) => ({ monster, pays, wild: wild === true, name: content().monstersById[monster]?.name ?? monster })),
    hit: banditHitChance(content()),
    back: banditReturn(content()),
    bigWin: tuned.bigWin,
  };
}

// Words a page open since before 0.8.130 still reads, or it would not draw
// the Salon at all; its spins are refused (requireSeen).
const OLD_WORDS = { wheelAbout: '', wheelPoolAbout: '', wheelFreeAbout: '' };

// In the iPhone app, what the account answered to „Masz skończone 18 lat?”,
// 'ask' until it does (parlour.js): the page asks, and lets it be changed.
const askedHere = () => (parlourAnswer() ? { adult: parlourAnswer() } : {});

// The Salon for the page: its words, the Loteria and the Wheel with the
// day's stakes, the chances at each of them, the stake shown and the day's
// pool, and the Jednoręki bandyta.
async function casinoView(db, player, stored, wheel, stake, now) {
  const bonuses = bonusesOf(player, stored, now);
  const { wheel: tuned, texts } = tuning();
  const pool = wheelPool(wheel, seedOf(player.row), content());
  const left = prizesLeft(pool);
  const stakes = dayStakes(wheel, content());
  // Whether each item still there is better than the one worn in its place.
  const waiting = pool.prizes.filter((prize, index) => prize.kind === 'item' && !pool.won.includes(index));
  const marks = new Map(itemMarks(player, waiting.map((prize) => prize.item)).map((mark, index) => [waiting[index], mark]));
  const shown = (prize, index) => {
    const view = prizeView(prize, pool.won.includes(index), bonuses);
    return marks.has(prize) ? { ...view, item: { ...view.item, ...marks.get(prize) } } : view;
  };
  return {
    texts: { ...OLD_WORDS, ...texts },
    // The games on the screen: the Wheel turning, the ticket into the drum.
    show: tuning().show,
    // Talia Systemu's tab "Karty" (cards.js), where the game has it on.
    cards: cardsOn() && Boolean(content().cards),
    lottery: await lotteryView(db, player.row, now),
    wheel: {
      name: tuned.name,
      day: wheel.day,
      step: tuned.step,
      none: tuned.none,
      tiers: tuned.tiers.map(({ id, name, names, count }) => ({ id, name, names, count })),
      stakes,
      odds: stakes.map((one) => wheelOdds(one, stakes, content())),
      stake,
      endsAt: casinoDay(now, content()).endsAt,
      prizes: pool.prizes.map(shown),
      left: left.length,
      itemLeft: left.some((index) => pool.prizes[index].kind === 'item'),
      bagFree: bagFree(player, now),
      // Today's free spin, at the lowest stake's chances, not used yet.
      free: wheel.free !== true,
      // The horseshoes it has, and how many one prize takes.
      shoes: wheel.shoes ?? 0,
      need: shoesNeeded(content()),
      // From what level on the goods and the materials lie in the pool, for
      // „Jak to działa?”.
      from: { goods: tuned.goods.from, ...Object.fromEntries([...tuned.materials, tuned.shoes.material].map(({ rarity, from }) => [rarity, from])) },
    },
    bandit: banditView(player.row),
    ...askedHere(),
  };
}

// What the Salon answers with: itself, with the Wheel at the stake asked
// for (stakeOf), and the character, as they are now.
async function respond(context, session, asked, extra = {}, player = null) {
  const db = context.env.DB;
  const now = context.now;
  const { player: current, stored, wheel } = await wheelKept(db, session.userId, player ?? (await loadPlayer(db, session.userId)), now);
  return json({ ...extra, casino: await casinoView(db, current, stored, wheel, stakeOf(wheel, asked), now), character: characterView(current, now) });
}

// GET /api/settlement/casino?stake=N: the Salon Gier for the page, with the
// Wheel at the stake N (the lowest when N is not one of the day's).
export async function getCasino(context) {
  const { session, player } = await requirePlayer(context);
  requireOpen(player.row, 'casino');
  // The iPhone app without the Salon's games (parlour.js): the cards only.
  if (parlourClosed()) {
    const casino = { texts: {}, show: null, cards: cardsOn() && Boolean(content().cards), lottery: null, wheel: null, bandit: null, ...askedHere() };
    return json({ casino, character: characterView(player, context.now) });
  }
  return respond(context, session, Number(new URL(context.request.url).searchParams.get('stake')), {}, player);
}

// POST /api/settlement/casino/ticket { stake, multiplier }: today's ticket of
// the Loteria, one a day, ×1, ×10 or ×100 (`multiplier`, one of the data's;
// none is ×1, 1453 A), for its price, the ticket's that many times; the pot
// grows by a ticket ×1's price whatever the multiplier (`stake` is only the
// Wheel's shown, for the answer). The relation with Szczęsny grows with it.
// Also while the character is away, as a mug at the Karczma. Never for a day
// already drawn (a ticket bought as midnight strikes).
export async function buyTicket(context) {
  const { session, player } = await requirePlayer(context);
  requireParlour();
  const { row } = player;
  requireOpen(row, 'casino');
  const body = await readJson(context.request).catch(() => null);
  const asked = body?.stake;
  const multiplier = body?.multiplier ?? 1;
  const db = context.env.DB;
  const day = casinoDay(context.now, content()).key;
  const has = await db.prepare('SELECT 1 AS ok FROM lottery_tickets WHERE day = ? AND character_id = ?').bind(day, row.id).first();
  const block = ticketBlock({ gold: row.gold, has: Boolean(has), multiplier }, content());
  if (block) throw new ApiError(block.code === 'invalid_multiplier' ? 400 : 409, block.code, block.message);
  const price = lotteryPrice(multiplier, content());
  const { resident, relationGain } = tuning();
  const stored = settlementOf(row);
  const next = withRelation(row, stored, { [resident]: relationGain }, context.now);
  await atomically(
    db,
    [
      assertion(
        db,
        `(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT gold FROM characters WHERE id = ?) >= ?
         AND NOT EXISTS (SELECT 1 FROM lottery_tickets WHERE day = ? AND character_id = ?) AND NOT EXISTS (SELECT 1 FROM lottery_draws WHERE day = ?)`,
        [row.id, row.version, row.id, price, day, row.id, day],
      ),
      db.prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ?').bind(price, JSON.stringify(next), row.id),
      db.prepare('INSERT INTO lottery_tickets (day, character_id, created_at, multiplier) VALUES (?, ?, ?, ?)').bind(day, row.id, context.now, multiplier),
    ],
    changed,
  );
  return respond(context, session, asked, { ticket: { day, gold: price, multiplier } });
}

// POST /api/settlement/casino/spin { stake, day } or { free: true, day }: the
// Wheel at one of the day's stakes, at its chances. The stake goes whatever
// comes; a win takes one of the pool's prizes left: an item to the bag,
// bound to the account, or goods to the rest. Once a day the Wheel spins
// free, at the lowest stake's chances (a player via the author, 12.11.2026);
// the day's Wheel keeps that it was used, and one that gave nothing leaves a
// horseshoe. Also while the character is away: the bag stays at hand, as at
// the Targowisko.
export async function spinCasinoWheel(context) {
  const { session, player } = await requirePlayer(context);
  requireParlour();
  const { row } = player;
  requireOpen(row, 'casino');
  const body = await readJson(context.request);
  const now = context.now;
  const stored = settlementOf(row);
  const wheel = wheelOf(player, stored, now);
  requireSeen(wheel, body);
  const stakes = dayStakes(wheel, content());
  const free = body.free === true;
  const stake = free ? stakes[0] : body.stake;
  const pool = wheelPool(wheel, seedOf(row), content());
  const left = prizesLeft(pool);
  const itemLeft = left.some((index) => pool.prizes[index].kind === 'item');
  const block = spinBlock(stake, { gold: row.gold, stakes, left: left.length, itemLeft, bagFree: bagFree(player, now), free, used: wheel.free === true }, content());
  if (block) throw new ApiError(block.code === 'invalid_stake' ? 400 : 409, block.code, block.message);
  // The spin's own seed, which nobody knows before it.
  const result = spinWheel(pool, wheelOdds(stake, stakes, content()), newSeed());
  const prize = result.win ? pool.prizes[result.prize] : null;
  const next = { ...stored, casino: wheelSpun(wheel, result, free) };
  const db = context.env.DB;
  // What the spin costs: nothing when free.
  await atomically(db, prizeStatements(db, row, { prize, cost: free ? 0 : stake, next }, now), changed);
  const spin = { stake, free, win: result.win, tier: result.tier, prize: prize && prizeView(prize, true, bonusesOf(player, stored, now)), shoe: free && !result.win };
  return respond(context, session, free ? body.stake : stake, { spin });
}

// POST /api/settlement/casino/shoes { prize, day, stake }: the prize at that
// place of the day's pool for the character's horseshoes, any but a mythic
// item, also the one only they take (`stake` is only the Wheel's shown, for
// the answer). It leaves the pool as a prize won.
export async function takeForShoes(context) {
  const { session, player } = await requirePlayer(context);
  requireParlour();
  const { row } = player;
  requireOpen(row, 'casino');
  const body = await readJson(context.request);
  const now = context.now;
  const stored = settlementOf(row);
  const wheel = wheelOf(player, stored, now);
  requireSeen(wheel, body);
  const pool = wheelPool(wheel, seedOf(row), content());
  const block = shoesBlock(body.prize, { shoes: wheel.shoes ?? 0, pool, bagFree: bagFree(player, now) }, content());
  if (block) throw new ApiError(block.code === 'invalid_prize' ? 400 : 409, block.code, block.message);
  const prize = pool.prizes[body.prize];
  const next = { ...stored, casino: wheelTaken(wheel, body.prize, content()) };
  const db = context.env.DB;
  await atomically(db, prizeStatements(db, row, { prize, next }, now), changed);
  return respond(context, session, body.stake, { taken: prizeView(prize, true, bonusesOf(player, stored, now)) });
}

// GET /api/settlement/casino/power?prize=N&day=K: in the simplified mode the
// Moc of an item of the day's pool for the character and for each hired
// companion who can put it on now (itemPowers), asked for when its window
// opens.
export async function getPrizePower(context) {
  const { player } = await requirePlayer(context);
  if (parlourClosed()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
  requireOpen(player.row, 'casino');
  const wheel = wheelOf(player, settlementOf(player.row), context.now);
  const asked = new URL(context.request.url).searchParams;
  requireSeen(wheel, { day: asked.get('day') });
  const prize = wheelPool(wheel, seedOf(player.row), content()).prizes[Number(asked.get('prize'))];
  if (prize?.kind !== 'item') throw new ApiError(404, 'invalid_prize', 'Nie ma takiej nagrody w dzisiejszej puli.');
  return json(itemPowers(player, prize.item));
}

// POST /api/settlement/casino/bandit { stake, lines, wheelStake }: the
// Jednoręki bandyta on `lines` lines (1, 3 or 5) at `stake` gold each, one
// of the stakes at the character's level (bandit.js; `wheelStake` is only
// the Wheel's shown, for the answer). The stake on every line goes whatever
// comes, and the winning lines' gold comes in the same batch, so two taps
// never pay twice. Gold only: no item, no relation, no word in the chat.
// Also while the character is away, as the Wheel. The answer has the window
// the reels stopped on, so the page shows those very pictures even when its
// strips are older than the server's (#443: a page open since before 0.7.98
// drew the stops on the 36 places of before and showed three foxes where
// none had won).
export async function spinCasinoBandit(context) {
  const { session, player } = await requirePlayer(context);
  requireParlour();
  const { row } = player;
  requireOpen(row, 'casino');
  const body = await readJson(context.request).catch(() => null);
  const stake = body?.stake;
  const lines = body?.lines;
  const block = banditBlock(stake, lines, { gold: row.gold, stakes: banditStakes(row.level, content()) }, content());
  if (block) throw new ApiError(block.code === 'not_enough_gold' ? 409 : 400, block.code, block.message);
  const total = stake * lines;
  // The spin's own seed, which nobody knows before it.
  const spin = spinBandit(lines, stake, newSeed(), content());
  const db = context.env.DB;
  await atomically(
    db,
    [
      assertion(db, '(SELECT version FROM characters WHERE id = ?) = ? AND (SELECT gold FROM characters WHERE id = ?) >= ?', [row.id, row.version, row.id, total]),
      db.prepare('UPDATE characters SET gold = gold - ? + ?, version = version + 1 WHERE id = ?').bind(total, spin.win, row.id),
    ],
    changed,
  );
  return respond(context, session, body?.wheelStake, { bandit: { stake, lines, total, stops: spin.stops, window: spin.window, wins: spin.wins, win: spin.win } });
}

// The draw of each day gone by with tickets, at the minute's cron, so at
// Polish midnight (src/server/index.js): see drawLottery.
export async function drawLotteries(db, now) {
  const today = casinoDay(now, content()).key;
  const { results } = await db.prepare('SELECT DISTINCT day FROM lottery_tickets WHERE day < ? ORDER BY day').bind(today).all();
  const draws = [];
  for (const { day } of results) {
    const draw = await drawLottery(db, day, now);
    if (draw) draws.push(draw);
  }
  return draws;
}

// One day's draw, written once (524 A): a ticket of the day, from the draw's
// own seed, each as likely, wins the pot times its multiplier (1453 A); the
// draw is written down with that multiplier, the winner gets the gold, the
// Globalny gets the System's message in Polish and the English channel the
// same in English (922 A), and the day's tickets go. All of it or nothing,
// and only while the day is not drawn yet and its tickets are the ones
// counted here; otherwise the next minute tries again.
async function drawLottery(db, day, now) {
  const { results: tickets } = await db
    .prepare('SELECT t.character_id, t.multiplier, c.name, c.appearance FROM lottery_tickets t JOIN characters c ON c.id = t.character_id WHERE t.day = ? ORDER BY t.character_id')
    .bind(day)
    .all();
  if (tickets.length === 0) return null;
  const seed = newSeed();
  const winner = tickets[lotteryWinner(tickets.length, seed)];
  const pot = lotteryPot(tickets.length, content());
  const prize = lotteryPrize(pot, winner.multiplier);
  // Each channel's message in the channel's own language, whatever the
  // language of the minute that draws it.
  const channels = content().chat.channels;
  const said = [{ channel: channels[0].id, language: 'pl' }, ...channels.filter((one) => one.language && one.language !== 'pl').map((one) => ({ channel: one.id, language: one.language }))].map(
    (one) => ({ channel: one.channel, text: runInLanguage(one.language, () => announcement({ ...winner, pot })) }),
  );
  const text = said[0].text;
  try {
    await db.batch([
      assertion(
        db,
        `NOT EXISTS (SELECT 1 FROM lottery_draws WHERE day = ?) AND (SELECT COUNT(*) FROM lottery_tickets WHERE day = ?) = ?
         AND EXISTS (SELECT 1 FROM lottery_tickets WHERE day = ? AND character_id = ? AND multiplier = ?)`,
        [day, day, tickets.length, day, winner.character_id, winner.multiplier],
      ),
      db
        .prepare('INSERT INTO lottery_draws (day, tickets, pot, multiplier, character_id, name, appearance, seed, drawn_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(day, tickets.length, pot, winner.multiplier, winner.character_id, winner.name, winner.appearance, seed, now),
      db.prepare('UPDATE characters SET gold = gold + ? WHERE id = ?').bind(prize, winner.character_id),
      ...said.map(({ channel, text: words }) =>
        db
          .prepare(
            `INSERT INTO chat_messages (channel, user_id, character_id, name, level, class_id, text, created_at, system)
             SELECT ?, user_id, id, name, level, class_id, ?, ?, 1 FROM characters WHERE id = ?`,
          )
          .bind(channel, words, now, winner.character_id),
      ),
      db.prepare('DELETE FROM lottery_tickets WHERE day = ?').bind(day),
    ]);
  } catch (error) {
    if (raced(error)) return null;
    throw error;
  }
  return { day, tickets: tickets.length, pot, multiplier: winner.multiplier, prize, characterId: winner.character_id, text };
}
