// Trophies won in fights through the API (#343, 1870 A), with the Bractwa
// module (BROTHERHOODS): the Sala prób's last fight is its place's elite,
// which always leaves its trophy; the trophy goes into the record of
// discoveries, the report says so, and the Encyklopedia shows it won.
// Without the module nothing of it: no trophy falls, no tab Trofea, and the
// Sala trofeów counts the families known in full, as before. The names are
// synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import { trophyKey } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

for (const on of [true, false]) {
  describe(`trophies through the API, ${on ? 'with' : 'without'} the Bractwa module`, () => {
    const { call, db, signUp } = useServer({ SETTLEMENT: 'on', FORTRESS: 'on', ...(on && { BROTHERHOODS: 'on' }) });
    let cookie;

    const set = async (sql, ...binds) => (await db()).prepare(`UPDATE characters SET ${sql}`).bind(...binds).run();
    const row = async () => (await db()).prepare('SELECT * FROM characters').first();

    beforeEach(async () => {
      ({ cookie } = await signUp('trofeistka'));
      await call('POST', '/api/character', { cookie, body: { name: 'Trofeistka', classId: 'warrior', appearance: 'female' } });
      // Far stronger than the place the Sala prób opens next, so that the
      // trial is won.
      await set(`level = 200, class_level = 30, tutorial = NULL, met = '["wolf"]', gold = 100000, points = ?`, JSON.stringify({ strength: 500, vitality: 500, endurance: 500, dexterity: 200 }));
      // And at its full HP, so that the trial is won whatever the draw: with
      // no Witalność and the 540 HP of a new character the elite once won
      // (the deploy of 0.8.23).
      const { maxHp } = (await call('GET', '/api/character', { cookie })).data.character;
      await set('hp = ?, hp_at = ?', maxHp, Date.now());
    });

    // Each test for the game with the module, or for the game without it.
    const onlyOn = on ? test : () => {};
    const onlyOff = on ? () => {} : test;
    const stones = Object.values(content.monstersById)
      .filter((monster) => monster.family === 'stone' && !content.eventFoesById[monster.id])
      .map((monster) => monster.id);

    onlyOn("the Sala prób's elite leaves its trophy for the Encyklopedia, and the report says so", async () => {
      const entered = await call('POST', '/api/settlement/trial-hall', { cookie });
      assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
      const { report } = entered.data;
      assert.equal(report.hall.won, true, JSON.stringify(report.fights.map((fight) => [fight.won, fight.hpBefore, fight.hpAfter, fight.enemies.map((enemy) => enemy.level)])));
      const elite = content.areas.find((area) => area.id === report.hall.areaId).elite;
      assert.ok(elite, report.hall.areaId);
      const discovered = JSON.parse((await row()).discovered ?? '{}');
      assert.equal(discovered[trophyKey(elite)], 1);
      // Every trophy won is of a creature beaten there, and the report names them.
      const beaten = new Set(report.fights.flatMap((fight) => fight.enemies.map((enemy) => enemy.monsterId)));
      const won = Object.keys(discovered).filter((key) => key.startsWith('trophy:')).map((key) => key.slice('trophy:'.length));
      assert.ok(won.every((id) => beaten.has(id)), won.join(', '));
      const line = report.system.find((text) => text.includes(content.trophyByMonster[elite].name));
      assert.ok(line, report.system.join(' | '));
      const encyclopedia = await call('GET', '/api/encyclopedia', { cookie });
      assert.equal(encyclopedia.status, 200);
      const after = JSON.parse((await row()).discovered ?? '{}');
      assert.equal(encyclopedia.data.encyclopedia.trophies.found, Object.keys(after).filter((key) => key.startsWith('trophy:')).length);
      assert.ok(encyclopedia.data.encyclopedia.trophies.found >= won.length);
    });

    onlyOn('the content has the trophies, the tab Trofea after the Bestiariusz and the Sala trofeów of trophies', async () => {
      const game = await call('GET', '/api/content');
      assert.equal(game.data.trophies.length, content.trophies.length);
      assert.equal(game.data.buildings.find((building) => building.id === 'trophy-hall')?.description, content.settlement.brotherhoodsModule.trophies.hall.description);
      const encyclopedia = await call('GET', '/api/encyclopedia', { cookie });
      assert.equal(encyclopedia.data.encyclopedia.tabs[1].id, 'trophies');
      assert.equal(encyclopedia.data.encyclopedia.trophies.all, content.trophies.length);
    });

    onlyOn('a family the Sala trofeów counted before the module gives all its trophies; meeting creatures alone gives none', async () => {
      await set('met = ?', JSON.stringify(stones));
      const met = await call('GET', '/api/character', { cookie });
      assert.deepEqual(met.data.character.trophies, []);
      assert.equal(JSON.parse((await row()).discovered ?? '{}')['family:stone'], undefined);
      await set('discovered = ?', JSON.stringify({ 'family:stone': 1 }));
      const kept = await call('GET', '/api/character', { cookie });
      assert.deepEqual([...kept.data.character.trophies].sort(), [...stones].sort());
      const after = JSON.parse((await row()).discovered);
      for (const id of stones) assert.equal(after[`trophy:${id}`], 1);
    });

    onlyOff('without the module no creature leaves a trophy, the Encyklopedia has no Trofea and the Sala trofeów counts families', async () => {
      const entered = await call('POST', '/api/settlement/trial-hall', { cookie });
      assert.equal(entered.status, 200, JSON.stringify(entered.data).slice(0, 300));
      assert.equal(entered.data.report.hall.won, true);
      const discovered = JSON.parse((await row()).discovered ?? '{}');
      assert.deepEqual(Object.keys(discovered).filter((key) => key.startsWith('trophy:')), []);
      assert.ok(!entered.data.report.system.some((text) => text.includes('w Encyklopedii:')), entered.data.report.system.join(' | '));
      const encyclopedia = await call('GET', '/api/encyclopedia', { cookie });
      assert.ok(!encyclopedia.data.encyclopedia.tabs.some((tab) => tab.id === 'trophies'));
      assert.equal(encyclopedia.data.encyclopedia.trophies, undefined);
      assert.ok(encyclopedia.data.encyclopedia.potions.chests.length > 0);
      const game = await call('GET', '/api/content');
      assert.deepEqual(game.data.trophies, []);
      assert.match(game.data.buildings.find((building) => building.id === 'trophy-hall')?.description ?? '', /Rodziny stworów poznane w całości/);
      assert.ok(game.data.regions.every((region) => region.dangers.every((danger) => danger.trophy === undefined)));
      // Met in full, a family is written down for the Sala, as before; no trophies.
      await set('met = ?', JSON.stringify(stones));
      const character = await call('GET', '/api/character', { cookie });
      assert.deepEqual(character.data.character.trophies, []);
      assert.equal(JSON.parse((await row()).discovered ?? '{}')['family:stone'], 1);
    });
  });
}
