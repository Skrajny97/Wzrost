// „Szybka partia” and „Dokończ szybko” (1490 A, the author's choice,
// 5.12.2026, at a player's proposal: „Jeśli mam o wiele lepszą talię to po
// co mam z kimś grać jeśli wiem że wygram bez problemu? Szkoda czasu”):
// the game plays the player's deck as the decks that defend on the Arena
// are played, its cards laid against the rival's (autoTurn), its hero's
// skill and its effect cards where they pay (rivalSkill, rivalEffect from
// the player's side; src/engine/cards.js, smartTurn, playOut). Every turn it
// chooses passes the checks of a turn played by hand; the match always
// ends; it plays the hero's skill and the effect cards, and wins more than
// the game's own move without them. Through the API: Szczęsny's match, a
// resident's and the Arena's played to their end at once, paid as matches
// played by hand, with their rounds' course and last board; two taps play
// one; no match, nothing to play.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { autoTurn, courseView, hostTiers, hostTier, newMatch, playOut, playTurn, residentTable, smartTurn, tierStake, turnBlock } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const rules = content.cards;
const heroes = rules.heroes.map((hero) => hero.id);
const effects = (rules.effects?.cards ?? []).slice(0, rules.effects?.slots ?? 0).map((one) => ({ id: one.id, level: 3 }));
const deckOf = (rival) => rival.cards.map((card) => ({ id: card.monster, level: card.level }));

// A match of the player's `deck` with `hero` and the effect cards against a rival's table.
const matchOf = (seed, deck, hero, rival) =>
  newMatch({ seed, me: { cards: deck, hero: { classId: hero, stage: 2 }, effects }, foe: { cards: deckOf(rival), smart: rival.smart, effects: rival.effects ?? [] } }, content);

describe('Szybka partia: the game plays the player\'s deck (1490 A)', () => {
  test('every turn it chooses passes the checks of a turn played by hand, every hero\'s skill and effect card among them, and the match ends', () => {
    const tiers = hostTiers(content);
    let skills = 0;
    let played = 0;
    const kinds = new Set();
    for (const [index, hero] of heroes.entries()) {
      for (const tier of tiers) {
        let match = matchOf(`quick:${hero}:${tier.number}`, deckOf(tiers[Math.min(index % tiers.length, tiers.length - 1)]), hero, tier);
        for (let turns = 0; !match.result; turns += 1) {
          assert.ok(turns <= rules.roundCap, 'partia się kończy');
          const turn = smartTurn(match, content);
          assert.equal(turnBlock(match, turn, content), null, `${hero}, stopień ${tier.number}, runda ${match.round}: ${JSON.stringify(turn)}`);
          match = playTurn(match, turn, content);
          if (match.last?.skill) {
            skills += 1;
            kinds.add(match.last.skill.kind);
          }
          if (match.last?.effect) played += 1;
        }
      }
    }
    assert.ok(skills > 0 && played > 0, `umiejętności ${skills}, karty efektów ${played}`);
    assert.deepEqual([...kinds].sort(), [...new Set(rules.heroes.map((hero) => hero.kind))].sort());
  });

  test('it wins more than the game\'s own move, which lays the same cards with no skill and no effect card', () => {
    const tiers = hostTiers(content);
    let quick = 0;
    let plain = 0;
    for (let seed = 0; seed < 30; seed += 1) {
      for (const [index, tier] of tiers.entries()) {
        if (index === 0) continue;
        const deck = deckOf(tiers[index - 1]);
        const hero = heroes[seed % heroes.length];
        if (playOut(matchOf(`duel:${seed}:${index}`, deck, hero, tier), content).match.result === 'won') quick += 1;
        let match = matchOf(`duel:${seed}:${index}`, deck, hero, tier);
        while (!match.result) match = playTurn(match, autoTurn(match, content), content);
        if (match.result === 'won') plain += 1;
      }
    }
    assert.ok(quick > plain, `szybka partia ${quick}, ruch gry ${plain}`);
  });

  test('playOut ends the match from any round, with each round\'s account; courseView names the cards beaten and what was played', () => {
    const tier = hostTier(2, content);
    let match = matchOf('course', deckOf(hostTier(3, content)), 'mage', tier);
    match = playTurn(match, autoTurn(match, content), content);
    const { match: end, rounds } = playOut(match, content);
    assert.ok(end.result);
    assert.equal(rounds.length, end.round - 1);
    assert.deepEqual(
      rounds.map((round) => round.round),
      Array.from({ length: rounds.length }, (_, index) => index + 2),
    );
    const course = courseView(end, rounds, content);
    const beaten = course.flatMap((round) => [...round.beaten.me, ...round.beaten.foe]);
    assert.equal(beaten.length, rounds.reduce((sum, round) => sum + round.beaten.me.length + round.beaten.foe.length, 0));
    assert.ok(beaten.every((name) => typeof name === 'string' && name.length > 0));
    assert.ok(course.every((round) => ['skill', 'rivalSkill', 'effect', 'rivalEffect'].every((key) => round[key] === null || typeof round[key] === 'string')));
    // A match over stays as it is.
    assert.deepEqual(playOut(end, content), { match: end, rounds: [] });
  });
});

describe('Szybka partia through the API (1490 A)', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', CARDS: 'on' });
  let cookie;
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql} WHERE name = 'Szybka'`).bind(...binds).run();
  const row = async () => (await db()).prepare("SELECT * FROM characters WHERE name = 'Szybka'").first();
  const start = (body) => call('POST', '/api/cards/match', { cookie, body });
  const quick = () => call('POST', '/api/cards/quick', { cookie });
  const state = async () => JSON.parse((await (await db()).prepare('SELECT state FROM card_matches WHERE result IS NULL').first()).state);
  const setState = async (next) => (await db()).prepare('UPDATE card_matches SET state = ? WHERE result IS NULL').bind(JSON.stringify(next)).run();

  beforeEach(async () => {
    ({ cookie } = await signUp('szybka'));
    await call('POST', '/api/character', { cookie, body: { name: 'Szybka', classId: 'warrior', appearance: 'female' } });
    await set('level = 64, class_level = 64, gold = 100000');
    assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
  });

  test('no match, nothing to play; a staked match played at once pays as one played by hand, with its course and last board', async () => {
    assert.deepEqual([(await quick()).status, (await quick()).data.error.code], [409, 'no_match']);
    const tier = hostTier(1, content);
    const stake = tierStake(tier, 64, content);
    assert.equal((await start({ tier: 1, staked: true })).status, 200);
    // The rival's cards weakened: the player's deck wins.
    const match = await state();
    for (const card of match.foe.cards) {
      card.attack = 1;
      card.life = 1;
      card.max = 1;
    }
    await setState(match);
    const [one, two] = await Promise.all([quick(), quick()]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    const answer = one.status === 200 ? one : two;
    const { end, played, cards } = answer.data;
    assert.equal(end.result, 'won');
    assert.equal(end.mode, 'staked');
    assert.equal(end.gold, 2 * stake);
    assert.ok(end.daily > 0);
    assert.equal(end.card !== null || end.cardGold > 0, true);
    assert.ok(Array.isArray(end.course) && end.course.length === end.rounds);
    assert.ok(end.course.some((round) => round.beaten.foe.length > 0));
    assert.equal(played.result, 'won');
    assert.equal(played.foe.lines.length, 3);
    assert.equal(cards.match, null);
    assert.equal(cards.staked.today, 1);
    assert.equal(cards.last.result, 'won');
    assert.equal((await row()).gold, 100000 - stake + 2 * stake + end.daily + (end.cardGold ?? 0));
  });

  test('„Dokończ szybko” after turns played by hand, and a training match at a resident\'s table: nothing paid, nothing counted', async () => {
    const jagna = residentTable('herbalist', content);
    assert.ok(jagna);
    assert.equal((await start({ resident: 'herbalist', staked: false })).status, 200);
    const match = await state();
    const first = autoTurn(match, content);
    assert.equal((await call('POST', '/api/cards/turn', { cookie, body: first })).status, 200);
    const answer = await quick();
    assert.equal(answer.status, 200, JSON.stringify(answer.data).slice(0, 300));
    assert.equal(answer.data.end.mode, 'training');
    assert.equal(answer.data.end.resident, 'herbalist');
    assert.deepEqual([answer.data.end.gold, answer.data.end.daily, answer.data.end.card], [0, 0, null]);
    assert.equal(answer.data.end.course[0].round, 2);
    assert.equal((await row()).gold, 100000);
    assert.equal(answer.data.cards.staked.today, 0);
    assert.equal(answer.data.cards.match, null);
  });
});

describe('Szybka partia on the Arena\'s Karty (1490 A)', () => {
  const { call, db, signUp } = useServer({ SETTLEMENT: 'on', ARENA: 'on', CARDS: 'on' });
  const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
  const first = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).first();

  async function player(login, name, classId) {
    const { cookie } = await signUp(login);
    await call('POST', '/api/character', { cookie, body: { name, classId, appearance: 'female' } });
    await run('UPDATE characters SET level = 30, class_level = 30, tutorial = NULL WHERE name = ?', name);
    assert.equal((await call('POST', '/api/cards/starter', { cookie })).status, 200);
    const { id } = await first('SELECT id FROM characters WHERE name = ?', name);
    return { cookie, id };
  }

  test('a match with a rival played at once: both ratings move as for one played by hand, its course and last board with the end', async () => {
    const ala = await player('szybkaala', 'Ala', 'warrior');
    const bolek = await player('szybkibolek', 'Bolek', 'mage');
    const quick = () => call('POST', '/api/cards/arena/quick', { cookie: ala.cookie });
    assert.equal((await call('GET', '/api/cards/arena', { cookie: ala.cookie })).status, 200);
    assert.equal((await quick()).data.error.code, 'no_match');
    assert.equal((await call('POST', '/api/cards/arena/match', { cookie: ala.cookie, body: { rivalId: bolek.id } })).status, 200);
    const [one, two] = await Promise.all([quick(), quick()]);
    assert.deepEqual([one.status, two.status].sort(), [200, 409]);
    const { end, played, arena } = (one.status === 200 ? one : two).data;
    assert.ok(['won', 'lost', 'drawn'].includes(end.result));
    assert.equal(end.rival.name, 'Bolek');
    assert.equal(end.rounds, played.round);
    assert.ok(Array.isArray(end.course) && end.course.length >= 1);
    assert.equal(arena.match, null);
    assert.equal((await first('SELECT rating FROM card_arena_ratings WHERE character_id = ?', ala.id)).rating, end.after);
    assert.equal((await first('SELECT COUNT(*) AS n FROM card_arena_results')).n, 1);
  });
});
