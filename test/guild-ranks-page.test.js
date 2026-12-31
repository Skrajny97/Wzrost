// A guild's ranks on the page (src/client/guild-ranks.js; GUILD_PEOPLE; DECISIONS.md,
// „Gildia: członkowie, karta członka i własne rangi”): the board with who has each rank and
// what it may do in a few words, a rank opened by the leader and by the others, a new one,
// one taken away, another rank given to a member and the guild handed over, and what the
// server refuses; the rank beside a writer's name and the Forum of one who may only read it.
// On just enough of a page (helpers/narrator-page.js); the names are synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import guilds from '../data/guilds.json' with { type: 'json' };
import { narratorPage, settled } from './helpers/narrator-page.js';

const { people, ranks: standing } = guilds;
const RIGHTS = people.rights.filter(({ on }) => on !== 'keeper');
const ALL = RIGHTS.map(({ id }) => id);
const { texts, elsewhere, proper } = people.ranks;
const person = (id, name) => ({ id, name, classId: 'mage', appearance: 'female', skin: 'light', evolution: null, form: null, outfit: null });
const [LEADER, DEPUTY, MEMBER, NOVICE] = [person(1, 'Mirogniew'), person(2, 'Radomira'), person(3, 'Sulimir'), person(4, 'Dobrawa')];
// The board as the server gives it: a tactician of the guild's own between the four.
const board = (over = {}) => ({
  leads: true,
  ranks: [
    { id: 'leader', name: 'Lider', standing: true, may: ALL, people: [LEADER] },
    { id: 'deputy', name: 'Zastępca', seal: people.seal, standing: true, may: ALL, people: [DEPUTY] },
    { id: 11, name: 'Taktyk', seal: 'hunters', may: ['chest', 'forum', 'rally', 'siege', 'council'], people: [MEMBER] },
    { id: 'member', name: 'Członek', standing: true, may: ['chest', 'forum'], people: [] },
    { id: 'novice', name: 'Nowicjusz', standing: true, may: ['forum'], people: [NOVICE] },
  ],
  ...over,
});

describe('rangi gildii na stronie', () => {
  const page = narratorPage();
  let state;
  let sent;
  let answers;
  let kept;
  let ranks;

  before(async () => {
    await page.ready;
    ({ state } = page);
    Object.defineProperty(globalThis.Node.prototype, 'value', {
      get() {
        return this.typed ?? this.getAttribute('value') ?? '';
      },
      set(words) {
        this.typed = words;
      },
      configurable: true,
    });
    globalThis.HTMLElement ??= class {};
    const dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    page.places.set('#sheet', [dialog]);
    kept = { fetch: globalThis.fetch, content: state.content };
    state.content = {
      ...state.content,
      chat: { channels: [], maxLength: 500, linkMaxLength: 6000, rules: [] },
      guildBoard: { partNames: { members: 'Członkowie' } },
      guildPeople: {
        own: people.own,
        rights: RIGHTS.map(({ id, name, line, art }) => ({ id, name, line, art, proper: proper.includes(id) })),
        seals: people.seals,
        noviceDays: 3,
        texts,
        elsewhere,
      },
    };
    globalThis.fetch = async (path, options = {}) => {
      sent.push([options.method ?? 'GET', String(path), options.body ? JSON.parse(options.body) : undefined]);
      const { status = 200, ...answer } = answers[`${options.method ?? 'GET'} ${path}`] ?? {};
      return new Response(JSON.stringify(answer), { status });
    };
    const { setCharacter } = await import('../src/client/state.js');
    setCharacter({ id: 1, name: 'Mirogniew', level: 30, features: ['community'], guildTag: 'LB', tutorial: null });
    ranks = await import('../src/client/guild-ranks.js');
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    state.content = kept.content;
  });
  let players = 0;
  beforeEach(() => {
    sent = [];
    // Another player each time, who has not seen a board yet.
    state.character = { ...state.character, id: (players += 100) };
    sheet()?.close();
    answers = { 'GET /api/guild/ranks': board() };
  });

  const words = (node) => node.textContent.replaceAll('\u00a0', ' ').replaceAll('\u00ad', '');
  const withClass = (root, name) => root.find((node) => node.classList.contains(name));
  const tagged = (root, tag) => root.find((node) => node.tagName === tag);
  const sheet = () => globalThis.document.body.find((node) => node.tagName === 'DIALOG' && node.open).at(-1);
  const buttons = (root) => tagged(root, 'BUTTON').map(words).filter(Boolean);
  const button = (root, text) => tagged(root, 'BUTTON').find((node) => words(node) === text);
  const tap = async (node) => {
    node.click();
    for (let turn = 0; turn < 3; turn += 1) await settled();
  };
  const opened = async () => {
    globalThis.location.hash = '#/gildia/ranks';
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    ranks.mountGuildRanks(screen);
    await settled();
    await settled();
    return screen;
  };
  const notes = (screen) => withClass(screen, 'people-note').map((note) => [words(withClass(note, 'order-name')[0]), words(withClass(note, 'people-note-may')[0])]);
  const note = (screen, name) => withClass(withClass(screen, 'people-note').find((one) => words(withClass(one, 'order-name')[0]) === name), 'order-open')[0];
  const ticks = () => withClass(sheet(), 'people-right').filter((tile) => tile.getAttribute('aria-pressed') === 'true').map((tile) => words(tagged(tile, 'B')[0]));
  const right = (name) => withClass(sheet(), 'people-right').find((tile) => words(tagged(tile, 'B')[0]) === name);
  const field = () => tagged(sheet(), 'INPUT')[0];
  const type = (text) => {
    field().value = text;
    field().dispatchEvent({ type: 'input' });
  };
  const toast = () => words(page.toastBox);
  const nameOf = (id) => RIGHTS.find((one) => one.id === id).name;

  test('what a rank may do, in a few words', () => {
    const sum = (may, id = 7) => ranks.sumOf({ id, may }).replaceAll('\u00a0', ' ');
    assert.deepEqual(
      [sum(ALL, 'leader'), sum(ALL, 'deputy'), sum(['chest', 'forum'], 'member'), sum(['forum'], 'novice'), sum([], 'novice')],
      ['Może wszystko. Tylko on nadaje rangi', 'Wszystko poza nadawaniem rang', 'Skrzynia Gildii i Forum', 'Tylko Forum, przez 3 dni', 'Bez uprawnień, przez 3 dni'],
    );
    // What every member usually may is told only of one who may nothing else.
    assert.deepEqual([sum(['chest', 'forum', 'recruit']), sum(['chest', 'recruit']), sum(['forum']), sum(['chest', 'forum']), sum([])], ['Rekrutacja', 'Rekrutacja', 'Tylko Forum', 'Skrzynia Gildii i Forum', 'Bez uprawnień']);
    // A right in the middle of the words begins with a small letter, a place's name does not.
    assert.equal(sum(['notices', 'order']), 'Ogłoszenia i porządek');
    assert.equal(sum(['notices', 'laboratory']), 'Ogłoszenia i Laboratorium');
    // One with „i” of its own stands after a comma.
    assert.deepEqual([sum(['notices', 'crest']), sum(['crest', 'rally'])], ['Ogłoszenia, herb i opis', 'Herb i opis, zbiórki']);
    assert.equal(sum(['rally', 'siege', 'council']), 'Zbiórki, Oblężenia, Dowództwo');
    assert.equal(sum(['recruit', 'remove', 'notices', 'order', 'rally']), 'Rekrutacja, Usuwanie, Ogłoszenia i jeszcze 2');
    // A member and a Nowicjusz with more: everything it is, as it is the usual that counts there.
    assert.equal(sum(['chest', 'forum', 'rally'], 'member'), 'Skrzynia Gildii, Forum, Zbiórki');
    assert.equal(sum(['chest', 'forum'], 'novice'), 'Skrzynia Gildii i Forum, przez 3 dni');
  });

  test('the board: every rank with those who have it, and the empty place of a new one for the leader alone', async () => {
    const more = ['Bogna', 'Ziemowit', 'Mścisław', 'Unisława', 'Lubomira'].map((name, index) => person(20 + index, name));
    answers['GET /api/guild/ranks'].ranks[3].people = more;
    const screen = await opened();
    assert.deepEqual(notes(screen), [['Lider', texts.leader], ['Zastępca', texts.all], ['Taktyk', 'Zbiórki, Oblężenia, Dowództwo'], ['Członek', 'Skrzynia Gildii i Forum'], ['Nowicjusz', 'Tylko Forum, przez 3 dni']]);
    // As many faces as fit, and how many more there are.
    const faces = withClass(screen, 'people-note').map((one) => [withClass(one, 'people-small').length, withClass(one, 'order-count').map(words)[0]]);
    assert.deepEqual(faces, [[1, undefined], [1, undefined], [1, undefined], [3, '+2'], [1, undefined]]);
    assert.equal(words(withClass(screen, 'people-new')[0]), 'Nowa rangamasz 1 z 6');
    assert.deepEqual(withClass(screen, 'how').length > 0, true);
    // With six of its own there is no place for another, and nobody but the leader has one.
    const own = Array.from({ length: 6 }, (_, index) => ({ id: 30 + index, name: `Straż ${index}`, seal: people.seals[index].id, may: [], people: [] }));
    answers['GET /api/guild/ranks'] = board({ ranks: own });
    assert.equal(withClass(await opened(), 'people-new').length, 0);
    answers['GET /api/guild/ranks'] = board({ leads: false });
    const others = await opened();
    assert.deepEqual([withClass(others, 'people-new').length, notes(others).length], [0, 5]);
    // What went wrong instead of an empty board.
    state.character = { ...state.character, id: (players += 100) };
    answers['GET /api/guild/ranks'] = { status: 409, error: { code: 'no_guild', message: 'Nie jesteś w gildii.' } };
    assert.match(words(await opened()), /Nie jesteś w gildii\./);
  });

  test('the leader opens a rank: names it, seals it, ticks, and the board stands anew with the answer', async () => {
    const screen = await opened();
    await tap(note(screen, 'Taktyk'));
    assert.deepEqual([field().value, words(withClass(sheet(), 'order-fact')[0]), ticks()], ['Taktyk', 'Sulimir', ['chest', 'forum', 'rally', 'siege', 'council'].map(nameOf)]);
    assert.match(words(sheet()), /Co może Taktyk\?/);
    // Its own seal lit, the deputies' for nobody.
    const seals = () => withClass(sheet(), 'people-seal-pick');
    assert.deepEqual(seals().map((one) => [one.getAttribute('aria-label'), one.getAttribute('aria-pressed') === 'true', one.getAttribute('disabled') !== null]).filter(([, lit, off]) => lit || off), [['wilk', true, false], ['młot', false, true]]);
    await tap(seals().find((one) => one.getAttribute('aria-label') === 'tur'));
    await tap(right('Zbiórki'));
    await tap(right('Ogłoszenia'));
    type('Wojewoda');
    assert.deepEqual(ticks(), ['chest', 'forum', 'notices', 'siege', 'council'].map(nameOf));
    // Refused, the window stays as it was filled in.
    answers['POST /api/guild/ranks/change'] = { status: 400, error: { code: 'invalid_name', message: 'Ta nazwa jest zastrzeżona. Wybierz inną.' } };
    await tap(button(sheet(), texts.save));
    assert.deepEqual([toast(), field().value], ['Ta nazwa jest zastrzeżona. Wybierz inną.', 'Wojewoda']);
    const after_ = board();
    Object.assign(after_.ranks[2], { name: 'Wojewoda', seal: 'weles', may: ['notices'] });
    answers['POST /api/guild/ranks/change'] = { ...after_, text: 'Zapisane.' };
    sent = [];
    await tap(button(sheet(), texts.save));
    const [[method, path, body], ...rest] = sent;
    assert.deepEqual([method, path, { ...body, rights: [...body.rights].sort() }, rest], ['POST', '/api/guild/ranks/change', { rank: 11, name: 'Wojewoda', seal: 'weles', rights: ['chest', 'council', 'forum', 'notices', 'siege'] }, []]);
    assert.deepEqual([sheet(), toast(), notes(screen)[2]], [undefined, 'Zapisane.', ['Wojewoda', 'Ogłoszenia']]);
  });

  test('one every guild has: only its ticks to change, and nothing of the leader\'s', async () => {
    const screen = await opened();
    await tap(note(screen, 'Nowicjusz'));
    assert.deepEqual([field(), withClass(sheet(), 'people-seal-pick').length, buttons(sheet()).slice(-1), ticks()], [undefined, 0, [texts.save], ['Forum']]);
    await tap(right('Forum'));
    answers['POST /api/guild/ranks/change'] = { ...board(), text: 'Zapisane.' };
    await tap(button(sheet(), texts.save));
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/ranks/change', { rank: 'novice', rights: [] }]);
    await tap(note(screen, 'Lider'));
    assert.deepEqual([button(sheet(), texts.save), button(sheet(), texts.remove), ticks().length], [undefined, undefined, ALL.length]);
    await tap(right('Forum'));
    assert.equal(ticks().length, ALL.length);
    // A rank nobody has says so.
    sheet().close();
    await tap(note(screen, 'Członek'));
    assert.equal(words(withClass(sheet(), 'order-fact')[0]), texts.nobody);
  });

  test('a member sees the same without the buttons', async () => {
    answers['GET /api/guild/ranks'] = board({ leads: false });
    const screen = await opened();
    await tap(note(screen, 'Taktyk'));
    assert.deepEqual([field(), withClass(sheet(), 'people-seal-pick').length, button(sheet(), texts.save), button(sheet(), texts.remove)], [undefined, 0, undefined, undefined]);
    assert.equal(words(withClass(sheet(), 'people-charter-name')[0]), 'Taktyk');
    assert.ok(withClass(sheet(), 'people-right').every((tile) => tile.getAttribute('disabled') !== null));
    await tap(right('Rekrutacja'));
    assert.deepEqual(ticks(), ['chest', 'forum', 'rally', 'siege', 'council'].map(nameOf));
  });

  test('a new rank begins with what every member may and with the first free seal', async () => {
    const screen = await opened();
    await tap(withClass(withClass(screen, 'people-new')[0], 'order-open')[0]);
    assert.deepEqual([field().value, field().getAttribute('placeholder'), ticks()], ['', texts.example, ['chest', 'forum'].map(nameOf)]);
    assert.equal(withClass(sheet(), 'people-seal-pick').find((one) => one.getAttribute('aria-pressed') === 'true').getAttribute('aria-label'), 'waga');
    assert.deepEqual([button(sheet(), texts.remove), Boolean(button(sheet(), texts.add))], [undefined, true]);
    type('Skarbnik');
    await tap(right('Laboratorium'));
    // Somebody took the last place meanwhile: the board is asked for anew, the window stays.
    answers['POST /api/guild/ranks'] = { status: 409, error: { code: 'ranks_full', message: 'Gildia może mieć najwyżej 6 własnych rang.' } };
    sent = [];
    await tap(button(sheet(), texts.add));
    assert.deepEqual([sent.map(([method, path]) => `${method} ${path}`).filter((one) => one.endsWith('/ranks')), field().value], [['POST /api/guild/ranks', 'GET /api/guild/ranks'], 'Skarbnik']);
    const made = board();
    made.ranks.splice(2, 0, { id: 12, name: 'Skarbnik', seal: 'merchants', may: ['chest', 'forum', 'laboratory'], people: [] });
    answers['POST /api/guild/ranks'] = { ...made, text: 'Nowa ranga: Skarbnik.' };
    await tap(button(sheet(), texts.add));
    assert.deepEqual(sent.at(-1)[2], { name: 'Skarbnik', seal: 'merchants', rights: ['chest', 'forum', 'laboratory'] });
    assert.deepEqual([notes(screen).map(([name]) => name), words(withClass(screen, 'people-new')[0]), toast()], [['Lider', 'Zastępca', 'Skarbnik', 'Taktyk', 'Członek', 'Nowicjusz'], 'Nowa rangamasz 2 z 6', 'Nowa ranga: Skarbnik.']);
  });

  test('taken away only after a question, and gone already it closes with the board anew', async () => {
    const screen = await opened();
    await tap(note(screen, 'Taktyk'));
    type('Strateg');
    await tap(right('Rekrutacja'));
    sent = [];
    await tap(button(sheet(), texts.remove));
    assert.match(words(sheet()), /Usunąć rangę „Taktyk”\?.*Kto ją ma, zostanie Członkiem\./);
    // Not after all: back to the window as it was left.
    await tap(button(sheet(), 'Anuluj'));
    assert.deepEqual([sent, field().value, ticks().includes('Rekrutacja')], [[], 'Strateg', true]);
    await tap(button(sheet(), texts.remove));
    const without = board();
    without.ranks.splice(2, 1);
    answers['POST /api/guild/ranks/remove'] = { ...without, text: 'Ranga „Taktyk” usunięta.' };
    await tap(button(sheet(), texts.remove));
    assert.deepEqual([sent, sheet(), notes(screen).length], [[['POST', '/api/guild/ranks/remove', { rank: 11 }]], undefined, 4]);

    // A tap on a rank that is gone meanwhile.
    answers['GET /api/guild/ranks'] = board();
    const again = await opened();
    await tap(note(again, 'Taktyk'));
    answers['POST /api/guild/ranks/change'] = { status: 404, error: { code: 'no_rank', message: 'Tej rangi już nie ma.' } };
    answers['GET /api/guild/ranks'] = without;
    await tap(button(sheet(), texts.save));
    assert.deepEqual([sheet(), toast(), notes(again).length], [undefined, 'Tej rangi już nie ma.', 4]);
  });

  test('another rank for a member: what each may do, the one chosen sent, and the same one closes it', async () => {
    const answered = [];
    const give = (member = { ...MEMBER, rankId: 11 }) => ranks.openGiving(member, (answer) => answered.push(answer ?? 'as it was'));
    await give();
    const choices = () => withClass(sheet(), 'people-give').map((one) => [words(one), one.getAttribute('aria-pressed') === 'true']);
    // Every rank but the Nowicjusz's, which nobody is given; its own lit.
    assert.deepEqual(choices(), [['Lider', false], ['Zastępca', false], ['Taktykteraz', true], ['Członek', false]]);
    assert.deepEqual([words(withClass(sheet(), 'people-charter-name')[0]), buttons(sheet()).at(-1)], ['Sulimir', texts.keep]);
    await tap(button(sheet(), texts.keep));
    assert.deepEqual([answered, sent.map(([method]) => method)], [['as it was'], ['GET']]);

    await give();
    const choose = (name) => tap(withClass(sheet(), 'people-give').find((one) => words(one).startsWith(name)));
    await choose('Członek');
    assert.match(words(withClass(sheet(), 'people-giving-may')[0]), /Co może Członek\?Skrzynia GildiiForum$/);
    await choose('Zastępca');
    assert.match(words(withClass(sheet(), 'people-giving-may')[0]), /Co może Zastępca\?Wszystko poza nadawaniem rang\.$/);
    answers['POST /api/guild/ranks/give'] = { text: 'Sulimir ma teraz rangę „Zastępca”.', guild: { id: 1 } };
    await tap(button(sheet(), 'Nadaj rangę: Zastępca'));
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/ranks/give', { characterId: 3, rank: 'deputy' }]);
    assert.deepEqual([answered.at(-1).guild, toast()], [{ id: 1 }, 'Sulimir ma teraz rangę „Zastępca”.']);

    // Changed meanwhile: the ranks are asked for anew, the window stays with what was chosen.
    await give();
    await choose('Członek');
    answers['POST /api/guild/ranks/give'] = { status: 409, error: { code: 'guild_changed', message: 'Gildia zmieniła się w międzyczasie. Spróbuj jeszcze raz.' } };
    const less = board();
    less.ranks.splice(2, 1);
    answers['GET /api/guild/ranks'] = less;
    await tap(button(sheet(), 'Nadaj rangę: Członek'));
    assert.deepEqual([choices(), answered.length], [[['Lider', false], ['Zastępca', false], ['Członek', true]], 2]);
    // One with a rank that is no more begins as a member; without `done` the window closes.
    sheet().close();
    await ranks.openGiving({ ...MEMBER, rankId: 11 });
    assert.deepEqual(choices().find(([, lit]) => lit), ['Członek', true]);
    answers['POST /api/guild/ranks/give'] = { text: 'Sulimir ma teraz rangę „Członek”.' };
    await tap(button(sheet(), 'Nadaj rangę: Członek'));
    assert.equal(sheet(), undefined);
  });

  test('the guild handed over is asked twice', async () => {
    const answered = [];
    await ranks.openGiving({ ...DEPUTY, rankId: 'deputy' }, (answer) => answered.push(answer));
    const choose = () => tap(withClass(sheet(), 'people-give').find((one) => words(one) === 'Lider'));
    await choose();
    assert.match(words(withClass(sheet(), 'people-giving-may')[0]), /Wszystko\. Radomira poprowadzi gildię, a Ty zostaniesz Zastępcą\.$/);
    sent = [];
    await tap(button(sheet(), texts.hand));
    assert.match(words(sheet()), /Przekazać przywództwo\?.*Od tej chwili gildię poprowadzi Radomira\./);
    // Not after all: back to the ranks, and nothing sent.
    await tap(button(sheet(), 'Anuluj'));
    assert.deepEqual([sent, withClass(sheet(), 'people-give').find((one) => one.getAttribute('aria-pressed') === 'true') && words(withClass(sheet(), 'people-give').find((one) => one.getAttribute('aria-pressed') === 'true'))], [[], 'Lider']);
    await tap(button(sheet(), texts.hand));
    answers['POST /api/guild/lead'] = { text: 'Radomira prowadzi teraz gildię.', guild: { id: 1 } };
    await tap(button(sheet(), texts.handSure));
    assert.deepEqual([sent, answered.length], [[['POST', '/api/guild/lead', { characterId: 2 }]], 1]);
  });

  test("the rank beside a writer's name, and the Forum of one who only reads it", async () => {
    const forum = await import('../src/client/guild-forum.js');
    const mark = (one) => {
      const made = forum.writersRank(one);
      return made && [words(made), made.className];
    };
    assert.deepEqual([mark({ rank: 'Taktyk' }), mark({ rank: 'Wszechwiedząca Rada', role: undefined }), mark({ rank: 'Zastępca', role: 'deputy' }), mark({ role: 'leader' }), mark({})], [
      ['Taktyk', 'party-leader'],
      ['Wszechwiedząca Rada', 'party-leader party-leader--long'],
      ['Zastępca', 'party-leader'],
      ['Lider', 'party-leader'],
      null,
    ]);
    const me = { leads: false, notices: false, writes: false, links: false, moderates: null, rulesAccepted: true, mutedUntil: null, title: { min: 3, max: 80 }, post: 5000 };
    answers['GET /api/guild/forum'] = { topics: [], next: null, me };
    globalThis.location.hash = '#/gildia/forum';
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    forum.mountGuildForum(screen);
    await settled();
    await settled();
    assert.deepEqual([button(screen, 'Nowy temat'), words(screen).includes(elsewhere.forum)], [undefined, true]);
    // One who may only announce has a new topic of that kind alone.
    answers['GET /api/guild/forum'] = { topics: [], next: null, me: { ...me, notices: true, links: true } };
    state.character = { ...state.character, guildTag: 'INNA' };
    const other = globalThis.document.createElement('main');
    globalThis.document.body.append(other);
    forum.mountGuildForum(other);
    await settled();
    await settled();
    await tap(button(other, 'Nowy temat'));
    assert.deepEqual(withClass(sheet(), 'segmented-option').map(words), ['Ogłoszenie']);
    sheet().close();
  });
});
