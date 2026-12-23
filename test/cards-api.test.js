// Talia Systemu through the API (src/server/cards.js; DECISIONS.md, "Talia
// Systemu: gra karciana w Salonie Gier", 871–877): nothing of it where CARDS
// is off; with the Salon where it is on; Szczęsny's starter deck once; a deck
// of twelve cards of the collection; a training match and a staked one
// played turn by turn on the server, the state never shown, two taps one
// turn; the day's ten staked matches and the gold for the stake; za wygraną
// zgarniesz podwójną stawkę, the tier's reward of the day once a day and its
// card at the first win, a draw's stake back, a surrender lost; the cards
// the creatures of an exploration leave in the report and the collection;
// the saved decks (938), one played with a tap; the strongest deck of the
// collection („Najlepsza możliwa”); the reserve drawn anew once
// a match before the first turn; the cards gone with the character and the
// account; and the cards of the
// sources of 903: a profession's work, a Próba Gildii finished, an attack
// on the Bestia and the creatures beaten in the Labirynt.

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { beforeEach, describe, test } from 'node:test';

import {
  areaLand,
  bestDeck,
  cardHomes,
  cardKind,
  cardRarity,
  cardsUpTo,
  casinoDay,
  createRng,
  dropKind,
  expectedExploration,
  hostTier,
  labyrinthDay,
  labyrinthFoes,
  packCards,
  packEffect,
  newLabyrinth,
  portalArea,
  questPeriod,
  starterDeck,
  tierStake,
  workCardChance,
} from '../src/engine/index.js';
import { makeClimber } from './helpers/climb.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.cards;
// The gold of `minutes` of exploring at a level, as a tier's reward of the day.
const explorationGold = (minutes, level) => Math.max(1, Math.round(expectedExploration(portalArea(level, content), level, minutes, content).gold));

describe('Talia Systemu where CARDS is off', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on' });

  test('nothing of it answers, and the Salon has no tab of cards', async () => {
    const { cookie } = await signUp('BezKart');
    await call('POST', '/api/character', { cookie, body: { name: 'BezKart', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 30, class_level = 30').run();
    for (const [method, path] of [['GET', '/api/cards'], ['POST', '/api/cards/starter'], ['POST', '/api/cards/match'], ['POST', '/api/cards/turn']]) {
      const answer = await call(method, path, { cookie, body: method === 'POST' ? {} : undefined });
      assert.equal(answer.status, 404, path);
    }
    assert.equal((await call('GET', '/api/settlement/casino', { cookie })).data.casino.cards, false);
  });
});

// Every creature's card with `copies` for the character, but those of
// `without`, as they are.
const allCards = (database, id, copies, without = []) =>
  database.batch(
    [...cardHomes(content).keys()]
      .filter((card) => !without.includes(card))
      .map((card) => database.prepare('INSERT INTO cards (character_id, monster_id, copies, created_at) VALUES (?, ?, ?, 1) ON CONFLICT (character_id, monster_id) DO UPDATE SET copies = excluded.copies').bind(id, card, copies)),
  );

describe('Talia Systemu through the API', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', CARDS: 'on' });
  let cookie;
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Karciarz'`).bind(...binds).run();
  const row = async () => (await db()).prepare("SELECT * FROM characters WHERE name = 'Karciarz'").first();
  const tab = async () => (await call('GET', '/api/cards', { cookie })).data.cards;
  const start = (tier, staked) => call('POST', '/api/cards/match', { cookie, body: { tier, staked } });
  const turn = (body) => call('POST', '/api/cards/turn', { cookie, body });
  const running = async () => (await db()).prepare('SELECT * FROM card_matches WHERE result IS NULL').first();
  const state = async () => JSON.parse((await running()).state);
  const setState = async (next) => (await db()).prepare('UPDATE card_matches SET state = ? WHERE result IS NULL').bind(JSON.stringify(next)).run();
  // The view's reserve on the empty lines, from the front.
  const fill = (match) => {
    const lines = match.me.lines.map((card) => card?.key ?? null);
    const hand = match.me.hand.map((card) => card.key);
    for (let line = 0; line < 3; line += 1) if (lines[line] === null && hand.length > 0) lines[line] = hand.shift();
    return { round: match.round, lines };
  };
  // A match left with one card of each side on the front line, the
  // player's with `mine` Życie and the rival's with `theirs`, nothing else.
  const lastCards = async (mine, theirs) => {
    const match = await state();
    for (const [side, life] of [[match.me, mine], [match.foe, theirs]]) {
      const key = side.cards[0].key;
      side.lines = [key, null, null];
      side.hand = [];
      side.deck = [];
      side.out = side.cards.map((card) => card.key).filter((one) => one !== key);
      side.cards[0].life = life;
    }
    match.foe.cards[0].attack = 1;
    match.me.cards[0].attack = Math.max(match.me.cards[0].attack, 1);
    await setState(match);
    return match;
  };

  beforeEach(async () => {
    ({ cookie } = await signUp('karciarz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Karciarz', classId: 'warrior', appearance: 'female' } });
    await set('level = 30, class_level = 30, gold = 100000');
  });

  test('the tab opens with the Salon: Szczęsny\'s offer, his five tiers with their stakes, the rules', async () => {
    await set('level = 19');
    const locked = await call('GET', '/api/cards', { cookie });
    assert.deepEqual([locked.status, locked.data.error.code], [403, 'locked']);
    await set('level = 30');
    assert.equal((await call('GET', '/api/settlement/casino', { cookie })).data.casino.cards, true);
    const view = await tab();
    assert.equal(view.starter, false);
    assert.deepEqual(view.collection, []);
    assert.equal(view.deck, null);
    assert.equal(view.match, null);
    assert.equal(view.tiers.length, 5);
    assert.deepEqual(view.tiers.map((tier) => tier.stake), [1, 2, 3, 4, 5].map((stake) => stake * 100));
    assert.deepEqual(view.tiers.map((tier) => tier.win), [1, 2, 3, 4, 5].map((stake) => stake * 200));
    assert.equal(view.tiers[0].reward, explorationGold(hostTier(1, content).rewardMinutes, 30));
    assert.deepEqual(view.staked, { today: 0, limit: rules.stakes.perDay });
    assert.equal(view.hero.classId, 'warrior');
    assert.equal(view.hero.skill.name, 'Szarża');
    assert.ok(view.texts.rules.length >= 5);
    // No match without the starter deck.
    assert.equal((await start(1, false)).data.error.code, 'no_deck');
  });

  test('Szczęsny\'s starter deck, once: twelve cards, the deck laid', async () => {
    const taken = await call('POST', '/api/cards/starter', { cookie });
    assert.equal(taken.status, 200);
    const view = taken.data.cards;
    assert.equal(view.starter, true);
    assert.equal(view.collection.length, 12);
    assert.deepEqual([...view.deck].sort(), [...starterDeck(content)].sort());
    assert.ok(view.collection.every((card) => card.inDeck && card.level === 1 && card.copies === 1 && card.attack > 0 && card.life > 0));
    const again = await call('POST', '/api/cards/starter', { cookie });
    assert.deepEqual([again.status, again.data.error.code], [409, 'starter_taken']);
    // Two taps at once give it once.
    await (await db()).prepare('DELETE FROM cards').run();
    await set("card_game = '{}'");
    await Promise.all([call('POST', '/api/cards/starter', { cookie }), call('POST', '/api/cards/starter', { cookie })]);
    const copies = await (await db()).prepare('SELECT SUM(copies) AS copies FROM cards').first();
    assert.equal(copies.copies, 12);
  });

  // Like a booster (the author, 15.11.2026): cards of every land, even in
  // the first one (981), dear, and cheaper with the relation with Szczęsny.
  test('the day\'s pack at Szczęsny\'s (902 C): three cards of every land, also in the first one, for its price at the relation with Szczęsny, which it raises; a second one the same day for three times the price, then none', async () => {
    // Level 30: the first land (Skraj Puszczy), which had no pack before (981).
    await set('level = 30, class_level = 30, gold = 100000');
    assert.equal(areaLand(portalArea(30, content).id, content), 0);
    assert.equal((await tab()).pack, null);
    assert.equal((await call('POST', '/api/cards/pack', { cookie })).data.error.code, 'no_starter');
    await call('POST', '/api/cards/starter', { cookie });
    const starter = starterDeck(content);
    const offer = (await tab()).pack;
    const full = explorationGold(rules.pack.goldMinutes, 30);
    assert.deepEqual([offer.full, offer.price, offer.discount, offer.standing], [full, full, 0, content.settlement.standings[0].name]);
    assert.deepEqual([offer.bought, offer.count, offer.complete, offer.most], [false, rules.pack.cards, false, Math.max(...rules.pack.relationDiscount)]);
    assert.deepEqual(offer.second, { price: full * rules.pack.second, times: rules.pack.second, bought: false });
    assert.equal(offer.found, 0);
    assert.equal(offer.missing, cardHomes(content).size - starter.length);
    assert.deepEqual(
      offer.odds.map((one) => one.rarity),
      Object.keys(rules.pack.weights),
    );
    const before = (await row()).gold;
    const bought = await call('POST', '/api/cards/pack', { cookie });
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    const ids = bought.data.pack.map((card) => card.id);
    assert.equal(new Set(ids).size, rules.pack.cards);
    // An effect card may stand in place of the first creature (977.3 B).
    const creatures = bought.data.pack.filter((card) => !card.effect);
    assert.ok(creatures.length >= rules.pack.cards - 1);
    assert.ok(creatures.every((card) => cardHomes(content).has(card.id)));
    // A card of the starter deck goes a level up; a new one comes at the first.
    assert.ok(bought.data.pack.every((card) => card.fresh === !starter.includes(card.id) && card.level === (card.fresh ? 1 : 2)));
    assert.equal((await row()).gold, before - offer.price);
    const relation = () => row().then((one) => JSON.parse(one.settlement ?? '{}').relations?.[rules.host.resident] ?? 0);
    assert.equal(await relation(), content.settlement.casino.relationGain);
    const fresh = creatures.filter((card) => card.fresh).length;
    assert.deepEqual([bought.data.cards.pack.bought, bought.data.cards.pack.missing], [true, offer.missing - fresh]);
    assert.ok(creatures.every(({ id }) => bought.data.cards.collection.some((card) => card.id === id)));
    // The second pack of the day (the author, 16.11.2026: „3 razy drożej niż
    // standardowo opcja drugiego dokupienia pakietu u Szczęsnego”): three
    // times the price, its own cards, and the relation up again; then none.
    const second = await call('POST', '/api/cards/pack', { cookie });
    assert.equal(second.status, 200, JSON.stringify(second.data));
    assert.equal((await row()).gold, before - offer.price - offer.price * rules.pack.second);
    assert.equal(await relation(), 2 * content.settlement.casino.relationGain);
    assert.deepEqual(second.data.cards.pack.second, { price: offer.price * rules.pack.second, times: rules.pack.second, bought: true });
    assert.notDeepEqual(second.data.pack.map((card) => card.id), ids);
    assert.equal((await call('POST', '/api/cards/pack', { cookie })).data.error.code, 'pack_bought');
    // A new day, at the standing of Zaufany: the price less its discount.
    const game = JSON.parse((await row()).card_game);
    const trusted = content.settlement.standings.findIndex((standing) => standing.id === 'trusted');
    await set('card_game = ?, settlement = ?', JSON.stringify({ ...game, day: '2020-01-01' }), JSON.stringify({ relations: { [rules.host.resident]: content.settlement.standings[trusted].points } }));
    const cheaper = (await tab()).pack;
    assert.deepEqual([cheaper.bought, cheaper.discount, cheaper.standing], [false, rules.pack.relationDiscount[trusted], content.settlement.standings[trusted].name]);
    assert.equal(cheaper.price, Math.ceil(full * (1 - rules.pack.relationDiscount[trusted])));
    assert.ok(cheaper.price < full);
    // Without the gold for it, nothing.
    await set('gold = 1');
    assert.equal((await call('POST', '/api/cards/pack', { cookie })).data.error.code, 'no_gold');
  });

  // The packs found on explorations and at the other activities (the
  // author, 16.11.2026: „opcja dropienia boosterów kart zamiast samych
  // kart”): opened in the Karty tab as Szczęsny's, for nothing, one at a time.
  test('the packs of cards found open in the Karty tab for nothing, one at a time, as Szczęsny\'s', async () => {
    await set('level = 30, class_level = 30, gold = 100000, card_packs = 2');
    await call('POST', '/api/cards/starter', { cookie });
    assert.equal((await tab()).pack.found, 2);
    const count = async () => (await (await db()).prepare('SELECT COALESCE(SUM(copies), 0) AS n FROM cards').first()).n;
    const before = await count();
    const opened = await call('POST', '/api/cards/pack/open', { cookie });
    assert.equal(opened.status, 200, JSON.stringify(opened.data));
    assert.equal(opened.data.pack.length, rules.pack.cards);
    assert.equal(await count(), before + opened.data.pack.filter((card) => !card.effect).length);
    assert.deepEqual([(await row()).card_packs, (await row()).gold, opened.data.cards.pack.found], [1, 100000, 1]);
    // The next pack, from the character as it is now: a draw of its own.
    const again = await call('POST', '/api/cards/pack/open', { cookie });
    assert.equal(again.status, 200, JSON.stringify(again.data));
    assert.deepEqual([(await row()).card_packs, again.data.cards.pack.found], [0, 0]);
    assert.equal((await call('POST', '/api/cards/pack/open', { cookie })).data.error.code, 'no_pack');
  });

  // The author, 23.12.2026: „po zapełnieniu i wbiciu kart na 5 poziom otwiera
  // się możliwość zbierania kart właśnie na sprzedaż jako duplikaty”.
  test('with every card at its top level the packs still sell and open, three cards each, copies past the top level', async () => {
    await set('level = 64, class_level = 64, gold = 100000, card_packs = 1');
    await call('POST', '/api/cards/starter', { cookie });
    const database = await db();
    const { id } = await row();
    const top = rules.stats.maxLevel;
    const book = async () => (await call('GET', '/api/encyclopedia', { cookie })).data.encyclopedia.cards;
    await allCards(database, id, top);
    assert.deepEqual([(await tab()).pack.complete, (await tab()).pack.effectsComplete, (await tab()).pack.effectChance], [true, false, rules.effects.packChance]);
    for (const card of rules.effects.cards) {
      await database.prepare('INSERT INTO card_effects (character_id, effect_id, copies, created_at) VALUES (?, ?, ?, 1) ON CONFLICT (character_id, effect_id) DO UPDATE SET copies = excluded.copies').bind(id, card.id, top).run();
    }
    assert.deepEqual([(await tab()).pack.effectsComplete, (await tab()).pack.effectChance], [true, rules.effects.packChance]);
    const before = await book();
    const price = (await tab()).pack.price;
    for (const path of ['pack', 'pack', 'pack/open']) {
      const { status, data } = await call('POST', `/api/cards/${path}`, { cookie });
      assert.equal(status, 200, JSON.stringify(data));
      assert.equal(data.pack.length, rules.pack.cards);
      assert.ok(data.pack.every((card) => card.extra && !card.fresh && card.level === top));
      assert.equal(data.cards.pack.complete, true);
    }
    assert.deepEqual([(await row()).gold, (await row()).card_packs], [100000 - price * (1 + rules.pack.second), 0]);
    const extra = await database.prepare('SELECT (SELECT COALESCE(SUM(copies - ?), 0) FROM cards) + (SELECT COALESCE(SUM(copies - ?), 0) FROM card_effects) AS n').bind(top, top).first();
    assert.equal(extra.n, 3 * rules.pack.cards);
    // The Encyklopedia and the collection's bonus count different cards: as before.
    const after = await book();
    assert.deepEqual([after.found, after.bonus], [before.found, before.bonus]);
  });

  test('a pack with fewer creatures left than it has cards gives those and copies past the top level for the rest', async () => {
    await set('level = 64, class_level = 64, gold = 0, card_packs = 1');
    await call('POST', '/api/cards/starter', { cookie });
    const { id } = await row();
    const [last] = cardHomes(content).keys();
    await allCards(await db(), id, rules.stats.maxLevel, [last]);
    assert.equal((await tab()).pack.complete, false);
    const { data } = await call('POST', '/api/cards/pack/open', { cookie });
    assert.equal(data.pack.length, rules.pack.cards);
    assert.ok(data.pack.some((card) => card.id === last && !card.extra), 'the creature left comes, also beside an effect card');
    assert.ok(data.pack.every((card) => card.id === last || card.effect || card.extra));
    assert.equal((await row()).gold, 0);
  });

  // The author's 920 B (13.11.2026): the pack is drawn with a key of the
  // server's own (server_settings 'card_seed', made once at the first draw),
  // folded with the day and the character, so nobody can work it out from
  // the public code; the same key, day and character, the same cards.
  test("the day's pack is drawn with the server's key, made once and kept", async () => {
    await set('level = 64, class_level = 64, gold = 100000');
    await call('POST', '/api/cards/starter', { cookie });
    const database = await db();
    const key = async () => (await database.prepare("SELECT value FROM server_settings WHERE key = 'card_seed'").first())?.value ?? null;
    assert.equal(await key(), null);
    const bought = await call('POST', '/api/cards/pack', { cookie });
    assert.equal(bought.status, 200, JSON.stringify(bought.data));
    const made = await key();
    assert.match(made, /^[0-9a-f]{64}$/);
    // What the server drew is the draw of its keyed seed.
    const { id } = await row();
    const day = casinoDay(Date.now(), content).key;
    const seed = createHmac('sha256', made).update(`${day}:${id}`).digest('hex');
    const ids = bought.data.pack.map((card) => card.id);
    // With an effect card in place of the first creature, by its chance (977.3 B).
    const drawn = packCards({ maxed: [], seed, count: rules.pack.cards }, content);
    const effect = packEffect({ maxed: [], seed }, content);
    assert.deepEqual(ids, effect ? [effect, ...drawn.slice(1)] : drawn);
    // A second draw keeps the key.
    const game = JSON.parse((await row()).card_game);
    await set('card_game = ?', JSON.stringify({ ...game, day: '2020-01-01' }));
    assert.equal((await call('POST', '/api/cards/pack', { cookie })).status, 200);
    assert.equal(await key(), made);
  });

  test('a deck is twelve different cards of the collection', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    await (await db()).prepare("INSERT INTO cards (character_id, monster_id, copies, created_at) SELECT id, 'boar', 2, 1 FROM characters").run();
    const ids = starterDeck(content);
    const save = (cards) => call('POST', '/api/cards/deck', { cookie, body: { cards } });
    assert.equal((await save(ids.slice(1))).status, 400);
    assert.equal((await save([...ids.slice(1), ids[1]])).status, 400);
    assert.equal((await save([...ids.slice(1), 'basilisk'])).status, 400);
    const saved = await save([...ids.slice(1), 'boar']);
    assert.equal(saved.status, 200);
    assert.ok(saved.data.cards.deck.includes('boar') && !saved.data.cards.deck.includes(ids[0]));
    assert.equal(saved.data.cards.collection.find((card) => card.id === 'boar').level, 2);
  });

  test('„Najlepsza możliwa” (27.11.2026): the tab brings the strongest deck of the collection, four of each type, saved as any deck', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    // Five more cards of Siła, one on its second level, and one of Magia on
    // its third.
    for (const [id, copies] of [['octopus', 1], ['heartwood', 1], ['acorn', 1], ['boar', 2], ['pride', 3]]) {
      await (await db()).prepare('INSERT INTO cards (character_id, monster_id, copies, created_at) SELECT id, ?, ?, 1 FROM characters').bind(id, copies).run();
    }
    const view = await tab();
    const collection = new Map(view.collection.map((card) => [card.id, card.copies]));
    assert.deepEqual(view.best, bestDeck(collection, content));
    assert.deepEqual([view.best.cards.length, view.best.short, view.best.missing], [rules.deckSize, [], 0]);
    assert.ok(['octopus', 'heartwood', 'acorn', 'pride'].every((id) => view.best.cards.includes(id)));
    // Saved in its slot as any deck, and played from now on, stronger than
    // the starter deck by the strength the Arena counts.
    const saved = await call('POST', '/api/cards/deck', { cookie, body: { cards: view.best.cards, slot: 2 } });
    assert.equal(saved.status, 200);
    assert.deepEqual([...saved.data.cards.deck].sort(), [...view.best.cards].sort());
    const [starter, best] = saved.data.cards.decks.slots;
    assert.deepEqual([saved.data.cards.decks.active, best.whole], [2, true]);
    assert.deepEqual(best.types.map((type) => type.count), [4, 4, 4]);
    assert.ok(best.strength > starter.strength);
    // The tab after it brings the same best deck.
    assert.deepEqual(saved.data.cards.best, view.best);
  });

  test('saved decks (938): up to five in their slots, one played from now on with a tap, a whole one only', async () => {
    const starter = await (await call('POST', '/api/cards/starter', { cookie })).data.cards;
    // The starter deck is the first saved deck, in play.
    assert.equal(starter.decks.max, rules.savedDecks);
    assert.equal(starter.decks.active, 1);
    assert.equal(starter.decks.slots.length, rules.savedDecks);
    const first = starter.decks.slots[0];
    assert.deepEqual([first.slot, first.whole, [...first.cards].sort()], [1, true, [...starterDeck(content)].sort()]);
    assert.ok(first.strength > 0);
    assert.deepEqual(
      first.types.map((type) => type.count),
      rules.types.map(() => rules.deckSize / rules.types.length),
    );
    assert.ok(starter.decks.slots.slice(1).every((one) => one.cards === null && one.whole === false));
    // A second deck laid in its slot plays from then on; the first stays.
    await (await db()).prepare("INSERT INTO cards (character_id, monster_id, copies, created_at) SELECT id, 'boar', 2, 1 FROM characters").run();
    const ids = starterDeck(content);
    const second = [...ids.slice(1), 'boar'];
    const laid = await call('POST', '/api/cards/deck', { cookie, body: { cards: second, slot: 2 } });
    assert.equal(laid.status, 200);
    assert.equal(laid.data.slot, 2);
    assert.equal(laid.data.cards.decks.active, 2);
    assert.ok(laid.data.cards.deck.includes('boar'));
    assert.deepEqual([...laid.data.cards.decks.slots[0].cards].sort(), [...ids].sort());
    assert.ok(laid.data.cards.decks.slots[1].whole);
    // A tap plays the first again, and a match then plays it.
    const use = (slot) => call('POST', '/api/cards/decks/use', { cookie, body: { slot } });
    const back = await use(1);
    assert.equal(back.status, 200);
    assert.equal(back.data.used, 1);
    assert.equal(back.data.cards.decks.active, 1);
    assert.deepEqual([...back.data.cards.deck].sort(), [...ids].sort());
    assert.ok(back.data.cards.collection.find((card) => card.id === ids[0]).inDeck);
    assert.ok(!back.data.cards.collection.find((card) => card.id === 'boar').inDeck);
    await use(2);
    assert.equal((await start(1, false)).status, 200);
    assert.ok((await state()).me.cards.some((card) => card.id === 'boar'));
    // An empty slot, one past the last and no number at all are refused.
    assert.deepEqual([(await use(3)).status, (await use(3)).data.error.code], [409, 'empty_slot']);
    for (const slot of [0, rules.savedDecks + 1, '2', null]) assert.deepEqual([(await use(slot)).status, (await use(slot)).data.error.code], [400, 'invalid_slot'], String(slot));
    assert.equal((await call('POST', '/api/cards/deck', { cookie, body: { cards: second, slot: 9 } })).status, 400);
    // A deck no longer whole (a card gone from the collection) is not played.
    await (await db()).prepare("DELETE FROM cards WHERE monster_id = 'boar'").run();
    const broken = await tab();
    assert.deepEqual([broken.decks.slots[1].whole, broken.decks.slots[1].cards.length, broken.deck], [false, rules.deckSize - 1, null]);
    await call('POST', '/api/cards/surrender', { cookie });
    assert.deepEqual([(await use(2)).status, (await use(2)).data.error.code], [409, 'invalid_deck']);
    assert.equal((await use(1)).status, 200);
    // The saved decks alone, for the live matches' sheets.
    const alone = await call('GET', '/api/cards/decks', { cookie });
    assert.deepEqual([alone.status, alone.data.decks.active, alone.data.decks.slots.length], [200, 1, rules.savedDecks]);
  });

  test('a saved deck gets its name (939): cleaned, cut to its length, none for an empty field; an empty slot has no deck to name', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const name = (slot, value) => call('POST', '/api/cards/decks/name', { cookie, body: { slot, name: value } });
    const named = await name(1, '  Moja\u200b   talia\n ');
    assert.equal(named.status, 200);
    assert.equal(named.data.named, 1);
    assert.equal(named.data.cards.decks.slots[0].name, 'Moja talia');
    assert.equal(named.data.cards.decks.nameLength, rules.deckNameLength);
    assert.equal((await name(1, 'Ż'.repeat(rules.deckNameLength + 5))).data.cards.decks.slots[0].name, 'Ż'.repeat(rules.deckNameLength));
    // Laid again, the deck keeps its name; an empty field takes it away.
    await name(1, 'Siłacze');
    const ids = starterDeck(content);
    assert.equal((await call('POST', '/api/cards/deck', { cookie, body: { cards: ids, slot: 1 } })).data.cards.decks.slots[0].name, 'Siłacze');
    assert.equal((await name(1, '   ')).data.cards.decks.slots[0].name, null);
    // No deck in the slot, no number, no text: refused.
    assert.deepEqual([(await name(2, 'Nowa')).status, (await name(2, 'Nowa')).data.error.code], [409, 'empty_slot']);
    assert.equal((await name(9, 'X')).status, 400);
    assert.equal((await name(1, 42)).status, 400);
  });

  test('a deck laid before the saved decks is the slot in play, kept when another one is laid or played', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    await (await db()).prepare("INSERT INTO cards (character_id, monster_id, copies, created_at) SELECT id, 'boar', 1, 1 FROM characters").run();
    const ids = starterDeck(content);
    // As a page of before the slots lays it, and as the migration leaves a
    // deck: in card_decks, its slot's row not written.
    await (await db()).prepare('DELETE FROM card_deck_slots').run();
    const older = [...ids.slice(1), 'boar'];
    await (await db()).prepare('UPDATE card_decks SET cards = ?').bind(JSON.stringify(older)).run();
    const view = await tab();
    assert.deepEqual([view.decks.active, view.decks.slots[0].whole], [1, true]);
    assert.ok(view.decks.slots[0].cards.includes('boar'));
    // A page of before the slots saves into the slot in play.
    const saved = await call('POST', '/api/cards/deck', { cookie, body: { cards: older } });
    assert.deepEqual([saved.status, saved.data.slot], [200, 1]);
    await (await db()).prepare('DELETE FROM card_deck_slots').run();
    // Another deck laid: the one in play stays in its slot.
    const laid = await call('POST', '/api/cards/deck', { cookie, body: { cards: ids, slot: 3 } });
    assert.equal(laid.data.cards.decks.active, 3);
    assert.ok(laid.data.cards.decks.slots[0].cards.includes('boar'));
    assert.equal((await call('POST', '/api/cards/decks/use', { cookie, body: { slot: 1 } })).data.cards.deck.includes('boar'), true);
    const rows = await (await db()).prepare('SELECT slot FROM card_deck_slots ORDER BY slot').all();
    assert.deepEqual(rows.results.map((one) => one.slot), [1, 3]);
  });

  test('a training match played turn by turn on the server, its seed and decks never shown, two taps one turn', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const started = await start(1, false);
    assert.equal(started.status, 200);
    const gold = (await row()).gold;
    let match = started.data.cards.match;
    assert.equal(match.mode, 'training');
    assert.equal(match.stake, 0);
    assert.equal(match.round, 1);
    assert.equal(match.me.hand.length, rules.hand);
    assert.ok(match.foe.lines.every(Boolean));
    const kept = await running();
    const text = JSON.stringify(started.data);
    assert.ok(!text.includes(JSON.parse(kept.state).seed));
    assert.equal(typeof match.foe.hand, 'number');
    // One match at a time.
    assert.equal((await start(1, false)).data.error.code, 'match_running');
    // A stale round, and two taps of the same turn: one is played.
    assert.equal((await turn({ ...fill(match), round: 5 })).data.error.code, 'stale_round');
    const [one, two] = await Promise.all([turn(fill(match)), turn(fill(match))]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    match = (one.status === 200 ? one : two).data.cards.match;
    assert.equal(match?.round ?? 2, 2);
    let guard = 0;
    let end = null;
    while (match && guard++ < 40) {
      const answer = await turn(fill(match));
      assert.equal(answer.status, 200, JSON.stringify(answer.data));
      end = answer.data.end ?? null;
      match = answer.data.cards.match;
    }
    assert.ok(end, 'partia się skończyła');
    assert.ok(['won', 'lost', 'drawn'].includes(end.result));
    assert.deepEqual([end.gold, end.daily, end.card], [0, 0, null]);
    // A training match touches no gold and no day's counters.
    const after = await row();
    assert.equal(after.gold, gold);
    assert.equal((await tab()).staked.today, 0);
    assert.equal((await tab()).last.result, end.result);
  });

  test('a staked match: its stake paid at the start, one of the day\'s ten, the gold for it', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const stake = tierStake(hostTier(2, content), 30, content);
    await set('gold = ?', stake - 1);
    assert.equal((await start(2, true)).data.error.code, 'not_enough_gold');
    await set('gold = 100000');
    const started = await start(2, true);
    assert.equal(started.status, 200);
    assert.equal((await row()).gold, 100000 - stake);
    assert.deepEqual(started.data.cards.staked, { today: 1, limit: rules.stakes.perDay });
    assert.equal(started.data.cards.match.stake, stake);
    // Surrendered: lost, the stake stays with Szczęsny.
    const given = await call('POST', '/api/cards/surrender', { cookie });
    assert.equal(given.data.end.result, 'lost');
    assert.equal((await row()).gold, 100000 - stake);
    assert.equal(given.data.cards.match, null);
    // The day's ten, then training only.
    const day = casinoDay(Date.now(), content).key;
    await set('card_game = ?', JSON.stringify({ starter: true, day, staked: rules.stakes.perDay, rewarded: [], beaten: [] }));
    assert.equal((await start(1, true)).data.error.code, 'stakes_used');
    assert.equal((await start(1, false)).status, 200);
    // A new day, new stakes.
    await call('POST', '/api/cards/surrender', { cookie });
    await set('card_game = ?', JSON.stringify({ starter: true, day: '2020-01-01', staked: rules.stakes.perDay, rewarded: [1], beaten: [] }));
    const fresh = await tab();
    assert.deepEqual(fresh.staked, { today: 0, limit: rules.stakes.perDay });
    assert.equal(fresh.tiers[0].rewarded, false);
  });

  test('za wygraną zgarniesz podwójną stawkę, the reward of the day once a day, the tier\'s card at its first win', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const tier = hostTier(1, content);
    const stake = tierStake(tier, 30, content);
    const reward = explorationGold(tier.rewardMinutes, 30);
    await start(1, true);
    let match = await lastCards(99, 1);
    const won = await turn({ round: match.round, lines: match.me.lines });
    assert.equal(won.status, 200, JSON.stringify(won.data));
    assert.equal(won.data.end.result, 'won');
    assert.equal(won.data.end.gold, 2 * stake);
    assert.equal(won.data.end.daily, reward);
    assert.equal(cardRarity(won.data.end.card.id, content), tier.firstWin.rarity);
    assert.equal((await row()).gold, 100000 - stake + 2 * stake + reward);
    const view = won.data.cards;
    assert.ok(view.collection.some((card) => card.id === won.data.end.card.id));
    assert.deepEqual([view.tiers[0].rewarded, view.tiers[0].beaten], [true, true]);
    assert.equal(view.match, null);
    assert.equal(view.last.result, 'won');
    // Again the same day: twice the stake, no reward of the day, no card.
    await start(1, true);
    match = await lastCards(99, 1);
    const again = await turn({ round: match.round, lines: match.me.lines });
    assert.deepEqual([again.data.end.gold, again.data.end.daily, again.data.end.card], [2 * stake, 0, null]);
  });

  // The author's 919 B (13.11.2026): a tier's first win whose card would be
  // lost, every card of its rarity being at the top level already, gives
  // the tier's stake once more instead, and says so.
  test('a first win with every card of the tier\'s rarity at the top level gives the stake once more instead of the card', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const tier = hostTier(1, content);
    const stake = tierStake(tier, 30, content);
    const reward = explorationGold(tier.rewardMinutes, 30);
    const { id } = await row();
    const database = await db();
    const fitting = [...cardHomes(content).keys()].filter((monster) => cardRarity(monster, content) === tier.firstWin.rarity);
    assert.ok(fitting.length > 0);
    for (const monster of fitting) {
      await database
        .prepare('INSERT INTO cards (character_id, monster_id, copies, created_at) VALUES (?, ?, ?, ?) ON CONFLICT (character_id, monster_id) DO UPDATE SET copies = excluded.copies')
        .bind(id, monster, rules.stats.maxLevel, Date.now())
        .run();
    }
    await start(1, true);
    const match = await lastCards(99, 1);
    const won = await turn({ round: match.round, lines: match.me.lines });
    assert.equal(won.status, 200, JSON.stringify(won.data));
    assert.equal(won.data.end.result, 'won');
    assert.equal(won.data.end.card, null);
    assert.equal(won.data.end.cardGold, stake);
    assert.equal((await row()).gold, 100000 - stake + 2 * stake + reward + stake);
    // The tier counts as beaten: the next win there is a plain one.
    assert.equal(won.data.cards.tiers[0].beaten, true);
  });

  test('a draw gives the stake back, a lost match nothing', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const stake = tierStake(hostTier(3, content), 30, content);
    await start(3, true);
    let match = await lastCards(1, 1);
    // Both last cards beaten at once.
    match.foe.cards[0].attack = 50;
    await setState(match);
    const drawn = await turn({ round: match.round, lines: match.me.lines });
    assert.equal(drawn.data.end.result, 'drawn');
    assert.equal((await row()).gold, 100000);
    await start(3, true);
    match = await lastCards(1, 99);
    match.foe.cards[0].attack = 50;
    await setState(match);
    const lost = await turn({ round: match.round, lines: match.me.lines });
    assert.equal(lost.data.end.result, 'lost');
    assert.equal((await row()).gold, 100000 - stake);
  });

  test('the hero\'s skill once a match, checked on the server', async () => {
    await call('POST', '/api/cards/starter', { cookie });
    const started = await start(1, false);
    const match = started.data.cards.match;
    const plan = fill(match);
    const bad = await turn({ ...plan, skill: { card: 99 } });
    assert.equal(bad.data.error.code, 'invalid_skill');
    const used = await turn({ ...plan, skill: { card: plan.lines[0] } });
    assert.equal(used.status, 200);
    const next = used.data.cards.match;
    if (next) {
      assert.equal(next.me.hero.used, true);
      assert.equal(next.last.skill.kind, 'fury');
      const twice = await turn({ ...fill(next), skill: { card: fill(next).lines.find((key) => key !== null) } });
      assert.equal(twice.data.error.code, 'skill_used');
    }
  });

  // The author, 19.11.2026: „opcję przelosowania ręki, bo nie raz trafią się
  // 4 jednostki tej samej kategorii”.
  test('the reserve drawn anew once a match, before the first turn: the next cards of the deck, Szczęsny\'s as they were, two taps one redraw, then refused', async () => {
    const redraw = () => call('POST', '/api/cards/redraw', { cookie });
    await call('POST', '/api/cards/starter', { cookie });
    assert.deepEqual([(await redraw()).status, (await redraw()).data.error.code], [409, 'no_match']);
    const started = await start(1, false);
    const match = started.data.cards.match;
    assert.equal(match.me.redraw, true);
    assert.deepEqual(started.data.cards.texts.redraw, rules.texts.redraw);
    const before = await state();
    // Two taps at once: one redraw.
    const [one, two] = await Promise.all([redraw(), redraw()]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    const after = await state();
    assert.deepEqual(after.me.hand, before.me.deck.slice(0, rules.hand));
    assert.deepEqual(after.me.deck, [...before.me.deck.slice(rules.hand), ...before.me.hand]);
    assert.deepEqual([after.foe, after.round, after.seed], [before.foe, before.round, before.seed]);
    const view = (one.status === 200 ? one : two).data.cards.match;
    assert.equal(view.me.redraw, false);
    assert.deepEqual(view.me.hand.map((card) => card.key), after.me.hand);
    assert.deepEqual(view.foe.lines, match.foe.lines);
    assert.ok(!JSON.stringify(view).includes(after.seed));
    // Once a match.
    const again = await redraw();
    assert.deepEqual([again.status, again.data.error.code, again.data.error.message], [409, 'redraw_used', rules.texts.redraw.used]);
    // The turn from the new reserve; the old one's cards are not in it.
    assert.equal((await turn({ round: 1, lines: before.me.hand.slice(0, 3) })).data.error.code, 'not_in_hand');
    assert.equal((await turn(fill(view))).status, 200);
    // Another match: its own redraw, and too late after the first turn.
    await call('POST', '/api/cards/surrender', { cookie });
    const fresh = (await start(1, false)).data.cards.match;
    assert.equal(fresh.me.redraw, true);
    const turned = await turn(fill(fresh));
    assert.equal(turned.status, 200);
    assert.equal(turned.data.cards.match.me.redraw, false);
    const late = await redraw();
    assert.deepEqual([late.status, late.data.error.code, late.data.error.message], [409, 'redraw_late', rules.texts.redraw.late]);
  });

  test('the creatures of an exploration leave cards: in the report, the Dziennik and the collection', async () => {
    await set('level = 60, class_level = 50');
    let found = null;
    for (let attempt = 0; attempt < 30 && !found; attempt += 1) {
      const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'boar-thicket', minutes: 240 } });
      assert.equal(started.status, 201, JSON.stringify(started.data));
      await (await db()).prepare('UPDATE activities SET seed = ?, hp_at_start = 99999, started_at = started_at - ?, ends_at = ends_at - ?').bind(`karty:${attempt}`, 240 * 60000, 240 * 60000).run();
      const claimed = await call('POST', '/api/hunts/claim', { cookie });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
      // A creature's card (an effect card or a pack of cards may come too,
      // 977.3 B, 16.11.2026).
      if (claimed.data.report.cards?.some((one) => !one.effect && !one.pack)) found = claimed.data.report;
      await set('hp = 99999');
    }
    assert.ok(found, 'w 30 wyprawach wypadła karta');
    const card = found.cards.find((one) => !one.effect && !one.pack);
    assert.equal(card.fresh, true);
    assert.equal(card.level, 1);
    const stored = await (await db()).prepare('SELECT * FROM cards WHERE monster_id = ?').bind(card.id).first();
    assert.equal(stored.copies, found.cards.filter((one) => one.id === card.id).length);
    const journal = await (await db()).prepare("SELECT summary FROM reports WHERE kind = 'hunt' ORDER BY id DESC LIMIT 1").first();
    assert.deepEqual(
      JSON.parse(journal.summary).cards.map((one) => one.name),
      found.cards.map((one) => one.name),
    );
  });

  // The author, 23.12.2026: with the whole collection at the top the
  // creatures leave copies past the top level.
  test('with every creature\'s card at the top level the creatures of an exploration leave their cards again, as extra copies', async () => {
    const top = rules.stats.maxLevel;
    await set('level = 60, class_level = 50');
    await allCards(await db(), (await row()).id, top);
    let found = null;
    for (let attempt = 0; attempt < 30 && !found; attempt += 1) {
      const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'boar-thicket', minutes: 240 } });
      assert.equal(started.status, 201, JSON.stringify(started.data));
      await (await db()).prepare('UPDATE activities SET seed = ?, hp_at_start = 99999, started_at = started_at - ?, ends_at = ends_at - ?').bind(`komplet:${attempt}`, 240 * 60000, 240 * 60000).run();
      const claimed = await call('POST', '/api/hunts/claim', { cookie });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
      if (claimed.data.report.cards?.some((one) => !one.effect && !one.pack)) found = claimed.data.report;
      await set('hp = 99999');
    }
    assert.ok(found, 'w 30 wyprawach wypadła dodatkowa sztuka');
    for (const card of found.cards.filter((one) => !one.effect && !one.pack)) {
      assert.deepEqual([card.fresh, card.level], [false, top]);
      assert.equal((await (await db()).prepare('SELECT copies FROM cards WHERE monster_id = ?').bind(card.id).first()).copies, top + 1);
    }
  });

  // The author, 16.11.2026: „Niech z wypraw i wszystkich innych aktywności
  // będzie opcja dropienia boosterów kart zamiast samych kart”.
  test('an exploration may leave a pack of cards instead of a card: in the report and the Dziennik, kept to open in the Karty tab', async () => {
    await set('level = 60, class_level = 50');
    let found = null;
    for (let attempt = 0; attempt < 80 && !found; attempt += 1) {
      const started = await call('POST', '/api/hunts', { cookie, body: { areaId: 'boar-thicket', minutes: 240 } });
      assert.equal(started.status, 201, JSON.stringify(started.data));
      await (await db()).prepare('UPDATE activities SET seed = ?, hp_at_start = 99999, started_at = started_at - ?, ends_at = ends_at - ?').bind(`pakiety:${attempt}`, 240 * 60000, 240 * 60000).run();
      const kept = (await row()).card_packs;
      const claimed = await call('POST', '/api/hunts/claim', { cookie });
      assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
      const packs = (claimed.data.report.cards ?? []).filter((one) => one.pack);
      assert.equal((await row()).card_packs, kept + packs.length);
      if (packs.length > 0) found = claimed.data.report;
      await set('hp = 99999');
    }
    assert.ok(found, 'w 80 wyprawach wypadł pakiet kart');
    const pack = found.cards.find((one) => one.pack);
    assert.deepEqual(pack, { pack: true, name: rules.texts.packName, cards: rules.pack.cards });
    assert.ok(found.entries.some((entry) => entry.text.includes(rules.texts.packDrop[0])));
    const journal = await (await db()).prepare("SELECT summary FROM reports WHERE kind = 'hunt' ORDER BY id DESC LIMIT 1").first();
    assert.ok(JSON.parse(journal.summary).cards.some((one) => one.name === rules.texts.packName));
  });

  test('the cards go with the character, and with the account', async () => {
    // A copy it gave away is counted too (cards_given).
    const gaveAway = async () => (await db()).prepare("INSERT INTO cards_given (character_id, kind, card, copies) VALUES (?, 'card', 'wolf', 1)").bind((await row()).id).run();
    await call('POST', '/api/cards/starter', { cookie });
    await gaveAway();
    await start(1, false);
    const count = async () => {
      const database = await db();
      const [cards, given, decks, slots, matches] = await Promise.all(['cards', 'cards_given', 'card_decks', 'card_deck_slots', 'card_matches'].map((table) => database.prepare(`SELECT COUNT(*) AS n FROM ${table}`).first()));
      return [cards.n, given.n, decks.n, slots.n, matches.n];
    };
    assert.deepEqual(await count(), [12, 1, 1, 1, 1]);
    assert.equal((await call('DELETE', '/api/character', { cookie })).status, 200);
    assert.deepEqual(await count(), [0, 0, 0, 0, 0]);
    // A new character of the account, and the account removed with it.
    await call('POST', '/api/character', { cookie, body: { name: 'Karciarz', classId: 'mage', appearance: 'male' } });
    await set('level = 30, class_level = 30, gold = 100000');
    await call('POST', '/api/cards/starter', { cookie });
    await gaveAway();
    await start(1, false);
    assert.deepEqual(await count(), [12, 1, 1, 1, 1]);
    assert.equal((await call('DELETE', '/api/me', { cookie, body: { login: 'karciarz' } })).status, 200);
    assert.deepEqual(await count(), [0, 0, 0, 0, 0]);
  });
});

describe('Talia Systemu: the cards of the professions, the Gildia and the Labirynt (903)', () => {
  const { call, db, signUp } = useServer({ CARDS: 'on', PROFESSIONS: 'on', LABYRINTH: 'on' });
  let cookie;
  let id;
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();
  const copies = async () => (await first('SELECT COALESCE(SUM(copies), 0) AS n FROM cards')).n;
  // The first seed `prefix:N` whose roll brings `kind` with `chance`: 'card',
  // 'pack' (a pack of cards instead, drops.packShare) or null, as the server
  // draws from it (cards.js, sourceCards: the first draw of the seed
  // `seedOf(it)` against the chance, dropKind).
  function seedWhere(prefix, chance, kind, seedOf = (seed) => seed) {
    for (let index = 0; index < 100000; index += 1) {
      const seed = `${prefix}:${index}`;
      if (dropKind(createRng(seedOf(seed)).next(), chance, content) === kind) return seed;
    }
    throw new Error('no such seed');
  }

  beforeEach(async () => {
    ({ cookie } = await signUp('zbieracz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Zbieracz', classId: 'warrior', appearance: 'female' } });
    await run("UPDATE characters SET level = 40, class_level = 45, gold = 100000 WHERE name = 'Zbieracz'");
    id = (await first("SELECT id FROM characters WHERE name = 'Zbieracz'")).id;
  });

  // A gathering of an hour with the seed `seed` (its card is drawn from
  // `${seed}:cards`), claimed once its time has passed.
  async function gathered(seed) {
    const started = await call('POST', '/api/professions/gather', { cookie, body: { herbs: ['comfrey'], minutes: 60 } });
    assert.equal(started.status, 201, JSON.stringify(started.data));
    await run('UPDATE activities SET seed = ?, started_at = started_at - 86400000, ends_at = ?', seed, Date.now() - 1);
    const claimed = await call('POST', '/api/hunts/claim', { cookie });
    assert.equal(claimed.status, 200, JSON.stringify(claimed.data));
    return claimed.data.report;
  }

  test('a profession\'s work may leave a card by the hours it lasted, from its own seed: one not got yet, of the lands up to the higher of the levels, in the report, the Dziennik and the collection', async () => {
    const chance = workCardChance(60, content);
    const ofWork = (seed) => `${seed}:cards`;
    const plain = await gathered(seedWhere('praca', chance, null, ofWork));
    assert.equal(plain.kind, 'herbs');
    assert.equal(plain.cards, undefined);
    assert.equal(await copies(), 0);
    // Every card of the lands up to the class's level (45) but one: that one comes.
    const pool = cardsUpTo(45, content);
    const missing = pool.at(-1);
    const owned = pool.filter((card) => card !== missing);
    await run(`INSERT INTO cards (character_id, monster_id, copies, created_at) VALUES ${owned.map(() => '(?, ?, 1, 0)').join(', ')}`, ...owned.flatMap((card) => [id, card]));
    const report = await gathered(seedWhere('praca', chance, 'card', ofWork));
    assert.equal(report.cards.length, 1);
    const [card] = report.cards;
    assert.deepEqual([card.id, card.fresh, card.level], [missing, true, 1]);
    assert.equal((await first('SELECT copies FROM cards WHERE monster_id = ?', missing)).copies, 1);
    const journal = await first("SELECT summary, data FROM reports WHERE kind = 'herbs' ORDER BY id DESC LIMIT 1");
    assert.deepEqual(JSON.parse(journal.summary).cards.map((one) => one.name), [card.name]);
    assert.equal(JSON.parse(journal.data).cards[0].id, missing);
  });

  // The author, 23.12.2026: a card at the top level comes again only once
  // every creature's card is there.
  test('a profession\'s work leaves no card of a finished pool while a higher land is not done; with the whole collection at the top, a copy past it', async () => {
    const top = rules.stats.maxLevel;
    const chance = workCardChance(60, content);
    const seed = seedWhere('komplet', chance, 'card', (one) => `${one}:cards`);
    const later = [...cardHomes(content)].find(([, home]) => home.level > 45)[0];
    await allCards(await db(), id, top, [later]);
    assert.equal((await gathered(seed)).cards, undefined);
    // The last one's own copies went to another character: still counted.
    await run("INSERT INTO cards_given (character_id, kind, card, copies) VALUES (?, 'card', ?, ?)", id, later, top);
    const report = await gathered(seed);
    assert.equal(report.cards.length, 1);
    assert.deepEqual([report.cards[0].fresh, report.cards[0].level], [false, top]);
    assert.equal((await first('SELECT copies FROM cards WHERE monster_id = ?', report.cards[0].id)).copies, top + 1);
  });

  // The author, 16.11.2026: „Niech z wypraw i wszystkich innych aktywności
  // będzie opcja dropienia boosterów kart zamiast samych kart”.
  test('a profession\'s work may leave a pack of cards instead: kept to open, in the report and the Dziennik', async () => {
    const chance = workCardChance(60, content);
    const report = await gathered(seedWhere('pakiet', chance, 'pack', (seed) => `${seed}:cards`));
    assert.deepEqual(report.cards, [{ pack: true, name: content.cards.texts.packName, cards: content.cards.pack.cards }]);
    assert.equal(await copies(), 0);
    const packs = async () => (await first('SELECT card_packs FROM characters WHERE id = ?', id)).card_packs;
    assert.equal(await packs(), 1);
    const journal = await first("SELECT summary FROM reports WHERE kind = 'herbs' ORDER BY id DESC LIMIT 1");
    assert.deepEqual(JSON.parse(journal.summary).cards.map((one) => one.name), [content.cards.texts.packName]);
  });

  // The author, 12.12.2026: „niech karty z wypraw i w ogóle wypadają
  // dopiero od 20 lvla jak się Osada odblokowuje”.
  test('below the level the Osada opens at, a profession\'s work leaves no card and no pack, whatever its seed; from that level it does', async () => {
    const chance = workCardChance(60, content);
    const ofWork = (seed) => `${seed}:cards`;
    const osada = content.unlocksById.settlement.level;
    await run('UPDATE characters SET level = ? WHERE id = ?', osada - 1, id);
    const card = seedWhere('wczesnie', chance, 'card', ofWork);
    const early = await gathered(card);
    assert.equal(early.cards, undefined);
    const pack = await gathered(seedWhere('wczesniej', chance, 'pack', ofWork));
    assert.equal(pack.cards, undefined);
    assert.equal(await copies(), 0);
    assert.equal((await first('SELECT card_packs FROM characters WHERE id = ?', id)).card_packs, 0);
    await run('UPDATE characters SET level = ? WHERE id = ?', osada, id);
    const later = await gathered(card);
    assert.equal(later.cards.length, 1);
    assert.equal(await copies(), 1);
  });

  test('a Próba finished leaves a card once, at the next look at the Próby or at what waits in the Gildia; an attack on the Bestia may leave one', async () => {
    const founded = await call('POST', '/api/guild/found', { cookie, body: { name: 'Karciane Bractwo', tag: 'KB' } });
    assert.equal(founded.status, 200, JSON.stringify(founded.data));
    const guildId = (await call('GET', '/api/guild', { cookie })).data.guild.id;
    const week = questPeriod('weekly', Date.now(), content).key;
    // A trial finished by hand, its id one whose roll comes or not (a
    // Próba's card is drawn from `${character}:trial:${trial}:cards` with
    // the server's key, 920 B; the test sets the key).
    await run("INSERT INTO server_settings (key, value) VALUES ('card_seed', 'klucz-testowy') ON CONFLICT (key) DO UPDATE SET value = excluded.value");
    const keyed = (parts) => createHmac('sha256', 'klucz-testowy').update(parts).digest('hex');
    const trialWhere = (kind, from) => {
      for (let trial = from; ; trial += 1) if (dropKind(createRng(keyed(`${id}:trial:${trial}:cards`)).next(), content.cards.drops.guild, content) === kind) return trial;
    };
    const finished = (trial, index) =>
      run("INSERT INTO guild_trials (id, guild_id, week, character_id, trial, kind, count, progress, state, taken_at, done_at) VALUES (?, ?, ?, ?, ?, 'explore', 1, 1, 'done', 0, 0)", trial, guildId, week, id, index);
    const miss = trialWhere(null, 5000);
    const hit = trialWhere('card', 6000);
    await finished(miss, 90);
    await finished(hit, 91);
    const seen = await call('GET', '/api/guild/trials', { cookie });
    assert.equal(seen.status, 200, JSON.stringify(seen.data));
    assert.equal(seen.data.cards.length, 1);
    const [card] = seen.data.cards;
    assert.equal(card.text, `Za ukończoną Próbę Gildii wpadła karta: ${card.name}.`);
    assert.ok(cardsUpTo(45, content).includes(card.id));
    assert.equal(await copies(), 1);
    const kept = async () => JSON.parse((await first('SELECT card_game FROM characters WHERE id = ?', id)).card_game).trials;
    assert.deepEqual(await kept(), [hit]);
    // Once: the next looks give nothing.
    assert.equal((await call('GET', '/api/guild/trials', { cookie })).data.cards, undefined);
    assert.equal((await call('GET', '/api/guild/todo', { cookie })).data.cards, undefined);
    assert.equal(await copies(), 1);
    // Another one comes with what waits in the Gildia.
    const next = trialWhere('card', hit + 1);
    await finished(next, 92);
    const todo = await call('GET', '/api/guild/todo', { cookie });
    assert.equal(todo.data.cards.length, 1);
    assert.equal(await copies(), 2);
    assert.deepEqual((await kept()).sort(), [hit, next].sort());
    // A trial whose roll brings a pack of cards instead (16.11.2026): kept to
    // open in the Karty tab, with its own words.
    const packed = trialWhere('pack', next + 1);
    await finished(packed, 93);
    const pack = await call('GET', '/api/guild/trials', { cookie });
    assert.deepEqual(pack.data.cards.map((one) => [one.pack, one.text]), [[true, content.cards.texts.packTrial[0]]]);
    assert.equal((await first('SELECT card_packs FROM characters WHERE id = ?', id)).card_packs, 1);
    assert.equal(await copies(), 2);
    assert.ok((await kept()).includes(packed));
    // An attack on the Bestia answers with the card it left, if any.
    const attack = await call('POST', '/api/guild/beast/attack', { cookie });
    assert.equal(attack.status, 200, JSON.stringify(attack.data));
    assert.equal(await copies(), 2 + (attack.data.cards ?? []).filter((one) => !one.pack).length);
  });

  test('the creatures beaten in a room of the Labirynt leave their cards, from the day\'s seed and the room: in the room\'s lines, its report and the collection', async () => {
    await makeClimber(await db(), id);
    const day = labyrinthDay(Date.now(), content);
    const charLevel = 60;
    const foes = labyrinthFoes({ day, level: 1, row: 0, room: 0, type: 'fight', charLevel }, content).encounter.members.map((member) => member.monsterId);
    // A seed of the day whose first draw for the room gives the first
    // creature's card (labyrinth.js: one draw a creature, from
    // `${seed}:${level}:${row}:${room}:cards`).
    const seed = seedWhere('dzien', content.cards.drops[cardKind(foes[0], content)], 'card', (one) => `${one}:1:0:0:cards`);
    await run('UPDATE characters SET labyrinth = ? WHERE id = ?', JSON.stringify(newLabyrinth({ day, charLevel, companions: [], seed })), id);
    const entered = await call('POST', '/api/labyrinth/room', { cookie, body: { level: 1, row: 0, room: 0 } });
    assert.equal(entered.status, 200, JSON.stringify(entered.data));
    assert.equal(entered.data.room.won, true);
    const card = entered.data.report.cards.find((one) => one.id === foes[0]);
    assert.ok(card, JSON.stringify(entered.data.report.cards));
    assert.equal(card.fresh, true);
    assert.ok(entered.data.room.lines.some((line) => line.includes(`karta: ${card.name}.`)));
    assert.equal((await first('SELECT copies FROM cards WHERE monster_id = ?', foes[0])).copies, 1);
    assert.equal(await copies(), entered.data.report.cards.length);
  });
});
