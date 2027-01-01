// The Kultywacja's screen with Awatary Systemu (src/client/cultivation.js;
// DECISIONS.md, „Kultywacja Awatarem (26.11.2026)”), on just enough of a
// page (helpers/narrator-page.js): „Kto medytuje” as the Profesje's „Kto
// pracuje” (Postać, Awatar, Drugi Awatar), the character away shut with the
// note why, the Awatar's share said and its plan's XP shown, the start
// naming the one chosen; nobody free said as on the Profesje; an Awatar's
// meditation under its name, rewound and claimed as its work; and the
// character and both Awatary at the same time (since 1.01.2027): one of them
// whole, a report to claim first, and the rest in rows that unfold.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';

import { cultivationMinutes, cultivationPlan } from '../src/engine/index.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const SHARE = content.avatar.cultivationShare;
const levels = { level: 104, xp: 0, classLevel: 124 };
const fresh = { level: 0, xp: 0 };
const lengths = cultivationMinutes(content);
const plan = cultivationPlan(levels, fresh, lengths, content);
const avatarPlan = cultivationPlan(levels, fresh, lengths, content, SHARE);
const base = { level: 0, xp: 0, xpToNext: 240, maxLevel: 200, bonus: 0, work: 0, turn: 100, perWork: 0.01, perLevel: 0.01, firstMinutes: 240, lastMinutes: 3980, avatarShare: SHARE };
const HOUR = 3600000;

describe("the Kultywacja's screen with Awatary", () => {
  let state;
  let screen;
  let format;
  let kept;
  before(async () => {
    await page.ready;
    ({ state } = page);
    kept = { content: state.content, character: state.character };
    globalThis.window.scrollTo = () => {};
    state.content = { ...state.content, unlocks: [{ id: 'cultivation', name: 'Kultywacja', level: 20 }], how: { cultivation: content.texts.cultivationHow } };
    screen = await import('../src/client/cultivation.js');
    format = await import('../src/client/format.js');
  });
  after(() => {
    state.content = kept.content;
    state.character = kept.character;
  });

  // The Profesje's view of the Awatary: `second` false for one only.
  const avatars = ({ first = null, second = null, two = true } = {}) => ({
    avatar: { owned: true, name: 'Awatar Systemu', activity: first, second: { owned: two, name: 'Drugi Awatar Systemu', activity: second } },
  });
  // The screen for a character of `character`, in the page's body.
  function show(character) {
    state.character = { id: 1, level: 104, classLevel: 124, features: ['cultivation'], activity: null, timePoints: 500, timePointsGain: { since: Date.now(), minutes: 30 }, ...character };
    const container = new globalThis.Node('main');
    globalThis.document.body.replaceChildren(container);
    screen.mountCultivation(container, { navigate() {} });
    return container;
  }
  const byClass = (root, name) => root.find((node) => node.classList.contains(name));
  const picker = (root) => byClass(root, 'worker-picker')[0] ?? null;
  const options = (root) => byClass(picker(root), 'segmented-option').map((button) => ({ button, name: button.textContent, off: button.getAttribute('disabled') !== null, on: button.getAttribute('aria-pressed') === 'true' }));
  const notes = (root) => byClass(picker(root), 'muted').map((node) => node.textContent);
  const gain = (root) => byClass(root, 'cultivation-gain')[0].textContent;
  // The length the slider starts at (no length kept on this page): the
  // shortest that catches the class up, else the longest.
  const startAt = (one) => {
    const enough = one.lengths.findIndex((length) => length.minutes >= one.minutes);
    return enough >= 0 ? enough : one.lengths.length - 1;
  };
  const xpLine = (one, index) => `XP postaci: +${format.formatNumber(one.lengths[index].xp)}`;
  async function start(root) {
    page.sent.length = 0;
    root.find((node) => node.getAttribute('data-guide') === 'cultivation-start')[0].click();
    await settled();
    return page.sent.at(-1);
  }
  const exploring = { kind: 'hunt', areaName: 'Skraj', startedAt: Date.now(), endsAt: Date.now() + HOUR };

  test('the character away: „Kto medytuje” shuts it with the note why, chooses the first Awatar free, says its share and shows its plan', async () => {
    const root = show({ activity: exploring, professions: avatars(), cultivation: { ...base, avatarPlan } });
    assert.deepEqual(
      options(root).map(({ name, off, on }) => [name, off, on]),
      [
        ['Postać', true, false],
        ['Awatar', false, true],
        ['Drugi Awatar', false, false],
      ],
    );
    assert.ok(byClass(picker(root), 'segmented--three').length === 1);
    assert.deepEqual(notes(root), [
      'Postać jest na wyprawie, więc medytować będzie Awatar.',
      'Medytacja Awatara daje Twojej postaci tyle samo XP postaci i XP Kultywacji, co jej własna medytacja.',
    ]);
    const index = startAt(avatarPlan);
    assert.ok(gain(root).startsWith(xpLine(avatarPlan, index)), gain(root));
    // „Jak to działa?” tells that the Awatary may meditate, beside the character too.
    assert.ok(rulesOf(page, root).some((rule) => rule.startsWith('Awatary SystemuTeż mogą medytować, nawet w tym samym czasie co postać')));
    assert.deepEqual(await start(root), { method: 'POST', path: '/api/cultivation', body: { minutes: lengths[index], avatar: true } });
    // The second Awatar chosen: the note names it, and the start too.
    options(root)[2].button.click();
    assert.deepEqual(
      options(root).map(({ on }) => on),
      [false, false, true],
    );
    assert.equal(notes(root)[0], 'Postać jest na wyprawie, więc medytować będzie Drugi Awatar.');
    assert.deepEqual((await start(root)).body, { minutes: lengths[index], avatar: 2 });
  });

  test('the character at home: Postać first, its own plan; an Awatar chosen shows that it gives as much', async () => {
    const root = show({ professions: avatars({ first: { kind: 'minerals', placeName: 'Kopalnia', startedAt: Date.now(), endsAt: Date.now() + HOUR } }), cultivation: { ...base, plan, avatarPlan } });
    assert.deepEqual(
      options(root).map(({ name, off, on }) => [name, off, on]),
      [
        ['Postać', false, true],
        ['Awatar', true, false],
        ['Drugi Awatar', false, false],
      ],
    );
    // The first Awatar at its work, as the Profesje say it.
    assert.deepEqual(notes(root), ['Awatar kopie w Kopalni.']);
    const own = startAt(plan);
    assert.ok(gain(root).startsWith(xpLine(plan, own)), gain(root));
    assert.deepEqual((await start(root)).body, { minutes: lengths[own] });
    options(root)[2].button.click();
    assert.ok(gain(root).startsWith(xpLine(avatarPlan, own)), gain(root));
    // As much as the character's own (#437).
    assert.equal(avatarPlan.lengths[own].xp, plan.lengths[own].xp);
    assert.deepEqual(notes(root), ['Awatar kopie w Kopalni.', 'Medytacja Awatara daje Twojej postaci tyle samo XP postaci i XP Kultywacji, co jej własna medytacja.']);
  });

  test('one Awatar is named whole, as on the Profesje; without one there is no choice', async () => {
    let root = show({ professions: avatars({ two: false }), cultivation: { ...base, plan, avatarPlan } });
    assert.deepEqual(
      options(root).map(({ name }) => name),
      ['Postać', 'Awatar Systemu'],
    );
    assert.equal(byClass(picker(root), 'segmented--three').length, 0);
    root = show({ professions: { avatar: { owned: false, activity: null, second: { owned: false, activity: null } } }, cultivation: { ...base, avatarShare: undefined, plan } });
    assert.equal(picker(root), null);
    assert.ok(!rulesOf(page, root).some((rule) => rule.startsWith('Awatary Systemu')));
    assert.deepEqual((await start(root)).body, { minutes: lengths[startAt(plan)] });
  });

  test('nobody free: the character away and both Awatary at work, said as on the Profesje', () => {
    const root = show({
      activity: exploring,
      professions: avatars({ first: { kind: 'minerals', endsAt: Date.now() + HOUR }, second: { kind: 'fish', endsAt: Date.now() - 5000 } }),
      cultivation: base,
    });
    const panel = byClass(root, 'system-text').map((node) => node.textContent);
    assert.deepEqual(panel, [
      'Postać jest na wyprawie, a oba Awatary są zajęte. Kultywację zaczniesz, gdy któreś z nich będzie wolne.',
      'Awatar kopie w Kopalni.',
      'Drugi Awatar czeka na odbiór raportu.',
    ]);
    assert.equal(picker(root), null);
  });

  test("an Awatar's meditation stands under its name, rewound and claimed as its work", async () => {
    const meditating = { kind: 'cultivation', placeName: 'Kultywacja', minutes: 60, startedAt: Date.now(), endsAt: Date.now() + HOUR };
    const running = { xp: 1000, level: 104, capped: false, cultivationXp: 60, cultivationLevel: 0, avatar: 2 };
    let root = show({ activity: exploring, professions: avatars({ second: meditating }), cultivation: { ...base, running: [running] } });
    assert.deepEqual(
      byClass(root, 'section-title').map((node) => node.textContent),
      ['Drugi Awatar Systemu'],
    );
    assert.equal(picker(root), null);
    assert.equal(root.find((node) => node.getAttribute('data-guide') === 'skip-avatar2').length, 1);
    assert.ok(byClass(root, 'system-hint').some((node) => node.textContent.endsWith('Do tego czasu Awatar nie podejmie pracy w profesji, a Twoja postać jest wolna.')));
    // Ended: its report is the Awatar's claim.
    root = show({ activity: exploring, professions: avatars({ second: { ...meditating, startedAt: Date.now() - 2 * HOUR, endsAt: Date.now() - HOUR } }), cultivation: { ...base, running: [running] } });
    page.sent.length = 0;
    root.find((node) => node.getAttribute('data-guide') === 'cultivation-claim')[0].click();
    await settled();
    assert.deepEqual(page.sent.at(-1), { method: 'POST', path: '/api/avatar/claim', body: { avatar: 2 } });
  });

  // A Kultywacja of `minutes`, under way for `ago` of them.
  const meditation = (minutes, ago) => ({ kind: 'cultivation', placeName: 'Kultywacja', minutes, startedAt: Date.now() - ago * 60000, endsAt: Date.now() + (minutes - ago) * 60000 });
  const gives = (minutes, level, more = {}) => ({ xp: minutes * 10, level: 104, capped: false, cultivationXp: minutes, cultivationLevel: level, ...more });
  const rows = (root) => byClass(root, 'work-row').map((row) => [byClass(row, 'work-row-text')[0].children.map((node) => node.textContent.replaceAll('\u00a0', ' ')), byClass(row, 'work-row-left')[0].textContent]);
  const hints = (root) => byClass(root, 'system-hint').map((node) => node.textContent.replaceAll('\u00a0', ' '));
  const unfold = (row) => {
    row.open = true;
    for (const listener of row.listeners.toggle) listener({ currentTarget: row });
  };
  const fold = (row) => {
    row.open = false;
    for (const listener of row.listeners.toggle) listener({ currentTarget: row });
  };

  test("all three at the same time: the character's whole, each Awatar's in a row that unfolds its own, each counted after those that end before it", () => {
    const running = [gives(60, 1, { avatar: true }), gives(240, 2, { avatar: 2, from: { level: 104, cultivationLevel: 1 } }), gives(480, 4, { from: { level: 104, cultivationLevel: 2 } })];
    const root = show({ activity: meditation(480, 10), professions: avatars({ first: meditation(60, 30), second: meditation(240, 0) }), cultivation: { ...base, running, plan, avatarPlan } });
    assert.deepEqual(byClass(root, 'section-title').map((node) => node.textContent), []);
    assert.equal(byClass(root, 'countdown').length, 1);
    assert.match(hints(root)[1], /^Kultywacja: \+480 XP · poziom 2 → 4\.$/);
    assert.deepEqual(rows(root).map(([words]) => words), [['Awatar', 'Medytacja, 1 h'], ['Drugi Awatar', 'Medytacja, 4 h']]);
    for (const [, left] of rows(root)) assert.match(left, /^(\d:)?\d\d:\d\d$/);
    const [first, second] = byClass(root, 'work-row');
    unfold(second);
    assert.deepEqual([byClass(first, 'countdown').length, byClass(second, 'countdown').length], [0, 1]);
    assert.deepEqual(hints(second).slice(0, 2), ['Twoja postać zdobędzie +2400 XP postaci.', 'Kultywacja: +240 XP · poziom 1 → 2.']);
    // The character meditates too, so nothing says it is free.
    assert.match(hints(second)[2], /^Raport będzie gotowy o \d+:\d\d\. Do tego czasu Awatar nie podejmie pracy w profesji\.$/);
    assert.equal(second.find((node) => node.getAttribute('data-guide') === 'skip-avatar2').length, 1);
    assert.ok(second.find((node) => node.tagName === 'BUTTON').some((button) => button.textContent === 'Przerwij Kultywację'));
    fold(second);
    // With the character on an exploration the first Awatar's stands whole, and the other's in a row.
    const away = show({ activity: exploring, professions: avatars({ first: meditation(60, 30), second: meditation(240, 0) }), cultivation: { ...base, running: running.slice(0, 2), avatarPlan } });
    assert.deepEqual([byClass(away, 'section-title').map((node) => node.textContent), rows(away).map(([[name]]) => name)], [['Awatar Systemu'], ['Drugi Awatar']]);
    assert.ok(hints(away).some((line) => line.endsWith('a Twoja postać jest wolna.')));
  });

  test("a report to claim comes first and whole, and the character's own under way goes into a row; of two that ended the other one's row says so", async () => {
    const running = [gives(60, 0, { avatar: 2 }), gives(480, 1)];
    let root = show({ activity: meditation(480, 70), professions: avatars({ second: meditation(60, 70) }), cultivation: { ...base, running, plan, avatarPlan } });
    assert.deepEqual(byClass(root, 'section-title').map((node) => node.textContent), ['Drugi Awatar Systemu']);
    assert.deepEqual(rows(root).map(([words]) => words), [['Postać', 'Medytacja, 8 h']]);
    const claims = () => root.find((node) => node.getAttribute('data-guide') === 'cultivation-claim').map((button) => button.textContent);
    assert.deepEqual(claims(), ['Odbierz raport']);
    // The queue's own claim takes all of them at once, so it is „Odbierz wszystko” then.
    root = show({ activity: meditation(480, 70), professions: avatars({ first: meditation(30, 70), second: meditation(60, 70) }), cultivation: { ...base, running: [gives(30, 0, { avatar: true }), ...running], plan, avatarPlan } });
    assert.deepEqual(claims(), ['Odbierz wszystko']);
    assert.deepEqual(byClass(root, 'section-title').map((node) => node.textContent), ['Awatar Systemu']);
    assert.deepEqual(rows(root).map(([[name], left]) => [name, left.startsWith('raport')]), [['Drugi Awatar', true], ['Postać', false]]);
    assert.equal(rows(root)[0][1], 'raport czeka');
  });

  test('the version before, which may still answer as the new one comes, tells of one alone what it gives', () => {
    const root = show({ activity: meditation(480, 10), professions: avatars(), cultivation: { ...base, running: gives(480, 1), plan } });
    assert.match(hints(root)[1], /^Kultywacja: \+480 XP · poziom 0 → 1\.$/);
  });
});
