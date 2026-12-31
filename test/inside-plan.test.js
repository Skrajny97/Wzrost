// What stands inside the Szklarnia and hangs in the Sala Bestiariusza (src/client/inside-plan.js;
// the author, 31.12.2026: „Szklarnia wygląda nieintuicyjnie i jest mało graficznie zrobiona,
// takie to puste sie wydaje”, „To samo Sala Bestiariusza nie wyszczególnia niczego itp.”).

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, test } from 'node:test';

import { BEDS, familyLands, plantStages } from '../src/client/inside-plan.js';
import { SPRITES } from '../src/client/art.js';
import { regionDangers } from '../src/engine/index.js';
import { content } from './helpers/content.js';

describe('the beds of the Szklarnia', () => {
  test('an empty store has bare soil, a full one a bed full of herbs', () => {
    for (const [bed, places] of Object.entries(BEDS)) {
      assert.ok(plantStages(bed, 0).every((stage) => stage === 0));
      assert.deepEqual(plantStages(bed, 1), places.map(() => 3));
      // The first sprout comes up at once, so a bed just collected does not look dead.
      assert.deepEqual([...plantStages(bed, 0.01)].sort().at(-1), 1);
    }
  });

  test('nothing that has come up goes back, and the bed fills as the store does', () => {
    for (const bed of Object.keys(BEDS)) {
      let before = plantStages(bed, 0);
      for (let share = 0; share <= 1.0001; share += 0.01) {
        const now = plantStages(bed, share);
        assert.ok(now.every((stage, at) => stage >= before[at]), `${bed} ${share}`);
        before = now;
      }
      const full = (share) => plantStages(bed, share).filter((stage) => stage === 3).length / BEDS[bed].length;
      assert.ok(full(0.5) > 0.25 && full(0.5) < 0.6, `half: ${full(0.5)}`);
    }
  });

  test('every herb has its picture as it grows, with the sprout and the seedling of all of them', () => {
    assert.deepEqual([...SPRITES.beds.ids].sort(), ['sprout', 'seedling', ...content.herbs.map((herb) => herb.id)].sort());
    for (const id of SPRITES.beds.ids) assert.ok(existsSync(new URL(`../src/client/art/beds/${id}.png`, import.meta.url)), id);
  });
});

describe('the families in the Sala Bestiariusza', () => {
  const regions = content.regions.map((region) => ({ land: region.land, dangers: regionDangers(region, content).map(({ monsterId }) => ({ monsterId, name: content.monstersById[monsterId].name, family: content.monstersById[monsterId].family })) }));
  const hall = content.buildings.find((building) => building.effect.kind === 'trophyHall');

  test('every creature that counts for a family lives in a land, and stands there once', () => {
    for (const { id } of hall.families) {
      const listed = familyLands(id, regions, []).flatMap(({ list }) => list.map((one) => one.id));
      const all = Object.values(content.monstersById).filter((monster) => monster.family === id && !content.eventFoesById[monster.id]).map((monster) => monster.id);
      assert.deepEqual([...listed].sort(), all.sort(), id);
    }
  });

  test('those met are marked, land by land from the nearest', () => {
    const [first] = familyLands('spider', regions, []);
    const lands = familyLands('spider', regions, first.list.map((one) => one.id));
    assert.deepEqual(lands.map(({ land }) => land), familyLands('spider', regions, []).map(({ land }) => land));
    assert.ok(lands[0].list.every((one) => one.met));
    assert.ok(lands.slice(1).every(({ list }) => list.every((one) => !one.met)));
  });

  test('every family has its engraving', () => {
    for (const { id } of hall.families) assert.ok(SPRITES.squares.ids.includes(`family-${id}`), id);
  });
});
