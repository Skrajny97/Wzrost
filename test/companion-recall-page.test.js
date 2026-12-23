// The page of a companion sent away and called back (23.12.2026; a player
// pressed „Odpraw” for „send on an expedition” and lost the companion): the
// button says what it does and stands apart from the switch of the
// explorations, its window says what goes and until when it can be undone,
// and the Kwatery list those who left with „Zawołaj z powrotem”. On just
// enough of a page (helpers/narrator-page.js).

import assert from 'node:assert/strict';
import { before, beforeEach, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
// The midnight after 30 December in Poland.
const UNTIL = Date.UTC(2026, 11, 30, 23, 0);
let companions;
let sent;
let sheet;
let mountQuarters;
let dismissButton;
let mountCompanionPage;

const hired = (id, name, more = {}) => ({
  id,
  name,
  appearance: 'male',
  classId: 'warrior',
  form: null,
  className: 'Strażnik',
  baseClassName: 'Wojownik',
  level: 60,
  classLevel: 60,
  stats: { damageMin: 1, damageMax: 2, maxHp: 3, armor: 4, reduction: 0, mana: 5, dodge: 0, crit: 0, speed: 1, effectResist: 0, points: {} },
  bond: { standing: 'Dystans', points: 0, next: null, bonus: 0, told: [], talked: true },
  stay: { stays: false, text: 'Chodzi z postacią na wyprawy.', action: { stays: true, label: 'Zostań w kwaterze' } },
  wear: [],
  skills: [],
  traits: [],
  wearable: [],
  later: [],
  better: [],
  verdicts: {},
  gift: null,
  profession: null,
  story: 'Wędruje.',
  ...more,
});
const gone = (id, name, until = UNTIL) => ({ id, name, appearance: 'male', classId: 'warrior', form: null, className: 'Wojownik', until });

before(async () => {
  await page.ready;
  page.state.content = { ...page.state.content, slots: [], stats: [], classes: [] };
  page.state.character = { id: 7, name: 'Gracz', level: 60, classLevel: 60, classId: 'warrior', appearance: 'male', bag: [], equipment: {} };
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  sheet = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [sheet]);
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    if (body) sent.push([path, body]);
    if (String(path).endsWith('/recall')) companions = { ...companions, hired: [...companions.hired, hired(body.companionId, 'Radosław')], departed: [] };
    return new Response(JSON.stringify({ settlement: { companions } }), { status: 200 });
  };
  ({ mountQuarters, dismissButton } = await import('../src/client/companions.js'));
  ({ mountCompanionPage } = await import('../src/client/companion-page.js'));
});
beforeEach(() => {
  sent = [];
  sheet.open = false;
  sheet.replaceChildren();
});

const buttons = (node) => node.find((one) => one.tagName === 'BUTTON');
const named = (node, text) => buttons(node).find((one) => one.textContent === text);
async function quarters() {
  const holder = globalThis.document.createElement('div');
  mountQuarters(holder);
  await settled();
  return holder;
}
// The window "Zwolnij na zawsze" opens for `companion`.
async function asked(companion) {
  dismissButton(companion, UNTIL, () => {}).click();
  await settled();
  return { text: sheet.textContent, confirm: named(sheet, 'Zwolnij na zawsze') };
}

test('the Kwatery list those who left with their name, class and last day, and „Zawołaj z powrotem” brings one back', async () => {
  companions = { places: 2, moreBeds: true, hired: [hired('a', 'Dobrogost')], departed: [gone('b', 'Radosław')], recallUntil: UNTIL };
  const holder = await quarters();
  const [section] = holder.find((node) => node.classList.contains('quarters-departed'));
  assert.match(section.textContent, /^Odeszli niedawnoMożesz ich zawołać z powrotem za darmo\.RadosławWojownikCzeka do 30 grudnia\.Zawołaj z powrotem$/);
  const button = named(section, 'Zawołaj z powrotem');
  assert.equal(button.getAttribute('disabled'), null);
  button.click();
  await settled();
  await settled();
  assert.deepEqual(sent, [['/api/settlement/recall', { companionId: 'b' }]]);
  assert.equal(holder.find((node) => node.classList.contains('quarters-departed')).length, 0);
  assert.match(holder.textContent, /Towarzysze: 2 z 2/);
  assert.match(page.toastBox.textContent, /^Radosław wraca do Kwater i znów chodzi z Tobą na wyprawy\.$/);
});

test('with every bed taken the button is off and says why; with nobody gone there is no section', async () => {
  companions = { places: 1, moreBeds: true, hired: [hired('a', 'Dobrogost')], departed: [gone('b', 'Radosław')], recallUntil: UNTIL };
  let holder = await quarters();
  assert.notEqual(named(holder, 'Zawołaj z powrotem').getAttribute('disabled'), null);
  assert.match(holder.textContent, /Wszystkie posłania w Kwaterach są zajęte\. Kolejne da rozbudowa Kwater\./);
  companions = { ...companions, departed: [] };
  holder = await quarters();
  assert.doesNotMatch(holder.textContent, /Odeszli niedawno/);
});

test('the window says it is no expedition, what goes and until when it can be undone, with a red button', async () => {
  const bond = { standing: 'Zaufanie', points: 300, next: null, bonus: 0.04, told: [], talked: true };
  const { text, confirm } = await asked(hired('b', 'Radosław', { bond, wear: [{ slot: 'weapon', item: { given: true } }] }));
  assert.match(text, /Zwolnić na zawsze: Radosław\?/);
  assert.match(text, /Radosław odejdzie z Twojej drużyny na zawsze\. To nie jest wysłanie na wyprawę\./);
  assert.match(text, /Odda Ci wszystko, co od Ciebie dostał\. Przepadnie Wasza relacja: Zaufanie\./);
  assert.match(text, /Jeśli się rozmyślisz, do 30 grudnia zawołasz go z powrotem w Kwaterach\./);
  assert.ok(confirm.classList.contains('button--danger'));
  assert.deepEqual(sent, []);
  confirm.click();
  await settled();
  assert.deepEqual(sent, [['/api/settlement/dismiss', { companionId: 'b' }]]);
});

test('for a woman in her form; below the first standing the relation has no name, and with none built there is no word of it', async () => {
  const bond = { standing: 'Dystans', points: 12, next: null, bonus: 0, told: [], talked: true };
  const her = await asked(hired('c', 'Bogna', { appearance: 'female', bond, wear: [{ slot: 'weapon', item: { given: true } }] }));
  assert.match(her.text, /co od Ciebie dostała\. Przepadnie relacja, którą budujecie\./);
  assert.match(her.text, /zawołasz ją z powrotem/);
  const fresh = await asked(hired('d', 'Radosław'));
  assert.doesNotMatch(fresh.text, /relacj|Odda Ci/);
});

test('on the companion\'s page the button stands on a line of its own, not among the actions beside the switch', async () => {
  companions = { places: 2, moreBeds: true, hired: [hired('b', 'Radosław')], departed: [], recallUntil: UNTIL };
  const screen = globalThis.document.createElement('main');
  mountCompanionPage(screen, { params: { id: 'b' } });
  await settled();
  const [actions] = screen.find((node) => node.classList.contains('companion-actions'));
  assert.deepEqual(buttons(actions).map((one) => one.textContent), ['Porozmawiaj', 'Zostań w kwaterze']);
  const [line] = screen.find((node) => node.classList.contains('companion-dismiss-line'));
  assert.deepEqual(buttons(line).map((one) => one.textContent), ['Zwolnij na zawsze']);
  assert.doesNotMatch(screen.textContent, /[Oo]dpraw/);
});
