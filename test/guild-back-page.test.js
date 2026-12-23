// The Gildia's pages have the game's „Powrót” to the Społeczność beside
// their name, as every other view (a player's report, 23.12.2026: „Link
// zamiast przycisku Powrót na wzór innych widoków”): outside a guild
// (src/client/screens/guild.js) and over the guild's board
// (src/client/guild-board.js). On just enough of a page
// (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { board } = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
let mountGuildPage;
before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class SVGElement {};
  globalThis.window.removeEventListener = () => {};
  page.state.content = { ...page.state.content, guildBoard: board, guildPlace: 'guild', animations: { scenes: null, dayParts: [] } };
  globalThis.fetch = async () => new Response(JSON.stringify({}), { status: 200 });
  ({ mountGuildPage } = await import('../src/client/screens/guild.js'));
});

async function guildPage(guildTag) {
  page.state.character = { id: 7, name: 'Druh', classId: 'warrior', level: 60, classLevel: 60, gold: 5000, bag: [], equipment: {}, stats: [], guildTag, features: ['community'] };
  const container = globalThis.document.createElement('main');
  globalThis.document.body.replaceChildren(container);
  const mounted = mountGuildPage(container, {});
  await settled();
  mounted.unmount?.();
  return container;
}

for (const [where, tag] of [['outside a guild', null], ['over the guild’s board', 'DĄB']]) {
  test(`${where}: „Gildia” on the left, „Powrót” to the Społeczność on the right, and no link of another look`, async () => {
    const root = await guildPage(tag);
    const [heading] = root.find((node) => node.classList.contains('page-heading--back'));
    const [text, back] = heading.children;
    assert.match(text.textContent, /^Gildia/);
    assert.deepEqual([back.tagName, back.className, back.textContent, back.getAttribute('href')], ['A', 'button button--system back-button', 'Powrót', '#/spolecznosc']);
    assert.equal(root.find((node) => node.getAttribute('href') === '#/spolecznosc').length, 1);
    assert.equal(root.find((node) => node.classList.contains('link-button')).length, 0);
  });
}
