// The narrator's chapters on the page (src/client/narrator.js), on just
// enough of a page for its cards and lit places
// (test/helpers/narrator-page.js), after the review of the narrator's lines
// (664): no chapter that waits for the character at home, or for a free
// worker, keeps the later ones from a player who sets out again straight
// from each report; a chapter a claimed report brings comes after the
// report, not over it; and the System's words a line asks to read unfold.

import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { cards, intro, narratorPage, part, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { sent } = page;
let narrator;
let state;
before(async () => {
  await page.ready;
  ({ narrator, state } = page);
});

// No character: whatever the narrator had on the page goes with it.
beforeEach(() => {
  state.character = null;
  narrator.narrate();
  sent.length = 0;
});

// A character after the introduction, at `level`, with the parts of the game
// it has; `away` while on an exploration.
function character({ read = intro, level = 20, features = ['community'], away = false } = {}) {
  return {
    name: 'Mira',
    classId: 'warrior',
    appearance: 'female',
    level,
    classLevel: level,
    xp: 0,
    activity: away ? { kind: 'hunt', endsAt: Date.now() + 3600000 } : null,
    tutorial: [...read],
    features,
    skills: { pools: [] },
    quickHunts: { left: 5, count: 5 },
    professions: { workshop: {}, avatar: { owned: false, activity: null } },
    settlementOpen: level >= 20,
    camp: { construction: null, buildings: [{ id: 'campfire', level: 1 }] },
  };
}

// Told the Społeczność up to the chat's rules (its Szybkie Polowanie waits
// for the character at home) and the Profesje, never the Rzemiosło,
// which waits for a free worker.
const toldSoFar = [...intro, ...part('professions'), 'community-welcome', 'community-tabs', 'community-rules'];

test('a player who always sets out again from the report still gets the Osada at level 20', () => {
  // On the Walka tab after "Wyrusz ponownie" in a report: the character is
  // away, as after every report.
  state.user = { skipTutorials: false };
  state.character = character({ read: toldSoFar, away: true });
  narrator.narrate('#/walka');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /System otworzył przed Tobą Osadę/);
});

test('Szybkie Polowanie is told once the character is home on an inner region, after the chapters that came meanwhile', () => {
  state.user = { skipTutorials: false };
  // Away, on the inner region: nothing to tell there.
  state.character = character({ read: [...toldSoFar, ...part('settlement')], away: true });
  narrator.narrate('#/walka/windfalls/windfalls-edge');
  assert.equal(narrator.narratorIdle(), true);
  // Home: the Rzemiosło comes first, now that a worker is free.
  state.character = character({ read: [...toldSoFar, ...part('settlement')] });
  narrator.narrate('#/walka/windfalls/windfalls-edge');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /System otworzył przed Tobą Rzemiosło/);
  // Then Szybkie Polowanie, pointed at in that inner region.
  state.character = null;
  narrator.narrate();
  state.character = character({ read: [...toldSoFar, ...part('settlement'), ...part('crafting')] });
  narrator.narrate('#/walka/windfalls/windfalls-edge');
  assert.equal(cards().length, 0);
  assert.equal(narrator.narratorIdle(), false);
  // Its pointer looks for its place on this page: it goes with the character.
  state.character = null;
  narrator.narrate();
});

// "Odbierz raport" (screens/combat.js): the claim's answer brings the
// character, at level 20 and home again, a moment before the page goes to
// the report. The Osada's card came then, on the inner region being left,
// and stayed over the report (664); now it comes after the report.
test('a chapter the claim of a report brings begins after the report, not over it', async () => {
  state.user = { skipTutorials: false };
  const told = [...toldSoFar, 'community-ending', ...part('crafting')];
  globalThis.location.hash = '#/walka/windfalls/windfalls-edge';
  state.character = { ...character({ read: told, level: 19 }), activity: { kind: 'hunt', endsAt: Date.now() - 5000 } };
  narrator.narrate('#/walka/windfalls/windfalls-edge');
  assert.equal(cards().length, 0);
  // The answer, as app.js hands it to the narrator, and then the page goes
  // to the report.
  state.character = character({ read: told, level: 20 });
  narrator.narrateSoon();
  globalThis.location.hash = '#/raport/1';
  await settled();
  assert.equal(cards().length, 0);
  // "Powrót": the Osada's card, on the Walka tab.
  narrator.narrate('#/walka');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /System otworzył przed Tobą Osadę/);
});

// The System's words over the Profesje show their first sentence and fold
// the rest under "Jak to działa?" (315 A), while the narrator asks to read
// them, and no tap reaches a place he points at: they unfold for him (664).
test('the System words the narrator asks to read in the Profesje unfold', () => {
  state.user = { skipTutorials: false };
  const panel = globalThis.document.createElement('section');
  panel.dataset.guide = 'professions-intro';
  const fold = globalThis.document.createElement('details');
  fold.className = 'how-more';
  panel.append(fold);
  globalThis.document.body.append(panel);
  page.places.set('[data-guide="professions-intro"]', [panel]);
  state.character = { ...character({ read: [...intro, 'professions-welcome'], level: 10 }), professions: { avatar: { owned: false, activity: null } } };
  narrator.narrate('#/profesje');
  assert.equal(fold.open, true);
  // The light goes with the character, and the panel with the screen.
  state.character = null;
  narrator.narrate();
  page.places.clear();
  panel.remove();
});

test('the Rzemiosło waiting for a free worker does not begin in the middle of the Osada', () => {
  state.user = { skipTutorials: false };
  // The Osada began while the character was away; back home, its lead to
  // the Osada tab goes on, and the Rzemiosło waits for its end.
  state.character = character({ read: [...toldSoFar, 'settlement-welcome'] });
  narrator.narrate('#/walka');
  assert.equal(cards().length, 0);
  assert.equal(narrator.narratorIdle(), false);
  state.character = null;
  narrator.narrate();
  state.character = character({ read: [...toldSoFar, ...part('settlement')] });
  narrator.narrate('#/walka');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /System otworzył przed Tobą Rzemiosło/);
});

// The Górnictwo's line of the other three professions of the 25th level
// (3054 A) stands before the chapter's ending, so a character that heard the
// ending before it came has the chapter behind it: no card of it comes, not
// at the Szlifiernia either, and the later chapters go on. One halfway hears
// the line in its place, then the ending.
test('the line of the 25th level\'s other professions comes before the ending, and never to a character past it', async () => {
  state.user = { skipTutorials: false };
  const earlier = [...intro, 'community-ending', 'quick-hunts-ending', ...['skills', 'community', 'quick-hunts', 'professions', 'crafting', 'settlement', 'evolution', 'towers'].flatMap(part)];
  const mining = part('mining');
  assert.deepEqual(mining.slice(-3), ['mining-setting', 'mining-more', 'mining-ending']);
  const at25 = (read) => character({ read, level: 25, features: ['community', 'professions', 'crafting', 'mining', 'jewelcrafting'] });
  const past = at25([...earlier, ...mining.filter((id) => id !== 'mining-more')]);
  for (const place of ['#/profesje/jubilerstwo', '#/profesje', '#/profesje/gornictwo', '#/walka']) {
    state.character = past;
    globalThis.location.hash = place;
    narrator.narrate(place);
    assert.equal(cards().length, 0, place);
    assert.equal(globalThis.location.hash, place, 'the narrator takes nobody to the Szlifiernia');
    assert.equal(narrator.narratorIdle(), true, place);
  }
  state.character = null;
  narrator.narrate();
  state.character = at25([...earlier, ...mining.slice(0, -2)]);
  narrator.narrate('#/profesje/jubilerstwo');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /łowić ryby, uprawiać pole i gotować/);
  state.character = null;
  narrator.narrate();
  state.character = at25([...earlier, ...mining.slice(0, -1)]);
  narrator.narrate('#/profesje/jubilerstwo');
  assert.equal(cards().length, 1);
  assert.match(cards()[0].textContent, /Rzadsze kamienie leżą głębiej/);
});

// Where the three open later than the Górnictwo (data/pace.json, levels 15 and 20), the
// chapter ends without their line, and the line comes on the Profesje tab at the level that
// brings them or the next one, not to a character long past it (0.8.115: before it nobody who
// went through the chapter in time heard it).
test('the line of the professions that open after the Górnictwo comes on the day they do', () => {
  const { unlocks } = state.content;
  const ahead = ['community', 'professions', 'crafting', 'mining', 'jewelcrafting'];
  const later = ['fishing', 'farming', 'cooking'];
  const said = () => cards().map((card) => card.textContent).join(' ');
  const visit = (hash, read, level, features) => {
    state.character = null;
    narrator.narrate();
    state.character = character({ read, level, features });
    globalThis.location.hash = hash;
    narrator.narrate(hash);
    return said();
  };
  state.user = { skipTutorials: false };
  state.content.unlocks = [...(unlocks ?? []).filter(({ id }) => id !== 'mining' && !later.includes(id)), { id: 'mining', level: 15 }, ...later.map((id) => ({ id, level: 20 }))];
  try {
    const earlier = [...intro, 'community-ending', 'quick-hunts-ending', ...['skills', 'community', 'quick-hunts', 'professions', 'crafting', 'settlement', 'evolution', 'towers'].flatMap(part)];
    const mining = part('mining');
    const halfway = [...earlier, ...mining.slice(0, -2)];
    assert.match(visit('#/profesje/jubilerstwo', halfway, 16, ahead), /Rzadsze kamienie leżą głębiej/);
    const over = [...halfway, 'mining-ending'];
    assert.equal(visit('#/profesje', over, 19, ahead), '');
    assert.match(visit('#/profesje', over, 20, [...ahead, ...later]), /^.*Od dziś możesz też łowić ryby, uprawiać pole i gotować/);
    assert.equal(visit('#/walka', over, 20, [...ahead, ...later]), '');
    assert.match(visit('#/profesje', over, 21, [...ahead, ...later]), /Od dziś możesz też łowić ryby/);
    assert.equal(visit('#/profesje', over, 22, [...ahead, ...later]), '');
    assert.equal(visit('#/profesje', [...over, 'mining-more'], 20, [...ahead, ...later]), '');
  } finally {
    state.content.unlocks = unlocks;
    state.character = null;
    narrator.narrate();
  }
});

// "Testuj samouczki" (app.js) starts a chapter anew: its line comes on the
// next look at its place, also when it was passed on this page. The
// Wyprawa Gildii's line passed, then "Od nowa": nothing came on the next
// look at the tab, only once the page was opened again (the review of 664).
test('a line passed on this page comes again once "Testuj samouczki" starts its chapter anew', async () => {
  state.user = { skipTutorials: false };
  // The Gildia's tabs and its Wyprawa's route, the places of two of its lines.
  const places = ['guild-tabs', 'guild-expedition-route'].map((guide) => {
    const element = globalThis.document.createElement('section');
    element.dataset.guide = guide;
    globalThis.document.body.append(element);
    page.places.set(`[data-guide="${guide}"]`, [element]);
    return element;
  });
  const lit = () => globalThis.document.body.find((node) => node.classList.contains('guide'));
  const next = async () => {
    globalThis.document.body.find((node) => node.classList.contains('guide-next'))[0].click();
    await settled();
  };
  const told = [...toldSoFar, 'community-ending', ...part('crafting'), ...part('settlement')];
  state.character = { ...character({ read: told }), guildTag: 'KRUK' };
  narrator.narrate('#/gildia/expedition');
  // The tabs first, then the Wyprawa.
  assert.equal(lit().length, 1);
  await next();
  assert.equal(lit().length, 1);
  await next();
  assert.equal(lit().length, 0);
  assert.deepEqual(sent.map((one) => one.body), [{ card: 'guild-tabs' }, { card: 'guild-expedition' }]);
  // The test row's answer: the lines unread on the server again.
  state.character = { ...character({ read: told }), guildTag: 'KRUK' };
  narrator.forgetPart('guild');
  narrator.narrate('#/gildia/expedition');
  assert.equal(lit().length, 1);
  // The light goes with the character, and the places with the screen.
  state.character = null;
  narrator.narrate();
  page.places.clear();
  for (const element of places) element.remove();
});

// The Walka's board of squares (1778 A): once the Portale open (character
// level 3), the Walka tab leads to the squares, not to the Eksploracja. The
// Portale chapter's lead points at the tab by its id, and from the squares,
// as from the Eksploracja before, the narrator opens the Portale himself; the
// Szybkie Polowanie's line takes the player from the squares to the hunting
// ground too (the author: "Będziesz musiał poprawić Samouczek itp.").
test("the Portale and the Szybkie Polowanie go on from the Walka's board of squares", () => {
  state.user = { skipTutorials: false };
  // At the third level, with no Profesje yet (they open at the tenth).
  const young = (read) => ({ ...character({ read, level: 3, features: ['quick-hunts', 'portals'] }), professions: null });
  // The Portale's card read: the narrator takes the player on to the Portale.
  state.character = young([...intro, ...part('quick-hunts'), 'portals-welcome']);
  for (const hash of ['#/walki', '#/walka']) {
    globalThis.location.hash = hash;
    narrator.narrate(hash);
    assert.equal(globalThis.location.hash, '#/portale', hash);
  }
  // The Portale told, the Szybkie Polowanie's card read: on to the hunting
  // ground, from the squares as from the Eksploracja.
  state.character = young([...intro, 'quick-hunts-welcome', ...part('portals')]);
  for (const hash of ['#/walki', '#/walka']) {
    globalThis.location.hash = hash;
    narrator.narrate(hash);
    assert.match(globalThis.location.hash, /^#\/walka\/[a-z0-9-]+\/[a-z0-9-]+$/, hash);
  }
  state.character = null;
  narrator.narrate();
  globalThis.location.hash = '#/walka';
});

// With the Bractwa module the Osada's tab opens the Świat with its two
// squares: the tab the narrator points at leads there, and he goes on to the
// Osada, or to the Labirynt in its Sala prób, by himself.
test('the Osada and the Labirynt go on from the Świat of the Bractwa module', () => {
  state.user = { skipTutorials: false };
  const others = (chapter) => state.content.tutorial.lines.filter((line) => line.chapter !== chapter).map((line) => line.id);
  for (const [chapter, welcome, level, target] of [['settlement', 'settlement-welcome', 20, '#/osada'], ['labyrinth', 'labyrinth-welcome', 60, '#/osada/trial-hall']]) {
    state.character = { ...character({ read: [...others(chapter), welcome], level, features: ['community', 'labyrinth'] }), labyrinth: {} };
    globalThis.location.hash = '#/swiat';
    narrator.narrate('#/swiat');
    assert.equal(globalThis.location.hash, target, chapter);
  }
  state.character = null;
  narrator.narrate();
  globalThis.location.hash = '#/walka';
});
