// The Nocna straż of the Opiekun Grodu (src/engine/keeper-night.js; data/keeper.json,
// `night`; DECISIONS.md, „Opiekun Grodu”, 17): how long an Opiekun stands, what of, and what
// its guild has from it.

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';

import { keeperGrown } from '../src/engine/keeper.js';
import { keeperNight, nightBeast, nightFit, nightLoot, nightPlaces } from '../src/engine/keeper-night.js';
import { content } from './helpers/content.js';

const { keeper } = content;
const HOUR = 3600000;

const guard = (stage, care, days = 0, kind = 'jantar') => ({
  kind,
  name: kind,
  stage,
  growth: days * 24 * HOUR,
  path: { strength: 1, stamina: 1, wisdom: 1 },
  needs: { food: care, play: care, clean: care, health: care },
});
const waves = (keeperOf, times = 60) => Array.from({ length: times }, (_, index) => keeperNight(nightBeast(keeperOf, content), `night-${index}`, content).waves).reduce((sum, one) => sum + one, 0) / times;

test('the better its guild cares for it, the older it is and the longer it has stood well in its last form, the more waves an Opiekun drives back', () => {
  assert.equal(nightFit(guard('adult', 100), content), 1);
  assert.equal(nightFit(guard('adult', 0), content), keeper.night.fit);
  const [little, half, whole] = [0, 50, 100].map((care) => waves(guard('adult', care)));
  assert.ok(little < half - 1 && half < whole - 1, `${little}, ${half}, ${whole}`);
  const forms = ['baby', 'young', 'adult', 'elder'].map((stage) => waves(guard(stage, 100)));
  for (let index = 1; index < forms.length; index += 1) assert.ok(forms[index] > forms[index - 1] * 1.2, forms.join(', '));
  assert.ok(waves(guard('elder', 100, 30)) > forms[3] * 1.1);
  // Only the last form grows on, and not for ever.
  assert.equal(keeperGrown(guard('adult', 100, 400), content), 0);
  assert.equal(keeperGrown(guard('elder', 100, 10), content), 0.1);
  assert.equal(keeperGrown(guard('elder', 100, 400), content), keeper.grown.most);
});

test('every kind stands about as many waves of a night, and a night is short enough to watch', () => {
  for (const stage of ['young', 'elder']) {
    const all = keeper.kinds.map(({ id }) => waves(guard(stage, 100, 0, id), 120));
    const mean = all.reduce((sum, one) => sum + one, 0) / all.length;
    for (const [index, one] of all.entries()) assert.ok(Math.abs(one / mean - 1) < 0.2, `${stage} ${keeper.kinds[index].id}: ${one} of ${mean}`);
  }
  const { fights } = keeperNight(nightBeast(guard('elder', 100, 60), content), 'long', content);
  assert.ok(fights.flatMap((wave) => wave.blows).length < 90);
});

test('a night is the same for the same seed: waves of creatures the game knows, one after another, until the Opiekun has no strength', () => {
  const beast = nightBeast(guard('adult', 80), content);
  const night = keeperNight(beast, 'seed', content);
  assert.deepEqual(keeperNight(beast, 'seed', content), night);
  assert.equal(night.fights.length, night.waves + 1);
  assert.equal(night.fights.at(-1).blows.at(-1).left, 0);
  let left = beast.hp;
  for (const { area, foes, hp, blows } of night.fights) {
    assert.ok(content.areasById[area]);
    assert.ok(foes.length >= keeper.night.waves.size[0] && foes.length <= keeper.night.waves.size[1]);
    for (const foe of foes) {
      assert.ok(content.monstersById[foe], foe);
      assert.ok(existsSync(new URL(`../src/client/art/monsters/${foe}.png`, import.meta.url)), foe);
    }
    let stands = hp;
    for (const blow of blows) {
      if (blow.act === 'heal') left += blow.amount;
      else stands -= blow.amount;
      left -= blow.taken;
      assert.deepEqual([blow.stands, blow.left], [stands, left]);
      assert.ok(left <= beast.hp && stands >= 0 && left >= 0);
    }
  }
});

test('the loot of a night grows with its waves and with the level, and the guilds stand by their best night', () => {
  const [short, long] = [5, 15].map((count) => nightLoot({ level: 100, waves: count, seed: 'x' }, content));
  assert.equal(long.gold, 3 * short.gold);
  assert.equal(long.timePoints, 3 * short.timePoints);
  const pieces = ({ materials }) => Object.values(materials).reduce((sum, count) => sum + count, 0);
  assert.deepEqual([pieces(short), pieces(long)], [1, 5]);
  assert.deepEqual(nightLoot({ level: 100, waves: 0, seed: 'x' }, content).materials, {});
  assert.equal(nightLoot({ level: 200, waves: 5, seed: 'x' }, content).gold, 2 * short.gold);
  const places = nightPlaces([
    { guildId: 1, best: 9, sum: 20, at: 5 },
    { guildId: 2, best: 12, sum: 12, at: 9 },
    { guildId: 3, best: 0, sum: 0, at: 1 },
    { guildId: 4, best: 9, sum: 31, at: 7 },
    { guildId: 5, best: 9, sum: 20, at: 3 },
  ]);
  assert.deepEqual(places.map(({ guildId, place }) => [place, guildId]), [[1, 2], [2, 4], [3, 5], [4, 1]]);
});

test('those raised before come back when the Opiekun has no strength left, each for one wave', () => {
  const beast = nightBeast(guard('adult', 100), content);
  const alone = keeperNight(beast, 'seed', content);
  const helped = keeperNight(beast, 'seed', content, 3);
  assert.equal(helped.waves, alone.waves + 3);
  // The first for the wave it could not drive back, the others for the next two.
  assert.deepEqual(helped.fights.slice(0, -2).map(({ by: _by, ...wave }) => wave), alone.fights);
  assert.deepEqual(helped.fights.map((wave) => wave.by ?? null).slice(-4), [null, 0, 1, 2]);
  assert.deepEqual(helped.fights.slice(-2).map((wave) => wave.blows.length), [0, 0]);
  for (const wave of helped.fights.slice(-2)) assert.ok(wave.hp > 0 && wave.foes.length > 0);
});

test('while the young one is growing the old one stands guard, by the care for the young one', () => {
  const old = { ...guard('elder', 0, 20), stage: 'elder' };
  const egg = { ...guard('egg', 0), needs: { warm: 100, company: 100 } };
  const [mighty, hungry] = [egg, { ...egg, needs: { warm: 0, company: 0 } }].map((young) => nightBeast(young, content, old));
  assert.deepEqual(mighty, nightBeast(guard('elder', 100, 20), content));
  assert.ok(hungry.hp < mighty.hp && hungry.blow < mighty.blow);
});
