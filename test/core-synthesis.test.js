// The Synteza of the Rdzeń (#422; src/engine/core.js, synthesize): Artefakty
// of one rarity by threes, each three into one new Artefakt of the next
// rarity, drawn as the Labirynt draws one; half of the Odłamki spent on
// upgrading them back; refused where they are not by threes, more than the
// most at once, of two rarities or of the top one. DECISIONS.md, „Synteza
// Artefaktów (#422)”.

import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createRng, knownArtifact, synthesisBlock, synthesisRarity, synthesize } from '../src/engine/index.js';
import { content } from './helpers/content.js';

const one = (rarity, fields = {}) => ({ element: 'fire', size: 'medium', rarity, traits: ['damage', 'main-stat'], ability: null, upgrade: 0, spent: 0, ...fields });
const many = (count, rarity) => Array.from({ length: count }, () => one(rarity));

describe('the Synteza of Artefakty (#422)', () => {
  test('each rarity of the Rdzeń makes the next one, the top none', () => {
    assert.deepEqual(
      ['common', 'rare', 'unique', 'epic', 'legendary', 'mythic', 'divine'].map((rarity) => synthesisRarity(rarity, content)),
      ['rare', 'unique', 'epic', 'legendary', 'mythic', 'divine', null],
    );
    assert.equal(synthesisRarity('nothing', content), null);
  });

  test('by threes, at most the data says at once, of one rarity, never of the top one', () => {
    const { count, most } = content.labyrinth.core.synthesis;
    assert.equal(count, 3);
    assert.equal(synthesisBlock([], content), 'count');
    assert.equal(synthesisBlock(many(2, 'common'), content), 'count');
    assert.equal(synthesisBlock(many(4, 'common'), content), 'count');
    assert.equal(synthesisBlock(many(most + count, 'common'), content), 'most');
    assert.equal(synthesisBlock([...many(2, 'common'), one('rare')], content), 'rarity');
    assert.equal(synthesisBlock(many(3, 'divine'), content), 'top');
    assert.equal(synthesisBlock(many(most, 'mythic'), content), null);
  });

  test('a new Artefakt of the next rarity for each three, as the game knows them, the same for the same seed; half of the Odłamki spent on them back', () => {
    const inputs = [one('epic', { upgrade: 3, spent: 9 }), one('epic', { upgrade: 1, spent: 2 }), ...many(4, 'epic')];
    const result = synthesize(inputs, createRng('synteza'), content);
    assert.ok(result);
    assert.equal(result.artifacts.length, 2);
    assert.ok(result.artifacts.every((artifact) => artifact.rarity === 'legendary' && artifact.upgrade === 0 && knownArtifact(artifact, content)));
    // floor(9 / 2) + floor(2 / 2).
    assert.equal(result.shards, 5);
    assert.deepEqual(synthesize(inputs, createRng('synteza'), content), result);
    assert.equal(synthesize(many(3, 'divine'), createRng('synteza'), content), null);
  });
});
