// The Bractwa module around its glade (#366): the Świat, what the page gets
// of the Teren Bractw, its dot, and that the brotherhoods' standings, their
// rewards and the residents' relations are the same with it as without it.
// The glade itself is in the brotherhood-*.test.js, the privileges of its oak
// in oak-privileges.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, test } from 'node:test';

import { overlayTexts } from '../src/engine/overlay.js';
import { standingRewardsDue, withBrotherhoodsModule } from '../src/engine/index.js';
import { content as built } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const english = JSON.parse(readFileSync(new URL('../data/en/settlement.json', import.meta.url), 'utf8'));

test('the module lays only words over the Osada: those of the reputation the Bractwa have with it, and the wanted posters’', () => {
  const { brotherhoodsModule, ...before } = built.settlement;
  assert.deepEqual(withBrotherhoodsModule(before), before);
  const texts = (value, path = '') => (typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, one]) => texts(one, `${path}.${key}`)) : []);
  const plain = new Map(texts(built.settlement));
  const changed = texts(withBrotherhoodsModule(built.settlement)).filter(([path, text]) => plain.get(path) !== text);
  assert.deepEqual(changed.map(([path]) => path).sort(), ['.brotherhoodsPanel.perks.quality', '.brotherhoodsPanel.perks.special', '.residents.8.story', '.wanted.texts.claimed', '.wanted.texts.footer', '.wanted.texts.trophy.0', '.wanted.texts.trophyReward']);
  assert.ok(changed.filter(([path]) => !path.includes('trophy')).every(([, text]) => /reputacj/i.test(text)));
  // As the server gives them, in both languages.
  for (const [language, reputation] of [['pl', /reputacj/i], ['en', /reputation/i]]) {
    const { claimed } = withBrotherhoodsModule(language === 'pl' ? built.settlement : overlayTexts(built.settlement, english)).wanted.texts;
    assert.match(claimed, reputation, language);
    assert.match(claimed, /\{gold\}.*\{time\}.*\{reputation\}/, language);
  }
  // Every master tells as many chapters as the glade has hearts for.
  for (const master of brotherhoodsModule.masters) assert.equal(master.chapters.length, built.brotherhoodPlace.tales.hearts.length, master.id);
});

describe('the Bractwa module through the API', () => {
  for (const on of [true, false]) {
    describe(on ? 'with BROTHERHOODS on' : 'with BROTHERHOODS off', () => {
      const { call, db, signUp } = useServer({ PROFESSIONS: 'on', CRAFTING: 'on', SETTLEMENT: 'on', ...(on && { BROTHERHOODS: 'on' }) });
      let cookie;
      // With the module, earned on the glade: what was before it is another matter (fresh-start.test.js).
      const repute = async (reputation, rewarded) => (await db()).prepare('UPDATE characters SET settlement = ?').bind(JSON.stringify({ reputation, ...(rewarded && { rewarded }), ...(on && { before: { reputation: {} } }) })).run();
      const row = async () => (await db()).prepare('SELECT * FROM characters').first();

      beforeEach(async () => {
        ({ cookie } = await signUp('polana'));
        await call('POST', '/api/character', { cookie, body: { name: 'Wiesław', classId: 'warrior', appearance: 'male' } });
        await (await db()).prepare('UPDATE characters SET level = 25, class_level = 25, tutorial = NULL').run();
      });

      test('Przyjaciel stays the last standing, with nothing more to take past it', async () => {
        await repute({ merchants: 9000 }, { merchants: 4 });
        const { brotherhoods } = (await call('GET', '/api/settlement', { cookie })).data.settlement;
        const merchants = brotherhoods.find((one) => one.id === 'merchants');
        assert.deepEqual([merchants.standing.id, merchants.standing.next, merchants.reward], ['friend', null, null]);
        assert.equal(standingRewardsDue('merchants', 9000, 4, built), null);
        assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'merchants' } })).status, 409);
      });

      test('the seats, the chapters’ trials and the Kontrakty are gone', async () => {
        assert.equal((await call('GET', '/api/brotherhoods', { cookie })).status, 404);
        assert.equal((await call('POST', '/api/brotherhoods/chapter', { cookie, body: { master: 'wiesna' } })).status, 404);
        assert.equal((await call('GET', '/api/brotherhoods/contracts', { cookie })).status, 404);
        const { groups } = (await call('GET', '/api/achievements', { cookie })).data.achievements ?? {};
        assert.ok(!(groups ?? []).some((group) => group.id === 'brotherhoods'));
      });

      test('the Świat: the glade for the page, and the Teren Bractw’s dot apart from the Osada’s', async () => {
        const glade = (await call('GET', '/api/content')).data.brotherhoodsGlade;
        const character = async () => (await call('GET', '/api/character', { cookie })).data.character;
        if (!on) {
          // Without the module the Osada's tab stays as it was.
          assert.equal(glade, null);
          const plain = await character();
          assert.deepEqual(['brotherhoodsWaiting' in plain, 'osadaWaiting' in plain], [false, false]);
          return;
        }
        const { glade: words, huntingGround } = built.settlement.brotherhoodsModule;
        assert.deepEqual(glade, { name: words.name, huntingGround: { name: huntingGround.name, description: huntingGround.description }, rules: built.brotherhoodWords.rules });
        assert.equal(glade.rules.length, 6);
        await repute({ herbalists: 0 });
        // The glade not seen yet: the Teren Bractw's dot, not the Osada's own, and the tab's.
        const ready = await character();
        assert.deepEqual([ready.brotherhoodsWaiting, ready.osadaWaiting, ready.settlementWaiting], [true, false, true]);
        // A standing's reward waits on the Teren Bractw, where the standings are with the module.
        await call('GET', '/api/brotherhoods/place', { cookie });
        await (await db()).prepare("UPDATE brotherhood_places SET state = json_set(state, '$.waits', NULL, '$.feastFood', json('false'))").run();
        assert.deepEqual([(await character()).brotherhoodsWaiting, (await character()).osadaWaiting], [false, false]);
        await repute({ herbalists: 60 });
        assert.deepEqual([(await character()).brotherhoodsWaiting, (await character()).osadaWaiting], [true, false]);
        assert.equal((await call('POST', '/api/settlement/brotherhoods/reward', { cookie, body: { brotherhood: 'herbalists' } })).status, 200);
        assert.deepEqual([(await character()).brotherhoodsWaiting, (await character()).osadaWaiting], [false, false]);
      });

      test('the character’s feats count the gold of sales to Jagna and an exploration’s minutes and creatures', async () => {
        await repute({ herbalists: 0 });
        const herb = built.herbs[0].id;
        await (await db()).prepare('UPDATE characters SET herbs = ?').bind(JSON.stringify({ [herb]: 10 })).run();
        const sold = await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb, count: 4 } });
        assert.equal(sold.status, 200, JSON.stringify(sold.data));
        assert.equal(JSON.parse((await row()).feats).sales, sold.data.sold.gold);
        // A sale refused counts nothing.
        assert.equal((await call('POST', '/api/settlement/herbalist', { cookie, body: { kind: 'herb', id: herb, count: 40 } })).status, 409);
        assert.equal(JSON.parse((await row()).feats).sales, sold.data.sold.gold);
        const area = built.regions[0].areas?.[0]?.id ?? built.areas[0].id;
        assert.equal((await call('POST', '/api/hunts', { cookie, body: { areaId: area, minutes: 30 } })).status, 201);
        await (await db()).prepare("UPDATE activities SET started_at = started_at - 86400000, ends_at = ?, seed = 'test-seed'").bind(Date.now() - 1).run();
        const report = await call('POST', '/api/hunts/claim', { cookie });
        assert.equal(report.status, 200, JSON.stringify(report.data));
        const after = JSON.parse((await row()).feats);
        assert.equal(after.huntMinutes, 30);
        assert.ok(after.monsters > 0, JSON.stringify(after));
        assert.equal(after.rare ?? 0, report.data.report.fights.filter((fight) => fight.won === true && (fight.elite || fight.champion)).length);
      });
    });
  }
});
