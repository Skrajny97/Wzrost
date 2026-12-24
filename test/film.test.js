// A film with a sound track comes to its end whatever the browser does with
// it (src/client/film.js), on a film that does as each test says: the one
// that plays, the one that ends as soon as it begins, the one that fails,
// stands still or waits for a tap.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';

import { filmPlayer } from '../src/client/film.js';

const SECONDS = 21.5;
const FILM = '/film.mp4';

// Plays a second of itself a second; `does` says how it plays its source:
// 'plays', 'ends' (at once), 'fails', 'stuck' (its data here, not moving),
// 'waits' (for its data) or 'refused' (NotAllowedError).
class Film extends EventTarget {
  constructor(does) {
    super();
    Object.assign(this, { does, muted: false, paused: true, ended: false, currentTime: 0, readyState: 0, error: null, poster: '/first.jpg', videoWidth: 720, videoHeight: 1280, played: [] });
  }
  get src() {
    return this.path ?? '';
  }
  set src(path) {
    Object.assign(this, { path, paused: true, ended: false, currentTime: 0, readyState: 0, error: null });
  }
  tell(event) {
    this.dispatchEvent(new Event(event));
  }
  async play() {
    const how = this.does(this);
    this.played.push(`${this.src} ${this.muted ? 'muted' : 'loud'} ${this.currentTime}: ${how}`);
    if (how === 'refused') throw Object.assign(new Error('a tap first'), { name: 'NotAllowedError' });
    Object.assign(this, { how, paused: false, ended: false });
    this.tell('play');
    if (how === 'fails') {
      this.error = { code: 4 };
      this.tell('error');
      throw Object.assign(new Error('no such film'), { name: 'NotSupportedError' });
    }
    if (how === 'waits') return new Promise(() => {});
    if (this.readyState === 0) this.tell('loadedmetadata');
    this.readyState = 4;
    if (how === 'ends') {
      this.currentTime += 0.0007;
      this.end();
    }
  }
  end() {
    Object.assign(this, { paused: true, ended: true });
    this.tell('ended');
  }
  pause() {
    this.paused = true;
  }
  second() {
    if (this.paused || this.how !== 'plays') return;
    this.currentTime = Math.min(SECONDS, this.currentTime + 1);
    this.tell('timeupdate');
    if (this.currentTime === SECONDS && !this.mute) this.end();
  }
}

describe('a film with a sound track', () => {
  let film;
  let told;
  const start = (does, loud) => {
    film = new Film(does);
    told = [];
    const player = filmPlayer(film, { src: FILM, seconds: SECONDS, onStill: () => told.push('still'), onEnd: () => told.push('end'), onChange() {} });
    player.start(loud);
    return player;
  };
  const pass = async (seconds) => {
    for (let n = 0; n < seconds; n += 1) {
      for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
      film.second();
      mock.timers.tick(1000);
      for (let turn = 0; turn < 5; turn += 1) await Promise.resolve();
    }
  };
  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
    globalThis.document = { hidden: false };
  });
  afterEach(() => {
    mock.timers.reset();
    delete globalThis.document;
  });

  test('plays to its end where the browser plays it, loud or muted, and only itself', async () => {
    for (const loud of [true, false]) {
      start(() => 'plays', loud);
      await pass(21);
      assert.deepEqual(told, []);
      await pass(10);
      assert.deepEqual(told, ['end']);
      assert.deepEqual(film.played, [`${FILM} ${loud ? 'loud' : 'muted'} 0: plays`]);
    }
  });

  test('without a tap first it plays muted, and a tap brings its sound with no other file', async () => {
    const player = start((one) => (one.muted ? 'plays' : 'refused'), true);
    await pass(3);
    assert.equal(film.muted, true);
    player.sound(true);
    await pass(30);
    assert.equal(film.muted, false);
    assert.deepEqual(told, ['end']);
    assert.deepEqual(film.played, [`${FILM} loud 0: refused`, `${FILM} muted 0: plays`]);
  });

  test('one that ends muted as soon as it begins: the still picture for a moment and then the end, once', async () => {
    start((one) => (one.muted ? 'ends' : 'refused'), true);
    await pass(3);
    assert.deepEqual(told, ['still']);
    await pass(60);
    assert.deepEqual(told, ['still', 'end']);
    assert.deepEqual(film.played, [`${FILM} loud 0: refused`, `${FILM} muted 0: ends`]);
  });

  test('a tap for the sound over the still picture plays it from the beginning', async () => {
    const player = start((one) => (one.muted ? 'ends' : 'plays'), false);
    await pass(3);
    player.sound(true);
    await pass(10);
    assert.deepEqual(told, ['still']);
    assert.deepEqual([film.muted, film.currentTime], [false, 10]);
    await pass(15);
    assert.deepEqual(told, ['still', 'end']);
  });

  test('one that stands still with its sound goes on muted', async () => {
    start((one) => (one.muted ? 'plays' : 'stuck'), true);
    await pass(7);
    assert.equal(film.muted, true);
    await pass(25);
    assert.deepEqual(told, ['end']);
  });

  test('where it does not play at all, the still picture and the end, once, and each new try as the first', async () => {
    for (const how of ['fails', 'ends', 'refused', 'stuck']) {
      const player = start(() => how, true);
      await pass(60);
      assert.deepEqual(told, ['still', 'end'], how);
      player.start(true);
      await pass(60);
      assert.deepEqual(told, ['still', 'end', 'still', 'end'], how);
    }
  });

  test('data that do not come: its first picture for as long as the film, then the end', async () => {
    start(() => 'waits', true);
    await pass(20);
    assert.deepEqual(told, []);
    await pass(10);
    assert.deepEqual(told, ['end']);
  });

  test('a film that stands at its end without a word has ended', async () => {
    start(() => 'plays', true);
    film.mute = true;
    await pass(23);
    assert.deepEqual(told, []);
    await pass(2);
    assert.deepEqual(told, ['end']);
    assert.equal(film.played.length, 1);
  });

  test('stopped, it says nothing more; back after another app it goes on; again from the beginning', async () => {
    const player = start(() => 'plays', true);
    await pass(5);
    globalThis.document.hidden = true;
    film.pause();
    await pass(60);
    globalThis.document.hidden = false;
    player.back();
    await pass(2);
    assert.equal(film.currentTime, 7);
    player.stop();
    await pass(60);
    assert.deepEqual(told, []);
    player.start(true);
    await pass(25);
    assert.deepEqual(told, ['end']);
    assert.equal(film.played.at(-1), `${FILM} loud 0: plays`);
  });
});

describe("Mikołaj's film", () => {
  const { film, filmSeconds } = JSON.parse(readFileSync(new URL('../data/winter.json', import.meta.url), 'utf8')).wigilia;

  test('is as long as the data say', () => {
    const file = readFileSync(new URL(`../src/client${film}`, import.meta.url));
    const header = file.indexOf('mvhd') + 4;
    assert.equal(file.readUInt32BE(header + 16) / file.readUInt32BE(header + 12), filmSeconds);
  });
});
