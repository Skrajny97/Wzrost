// Applying to a Gildia on the page (src/client/guild-apply.js; 3243, 3244 A), on
// just enough of a page (helpers/narrator-page.js): outside a guild one's own
// applications and the guilds that take people; a guild's card with "Zgłoś się",
// or why not in its place; who waits, for the leader and the deputies, with the
// words to report; whom the guild takes; and answers that come once the player
// has gone elsewhere, which draw nothing. The server's side:
// guild-applications.test.js.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const DAY = 86400000;
let apply;
let guildScreen;
let dialog;
let container;
let sent;
let answers;
let hash;

const RULES = { atOnce: 3, days: 7, wordLength: 120, quietDays: 7 };
const GUILD = { id: 5, name: 'Stary Dąb', tag: 'DĄB', members: 30, size: 34, from: 50, open: true, leader: 'Jarogniew', fame: 18420, place: 1 };
const CARD = (state, more = {}) => ({ guild: { ...GUILD, ...more.guild }, state, word: 'open', level: 60, rules: RULES, ...more, ...(more.guild && { guild: { ...GUILD, ...more.guild } }) });
const LIST = (guilds, total = guilds.length) => ({ guilds, total, offset: 0 });
const some = (id, name, extra = {}) => ({ id, name, tag: `T${id}`, members: 29, size: 30, from: 1, ...extra });
const applicant = (id, name, extra = {}) => ({ id, name, classId: 'warrior', className: 'Kapłan', level: 146, classLevel: 151, appearance: 'female', online: false, lastSeen: Date.now() - 2 * DAY, at: Date.now() - 3 * 3600000, own: false, ...extra });

const plain = (text) => text.replace(/\s+/g, ' ').trim();
const all = (node, match) => node.find(match);
const button = (node, name) => all(node, (one) => one.tagName === 'BUTTON').find((one) => (typeof name === 'string' ? plain(one.textContent) === name : name.test(plain(one.textContent))));
const by = (node, attribute, value) => all(node, (one) => one.getAttribute(attribute) === value)[0];
const says = (node, text) => plain(node.textContent).includes(text);
const rows = (node) => all(node, (one) => one.classList.contains('mk-row')).map((one) => plain(one.textContent));
const disabled = (one) => one.disabled === true || (one.disabled === undefined && one.getAttribute('disabled') !== null);
// The crests in `node` by their places in the lists of signs and colours (crest.js).
const crests = (node) => all(node, (one) => one.classList.contains('crest')).map((one) => ['--sign', '--colour'].map((name) => Number(one.style.getPropertyValue(name))));
const posts = () => sent.filter((one) => one.body).map(({ path, body }) => [path, body]);

before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  page.state.content = { ...page.state.content, guildBoard: {}, guildPlace: null, guildCrest: content.guilds.crest };
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ path: String(path), body });
    const found = Object.entries(answers).find(([start]) => String(path).startsWith(start));
    const answer = await (typeof found?.[1] === 'function' ? found[1](body, String(path)) : (found?.[1] ?? {}));
    return new Response(JSON.stringify(answer), { status: answer.error ? (answer.status ?? 409) : 200 });
  };
  apply = await import('../src/client/guild-apply.js');
  guildScreen = await import('../src/client/screens/guild.js');
});

beforeEach(() => {
  sent = [];
  answers = {};
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  hash = '#/gildia';
  globalThis.location.hash = hash;
  page.state.character = { id: 7, name: 'Druh', classId: 'warrior', level: 60, classLevel: 60, gold: 5000, bag: [], equipment: {}, stats: [], guildTag: null, features: ['community'] };
  container = globalThis.document.createElement('div');
});

describe('outside a guild', () => {
  test('the applications waiting, the refused ones with when to ask again, and the guilds that take people', async () => {
    answers['/api/guild/recruiting'] = LIST([some(1, 'Wilcza Wataha', { crest: 'wolf-red' }), some(2, 'Kruki', { members: 22, from: 50 })], 9);
    const card = apply.recruitingCard(() => {});
    card.draw({ atOnce: 3, own: [{ guildId: 5, name: 'Stary Dąb', tag: 'DĄB', until: Date.now() + 7 * DAY }, { guildId: 6, name: 'Żar', tag: 'ŻAR', again: Date.now() + 5 * 3600000 }] });
    await settled();
    assert.ok(says(card.element, 'Twoje zgłoszenia1 z 3'));
    assert.deepEqual(rows(card.element), ['Stary Dąb [DĄB]czeka na odpowiedź, jeszcze 7 dni', 'Żar [ŻAR]nie tym razem · znów możesz za 5 h', 'Wilcza Wataha [T1]1 wolne miejsce · każdy poziom', 'Kruki [T2]8 wolnych miejsc · od 50. poz.']);
    // Each with its crest, the blue one with the stag for a guild that has not chosen.
    assert.deepEqual(crests(card.element), [[0, 0], [0, 0], [3, 1], [0, 0]]);
    // More of them, under those already there.
    answers['/api/guild/recruiting'] = LIST([some(2, 'Kruki'), some(3, 'Zorza')], 9);
    button(card.element, 'Pokaż kolejne (7)').click();
    await settled();
    assert.equal(sent.at(-1).path, '/api/guild/recruiting?offset=2');
    assert.deepEqual(all(card.element, (one) => one.tagName === 'STRONG').map((one) => one.textContent), ['Stary Dąb [DĄB]', 'Żar [ŻAR]', 'Wilcza Wataha [T1]', 'Kruki [T2]', 'Zorza [T3]']);
  });

  test('taken back with a tap; none to apply to, and a list that would not load', async () => {
    let shown = null;
    answers['/api/guild/recruiting'] = LIST([]);
    answers['/api/guild/withdraw'] = { text: 'Zgłoszenie wycofane.', applications: { atOnce: 3, own: [] } };
    const card = apply.recruitingCard((answer) => (shown = answer));
    card.draw({ atOnce: 3, own: [{ guildId: 5, name: 'Stary Dąb', tag: 'DĄB', until: Date.now() + DAY / 2 }] });
    await settled();
    assert.ok(says(card.element, 'Żadna gildia nie szuka teraz nikogo na Twoim poziomie.') && says(card.element, 'jeszcze 12 h'));
    button(card.element, 'Wycofaj').click();
    await settled();
    assert.deepEqual([posts(), shown.applications.own, page.toastBox.textContent], [[['/api/guild/withdraw', { guildId: 5 }]], [], 'Zgłoszenie wycofane.']);
    answers['/api/guild/recruiting'] = { error: { code: 'internal', message: 'Wystąpił błąd serwera.' }, status: 500 };
    const other = apply.recruitingCard(() => {});
    other.draw({ atOnce: 3, own: [] });
    await settled();
    assert.ok(says(other.element, 'Wystąpił błąd serwera.') && !says(other.element, 'Twoje zgłoszenia'));
  });

  test("the Gildia's page: invitations first, then these, then founding one's own, folded", async () => {
    answers['/api/guild/recruiting'] = LIST([some(1, 'Wilcza Wataha')]);
    answers['/api/guild'] = { guild: null, invites: [{ guildId: 9, name: 'Zorza', tag: 'ZOR', invitedBy: 'Mira', members: 3, size: 30, at: 0 }], applications: { atOnce: 3, own: [] }, rules: { foundLevel: 30, foundGold: 1000, size: 30, name: { min: 3, max: 24 }, tag: { min: 2, max: 4 } } };
    const mounted = guildScreen.mountGuildPage(container, {});
    await settled();
    await settled();
    const words = plain(container.textContent);
    const order = ['Zorza [ZOR]: zaprasza Mira', 'Szukają ludzi', 'Wilcza Wataha', 'Załóż gildię'].map((text) => words.indexOf(text));
    assert.ok(order.every((at, index) => at >= 0 && (index === 0 || at > order[index - 1])), JSON.stringify(order));
    const fold = all(container, (one) => one.tagName === 'DETAILS').at(-1);
    assert.ok(says(fold, 'Do gildii dołączysz na zaproszenie liderów, zgłaszając się do niej, lub możesz założyć ją sam.') && !fold.open);
    mounted.unmount();
  });
});

describe("a guild's card", () => {
  test('who leads it, how many it has, and "Zgłoś się" with a few words', async () => {
    let after = null;
    answers['/api/guild/card'] = CARD('open', { guild: { crest: 'oak-green' } });
    answers['/api/guild/apply'] = { text: 'Zgłoszenie wysłane do gildii Stary Dąb.' };
    await apply.openGuildCard(5, { after: (answer) => (after = answer) });
    assert.equal(sent[0].path, '/api/guild/card?id=5');
    assert.deepEqual([crests(dialog), all(dialog, (one) => one.classList.contains('crest--big')).length], [[[7, 2]], 1]);
    for (const words of ['Stary Dąb [DĄB]', '1. miejsce w Sławie tygodnia · lider: Jarogniew', '30 / 34', '18 420', 'od 50. poz.', '0 / 120', 'Zgłoszenie czeka 7 dni, a naraz możesz mieć 3.']) assert.ok(says(dialog, words), words);
    const input = by(dialog, 'id', 'apply-word');
    input.value = 'Gram wieczorem';
    input.dispatchEvent(new Event('input'));
    assert.ok(says(dialog, '14 / 120'));
    button(dialog, 'Zgłoś się').click();
    await settled();
    assert.deepEqual([posts(), dialog.open, page.toastBox.textContent, after.text], [[['/api/guild/apply', { guildId: 5, word: 'Gram wieczorem' }]], false, 'Zgłoszenie wysłane do gildii Stary Dąb.', 'Zgłoszenie wysłane do gildii Stary Dąb.']);
  });

  test('why not, in place of the button', async () => {
    const later = Date.now() + 3 * DAY;
    for (const [state, words, more = {}] of [
      ['waiting', 'Twoje zgłoszenie czeka na odpowiedź, jeszcze 3 dni.', { until: later }],
      ['refused', 'Ta gildia odmówiła. Znów możesz się zgłosić za 3 dni.', { again: later }],
      ['closed', 'Ta gildia nie przyjmuje teraz zgłoszeń. Wejdziesz do niej tylko na zaproszenie.', { guild: { open: false } }],
      ['full', 'Gildia jest pełna. Zajrzyj, gdy zwolni się miejsce.', { guild: { members: 34 } }],
      ['level', 'Ta gildia przyjmuje od 100. poziomu postaci. Twój poziom: 60.', { guild: { from: 100 } }],
      ['asleep', 'Nikt z prowadzących tę gildię nie grał od 7 dni, więc nikt by nie odpowiedział.'],
      ['hidden', 'Ta gildia nie przyjmuje teraz Twoich zgłoszeń.'],
      ['crowded', 'Ta gildia ma teraz dużo zgłoszeń.'],
      ['limit', 'Masz już 3 zgłoszenia. Wycofaj któreś, żeby zgłosić się tutaj.'],
      ['own', 'Tę gildię prowadzą tylko Twoje postacie'],
      ['member', 'To Twoja gildia.'],
      ['elsewhere', 'Żeby się zgłosić, opuść najpierw swoją gildię.'],
      ['invited', 'Ta gildia zaprosiła Cię do siebie.'],
    ]) {
      answers['/api/guild/card'] = CARD(state, more);
      await apply.openGuildCard(5);
      assert.ok(says(dialog, words), state);
      assert.equal(button(dialog, 'Zgłoś się'), undefined, state);
      assert.deepEqual([Boolean(button(dialog, 'Wycofaj zgłoszenie')), Boolean(button(dialog, 'Dołącz'))], [state === 'waiting', state === 'invited'], state);
    }
    button(dialog, 'Dołącz').click();
    await settled();
    assert.deepEqual(posts(), [['/api/guild/accept', { guildId: 5 }]]);
  });

  test('no words from the silenced, nor before the rules of the chat', async () => {
    for (const [word, words] of [['muted', 'Masz wyciszony czat, więc zgłosisz się bez słów od siebie.'], ['rules', 'Kilka słów od siebie dopiszesz, gdy zaakceptujesz zasady w Czacie.']]) {
      answers['/api/guild/card'] = CARD('open', { word });
      await apply.openGuildCard(5);
      assert.ok(says(dialog, words) && !by(dialog, 'id', 'apply-word') && button(dialog, 'Zgłoś się'));
    }
  });

  test('something changed since the card was asked for: said, and the card as it is now', async () => {
    answers['/api/guild/card'] = CARD('open');
    await apply.openGuildCard(5);
    answers['/api/guild/apply'] = { error: { code: 'full', message: 'Gildia jest pełna: 34 postaci.' } };
    answers['/api/guild/card'] = CARD('full');
    button(dialog, 'Zgłoś się').click();
    await settled();
    await settled();
    assert.deepEqual([page.toastBox.textContent, says(dialog, 'Zajrzyj, gdy zwolni się miejsce.')], ['Gildia jest pełna: 34 postaci.', true]);
  });

  test('an answer that comes once the player has gone elsewhere draws nothing', async () => {
    let let_;
    answers['/api/guild/card'] = () => new Promise((resolve) => (let_ = () => resolve(CARD('open'))));
    const opening = apply.openGuildCard(5);
    await settled();
    globalThis.location.hash = '#/walka';
    let_();
    await opening;
    assert.equal(dialog.open, false);
    // The page's own list too, once it is left.
    let answer;
    answers['/api/guild/recruiting'] = () => new Promise((resolve) => (answer = () => resolve(LIST([some(1, 'Wilcza Wataha')]))));
    const card = apply.recruitingCard(() => {});
    card.draw({ atOnce: 3, own: [] });
    await settled();
    card.unmount();
    answer();
    await settled();
    assert.ok(!says(card.element, 'Wilcza Wataha'));
    // Sent, and left before the answer: the words are said, the other page stays.
    globalThis.location.hash = '#/gildia';
    let drawn = 0;
    answers['/api/guild/card'] = CARD('open');
    await apply.openGuildCard(5, { after: () => (drawn += 1) });
    answers['/api/guild/apply'] = () => new Promise((resolve) => (let_ = () => resolve({ text: 'Zgłoszenie wysłane do gildii Stary Dąb.' })));
    button(dialog, 'Zgłoś się').click();
    await settled();
    globalThis.location.hash = '#/walka';
    let_();
    await settled();
    assert.deepEqual([drawn, page.toastBox.textContent], [0, 'Zgłoszenie wysłane do gildii Stary Dąb.']);
  });
});

describe('for the leader and the deputies', () => {
  const guild = (applications, members = 28) => ({ members: Array.from({ length: members }, () => ({})), size: 30, applications: { open: true, from: 50, levelMost: 999, waiting: [], ...applications } });
  const mount = (one, more = {}) => {
    const acts = [];
    let reloads = 0;
    const card = apply.waitingCard(one, { act: async (path, body) => (more.fail ? Promise.reject(Object.assign(new Error('To zgłoszenie już rozpatrzono albo gracz je wycofał.'), { status: 409 })) : acts.push([path, body])), reload: async () => (reloads += 1) });
    return { card, acts, reloads: () => reloads };
  };

  test('who waits: the form and levels, when last in the game, when applied, the words; "Przyjmij" and "Odrzuć"', async () => {
    const { card, acts } = mount(guild({ waiting: [applicant(11, 'Mira', { word: 'Gram codziennie.', messageId: 90 }), applicant(12, 'Radogost', { online: true, power: 2442 })] }));
    assert.deepEqual(rows(card), ['Mirapoz. 146 · Kapłan, poz. klasy 151w grze 2 dni temu · zgłoszenie 3 godz. temu', 'Radogostpoz. 146 · Kapłan, poz. klasy 151w grze · zgłoszenie 3 godz. temu']);
    assert.ok(says(card, 'Zgłoszenia do gildii2') && says(card, '„Gram codziennie.”') && says(card, 'Kto może się zgłosićod 50. poziomu'));
    by(card, 'aria-label', 'Mira: przyjmij').click();
    by(card, 'aria-label', 'Radogost: odrzuć').click();
    await settled();
    assert.deepEqual(acts, [['/api/guild/applications/accept', { characterId: 11 }], ['/api/guild/applications/refuse', { characterId: 12 }]]);
    // Moc in the tryb uproszczony alone.
    page.state.character.simpleMode = true;
    assert.ok(says(mount(guild({ waiting: [applicant(12, 'Radogost', { power: 2442 })] })).card, 'Moc 2442'));
  });

  test('answered by another first: said, and the list anew', async () => {
    const { card, reloads } = mount(guild({ waiting: [applicant(11, 'Mira')] }), { fail: true });
    by(card, 'aria-label', 'Mira: przyjmij').click();
    await settled();
    assert.deepEqual([page.toastBox.textContent, reloads()], ['To zgłoszenie już rozpatrzono albo gracz je wycofał.', 1]);
  });

  test("no one to accept in a full guild, nor one's own character; nobody waiting, and a guild that takes none", () => {
    const full = mount(guild({ waiting: [applicant(11, 'Mira')] }, 30)).card;
    assert.ok(says(full, 'Gildia jest pełna. Przyjmiesz kogoś, gdy zwolni się miejsce.') && disabled(by(full, 'aria-label', 'Mira: przyjmij')) && !disabled(by(full, 'aria-label', 'Mira: odrzuć')));
    const own = mount(guild({ waiting: [applicant(11, 'Mira', { own: true })] })).card;
    assert.ok(says(own, 'przyjmie ją ktoś inny') && disabled(by(own, 'aria-label', 'Mira: przyjmij')));
    assert.ok(says(mount(guild({ from: 1 })).card, 'Nikt teraz nie czeka.Kto może się zgłosićkażdy'));
    assert.ok(says(mount(guild({ open: false })).card, 'Gildia nie przyjmuje teraz zgłoszeń.Kto może się zgłosićnikt'));
  });

  test('the words reported to the moderation as in the chat, or no more from their writer', async () => {
    const { card, reloads } = mount(guild({ waiting: [applicant(11, 'Mira', { word: 'Coś paskudnego', messageId: 90 })] }));
    answers['/api/chat/report'] = { text: 'Zgłoszono. Moderacja sprawdzi tę wiadomość.' };
    button(card, 'Zgłoś słowa').click();
    assert.ok(says(dialog, '„Coś paskudnego”'));
    button(dialog, 'Zgłoś moderacji').click();
    await settled();
    assert.deepEqual([posts(), page.toastBox.textContent, dialog.open], [[['/api/chat/report', { messageId: 90 }]], 'Zgłoszono. Moderacja sprawdzi tę wiadomość.', false]);
    answers['/api/chat/block'] = { blocked: [] };
    button(card, 'Zgłoś słowa').click();
    button(dialog, 'Ukryj wiadomości tej postaci').click();
    await settled();
    assert.deepEqual([posts().at(-1), reloads()], [['/api/chat/block', { messageId: 90 }], 1]);
  });

  test('whom the guild takes: on or off, and from which level', async () => {
    const { card, acts } = mount(guild({}));
    by(card, 'data-apply', 'settings').click();
    assert.equal(by(dialog, 'id', 'apply-from').value, '50');
    by(dialog, 'data-level', '100').click();
    assert.equal(by(dialog, 'id', 'apply-from').value, '100');
    button(dialog, 'Zapisz').click();
    await settled();
    by(card, 'data-apply', 'settings').click();
    button(dialog, 'Włączone').click();
    assert.ok(says(dialog, 'Do gildii wejdzie się tylko na zaproszenie.') && !by(dialog, 'id', 'apply-from'));
    button(dialog, 'Zapisz').click();
    await settled();
    assert.deepEqual(acts, [['/api/guild/applications/settings', { open: true, from: 100 }], ['/api/guild/applications/settings', { open: false, from: 50 }]]);
  });
});
