// The scene of an exploration under way as the page builds it (scenes.js
// walkScene): seen from farther away on a phone's fine screen (3437 B), as
// it always was on a coarser one and where pets are chosen, and two or three
// riding in layers, so that no head is hidden (3437 A). And the longer line of
// a guild's five beyond the Brama Wypraw (guild-map.js), low and, where it
// needs the room, from farther yet. On just enough of a page
// (helpers/narrator-page.js); the numbers alone: far-view.test.js and
// walk-line.test.js.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const animations = JSON.parse(readFileSync(new URL('../data/animations.json', import.meta.url), 'utf8'));
const styles = readFileSync(new URL('../src/client/styles.css', import.meta.url), 'utf8');
const saved = { CSS: globalThis.CSS, ResizeObserver: globalThis.ResizeObserver };
let walkScene;
const measured = [];

before(async () => {
  await page.ready;
  // No rare moment: the first comes at once, and the still page wants none.
  page.state.content = { ...page.state.content, animations: { ...animations, moments: { firstSeconds: [0, 0], seconds: [0, 0] } } };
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

test("a guild's five: everybody in one line, low, and on an older phone those riding from farther yet", () => {
  const height = ({ stage }) => stage.style.getPropertyValue('--land-height');
  const five = ['steed', 'horse', null, 'bison', 'stag'];
  const phone = drawn(five, { low: true });
  assert.deepEqual([phone.members.length, phone.scale, height(phone)], [5, 2 / 3, '160px']);
  assert.ok(phone.places.every((x, index) => index === 0 || x < phone.places[index - 1]), `${phone.places}`);
  // Two of the screen's pixels to the page's one: an exploration stays near.
  const older = drawn(five, { ratio: 2, low: true });
  assert.deepEqual([older.far, older.scale, height(older)], [true, 0.5, '120px']);
  const near = drawn(['steed', 'horse', 'stag'], { ratio: 2, low: true });
  assert.deepEqual([near.far, height(near)], [false, '192px']);
  // As wide as the page says it will be, it is so before it is laid out too.
  measured.length = 0;
  const { element } = walkScene({ party: { walkers: five.slice(1).map(rider) } }, { ...rider('steed'), mount: { id: 'steed' }, cosmetics: {} }, { far: true, low: true, width: 350 });
  assert.equal(height({ stage: element.querySelector('.scene-walk') }), '120px');
});

test("a companion rides when the one it goes for has a mount, not the player's own character", () => {
  const mate = { classId: 'warrior', appearance: 'female', form: null };
  const rides = (companions) => drawn([null], { companions }).members.map((holder) => holder.querySelector('.scene-ride') !== null);
  assert.equal(page.state.character?.mount ?? null, null);
  assert.deepEqual(rides([{ ...mate, rides: true }, { ...mate, rides: false }, mate]), [false, true, false, false]);
});
