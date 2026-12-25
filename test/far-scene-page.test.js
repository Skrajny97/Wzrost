// The scene of an exploration under way as the page builds it (scenes.js
// walkScene): seen from farther away on a phone's fine screen (3437 B), as
// it always was on a coarser one and where pets are chosen, and two or three
// riding in layers, so that no head is hidden (3437 A). And a guild's five
// beyond the Brama Wypraw (guild-map.js), from as far as it takes for nobody to
// be over anybody (its numbers: clear-line.test.js). On just enough of a page
// (helpers/narrator-page.js); the numbers alone: far-view.test.js and
// walk-line.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
const cosmetics = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');
const saved = { CSS: globalThis.CSS, ResizeObserver: globalThis.ResizeObserver };
let walkScene;
const measured = [];

before(async () => {
  await page.ready;
  // No rare moment: the first comes at once, and the still page wants none.
  page.state.content = { ...page.state.content, cosmetics, animations: { ...animations, moments: { firstSeconds: [0, 0], seconds: [0, 0] } } };
  globalThis.ResizeObserver = class {
    constructor(told) {
      this.told = told;
    }
    observe(stage) {
      measured.push({ stage, told: this.told });
    }
  };
  ({ walkScene } = await import('../src/client/scenes.js'));
});
after(() => Object.assign(globalThis, saved));

const rider = (mount) => ({ classId: 'warrior', appearance: 'male', skin: null, evolution: null, mount });
// The scene on a screen with `ratio` pixels to one of the page's, laid out:
// the stand-in page has every box 350 px wide.
function drawn(mounts, { ratio = 3, zoom = true, companions = [], ...how } = {}) {
  globalThis.window.devicePixelRatio = ratio;
  globalThis.CSS = { supports: (name) => name === 'zoom' && zoom };
  const [lead, ...rest] = mounts.map(rider);
  const { element } = walkScene({ regionId: 'windfalls', party: { walkers: rest }, companions }, { ...lead, mount: lead.mount ? { id: lead.mount } : null, cosmetics: {} }, { far: true, ...how });
  const stage = element.querySelector('.scene-walk');
  globalThis.document.body.replaceChildren(element);
  for (const { stage: one, told } of measured) if (one === stage) told();
  element.remove();
  const members = stage.find((node) => node.classList.contains('scene-member'));
  return { stage, far: stage.classList.contains('scene-walk--far'), scale: Number(stage.style.getPropertyValue('--far') || 1), members, places: members.map((holder) => Number.parseFloat(holder.style.left)) };
}

test('everybody goes farther away on a fine screen, one alone or three, on foot or riding', () => {
  for (const mounts of [['horse'], [null], [null, null, null], ['horse', null], ['steed', 'bison', 'stag']]) {
    const near = drawn(mounts, { ratio: 2 });
    assert.deepEqual([near.far, near.scale], [false, 1], `${mounts}`);
    const seen = drawn(mounts, { ratio: 3 });
    assert.deepEqual([seen.far, seen.scale], [true, 2 / 3], `${mounts}`);
    // The scene is as high as ever, and the land behind has a size of its own.
    assert.equal(seen.stage.style.getPropertyValue('--land-height'), '192px');
    assert.equal(seen.stage.querySelector('.scene-land').style.getPropertyValue('--land-height'), '160px');
  }
  // A browser that cannot draw a part of the page smaller pixel for pixel.
  assert.equal(drawn(['horse'], { zoom: false }).far, false);
  // Where pets are chosen the scene is as it always was.
  assert.equal(drawn(['horse'], { far: false }).far, false);
});

test('from farther away there is more room between them, and they stay in the middle', () => {
  const near = drawn([null, null, null], { ratio: 2 }).places;
  const seen = drawn([null, null, null]).places;
  assert.deepEqual(near.map(Math.round), [70, 0, -70]);
  assert.deepEqual(seen, [88, 0, -88]);
  const riding = drawn(['steed', 'bison', 'stag']).places;
  assert.ok(riding[0] - riding[1] > 140 && riding[1] - riding[2] > 140, `${riding}`);
});

test('of two or three riding on the ground the one behind is over the one ahead, the riders over all, one on foot among the mounts', () => {
  const { members } = drawn(['steed', null, 'bison'], { ratio: 1 });
  assert.deepEqual(members.map((holder) => [holder.classList.contains('scene-member--ground'), holder.style.zIndex]), [[true, ''], [false, '3'], [true, '']]);
  // One riding alone among those on foot: the one ahead over the next, as before.
  const one = drawn(['steed', null, null], { ratio: 1 }).members;
  assert.deepEqual(one.map((holder) => [holder.classList.contains('scene-member--ground'), holder.style.zIndex]), [[false, '5'], [false, '4'], [false, '3']]);
  const layer = (selector) => Number(new RegExp(`${selector.replaceAll('.', '\\.')}[^{}]*\\{\\s*z-index: (\\d)`).exec(styles)?.[1]);
  const mounts = layer('.scene-member--ground > .scene-ride > .scene-ride-mount');
  const riders = layer('.scene-member--ground > .scene-ride > .scene-ride-rider');
  assert.deepEqual([mounts, riders], [3, 4]);
  assert.ok(layer('.scene-member--air > .scene-ride > .scene-ride-rider') < mounts, 'those in the air stay behind them all');
});

// A guild's five, `people` the character and those after it: as they look on
// the way (parties.js); laid out in a scene 350 px wide.
function five(people, { ratio = 2.8125, zoom = true, companions = [] } = {}) {
  globalThis.window.devicePixelRatio = ratio;
  globalThis.CSS = { supports: (name) => name === 'zoom' && zoom };
  const [lead, ...rest] = people.map((each) => ({ ...rider(null), pets: [], ...each }));
  const { mount, aura, trail, pets, ...look } = lead;
  const { element } = walkScene({ regionId: 'windfalls', party: { walkers: rest }, companions }, { ...look, mount: mount ? { id: mount } : null, cosmetics: { aura, trail, pets } }, { clear: true, width: 350 });
  const stage = element.querySelector('.scene-walk');
  const height = stage.style.getPropertyValue('--land-height');
  globalThis.document.body.replaceChildren(element);
  for (const { stage: one, told } of measured) if (one === stage) told();
  element.remove();
  const members = stage.find((node) => node.classList.contains('scene-member'));
  const shown = stage.find((node) => node.classList.contains('scene-pet') && !node.hidden);
  return { stage, height, members, shown, scale: Number(stage.style.getPropertyValue('--far') || 1), places: members.map((holder) => Number.parseFloat(holder.style.left)), has: (name) => stage.classList.contains(name) };
}

test("a guild's five: on every phone from as far as it takes, low, on foot softly, and as high from the first", () => {
  const people = ['steed', 'horse', null, 'bison', 'stag'].map((mount) => ({ mount }));
  const seen = (ratio) => {
    const { scale, height, stage, has, places } = five(people, { ratio });
    assert.equal(stage.style.getPropertyValue('--land-height'), height, 'it does not jump once it is laid out');
    assert.ok(places.every((x, index) => index === 0 || x < places[index - 1]), `${places}`);
    return [Math.round(scale * ratio * 100) / 100, height, has('scene-walk--soft'), has('scene-walk--soft-afoot')];
  };
  assert.deepEqual(seen(2.8125), [1, '85px', false, true]);
  assert.deepEqual(seen(3), [1, '80px', false, true]);
  assert.deepEqual(seen(2), [1, '120px', false, true]);
  // One pixel to one has no room for them here: drawn softly, all of them.
  assert.deepEqual(seen(1), [0.56, '133px', true, true]);
  // All on foot take less, and are as large as on an exploration.
  const walking = five([{}, {}, {}, {}, {}]);
  assert.deepEqual([walking.scale * 2.8125, walking.height, walking.has('scene-walk--soft-afoot')], [2, '170px', false]);
  // A browser that cannot draw a part of the page smaller: they share the room
  // of the scene as it always was.
  const old = five(people, { zoom: false });
  assert.deepEqual([old.has('scene-walk--far'), old.height, old.members.length], [false, '192px', 5]);
});

test("each of a five by its own width, with one pet at most in a place of its own, and a trail that ends before the next one", () => {
  const people = [{ mount: 'stag', pets: ['fox', 'raven'], aura: 'aura-ember', trail: 'trail-light' }, { mount: 'horse', trail: 'trail-fire' }, { classId: 'cleric', pets: ['mossling'] }, { mount: 'bison', pets: ['wisp'] }];
  const { places, shown, members } = five(people, { companions: [{ classId: 'mage', appearance: 'female', form: null, rides: false }] });
  // The fox behind the stag (not the raven too), the others' in their turn.
  assert.deepEqual(shown.map((pet) => /pets\/([a-z-]+)\.png/.exec(pet.style.getPropertyValue('--sheet'))[1]), ['fox-trot', 'mossling-hop', 'wisp']);
  const [fox, mossling, wisp] = shown.map((pet) => Number.parseFloat(pet.style.getPropertyValue('--x')));
  assert.ok(fox < places[0] - 78 && fox > places[1] + 50, `the fox at ${fox}: ${places}`);
  assert.ok(mossling < places[2] - 25 && mossling > places[3] + 60, `the mossling at ${mossling}: ${places}`);
  assert.ok(wisp < places[3] - 79 && wisp > places[4], `the wisp at ${wisp}: ${places}`);
  // It hovers behind its owner and does not fly about over the others.
  assert.deepEqual([shown[2].classList.contains('scene-pet--fly'), shown[1].classList.contains('scene-pet--hop')], [false, true]);
  // Those on foot, each by its look; of one on foot the trail's room is in its own, smaller pixels.
  assert.deepEqual(members.map((holder) => holder.dataset.look), [undefined, undefined, 'cleric-male', undefined, 'companion-mage-female']);
  const room = (holder) => Number.parseFloat(holder.style.getPropertyValue('--trail-room'));
  members.slice(0, 2).forEach((holder, index) => assert.ok(places[index] - room(holder) > places[index + 1] + 20, `the trail of ${index}`));
  assert.equal(members[0].querySelector('.scene-ribbon--short').classList.contains('scene-ribbon--prints'), true);
  assert.equal(members[1].querySelector('.scene-ribbon--short').classList.contains('scene-ribbon--prints'), false);
});

test("a companion rides when the one it goes for has a mount, not the player's own character", () => {
  const mate = { classId: 'warrior', appearance: 'female', form: null };
  const rides = (companions) => drawn([null], { companions }).members.map((holder) => holder.querySelector('.scene-ride') !== null);
  assert.equal(page.state.character?.mount ?? null, null);
  assert.deepEqual(rides([{ ...mate, rides: true }, { ...mate, rides: false }, mate]), [false, true, false, false]);
});
