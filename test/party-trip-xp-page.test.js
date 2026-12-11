// The Drużyna's card (screens/party.js) as the new Drużyny made it
// (1.12.2026, the plan 1286): „Jak to działa?” says the same to the
// founder and to a member, every member setting out with copies of the
// others, with the share of the XP the copies take (1284 A; the numbers the
// server sends, parties.js: copiesXp) and the range of the class levels;
// the founder's mark reads „Założyciel”; and by each other member whether
// its copy would go now, or why not. On just enough of a page
// (helpers/narrator-page.js). The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { party: partyData } = JSON.parse(readFileSync(new URL('../data/community.json', import.meta.url), 'utf8'));
const member = (id, name, own, leader, copy) => ({ id, name, own, leader, status: 'free', classId: 'warrior', level: 30, classLevel: 30, ...(copy && { copy }) });
const XP = 'XP, złoto i łupy z wyprawy dostajesz tylko Ty. Echa nic nie zdobywają i nic nie tracą, a każde zabiera część XP: w duecie 4,5%, w trio 9%.';
const RANGE = 'Echo sprzymierzeńca idzie z Tobą, gdy Wasze poziomy klasy różnią się najwyżej o 30, a gdy niższy z nich jest wyższy niż 100, najwyżej o 50. Kto odstanie bardziej, zostaje w przymierzu, ale jego echo nie idzie.';

let state;
let kept;
// The character's own place in the party: the founder or a member.
let founding = false;
const view = () => ({
  party: {
    id: 1,
    size: 3,
    members: [
      member(1, 'Założycielka', founding, true, founding ? null : { goes: true }),
      member(2, 'Druhna', !founding, false, founding ? { goes: true } : null),
      member(3, 'Daleka', false, false, { goes: false, gap: 41, most: 30 }),
    ],
    invited: [],
  },
  range: { from: 20, to: 40, spread: 30, high: { above: 100, spread: 50 } },
  copiesXp: { one: 4.5, two: 9 },
  invites: [],
  unlockLevel: 10,
  companions: null,
  ownCompanions: [],
});
before(async () => {
  await page.ready;
  ({ state } = page);
  kept = { fetch: globalThis.fetch, content: state.content };
  state.content = { ...state.content, community: { party: { texts: partyData.texts } }, unlocks: [{ id: 'party', level: 10 }] };
  globalThis.fetch = async (path) => new Response(JSON.stringify(String(path) === '/api/friends' ? { friends: [] } : view()), { status: 200 });
});
after(() => {
  globalThis.fetch = kept.fetch;
  state.content = kept.content;
});

// The Drużyna's card: the lines under „Jak to działa?”, the one in sight
// above them, the founder's mark and each member's copy line.
async function card() {
  globalThis.document.body.replaceChildren();
  state.character = { name: founding ? 'Założycielka' : 'Druhna', level: 30, classLevel: 30, features: ['party'], pantry: [], potions: [], huntDurations: [5, 15, 30] };
  const { mountParty } = await import('../src/client/screens/party.js');
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const shown = mountParty(screen);
  await settled();
  const lines = screen.find((node) => node.tagName === 'P' && node.parentNode?.tagName === 'DETAILS').map((node) => node.textContent);
  const lead = screen.find((node) => node.tagName === 'P' && node.parentNode?.className === 'how')[0]?.textContent;
  const marks = screen.find((node) => node.className === 'party-leader').map((node) => node.textContent);
  const copies = screen.find((node) => typeof node.className === 'string' && node.className.startsWith('party-copy')).map((node) => node.textContent);
  const buttons = screen.find((node) => node.tagName === 'BUTTON').map((node) => node.textContent);
  shown.unmount();
  screen.remove();
  return { lines, lead, marks, copies, buttons };
}

describe("the Drużyna's card of the new Drużyny", () => {
  test('a member reads how the copies go, what they cost and the range; the founder is marked; each copy says whether it goes', async () => {
    founding = false;
    const { lines, lead, marks, copies, buttons } = await card();
    assert.equal(lead, 'Na wyprawę z przymierzem wyruszasz w Walce: wybierz miejsce i naciśnij „Wyrusz”, a pole „Z przymierzem” zostaw zaznaczone.');
    assert.ok(lines.includes(XP), lines.join('\n'));
    assert.ok(lines.includes(RANGE), lines.join('\n'));
    assert.ok(!lines.some((line) => /lider/i.test(line)), lines.join('\n'));
    assert.deepEqual(marks, ['Założyciel']);
    assert.deepEqual(copies, ['Echo pójdzie z Tobą na wyprawę z przymierzem.', 'Echo nie pójdzie: poziomy klasy różnią się o 41, a mogą najwyżej o 30.']);
    // A member removes nobody and hands nothing over.
    assert.ok(!buttons.includes('Usuń z przymierza'));
    assert.ok(!buttons.includes(partyData.texts.lead));
  });

  test('the founder reads the same, and has its buttons by each other member', async () => {
    founding = true;
    const { lines, lead, buttons } = await card();
    assert.equal(lead, 'Na wyprawę z przymierzem wyruszasz w Walce: wybierz miejsce i naciśnij „Wyrusz”, a pole „Z przymierzem” zostaw zaznaczone.');
    assert.ok(lines.includes(XP) && lines.includes(RANGE), lines.join('\n'));
    assert.equal(buttons.filter((one) => one === 'Usuń z przymierza').length, 2);
    assert.equal(buttons.filter((one) => one === 'Przekaż rolę założyciela').length, 2);
  });
});
