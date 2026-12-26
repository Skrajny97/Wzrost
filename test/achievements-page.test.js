// The Osiągnięcia's rewards claimed by hand and their yellow dot (the author,
// 3.12.2026: „Niech Achievementy też się świecą żółtą kropką a nagrody będą
// ręcznie do odebrania”; src/client/achievements.js, layout.js, state.js),
// on just enough of a page (helpers/narrator-page.js): a goal reached waits
// in the window with its reward and "Odbierz", and "Odbierz wszystkie (N)"
// stands over the list while one or more wait (from 0.6.33 one too; until
// then two or more); a claim sends the
// achievement, says what came and draws the window anew; one refused draws
// it as the server has it. The dot lights "Osiągnięcia" and Postać in the
// menu while one waits and goes out once all are claimed; the check of how
// many wait asks at most every few minutes, and one sent before a claim and
// answered after it never lights the dot again. DECISIONS.md, „Osiągnięcia
// do odebrania ręcznie i żółta kropka (3.12.2026)”. The names are synthetic.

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
let dialog;
let achievements;
let layout;
let stateModule;

before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  // A real sheet scrolls back to its top when its contents go.
  const replace = dialog.replaceChildren.bind(dialog);
  dialog.replaceChildren = (...nodes) => {
    dialog.scrollTop = 0;
    replace(...nodes);
  };
  page.places.set('#sheet', [dialog]);
  page.places.set('#nav-main', [globalThis.document.createElement('nav')]);
  page.places.set('#nav-character', [globalThis.document.createElement('nav')]);
  globalThis.HTMLElement ??= globalThis.Node;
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
  layout = await import('../src/client/layout.js');
  stateModule = await import('../src/client/state.js');
});

beforeEach(() => {
  sent = [];
  answers = {};
  page.toastBox.textContent = '';
  achievements.forgetAchievements();
});

const withClass = (root, name) => root.find((node) => node.classList.contains(name));
const cards = () => withClass(dialog, 'achievement');
const buttonsIn = (root) => root.find((node) => node.tagName === 'BUTTON' && !node.classList.contains('sheet-close')).map((node) => node.textContent);
const tap = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const characterAnswer = () => ({ character: { ...page.state.character, serverTime: Date.now() } });
// Postać in the phone's bottom bar, drawn as the game draws it.
function postacTab() {
  layout.updateNav({ kind: 'main', active: 'walka' });
  return globalThis.document.querySelector('#nav-main').children.find((node) => node.getAttribute('href') === '#/postac');
}

describe('the Osiągnięcia claimed by hand', () => {
  test('a goal reached waits with its reward and „Odbierz”; „Odbierz wszystkie (N)” over the list while any wait', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD, claimed(FOURTH)]), achievementsWaiting: 2 };
    await achievements.showAchievements();
    assert.equal(dialog.open, true);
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
    // only; "Noś ten tytuł" on the one claimed.
    assert.deepEqual(cards().map(buttonsIn), [['Odbierz'], ['Odbierz'], [], ['Noś ten tytuł']]);
    assert.deepEqual(
      cards().map((card) => withClass(card, 'achievement-count').map((node) => node.textContent)),
      [[], [], ['3 / 10'], []],
    );
    // "Odbierz wszystkie (2)" under the words of the counts, over the title worn.
    const body = dialog.children[0].children;
    const all = body.findIndex((node) => node.classList.contains('achievements-claim-all'));
    assert.equal(body[all].textContent, 'Odbierz wszystkie (2)');
    assert.ok(body[all].classList.contains('quest-claim'));
    assert.ok(body[all + 1].classList.contains('achievement-title-now'));
    assert.equal(page.state.achievementsWaiting, 2);
    // One waiting: "Odbierz wszystkie (1)" at the top too, so no scrolling
    // to its card (the author, 3.12.2026).
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    await achievements.showAchievements();
    // Beside the title worn, the way to the character's description
    // (descriptions.js), which stands under the title on its card.
    assert.deepEqual(buttonsIn(dialog), ['Odbierz wszystkie (1)', 'Opis postaci', 'Odbierz']);
    // None waiting: no "Odbierz wszystkie".
    answers['/api/achievements'] = { achievements: windowOf([claimed(FIRST), THIRD]), achievementsWaiting: 0 };
    await achievements.showAchievements();
    assert.deepEqual(withClass(dialog, 'achievements-claim-all'), []);
    assert.deepEqual(buttonsIn(dialog), ['Opis postaci', 'Noś ten tytuł']);
  });

  test('„Odbierz” sends the achievement, says what came with its title, and draws the window anew where it was', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD]), achievementsWaiting: 2 };
    answers['/api/achievements/claim'] = () => ({
      achievements: windowOf([claimed(FIRST), reached(SECOND), THIRD]),
      claimed: [told(FIRST)],
      reward: { timePoints: 25, systemPoints: 0 },
      achievementsWaiting: 1,
      ...characterAnswer(),
    });
    await achievements.showAchievements();
    dialog.scrollTop = 240;
    sent = [];
    await tap(withClass(dialog, 'achievement-claim')[0]);
    assert.deepEqual(sent, [{ method: 'POST', path: '/api/achievements/claim', body: { id: 'first-step' } }]);
    assert.equal(page.toastBox.textContent, 'Osiągnięcie „Pierwszy krok”: tytuł „Krocząca” i 25 Punktów Czasu.');
    assert.deepEqual(cards().map(buttonsIn), [['Noś ten tytuł'], ['Odbierz'], []]);
    assert.deepEqual(
      withClass(dialog, 'achievements-claim-all').map((node) => node.textContent),
      ['Odbierz wszystkie (1)'],
    );
    assert.equal(dialog.scrollTop, 240);
    assert.equal(page.state.achievementsWaiting, 1);
  });

  test('„Odbierz wszystkie” claims them in one request, with one message of the rewards together; the dot goes out', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), reached(SECOND), THIRD]), achievementsWaiting: 2 };
    answers['/api/achievements/claim-all'] = () => ({
      achievements: windowOf([claimed(FIRST), claimed(SECOND), THIRD]),
      claimed: [told(FIRST), told(SECOND)],
      reward: { timePoints: 75, systemPoints: 10 },
      achievementsWaiting: 0,
      ...characterAnswer(),
    });
    await achievements.showAchievements();
    assert.equal(postacTab().classList.contains('nav-item--ready'), true);
    sent = [];
    await tap(withClass(dialog, 'achievements-claim-all')[0]);
    assert.deepEqual(sent, [{ method: 'POST', path: '/api/achievements/claim-all', body: {} }]);
    assert.equal(page.toastBox.textContent, 'Nagrody za osiągnięcia: 75 Punktów Czasu, 10 Punktów Systemu.');
    assert.deepEqual(cards().map(buttonsIn), [['Noś ten tytuł'], ['Noś ten tytuł'], []]);
    assert.equal(page.state.achievementsWaiting, 0);
    assert.equal(achievements.achievementsDot(), false);
    assert.equal(postacTab().classList.contains('nav-item--ready'), false);
  });

  test('a claim refused (claimed on another device) draws the window as the server has it and says why', async () => {
    answers['/api/achievements'] = { achievements: windowOf([reached(FIRST), THIRD]), achievementsWaiting: 1 };
    await achievements.showAchievements();
    answers['/api/achievements/claim'] = () => new Response(JSON.stringify({ error: { code: 'claimed', message: 'Ta nagroda jest już odebrana.' } }), { status: 409 });
    answers['/api/achievements'] = { achievements: windowOf([claimed(FIRST), THIRD]), achievementsWaiting: 0 };
    answers['/api/character'] = { ...characterAnswer(), achievementsWaiting: 0 };
    await tap(withClass(dialog, 'achievement-claim')[0]);
    await settled();
    assert.equal(page.toastBox.textContent, 'Ta nagroda jest już odebrana.');
    assert.deepEqual(cards().map(buttonsIn), [['Noś ten tytuł'], []]);
    assert.equal(page.state.achievementsWaiting, 0);
  });
});

describe('the yellow dot of the Osiągnięcia', () => {
  test('on „Osiągnięcia” and on Postać in the menu while a reward waits, said for a screen reader; none without', () => {
    page.state.achievementsWaiting = 2;
    const dot = achievements.achievementsDot();
    assert.ok(dot.classList.contains('community-dot'));
    assert.equal(dot.getAttribute('aria-label'), 'czeka do odebrania');
    const tab = postacTab();
    assert.ok(tab.classList.contains('nav-item--ready'));
    assert.equal(tab.getAttribute('aria-label'), 'Postać, czeka do odebrania');
    page.state.achievementsWaiting = 0;
    assert.equal(achievements.achievementsDot(), false);
    assert.equal(postacTab().classList.contains('nav-item--ready'), false);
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
    assert.equal(achievements.achievementsDot(), false);
  });
});
