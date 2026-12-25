// How many times in a row the Mapa za Bramą and the Leże Bestii ask the
// database for one look at them: a question takes some 15 ms in the game
// (24.12.2026, „serio się gra zacina”), so what does not wait for one another
// is asked side by side (src/server/guild-map.js weekOf, guild-expedition.js
// getGuildExpedition).

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { questPeriod } from '../src/engine/index.js';
import { getGuildExpedition } from '../src/server/guild-expedition.js';
import { getGuildMap } from '../src/server/guild-map.js';
import { content } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { rounds } from './helpers/rounds.js';
import { useServer } from './helpers/server.js';

const FLAGS = { GUILD_GATE: 'on', GUILD_DEN: 'on', GUILD_MAP: 'on', EVOLUTIONS: 'on', THIRD_EVOLUTION: 'on' };
const HOUR = 3600000;

describe('the questions of a look', () => {
  const { call, db, signUp } = useServer({ ...FLAGS, TEST_CLOCK: 'on' });

  test('at the Mapa at most three in a row, at the Leże at most four', async () => {
    readFeatures(FLAGS);
    const monday = questPeriod('weekly', Date.UTC(2027, 0, 12, 12), content()).startsAt;
    const now = monday + 34 * HOUR;
    const base = await db();
    const cookies = {};
    const as = async (login, method, path, body) => {
      const { status, data } = await call(method, path, { cookie: cookies[login], body, now });
      assert.ok(status < 300, `${path}: ${JSON.stringify(data).slice(0, 300)}`);
      return data;
    };
    for (const [login, name] of [['ada', 'Ada'], ['borys', 'Borys']]) {
      ({ cookie: cookies[login] } = await signUp(login));
      await as(login, 'POST', '/api/character', { name, classId: 'warrior', appearance: 'female' });
      await base.prepare('UPDATE characters SET level = 40, class_level = 40, gold = 5000, created_at = ?, seen_at = ? WHERE name = ?').bind(monday - 720 * HOUR, now, name).run();
    }
    await as('ada', 'POST', '/api/guild/found', { name: 'Dwie Osoby', tag: 'DO' });
    await as('ada', 'POST', '/api/guild/invite', { name: 'Borys' });
    await as('borys', 'POST', '/api/guild/accept', { guildId: (await as('borys', 'GET', '/api/guild')).invites[0].guildId });
    // The first look makes the week; an attack and a seat are there to show.
    const [boss] = (await as('ada', 'GET', '/api/guild/expedition')).gate.bosses.filter((one) => one.standing);
    await as('ada', 'POST', '/api/guild/expedition/attack', { kind: 'undercut', stage: boss.stage });
    await as('ada', 'GET', '/api/guild/map');
    await base.prepare('UPDATE guild_map_places SET strength = 0.01').run();
    await as('ada', 'POST', '/api/guild/map/seat', { place: 1, vote: 'chest' });

    const looked = async (path, look, most) => {
      const { DB, count } = rounds(base);
      const answer = await look({ env: { DB }, request: new Request(`https://insightrpg.com${path}`, { headers: { Cookie: cookies.borys } }), now });
      assert.ok(count() <= most, `${path}: ${count()} in a row`);
      // The same as the game says it.
      const said = JSON.parse(await answer.text());
      assert.deepEqual(said, await as('borys', 'GET', path));
      return said;
    };
    await looked('/api/guild/map', getGuildMap, 3);
    await looked('/api/guild/expedition', getGuildExpedition, 4);
    // Who goes in the own five on its way comes with the fives, unasked for.
    await as('borys', 'POST', '/api/guild/map/seat', { place: 1, vote: 'chest' });
    const [five] = (await looked('/api/guild/map', getGuildMap, 3)).map.fives;
    assert.deepEqual([five.state, five.way.crew.map((one) => one.name)], ['road', ['Ada', 'Borys']]);
  });
});
