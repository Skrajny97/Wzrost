// „Usuń kilku” in the Znajomi (screens/friends.js; a player, 1.01.2027: „możliwość szybkiego usunięcia”):
// a button over the list turns it to the friends alone, a tap marks one or takes the mark off, the bar at
// the bottom says whom, and one tap there ends all those friendships, with no card to open and no question.
// And the rules of the Upominki over the list. On just enough of a page (helpers/narrator-page.js). The
// names are synthetic.

import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const friend = (id, name) => ({ id, characterId: id + 100, name, guildTag: null, nameColor: null, classId: 'warrior', level: 20, classLevel: 5, status: 'offline', lastSeen: Date.now() - 86400000, sentToday: false, waiting: 0 });
const named = (root, className) => root.find((node) => node.classList.contains(className));
const words = (node) => node.textContent.replace(/\s+/g, ' ').trim();

let kept;
let view;
let sent;
// The screens mounted, each with its clock that asks for the friends anew.
const open = [];
before(async () => {
  await page.ready;
  kept = { fetch: globalThis.fetch, content: page.state.content };
  page.state.content = { ...page.state.content, community: { gift: { name: 'Upominek', claimsPerDay: 30, keepDays: 7, timePoints: 1 }, suggestions: { texts: {} } }, how: { gifts: content.community.gift.how } };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ method: options.method ?? 'GET', path: String(path), body });
    if (String(path) === '/api/friends/remove') view = { ...view, friends: view.friends.filter(({ id }) => !body.ids.includes(id)) };
    const data = String(path).startsWith('/api/friends') ? (String(path).endsWith('suggestions') ? { suggestions: [] } : view) : { referral: null };
    return new Response(JSON.stringify(data), { status: 200 });
  };
});
after(() => {
  for (const shown of open) shown.unmount();
  globalThis.fetch = kept.fetch;
  page.state.content = kept.content;
});

async function mount(friends) {
  globalThis.document.body.replaceChildren();
  view = { friends, incoming: [], outgoing: [], gifts: { waiting: 0, claimedToday: 0, claimsPerDay: 30 }, max: 50 };
  sent = [];
  const screen = globalThis.document.createElement('main');
  globalThis.document.body.append(screen);
  const { mountFriends } = await import('../src/client/screens/friends.js');
  const shown = mountFriends(screen);
  open.push(shown);
  await settled();
  return { screen, button: (text) => screen.find((node) => node.tagName === 'BUTTON' && words(node) === text)[0] };
}

test('the rules of the Upominki say what is inside, how many one takes a day and how long the others wait', async () => {
  const { screen } = await mount([friend(1, 'Wiedana')]);
  const rules = rulesOf(page, named(screen, 'friends-gifts')[0]).join(' ');
  for (const said of ['1 Punkt Czasu i trochę złota', 'odbierzesz do 30 upominków', 'najwyżej 7 dni']) assert.ok(rules.includes(said), rules);
});

describe('„Usuń kilku” in the Znajomi', () => {
  test('marks friends in the list and ends those friendships with one tap, asking nothing more', async () => {
    const { screen, button } = await mount([friend(1, 'Wiedana'), friend(2, 'Domarad'), friend(3, 'Bolemir')]);
    button('Usuń kilku').click();
    // The friends alone, none marked: nothing to remove yet.
    const rows = named(screen, 'friend-mark');
    assert.deepEqual(rows.map((row) => [words(named(row, 'chat-name')[0]), row.getAttribute('aria-pressed')]), [['Wiedana', 'false'], ['Domarad', 'false'], ['Bolemir', 'false']]);
    assert.equal(named(screen, 'friend-actions').length, 0);
    assert.equal(button('Usuń').disabled, true);
    for (const row of rows) row.click();
    rows[1].click();
    assert.equal(words(named(screen, 'mark-names')[0]), 'Wiedana, Bolemir');
    assert.equal(words(named(screen, 'sale-bar-sum')[0]), 'Zaznaczone: 2');
    button('Usuń (2)').click();
    await settled();
    assert.deepEqual(sent.filter(({ path }) => path === '/api/friends/remove'), [{ method: 'POST', path: '/api/friends/remove', body: { ids: [1, 3] } }]);
    // Back to the whole screen, with who stayed.
    assert.deepEqual([named(screen, 'friend-mark').length, named(screen, 'friends-list').map((list) => named(list, 'chat-name').map(words))[0]], [0, ['Domarad']]);
  });

  test('„Anuluj” leaves everybody, and with no friends there is nothing to mark', async () => {
    const { screen, button } = await mount([friend(1, 'Wiedana')]);
    button('Usuń kilku').click();
    named(screen, 'friend-mark')[0].click();
    button('Anuluj').click();
    assert.deepEqual([sent.some(({ path }) => path === '/api/friends/remove'), named(screen, 'friend-mark').length, Boolean(button('Usuń kilku'))], [false, 0, true]);
    assert.equal((await mount([])).button('Usuń kilku'), undefined);
  });
});
