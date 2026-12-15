// The Osiągnięcia's rewards claimed by hand and their yellow dot (the author,
// 3.12.2026: „Niech Achievementy też się świecą żółtą kropką a nagrody będą
// ręcznie do odebrania”; src/client/achievements.js, layout.js, state.js),
// on just enough of a page (helpers/narrator-page.js): their own page since
// #368 (the author, 15.12.2026: „otwierać się będzie cała strona, zamiast
// rozwijanej listy wraz z osiągnięciami podzielonymi na kategorie”), with
// "Powrót" to the Postać's board and a square for each group, each group's
// list on a page of its own with "Powrót" to the squares (1793: „Niech
// kategorie będą jako osobne kafelki kwadratowe i po wejściu w nie dopiero
// osobne listy Osiągnięć. Ale na wyborze kategorii można kliknąć Odbierz
// wszystkie.”). A goal reached waits with its reward and "Odbierz" on its
// group's page, the gold dot on its group's square, and "Odbierz wszystkie
// (N)" stands over the squares while one or more wait (from 0.6.33 one too;
// until then two or more); a claim sends the achievement, says what came
// and draws the page anew where it was scrolled; one refused draws it as
// the server has it. The dot lights the Osiągnięcia's square on the
// Postać's board and Postać in the menu while one waits and goes out once
// all are claimed; the check of how many wait asks at most every few
// minutes, and one sent before a claim and answered after it never lights
// the dot again. DECISIONS.md, „Osiągnięcia do odebrania ręcznie i żółta
// kropka (3.12.2026)”. The names are synthetic.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();

// An achievement as the window has it (achievementsView on the server):
// under way, reached (its reward waiting) or claimed.
const goal = (id, name, title, reward) => ({ id, name, goal: `${name}: cel.`, count: 3, target: 10, done: false, ready: false, title, reward, art: ['icon', 'star'], since: false });
const reached = (one) => ({ ...one, ready: true, count: one.target });
const claimed = (one) => ({ ...one, done: true, count: one.target });
const FIRST = goal('first-step', 'Pierwszy krok', 'Krocząca', { timePoints: 25 });
const SECOND = goal('second-step', 'Drugi krok', 'Wytrwała', { timePoints: 50, systemPoints: 10 });
const THIRD = goal('third-step', 'Trzeci krok', 'Dzielna', { timePoints: 25 });
const FOURTH = goal('fourth-step', 'Czwarty krok', 'Mężna', { timePoints: 25 });
const windowOf = (list) => ({
  since: 'Liczniki od 16.11.2026.',
  texts: { claimedAll: 'Nagrody za osiągnięcia: {reward}.' },
  waiting: list.filter((one) => one.ready).length,
  worn: null,
  wornId: null,
  groups: [{ id: 'steps', name: 'Kroki', list }],
});
const told = (one) => ({ id: one.id, name: one.name, title: one.title, reward: one.reward });

let sent = [];
// How the server answers each path: the data, or a function of the body
// giving the data or a Response (a refusal).
let answers = {};
let screen;
let shown;
let achievements;
let board;
let layout;
let stateModule;

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  // The page scrolls with the window, which a real page may jump back to
  // its top while its contents go.
  globalThis.window.scrollTo = ({ top }) => {
    globalThis.window.scrollY = top;
  };
  page.places.set('#nav-main', [globalThis.document.createElement('nav')]);
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    const answer = answers[String(path)];
    const data = typeof answer === 'function' ? await answer(body) : (answer ?? { character: { ...page.state.character, serverTime: Date.now() } });
    return data instanceof Response ? data : new Response(JSON.stringify(data), { status: 200 });
  };
  page.state.content = { ...page.state.content, unlocks: [] };
  page.state.character = { id: 1, name: 'Wytrwała', level: 120, classLevel: 100, features: ['stats', 'skills', 'professions', 'settlement', 'community'], freePoints: 0, skills: { ready: false }, activity: null, tutorial: null };
  achievements = await import('../src/client/achievements.js');
  board = await import('../src/client/character-board.js');
  layout = await import('../src/client/layout.js');
  stateModule = await import('../src/client/state.js');
});

beforeEach(() => {
  sent = [];
  answers = {};
  page.toastBox.textContent = '';
  achievements.forgetAchievements();
  shown?.unmount();
  shown = null;
  globalThis.window.scrollY = 0;
});

// The page opened anew, as its address does (app.js), once the server
// answered: the squares, or a group's page (`group`, its word in the
// address).
async function openPage(group = null) {
  shown?.unmount();
  screen = globalThis.document.createElement('main');
  const replace = screen.replaceChildren.bind(screen);
  screen.replaceChildren = (...nodes) => {
    globalThis.window.scrollY = 0;
    replace(...nodes);
  };
  shown = achievements.mountAchievements(screen, { params: group ? { group } : {} });
  await settled();
}

const withClass = (root, name) => root.find((node) => node.classList.contains(name));
const cards = () => withClass(screen, 'achievement');
// A group's square on the board of the Osiągnięcia.
const door = (id) => screen.find((node) => node.getAttribute('data-guide') === `achievements-door-${id}`)[0];
const buttonsIn = (root) => root.find((node) => node.tagName === 'BUTTON').map((node) => node.textContent);
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const characterAnswer = () => ({ character: { ...page.state.character, serverTime: Date.now() } });
// Postać in the phone's bottom bar, drawn as the game draws it.
function postacTab() {
  layout.updateNav({ kind: 'main', active: 'walka' });
  return globalThis.document.querySelector('#nav-main').children.find((node) => node.getAttribute('data-tab') === 'postac');
}
// The dot of the Osiągnięcia's square on the Postać's board, or null.
function boardDot() {
  const container = globalThis.document.createElement('main');
  board.mountCharacterHub(container);
  const door = container.find((node) => node.getAttribute('data-guide') === 'character-door-achievements')[0];
  assert.ok(door);
  return withClass(door, 'community-dot')[0] ?? null;
}

describe('the Osiągnięcia claimed by hand', () => {
  test('the squares with „Powrót” to the board: a square for each group with how many of it are reached and the dot while one of it waits; a group’s page with „Powrót” to the squares', async () => {
    answers['/api/achievements'] = {
      achievements: { ...windowOf([claimed(FIRST), THIRD, reached(FOURTH)]), groups: [{ id: 'steps', name: 'Kroki', list: [claimed(FIRST), THIRD] }, { id: 'more', name: 'Więcej', list: [reached(FOURTH)] }] },
      achievementsWaiting: 1,
    };
    await openPage();
    assert.equal(screen.children.length, 3);
    const [heading, summary, doors] = screen.children;
    assert.equal(withClass(heading, 'page-title')[0].textContent, 'Osiągnięcia');
    const back = withClass(heading, 'back-button')[0];
    assert.equal(back.getAttribute('href'), '#/postac/plansza');
    assert.equal(back.getAttribute('data-guide'), 'character-back');
    assert.ok(summary.classList.contains('achievements-summary'));
    assert.match(summary.textContent, /Zdobyte: 1 z 3\./);
    assert.equal(doors.getAttribute('aria-label'), 'Kategorie osiągnięć');
    assert.deepEqual(
      withClass(doors, 'combat-door').map((one) => [
        one.getAttribute('data-guide'),
        one.getAttribute('href'),
        withClass(one, 'combat-door-name')[0].textContent,
        withClass(one, 'combat-door-level')[0].textContent,
        withClass(one, 'community-dot').length,
      ]),
      [
        ['achievements-door-steps', '#/postac/osiagniecia/steps', 'Kroki', '1 / 2', 0],
        ['achievements-door-more', '#/postac/osiagniecia/more', 'Więcej', '0 / 1', 1],
      ],
    );
    assert.deepEqual(cards(), []);
    // A group's page: its name, how many of it are reached, "Powrót" to the
    // squares, and its achievements, each on its card.
    await openPage('steps');
    assert.equal(screen.children.length, 2);
    const [top, list] = screen.children;
    assert.equal(withClass(top, 'page-title')[0].textContent, 'Kroki');
    assert.equal(withClass(top, 'page-subtitle')[0].textContent, 'Zdobyte: 1 / 2');
    const backToSquares = withClass(top, 'back-button')[0];
    assert.equal(backToSquares.getAttribute('href'), '#/postac/osiagniecia');
    assert.equal(backToSquares.getAttribute('data-guide'), 'achievements-back');
    assert.equal(list.getAttribute('aria-label'), 'Kroki');
    assert.deepEqual(
      cards().map((card) => card.getAttribute('data-achievement')),
      ['first-step', 'third-step'],
    );
    // A word no group has: the squares.
    await openPage('nowhere');
    assert.equal(withClass(screen, 'combat-door').length, 2);
  });

  test('a goal reached waits with its reward and „Odbierz” on its group’s page; „Odbierz wszystkie (N)” over the squares while any wait', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD, claimed(FOURTH)]), achievementsWaiting: 2 };
    await openPage('steps');
    assert.deepEqual(
      cards().map((card) => [card.classList.contains('achievement--ready'), card.classList.contains('achievement--done')]),
      [
        [true, false],
        [true, false],
        [false, false],
        [false, true],
      ],
    );
    // "Odbierz" on each reached; the bar and the count on the one under way
    // only; "Noś ten tytuł" on the one claimed. "Odbierz wszystkie" stands
    // over the squares, not here.
    assert.deepEqual(cards().map(buttonsIn), [['Odbierz'], ['Odbierz'], [], ['Noś ten tytuł']]);
    assert.deepEqual(
      cards().map((card) => withClass(card, 'achievement-count').map((node) => node.textContent)),
      [[], [], ['3 / 10'], []],
    );
    assert.deepEqual(withClass(screen, 'achievements-claim-all'), []);
    // "Odbierz wszystkie (2)" under the words of the counts, over the title
    // worn; the dot on the group's square.
    await openPage();
    const body = withClass(screen, 'achievements-summary')[0].children;
    const all = body.findIndex((node) => node.classList.contains('achievements-claim-all'));
    assert.equal(body[all].textContent, 'Odbierz wszystkie (2)');
    assert.ok(body[all].classList.contains('quest-claim'));
    assert.ok(body[all + 1].classList.contains('achievement-title-now'));
    assert.equal(withClass(door('steps'), 'community-dot').length, 1);
    assert.equal(page.state.achievementsWaiting, 2);
    // One waiting: "Odbierz wszystkie (1)" at the top too, so no going in
    // to its card (the author, 3.12.2026).
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    await openPage();
    assert.deepEqual(buttonsIn(screen), ['Odbierz wszystkie (1)']);
    await openPage('steps');
    assert.deepEqual(buttonsIn(screen), ['Odbierz']);
    // None waiting: no "Odbierz wszystkie" and no dot.
    answers['/api/achievements'] = { achievements: windowOf([claimed(FIRST), THIRD]), achievementsWaiting: 0 };
    await openPage();
    assert.deepEqual(withClass(screen, 'achievements-claim-all'), []);
    assert.deepEqual(withClass(screen, 'community-dot'), []);
    await openPage('steps');
    assert.deepEqual(buttonsIn(screen), ['Noś ten tytuł']);
  });

  test('„Odbierz” sends the achievement, says what came with its title, and draws the group’s page anew where it was', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD]), achievementsWaiting: 2 };
    answers['/api/achievements/claim'] = () => ({
      achievements: windowOf([claimed(FIRST), reached(SECOND), THIRD]),
      claimed: [told(FIRST)],
      reward: { timePoints: 25, systemPoints: 0 },
      achievementsWaiting: 1,
      ...characterAnswer(),
    });
    await openPage('steps');
    globalThis.window.scrollY = 240;
    sent = [];
    await tap(withClass(screen, 'achievement-claim')[0]);
    assert.deepEqual(sent, [{ method: 'POST', path: '/api/achievements/claim', body: { id: 'first-step' } }]);
    assert.equal(page.toastBox.textContent, 'Osiągnięcie „Pierwszy krok”: tytuł „Krocząca” i 25 Punktów Czasu.');
    assert.deepEqual(cards().map(buttonsIn), [['Noś ten tytuł'], ['Odbierz'], []]);
    assert.equal(withClass(screen, 'page-subtitle')[0].textContent, 'Zdobyte: 1 / 3');
    assert.equal(globalThis.window.scrollY, 240);
    assert.equal(page.state.achievementsWaiting, 1);
  });

  test('„Odbierz wszystkie” over the squares claims them in one request, with one message of the rewards together; the dots go out', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD]), achievementsWaiting: 2 };
    answers['/api/achievements/claim-all'] = () => ({
      achievements: windowOf([claimed(FIRST), claimed(SECOND), THIRD]),
      claimed: [told(FIRST), told(SECOND)],
      reward: { timePoints: 75, systemPoints: 10 },
      achievementsWaiting: 0,
      ...characterAnswer(),
    });
    await openPage();
    assert.equal(postacTab().classList.contains('nav-item--ready'), true);
    sent = [];
    await tap(withClass(screen, 'achievements-claim-all')[0]);
    assert.deepEqual(sent, [{ method: 'POST', path: '/api/achievements/claim-all', body: {} }]);
    assert.equal(page.toastBox.textContent, 'Nagrody za osiągnięcia: 75 Punktów Czasu, 10 Punktów Systemu.');
    assert.deepEqual(withClass(screen, 'achievements-claim-all'), []);
    assert.deepEqual([withClass(door('steps'), 'combat-door-level')[0].textContent, withClass(door('steps'), 'community-dot').length], ['2 / 3', 0]);
    assert.equal(page.state.achievementsWaiting, 0);
    assert.equal(boardDot(), null);
    assert.equal(postacTab().classList.contains('nav-item--ready'), false);
  });

  test('a claim refused (claimed on another device) draws the page as the server has it and says why', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    await openPage('steps');
    answers['/api/achievements/claim'] = () => new Response(JSON.stringify({ error: { code: 'claimed', message: 'Ta nagroda jest już odebrana.' } }), { status: 409 });
    answers['/api/achievements'] = { achievements: windowOf([claimed(FIRST), THIRD]), achievementsWaiting: 0 };
    answers['/api/character'] = { ...characterAnswer(), achievementsWaiting: 0 };
    await tap(withClass(screen, 'achievement-claim')[0]);
    await settled();
    assert.equal(page.toastBox.textContent, 'Ta nagroda jest już odebrana.');
    assert.deepEqual(cards().map(buttonsIn), [['Noś ten tytuł'], []]);
    assert.equal(page.state.achievementsWaiting, 0);
  });
});

describe('the yellow dot of the Osiągnięcia', () => {
  test('on their square of the Postać’s board and on Postać in the menu while a reward waits, said for a screen reader; none without', () => {
    page.state.achievementsWaiting = 2;
    const dot = boardDot();
    assert.ok(dot);
    assert.equal(dot.getAttribute('aria-label'), 'czeka do odebrania');
    const tab = postacTab();
    assert.ok(tab.classList.contains('nav-item--ready'));
    assert.equal(tab.getAttribute('aria-label'), 'Postać, czeka do odebrania');
    page.state.achievementsWaiting = 0;
    assert.equal(boardDot(), null);
    assert.equal(postacTab().classList.contains('nav-item--ready'), false);
  });

  test('a reward come to wait while the page is open shows on it at once', async () => {
    answers['/api/achievements'] = { achievements: windowOf([FIRST, THIRD]), achievementsWaiting: 0 };
    await openPage();
    assert.deepEqual([withClass(screen, 'achievements-claim-all'), withClass(screen, 'community-dot')], [[], []]);
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    page.state.achievementsWaiting = 1;
    shown.update();
    await settled();
    assert.deepEqual(buttonsIn(screen), ['Odbierz wszystkie (1)']);
    assert.equal(withClass(door('steps'), 'community-dot').length, 1);
    // The same count again asks nothing.
    sent = [];
    shown.update();
    await settled();
    assert.deepEqual(sent, []);
    // So on a group's page: "Odbierz" on its card.
    answers['/api/achievements'] = { achievements: windowOf([FIRST, THIRD]), achievementsWaiting: 0 };
    await openPage('steps');
    assert.deepEqual(withClass(screen, 'achievement-claim'), []);
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    page.state.achievementsWaiting = 1;
    shown.update();
    await settled();
    assert.deepEqual(buttonsIn(screen), ['Odbierz']);
  });

  test('how many wait, asked at most every five minutes and not soon after an answer told it; a change told to the page', async () => {
    const heard = [];
    const stop = stateModule.onAchievementsWaiting(() => heard.push(page.state.achievementsWaiting));
    answers['/api/achievements/waiting'] = { achievementsWaiting: 3 };
    achievements.checkAchievements();
    await settled();
    assert.deepEqual(sent.map((one) => one.path), ['/api/achievements/waiting']);
    assert.deepEqual([page.state.achievementsWaiting, heard], [3, [3]]);
    // Asked just now: not again, nor as Postać opens within the minute.
    achievements.checkAchievements();
    achievements.checkAchievements(60000);
    await settled();
    assert.equal(sent.length, 1);
    // The same count again tells nobody.
    achievements.checkAchievements(0);
    await settled();
    assert.deepEqual([sent.length, heard], [2, [3]]);
    stop();
  });

  test('a check sent before a claim and answered after it never lights the dot again', async () => {
    page.state.achievementsWaiting = 2;
    let release;
    answers['/api/achievements/waiting'] = () => new Promise((resolve) => (release = resolve)).then(() => ({ achievementsWaiting: 2 }));
    answers['/api/achievements/claim-all'] = () => ({
      achievements: windowOf([claimed(FIRST), claimed(SECOND)]),
      claimed: [told(FIRST), told(SECOND)],
      reward: { timePoints: 75, systemPoints: 10 },
      achievementsWaiting: 0,
      ...characterAnswer(),
    });
    achievements.checkAchievements();
    await settled();
    await stateModule.call('POST', '/api/achievements/claim-all', {});
    assert.equal(page.state.achievementsWaiting, 0);
    release();
    await settled();
    assert.equal(page.state.achievementsWaiting, 0);
    assert.equal(boardDot(), null);
  });
});
