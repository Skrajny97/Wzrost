// The guild's bet with the Czart on the page (src/client/guild-bet.js, GUILD_BET; DECISIONS.md,
// „Zakład z Czartem”): every state of its page, with what the Czart says over it, the window one
// signs in, the vote, the gold claimed, and the way there from the Kącina and from the Gildia of
// one without a guild. On just enough of a page (helpers/narrator-page.js); the server's answers
// are made here, and the names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const guilds = JSON.parse(readFileSync(new URL('../data/guilds.json', import.meta.url), 'utf8'));
const { says, texts, rules } = guilds.bet;
const [HOUR, DAY] = [3600000, 24 * 3600000];

const NAMES = ['Stanimir', 'Witosława', 'Radogost', 'Lubomira', 'Zbysława', 'Gniewomir', 'Ziemowit', 'Niegosława', 'Wszechświętosławomir'];
const face = (name) => ({ name, own: name === 'Stanimir', classId: 'warrior', appearance: 'male', skin: 'light', evolution: null, outfit: null });
// The answers of GET /api/guild/bet, as the server has them (src/server/guild-bet.js).
const TASK = { text: 'Od piątku do niedzieli pokonajcie razem {goal}.', goal: '3960 stworów' };
const OPEN = { id: 7, state: 'open', name: 'Wielkie łowy', art: 'monsters/werewolf', size: 48, bonus: 100, signatures: '12 podpisów', signed: 12, pot: 1460000, mine: null, task: TASK, small: texts.catchLater, faces: NAMES.slice(1).map(face), part: '330 stworów', sign: { task: { ...TASK, goal: '4290 stworów' }, least: 100, most: 173000 }, locked: null, catchNew: false };
const RUNNING = () => ({ ...OPEN, state: 'running', signed: 6, signatures: '6 podpisów', mine: { stake: 173000 }, small: 'Drobnym drukiem: liczą się tylko Trudne i Piekielne wyprawy.', endsAt: Date.now() + DAY + 6 * HOUR - 30000, done: 1312, goal: 1980, score: '{done} z 1980 stworów', ahead: true, reached: false, doers: [{ ...face('Radogost'), done: 1200, of: 330 }, { ...face('Stanimir'), done: 112, of: 330 }, { ...face('Wszechświętosławomir'), done: 0, of: 330 }] });
const OFFERS = [
  { id: 'herbs-easy', name: 'Zielnik wiedźmy', art: 'materials/witch-pouch', size: 32, bonus: 50, goal: '750 ziół', small: texts.noCatch, votes: '5 głosów', mine: true, leading: true },
  { id: 'hours-medium', name: 'Długa droga', art: 'materials/signpost-board', size: 32, bonus: 100, goal: '46 godzin wypraw', small: texts.withCatch, votes: '3 głosy', mine: false, leading: false },
  { id: 'arena-hard', name: 'Arena do świtu', art: 'icons/rift-honor', size: 32, bonus: 200, goal: '20 wygranych na Arenie', small: texts.withCatch, votes: '0 głosów', mine: false, leading: false },
];
const VOTE = { week: '2027-01-18', offers: OFFERS, line: 'prowadzi: Zielnik wiedźmy' };
const WON = { id: 5, state: 'won', label: texts.before, title: texts.won, stake: 173000, lines: ['Pokonaliście 4503 stwory, a wystarczyło 4290.'], bonus: 100, added: 173000, idle: null, pays: 346000, fame: 'Gildia dostaje 192 Sławy.' };
const LOST = { id: 5, state: 'lost', label: texts.before, title: texts.lost, stake: 173000, lines: ['Zabrakło 214 stworów.'] };
const { errors: _errors, ...words } = texts;
const answer = (more = {}) => ({ guild: { name: 'Strażnicy Grodu', tag: 'SG' }, says: says.open, changesAt: Date.now() + 2 * DAY, results: [], bet: OPEN, vote: VOTE, rules, texts: { ...words, noGuild: guilds.shrine.texts.noGuild }, ...more });

describe('Zakład z Czartem na stronie', () => {
  const page = narratorPage();
  let state;
  let sent;
  let answers;
  let dialog;
  let screen;
  let mounted;
  let mountGuildPage;
  let betWay;
  let kept;
  let setCharacter;
  let news;
  let todo;

  before(async () => {
    await page.ready;
    ({ state } = page);
    globalThis.HTMLElement ??= class {};
    globalThis.SVGElement ??= class {};
    globalThis.HashChangeEvent ??= class { type = 'hashchange'; };
    const every = globalThis.setInterval;
    globalThis.setInterval = (run, wait, ...more) => every(run, wait, ...more).unref();
    dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    dialog.removeEventListener = (type, listener) => (dialog.listeners[type] = (dialog.listeners[type] ?? []).filter((one) => one !== listener));
    dialog.close = () => {
      dialog.open = false;
      setTimeout(() => dialog.dispatchEvent({ type: 'close' }), 0);
    };
    page.places.set('#sheet', [dialog]);
    kept = { fetch: globalThis.fetch, content: state.content, history: globalThis.history };
    globalThis.history = { state: null, pushState: (_state, _title, hash) => (globalThis.location.hash = hash), replaceState: (_state, _title, hash) => (globalThis.location.hash = hash) };
    globalThis.window.dispatchEvent = () => true;
    globalThis.location.replace = (hash) => (globalThis.location.hash = hash);
    state.content = {
      ...state.content,
      guildBoard: { partNames: { shrine: 'Kącina' }, places: [{ id: 'shrine', name: 'Kącina', parts: ['shrine'] }], texts: {} },
      guildBet: { title: texts.title, line: texts.way },
      classes: [],
      animations: { dayParts: [{ id: 'day', from: 0 }] },
    };
    globalThis.fetch = async (path, options = {}) => {
      const body = options.body ? JSON.parse(options.body) : undefined;
      sent.push([options.method ?? 'GET', String(path), body]);
      const found = answers[String(path)] ?? {};
      const { status = 200, ...data } = typeof found === 'function' ? found(body) : found;
      return new Response(JSON.stringify(data), { status });
    };
    ({ setCharacter } = await import('../src/client/state.js'));
    ({ mountGuildPage } = await import('../src/client/screens/guild.js'));
    ({ betWay } = await import('../src/client/guild-bet.js'));
    news = await import('../src/client/chat-news.js');
  });
  const leave = () => {
    mounted?.unmount();
    mounted = null;
  };
  afterEach(leave);
  after(() => {
    globalThis.fetch = kept.fetch;
    globalThis.history = kept.history;
    state.content = kept.content;
  });
  beforeEach(() => {
    dialog.open = false;
    dialog.listeners = {};
    dialog.replaceChildren();
    sent = [];
    todo = {};
    page.toastBox.textContent = '';
    setCharacter({ id: 1, name: 'Stanimir', level: 150, gold: 128465073, features: ['community'], guildTag: 'SG', tutorial: null, serverTime: Date.now() });
    // The guild the chat knows of before its page is opened.
    news.guildSeen({ guild: { name: 'Strażnicy Grodu', tag: 'SG' } });
    answers = { '/api/guild/bet': () => answer(), '/api/guild/todo': () => ({ todo, help: 0, asked: 0 }) };
  });

  const rest = async () => {
    for (let turn = 0; turn < 3; turn += 1) await settled();
  };
  const plain = (text) => text.replace(/[\u200b\u00ad]/g, '').replaceAll('\u00a0', ' ');
  const wordsOf = (node) => plain(node.textContent);
  const all = (name, root = screen) => root.find((node) => node.classList.contains(name));
  const one = (name, root = screen) => {
    const found = all(name, root);
    assert.equal(found.length, 1, `${name}: ${found.length}`);
    return wordsOf(found[0]);
  };
  const open = async (tab = 'bet') => {
    globalThis.location.hash = `#/gildia/${tab}`;
    screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    mounted = mountGuildPage(screen, { params: { tab } });
    await rest();
  };
  const shown = async (more) => {
    answers['/api/guild/bet'] = () => answer(more);
    await open();
  };
  const tap = async (node) => {
    node.click();
    await rest();
  };
  const buttons = (root = screen) => root.find((node) => node.tagName === 'BUTTON');
  const button = (name, root = screen) => {
    const found = buttons(root).find((node) => wordsOf(node).startsWith(name));
    assert.ok(found, `${name}: ${buttons(root).map(wordsOf).join(' | ')}`);
    return found;
  };
  const asked = (path) => sent.filter(([, url]) => url === path).map(([method, , body]) => [method, body]);
  const notes = () => all('bet-deed').map((node) => [wordsOf(all('order-label', node)[0]), wordsOf(all('order-name', node)[0])]);

  test('to sign: the contract, who has signed and what lies on the table, and under it the vote', async () => {
    await shown();
    assert.equal(wordsOf(screen.find(({ tagName }) => tagName === 'H1')[0]), 'Zakład z Czartem');
    assert.equal(one('page-subtitle'), 'Kącina');
    assert.equal(one('bet-says'), 'Siadajcie do stołu. Złoto kładźcie tutaj, podpis obok.');
    assert.deepEqual(notes(), [['Cyrograf na ten tydzień', 'Wielkie łowy']]);
    const [deed] = all('bet-deed');
    assert.equal(one('bet-task', deed), 'Od piątku do niedzieli pokonajcie razem 3960 stworów.');
    assert.equal(wordsOf(all('bet-task', deed)[0].find(({ tagName }) => tagName === 'B')[0]), '3960 stworów');
    assert.equal(one('bet-small', deed), 'Jest też drobny druk. Pokażę go w piątek.');
    assert.equal(one('bet-bonus', deed), '+100%');
    // Seven faces, and how many more.
    assert.equal(all('people-small', deed).length, 7);
    assert.equal(one('bet-facts', deed), '+512 podpisów1 460 000 złna stole');
    assert.match(one('bet-sign', deed), /^Podpiszzapisy do czwartku$/);
    // The vote's three contracts, the one that leads in gold and the character's own with a tick.
    assert.equal(wordsOf(all('bet-part-head')[0]), 'Zakład na przyszły tydzieńGłosujecie do niedzieli. Cel jest podawany na jedną osobę.');
    assert.deepEqual(all('bet-offer').map((node) => [one('order-name', node), one('bet-goal', node), one('bet-small', node), one('order-count', node), node.classList.contains('order-note--day'), all('order-mark', node).length]), [
      ['Zielnik wiedźmy', '750 ziół', 'Bez haczyka. Naprawdę.', '5 głosów', true, 1],
      ['Długa droga', '46 godzin wypraw', 'Z haczykiem.', '3 głosy', false, 0],
      ['Arena do świtu', '20 wygranych na Arenie', 'Z haczykiem.', '0 głosów', false, 0],
    ]);
    // Opened, the page has the guild's dots asked for anew.
    assert.equal(asked('/api/guild/todo').length, 1);
  });

  test('signing: the part and the stake on a slider, what comes of it either way, and the contract signed', async () => {
    await shown();
    await tap(button('Podpisz'));
    assert.equal(dialog.open, true);
    const said = wordsOf(dialog);
    for (const line of ['Cyrograf', 'Wielkie łowy', 'pokonajcie razem 4290 stworów.', 'Twoja część330 stworów', 'Twoja stawka87 000 zł', 'Najwięcej 173 000 zł. Tyle zarobisz na wyprawach w trzy dni.', 'Gdy się udazgarniesz174 000 zł', 'Gdy się nie udastracisz87 000 zł', 'Podpisz i postaw 87 000 zł', 'Po podpisaniu nie możesz się już wycofać.']) assert.ok(said.includes(line), `${line}: ${said}`);
    const [slider] = dialog.find((node) => node.classList.contains('bet-slider'));
    const stake = (index) => {
      slider.value = String(index);
      slider.dispatchEvent({ type: 'input' });
      return wordsOf(button('Podpisz i postaw', dialog));
    };
    // It starts in the middle, and goes from the least, then in whole thousands.
    assert.deepEqual([slider.getAttribute('min'), slider.getAttribute('max')], ['0', '173']);
    assert.deepEqual([173, 0, 1, 60].map(stake), ['Podpisz i postaw 173 000 zł', 'Podpisz i postaw 100 zł', 'Podpisz i postaw 1000 zł', 'Podpisz i postaw 60 000 zł']);
    assert.match(wordsOf(dialog), /zgarniesz120 000 zł.*stracisz60 000 zł/);
    answers['/api/guild/bet/sign'] = (body) => answer({ says: says.signed, bet: { ...OPEN, sign: undefined, mine: { stake: body.stake }, signed: 13, signatures: '13 podpisów', pot: 1520000 }, character: { ...state.character, gold: 128405073 } });
    await tap(button('Podpisz i postaw', dialog));
    assert.deepEqual(asked('/api/guild/bet/sign'), [['POST', { bet: 7, stake: 60000 }]]);
    assert.equal(dialog.open, false);
    assert.equal(one('bet-says'), 'Lubię odważnych.');
    assert.equal(one('bet-stakes'), 'Twoja stawka: 60 000 złTwoja część: 330 stworów');
    assert.ok(!buttons().some((node) => wordsOf(node) === 'Podpisz'));
    assert.equal(state.character.gold, 128405073);
  });

  test('a small purse stakes whole hundreds, and an empty one cannot sign', async () => {
    setCharacter({ ...state.character, gold: 2750 });
    await shown();
    await tap(button('Podpisz'));
    const [slider] = dialog.find((node) => node.classList.contains('bet-slider'));
    assert.deepEqual([slider.getAttribute('min'), slider.getAttribute('max')], ['1', '27']);
    assert.equal(wordsOf(button('Podpisz i postaw', dialog)), 'Podpisz i postaw 1400 zł');
    leave();
    setCharacter({ ...state.character, gold: 60 });
    await open();
    assert.equal(button('Podpisz').disabled ?? button('Podpisz').getAttribute('disabled') !== null, true);
    assert.match(one('bet-sign'), /Brakuje Ci złota na stawkę: potrzeba 100 zł\./);
  });

  test('nobody has signed yet; and a contract of a place not reached waits for its level', async () => {
    await shown({ says: says.nobody, bet: { ...OPEN, signed: 0, signatures: '0 podpisów', pot: 0, faces: [], task: { text: 'Od piątku do niedzieli pokonajcie po {goal} na osobę.', goal: '330 stworów' } } });
    assert.equal(one('bet-says'), 'Nikt się nie odważy? Szkoda.');
    assert.equal(all('bet-facts').length, 0);
    assert.match(one('bet-sign'), /^nikt jeszcze nie podpisałPodpisz/);
    assert.equal(wordsOf(all('bet-task')[0]), 'Od piątku do niedzieli pokonajcie po 330 stworów na osobę.');
    leave();
    await shown({ bet: { ...OPEN, sign: undefined, locked: 'Ten zakład podpiszesz od 45. poziomu.' } });
    assert.equal(one('bet-stakes'), 'Ten zakład podpiszesz od 45. poziomu.');
    assert.ok(!buttons().some((node) => wordsOf(node) === 'Podpisz'));
  });

  test('the bet going on: how far they have come, what is left, who has done how much, the vote in a row', async () => {
    await shown({ says: says.ahead, bet: RUNNING() });
    assert.equal(one('bet-says'), 'Idzie wam lepiej, niż myślałem. Nie podoba mi się to.');
    const [deed] = all('bet-deed');
    assert.equal(one('bet-score', deed), '1312 z 1980 stworów');
    assert.equal(one('bet-small', deed), 'Drobnym drukiem: liczą się tylko Trudne i Piekielne wyprawy.');
    assert.equal(one('order-count', deed), 'został 1 dzień i 6 godzin');
    assert.equal(one('bet-stakes', deed), '6 podpisów, 1 460 000 zł na stoleTwoja stawka: 173 000 zł');
    assert.deepEqual(all('people-tile').map((node) => [wordsOf(all('people-name', node)[0]), one('bet-done', node), all('is-whole', node).length > 0, node.classList.contains('people-tile--own')]), [
      ['Radogost', '1200/330', true, false],
      ['Stanimir', '112/330', false, true],
      ['Wszechświętosławomir', '0/330', false, false],
    ]);
    assert.equal(all('bet-offer').length, 0);
    await tap(button('Zakład na przyszły tydzień'));
    assert.equal(all('bet-offer', dialog).length, 3);
    // „Jak to działa?” in its eight steps.
    await tap(button('Jak to działa?'));
    assert.deepEqual(dialog.find(({ tagName }) => tagName === 'LI').map((node) => wordsOf(node.find(({ tagName }) => tagName === 'B')[0])), rules.map(({ name }) => name));
  });

  test('without a signature it goes on without the player; the time left in days, hours and minutes', async () => {
    const left = async (ms) => {
      leave();
      await shown({ says: says.behind, bet: { ...RUNNING(), mine: null, endsAt: Date.now() + ms } });
      return one('order-count', all('bet-deed')[0]);
    };
    assert.equal(await left(2 * DAY + HOUR - 30000), 'zostały 2 dni i 1 godzina');
    assert.equal(wordsOf(all('bet-stakes')[0]), '6 podpisów, 1 460 000 zł na stoleTen zakład toczy się bez Ciebie. Następny podpiszesz w poniedziałek.');
    assert.equal(await left(3 * DAY - 30000), 'zostały 3 dni');
    assert.equal(await left(DAY - 30000), 'został 1 dzień');
    assert.equal(await left(5 * HOUR - 90000), 'zostały 4 godziny');
    assert.equal(await left(12 * 60000 - 30000), 'zostało 12 minut');
    assert.equal(await left(-5000), 'została 1 minuta');
  });

  test('won: the stake with its winnings claimed, then the new contract alone', async () => {
    await shown({ says: says.won, results: [WON], bet: { ...OPEN, name: 'Zielnik wiedźmy', bonus: 50 } });
    assert.equal(one('bet-says'), 'Niech będzie. Zabierajcie to złoto, zanim się rozmyślę.');
    assert.deepEqual(notes(), [['Zakład z zeszłego tygodnia', 'Czart przegrał'], ['Cyrograf na ten tydzień', 'Zielnik wiedźmy']]);
    const [won] = all('bet-deed');
    assert.equal(one('bet-ledger', won), 'Twoja stawka173 000 złWygrana +100%173 000 zł');
    assert.deepEqual(all('bet-task', won).map(wordsOf), ['Pokonaliście 4503 stwory, a wystarczyło 4290.', 'Gildia dostaje 192 Sławy.']);
    answers['/api/guild/bet/claim'] = () => answer({ claimed: { gold: 346000, whole: true }, character: { ...state.character, gold: 128811073 } });
    await tap(button('Odbierz 346 000 zł'));
    assert.deepEqual(asked('/api/guild/bet/claim'), [['POST', { bet: 5 }]]);
    assert.equal(wordsOf(page.toastBox), 'Zgarniasz 346 000 zł.');
    assert.deepEqual(notes(), [['Cyrograf na ten tydzień', 'Wielkie łowy']]);
    assert.equal(state.character.gold, 128811073);
  });

  test('won with nothing done: the stake alone, and why', async () => {
    await shown({ says: says.won, results: [{ ...WON, added: 0, pays: 173000, idle: 'Bez ani jednego stwora na koncie wraca do Ciebie sama stawka.' }] });
    const [won] = all('bet-deed');
    assert.equal(one('bet-ledger', won), 'Twoja stawka173 000 zł');
    assert.ok(all('bet-task', won).map(wordsOf).includes('Bez ani jednego stwora na koncie wraca do Ciebie sama stawka.'));
    answers['/api/guild/bet/claim'] = () => answer({ claimed: { gold: 173000, whole: false } });
    await tap(button('Odbierz 173 000 zł'));
    assert.equal(wordsOf(page.toastBox), 'Wraca do Ciebie 173 000 zł.');
  });

  test('lost, off, and no bet at all', async () => {
    await shown({ says: says.lost, results: [LOST] });
    const [lost] = all('bet-deed');
    assert.ok(lost.classList.contains('bet-deed--lost'));
    assert.deepEqual(all('bet-task', lost).map(wordsOf), ['Zabrakło 214 stworów.', 'Twoje 173 000 zł przepadło.']);
    assert.equal(all('bet-offer').length, 0);
    leave();
    await shown({ says: says.void, bet: { ...OPEN, state: 'void', lines: [`${texts.voidLine} ${texts.voidBack}`] } });
    assert.deepEqual(notes(), [['Cyrograf na ten tydzień', 'Zakład się nie odbył']]);
    assert.equal(wordsOf(all('bet-task')[0]), 'Czart zakłada się z co najmniej trzema osobami. Twoje złoto wróciło do Ciebie.');
    assert.equal(all('bet-offer').length, 3);
    leave();
    await shown({ says: says.none, bet: { state: 'none', lines: [texts.noneLine] } });
    assert.deepEqual(notes(), [['Cyrograf na ten tydzień', 'W tym tygodniu bez zakładu']]);
    assert.equal(wordsOf(all('bet-task')[0]), 'Pierwszy cyrograf będzie na stole w poniedziałek.');
  });

  test('a vote: cast in the contract\'s window, changed at will, the own one only told', async () => {
    await shown();
    const offer = (name) => all('bet-offer').find((node) => wordsOf(node).includes(name));
    await tap(all('order-open', offer('Zielnik'))[0]);
    assert.ok(wordsOf(dialog).includes('Twój głos'));
    assert.ok(!buttons(dialog).some((node) => wordsOf(node) === 'Głosuj'));
    await tap(all('order-open', offer('Długa droga'))[0]);
    answers['/api/guild/bet/vote'] = (body) => answer({ text: 'Twój głos: Długa droga.', vote: { ...VOTE, offers: OFFERS.map((each) => ({ ...each, mine: each.id === body.contract, leading: each.id === body.contract })) } });
    await tap(button('Głosuj', dialog));
    assert.deepEqual(asked('/api/guild/bet/vote'), [['POST', { contract: 'hours-medium', week: '2027-01-18' }]]);
    assert.equal(dialog.open, false);
    assert.equal(wordsOf(page.toastBox), 'Twój głos: Długa droga.');
    assert.ok(offer('Długa droga').classList.contains('order-note--day'));
  });

  test('refused as the page stood, it is asked for anew', async () => {
    await shown();
    await tap(button('Podpisz'));
    answers['/api/guild/bet/sign'] = () => ({ status: 409, error: { code: 'closed', message: texts.errors.closed } });
    answers['/api/guild/bet'] = () => answer({ says: says.behind, bet: { ...RUNNING(), mine: null } });
    await tap(button('Podpisz i postaw', dialog));
    assert.equal(wordsOf(page.toastBox), 'Zapisy już się skończyły. Następny zakład podpiszesz w poniedziałek.');
    assert.equal(asked('/api/guild/bet').length, 2);
    assert.equal(one('bet-says'), 'Słabo wam idzie. Mnie to nie przeszkadza.');
    assert.equal(dialog.open, false);
  });

  test('outside a guild: one\'s own bet without the vote, or that there is no guild', async () => {
    setCharacter({ ...state.character, guildTag: null });
    await shown({ guild: null, vote: null, bet: null, says: says.won, results: [WON] });
    assert.deepEqual(notes(), [['Zakład z zeszłego tygodnia', 'Czart przegrał']]);
    assert.ok(!buttons().some((node) => wordsOf(node).startsWith('Zakład na przyszły')));
    // „Powrót” leads to the Gildia, as there is no Kącina.
    await tap(all('back-button')[0]);
    assert.equal(globalThis.location.hash, '#/gildia');
    leave();
    await shown({ guild: null, vote: null, bet: null, says: null });
    assert.equal(notes().length, 0);
    assert.equal(one('bet-page'), guilds.shrine.texts.noGuild);
  });

  test('the way there, with a dot while something of it waits, and none where the switch is off', async () => {
    const way = betWay();
    globalThis.document.body.append(way);
    assert.equal(wordsOf(way), 'Zakład z CzartemCzart czeka przy stole');
    assert.equal(way.getAttribute('href'), '#/gildia/bet');
    const dot = () => all('community-dot', way)[0].getAttribute('hidden') === null;
    assert.equal(dot(), false);
    todo = { bet: true };
    news.checkGuildTodo({ now: true });
    await rest();
    assert.equal(dot(), true);
    const { partNews } = await import('../src/client/guild-board.js');
    assert.deepEqual(['shrine', 'seat', 'trials'].map(partNews), [true, false, false]);
    todo = {};
    news.checkGuildTodo({ now: true });
    await rest();
    assert.deepEqual([dot(), partNews('shrine')], [false, false]);
    way.remove();

    const { guildBet, ...others } = state.content;
    state.content = others;
    try {
      assert.equal(betWay(), null);
    } finally {
      state.content = { ...others, guildBet };
    }
  });
});
