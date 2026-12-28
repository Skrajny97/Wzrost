// The list of the reports says where each one is from (`area`, `tower.id` in src/server/
// reports.js), so that the Dziennik shows the picture of the place (3806, 28.12.2026): a
// report keeps only the names, in the language of the day it was saved.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { contentIn } from '../src/server/content.js';
import { useServer } from './helpers/server.js';

describe("the places of the Dziennik's reports", () => {
  const { call, db, signUp } = useServer();

  test('a region and a Wieża by their names in either language, none for a place gone since', async () => {
    const { cookie } = await signUp('pierwsza');
    await call('POST', '/api/character', { cookie, body: { name: 'Radomira', classId: 'mage', appearance: 'female' } });
    const { id } = await (await db()).prepare('SELECT id FROM characters').first();
    const names = (lang) => ({ area: contentIn(lang).regions[2].areas[1], tower: contentIn(lang).towers.towers.find((tower) => tower.id === 'party') });
    const [pl, en] = [names('pl'), names('en')];
    assert.notEqual(pl.area.name, en.area.name);
    const kept = [
      ['hunt', { areaName: pl.area.name, result: 'success' }],
      ['hunt', { areaName: en.area.name, result: 'success' }],
      ['hunt', { areaName: '', hall: { areaName: en.area.name, won: true }, result: 'success' }],
      ['tower', { areaName: '', tower: { name: pl.tower.name, floor: 3 }, result: 'success' }],
      ['tower', { areaName: '', tower: { name: en.tower.name, floor: 4 }, result: 'success' }],
      ['hunt', { areaName: 'Miejsce, którego już nie ma', result: 'success' }],
      ['herbs', { placeName: 'Mokradła', herbs: [], xp: 1 }],
    ];
    for (const [index, [kind, summary]] of kept.entries())
      await (await db()).prepare("INSERT INTO reports (character_id, activity_key, kind, created_at, summary, data) VALUES (?, ?, ?, ?, ?, '{}')").bind(id, `test-${index}`, kind, index, JSON.stringify(summary)).run();
    const { data } = await call('GET', '/api/reports', { cookie });
    const shown = data.reports.toReversed().filter((report) => report.createdAt < kept.length);
    assert.deepEqual(shown.map((report) => report.area ?? report.tower?.id ?? null), [pl.area.id, pl.area.id, pl.area.id, 'party', 'party', null, null]);
    assert.deepEqual(shown.map((report) => report.areaName ?? null), kept.map(([, summary]) => summary.areaName ?? null));
  });
});
