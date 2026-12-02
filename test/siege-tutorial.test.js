// The Oblężenie's tutorial (src/client/siege-tutorial.js; SIEGE_TUTORIAL,
// a mock-up for the author; DECISIONS.md, "Nowa Gildia: plac grodu i
// Oblężenia Grodów", point 14): its steps and words come with the siege's
// answer only where it is on, each step with its clip of the game in Polish
// and in English (tools/siege-clips.cjs).

import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { useServer } from './helpers/server.js';

const clipFile = (lang, clip) => new URL(`../src/client/video/siege-tutorial/${lang}/${clip}.mp4`, import.meta.url);

test('every step of the siege tutorial has its clip in Polish and in English', () => {
  const { steps } = content.guilds.siege.tutorial;
  assert.ok(steps.length > 0);
  for (const step of steps) for (const lang of ['pl', 'en']) assert.ok(existsSync(clipFile(lang, step.clip)), `${lang}/${step.clip}.mp4`);
});

for (const on of [false, true]) {
  describe(`the siege tutorial, ${on ? 'on' : 'off'}`, () => {
    const { call, db, signUp } = useServer({ GUILD_BOARD: 'on', SIEGE_TUTORIAL: on ? 'on' : '' });

    test(on ? 'comes with the siege, its steps with their clips and words' : 'does not come with the siege', async () => {
      const { cookie } = await signUp('Oblegajacy');
      await call('POST', '/api/character', { cookie, body: { name: 'Bogumił', classId: 'warrior', appearance: 'male' } });
      await (await db()).prepare("UPDATE characters SET level = 40 WHERE name = 'Bogumił'").run();
      const { status, data } = await call('GET', '/api/guild/siege', { cookie });
      assert.equal(status, 200, JSON.stringify(data));
      if (!on) {
        assert.equal(data.tutorial, null);
        return;
      }
      const { steps, texts } = content.guilds.siege.tutorial;
      assert.deepEqual(
        data.tutorial.steps,
        steps.map(({ id, clip, title, text }) => ({ id, clip, title, text })),
      );
      assert.equal(data.tutorial.texts.again, texts.again);
    });
  });
}
