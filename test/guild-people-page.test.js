// The guild's Członkowie as portraits and a member's card on the page (src/client/
// guild-people.js; GUILD_PEOPLE; DECISIONS.md, „Gildia: członkowie, karta członka i własne
// rangi”): who stands on the page and in what order, with what marks; what a card tells at
// once, from the server and at a tap; who sees which button; and all the list of before could
// do: applications, inviting and taking an invitation back, a Nowicjusz taken in for good,
// removing and leaving. On just enough of a page (helpers/narrator-page.js); the names are
// synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const rules = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const { card, own, rights, seals, ranks: rankWords } = rules.people;
const CARD = { ...card, tiles: card.tiles.filter(({ id }) => id !== 'keeper').map(({ id, name, art }) => ({ id, name, art })), $comment: undefined };
// The guild's own ranks, which come with the card from the server (GUILD_PEOPLE).
const PEOPLE = { own, rights, seals, noviceDays: 3, texts: rankWords.texts, elsewhere: rankWords.elsewhere };
const [HOUR, DAY] = [3600000, 24 * 3600000];
const now = Date.now();
const EVERY = ['recruit', 'remove', 'chest', 'forum'];
const RANKS = [
  { id: 'leader', standing: true, name: 'Lider', seal: null, may: EVERY },
  { id: 'deputy', standing: true, name: 'Zastępca', seal: 'smiths', may: EVERY },
  { id: 7, name: 'Taktyk', seal: 'hunters', may: ['chest', 'forum'] },
  { id: 'member', standing: true, name: 'Członek', seal: null, may: ['chest', 'forum'] },
  { id: 'novice', standing: true, name: 'Nowicjusz', seal: null, may: ['forum'] },
];
const person = (id, name, rankId, more = {}) => ({ id, name, rankId, classId: 'warrior', appearance: 'male', skin: 'light', evolution: null, outfit: null, level: 40 + id, nameColor: null, own: false, online: false, lastSeen: now - 2 * HOUR, weekFame: 10 * id, heroes: [], ...more });
// As the server has them: the leader, the deputies, then as they joined.
const MEMBERS = [
  person(1, 'Stanimir', 'leader', { online: true, lastSeen: now }),
  person(2, 'Witosława', 'deputy', { appearance: 'female', lastSeen: now - 30 * HOUR, weekFame: 300 }),
  person(5, 'Wszechświętosławomir', 'member', { lastSeen: now - 7 * DAY - HOUR, weekFame: 0 }),
  person(6, 'Unisława', 'novice', { appearance: 'female', noviceUntilText: 'do 15.01, 20:00', online: true, lastSeen: now }),
  person(4, 'Radogost', 7, { nameColor: '#ff8a4c', heroes: [{ kind: 'slayer', name: 'Pogromca', tip: 'Pogromca poprzedniego tygodnia' }], lastSeen: now - 4 * DAY + HOUR, weekFame: 140 }),
];
const squares = (since) => {
  const all = {
    den: { count: 11, most: 12, said: '11 z 12 ataków, 68,4 mln obrażeń' },
    trials: { count: 9, most: 10, said: '9 z 10 prób' },
    conquest: { count: 12, most: 12, said: '12 z 12 ataków' },
    gate: { count: 3, most: 4, said: '3 z 4 wypraw' },
    siege: { count: 13, most: 17, said: '13 z 17 rozkazów' },
    gifts: { goods: [{ id: 'wood', name: 'Drewno', count: 4200 }, { id: 'gold', name: 'Złoto', count: 1250000 }] },
    help: { count: 18, said: '18 pomocy przy budowach i pracy' },
    chest: { put: 12, took: 7, said: 'Włożone: 12, wzięte: 7' },
  };
  if (!since) return all;
  return Object.fromEntries(Object.entries({ ...all, den: { count: 1240, said: '1240 ataków' }, gifts: { goods: [{ id: 'stone', name: 'Kamień', count: 30 }] }, chest: { put: 0, took: 0, said: 'Włożone: 0, wzięte: 0' } }).map(([id, one]) => [id, { ...one, since }]));
};
const LINES = [
  { kind: 'chest', at: now - 60000, text: 'Ze Skrzyni:', name: 'Topór Peruna +6', color: '#e0a03c', base: 'perun-axe' },
  ...[1, 2, 3, 4, 5, 6].map((turn) => ({ kind: turn === 2 ? 'den' : 'help', at: now - turn * HOUR, text: turn === 2 ? 'Leże Bestii: 3 ataki' : `Pomoc: ${turn + 1} razy` })),
  { kind: 'chest', at: now - 30 * HOUR, text: 'Do Skrzyni:', name: 'Kwarc ×40', good: { kind: 'mineral', key: 'quartz' } },
  ...Array.from({ length: 6 }, (_, turn) => ({ kind: 'conquest', at: now - (40 + turn) * HOUR, text: `Podbój: Kopalnia ${turn + 1}` })),
  { kind: 'joined', at: now - 66 * DAY, text: 'Dołączył do gildii' },
];

describe('Członkowie gildii na stronie', () => {
  const page = narratorPage();
  const stored = new Map();
  let state;
  let sent;
  let answers;
  let guild;
  let kept;
  let dialog;
  let mountGuildPage;
  let screen;
  let mounted;

  before(async () => {
    await page.ready;
    ({ state } = page);
    globalThis.HTMLElement ??= class {};
    globalThis.SVGElement ??= class {};
    globalThis.HashChangeEvent ??= class { type = 'hashchange'; };
    // The clock of the help on the page of before (guild-help.js) holds nobody up.
    const every = globalThis.setInterval;
    globalThis.setInterval = (run, wait, ...more) => every(run, wait, ...more).unref();
    // The one window of the page: closed, it tells it a moment later, as a browser does.
    dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    dialog.removeEventListener = (type, listener) => (dialog.listeners[type] = (dialog.listeners[type] ?? []).filter((one) => one !== listener));
    dialog.close = () => {
      dialog.open = false;
      setTimeout(() => dialog.dispatchEvent({ type: 'close' }), 0);
    };
    page.places.set('#sheet', [dialog]);
    kept = { fetch: globalThis.fetch, content: state.content, storage: globalThis.localStorage, history: globalThis.history };
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    globalThis.history = { state: null, pushState: (_state, _title, hash) => (globalThis.location.hash = hash) };
    globalThis.window.dispatchEvent = () => true;
    globalThis.location.replace = (hash) => (globalThis.location.hash = hash);
    state.content = {
      ...state.content,
      guildBoard: { partNames: { members: 'Członkowie', guild: 'Ogłoszenia' }, places: [{ id: 'hall', name: 'Sala Narad', parts: ['members', 'guild'] }], texts: {} },
      guildFame: { champion: 'Najlepsza gildia poprzedniego tygodnia' },
      // For a character's own card.
      classes: [],
      slots: [],
      animations: { dayParts: [{ id: 'day', from: 0 }] },
      guildCard: CARD,
      guildPeople: PEOPLE,
    };
    globalThis.fetch = async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : undefined;
      sent.push([options.method ?? 'GET', String(path), body]);
      const answer = answers[String(path).split('?')[0]] ?? {};
      const { status = 200, ...data } = typeof answer === 'function' ? answer(body, String(path)) : answer;
      return new Response(JSON.stringify(data), { status });
    };
    const { setCharacter } = await import('../src/client/state.js');
    setCharacter({ id: 1, name: 'Stanimir', level: 41, features: ['community'], guildTag: 'SG', tutorial: null });
    ({ mountGuildPage } = await import('../src/client/screens/guild.js'));
    // The guild the chat knows of before its page is opened.
    (await import('../src/client/chat-news.js')).guildSeen({ guild: { name: 'Strażnicy Grodu', tag: 'SG' } });
  });
  after(() => {
    mounted?.unmount();
    globalThis.fetch = kept.fetch;
    globalThis.localStorage = kept.storage;
    globalThis.history = kept.history;
    state.content = kept.content;
  });
  beforeEach(() => {
    mounted?.unmount();
    dialog.open = false;
    dialog.listeners = {};
    dialog.replaceChildren();
    sent = [];
    page.toastBox.textContent = '';
    guild = { id: 3, name: 'Strażnicy Grodu', tag: 'SG', size: 30, role: 'leader', ranks: RANKS, rankId: 'leader', may: EVERY, members: MEMBERS.map((one) => ({ ...one, own: one.id === 1 })), invited: [], friends: [], applications: { open: true, from: 1, levelMost: 100, waiting: [] }, champion: false, renaming: null };
    answers = {
      '/api/guild': () => ({ guild, invites: [], rules: { size: 30 } }),
      '/api/guild/member': (_body, path) => {
        const one = guild.members.find(({ id }) => String(id) === path.split('=')[1]);
        return { member: { ...one, className: 'Burzyciel', joinedAt: now - 66 * DAY - HOUR }, count: guild.members.length, week: { fame: 214, place: 3, squares: squares() }, all: { fame: 2386, place: 1, squares: squares('2026-01-02') }, lines: LINES };
      },
      '/api/guild/todo': { todo: null, help: 0, asked: 0 },
    };
  });

  // As one who may do `may`, of the rank `rankId`: the member `id`.
  const asWho = (id, rankId, may) => {
    guild.members = MEMBERS.map((one) => ({ ...one, own: one.id === id }));
    Object.assign(guild, { rankId, may, role: rankId === 'leader' ? 'leader' : rankId === 'deputy' ? 'deputy' : 'member' });
    if (!may.includes('recruit')) guild.applications = undefined;
  };
  const rest = async () => {
    for (let turn = 0; turn < 3; turn += 1) await settled();
  };
  const plain = (text) => text.replace(/[\u200b\u00ad]/g, '').replaceAll('\u00a0', ' ');
  const words = (node) => plain(node.textContent);
  const all = (name, root = screen) => root.find((node) => node.classList.contains(name));
  const open = async () => {
    globalThis.location.hash = '#/gildia/members';
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountGuildPage(screen, { params: { tab: 'members' } });
    await rest();
  };
  const tap = async (node) => {
    node.click();
    await rest();
  };
  const buttons = (root) => root.find((node) => node.tagName === 'BUTTON');
  const button = (name, root = dialog) => {
    const found = buttons(root).find((node) => words(node) === name);
    assert.ok(found, `${name}: ${buttons(root).map(words).join(' | ')}`);
    return found;
  };
  const way = (name) => screen.find((node) => node.classList.contains('way-row')).find((node) => words(node).startsWith(name));
  const tiles = () => all('people-tile').map((node) => [words(all('people-name', node)[0]), words(all('people-line', node)[0])]);
  const openCard = async (name) => tap(all('people-tile').find((node) => words(node).includes(name)));
  // The window's own cross, as the page wires it: the window hears the tap first.
  const cross = async () => {
    const [close] = all('sheet-close', dialog);
    dialog.dispatchEvent({ type: 'click', target: close });
    await tap(close);
  };
  const does = () => all('people-does', dialog)[0].children.map(words);
  const asked = (path) => sent.filter(([, one]) => one.startsWith(path));
  const lines = () => all('people-did', dialog).map((node) => words(node.find(({ tagName }) => tagName === 'P')[0]));

  test('a portrait for each: by rank with its seal, who is in the game, who is long away, the badges and the coloured names', async () => {
    await open();
    assert.equal(words(all('people-count')[0]), '5 z 30 w grze: 2');
    assert.deepEqual(tiles(), [['Stanimir', 'Lider'], ['Witosława', 'Zastępca'], ['Radogost', 'Taktyk'], ['Wszechświętosławomir', 'Członek'], ['Unisława', 'Nowicjusz']]);
    const marks = (name) => {
      const tile = all('people-tile').find((node) => words(node).includes(name));
      return ['people-tile--own', 'people-seal', 'people-sign', 'friend-status--online', 'people-away', 'hero-badge', 'name--framed', 'people-line--ranked'].filter((one) => tile.classList.contains(one) || all(one, tile).length > 0);
    };
    assert.deepEqual(marks('Stanimir'), ['people-tile--own', 'people-sign', 'friend-status--online', 'people-line--ranked']);
    // Thirty hours away shows on the page sorted by it, not on the portrait.
    assert.deepEqual(marks('Witosława'), ['people-seal', 'people-line--ranked']);
    assert.deepEqual(marks('Radogost'), ['people-seal', 'hero-badge', 'name--framed', 'people-line--ranked']);
    assert.deepEqual(marks('Wszech'), ['people-away']);
    assert.equal(words(all('people-away')[0]), '7 dni');
    // A name too long for a line breaks between its words.
    assert.equal(all('people-name').find((node) => words(node).startsWith('Wszech')).textContent, 'Wszechświęto\u200bsławomir');
    // The guild's own ranks counted, and none waiting to be taken in.
    assert.deepEqual(all('way-row').map(words), ['Rangi1 własna', 'Zgłoszenianikt nie czeka', 'Zaprośwolne miejsca: 25', 'Opuść gildię']);
    assert.equal(all('community-dot').length, 0);
    // What is waiting in the guild is asked for anew, for its dots.
    assert.deepEqual(sent.map(([method, path]) => `${method} ${path}`).sort(), ['GET /api/guild', 'GET /api/guild/todo']);
    // The best guild of last week is told of it, and of a name its leader has to change.
    guild.champion = true;
    guild.renaming = 'Lider musi zmienić nazwę gildii.';
    await open();
    assert.ok(words(screen).includes('Najlepsza gildia poprzedniego tygodnia') && words(screen).includes('Lider musi zmienić nazwę gildii.'));
  });

  test('sorted by when they were in the game or by the Sława, and so also on the next visit', async () => {
    await open();
    await tap(button('W grze', screen));
    assert.deepEqual(tiles(), [['Stanimir', 'teraz'], ['Unisława', 'teraz'], ['Witosława', 'wczoraj'], ['Radogost', '3 dni temu'], ['Wszechświętosławomir', '7 dni temu']]);
    await tap(button('Sława', screen));
    const byFame = [['Witosława', '300 Sławy'], ['Radogost', '140 Sławy'], ['Unisława', '60 Sławy'], ['Stanimir', '10 Sławy'], ['Wszechświętosławomir', '0 Sławy']];
    assert.deepEqual([tiles(), stored.get('insight-guild-member-sort')], [byFame, 'fame']);
    assert.equal(all('people-line--ranked').length, 0);
    assert.equal(button('Sława', screen).getAttribute('aria-pressed'), 'true');
    await open();
    assert.deepEqual(tiles(), byFame);
    await tap(button('Ranga', screen));
    assert.equal(stored.get('insight-guild-member-sort'), 'rank');
  });

  test('a card opens at once with what the list knows, then with the numbers of this week and from the start', async () => {
    await open();
    all('people-tile').find((node) => words(node).includes('Radogost')).click();
    assert.ok(dialog.open);
    assert.match(words(dialog), /^RadogostTaktykPogromca/);
    assert.deepEqual(all('people-pocket-count', dialog).map(words), Array(8).fill('…'));
    await rest();
    assert.deepEqual(asked('/api/guild/member').map(([, path]) => path), ['/api/guild/member?id=4']);
    assert.match(words(all('people-who-text', dialog)[0]), /^RadogostTaktykPogromcaBurzyciel, poziom 44W gildii od \d+ \p{L}+, 66 dniW grze 3 dni temu$/u);
    assert.equal(words(all('people-fame', dialog)[0]), '214 Sławy3. miejsce z 5Ten tydzieńOd początku');
    const numbers = () => all('people-pocket', dialog).map((node) => [words(all('seat-pocket-name', node)[0]), words(all('people-pocket-count', node)[0])]);
    assert.deepEqual(numbers(), [['Leże Bestii', '11/12'], ['Próby', '9/10'], ['Podbój', '12/12'], ['Brama', '3/4'], ['Oblężenie', '13/17'], ['Wpłaty', '1,3 mln'], ['Pomoc', '18'], ['Skrzynia', '+12 −7']]);
    // The last things, four at first and more at a tap.
    assert.equal(words(all('people-label', dialog)[0]), 'OstatnioWcześniejsze');
    assert.deepEqual(lines(), ['Ze Skrzyni: Topór Peruna +6', 'Pomoc: 2 razy', 'Leże Bestii: 3 ataki', 'Pomoc: 4 razy']);
    await tap(button('Wcześniejsze'));
    assert.deepEqual([lines().length, lines().at(-1), all('people-earlier', dialog).length], [12, 'Podbój: Kopalnia 4', 1]);
    await tap(button('Wcześniejsze'));
    assert.deepEqual([lines().length, lines().at(-1), all('people-earlier', dialog).length], [15, 'Dołączył do gildii', 0]);

    // A square tapped: its number in words and the last things from there; again, all of them.
    const tapped = (id) => tap(all('people-pocket', dialog).find((node) => node.getAttribute('data-tile') === id));
    await tapped('den');
    assert.deepEqual([words(all('people-label', dialog)[0]), words(all('people-sum', dialog)[0]), lines()], ['Leże Bestii', '11 z 12 ataków, 68,4 mln obrażeń', ['Leże Bestii: 3 ataki']]);
    await tapped('chest');
    assert.deepEqual([words(all('people-sum', dialog)[0]), lines()], ['Włożone: 12, wzięte: 7', ['Ze Skrzyni: Topór Peruna +6', 'Do Skrzyni: Kwarc ×40']]);
    await tapped('gifts');
    assert.deepEqual([all('people-sum', dialog), all('people-did', dialog).map(words)], [[], ['Drewno4200', 'Złoto1 250 000']]);
    await tapped('gifts');
    assert.deepEqual([words(all('people-label', dialog)[0]), lines().length], ['Ostatnio', 15]);

    // From the start: nothing to compare with, and since when each is counted.
    await tapped('den');
    await tap(button('Od początku'));
    assert.equal(words(all('people-fame', dialog)[0]), '2386 Sławy1. miejsce z 5Ten tydzieńOd początku');
    // Without gold the most of another good, with its picture.
    assert.deepEqual(numbers().filter((_, index) => [0, 5, 7].includes(index)), [['Leże Bestii', '1240'], ['Wpłaty', '30'], ['Skrzynia', '0']]);
    assert.match(words(all('people-label', dialog)[0]), /^Leże Bestiiod 2 stycznia( 2026)?$/);
    // The card opened again shows what it had, while it is asked anew.
    await cross();
    all('people-tile').find((node) => words(node).includes('Radogost')).click();
    assert.equal(words(all('people-pocket-count', dialog)[0]), '11/12');
    await rest();
    assert.equal(asked('/api/guild/member').length, 2);
  });

  test('no numbers: the reason in their place; no gifts: said so', async () => {
    answers['/api/guild/member'] = { status: 500, error: { code: 'internal', message: 'Coś poszło nie tak.' } };
    await open();
    await openCard('Unisława');
    assert.equal(words(all('people-more', dialog)[0]), 'Coś poszło nie tak.');
    assert.match(words(dialog), /Nowicjusz do 15\.01, 20:00/);
    const given = answers['/api/guild'];
    answers['/api/guild/member'] = () => ({ member: { className: 'Kapłanka', joinedAt: now - HOUR }, count: 5, week: { fame: 0, place: 5, squares: { ...squares(), gifts: { goods: [] } } }, all: { fame: 0, place: 5, squares: squares('2026-01-02') }, lines: [] });
    answers['/api/guild'] = given;
    await openCard('Unisława');
    assert.match(words(dialog), /W gildii od dziśTeraz w grze/);
    await tap(all('people-pocket', dialog).find((node) => node.getAttribute('data-tile') === 'gifts'));
    assert.deepEqual([words(all('people-pocket-count', dialog)[5]), words(all('people-sum', dialog)[0])], ['0', 'Bez wpłat']);
  });

  test('who sees which button on a card, and which ways on the page', async () => {
    const [GIVE, PROMOTE, CARD, REMOVE] = ['Zmień rangę', 'Przyjmij na stałe', 'Karta postaci', 'Usuń z gildii'];
    // Of the leader, a deputy, one of the guild's own rank, a member and a Nowicjusz.
    const names = ['Stanimir', 'Witosława', 'Radogost', 'Wszech', 'Unisława'];
    for (const [who, id, rankId, may, seen, ways] of [
      ['the leader', 1, 'leader', EVERY, [[CARD], [GIVE, CARD, REMOVE], [GIVE, CARD, REMOVE], [GIVE, CARD, REMOVE], [GIVE, PROMOTE, CARD, REMOVE]], ['Rangi', 'Zgłoszenia', 'Zaproś', 'Opuść gildię']],
      ['a deputy', 2, 'deputy', EVERY, [[CARD], [CARD], [CARD], [CARD, REMOVE], [PROMOTE, CARD, REMOVE]], ['Rangi', 'Zgłoszenia', 'Zaproś', 'Opuść gildię']],
      ['a rank of its own that takes people in', 4, 7, ['recruit'], [[CARD], [CARD], [CARD], [CARD], [PROMOTE, CARD]], ['Rangi', 'Zgłoszenia', 'Zaproś', 'Opuść gildię']],
      ['a rank of its own that removes', 4, 7, ['remove'], [[CARD], [CARD], [CARD], [CARD, REMOVE], [CARD, REMOVE]], ['Rangi', 'Opuść gildię']],
      ['a member', 5, 'member', ['chest', 'forum'], [[CARD], [CARD], [CARD], [CARD], [CARD]], ['Rangi', 'Opuść gildię']],
    ]) {
      asWho(id, rankId, may);
      await open();
      const found = [];
      for (const name of names) {
        await openCard(name);
        found.push(does());
      }
      assert.deepEqual(found, seen, who);
      assert.deepEqual(['Rangi', 'Zgłoszenia', 'Zaproś', 'Zaproszenia', 'Opuść gildię'].filter((name) => way(name)), ways, who);
    }
    // Whoever may not invite still sees whom the guild waits for.
    asWho(5, 'member', []);
    guild.invited = [{ id: 40, name: 'Sławosz' }];
    await open();
    await tap(way('Zaproszenia'));
    assert.deepEqual([words(all('sheet-title', dialog)[0]), buttons(dialog).map(words)], ['Zaproszenia', ['', 'Sławosz']]);
  });

  test('applications: how many wait, each taken in or refused on the spot, and who may apply', async () => {
    const applicant = (id, name) => ({ id, name, nameColor: null, classId: 'mage', className: 'Mag', level: 60, classLevel: 20, appearance: 'male', skin: 'light', evolution: null, outfit: null, form: null, online: false, lastSeen: now - HOUR, at: now - 2 * HOUR, own: false, word: null });
    guild.applications.waiting = [applicant(21, 'Miłogost'), applicant(22, 'Dobiegniew')];
    await open();
    assert.equal(words(way('Zgłoszenia')), 'Zgłoszeniaczekają 2 osoby');
    assert.equal(all('community-dot').length, 1);
    await tap(way('Zgłoszenia'));
    assert.deepEqual(all('apply-one', dialog).map((node) => words(node.find(({ tagName }) => tagName === 'STRONG')[0])), ['Miłogost', 'Dobiegniew']);
    answers['/api/guild/applications/accept'] = ({ characterId }) => {
      guild.applications.waiting = guild.applications.waiting.filter(({ id }) => id !== characterId);
      guild.members = [...guild.members, person(characterId, 'Miłogost', 'novice')];
      return { guild, invites: [], text: 'Miłogost jest w gildii.' };
    };
    sent = [];
    await tap(button('Przyjmij'));
    assert.deepEqual(sent.map(([method, path, body]) => [method, path, body]), [['POST', '/api/guild/applications/accept', { characterId: 21 }], ['GET', '/api/guild/todo', undefined]]);
    // Both the window and the page under it as they are now.
    assert.deepEqual([all('apply-one', dialog).length, words(way('Zgłoszenia')), tiles().at(-1), words(page.toastBox)], [1, 'Zgłoszeniaczeka 1 osoba', ['Miłogost', 'Nowicjusz'], 'Miłogost jest w gildii.']);
    // Another one answered it meanwhile: the list anew.
    answers['/api/guild/applications/refuse'] = { status: 409, error: { code: 'answered', message: 'Ktoś już odpowiedział.' } };
    guild.applications.waiting = [];
    await tap(button('Odrzuć'));
    assert.deepEqual([all('apply-one', dialog).length, words(way('Zgłoszenia')), all('community-dot').length], [0, 'Zgłoszenianikt nie czeka', 0]);
    // Who may apply opens over it, and gives way to it again.
    await tap(buttons(dialog).find((node) => node.getAttribute('data-apply') === 'settings'));
    assert.equal(all('people-window', dialog).length, 0);
    await cross();
    assert.equal(all('people-window', dialog).length, 1);
    // What the way says besides.
    for (const [settings, line] of [[{ open: false, from: 1 }, 'tylko na zaproszenie'], [{ open: true, from: 60 }, 'od 60. poziomu']]) {
      Object.assign(guild.applications, settings);
      await open();
      assert.equal(words(way('Zgłoszenia')), `Zgłoszenia${line}`);
    }
  });

  test('inviting a friend at a tap or anyone by name, and an invitation taken back; a full guild', async () => {
    guild.friends = [{ id: 31, name: 'Sławosz', nameColor: null, classId: 'warrior', level: 102, online: true }];
    guild.invited = [{ id: 40, name: 'Domosława' }];
    await open();
    await tap(way('Zaproś'));
    assert.deepEqual([words(all('sheet-title', dialog)[0]), all('friend', dialog).map(words)], ['Zaproś do gildii', ['Sławoszpoz. 102Zaproś', 'DomosławaCofnij']]);
    answers['/api/guild/invite'] = ({ name }) => {
      guild.friends = [];
      guild.invited = [...guild.invited, { id: 50 + guild.invited.length, name }];
      return { guild, invites: [], text: `Zaproszenie dla: ${name}.` };
    };
    answers['/api/guild/cancel'] = ({ characterId }) => {
      guild.invited = guild.invited.filter(({ id }) => id !== characterId);
      return { guild, invites: [] };
    };
    sent = [];
    await tap(button('Zaproś', all('friend', dialog)[0]));
    assert.deepEqual([sent, words(page.toastBox)], [[['POST', '/api/guild/invite', { name: 'Sławosz' }]], 'Zaproszenie dla: Sławosz.']);
    // By name: nothing for an empty field, else the name as typed.
    const [form] = dialog.find((node) => node.tagName === 'FORM');
    const [field] = form.find((node) => node.tagName === 'INPUT');
    sent = [];
    for (const typed of ['  ', ' Miłorad ']) {
      field.value = typed;
      for (const listener of form.listeners.submit) listener({ preventDefault() {}, currentTarget: form });
      await rest();
    }
    assert.deepEqual(sent, [['POST', '/api/guild/invite', { name: 'Miłorad' }]]);
    assert.deepEqual(all('friend', dialog).map(words), ['DomosławaCofnij', 'SławoszCofnij', 'MiłoradCofnij']);
    await tap(button('Cofnij'));
    assert.deepEqual([sent.at(-1), words(page.toastBox), all('friend', dialog).length], [['POST', '/api/guild/cancel', { characterId: 40 }], 'Zaproszenie cofnięte.', 2]);
    // Full: why nobody can be invited, and the invitations sent still there.
    guild.size = guild.members.length;
    await open();
    assert.equal(words(way('Zaproś')), 'Zaprośbrak wolnych miejsc');
    await tap(way('Zaproś'));
    assert.ok(words(dialog).includes('Gildia jest pełna. Zaprosisz kogoś, gdy zwolni się miejsce.'));
    assert.deepEqual([dialog.find((node) => node.tagName === 'FORM').length, all('friend', dialog).length], [0, 2]);
  });

  test('a Nowicjusz taken in for good stays on the card as a member', async () => {
    await open();
    await openCard('Unisława');
    answers['/api/guild/promote'] = ({ characterId }) => {
      guild.members = guild.members.map((one) => (one.id === characterId ? { ...one, rankId: 'member', noviceUntilText: undefined } : one));
      return { guild, invites: [], text: 'Unisława jest Członkiem.' };
    };
    sent = [];
    await tap(button('Przyjmij na stałe'));
    assert.deepEqual([sent[0], words(all('people-rank', dialog)[0]), does()], [['POST', '/api/guild/promote', { characterId: 6 }], 'Członek', ['Zmień rangę', 'Karta postaci', 'Usuń z gildii']]);
  });

  test('removing: asked first, the card back after a no; after a yes neither the card nor the portrait', async () => {
    await open();
    await openCard('Wszech');
    await tap(button('Usuń z gildii'));
    assert.match(words(dialog), /Usunąć z gildii\?Wszechświętosławomir opuści gildię\./);
    sent = [];
    await tap(button('Anuluj'));
    assert.deepEqual([dialog.open, all('people-sheet', dialog).length, sent.filter(([method]) => method === 'POST')], [true, 1, []]);
    // By the cross too.
    await tap(button('Usuń z gildii'));
    await cross();
    assert.deepEqual([dialog.open, all('people-sheet', dialog).length], [true, 1]);
    answers['/api/guild/kick'] = ({ characterId }) => {
      guild.members = guild.members.filter(({ id }) => id !== characterId);
      return { guild, invites: [] };
    };
    await tap(button('Usuń z gildii'));
    await tap(button('Usuń'));
    assert.deepEqual(sent.find(([method]) => method === 'POST'), ['POST', '/api/guild/kick', { characterId: 5 }]);
    assert.deepEqual([dialog.open, tiles().map(([name]) => name)], [false, ['Stanimir', 'Witosława', 'Radogost', 'Unisława']]);
  });

  test('the character’s own card over it, closed, gives way to it; from another page it does not come back', async () => {
    answers['/api/profile/Radogost'] = { profile: { id: 4, name: 'Radogost', classId: 'warrior', className: 'Burzyciel', appearance: 'male', level: 44, classLevel: 20, guild: null, heroes: [], relation: { state: 'self' }, equipment: [], skills: [] } };
    await open();
    await openCard('Radogost');
    await tap(button('Karta postaci'));
    assert.deepEqual([asked('/api/profile').length, all('people-sheet', dialog).length, all('profile-head', dialog).length], [1, 0, 1], words(page.toastBox));
    await cross();
    assert.deepEqual([dialog.open, all('people-sheet', dialog).length], [true, 1]);
    // Its own cross closes it.
    await cross();
    assert.equal(dialog.open, false);
    // Where the card led to another page, it stays closed.
    await openCard('Radogost');
    await tap(button('Karta postaci'));
    globalThis.location.hash = '#/spolecznosc';
    await cross();
    assert.equal(dialog.open, false);
  });

  test('leaving: what happens to the guild told before, and its page after', async () => {
    const asks = async () => {
      await open();
      await tap(way('Opuść gildię'));
      return words(dialog);
    };
    assert.match(await asks(), /Przywództwo przejmie pierwszy zastępca/);
    guild.members = guild.members.slice(0, 1);
    assert.match(await asks(), /po wyjściu gildia zniknie razem ze swoim kanałem/);
    asWho(5, 'member', []);
    assert.match(await asks(), /Wrócisz na nowe zaproszenie albo po zgłoszeniu się do niej\./);
    sent = [];
    await tap(button('Anuluj'));
    assert.deepEqual([sent, globalThis.location.hash], [[], '#/gildia/members']);
    await asks();
    answers['/api/guild/leave'] = { guild: null, invites: [], rules: { size: 30 } };
    await tap(button('Opuść'));
    assert.deepEqual([sent.find(([method]) => method === 'POST').slice(0, 2), globalThis.location.hash], [['POST', '/api/guild/leave'], '#/gildia']);
  });

  test('the ranks are a view deeper, and without the switch the list of before stands here', async () => {
    await open();
    await tap(way('Rangi'));
    assert.equal(globalThis.location.hash, '#/gildia/ranks');
    mounted.unmount();
    const { guildCard, guildPeople, ...without } = state.content;
    state.content = without;
    try {
      const old = MEMBERS.map((one) => ({ ...one, role: ['leader', 'deputy'].includes(one.rankId) ? one.rankId : 'member', rank: one.rankId }));
      guild = { ...guild, members: old, ranks: undefined, may: undefined };
      await open();
      assert.deepEqual([all('people-grid').length, all('guild-members--open').length, all('friend').length], [0, 1, 5]);
    } finally {
      state.content = { ...without, guildCard, guildPeople };
    }
    // Outside a guild it is the guild's page, the switch on or not.
    const { guildTag } = state.character;
    state.character.guildTag = null;
    answers['/api/guild'] = { guild: null, invites: [], rules: { size: 30, foundLevel: 20, foundGold: 1000, name: { min: 3, max: 24 }, tag: { min: 2, max: 4 } }, applications: { own: [], guilds: [], rules: { atOnce: 3, days: 7, wordLength: 200, quietDays: 7 } } };
    await open();
    state.character.guildTag = guildTag;
    assert.equal(all('people-page').length, 0);
  });
});
