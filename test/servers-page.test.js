// The page of a game with two servers (DECISIONS.md, „Wybór serwera i strona
// dwóch serwerów”): which one it is on and how its requests say so
// (src/client/server.js), the choice before the first character, the sheet of
// one who plays and the question before beginning anew
// (screens/servers.js; 3645 A), and what the page is told of the other server
// while it is open (sw.js). On just enough of a page (helpers/narrator-page.js).
// The names are made up.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { runInNewContext } from 'node:vm';

import data from '../data/servers.json' with { type: 'json' };
import { button, narratorPage } from './helpers/narrator-page.js';

const page = narratorPage();

describe('which server the page is on', () => {
  const saved = {};
  let turn = 0;
  // A page opened at `hash` with what the browser's stores hold, as a tab opened
  // anew: `hear(hash)` is what it does with an address that comes later.
  async function opened({ hash = '#/walka', tab = null, device = null, closed = false } = {}) {
    const store = (value) => {
      const kept = new Map(value === null ? [] : [['insight-server', value]]);
      const can = () => {
        if (closed) throw new Error('closed');
      };
      return { kept, getItem: (key) => (can(), kept.get(key) ?? null), setItem: (key, to) => (can(), kept.set(key, String(to))), removeItem: (key) => (can(), kept.delete(key)) };
    };
    const listeners = [];
    const seen = { tab: store(tab), device: store(device), reloads: 0 };
    const place = { hash, pathname: '/', search: '', reload: () => (seen.reloads += 1) };
    Object.assign(globalThis, { sessionStorage: seen.tab, localStorage: seen.device, location: place, addEventListener: (_, listener) => listeners.push(listener) });
    globalThis.history = { replaceState: (_, __, to) => (place.hash = to.slice(to.indexOf('#'))) };
    turn += 1;
    const server = await import(`../src/client/server.js?page=${turn}`);
    const hear = (to) => {
      place.hash = to;
      let stopped = false;
      for (const listener of listeners) listener({ stopImmediatePropagation: () => (stopped = true) });
      return stopped;
    };
    return { server, seen, place, hear, kept: () => [seen.tab.kept.get('insight-server') ?? null, seen.device.kept.get('insight-server') ?? null] };
  }
  before(async () => {
    await page.ready;
    for (const name of ['sessionStorage', 'localStorage', 'location', 'history', 'addEventListener']) saved[name] = globalThis[name];
  });
  after(() => {
    for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
  });

  test("the game's own until told otherwise, then the tab's, then the device's", async () => {
    for (const [stores, expected] of [[{}, '0'], [{ device: '1' }, '1'], [{ tab: '0', device: '1' }, '0'], [{ device: 'jeden' }, '0'], [{ device: '12' }, '0'], [{ device: '1', closed: true }, '0']]) {
      assert.equal((await opened(stores)).server.serverHere(), expected, JSON.stringify(stores));
    }
  });

  test('every request names another server, but the ones all answer alike', async () => {
    const { server } = await opened({ device: '1' });
    const asked = ['/api/me', '/api/content?v=1.2.3&lang=pl', '/api/insight/topic?id=7', '/api/health', '/api/strings', '/art/areas/pond.png'];
    assert.deepEqual(asked.map(server.addressHere), ['/api/s1/me', '/api/s1/content?v=1.2.3&lang=pl', '/api/s1/insight/topic?id=7', '/api/health', '/api/strings', '/art/areas/pond.png']);
    const own = (await opened()).server;
    assert.deepEqual(asked.map(own.addressHere), asked);
  });

  test('an address that names one is followed and goes on without it', async () => {
    const back = await opened({ hash: '#/s1/sklep/punkty', device: '0' });
    assert.deepEqual([back.server.serverHere(), back.place.hash, back.kept()], ['1', '#/sklep/punkty', ['1', '1']]);
    // With the browser's stores closed too.
    const closed = await opened({ hash: '#/s1/walka', closed: true });
    assert.deepEqual([closed.server.serverHere(), closed.place.hash], ['1', '#/walka']);

    // While the page is open: this one's place, or the page anew on the other,
    // before any part of the game hears the address.
    const open = await opened({ device: '1' });
    assert.equal(open.hear('#/s1/osada'), false);
    assert.deepEqual([open.place.hash, open.seen.reloads], ['#/osada', 0]);
    assert.equal(open.hear('#/sklep'), false);
    assert.equal(open.hear('#/s0/walka'), true);
    assert.deepEqual([open.place.hash, open.seen.reloads], ['#/s0/walka', 1]);
    open.server.goToServer('0');
    assert.deepEqual([open.place.hash, open.seen.reloads], ['#/s0/walka', 2]);
  });

  test('kept as it plays on, and forgotten with the sign-out', async () => {
    const { server, kept } = await opened();
    assert.deepEqual(kept(), [null, null]);
    server.playOn('1');
    assert.deepEqual([server.serverHere(), kept()], ['1', ['1', '1']]);
    server.forgetServer();
    assert.deepEqual([server.serverHere(), kept()], ['0', [null, null]]);
  });
});

describe('the choice of the server', () => {
  const RADOMIRA = { name: 'Radomira', level: 45, classId: 'mage', className: 'Mag', appearance: 'female', skin: 'fair', evolution: null };
  const SULIMIR = { ...RADOMIRA, name: 'Sulimir', appearance: 'male' };
  const [NEW, OLD] = data.servers;
  const both = (own = {}) => data.servers.map((server) => ({ ...server, own: own[server.id] ?? null }));
  let servers;
  let sheet;
  let chosen;
  before(async () => {
    await page.ready;
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.CustomEvent ??= class {};
    page.state.content = { ...page.state.content, skins: { default: 'fair', tones: [] }, evolutionArt: { forms: {} } };
    servers = await import('../src/client/screens/servers.js');
    sheet = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [sheet]);
    globalThis.document.body.append(sheet);
  });
  beforeEach(() => {
    chosen = [];
    sheet.replaceChildren();
  });
  const cardsIn = (place) => place.find((node) => node.classList.contains('server-card'));
  const said = (node) => node.textContent;
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

  // The screen for an answer of GET /api/servers.
  function screen(answer) {
    const box = globalThis.document.createElement('div');
    servers.renderServers(box, answer, async (server) => chosen.push(server.id));
    return box;
  }

  test('a new player sees the server for new players first, and picks either', async () => {
    const box = screen({ servers: both(), inviter: null });
    const [first, second] = cardsIn(box);
    assert.match(said(first), new RegExp(`Polecany nowym graczom${NEW.name}${NEW.text}Zacznij tutaj`));
    assert.match(said(second), new RegExp(`^${OLD.name}${OLD.text}Zacznij tutaj`));
    assert.deepEqual([first, second].map((card) => card.classList.contains('server-card--best')), [true, false]);
    assert.match(said(box), /Na każdym serwerze grasz osobną postacią\. Nie da się jej potem przenieść\./);
    assert.match(said(box), /Serwer zmienisz później w Ustawieniach\.$/);
    for (const card of [second, first]) card.click();
    await settled();
    assert.deepEqual(chosen, ['0', '1']);
  });

  test("one who came by a friend's link sees first where that friend plays", () => {
    for (const [at, order] of [['0', ['0', '1']], ['1', ['1', '0']]]) {
      const box = screen({ servers: both(), inviter: { server: at, ...RADOMIRA } });
      const cards = cardsIn(box);
      assert.deepEqual(cards.map((card) => card.dataset.server), order);
      assert.match(said(cards[0]), /^Tu gra Radomira/);
      assert.equal(cards[0].find((node) => node.classList.contains('server-mark-bust')).length, 1);
      assert.doesNotMatch(said(box), /Polecany/);
      assert.ok(said(box).includes(`Radomira gra na Serwerze ${at}. Nagrody za zaproszenie dostaniecie tylko tam.`));
      assert.match(said(box), /Postaci nie da się potem przenieść na drugi serwer\.$/);
    }
  });

  test('one who plays sees whom he has on each, and goes at once where he has someone', async () => {
    servers.openServers({ servers: both({ 0: RADOMIRA, 1: SULIMIR }) }, { here: '0', playing: true, onGo: async (id) => chosen.push(id) });
    const [current, other] = cardsIn(sheet);
    assert.match(said(current), /^Grasz terazSerwer 0RadomiraMag · poziom 45$/);
    assert.match(said(other), /^Serwer 1SulimirMag · poziom 45Przejdź$/);
    // The one he is on leads nowhere.
    assert.deepEqual([current.tagName, other.tagName], ['DIV', 'BUTTON']);
    other.click();
    await settled();
    assert.deepEqual(chosen, ['1']);
  });

  test('where he has nobody he is asked first, in the words of the one who stays', async () => {
    for (const [stays, words] of [[RADOMIRA, 'Radomira zostaje na Serwerze 0, a jej wyprawy i prace trwają dalej.'], [SULIMIR, 'Sulimir zostaje na Serwerze 0, a jego wyprawy i prace trwają dalej.']]) {
      servers.openServers({ servers: both({ 0: stays }) }, { here: '0', playing: true, onGo: async (id) => chosen.push(id) });
      const [, other] = cardsIn(sheet);
      assert.match(said(other), /Nie masz tu jeszcze postaci\.Przejdź$/);
      other.click();
      await settled();
      assert.deepEqual(chosen, []);
      assert.match(said(sheet), /Przejść na Serwer 1\?Zaczniesz tam od początku, z nową postacią\./);
      assert.ok(said(sheet).includes(words));
      const [stay, go] = sheet.find((node) => node.tagName === 'BUTTON' && node.classList.contains('button'));
      stay.click();
      assert.deepEqual([sheet.open, chosen], [false, []]);
      go.click();
      await settled();
      assert.deepEqual(chosen.splice(0), ['1']);
    }
  });

  test('before the first character here he is back in his game without a question; a server that is away leads nowhere', async () => {
    servers.openServers({ servers: both({ 0: RADOMIRA }) }, { here: '1', playing: false, onGo: async (id) => chosen.push(id) });
    const [current, other] = cardsIn(sheet);
    assert.match(said(current), /^Jesteś tutajSerwer 1Nie masz tu jeszcze postaci\.$/);
    other.click();
    await settled();
    assert.deepEqual(chosen, ['0']);

    const away = both({ 0: RADOMIRA }).map((server) => (server.id === '1' ? { ...server, away: true } : server));
    servers.openServers({ servers: away }, { here: '0', playing: true, onGo: async (id) => chosen.push(id) });
    const [, gone] = cardsIn(sheet);
    assert.deepEqual([gone.tagName, said(gone)], ['DIV', 'Serwer 1Teraz nie odpowiada. Spróbuj ponownie za chwilę.']);
  });

  test('the line over „Nowa postać” says the server and leads to the change', async () => {
    const line = servers.serverLine(NEW, async () => chosen.push('change'));
    assert.equal(said(line), 'Serwer 1Zmień');
    globalThis.document.body.append(line);
    button('server-line-change').click();
    await settled();
    assert.deepEqual(chosen, ['change']);
  });
});

describe('the news of the phone while the game is open (sw.js)', () => {
  const script = readFileSync(new URL('../src/client/sw.js', import.meta.url), 'utf8');
  // What the worker does with a message of the server: shows it, or tells the
  // pages in front of the player.
  async function hears(message, { visible = [true], endpoint = 'https://fcm.googleapis.com/fcm/send/1' } = {}) {
    const listeners = {};
    const done = { shown: [], told: [] };
    const windows = visible.map((front, at) => ({ visibilityState: front ? 'visible' : 'hidden', postMessage: (words) => done.told.push([at, words]) }));
    const self = {
      addEventListener: (type, listener) => (listeners[type] = listener),
      clients: { matchAll: async () => windows },
      registration: { pushManager: { getSubscription: async () => ({ endpoint }) }, showNotification: async (title, { data: { url } }) => done.shown.push([title, url]) },
    };
    runInNewContext(script, { self, URL, caches: {}, fetch: null });
    let work;
    listeners.push({ data: { json: () => message }, waitUntil: (promise) => (work = promise) });
    await work;
    // The worker's own objects, as plain ones of the test's.
    return JSON.parse(JSON.stringify(done));
  }
  const NEWS = { title: 'Koniec wyprawy · Serwer 1', body: 'Raport czeka na odbiór.', tag: 's1-hunt', url: '#/s1/walka', at: 1 };

  test('the pages in front of the player are told, and the phone stays quiet', async () => {
    const { title, body, url } = NEWS;
    assert.deepEqual(await hears(NEWS, { visible: [true, false, true] }), { shown: [], told: [0, 2].map((at) => [at, { type: 'news', title, body, url }]) });
  });

  test('without a page in front, on an iPhone and for the test notice the phone shows it', async () => {
    const shown = { shown: [[NEWS.title, NEWS.url]], told: [] };
    assert.deepEqual(await hears(NEWS, { visible: [false] }), shown);
    assert.deepEqual(await hears(NEWS, { visible: [] }), shown);
    assert.deepEqual(await hears(NEWS, { endpoint: 'https://web.push.apple.com/1' }), shown);
    assert.deepEqual(await hears({ ...NEWS, always: true }), shown);
  });
});
