// The Rdzeń by the Moc in the simplified mode (#341; src/engine/core-power.js,
// src/server/core.js): what the Rdzeń and each Artefakt add to the
// character's Moc, „Wchłoń najlepsze” and „Ulepsz najlepiej”, in the engine
// and through the API.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { artifactRoll, artifactUpgradeCost, bestAbsorb, bestUpgrades, corePowers, createRng, gearPower, generateItem, upgradedArtifact } from '../src/engine/index.js';
import { linesOf, playerAs } from '../tools/form-power.mjs';
import { content, newCharacter } from './helpers/content.js';
import { useServer } from './helpers/server.js';

// Artefakty of each kind: a fire one raises the damage and the main stat, an
// earth one the armour, a sacred one with Mana alone changes no Moc of a
// Wojownik, who has no HP out of mana.
const fire = (id, rarity = 'epic', upgrade = 0) => ({ id, element: 'fire', size: 'medium', rarity, traits: ['damage', 'main-stat'], ability: null, upgrade, spent: 0 });
const earth = (id, rarity = 'rare') => ({ id, element: 'earth', size: 'small', rarity, traits: ['armor'], ability: null, upgrade: 0, spent: 0 });
const large = (id) => ({ id, element: 'nature', size: 'large', rarity: 'epic', traits: ['hp', 'vitality'], ability: 'shield', upgrade: 0, spent: 0 });
const mana = (id) => ({ id, element: 'sacred', size: 'small', rarity: 'legendary', traits: ['mana'], ability: null, upgrade: 0, spent: 0 });

const character = newCharacter('warrior', { level: 60, classLevel: 60 });
const worn = ['sword', 'chainmail', 'helmet'].map((baseId) => generateItem({ baseId, level: 60, rarityId: 'rare' }, createRng(`core-power-${baseId}`), content));
const moc = (absorbed, gem = null) => gearPower({ ...character, core: absorbed.length > 0 ? { absorbed, gem } : null }, worn, content);

describe('the Rdzeń by the Moc (engine)', () => {
  test('what the Rdzeń and each Artefakt add; a Mana-only one adds nothing; the Skrytka by the free sockets', () => {
    const core = { open: true, shards: 50, gem: null, absorbed: [fire(1), mana(2)] };
    // The last one alike the first, at the same place in its rarity's range.
    const stored = [earth(3), large(4), mana(5), { ...earth(6), roll: artifactRoll(earth(3)) }];
    // Level 60: 6 sockets, 3 taken.
    const view = corePowers(character, worn, core, stored, 60, content);
    assert.equal(view.now, moc(core.absorbed));
    assert.ok(view.core > 0);
    assert.ok(view.absorbed[0].power > 0);
    assert.ok(view.absorbed[0].upgrade > 0 && view.absorbed[0].upgrade < view.absorbed[0].power);
    assert.equal(view.absorbed[1].power, 0);
    assert.equal(view.absorbed[1].upgrade, 0);
    assert.ok(view.stored[0].power > 0);
    assert.equal(view.stored[0].fits, true);
    assert.equal(view.stored[1].fits, true);
    assert.equal(view.stored[2].power, 0);
    // Two alike: counted once, the same.
    assert.equal(view.stored[3].power, view.stored[0].power);
    // Two of a kind at other places in the range (16.12.2026): counted apart,
    // the higher place adds more.
    const places = corePowers(character, worn, core, [{ ...earth(3), roll: 0 }, { ...earth(6), roll: 1 }], 60, content);
    assert.ok(places.stored[1].power > places.stored[0].power, JSON.stringify(places.stored));
    // A full Rdzeń: nothing fits.
    const full = corePowers(character, worn, { ...core, absorbed: [fire(1), fire(7), fire(8)] }, stored, 60, content);
    assert.ok(full.stored.every((one) => one.fits === false));
    // Without Artefakty the Rdzeń adds nothing.
    assert.equal(corePowers(character, worn, { open: true, shards: 0, absorbed: [] }, stored, 60, content).core, 0);
  });

  // The author, 26.12.2026: an Artefakt of Mana „nie zwiększy Mocy” of a
  // Druid. And beside it every other trait and ability the Moc had not seen.
  test('every trait that helps in a fight adds Moc to someone, Mana to whom it gives HP, Wola to nobody', () => {
    const one = (traits, more = {}) => ({ id: 1, element: 'none', size: 'small', rarity: 'epic', roll: 0, traits, ability: null, upgrade: 0, spent: 0, ...more });
    const empty = { open: true, shards: 0, gem: null, absorbed: [] };
    // The usual characters of the second evolution.
    const as = (id) => playerAs(linesOf(content).find((line) => line.id === id), 128, 0, content);
    const adds = ({ character: who, equipped }, artifact) => corePowers(who, equipped, empty, [artifact], 128, content).stored[0].power;
    const [warrior, mage, druid] = ['berserker', 'archmage', 'druid'].map(as);
    for (const { id } of content.labyrinth.core.traits) {
      const most = Math.max(...[warrior, mage, druid].map((who) => adds(who, one([id]))));
      if (id === 'will') assert.equal(most, 0, id);
      else assert.ok(most > 0, `${id}: ${most}`);
    }
    assert.ok(adds(druid, one(['mana'])) > 0);
    assert.equal(adds(warrior, one(['mana'])), 0);
    // A Przebicie only to whose blows it works in.
    assert.ok(adds(warrior, one(['armor-pierce'])) > 0 && adds(warrior, one(['magic-pierce'])) === 0);
    assert.ok(adds(mage, one(['magic-pierce'])) > 0 && adds(mage, one(['armor-pierce'])) === 0);
    for (const { id } of content.labyrinth.core.abilities) assert.ok(adds(warrior, one([], { size: 'large', ability: id })) > 0, id);
    // And the plan takes it for the Druid when there is nothing better.
    const plan = bestAbsorb(druid.character, druid.equipped, empty, [one(['mana']), one(['will'], { id: 2 })], 128, content);
    assert.deepEqual(plan.picks.map((pick) => pick.artifact.id), [1]);
  });

  test('„Wchłoń najlepsze” fills the free sockets with what raises the Moc, never with what Moc does not count', () => {
    const core = { open: true, shards: 0, gem: 'diamond', absorbed: [fire(1)] };
    const stored = [mana(2), earth(3, 'common'), earth(4, 'epic'), large(5), fire(6, 'common'), mana(7)];
    const plan = bestAbsorb(character, worn, core, stored, 60, content);
    const ids = plan.picks.map((pick) => pick.artifact.id);
    assert.ok(ids.length > 0);
    assert.ok(!ids.includes(2) && !ids.includes(7));
    const sockets = { small: 1, medium: 2, large: 3 };
    assert.ok(plan.picks.reduce((sum, pick) => sum + sockets[pick.artifact.size], 0) <= 4);
    assert.ok(plan.picks.every((pick) => pick.change > 0));
    assert.equal(plan.before, moc(core.absorbed, 'diamond'));
    assert.equal(plan.after, moc([...core.absorbed, ...plan.picks.map((pick) => pick.artifact)], 'diamond'));
    assert.ok(plan.after > plan.before);
    // The better of two alike first.
    assert.ok(ids.indexOf(4) < (ids.includes(3) ? ids.indexOf(3) : Infinity));
    // No free socket, or nothing that helps: no picks.
    assert.deepEqual(bestAbsorb(character, worn, { ...core, absorbed: [fire(1), fire(8), fire(9)] }, stored, 60, content).picks, []);
    assert.deepEqual(bestAbsorb(character, worn, core, [mana(2), mana(7)], 60, content).picks, []);
  });

  test('„Ulepsz najlepiej” spends the Odłamki where the Moc grows most, within what there is', () => {
    const core = { open: true, shards: 40, gem: null, absorbed: [fire(1), earth(2), mana(3)] };
    const plan = bestUpgrades(character, worn, core, content);
    assert.ok(plan.steps.length > 0);
    assert.ok(plan.cost <= 40 && plan.cost > 0);
    // Never the Mana-only one.
    assert.ok(!plan.steps.some((step) => step.id === 3));
    // Each step's Odłamki are its levels' costs, all together the plan's.
    let total = 0;
    const after = core.absorbed.map((artifact) => {
      const step = plan.steps.find((one) => one.id === artifact.id);
      if (!step) return artifact;
      assert.equal(step.from, 0);
      let one = artifact;
      let cost = 0;
      while ((one.upgrade ?? 0) < step.to) {
        cost += /** @type {number} */ (artifactUpgradeCost(one, content));
        one = upgradedArtifact(one, content);
      }
      assert.equal(step.cost, cost);
      total += cost;
      return one;
    });
    assert.equal(plan.cost, total);
    assert.equal(plan.before, moc(core.absorbed));
    assert.equal(plan.after, moc(after));
    assert.ok(plan.after >= plan.before);
    assert.ok(plan.steps.reduce((sum, step) => sum + step.change, 0) > 0);
    // No Odłamki, or nothing to upgrade: nothing.
    assert.deepEqual(bestUpgrades(character, worn, { ...core, shards: 0 }, content).steps, []);
    assert.deepEqual(bestUpgrades(character, worn, { ...core, absorbed: [mana(3)] }, content).steps, []);
    // Upgraded to the top, the levels stop there.
    const top = bestUpgrades(character, worn, { ...core, shards: 100000 }, content);
    assert.ok(top.steps.every((step) => step.to <= content.labyrinth.core.upgrade.max));
  });
});

describe('the Rdzeń by the Moc through the API', () => {
  const { call, db, signUp } = useServer({ LABYRINTH: 'on' });
  let cookie;
  let characterId;
  const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
  const coreRow = async () => JSON.parse((await (await db()).prepare('SELECT core FROM characters').first()).core);
  const store = async (artifact) => {
    const { id: _, ...data } = artifact;
    return (await (await db()).prepare('INSERT INTO core_artifacts (character_id, data, created_at) VALUES (?, ?, 0)').bind(characterId, JSON.stringify(data)).run()).meta.last_row_id;
  };
  const get = (path) => call('GET', path, { cookie });
  const post = (path, body) => call('POST', path, { cookie, body });

  beforeEach(async () => {
    ({ cookie } = await signUp('rdzen-moc'));
    await call('POST', '/api/character', { cookie, body: { name: 'Mocarny', classId: 'warrior', appearance: 'male' } });
    characterId = (await (await db()).prepare('SELECT id FROM characters').first()).id;
    await set('level = 40, class_level = 40');
  });

  test('the Rdzeń says its Moc only in the simplified mode; „Wchłoń najlepsze” absorbs the picks the sheet showed only', async () => {
    await set(`core = '{"open":true,"shards":0}'`);
    const strong = await store(fire(0, 'epic'));
    const useless = await store(mana(0));
    const plain = (await get('/api/core')).data.core;
    assert.equal(plain.power, undefined);
    assert.equal(plain.stored[0].power, undefined);
    assert.equal((await get('/api/core/best-absorb')).status, 403);
    await post('/api/character/simple', { on: true });
    const { core } = (await get('/api/core')).data;
    assert.ok(core.power.now > 0);
    assert.equal(core.power.core, 0);
    const byId = new Map(core.stored.map((one) => [one.id, one]));
    assert.ok(byId.get(strong).power > 0);
    assert.equal(byId.get(useless).power, 0);
    assert.equal(byId.get(strong).fits, true);
    const plan = await get('/api/core/best-absorb');
    assert.equal(plan.status, 200, JSON.stringify(plan.data));
    assert.deepEqual(
      plan.data.picks.map((pick) => pick.id),
      [strong],
    );
    assert.equal(plan.data.picks[0].name, 'Średni Artefakt ognia');
    assert.ok(plan.data.after > plan.data.before);
    // Other ids than the picks: nothing is absorbed.
    const wrong = await post('/api/core/best-absorb', { ids: [useless] });
    assert.equal(wrong.status, 409);
    assert.equal(wrong.data.error.code, 'picks_changed');
    assert.deepEqual((await coreRow()).absorbed ?? [], []);
    const done = await post('/api/core/best-absorb', { ids: [strong] });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    assert.deepEqual(
      done.data.core.absorbed.map((one) => one.id),
      [strong],
    );
    assert.deepEqual(
      done.data.core.stored.map((one) => one.id),
      [useless],
    );
    assert.equal(done.data.core.power.now, plan.data.after);
    assert.equal(done.data.character.combat.power, plan.data.after);
    assert.ok(done.data.core.power.core > 0);
    // Nothing better left.
    assert.deepEqual((await get('/api/core/best-absorb')).data.picks, []);
    assert.equal((await post('/api/core/best-absorb', { ids: [] })).status, 409);
  });

  test('„Ulepsz najlepiej” upgrades the levels the sheet showed only, for their Odłamki', async () => {
    const absorbed = [fire(901), mana(902)];
    await set(`core = ?`, JSON.stringify({ open: true, shards: 20, absorbed }));
    await post('/api/character/simple', { on: true });
    const { core } = (await get('/api/core')).data;
    assert.ok(core.absorbed[0].upgradePower > 0);
    assert.equal(core.absorbed[1].upgradePower, 0);
    const plan = await get('/api/core/best-upgrade');
    assert.equal(plan.status, 200, JSON.stringify(plan.data));
    const { steps, cost, shards, before, after } = plan.data;
    assert.equal(shards, 20);
    assert.deepEqual(
      steps.map((step) => [step.id, step.from]),
      [[901, 0]],
    );
    assert.ok(steps[0].to > 0 && cost <= 20);
    assert.ok(after >= before);
    const wrong = await post('/api/core/best-upgrade', { levels: { 901: steps[0].to + 1 } });
    assert.equal(wrong.status, 409);
    assert.equal(wrong.data.error.code, 'picks_changed');
    assert.equal((await coreRow()).shards, 20);
    const done = await post('/api/core/best-upgrade', { levels: { 901: steps[0].to } });
    assert.equal(done.status, 200, JSON.stringify(done.data));
    const row = await coreRow();
    assert.equal(row.shards, 20 - cost);
    assert.equal(row.absorbed[0].upgrade, steps[0].to);
    assert.equal(row.absorbed[0].spent, cost);
    assert.equal(row.absorbed[1].upgrade, 0);
    assert.equal(done.data.core.power.now, after);
  });
});
