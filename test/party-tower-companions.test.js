// The Wieża Przymierzy with companions alone (data/towers.json, size;
// src/server/towers.js, climbersFor; 10.11.2026, the author: „Wieża Drużyn
// niech będzie możliwa także z towarzyszami.”): at least two fighters on the
// character's side, players of its Drużyna and its companions from the
// Kwatery together, up to three; the players first, then the companions.
// The creatures' strength grows with every fighter, a companion's as a
// player's, by perFighter since the endless Wieże (1400 B), by its share of
// the character's Moc since #435.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { companionPower, gearPower, strengthAt, towerFight, towerFloor, towerGroupFactor, towerHelp, towerStrength } from '../src/engine/index.js';
import { encounterCombatants } from '../src/engine/hunt.js';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const party = content.towers.towers.find((tower) => tower.id === 'party');
const companion = (id, name) => ({ id, name, classId: 'warrior', level: 60, gear: [], traits: [], skills: [], relation: 0 });

describe('the Wieża Drużyn\'s rules in the data', () => {
  test('one player is enough, with at least two fighters and at most three', () => {
    assert.deepEqual(party.members, [1, 3]);
    assert.deepEqual(party.size, [2, 3]);
    assert.equal(party.companions, true);
    const solo = content.towers.towers.find((tower) => tower.id === 'solo');
    assert.deepEqual([solo.members, solo.size, solo.companions], [[1, 1], [1, 1], false]);
  });

  test('a companion makes the creatures stronger as a player does: perFighter by its share of the character\'s Moc, its whole at most (1400 B, #435)', () => {
    const climber = newCharacter('warrior', { level: 60, classLevel: 50 });
    const enemy = (extra) => towerFight({ character: climber, equipped: [], name: 'Wspinacz', floor: 3, seed: 'moc', ...extra }, content).fights[0].enemiesView[0].maxHp;
    const plan = towerFloor(3, content);
    const strength = towerStrength(3, content);
    const groupFactor = towerGroupFactor(plan.encounter.members, plan.level, content);
    const times = (extra) => towerHelp({ character: climber, equipped: [], ...extra }, content).times;
    const expected = (extra) => encounterCombatants(plan.encounter, content, { strength: strengthAt(plan.level, content.towers.strengthByLevel.party).map((own) => own * strength * times(extra)), outside: true, groupFactor })[0].maxHp;
    const partner = { character: newCharacter('cleric', { level: 60, classLevel: 50 }), equipped: [], name: 'Druh' };
    const ways = [{ companions: [companion('c1', 'Bratomir')] }, { companions: [companion('c1', 'Bratomir'), companion('c2', 'Dobrosław')] }, { partners: [partner], companions: [companion('c1', 'Bratomir')] }];
    for (const extra of ways) assert.equal(enemy(extra), expected(extra));
    // The players first, then the companions, each by its Moc against the
    // character's, by the numbers alone (`bare`: without what the skills of
    // a class or a form add).
    const bare = { bare: true };
    const own = gearPower(climber, [], content, bare);
    const { shares } = towerHelp({ character: climber, equipped: [], partners: [partner], companions: [companion('c1', 'Bratomir')] }, content);
    assert.deepEqual(shares, [Math.min(1, gearPower(partner.character, [], content, bare) / own), Math.min(1, companionPower(companion('c1', 'Bratomir'), { level: 60, classLevel: 50 }, content, null, bare) / own)]);
  });
});

describe('the Wieża Drużyn with companions through the API', () => {
  const { call, db, signUp } = useServer();
  const cookies = {};

  async function player(login, name) {
    ({ cookie: cookies[login] } = await signUp(login));
    await call('POST', '/api/character', { cookie: cookies[login], body: { name, classId: 'warrior', appearance: 'female' } });
    await (await db()).prepare('UPDATE characters SET level = 60, class_level = 50 WHERE name = ?').bind(name).run();
  }
  const as = (login, method, path, body) => call(method, path, { cookie: cookies[login], body });
  const hire = async (name, ...companions) =>
    (await db()).prepare('UPDATE characters SET settlement = ? WHERE name = ?').bind(JSON.stringify({ companions }), name).run();
  const partyTower = async (login) => (await as(login, 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'party');

  beforeEach(async () => {
    await player('samotna', 'Samotna');
  });

  test('alone, without a companion, the tower is shut and says what it needs', async () => {
    const shut = await partyTower('samotna');
    assert.match(shut.missing, /nie wchodzi się w pojedynkę/);
    assert.match(shut.missing, /co najmniej 1 z Twoich sprzymierzeńców albo towarzyszy z Kwater/);
    const entered = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', floor: 1 });
    assert.equal(entered.status, 409);
    assert.equal(entered.data.error.code, 'no_party');
    assert.equal(entered.data.error.message, shut.missing);
  });

  test('alone with a companion, the character goes in, and the companion fights beside it', async () => {
    await hire('Samotna', companion('c1', 'Bratomir'));
    const open = await partyTower('samotna');
    assert.equal(open.missing, null);
    assert.deepEqual(open.partners, []);
    assert.deepEqual(open.companions, ['Bratomir']);
    const entered = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    const { report } = entered.data;
    assert.deepEqual(report.tower.partners, []);
    assert.deepEqual(report.tower.companions, ['Bratomir']);
    assert.ok(report.fights[0].allies.some((unit) => unit.name === 'Bratomir'));
    // A wounded one too: the tower takes nobody's HP.
    await hire('Samotna', { ...companion('c1', 'Bratomir'), wounded: true });
    assert.equal((await partyTower('samotna')).missing, null);
  });

  test('two companions fill the places up to three; the Wieża Solo takes none', async () => {
    await hire('Samotna', companion('c1', 'Bratomir'), companion('c2', 'Dobrosław'), companion('c3', 'Gniewko'));
    assert.deepEqual((await partyTower('samotna')).companions, ['Bratomir', 'Dobrosław']);
    const solo = (await as('samotna', 'GET', '/api/towers')).data.towers.towers.find((tower) => tower.id === 'solo');
    assert.deepEqual([solo.partners, solo.companions, solo.missing], [[], [], null]);
  });

  test('the players of the Drużyna go first, the companions in the places left', async () => {
    await hire('Samotna', companion('c1', 'Bratomir'), companion('c2', 'Dobrosław'));
    await player('druh', 'Druh');
    const { data } = await as('samotna', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    const tower = await partyTower('samotna');
    assert.deepEqual(tower.partners.map((partner) => partner.name), ['Druh']);
    assert.deepEqual(tower.companions, ['Bratomir']);
    assert.equal(tower.missing, null);
    const entered = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', floor: 1 });
    assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
    assert.deepEqual([entered.data.report.tower.partners, entered.data.report.tower.companions], [['Druh'], ['Bratomir']]);
    // Two players and nobody hired: in all the same.
    await hire('Samotna');
    const players = await partyTower('samotna');
    assert.deepEqual([players.partners.map((partner) => partner.name), players.companions, players.missing], [['Druh'], [], null]);
  });

  // #325, the author, 13.12.2026: „Wieża Przymierzy powinna pozwalać
  // wybierać czy chcemy próbować ją podejmować z towarzyszami czy z
  // przymierzem, a nie ze trzeba wychodzic z przymierza zeby z towarzyszami
  // próbować”.
  test('in a Przymierze the character may go in with its companions alone, and the report keeps that way', async () => {
    await hire('Samotna', companion('c1', 'Bratomir'), companion('c2', 'Dobrosław'));
    // Without a Przymierze there is nothing to choose.
    assert.equal((await partyTower('samotna')).alone, null);
    await player('druh', 'Druh');
    const { data } = await as('samotna', 'POST', '/api/party/invite', { name: 'Druh' });
    await as('druh', 'POST', '/api/party/accept', { partyId: data.party.id });
    const tower = await partyTower('samotna');
    // `help`: how many times stronger each way makes the creatures, by the
    // helpers' Moc (towerHelp, #435): ×2 at most with two beside the character.
    const { help, ...way } = tower.alone;
    assert.deepEqual(way, { companions: ['Bratomir', 'Dobrosław'], missing: null });
    assert.ok(help > 1 && help <= 2, `${help}`);
    assert.ok(tower.help > 1 && tower.help <= 2, `${tower.help}`);
    // The Wieża Solo has no choice.
    const solo = (await as('samotna', 'GET', '/api/towers')).data.towers.towers.find((one) => one.id === 'solo');
    assert.equal(solo.alone, null);

    const alone = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', floor: 1, way: 'companions' });
    assert.equal(alone.status, 200, JSON.stringify(alone.data).slice(0, 300));
    const { report } = alone.data;
    assert.deepEqual([report.tower.partners, report.tower.companions, report.tower.way], [[], ['Bratomir', 'Dobrosław'], 'companions']);
    assert.ok(!report.fights[0].allies.some((unit) => unit.name === 'Druh'));
    // With the Przymierze, as before, and without a way: the same.
    const floor = (await partyTower('samotna')).top;
    const together = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', floor, way: 'party' });
    assert.equal(together.status, 200, JSON.stringify(together.data).slice(0, 300));
    assert.deepEqual([together.data.report.tower.partners, together.data.report.tower.companions, together.data.report.tower.way], [['Druh'], ['Bratomir'], undefined]);

    const wrong = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', way: 'alone' });
    assert.equal(wrong.status, 400);
    assert.equal(wrong.data.error.code, 'invalid_way');

    // Nobody hired: the Przymierze alone, with no choice.
    await hire('Samotna');
    assert.equal((await partyTower('samotna')).alone, null);
    const shut = await as('samotna', 'POST', '/api/towers/enter', { tower: 'party', way: 'companions' });
    assert.equal(shut.status, 409);
    assert.equal(shut.data.error.code, 'no_party');
  });
});
