// Another character's skills on its card (src/client/profile.js; a player,
// 29.11.2026: „dodał byś możliwość przeczytania skilla u innej osoby?
// Tzn na karcie przeglądu postaci gdyby dałoby sie kliknac w skill
// wyswietlalo by jego opis?”), on just enough of a page
// (helpers/narrator-page.js): each skill is a fold, as a piece of gear is,
// its row (icon, name, level and path) to tap, and under it what the
// skill's card on the Umiejętności tab tells (skillCardText in
// screens/skills.js), in that character's numbers as the server sends
// them: its kind, description, what it does now and at the next level, and
// its cost; a skill at its top level has no next level. DECISIONS.md,
// „Rdzeń w zakładkach i umiejętności innych postaci (29.11.2026)”.

import assert from 'node:assert/strict';
import { before, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
let openProfile;
let dialog;

const SKILLS = [
  {
    id: 'power-strike',
    name: 'Potężny cios',
    from: null,
    style: 'atak',
    description: 'Wojownik bierze zamach z całej siły.',
    level: 7,
    maxLevel: 20,
    path: 'main',
    effect: 'Cios za 190% obrażeń, który pomija 30% pancerza celu.',
    next: 'Cios za 195% obrażeń, który pomija 31% pancerza celu.',
    cost: 'Koszt: 12 many, co 2 tury.',
  },
  {
    id: 'battle-cry',
    name: 'Okrzyk bojowy',
    from: null,
    style: 'wsparcie',
    description: 'Wojownik krzyczy tak, że drużyna nabiera ducha.',
    level: 20,
    maxLevel: 20,
    path: 'second',
    effect: 'Drużyna zadaje 20% obrażeń więcej przez 3 tury.',
    next: null,
    cost: 'Koszt: 20 many, raz na walkę.',
  },
];
const PROFILE = {
  id: 9,
  name: 'Bogna',
  classId: 'warrior',
  className: 'Wojownik',
  appearance: 'female',
  skin: null,
  evolution: null,
  frame: null,
  background: null,
  aura: null,
  pet: null,
  outfit: null,
  nameColor: null,
  level: 135,
  classLevel: 140,
  role: null,
  guild: null,
  heroes: [],
  worldBossTitle: null,
  guildInvite: null,
  relation: { state: 'self' },
  tradeBlocked: false,
  cardDuel: false,
  equipment: [],
  skills: SKILLS,
};

before(async () => {
  await page.ready;
  page.state.content = { ...page.state.content, classes: [], slots: [], unlocks: [] };
  page.state.character = { id: 1, name: 'Ala', level: 135, classLevel: 140, features: [], tutorial: null, activity: null };
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path).startsWith('/api/profile/') ? { profile: PROFILE } : {}), { status: 200 });
  ({ openProfile } = await import('../src/client/profile.js'));
});

const within = (node, name) => node.find((one) => one.classList.contains(name));
const texts = (node, name) => within(node, name).map((one) => one.textContent);

test('each skill on another character’s card unfolds to what its card tells, in that character’s numbers', async () => {
  await openProfile('Bogna');
  await settled();
  assert.equal(dialog.open, true);
  const folds = within(dialog, 'profile-skill-fold');
  assert.deepEqual(
    folds.map((fold) => fold.tagName),
    ['DETAILS', 'DETAILS'],
  );
  const [strike, cry] = folds;
  // The row to tap: the skill's name, level and path, in the fold's summary.
  const summary = strike.children[0];
  assert.equal(summary.tagName, 'SUMMARY');
  assert.deepEqual(texts(summary, 'profile-skill-text'), ['Potężny ciospoziom 7 z 20 · ścieżka główna']);
  // Under it, the skill card's words.
  const card = within(strike, 'profile-skill-card')[0];
  assert.deepEqual(texts(card, 'skill-style'), ['atak']);
  assert.deepEqual(texts(card, 'skill-description'), ['Wojownik bierze zamach z całej siły.']);
  assert.deepEqual(texts(card, 'skill-subtitle'), ['Teraz', 'Na poziomie 8']);
  assert.deepEqual(texts(card, 'skill-effect'), [SKILLS[0].effect, SKILLS[0].next]);
  assert.deepEqual(texts(card, 'skill-cost'), ['Koszt: 12 many, co 2 tury.']);
  // At its top level: what it does now, without a next level.
  const top = within(cry, 'profile-skill-card')[0];
  assert.deepEqual(texts(top, 'skill-subtitle'), ['Teraz']);
  assert.deepEqual(texts(top, 'skill-effect'), [SKILLS[1].effect]);
  assert.deepEqual(texts(cry.children[0], 'profile-skill-meta'), ['poziom 20 z 20 · ścieżka poboczna']);
});
