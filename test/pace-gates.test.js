// Every gate of the game that asks a level, walked over the API on both paces
// (data/pace.json; DECISIONS.md, „Tempo serwera w jednym miejscu”): one level
// below its opening the server refuses, at its level it does not, whatever
// else it may still want. Server 0 is the game as it is, server 1 opens the
// Osada in modules. The levels themselves are in test/pace.test.js. The names
// are synthetic.

import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';

import * as e from '../src/engine/index.js';
import { loadData } from '../tools/validate-data.mjs';
import { useServer } from './helpers/server.js';

const raw = loadData();
const VARS = { SETTLEMENT: 'on', ARENA: 'on', LABYRINTH: 'on', CARDS: 'on', TEAM_ARENA: 'on', INVASIONS: 'on', FRIEND_DUELS: 'on', FORTRESS: 'on', ANDRZEJKI: 'test' };

// What each gate guards: the request, and where its opening stands. `opens`: a
// place of the Osada's board, an unlock's id, or the level itself.
const place = (id) => (content) => e.placeUnlock(id, content);
const unlock = (id) => (content) => content.unlocksById[id];
const profession = (id) => (content) => ({ level: e.professionUnlockLevel(content.professionsById[id], content) });
const level = (read) => (content) => ({ level: read(content) });
// An exploration refused in the end for its healing mark, past all its gates.
const TRIP = { areaId: 'windfalls-edge', minutes: 10, healBelow: 'x' };
const GATES = {
  // The Osada itself, then its board, module by module.
  'the Osada': [unlock('settlement'), 'GET', '/api/settlement'],
  'the Duch budowniczego': [unlock('settlement'), 'POST', '/api/camp/sell', { resource: 'wood', amount: 0 }],
  'an order rejected': [place('board'), 'POST', '/api/settlement/reject', { orderId: 'x' }],
  'an order drawn anew': [place('board'), 'POST', '/api/settlement/reroll', { orderId: 'x' }],
  'an order delivered': [place('board'), 'POST', '/api/settlement/deliver', { orderId: 'x' }],
  'a wanted poster': [place('board'), 'POST', '/api/settlement/wanted', { posterId: 'x' }],
  'a poster drawn anew': [place('board'), 'POST', '/api/settlement/wanted/reroll', { posterId: 'x' }],
  'herbs sold to Jagna': [place('herbalist'), 'POST', '/api/settlement/herbalist', { kind: 'x' }],
  'herbs bought from Jagna': [place('herbalist'), 'POST', '/api/settlement/herbalist/buy', { id: 'x' }],
  'materials sold to Wszebor': [place('tannery'), 'POST', '/api/settlement/tannery', { key: 'x' }],
  'materials bought from Wszebor': [place('tannery'), 'POST', '/api/settlement/tannery/buy', { key: 'x' }],
  'a material stitched': [place('tannery'), 'POST', '/api/settlement/tannery/stitch', { key: 'x' }],
  'the scrolls of the Kuźnia': [place('forge'), 'POST', '/api/settlement/forge/scrolls', { count: 0 }],
  'an item reforged to a higher rarity': [place('forge'), 'POST', '/api/settlement/forge/raise', { itemId: 0 }],
  'a mug at the Karczma': [place('tavern'), 'POST', '/api/settlement/tavern', {}],
  'a companion hired': [place('tavern'), 'POST', '/api/settlement/hire', { id: 'x' }],
  'the candidates drawn anew': [place('tavern'), 'POST', '/api/settlement/redraw', {}],
  'a companion sent away': [place('tavern'), 'POST', '/api/settlement/dismiss', { id: 'x' }],
  'a companion called back': [place('tavern'), 'POST', '/api/settlement/recall', { id: 'x' }],
  'a companion dressed': [place('tavern'), 'POST', '/api/settlement/equip', { id: 'x' }],
  'a companion dressed best': [place('tavern'), 'POST', '/api/settlement/best', { id: 'x' }],
  'the best for a companion looked at': [place('tavern'), 'GET', '/api/settlement/best?id=x'],
  'an item tried on a companion': [place('tavern'), 'GET', '/api/settlement/companion-preview?id=x'],
  'an item taken off a companion': [place('tavern'), 'POST', '/api/settlement/unequip', { id: 'x' }],
  'an item of a companion on the Kowadło': [place('tavern'), 'POST', '/api/settlement/companion-upgrade', { id: 'x' }],
  'a companion told to stay': [place('tavern'), 'POST', '/api/settlement/companion-stay', { id: 'x' }],
  'a gift of a companion': [place('tavern'), 'POST', '/api/settlement/gift', { id: 'x' }],
  'a talk with a companion': [place('tavern'), 'POST', '/api/settlement/talk', { id: 'x' }],
  'a talk with them all': [place('tavern'), 'POST', '/api/settlement/talk-all', {}],
  'the Kwatery built': [place('tavern'), 'POST', '/api/camp/build', { buildingId: 'quarters' }, [400]],
  'the Salon Gier': [place('casino'), 'GET', '/api/settlement/casino'],
  'a ticket of the Loteria': [place('casino'), 'POST', '/api/settlement/casino/ticket', {}],
  'the Koło Fortuny': [place('casino'), 'POST', '/api/settlement/casino/spin', { stake: -1 }],
  'the Jednoręki bandyta': [place('casino'), 'POST', '/api/settlement/casino/bandit', { stake: -1 }],
  'the Talia Systemu': [place('casino'), 'GET', '/api/cards'],
  'a match with Szczęsny': [place('casino'), 'POST', '/api/cards/match', { tier: 99 }],
  'a live match of cards': [place('casino'), 'GET', '/api/cards/duel'],
  'the Targowisko': [place('market'), 'GET', '/api/market'],
  'an offer put up': [place('market'), 'POST', '/api/market/list', {}],
  'an offer weighed': [place('market'), 'GET', '/api/market/power?offerId=1'],
  'an affix reforged': [place('enchanter'), 'POST', '/api/settlement/reforge', { itemId: 0 }],
  'an affix chosen': [place('enchanter'), 'POST', '/api/settlement/reforge/choose', { option: 0 }],
  'an element laid on': [place('enchanter'), 'POST', '/api/settlement/imbue', { itemId: 0 }],
  'a star set': [place('enchanter'), 'POST', '/api/settlement/stars', { itemId: 0 }],
  'the evening of fortunes': [place('enchanter'), 'POST', '/api/andrzejki', { cup: 1 }, ['andrzejki_locked']],
  'the Arena': [unlock('arena'), 'GET', '/api/settlement/arena'],
  'the Arena drużynowa': [unlock('arena'), 'GET', '/api/settlement/arena/teams'],
  'the cards on the Arena': [unlock('arena'), 'GET', '/api/cards/arena'],
  'the Najazdy': [unlock('arena'), 'GET', '/api/invasions'],
  'a duel of friends': [unlock('arena'), 'POST', '/api/friends/duel', { name: 'Nikt' }],
  'a trial of the Sala prób': [place('trial-hall'), 'POST', '/api/settlement/trial-hall', {}],
  'the Labirynt': [unlock('labyrinth'), 'GET', '/api/labyrinth'],
  'the Stajnia': [place('stable'), 'POST', '/api/settlement/stable', { stage: 99 }],
  'a path taken back at the Pustelnik’s': [place('hermitage'), 'POST', '/api/settlement/hermit', { service: 'path' }],
  'Punkty Czasu at the Pustelnik’s': [place('hermitage'), 'POST', '/api/settlement/hermit', { service: 'time', count: 0 }],
  'an item put into the Komora Czasu': [place('hermitage'), 'POST', '/api/settlement/hermit', { service: 'chamber-put', itemId: 0 }],
  'an item taken out of it': [place('hermitage'), 'POST', '/api/settlement/hermit', { service: 'chamber-take', id: 0 }],
  ...Object.fromEntries(raw.settlement.stable.mounts.map((mount, index) => [`the mount ${mount.name}`, [level((content) => content.settlement.stable.mounts[index].level), 'POST', '/api/settlement/stable', { stage: index + 1 }]])),
  'the Dąb Bractw': [unlock('oak'), 'POST', '/api/settlement/oak', { leaf: 'x' }],
  // Each resident is met at their own place.
  ...Object.fromEntries(
    raw.settlement.places
      .filter((one) => one.resident)
      .flatMap((one) => [
        [`a gift for the resident of ${one.id}`, [place(one.id), 'POST', '/api/settlement/residents/gift', { resident: one.resident, key: 'x' }]],
        [`a present of the resident of ${one.id}`, [place(one.id), 'POST', '/api/settlement/residents/present', { resident: one.resident }]],
      ]),
  ),
  ...Object.fromEntries(raw.settlement.brotherhoods.map((one) => [`the reward of ${one.id}`, [place(raw.settlement.places.find((at) => at.resident === one.resident).id), 'POST', '/api/settlement/brotherhoods/reward', { brotherhood: one.id }]])),
  // The professions.
  'herbs gathered': [profession('herbalism'), 'POST', '/api/professions/gather', {}],
  'a potion brewed': [profession('alchemy'), 'POST', '/api/professions/brew', {}],
  'an item made': [profession('crafting'), 'POST', '/api/professions/craft', {}],
  'minerals dug': [profession('mining'), 'POST', '/api/professions/mine', {}],
  'jewellery made': [profession('jewelcrafting'), 'POST', '/api/professions/jewel', {}],
  'fish caught': [profession('fishing'), 'POST', '/api/professions/fish', {}],
  'a field sown': [profession('farming'), 'POST', '/api/professions/farm', {}],
  'a dish cooked': [profession('cooking'), 'POST', '/api/professions/cook', {}],
  // The explorations.
  ...Object.fromEntries(raw.unlocks.filter((one) => one.huntMinutes).map((one) => [`an exploration of ${one.huntMinutes} minutes`, [unlock(one.id), 'POST', '/api/hunts', { ...TRIP, minutes: one.huntMinutes }, ['duration_locked']]])),
  'a Trudna wyprawa': [level((content) => e.challengeFrom(true, content)), 'POST', '/api/hunts', { ...TRIP, hard: true }, ['hard_locked']],
  'a Piekielna wyprawa': [level((content) => e.challengeFrom('hell', content)), 'POST', '/api/hunts', { ...TRIP, hell: true }, ['hell_locked']],
  'the quick explorations': [unlock('quick-hunts'), 'POST', '/api/hunts/quick', { areaId: 'x' }],
  // The rest, on both servers alike, but for the founding of a guild.
  'a guild founded': [level((content) => content.guilds.found.level), 'POST', '/api/guild/found', { name: 'Wilcza Wataha', tag: 'WW' }, ['level']],
  'the Kultywacja': [unlock('cultivation'), 'POST', '/api/cultivation', { minutes: -1 }],
  'the Postrach Krainy': [unlock('world-boss'), 'GET', '/api/world-boss'],
  'the Portale': [unlock('portals'), 'POST', '/api/portals/enter', { portalId: 'x' }],
  'the Wieże': [unlock('towers'), 'GET', '/api/towers'],
  'the guilds': [unlock('community'), 'GET', '/api/guild/recruiting'],
  'the Przymierze': [unlock('party'), 'POST', '/api/party/invite', { name: 'Nikt' }],
  'a Wymiana with a player': [level((content) => content.community.trade.minLevel), 'POST', '/api/trade/propose', ({ other }) => ({ id: other }), ['trade_level']],
  'the Skrzynia Konta': [level((content) => content.balance.account.chestLevel), 'POST', '/api/chest/gold/put', { amount: -1 }, ['chest_locked']],
};

for (const pace of ['0', '1']) {
  describe(`the gates of server ${pace}`, () => {
    const content = e.buildContent(e.withPace(raw, pace));
    const { server, call, db, signUp } = useServer({ ...VARS, PACE: pace, ENGLISH: 'on' });
    let cookie;
    let other;
    const run = async (sql, ...binds) => (await db()).prepare(sql).bind(...binds).run();
    const set = (character, classLevel) => run("UPDATE characters SET level = ?, class_level = ?, version = version + 1 WHERE name = 'Wrotka'", character, classLevel);
    beforeEach(async () => {
      const second = await signUp('brama');
      await call('POST', '/api/character', { cookie: second.cookie, body: { name: 'Zawiasa', classId: 'mage', appearance: 'female' } });
      ({ cookie } = await signUp('bramy'));
      await call('POST', '/api/character', { cookie, body: { name: 'Wrotka', classId: 'warrior', appearance: 'female' } });
      await run('UPDATE characters SET tutorial = NULL, gold = 0, level = 60, class_level = 60');
      ({ id: other } = await (await db()).prepare("SELECT id FROM characters WHERE name = 'Zawiasa'").first());
    });

    test('refuse one level below and let in at the level', async () => {
      const wrong = [];
      for (const [name, [opens, method, path, body, refusals = ['locked']]] of Object.entries(GATES)) {
        const at = opens(content);
        // A place opened by the class still wants the Osada's level of the character.
        const ask = async (step) => {
          await (at.level === undefined ? set(60, at.classLevel + step) : set(at.level + step, 60));
          const { status, data } = await call(method, path, { cookie, body: typeof body === 'function' ? body({ other }) : body });
          return { status, code: data.error?.code, message: data.error?.message };
        };
        const refused = (answer) => (refusals.includes(400) ? answer.status === 400 : answer.status === 403 && refusals.includes(answer.code));
        const [below, there] = [await ask(-1), await ask(0)];
        const where = JSON.stringify(at.level ?? `class ${at.classLevel}`);
        if (!refused(below)) wrong.push(`${name} below ${where}: ${JSON.stringify(below)}`);
        if (refused(there) || there.code === 'locked' || (there.status === 404 && there.code === 'not_found') || there.status >= 500) wrong.push(`${name} at ${where}: ${JSON.stringify(there)}`);
      }
      assert.deepEqual(wrong, []);
    });

    test('the points go back free until the level that ends it, and from there for a scroll the Pustelnik sells', async () => {
      const [free, over] = pace === '0' ? [[20, 60], [21, 1]] : [[60, 49], [21, 50]];
      const reset = () => call('POST', '/api/character/points/reset', { cookie, body: {} });
      const scroll = () => call('POST', '/api/settlement/hermit', { cookie, body: { service: 'scroll' } });
      await run('UPDATE characters SET gold = 1000000');
      await set(...free);
      assert.notEqual((await reset()).data.error?.code, 'reset_locked');
      // Nobody sells a scroll as long as nothing needs one.
      assert.ok(['free_reset', 'locked'].includes((await scroll()).data.error.code));
      await set(...over);
      const refused = await reset();
      assert.deepEqual([refused.status, refused.data.error.code], [403, 'reset_locked']);
      assert.equal(
        refused.data.error.message,
        pace === '0'
          ? 'Darmowe zerowanie punktów jest dostępne do poziomu 20. Na wyższych poziomach do zerowania potrzebny jest Zwój Niepamięci.'
          : 'Darmowe zerowanie punktów kończy się na 50. poziomie klasy. Od tego poziomu potrzebny jest Zwój Niepamięci.',
      );
      assert.equal((await scroll()).status, 200);
      const { oblivionScrolls, resetWithScroll } = (await call('GET', '/api/character', { cookie })).data.character;
      assert.deepEqual([oblivionScrolls, resetWithScroll], [1, true]);
      assert.notEqual((await reset()).data.error?.code, 'reset_locked');
    });

    test('a closed place says when it opens, in the language of the page', async () => {
      const said = async (lang, level, body) => {
        await set(level, level);
        const answer = await server.fetch('/api/settlement/forge/raise', { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie, 'X-Lang': lang }, body: JSON.stringify(body) });
        return (await answer.json()).error.message;
      };
      // Below the Osada its own level, whatever the place.
      assert.deepEqual([await said('pl', 19, { itemId: 0 }), await said('en', 19, { itemId: 0 })], ['Osadę odblokujesz na poziomie postaci 20.', 'The Settlement unlocks at character level 20.']);
      const [pl, en] = [await said('pl', 20, { itemId: 0 }), await said('en', 20, { itemId: 0 })];
      if (pace === '1') assert.deepEqual([pl, en], ['Kuźnia otworzy się na 25. poziomie postaci.', 'Forge opens at character level 25.']);
      else assert.ok(!/otworzy się|opens/.test(`${pl} ${en}`), `${pl} ${en}`);
      if (pace === '1') {
        await set(30, 49);
        assert.equal((await call('POST', '/api/settlement/hermit', { cookie, body: { service: 'path' } })).data.error.message, 'Chata Pustelnika otworzy się na 50. poziomie klasy.');
      }
    });

    test('the page learns what is open: the places, the Targowisko, the harder explorations and the next longer one', async () => {
      const seen = async (character, classLevel) => {
        await set(character, classLevel);
        const { character: now } = (await call('GET', '/api/character', { cookie })).data;
        const { places } = (await call('GET', '/api/settlement', { cookie })).data.settlement;
        const open = places.filter((one) => !one.opens || now.features.includes(one.opens)).map((one) => one.id).sort();
        return { open, market: Boolean(now.market), hard: Boolean(now.hardHunt), hell: Boolean(now.hellHunt), longest: now.huntDurations.at(-1), next: now.huntNext?.level ?? null, quarters: now.camp.buildings.some((one) => one.id === 'quarters') };
      };
      const all = raw.settlement.places.map((one) => one.id).sort();
      if (pace === '0') {
        assert.deepEqual(await seen(20, 20), { open: all, market: true, hard: true, hell: true, longest: 30, next: 25, quarters: true });
        return;
      }
      const opened = (...places) => [...places].sort();
      assert.deepEqual(await seen(20, 22), { open: ['board'], market: false, hard: false, hell: false, longest: 480, next: null, quarters: false });
      assert.deepEqual((await seen(25, 27)).open, opened('board', 'herbalist', 'tannery', 'forge'));
      assert.deepEqual(await seen(35, 40), { open: opened('board', 'herbalist', 'tannery', 'forge', 'tavern', 'casino', 'market', 'enchanter'), market: true, hard: true, hell: false, longest: 480, next: null, quarters: true });
      assert.deepEqual((await seen(43, 50)).open, opened('board', 'herbalist', 'tannery', 'forge', 'tavern', 'casino', 'market', 'enchanter', 'arena', 'hermitage'));
      assert.deepEqual((await seen(100, 110)).open, all);
    });

    test('what waits in a closed place lights no dot', async () => {
      const waits = async (settlement, character, classLevel = character) => {
        await run("UPDATE characters SET settlement = ?, herbs = '{}', materials = '{}', resources = '{}', parts = '{}' WHERE name = 'Wrotka'", JSON.stringify(settlement));
        await set(character, classLevel);
        return (await call('GET', '/api/character', { cookie })).data.character.settlementWaiting;
      };
      // A reward for a new standing with Żelisław, of the Kuźnia.
      assert.deepEqual([await waits({ relations: { smith: 60 } }, 24), await waits({ relations: { smith: 60 } }, 25)], [pace === '0', true]);
    });
  });
}
