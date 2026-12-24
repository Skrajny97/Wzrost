// What of the sounds is decoded ahead (src/client/sound.js): after the first
// touch the few effects any screen may play at once and the blows and the
// other named effects in turn, never the skills' recordings nor the
// creatures' voices, which wait for a fight with them. Decoded all at once,
// 177 files by 0.8.42, they slowed the start of the game down on phones.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const sounds = JSON.parse(readFileSync(new URL('../data/sounds.json', import.meta.url), 'utf8'));
const fetched = [];
const node = () => ({ gain: {}, connect: (next) => next });
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = {
  AudioContext: class {
    state = 'running';
    destination = {};
    createGain = node;
    createDynamicsCompressor = () => ({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {}, connect: (next) => next });
    decodeAudioData(data, resolve) {
      setTimeout(() => resolve({ data }), 0);
    }
  },
};
globalThis.fetch = async (path) => {
  fetched.push(path.slice(1));
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
};
const { preloadSkills, setRecordings, unlockSound } = await import('../src/client/sound.js');
const rest = async () => {
  for (let before = -1; before !== fetched.length; ) {
    before = fetched.length;
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
};
const filesOf = (...names) => names.flatMap((name) => sounds.effects[name].files);

test('the first touch decodes a few effects at once, the blows and named ones in turn, no skill and no voice', async () => {
  setRecordings(sounds);
  assert.equal(fetched.length, 0, 'nothing before the first touch');
  unlockSound();
  const atOnce = filesOf('tab', 'chest', 'swing', 'magic');
  assert.deepEqual(fetched.slice(0, atOnce.length), atOnce);
  assert.ok(fetched.length <= atOnce.length + 1, 'the others one at a time');
  await rest();
  const named = Object.entries(sounds.effects).filter(([name]) => !name.startsWith('skill-'));
  const expected = new Set([...Object.values(sounds.sounds), ...named.map(([, sound]) => sound)].flatMap((sound) => sound.files));
  assert.deepEqual([...fetched].sort(), [...expected].sort());
  assert.ok(fetched.length < 60, `${fetched.length} files`);
});

test("a fight's skills are decoded for it, under the skill each stands in with", async () => {
  const before = fetched.length;
  preloadSkills([['no-such-skill', 'fireball'], ['wide-sweep'], ['no-such-skill']]);
  await rest();
  assert.deepEqual(fetched.slice(before), filesOf('skill-fireball', 'skill-wide-sweep'));
  preloadSkills([['fireball']]);
  await rest();
  assert.equal(fetched.length, before + 2, 'not decoded again');
});

test('only the skills of the last fights stay decoded', async () => {
  const skills = Object.keys(sounds.effects).filter((name) => name.startsWith('skill-') && !/^skill-(fireball|wide-sweep)$/.test(name));
  preloadSkills(skills.slice(0, 32).map((name) => [name.slice('skill-'.length)]));
  await rest();
  const before = fetched.length;
  preloadSkills([['fireball']]);
  await rest();
  assert.deepEqual(fetched.slice(before), filesOf('skill-fireball'));
});
