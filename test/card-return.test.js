// What the sources of cards give for the collection a character has (the
// author, 23.12.2026: „Może po zapełnieniu i wbiciu kart na 5 poziom otwiera
// się możliwość zbierania kart właśnie na sprzedaż jako duplikaty?”;
// DECISIONS.md, „Pełna kolekcja kart i karty oddane”). While a creature's
// card is below its top level, every source prefers what is missing and none
// gives a card past the top level; once all are at the top the collection is
// complete and each gives its cards at the plain odds, copies past the top
// level too. A copy the character gave away counts as still there: a card
// given away comes no more often than any other, and a complete collection
// stays complete. The effect cards are a set of their own.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { cardHave, cardHomes, cardRarity, createRng, firstWinCard, hostTier, openPack, packCards, packOdds, pickCard, residentDeck, residentTables, residentWinCard } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const rules = content.cards;
const TOP = rules.stats.maxLevel;
const CARDS = [...cardHomes(content).keys()];
const EFFECTS = rules.effects.cards.map((card) => card.id);
const rarityOf = (id) => cardRarity(id, content);
const ofRarity = (rarity) => CARDS.filter((id) => rarityOf(id) === rarity);
const every = (ids, copies) => new Map(ids.map((id) => [id, copies]));
const roll = (value) => ({ next: () => value });
// The plain odds of a card in a pack without an effect card: its rarity's,
// shared by the cards of the rarity, for the two first cards and the last.
const plain = (id) => {
  const odds = packOdds(content).find((one) => one.rarity === rarityOf(id));
  return (2 * odds.any + odds.last) / ofRarity(rarityOf(id)).length;
};

// A character's cards as the server keeps them: the copies held and its own
// copies given away.
class Collection {
  constructor(ids, copies = 0) {
    this.ids = ids;
    this.copies = copies > 0 ? every(ids, copies) : new Map();
    this.given = new Map();
  }

  have() {
    return cardHave(this.ids, this.copies, this.given, content);
  }

  add(id) {
    this.copies.set(id, (this.copies.get(id) ?? 0) + 1);
  }

  give(id, count = 1) {
    this.copies.set(id, this.copies.get(id) - count);
    if (this.copies.get(id) === 0) this.copies.delete(id);
    this.given.set(id, (this.given.get(id) ?? 0) + count);
  }
}

describe('what a character has, as the sources of cards weigh it', () => {
  test('the copies given away count as still there; a card short of its top level for them may come back', () => {
    const [a, b, c, d] = CARDS;
    const have = cardHave([a, b, c, d], new Map([[a, TOP], [b, TOP - 2], [c, 1]]), new Map([[b, 2], [d, 1]]), content);
    assert.deepEqual([...have.had], [[a, TOP], [b, TOP], [c, 1], [d, 1]]);
    assert.deepEqual([have.owned, have.maxed, have.back, have.complete], [[a, b, c, d], [a, b], [b, d], false]);
    assert.equal(cardHave([a, b], new Map([[a, TOP + 3]]), new Map([[b, TOP]]), content).complete, true);
    assert.equal(cardHave([], new Map(), new Map(), content).complete, false);
  });

  test('giving copies away changes neither what is preferred nor a complete collection; a card new in the game does', () => {
    const mine = new Collection(CARDS, TOP);
    assert.equal(mine.have().complete, true);
    mine.give(CARDS[0], TOP);
    mine.give(CARDS[1]);
    assert.equal(mine.have().complete, true);
    assert.equal(cardHave([...CARDS, 'new-creature'], mine.copies, mine.given, content).complete, false);
  });
});

describe('a card given away comes no more often than any other', () => {
  test('the picker: exactly its place among all the cards of the source, and the preferred ones as before for a character that gave none away', () => {
    const pool = CARDS.slice(0, 10);
    const [gone, ...others] = pool;
    const steps = 1000;
    const picked = (have) => {
      const counts = Object.fromEntries([...pool, 'none'].map((id) => [id, 0]));
      for (let step = 0; step < steps; step += 1) counts[pickCard(pool, roll((step + 0.5) / steps), have) ?? 'none'] += 1;
      return counts;
    };
    // Every card done, one of them given away whole: one in ten, else none.
    const mine = new Collection(CARDS, TOP);
    mine.copies.delete(CARDS.at(-1));
    mine.give(gone, TOP);
    assert.equal(mine.have().complete, false);
    assert.deepEqual([picked(mine.have())[gone], picked(mine.have()).none], [steps / 10, (steps * 9) / 10]);
    // Two others never got: they share the rest, all alike.
    mine.copies.delete(others[0]);
    mine.copies.delete(others[1]);
    const shared = picked(mine.have());
    assert.deepEqual([shared[gone], shared[others[0]], shared[others[1]], shared.none], [100, 450, 450, 0]);
    // One given away with copies still to come: preferred as any it has, no more.
    const few = new Collection(CARDS, 2);
    few.give(gone);
    assert.ok(Object.values(picked(few.have())).every((count, index) => count === (index < pool.length ? steps / 10 : 0)));
    // A complete collection: every card alike, one given away too.
    const full = new Collection(CARDS, TOP);
    full.give(gone, 2);
    assert.ok(Object.values(picked(full.have())).every((count, index) => count === (index < pool.length ? steps / 10 : 0)));
  });

  test('the packs: at the plain odds of its rarity, whether the collection is complete or not, and never more', () => {
    const card = ofRarity('divine')[0];
    const packs = 30000;
    for (const missing of [[], ofRarity('common').slice(0, 20)]) {
      const mine = new Collection(CARDS, TOP);
      for (const id of missing) mine.copies.set(id, 1);
      mine.give(card);
      const have = mine.have();
      assert.equal(have.complete, missing.length === 0);
      let came = 0;
      for (let index = 0; index < packs; index += 1) if (packCards({ ...have, seed: `oddana:${index}`, count: 3 }, content).includes(card)) came += 1;
      const due = packs * plain(card);
      assert.ok(Math.abs(came - due) < 5 * Math.sqrt(due), `${came}, a powinno ok. ${due}`);
    }
  });

  test('a year of two packs a day: a card given away each time it comes is as rare as the plain odds make it', () => {
    const card = ofRarity('divine')[0];
    let came = 0;
    for (let year = 0; year < 10; year += 1) {
      const mine = new Collection(CARDS, TOP);
      const effects = new Collection(EFFECTS, TOP);
      mine.give(card);
      for (let pack = 0; pack < 730; pack += 1) {
        const opened = openPack({ cards: mine.have(), effects: effects.have(), seed: `rok:${year}:${pack}` }, content);
        assert.equal(opened.cards.length + (opened.effect ? 1 : 0), rules.pack.cards);
        if (opened.effect) effects.add(opened.effect);
        for (const id of opened.cards) {
          mine.add(id);
          if (id === card) {
            came += 1;
            mine.give(card);
          }
        }
      }
    }
    assert.ok(came / 10 < 2 * 730 * plain(card), `${came / 10} razy w roku`);
  });

  test('a resident\'s table and a tier\'s first win: one in all the cards they draw from', () => {
    const table = residentTables(content)[0];
    const deck = residentDeck(table);
    const mine = new Collection(CARDS, TOP);
    mine.give(deck[0], TOP);
    let came = 0;
    for (let index = 0; index < 6000; index += 1) if (residentWinCard({ ...mine.have(), table, first: true, seed: `stół:${index}` }, content) === deck[0]) came += 1;
    assert.ok(Math.abs(came - 6000 / deck.length) < 5 * Math.sqrt(6000 / deck.length), `${came}`);

    const tier = hostTier(5, content);
    const fitting = ofRarity(tier.firstWin.rarity);
    mine.give(fitting[0], mine.copies.get(fitting[0]) ?? 0);
    const { had, back } = mine.have();
    const wins = Array.from({ length: 6000 }, (_, index) => firstWinCard(tier, had, `stopień:${index}`, content, back));
    const due = 6000 / fitting.length;
    const back1 = wins.filter((id) => id === fitting[0]).length;
    assert.ok(Math.abs(back1 - due) < 5 * Math.sqrt(due), `${back1}, a powinno ok. ${due}`);
    // One of the rarity never got is still the first to come.
    mine.copies.delete(fitting[1]);
    const next = Array.from({ length: 600 }, (_, index) => firstWinCard(tier, mine.have().had, `stopień:${index}`, content, mine.have().back));
    assert.ok(next.every((id) => id === fitting[1] || id === fitting[0]));
    assert.ok(next.filter((id) => id === fitting[0]).length < 6 * (600 / fitting.length) + 10);
  });
});

describe('the packs of a character that only collects', () => {
  test('nothing past the top level while enough is missing, also once the effect cards are complete; then an effect card takes no place of a creature', () => {
    const mine = new Collection(CARDS, TOP);
    const missing = ofRarity('unique').slice(0, 12);
    for (const id of missing) mine.copies.set(id, 1);
    const effects = new Collection(EFFECTS, TOP);
    for (let index = 0; index < 300; index += 1) {
      const opened = openPack({ cards: mine.have(), effects: effects.have(), seed: `zbieracz:${index}` }, content);
      assert.equal(opened.effect, null);
      assert.ok(opened.cards.length === 3 && opened.cards.every((id) => missing.includes(id)));
    }
    // With an effect card still to come, one does in place of a creature.
    effects.copies.set(EFFECTS[0], 1);
    const some = Array.from({ length: 300 }, (_, index) => openPack({ cards: mine.have(), effects: effects.have(), seed: `zbieracz:${index}` }, content).effect).filter(Boolean);
    assert.ok(some.length > 40 && some.every((id) => id === EFFECTS[0]));
  });

  test('the whole collection to the top in two packs a day: within a year, at the pace of the missing cards alone', () => {
    const mine = new Collection(CARDS);
    const effects = new Collection(EFFECTS);
    let packs = 0;
    while (!mine.have().complete) {
      const opened = openPack({ cards: mine.have(), effects: effects.have(), seed: `od-zera:${packs}` }, content);
      packs += 1;
      for (const id of opened.cards) mine.add(id);
      if (opened.effect) effects.add(opened.effect);
    }
    const least = (CARDS.length * TOP) / 3;
    assert.ok(packs < 1.06 * least, `${packs} pakietów, najmniej ${least}`);
  });

  test('the same seed gives the same cards, and the number of draws never hangs on the collection', () => {
    const count = (have) => {
      let drawn = 0;
      const rng = createRng('ile');
      pickCard(CARDS, { ...rng, next: () => ((drawn += 1), rng.next()) }, have);
      return drawn;
    };
    const mine = new Collection(CARDS, TOP);
    mine.give(CARDS[3]);
    for (const have of [{}, mine.have(), new Collection(CARDS, 1).have()]) assert.equal(count(have), 1);
    const have = mine.have();
    assert.deepEqual(openPack({ cards: have, effects: {}, seed: 'ten-sam' }, content), openPack({ cards: have, effects: {}, seed: 'ten-sam' }, content));
  });
});
