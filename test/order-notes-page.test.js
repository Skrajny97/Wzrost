// The orders as notes on the Tablica zleceń (src/client/order-notes.js; the
// author, 25.12.2026: „Niech te zlecenia się też lepiej wyświetlają w sensie
// będą ładniej zwizualizowane” and „niech te zlecenia mają napisane ile
// procent żołędzia dają”), on just enough of a page
// (helpers/narrator-page.js): what each note says, what of the Skrzynia Konta
// counts for „Oddaj” and what the game asks before it takes it, the window
// with everything the unfolded card told before, the empty places, and the
// sołtys over his board. The names are the game's own people.

import assert from 'node:assert/strict';
import { afterEach, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const DAY = 86400000;
const HOUR = 3600000;

const good = (kind, key, label, have, count, more = {}) => ({ kind, key, label, have, count, ...more });
const materials = { forms: ['materiał rzadki', 'materiały rzadkie', 'materiałów rzadkich'] };
const base = { gold: 4476, reputation: 10, acorn: 5, systemPoints: 0, brotherhood: 'smiths', brotherhoodName: 'Bractwo Kowali', who: { id: 'dobrochna', name: 'Dobrochna' }, story: 'Sztolnię znowu zalało.' };
// An order as the server tells it (orderView): its first good on itself too.
const order = (id, goods, more = {}) => ({ id, ...base, ...goods[0], goods, ...more });

const now = Date.now();
const daily = () => order('daily', [good('part', 'scraps', 'Ścinki', 734, 110)], { gold: 34784, daily: true, who: { id: 'gniewko', name: 'Gniewko' }, story: 'Garbarnia i kuźnia biorą każdą ilość.' });
const weekly = () =>
  order('weekly', [good('dish', 'borscht', 'Barszcz czerwony', 24, 24), good('herb', 'arnica', 'Arnika', 31, 60), good('mineral', 'emerald', 'Szmaragd', 2, 6)], {
    weekly: true,
    gold: 186000,
    reputation: 50,
    acorn: 25,
    systemPoints: 5,
    brotherhood: 'merchants',
    brotherhoodName: 'Kompania Kupców',
    who: { id: 'sobieslawa', name: 'Sobiesława', master: true },
    story: 'Karawana wraca do miasta, a wozy stoją puste.',
  });
const quartz = () => order(1, [good('mineral', 'quartz', 'Kwarc', 9, 21)], { expiresAt: now + 6.5 * DAY });
const pair = () => order(2, [good('herb', 'nettle', 'Pokrzywa', 12, 40), good('crop', 'carrot', 'Marchew', 9, 14)], { gold: 13200, acorn: 10, reputation: 20, brotherhood: 'herbalists', brotherhoodName: 'Bractwo Zielarzy', who: { id: 'nawojka', name: 'Nawojka' }, expiresAt: now + 5 * HOUR });
const special = () => order(3, [good('fish', 'roach', 'Płotka', 60, 52)], { special: true, systemPoints: 1, brotherhood: 'hunters', brotherhoodName: 'Bractwo Łowców', who: { id: 'zegota', name: 'Żegota' }, expiresAt: now + 2 * DAY });

let board;
let wanted;
let chest;
let oak;
let dialog;
let state;
let mounted;
let screen;
const HEADMAN = { id: 'headman', name: 'Bogumił', title: 'sołtys', story: 'Prowadzi Rozstaje od trzydziestu zim.', greeting: 'Nowa twarz.', standing: { name: 'Obcy' }, relation: { points: 0, next: 50, line: null, now: [], then: null, grows: null }, cards: false };
const osada = () => ({ name: 'Osada', residentRelation: { points: '{points} / {next}', pointsTop: '{points} pkt' }, places: [{ id: 'board', name: 'Tablica zleceń', resident: 'headman' }], residents: [HEADMAN], brotherhoods: [{ id: 'smiths', name: 'Bractwo Kowali', short: 'Kowale', standing: { name: 'Obcy', next: null }, goods: ['part'] }, { id: 'merchants', name: 'Kompania Kupców', short: 'Kupcy', standing: { name: 'Obcy', next: null }, goods: [] }], oak, board, ...(wanted && { wanted }) });

const under = (node, name) => node.find((one) => one.classList.contains(name));
const notes = () => under(screen, 'order-note');
const said = (node, name) => under(node, name).map((one) => one.textContent);
const buttonOf = (node) => under(node, 'order-button')[0];
const isOff = (button) => button.getAttribute('disabled') !== null;
const posts = () => page.sent.filter((one) => one.method === 'POST');
const withWord = (node, word) => node.find((one) => one.tagName === 'BUTTON' && one.textContent === word)[0];

before(async () => {
  await page.ready;
  ({ state } = page);
  state.content = { ...state.content, resources: [], rarities: [], guildAsk: 'Poproś gildię' };
  globalThis.window.removeEventListener = () => {};
  // What the page asks the focus about as a sheet opens.
  globalThis.HTMLElement ??= globalThis.Node;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  globalThis.fetch = async (path, options = {}) => {
    page.sent.push({ method: options.method ?? 'GET', path: String(path), body: options.body ? JSON.parse(options.body) : null });
    const delivered = { gold: 4476, systemPoints: 0 };
    return new Response(JSON.stringify({ settlement: osada(), orderChest: chest, ...(options.method === 'POST' && { delivered }) }), { status: 200 });
  };
});
beforeEach(() => {
  page.sent.length = 0;
  dialog.replaceChildren();
  dialog.open = false;
  oak = undefined;
  wanted = undefined;
  chest = { daily: [120], weekly: [0, 0, 0], 1: [120], 2: [100, 0], 3: [0] };
  board = { daily: daily(), dailyDone: false, dailyEndsAt: now + 5 * HOUR, weekly: weekly(), weeklyDone: false, weeklyEndsAt: now + 2.5 * DAY, slots: [{ order: quartz() }, { order: pair() }, { order: special() }], reroll: { daily: 3, left: 3 } };
  state.character = { id: 1, name: 'Próbna', level: 60, classLevel: 40, gold: 1000, features: [], activity: null, bag: [], equipment: {}, guildTag: 'PRO' };
});
afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

async function open(params = {}) {
  mounted?.unmount();
  const { mountSettlement } = await import('../src/client/screens/settlement.js');
  screen = globalThis.document.createElement('main');
  mounted = mountSettlement(screen, { params: { place: 'board', ...params } });
  await settled();
}

describe('the notes on the board', () => {
  test('each says what it asks for, how much there is and what it gives; the day\'s first, the week\'s with its master', async () => {
    await open();
    const [day, week, one, two, third] = notes();
    assert.deepEqual([day, week, one].map((note) => ['day', 'week'].filter((look) => note.classList.contains(`order-note--${look}`)).join()), ['day', 'week', '']);
    assert.deepEqual([said(day, 'order-label'), said(day, 'order-name'), said(day, 'order-count')], [['Zlecenie dnia'], ['110\u00a0× Ścinki'], ['Masz 734']]);
    assert.match(day.textContent, /„Garbarnia i kuźnia biorą każdą ilość.”/);
    assert.match(under(day, 'order-pay')[0].textContent, /34\s784\+5%/);
    assert.deepEqual([said(week, 'order-label'), said(week, 'order-term'), said(week, 'order-who')], [['Zlecenie tygodnia'], ['jeszcze 2 dni'], ['Sobiesława, Kupcy']]);
    assert.deepEqual(said(week, 'order-name'), ['24\u00a0× Barszcz czerwony', '60\u00a0× Arnika', '6\u00a0× Szmaragd']);
    assert.deepEqual(said(week, 'order-count'), ['24 /\u00a024', '31 /\u00a060', '2 /\u00a06']);
    assert.match(under(week, 'order-pay')[0].textContent, /186\s000\+25%\+5 PS/);
    // Two goods stand without who asks, and both have their bar and count.
    const people = (note) => under(note, 'order-pics')[0].children.filter((node) => node.tagName === 'IMG').map((node) => node.getAttribute('src'));
    assert.deepEqual([people(one), people(two)], [['/art/orders/folk-dobrochna.png'], []]);
    assert.deepEqual(said(two, 'order-name'), ['40\u00a0× Pokrzywa', '14\u00a0× Marchew']);
    // A special order says so and gives a Punkt Systemu.
    assert.deepEqual([said(third, 'order-label'), said(third, 'order-points'), said(third, 'order-share')], [['Specjalne'], ['+1 PS'], ['+5%']]);
    // Only the orders in the slots have the die.
    assert.deepEqual(notes().map((note) => under(note, 'order-die').length), [0, 0, 1, 1, 1]);
    assert.deepEqual(said(screen, 'board-rerolls'), ['Przelosowania dziś: 3 z 3']);
  });

  test('the Skrzynia Konta makes up what is missing: „9 + 12 / 21” and „Oddaj” on; not enough even with it, „Oddaj” off', async () => {
    await open();
    const [day, week, one, two, third] = notes();
    assert.deepEqual(said(one, 'order-count'), ['9 + 12 /\u00a021']);
    assert.deepEqual([under(one, 'order-mark--chest').length, under(one, 'order-fill-chest').length], [1, 1]);
    assert.deepEqual(said(two, 'order-count'), ['12 + 28 /\u00a040', '9 /\u00a014']);
    assert.deepEqual([day, week, one, two, third].map((note) => isOff(buttonOf(note))), [false, true, false, true, false]);
    // Enough of its own: the chest is not spoken of.
    assert.deepEqual([said(third, 'order-count'), under(third, 'order-mark--whole').length], [['60 /\u00a052'], 1]);
    // The dot on the tab counts the character's own goods, of every good.
    const { orderReady } = await import('../src/client/order-notes.js');
    assert.deepEqual([daily(), weekly(), quartz(), special(), null].map(orderReady), [true, false, false, true, false]);
  });

  test('empty places: when the next order comes, the day\'s and the week\'s done, and the fourth place only till the oak opens it', async () => {
    board = { ...board, daily: null, dailyDone: true, weekly: null, weeklyDone: true, slots: [{ readyAt: now + 5 * HOUR }, { order: pair() }, { order: special() }] };
    await open();
    const [day, week, slot, fourth] = said(screen, 'order-place');
    assert.match(day, /^Zlecenie dnia oddane. Następne za \d:\d\d:\d\d$/);
    assert.equal(week, 'Zlecenie tygodnia oddane. Następne w poniedziałek.');
    assert.match(slot, /^Nowe zlecenie za \d:\d\d:\d\d$/);
    assert.equal(fourth, 'Czwarte zlecenie odblokujesz na Dębie Bractw');
    // With the oak's privileges: four slots and a second of the week.
    board = { ...board, slots: [...board.slots, { order: order(4, [good('part', 'straps', 'Paski', 81, 20)], { extra: true }) }], weeklyMore: { ...weekly(), id: 'weekly-more', extra: true, systemPoints: 0 } };
    await open();
    assert.equal(said(screen, 'order-place').some((text) => text.startsWith('Czwarte')), false);
    assert.deepEqual(said(notes()[0], 'order-label'), ['Zlecenie tygodnia', 'Dodatkowe']);
    assert.deepEqual(said(notes().at(-1), 'order-label'), ['Dodatkowe']);
  });

  test('below the oak\'s level no order speaks of an acorn: who asks stands in its corner, and the fourth place says from which level', async () => {
    const bare = (one) => ({ ...one, acorn: null });
    board = { ...board, daily: bare(board.daily), weekly: bare(board.weekly), slots: board.slots.map((slot) => ({ order: bare(slot.order) })) };
    await open();
    assert.equal(under(screen, 'order-share').length, 0);
    assert.deepEqual(said(screen, 'order-asker'), ['Dobrochna', 'Nawojka', 'Żegota']);
    under(notes()[2], 'order-open')[0].click();
    assert.ok(!dialog.textContent.includes('żołędzia') && !under(notes()[2], 'order-open')[0].getAttribute('aria-label').includes('żołędzia'));
    assert.deepEqual(said(screen, 'order-place'), ['Czwarte zlecenie odblokujesz na Dębie Bractw']);
    oak = { opensAt: 100 };
    await open();
    assert.deepEqual(said(screen, 'order-place'), ['Czwarte zlecenie odblokujesz na Dębie Bractw, od 100. poziomu']);
  });

  test('the sołtys stands over his board, his cards under it where the address leads to them; the Bractwa have no card there', async () => {
    const inOrder = (...names) => {
      const found = screen.find((node) => names.some((name) => node.classList.contains(name)));
      return found.map((node) => names.find((name) => node.classList.contains(name)));
    };
    await open();
    assert.deepEqual(inOrder('orders-board', 'settlement-resident'), ['settlement-resident', 'orders-board']);
    assert.equal(under(screen, 'settlement-brotherhoods').length, 0);
    HEADMAN.cards = true;
    try {
      await open({ tab: 'cards' });
      assert.deepEqual(inOrder('orders-board', 'settlement-resident', 'resident-cards-holder'), ['settlement-resident', 'orders-board', 'resident-cards-holder']);
    } finally {
      HEADMAN.cards = false;
    }
  });

  // The author, 27.12.2026 (3725): „na górze jest Bogumił i możliwość
  // podarunków itp. pod nim 2 kafelki […] - Zlecenia i Poszukiwani”.
  test('with wanted posters two squares stand under the sołtys, and each opens a page of its own', async () => {
    wanted = { texts: { title: 'Poszukiwani', intro: 'Listy gończe.', footer: 'Nagroda u sołtysa.' }, posters: [], earlier: null };
    const doors = () => screen.find((node) => /^board-door-/.test(node.getAttribute?.('data-guide') ?? '')).map((node) => node.getAttribute('data-guide'));
    await open();
    assert.deepEqual([under(screen, 'settlement-resident').length, doors(), notes().length, under(screen, 'wanted-card').length], [1, ['board-door-orders', 'board-door-wanted'], 0, 0]);
    await open({ tab: 'orders' });
    assert.deepEqual([under(screen, 'settlement-resident').length, doors(), notes().length, under(screen, 'wanted-card').length], [0, [], 5, 0]);
    await open({ tab: 'wanted' });
    assert.deepEqual([under(screen, 'settlement-resident').length, doors(), notes().length, under(screen, 'wanted-card').length], [0, [], 0, 1]);
  });
});

describe('„Oddaj”', () => {
  test('with goods of its own the order goes at once', async () => {
    await open();
    buttonOf(notes()[0]).click();
    await settled();
    assert.deepEqual(posts(), [{ method: 'POST', path: '/api/settlement/deliver', body: { orderId: 'daily' } }]);
    assert.equal(dialog.open, false);
    assert.match(page.toastBox.textContent, /^Zlecenie oddane: \+4476 złota\.$/);
  });

  test('what comes from the Skrzynia Konta is asked about first: of one good its count, of several what goes of each', async () => {
    chest[2] = [100, 30];
    await open();
    buttonOf(notes()[2]).click();
    assert.match(dialog.textContent, /Wziąć ze Skrzyni Konta\?Brakuje Ci 12 szt\. Weźmiesz je ze Skrzyni Konta i od razu oddasz zlecenie\./);
    withWord(dialog, 'Anuluj').click();
    await settled();
    assert.deepEqual(posts(), []);
    buttonOf(notes()[3]).click();
    assert.match(dialog.textContent, /Brakujące sztuki weźmiesz ze Skrzyni Konta i od razu oddasz zlecenie\./);
    assert.deepEqual(dialog.find((node) => node.tagName === 'LI').map((node) => node.textContent), ['28 × Pokrzywa', '5 × Marchew']);
    withWord(dialog, 'Weź i oddaj').click();
    await settled();
    assert.deepEqual(posts().map(({ body }) => body), [{ orderId: 2, fromChest: true }]);
  });
});

describe('the window of a note', () => {
  const openNote = async (index) => {
    await open();
    under(notes()[index], 'order-open')[0].click();
    return dialog.textContent.replace(/\u00a0/g, ' ');
  };

  test('says who asks and why, what there is here and in the Skrzynia Konta, what the order gives and till when it hangs', async () => {
    const words = await openNote(2);
    for (const part of ['Dobrochna, Bractwo Kowali', '„Sztolnię znowu zalało.”', '21 × Kwarc', 'Masz 9 z 21', 'W Skrzyni Konta: 120', '4476 złota', '5% żołędzia na Dębie Bractw', 'Termin: jeszcze 6 dni']) assert.ok(words.includes(part), `${part}: ${words}`);
    // The relations are with the residents, so no reputation with a Bractwo.
    assert.ok(!words.includes('reputacj'), words);
    // The order can be handed over from here too, and the window closes.
    dialog.close();
    const [, , one] = notes();
    under(one, 'order-open')[0].click();
    buttonOf(dialog).click();
    withWord(dialog, 'Weź i oddaj').click();
    await settled();
    assert.deepEqual([posts().length, dialog.open], [1, false]);
  });

  test('„Poproś gildię” for each good still missing with the chest\'s, none for one there is enough of', async () => {
    chest.weekly = [0, 20, 0];
    const words = await openNote(1);
    const rows = under(dialog, 'order-good').map((row) => [under(row, 'order-name')[0].textContent, under(row, 'guild-ask').length]);
    assert.deepEqual(rows, [['24\u00a0× Barszcz czerwony', 0], ['60\u00a0× Arnika', 1], ['6\u00a0× Szmaragd', 1]]);
    assert.ok(words.includes('Zlecenie tygodnia') && words.includes('Termin: jeszcze 2 dni') && words.includes('5 Punktów Systemu'), words);
    assert.equal(under(dialog, 'order-button').length, 0);
    // Out of a guild there is nobody to ask.
    state.character.guildTag = null;
    await openNote(1);
    assert.equal(under(dialog, 'guild-ask').length, 0);
  });

  // The oak's Zlecenia po Twojemu (a player, 26.12.2026: „opcja kliknięcia w
  // materiał do oddania i wyboru innego, np z 2 czy 3 propozycji”; 3644).
  test('„Zmień towar”: what else the order may ask for, each with its gold, and the one chosen takes its place', async () => {
    const other = (id, ...goods) => order(id, goods, { gold: 4000 + goods[0].count });
    board.slots[0].order.swaps = [other('1/herb:nettle:30', good('herb', 'nettle', 'Pokrzywa', 40, 30)), other('1/fish:roach:12', good('fish', 'roach', 'Płotka', 2, 12)), other('1/dish:borscht:8', good('dish', 'borscht', 'Barszcz czerwony', 0, 8))];
    chest['1/fish:roach:12'] = [50];
    await open();
    // Only on the notes of the orders that may be exchanged.
    assert.deepEqual(notes().map((note) => under(note, 'order-swap').length), [0, 0, 1, 0, 0]);
    under(notes()[2], 'order-swap')[0].click();
    assert.ok(dialog.open && dialog.textContent.includes('Co chcesz oddać?') && dialog.textContent.includes('W każdym zleceniu zmienisz towar raz.'));
    const offers = under(dialog, 'order-offer');
    assert.deepEqual(offers.map((one) => said(one, 'order-name')), [['21\u00a0× Kwarc'], ['30\u00a0× Pokrzywa'], ['12\u00a0× Płotka'], ['8\u00a0× Barszcz czerwony']]);
    // The first is the order as it is, with nothing to choose.
    assert.deepEqual(offers.map((one) => under(one, 'order-button').length), [0, 1, 1, 1]);
    assert.match(offers[2].textContent, /4\s?012/);
    under(offers[2], 'order-button')[0].click();
    await settled();
    assert.deepEqual(posts().map(({ path, body }) => [path, body]), [['/api/settlement/swap', { orderId: 1, choice: '1/fish:roach:12' }]]);
    assert.equal(dialog.open, false);
  });

  test('what goes of any materials, and which items of the Warsztat and of the jeweler count', async () => {
    board.slots[0].order = order(5, [good('material', 'any:rare', 'Materiał rzadki', 19, 16, { ...materials, takes: [{ name: 'Materiał rzadki', count: 16 }] })], { extra: true });
    board.slots[1].order = order(6, [good('craft', 'sword', 'Miecz z Warsztatu, od poz. 60', 0, 1), good('jewel', 'amulet', 'Amulet od jubilera, od poz. 60', 0, 2)]);
    const words = await openNote(2);
    assert.deepEqual(said(notes()[2], 'order-name'), ['16 materiałów rzadkich']);
    assert.ok(words.includes('Oddasz: 16 × Materiał rzadki.') && words.includes('Dodatkowe zlecenie nie daje Punktów Systemu.'), words);
    const items = await openNote(3);
    assert.ok(items.includes('Wyroby z Warsztatu oddajesz z plecaka, najpierw najsłabsze.') && items.includes('Biżuterię od jubilera oddajesz z plecaka, najpierw najsłabszą.'), items);
  });
});
