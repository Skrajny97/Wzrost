// The chance to win the next floor of a Wieża (towerChance in
// src/engine/towers.js, GET /api/towers/chance in src/server/towers.js; a
// player's idea from Discord, the author, 13.12.2026: „liczenie
// prawdopodobieństwa pokonania danego poziomu”): the share of sample
// fights won with those who would go in now, each fight from its own seed.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { TOWER_CHANCE_MORE, TOWER_CHANCE_SAMPLES, towerChance } from '../src/engine/index.js';
import { strongClimber } from './helpers/climb.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const companion = (id, name) => ({ id, name, classId: 'warrior', level: 60, gear: [], traits: [], skills: [], relation: 0 });

describe('towerChance', () => {
  // Strong enough for the first hundred floors and more (helpers/climb.js),
  // and one without any gear, who wins no high floor.
  const { character: climber, equipped: gear } = strongClimber();
  const weak = newCharacter('warrior', { level: 60, classLevel: 50 });
  const chanceOn = (floor, extra = {}) => towerChance({ character: climber, equipped: gear, name: 'Wspinacz', floor, ...extra }, content);
  const mates = [companion('c1', 'Bratomir'), companion('c2', 'Dobrosław')];
  // The first floor between a sure win and a sure loss with those two beside
  // the climber: without gear they have a seventh of its Moc and count by it
  // since #435 (towerHelp), and the Wieża Przymierzy keeps the late game's
  // whole growth, so they lose some fights there, while the climber alone, in
  // the Wieża Solo, wins every one. (The 127th until 24.12.2026; looked for
  // since, as it moves with the strength of the characters and creatures.)
  const middle = (() => {
    for (let floor = 100; floor < 400; floor += 1) {
      const { won, fights } = chanceOn(floor, { companions: mates });
      if (fights === TOWER_CHANCE_SAMPLES && won > fights / 4 && won < (3 * fights) / 4) return floor;
    }
    throw new Error('no floor between a sure win and a sure loss');
  })();

  test('the same climbers always get the same chance', () => {
    assert.deepEqual(chanceOn(middle, { companions: mates }), chanceOn(middle, { companions: mates }));
  });

  test('a sure win and a sure loss stand on more fights, a chance between them on the first ones', () => {
    const all = TOWER_CHANCE_SAMPLES + TOWER_CHANCE_MORE;
    assert.deepEqual(chanceOn(1), { won: all, fights: all });
    assert.deepEqual(towerChance({ character: weak, equipped: [], name: 'Słaby', floor: 300 }, content), { won: 0, fights: all });
    const between = chanceOn(middle, { companions: mates });
    assert.equal(between.fights, TOWER_CHANCE_SAMPLES);
    assert.ok(between.won > 1 && between.won < TOWER_CHANCE_SAMPLES - 1, JSON.stringify(between));
  });

  test('companions beside the character count, as in the entry: the creatures grow with them', () => {
    assert.notDeepEqual(chanceOn(middle), chanceOn(middle, { companions: mates }));
  });
});

describe('GET /api/towers/chance', () => {
  const { call, db, signUp } = useServer();
  let cookie;

  beforeEach(async () => {
    ({ cookie } = await signUp('wspinacz'));
    await call('POST', '/api/character', { cookie, body: { name: 'Wspinacz', classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 60, class_level = 50 WHERE name = ?').bind('Wspinacz').run();
  });
  const chance = (query) => call('GET', `/api/towers/chance?${query}`, { cookie });

  test('the next floor of the Wieża Solo, the same when asked again', async () => {
    const first = await chance('tower=solo');
    assert.equal(first.status, 200, JSON.stringify(first.data).slice(0, 300));
    assert.equal(first.data.tower, 'solo');
    assert.equal(first.data.way, 'party');
    assert.equal(first.data.floor, 1);
    const { won, fights } = first.data.chance;
    assert.ok([TOWER_CHANCE_SAMPLES, TOWER_CHANCE_SAMPLES + TOWER_CHANCE_MORE].includes(fights));
    assert.ok(won >= 0 && won <= fights);
    assert.deepEqual((await chance('tower=solo')).data, first.data);
  });

  test('none while too few would go in; with a companion the Wieża Przymierzy has one too', async () => {
    const shut = await chance('tower=party&way=companions');
    assert.equal(shut.status, 200);
    assert.equal(shut.data.chance, null);
    await (await db()).prepare('UPDATE characters SET settlement = ? WHERE name = ?').bind(JSON.stringify({ companions: [companion('c1', 'Bratomir')] }), 'Wspinacz').run();
    const open = await chance('tower=party&way=companions');
    assert.equal(open.status, 200);
    assert.ok(open.data.chance.fights > 0);
  });

  test('an unknown tower or way is refused', async () => {
    const tower = await chance('tower=moon');
    assert.equal(tower.status, 400);
    assert.equal(tower.data.error.code, 'invalid_tower');
    const way = await chance('tower=party&way=alone');
    assert.equal(way.status, 400);
    assert.equal(way.data.error.code, 'invalid_way');
  });
});
