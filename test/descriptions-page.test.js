// What a guild and a character say of themselves, on the page (two players'
// ideas of 26.12.2026; src/client/descriptions.js): the guild's words under its
// crest in place of the board's lead, for its leader and deputies with the way to
// write them, and on its card with the report; a character's under its title,
// written on one's own card and reported from another's; the window they are
// written in, the chat's rules on the way, "Pokaż całość" and the translation.
// On just enough of a page (helpers/narrator-page.js); the server's side:
// descriptions.test.js.

import assert from 'node:assert/strict';
import { before, beforeEach, describe, test } from 'node:test';

import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const GUILD = { name: 'Gontyna', tag: 'GT', crest: 'oak-green', canCrest: false, renaming: null, description: null };
const CARD = { guild: { id: 5, name: 'Gontyna', tag: 'GT', crest: 'oak-green', members: 12, size: 30, from: 1, open: true, leader: 'Jarogniew', fame: 0, place: null, description: null }, state: 'closed', level: 60, rules: { atOnce: 3, days: 7, wordLength: 120, quietDays: 7 } };
const PROFILE = { id: 9, name: 'Bogna', title: 'Stara Gwardia', classId: 'warrior', className: 'Wojownik', appearance: 'female', level: 135, classLevel: 140, guild: null, heroes: [], relation: null, equipment: [], skills: [], description: null, canDescribe: false };
let board;
let openGuildCard;
let openProfile;
let dialog;
let sent;
let answers;

const plain = (text) => text.replace(/\s+/g, ' ').trim();
const within = (node, name) => node.find((one) => one.classList.contains(name));
const words = (node) => within(node, 'description-text').map((one) => one.textContent);
const button = (node, text) => node.find((one) => one.tagName === 'BUTTON' && plain(one.textContent) === text)[0];
const buttons = (node) => node.find((one) => one.tagName === 'BUTTON' && !one.hidden).map((one) => plain(one.textContent)).filter(Boolean);
const tap = async (node) => {
  node.click();
  for (let i = 0; i < 3; i += 1) await settled();
};
const field = () => dialog.find((one) => one.tagName === 'TEXTAREA')[0];
const posts = () => sent.filter((one) => one.body).map(({ path, body }) => [path, body]);

before(async () => {
  await page.ready;
  dialog = globalThis.document.createElement('dialog');
  globalThis.document.body.append(dialog);
  page.places.set('#sheet', [dialog]);
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.window.removeEventListener ??= () => {};
  // Every text fits its place, unless a test says otherwise.
  Object.assign(globalThis.Node.prototype, { scrollHeight: 60, clientHeight: 60 });
  page.state.content = {
    ...page.state.content,
    classes: [],
    slots: [],
    unlocks: [{ id: 'community', level: 5 }],
    guildCrest: content.guilds.crest,
    animations: { dayParts: [{ id: 'day', from: 0 }] },
    chat: { descriptions: { guild: 1000, character: 200 }, linkMaxLength: 6000, rules: [{ name: 'Z szacunkiem', art: 'icons/guild-help', text: 'Pisz z szacunkiem.' }], mentions: { texts: { button: 'Oznacz' } } },
  };
  globalThis.fetch = async (path, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    sent.push({ path: String(path), body });
    const found = Object.entries(answers).find(([start]) => String(path).startsWith(start));
    const answer = (typeof found?.[1] === 'function' ? found[1](body) : found?.[1]) ?? {};
    return new Response(JSON.stringify(answer), { status: answer.error ? 403 : 200 });
  };
  board = await import('../src/client/guild-board.js');
  ({ openGuildCard } = await import('../src/client/guild-apply.js'));
  ({ openProfile } = await import('../src/client/profile.js'));
});

beforeEach(() => {
  sent = [];
  answers = {};
  dialog.open = false;
  dialog.replaceChildren();
  page.toastBox.textContent = '';
  page.state.character = { id: 1, name: 'Ala', level: 135, classLevel: 140, features: ['community'], tutorial: null, activity: null, guildTag: 'GT', guildCrest: 'oak-green' };
});

describe("the guild's description", () => {
  const LEAD = 'Gród Twojej gildii.';
  const open = async (guild) => {
    answers['/api/guild/fame-chest'] = { guild: { ...GUILD, ...guild } };
    const container = globalThis.document.createElement('div');
    globalThis.document.body.append(container);
    const { unmount } = board.mountGuildBoard(container, { board: { art: 'court', places: [], partNames: {}, texts: { lead: LEAD, board: 'Gród', places: 'Miejsca' } }, mounts: {}, asked: null });
    await settled();
    await settled();
    return { container, unmount, side: within(container, 'guild-description')[0], lead: within(container, 'page-subtitle')[0] };
  };

  test('a member reads it in place of the lead, and sees nothing new in a guild without one', async () => {
    const without = await open({});
    assert.deepEqual([without.side.childNodes.length, without.lead.hidden, without.lead.textContent], [0, false, LEAD]);
    without.unmount();
    const { side, lead } = await open({ description: { id: 7, text: 'Gramy razem.\n1. Jeden atak dziennie.', language: 'pl' } });
    assert.deepEqual([words(side), lead.hidden], [['Gramy razem.\n1. Jeden atak dziennie.'], true]);
    assert.equal(button(side, 'Zmień opis'), undefined);
    // At the next look it stands there before the server answers.
    answers = {};
    const container = globalThis.document.createElement('div');
    board.mountGuildBoard(container, { board: { art: 'court', places: [], partNames: {}, texts: { lead: LEAD } }, mounts: {}, asked: null }).unmount();
    assert.deepEqual(words(container), ['Gramy razem.\n1. Jeden atak dziennie.']);
  });

  test('its leader and deputies add it, change it and take it away in the window, which keeps what is typed until it is saved', async () => {
    const { side, lead } = await open({ canCrest: true });
    assert.deepEqual([buttons(side), lead.hidden], [['Dodaj opis gildii'], false]);
    await tap(button(side, 'Dodaj opis gildii'));
    assert.match(dialog.textContent, /^Opis gildiiZobaczy go każdy członek pod herbem i każdy, kto otworzy kartę gildii\./);
    assert.deepEqual([within(dialog, 'sheet-close').length, button(dialog, 'Usuń opis')], [0, undefined]);
    field().value = 'Zasady: [lista](https://przyklad.pl/zasady)';
    field().dispatchEvent({ type: 'input' });
    assert.match(dialog.textContent, /13 \/ 1000/);

    // Refused, the window stays with the words; the chat's rules come first.
    answers['/api/guild/description'] = { error: { code: 'too_long', message: 'Opis może mieć najwyżej 1000 znaków.' } };
    await tap(button(dialog, 'Zapisz'));
    assert.deepEqual([dialog.open, field().value, within(dialog, 'form-error')[0].textContent], [true, 'Zasady: [lista](https://przyklad.pl/zasady)', 'Opis może mieć najwyżej 1000 znaków.']);
    answers['/api/guild/description'] = { error: { code: 'rules', message: 'Najpierw zaakceptuj zasady czatu.' } };
    await tap(button(dialog, 'Zapisz'));
    assert.match(dialog.textContent.replaceAll('\u00a0', ' '), /W opisach obowiązują te same zasady co na czacie\..*Pisz z szacunkiem\./);
    await tap(button(dialog, 'Akceptuję zasady czatu'));
    assert.equal(field().value, 'Zasady: [lista](https://przyklad.pl/zasady)');

    answers['/api/guild/description'] = ({ text }) => ({ description: text ? { id: 8, text, own: true, links: true } : null, text: text ? 'Opis gildii zapisany.' : 'Opis gildii usunięty.' });
    await tap(button(dialog, 'Zapisz'));
    assert.deepEqual([dialog.open, words(side), buttons(side), lead.hidden], [false, ['Zasady: lista'], ['Zmień opis'], true]);
    assert.equal(side.find((one) => one.tagName === 'A')[0].getAttribute('href'), 'https://przyklad.pl/zasady');
    // Not taken away after all: the window again, with what was typed.
    await tap(button(side, 'Zmień opis'));
    field().value = 'Nowe zasady.';
    await tap(button(dialog, 'Usuń opis'));
    await tap(button(dialog, 'Anuluj'));
    assert.equal(field().value, 'Nowe zasady.');
    await tap(button(dialog, 'Usuń opis'));
    await tap(button(dialog, 'Usuń'));
    assert.deepEqual([posts().at(-1), words(side), buttons(side), lead.hidden], [['/api/guild/description', { text: '' }], [], ['Dodaj opis gildii'], false]);
  });

  test('on its card anyone reads it and reports it, but not the one who wrote it', async () => {
    const description = { id: 7, text: 'Szukamy uzdrowiciela.', language: 'pl' };
    answers['/api/guild/card'] = { ...CARD, guild: { ...CARD.guild, description } };
    await openGuildCard(5);
    assert.deepEqual([words(dialog), buttons(within(dialog, 'description')[0])], [['Szukamy uzdrowiciela.'], ['Zgłoś opis']]);
    await tap(button(dialog, 'Zgłoś opis'));
    await tap(button(dialog, 'Zgłoś'));
    assert.deepEqual([posts(), page.toastBox.textContent], [[['/api/chat/report', { messageId: 7 }]], 'Zgłoszone. Dziękujemy.']);
    // The card again, as the report took its place.
    assert.deepEqual([dialog.open, words(dialog)], [true, ['Szukamy uzdrowiciela.']]);
    answers['/api/guild/card'] = { ...CARD, guild: { ...CARD.guild, description: { ...description, own: true } } };
    await openGuildCard(5);
    assert.equal(button(dialog, 'Zgłoś opis'), undefined);
    answers['/api/guild/card'] = CARD;
    await openGuildCard(5);
    assert.equal(within(dialog, 'description').length, 0);
  });
});

describe("a character's description", () => {
  const profile = (more) => (answers['/api/profile/'] = { profile: { ...PROFILE, ...more } });

  test('it stands under the title, and one writes it on the card of the character in play', async () => {
    profile({ relation: { state: 'self' }, canDescribe: true });
    await openProfile('Bogna');
    assert.deepEqual([words(dialog), button(dialog, 'Zgłoś opis')], [[], undefined]);
    await tap(button(dialog, 'Dodaj opis'));
    assert.match(dialog.textContent, /Zobaczy go każdy, kto otworzy kartę Twojej postaci\..*0 \/ 200/);
    field().value = 'Kuję i poluję.';
    answers['/api/character/description'] = { description: { id: 4, text: 'Kuję i poluję.', own: true }, text: 'Opis postaci zapisany.' };
    profile({ relation: { state: 'self' }, canDescribe: true, description: { id: 4, text: 'Kuję i poluję.', own: true } });
    await tap(button(dialog, 'Zapisz'));
    assert.deepEqual([posts(), words(dialog)], [[['/api/character/description', { text: 'Kuję i poluję.' }]], ['Kuję i poluję.']]);
    assert.ok(button(dialog, 'Zmień opis'));
    const order = within(dialog, 'profile-title')[0].children.map((one) => one.className.split(' ')[0]);
    assert.deepEqual(order.slice(0, 5), ['sheet-title', 'profile-worn-title', 'description', 'quiet-button', 'profile-levels']);
  });

  test("another's is reported or its player hidden from the card, and none is nothing", async () => {
    profile({ description: { id: 4, text: 'Kuję i poluję.' } });
    await openProfile('Bogna');
    assert.equal(button(dialog, 'Zmień opis'), undefined);
    await tap(button(dialog, 'Zgłoś opis'));
    assert.deepEqual([words(dialog), buttons(dialog)], [['Kuję i poluję.'], ['Zgłoś moderacji', 'Ukryj wiadomości tej postaci', 'Wróć']]);
    await tap(button(dialog, 'Zgłoś moderacji'));
    assert.deepEqual([posts().at(-1), dialog.open, words(dialog)], [['/api/chat/report', { messageId: 4 }], true, ['Kuję i poluję.']]);
    await tap(button(dialog, 'Zgłoś opis'));
    profile({});
    await tap(button(dialog, 'Ukryj wiadomości tej postaci'));
    assert.deepEqual([posts().at(-1), words(dialog), button(dialog, 'Zgłoś opis')], [['/api/chat/block', { messageId: 4 }], [], undefined]);
    assert.match(page.toastBox.textContent, /^Wiadomości postaci Bogna są ukryte\./);
  });
});

describe('the words of a description', () => {
  test('"Pokaż całość" only while there is more than its place shows, and back', async () => {
    const { described } = await import('../src/client/descriptions.js');
    const { prototype } = globalThis.Node;
    const short = described({ id: 1, text: 'Krótko.', language: 'pl' });
    assert.deepEqual([buttons(short), within(short, 'description-actions')[0].hidden], [[], true]);
    prototype.scrollHeight = 400;
    const long = described({ id: 1, text: 'Długo.', language: 'pl' });
    const [text] = within(long, 'description-text');
    assert.deepEqual([buttons(long), text.classList.contains('description-text--short')], [['Pokaż całość'], true]);
    await tap(button(long, 'Pokaż całość'));
    assert.deepEqual([buttons(long), text.classList.contains('description-text--short')], [['Zwiń'], false]);
    await tap(button(long, 'Zwiń'));
    assert.deepEqual(buttons(long), ['Pokaż całość']);
    prototype.scrollHeight = 60;
  });

  test('in the other language "A→ Przetłumacz" puts the machine’s words in its place, and back, asked for once', async () => {
    const { described } = await import('../src/client/descriptions.js');
    answers['/api/chat/translate'] = { text: 'Gramy razem.' };
    const box = described({ id: 3, text: 'We play together.', language: 'en' });
    globalThis.document.body.append(box);
    const note = within(box, 'chat-translation-note')[0];
    assert.equal(note.hidden, true);
    await tap(button(box, 'A→ Przetłumacz'));
    assert.deepEqual([words(box), note.hidden], [['Gramy razem.'], false]);
    await tap(button(box, 'A→ Oryginał'));
    await tap(button(box, 'A→ Przetłumacz'));
    assert.deepEqual([words(box), posts()], [['Gramy razem.'], [['/api/chat/translate', { id: 3 }]]]);
    // One's own needs none.
    assert.equal(button(described({ id: 3, text: 'We play together.', language: 'en', own: true }), 'A→ Przetłumacz'), undefined);
  });
});
