// "Do oferty", the window behind the pouch by the chat's line in the Wymiana
// (src/client/offer-window.js) in the Plecak's pockets and tiles (the author,
// 28.12.2026: „Wszędzie tam gdzie są takie interfejsy zakładkowe i generyczne musimy je
// powoli zmieniać na kafelki itp. ładniejsze, przystępniejsze GUI”), on just enough of a
// page (helpers/narrator-page.js) with the chat itself (screens/community.js): the
// pockets with what the character has and both limits from the start; an item marked by a
// tap, a good on its own card with how many pieces; the bar that names what is marked,
// each name the way to its card, and puts it all into the message; the window opened
// again on what the message shows. DECISIONS.md, „„Do oferty” w kieszeniach i kafelkach”.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, test } from 'node:test';

import { contentIn } from '../src/server/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const game = contentIn('pl');

const item = (id, name, extra = {}) => ({ id, base: 'amulet', name, slot: 'amulet', slotName: 'Amulet', level: 30, rarity: 'rare', rarityName: 'rzadki', color: '#7fae5c', properties: ['Siła: +5'], ...extra });
const material = (rarity, label, count) => ({ key: `material:${rarity}`, materialId: 'material', label, rarity, color: `#${rarity}`, count });
const character = (more = {}) => ({
  name: 'Radomira',
  level: 30,
  classLevel: 30,
  gold: 900,
  features: ['community'],
  bag: [item(1, 'Amulet sowy'), item(2, 'Amulet kruka', { upgrade: 5 }), item(3, 'Amulet lisa'), item(4, 'Amulet wilka', { favorite: true })],
  bagUsed: 4,
  bagCapacity: 30,
  resources: { wood: 1240000, stone: 0 },
  crafting: { materials: [material('common', 'materiał pospolity', 412), material('rare', 'materiał rzadki', 60), material('epic', 'materiał epicki', 1)], parts: [{ id: 'straps', name: 'Rzemienie', count: 9 }] },
  minerals: [],
  herbs: [{ id: 'nettle', name: 'Pokrzywa', count: 48 }, { id: 'comfrey', name: 'Żywokost', count: 21 }],
  potions: [{ id: 'healing', name: 'Mikstura leczenia', count: 6 }],
  ...more,
});

let mountChat;
let shown;
let body;
let dialog;
let sent;
// What the page listens to as a whole.
const heard = {};

before(async () => {
  await page.ready;
  globalThis.HTMLElement ??= globalThis.Node;
  // What the chat's line asks of a node besides.
  Object.assign(globalThis.Node.prototype, {
    removeAttribute(name) {
      delete this.attributes[name];
    },
    prepend(node) {
      node.remove();
      node.parentNode = this;
      this.childNodes.unshift(node);
    },
    setSelectionRange() {},
  });
  globalThis.window.removeEventListener = () => {};
  globalThis.Element ??= globalThis.Node;
  globalThis.document.addEventListener = (type, listener) => (heard[type] ??= []).push(listener);
  // The game's one sheet (index.html's #sheet), found as the page finds it.
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  page.places.set('#sheet .chat-sheet', {
    get 0() {
      return named('chat-sheet')[0];
    },
  });
  const { chat, community } = game;
  page.state.content = {
    ...page.state.content,
    community,
    unlocks: game.unlocks,
    resources: [{ id: 'wood', name: 'Drewno' }, { id: 'stone', name: 'Kamień' }],
    rarities: game.rarities,
    slots: [],
    chat: { channels: chat.channels.slice(0, 2), maxLength: 500, adminMaxLength: 5000, linkMaxLength: 6000, link: chat.texts.link, itemsMax: chat.rules.items, stacksMax: chat.rules.stacks, pollSeconds: { min: 4, max: 10 }, rules: chat.texts.rules, mentions: { suggestions: 5, texts: chat.mentions.texts } },
  };
  globalThis.fetch = async (address, { method = 'GET', body: words } = {}) => {
    const path = String(address);
    sent.push([method, path, words && JSON.parse(words)]);
    const answer = path.startsWith('/api/goods/card')
      ? { goods: { kind: 'herb', key: 'x', count: 1, name: 'x', description: 'Opis rzeczy.' } }
      : method === 'POST'
        ? { message: { id: 1, own: true, name: 'Radomira', level: 30, classId: 'mage', text: 'Sprzedam', createdAt: Date.now() } }
        : { channel: 'trade', messages: [], hidden: [], conversations: [], blocked: [], rulesAccepted: true, mutedUntil: null, role: null };
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  ({ mountChat } = await import('../src/client/screens/community.js'));
});

const plain = (node) => node.textContent.replace(/\s+/g, ' ').trim();
const named = (name, root = dialog) => root.find((node) => node.classList.contains(name));
const label = (node) => node.getAttribute('aria-label').replace(/\s+/g, ' ');
const buttonOf = (words, root = dialog) => {
  const buttons = root.find((node) => node.tagName === 'BUTTON');
  const found = buttons.find((one) => plain(one) === words);
  assert.ok(found, `no „${words}” among: ${buttons.map(plain).filter(Boolean).join(', ')}`);
  return found;
};
const press = async (node) => {
  assert.ok(node);
  node.click();
  await settled();
};
const pocket = (name) => named('bag-pocket').find((one) => label(one).startsWith(`${name}: `));
const tile = (name) => named('slot').find((one) => label(one).startsWith(name));
const pressed = () => named('slot').filter((one) => one.getAttribute('aria-pressed') === 'true').map((one) => label(one).split(',')[0]);
const sum = () => plain(named('sale-bar-sum')[0]);
const names = () => named('mark-name').map(plain);
const go = () => named('mark-bar-buttons')[0].children[1];
const chips = () => named('chat-attached-item', body).map(plain);
const title = () => plain(named('sheet-title')[0] ?? named('item-title')[0]);
// The browser tells of a close itself.
const closeBy = async (way) => {
  way();
  dialog.dispatchEvent({ type: 'close' });
  await settled();
};
const openWindow = async () => {
  await press(named('chat-attach', body).find((one) => !one.classList.contains('chat-link-add')));
  assert.ok(dialog.open);
};

beforeEach(async () => {
  sent = [];
  page.toastBox.textContent = '';
  page.state.character = character();
  body = globalThis.document.createElement('div');
  const bar = globalThis.document.createElement('div');
  globalThis.document.body.append(bar, body);
  shown = mountChat(body, { bar });
  await settled();
  await press(named('chat-tab', bar).find((one) => plain(one) === 'Wymiana'));
  await openWindow();
});
afterEach(async () => {
  // The pocket open last stays while the page is open.
  if (!dialog.open) await openWindow();
  await press(pocket('Przedmioty'));
  shown.unmount();
  dialog.close();
  dialog.listeners = {};
  for (const node of [...globalThis.document.body.childNodes]) node.remove();
});

test('the pockets with something of the character’s own, how much is in each, and both limits before anything is marked', async () => {
  assert.equal(title(), 'Do oferty');
  assert.equal(plain(named('sheet-text')[0]), 'Wiadomość pokaże do 3 przedmiotów i do 5 rodzajów towarów. Wszystko zostaje u Ciebie.');
  // No parts nor dishes, which a message does not take, and no pocket of minerals without one.
  assert.deepEqual(named('bag-pocket').map((one) => [label(one), one.getAttribute('aria-pressed')]), [
    ['Przedmioty: 4', 'true'],
    ['Materiały: 473', 'false'],
    ['Zioła: 69', 'false'],
    ['Mikstury: 6', 'false'],
    ['Zasoby obozu: 1 240 000', 'false'],
  ]);
  assert.equal(named('slot').length, 4);
  assert.equal(sum(), 'Przedmioty: 0 z 3 · Towary: 0 z 5');
  assert.deepEqual([names(), plain(go()), go().disabled], [[], 'Dodaj do oferty', true]);
  await press(pocket('Zasoby obozu'));
  assert.equal(plain(named('bag-pocket-caption')[0]), 'Zasoby obozu');
  assert.deepEqual(named('slot').map(label), ['Drewno, 1 240 000 szt.']);
});

test('a tap marks an item or takes its mark off; the bar names the marked, the last one first; a fourth one stays out, and the page says why', async () => {
  for (const name of ['Amulet sowy', 'Amulet kruka +5', 'Amulet wilka']) await press(tile(name));
  assert.deepEqual(pressed(), ['Amulet sowy', 'Amulet kruka +5', 'Amulet wilka']);
  assert.equal(sum(), 'Przedmioty: 3 z 3 · Towary: 0 z 5');
  assert.deepEqual(names(), ['Amulet wilka', 'Amulet kruka +5', 'Amulet sowy']);
  assert.deepEqual([plain(go()), go().disabled], ['Dodaj do oferty (3)', false]);
  // The pocket's tick, and the tiles there is no room for dim.
  assert.deepEqual(named('trade-pocket-chosen').filter((one) => !one.hidden).map((one) => [label(one.parentNode).split(':')[0], plain(one)]), [['Przedmioty', '3']]);
  assert.equal(named('chat-offer-full').length, 1);

  await press(tile('Amulet lisa'));
  assert.equal(page.toastBox.textContent, 'Jedna wiadomość pokaże najwyżej 3 przedmioty. Odznacz któryś, żeby dodać inny.');
  assert.equal(pressed().length, 3);
  await press(tile('Amulet kruka +5'));
  assert.deepEqual(names(), ['Amulet wilka', 'Amulet sowy']);
  assert.equal(named('chat-offer-full').length, 0);
  await press(tile('Amulet lisa'));
  assert.deepEqual(names(), ['Amulet lisa', 'Amulet wilka', 'Amulet sowy']);
});

test('a good opens its own card with how many pieces, all of them at first, by a step, on the slider or written; its tile and the bar say how many', async () => {
  await press(pocket('Materiały'));
  await press(tile('Materiał pospolity'));
  assert.equal(title(), 'Materiał pospolity');
  assert.deepEqual(sent.at(-1), ['GET', '/api/goods/card?kind=material&id=material%3Acommon', undefined]);
  assert.match(plain(named('thing-facts')[0]), /Opis rzeczy\./);
  const [field] = named('trade-number');
  assert.equal(plain(named('trade-field')[0]), 'Ile sztuk pokazaćz 412');
  assert.equal(field.value, '412');
  await press(buttonOf('−'));
  assert.equal(field.value, '411');
  // As it is written, and no more than there is.
  const write = (words) => {
    field.value = words;
    field.dispatchEvent({ type: 'input' });
  };
  const leave = () => field.dispatchEvent({ type: 'blur' });
  write('9999');
  assert.equal(field.value, '9999');
  leave();
  assert.equal(field.value, '412');
  // What is no number of pieces leaves the last one.
  for (const words of ['25', '', '0', '1.5']) write(words);
  leave();
  assert.equal(field.value, '25');
  write('200');
  await press(buttonOf('Zaznacz'));

  assert.equal(title(), 'Do oferty');
  assert.deepEqual(named('slot').map((one) => [plain(named('slot-level', one)[0]), one.getAttribute('aria-pressed')]), [['200', 'true'], ['60', 'false'], ['1', 'false']]);
  assert.deepEqual([names(), sum()], [['Materiał pospolity ×200'], 'Przedmioty: 0 z 3 · Towary: 1 z 5']);

  // Its tile opens the card again, at that number, to change it or to take the mark off.
  await press(tile('Materiał pospolity'));
  assert.equal(named('trade-number')[0].value, '200');
  await press(buttonOf('+'));
  await press(buttonOf('Zmień'));
  assert.deepEqual(names(), ['Materiał pospolity ×201']);
  await press(tile('Materiał pospolity'));
  await press(buttonOf('Odznacz'));
  assert.deepEqual([names(), pressed(), go().disabled], [[], [], true]);
  await press(tile('Materiał rzadki'));
  await press(buttonOf('Wróć do listy'));
  assert.deepEqual(pressed(), []);
});

const mark = async (kind, name) => {
  await press(pocket(kind));
  await press(tile(name));
  await press(buttonOf('Zaznacz'));
};

test('five kinds of goods from any pockets; the card of a sixth says there is no room, and items have places of their own', async () => {
  for (const [kind, name] of [['Materiały', 'Materiał pospolity'], ['Materiały', 'Materiał rzadki'], ['Zioła', 'Pokrzywa'], ['Zioła', 'Żywokost'], ['Mikstury', 'Mikstura leczenia']]) await mark(kind, name);
  assert.equal(sum(), 'Przedmioty: 0 z 3 · Towary: 5 z 5');
  await press(pocket('Zasoby obozu'));
  assert.equal(named('chat-offer-full').length, 1);
  await press(tile('Drewno'));
  assert.equal(plain(named('region-warning')[0]), 'Jedna wiadomość pokaże najwyżej 5 rodzajów towarów. Odznacz któryś, żeby dodać inny.');
  assert.equal(named('trade-number').length, 0);
  await press(buttonOf('Wróć do listy'));
  await press(pocket('Przedmioty'));
  assert.equal(named('chat-offer-full').length, 0);
  await press(tile('Amulet lisa'));
  assert.equal(sum(), 'Przedmioty: 1 z 3 · Towary: 5 z 5');
});

test('„Dodaj do oferty” puts it all over the line to write in, and the message goes with it', async () => {
  await mark('Zasoby obozu', 'Drewno');
  await mark('Materiały', 'Materiał rzadki');
  await press(pocket('Przedmioty'));
  await press(tile('Amulet lisa'));
  await press(tile('Amulet sowy'));
  assert.equal(plain(go()), 'Dodaj do oferty (4)');
  await press(go());
  assert.equal(dialog.open, false);
  assert.deepEqual(chips(), ['Amulet sowy', 'Amulet lisa', 'Materiał rzadki ×60', 'Drewno ×1 240 000']);

  const [line] = body.find((one) => one.tagName === 'TEXTAREA');
  line.value = 'Sprzedam';
  body.find((one) => one.tagName === 'FORM')[0].dispatchEvent({ type: 'submit', preventDefault() {} });
  await settled();
  assert.deepEqual(sent.find(([method, path]) => method === 'POST' && path === '/api/chat')[2], {
    channel: 'trade',
    text: 'Sprzedam',
    items: [1, 3],
    stacks: [
      { kind: 'material', id: 'material:rare', count: 60 },
      { kind: 'resource', id: 'wood', count: 1240000 },
    ],
  });
  assert.deepEqual(chips(), []);
});

test('opened again it has marked what the message shows, as much of it as the character still has; „Anuluj” leaves the message as it was, and with every mark off it clears it', async () => {
  await mark('Zioła', 'Pokrzywa');
  await mark('Materiały', 'Materiał rzadki');
  await press(pocket('Przedmioty'));
  await press(tile('Amulet lisa'));
  await press(tile('Amulet sowy'));
  await press(go());
  // An item gone and a part of the herb used up meanwhile.
  page.state.character = character({ bag: [item(3, 'Amulet lisa')], herbs: [{ id: 'nettle', name: 'Pokrzywa', count: 5 }] });
  await openWindow();
  assert.deepEqual(names(), ['Pokrzywa ×5', 'Materiał rzadki ×60', 'Amulet lisa']);
  assert.equal(plain(go()), 'Zmień ofertę (3)');
  await press(tile('Amulet lisa'));
  await press(buttonOf('Anuluj'));
  assert.equal(chips().length, 4);

  await openWindow();
  await press(tile('Amulet lisa'));
  for (const kind of ['Zioła', 'Materiały']) {
    await press(pocket(kind));
    await press(named('slot').find((one) => one.getAttribute('aria-pressed') === 'true'));
    await press(buttonOf('Odznacz'));
  }
  assert.deepEqual([names(), plain(go()), go().disabled], [[], 'Wyczyść ofertę', false]);
  await press(go());
  assert.deepEqual(chips(), []);
});

test('a name in the bar opens the thing’s whole card; however the card closes, the window comes back as it was, but not without the chat', async () => {
  await press(tile('Amulet kruka +5'));
  await mark('Zioła', 'Pokrzywa');
  await press(buttonOf('Amulet kruka +5'));
  assert.equal(title(), 'Amulet kruka +5');
  assert.match(plain(named('item-properties')[0]), /^Siła: \+5/);
  await closeBy(() => named('sheet-close')[0].click());
  assert.ok(dialog.open);
  assert.equal(title(), 'Do oferty');
  assert.deepEqual([names(), plain(named('bag-pocket-caption')[0])], [['Pokrzywa ×48', 'Amulet kruka +5'], 'Zioła']);
  await press(buttonOf('Amulet kruka +5'));
  await press(buttonOf('Odznacz'));
  assert.deepEqual(names(), ['Pokrzywa ×48']);

  // Closed itself, it stays closed; and a card goes with the chat, the window after it.
  await closeBy(() => named('sheet-close')[0].click());
  assert.equal(dialog.open, false);
  await openWindow();
  await press(tile('Pokrzywa'));
  assert.equal(title(), 'Pokrzywa');
  await closeBy(() => shown.unmount());
  assert.equal(dialog.open, false);
});

test('an empty bag says that what one wears cannot be shown', async () => {
  await press(buttonOf('Anuluj'));
  page.state.character = character({ bag: [], bagUsed: 0 });
  await openWindow();
  assert.equal(plain(named('muted')[0]), 'W plecaku nie ma przedmiotów. Założonych nie pokażesz.');
  assert.equal(go().disabled, true);
  await press(pocket('Zioła'));
  assert.equal(named('slot').length, 2);
});

test('on a computer the item under the mouse has its card beside it in the window itself, so that the window does not hide it', async () => {
  const { getItem } = globalThis.localStorage;
  globalThis.localStorage.getItem = (key) => (key === 'insight.layout' ? 'desktop' : getItem(key));
  try {
    for (const listener of heard.mouseover) listener({ target: tile('Amulet lisa') });
    const [tip] = named('item-tip');
    assert.deepEqual([tip.parentNode === dialog, tip.hidden, plain(named('item-title', tip)[0])], [true, false, 'Amulet lisa']);
  } finally {
    globalThis.localStorage.getItem = getItem;
  }
});
