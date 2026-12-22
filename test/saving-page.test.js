// The economical animations (3066 B) on the page, on just enough of one
// (helpers/narrator-page.js): "Animacje" has three choices, and the game
// proposes the economical ones once, only after minutes of play the phone
// did not keep up with (smoothness.js), never over a window and never again.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';
import { narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();
const stored = new Map();
const game = { nodes: null };
let motion;
let smoothness;
let offerSaving;
let motionSwitch;

before(async () => {
  await page.ready;
  globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem() {} };
  page.state.character = { id: 1, level: 40, tutorial: null };
  game.nodes = document.createElement('div');
  document.body.append(game.nodes);
  const byId = document.getElementById;
  document.getElementById = (id) => (id === 'view-game' ? game.nodes : byId(id));
  motion = await import('../src/client/motion.js');
  smoothness = await import('../src/client/smoothness.js');
  ({ offerSaving } = await import('../src/client/saving-offer.js'));
  ({ motionSwitch } = await import('../src/client/ui.js'));
});

const look = (at, fps, screen = 'walka') => ({ at, fps, screen });
const minutes = (fps, count = 12) => Array.from({ length: count }, (_, index) => look(index * 10000, typeof fps === 'function' ? fps(index) : fps));
const NOW = 125000;

describe('"Animacje" with three choices', () => {
  test('full, economical and off; the economical ones still move', () => {
    motion.setMotion('on');
    const choice = motionSwitch('motion-label');
    const buttons = choice.find((node) => node.tagName === 'BUTTON');
    assert.deepEqual(buttons.map((button) => button.textContent), ['Pełne', 'Oszczędne', 'Wyłączone']);
    const pressed = () => buttons.map((button) => button.getAttribute('aria-pressed'));
    assert.deepEqual(pressed(), ['true', 'false', 'false']);
    buttons[1].click();
    assert.deepEqual(pressed(), ['false', 'true', 'false']);
    assert.equal(stored.get('insight.motion'), 'saving');
    assert.deepEqual([motion.motionOn(), motion.fullMotion()], [true, false]);
    assert.ok(document.documentElement.classList.contains('saving'));
    buttons[2].click();
    assert.deepEqual([motion.motionOn(), motion.fullMotion()], [false, false]);
    assert.ok(document.documentElement.classList.contains('calm') && !document.documentElement.classList.contains('saving'));
    buttons[0].click();
    assert.deepEqual([motion.motionOn(), motion.fullMotion()], [true, true]);
  });
});

describe('whether the phone keeps up', () => {
  test('only two minutes of play mostly under 24 frames a second say it does not', () => {
    assert.equal(smoothness.strugglesIn(minutes(15), NOW), true);
    assert.equal(smoothness.strugglesIn(minutes(15, 11), NOW), false, 'too short a while');
    assert.equal(smoothness.strugglesIn(minutes(30), NOW), false, 'a phone saving its battery draws 30');
    assert.equal(smoothness.strugglesIn(minutes((index) => (index % 3 === 0 ? 60 : 15)), NOW), false, 'slow only now and then');
    assert.equal(smoothness.strugglesIn(minutes((index) => (index < 3 ? 60 : 15)), NOW), true);
    assert.equal(smoothness.strugglesIn(minutes(15), NOW + 6 * 60000), false, 'long ago');
  });

  test('the last minutes in numbers', () => {
    assert.equal(smoothness.smoothnessOf([], [], NOW), null);
    const looks = [...minutes(60, 5), look(60000, 31.4, 'oboz')];
    const told = smoothness.smoothnessOf(looks, [{ at: 1000, ms: 1234 }, { at: 2000, ms: 700 }], NOW);
    assert.deepEqual([told.usual, told.slowest.screen, told.pauses, told.longest, told.looks], [60, 'oboz', 2, 1234, 6]);
  });

  test('the phone and the browser by their own words', () => {
    const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
    const android = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
    const samsung = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36';
    const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';
    assert.equal(smoothness.deviceWords(iphone), 'iPhone, iOS 18.6, Safari 26.1');
    assert.equal(smoothness.deviceWords(android), 'Android 10, Chrome 143');
    assert.equal(smoothness.deviceWords(samsung), 'Android 10, Samsung Internet 29');
    assert.equal(smoothness.deviceWords(mac), 'Mac, Safari 26');
    assert.equal(smoothness.deviceWords(mac, 5), 'iPad, Safari 26');
    assert.equal(smoothness.deviceWords(''), '');
  });
});

describe('the economical animations proposed', () => {
  const slow = () => true;
  const note = () => game.nodes.find((node) => node.classList.contains('saving-offer'))[0];

  test('not while the phone keeps up, nor over a window, nor with the animations not full', () => {
    motion.setMotion('on');
    offerSaving(() => false);
    page.places.set('dialog[open], .guide', [game.nodes]);
    offerSaving(slow);
    page.places.delete('dialog[open], .guide');
    motion.setMotion('off');
    offerSaving(slow);
    assert.equal(note(), undefined);
  });

  test('once, in a note the player answers, and never again after "Nie, dziękuję"', () => {
    motion.setMotion('on');
    offerSaving(slow);
    assert.ok(note(), 'the note is there');
    assert.equal(stored.get('insight.savingAsked'), 'yes');
    offerSaving(slow);
    assert.equal(game.nodes.children.length, 1, 'one note');
    const [no, yes] = note().find((node) => node.tagName === 'BUTTON');
    assert.deepEqual([no.textContent, yes.textContent], ['Nie, dziękuję', 'Włącz oszczędne']);
    no.click();
    assert.equal(note(), undefined);
    assert.equal(motion.motionChoice(), 'on', 'nothing changes by itself');
    offerSaving(slow);
    assert.equal(note(), undefined, 'not again');
  });
});
