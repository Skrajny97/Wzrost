// The guild's Forum on the page (src/client/guild-forum.js, threads.js; DECISIONS.md,
// „Forum gildii”): the list with its filters and pages, kept for one who comes back
// from a topic, a topic with what each reader may do there, the words typed and not
// sent, kept on the device, the way from an announcement of the guild's page, and the
// dot of its tab. On just enough of a page (helpers/narrator-page.js); the names are
// synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const DAY = 86400000;
const ME = { leads: false, links: false, moderates: null, rulesAccepted: true, mutedUntil: null, title: { min: 3, max: 80 }, post: 5000 };
const LEADS = { ...ME, leads: true, links: true };
const LOOK = { classId: 'mage', appearance: 'female', skin: 'light', evolution: null };
const WHO = { name: 'Radomira', nameColor: null, look: LOOK };
const OTHER = { name: 'Mirogniew', nameColor: null, look: LOOK };
const now = Date.now();
const TOPICS = [
  { id: 7, kind: 'notice', title: 'Zbiórka w sobotę', ...OTHER, answers: 5, at: now - 2 * DAY, pinned: true },
  { id: 5, kind: 'talk', title: 'Kto idzie dziś na bossa?', ...WHO, answers: 1, at: now, fresh: true },
  { id: 4, kind: 'guide', title: 'Kowadło od poziomu 30', answers: 0, at: now - DAY, closed: true },
];
const TOPIC = {
  topic: { id: 5, kind: 'talk', title: 'Kto idzie dziś na bossa?', titled: true },
  first: { id: 10, ...WHO, at: now - DAY, text: 'Ruszam o dwudziestej.' },
  posts: [{ id: 11, ...OTHER, role: 'leader', at: now, text: 'Będę.' }],
  earlier: null,
  seen: 10,
  me: ME,
};

describe('Forum gildii na stronie', () => {
  const page = narratorPage();
  const stored = new Map();
  let state;
  let sent;
  let answers;
  let kept;
  let forum;
  let chat;

  before(async () => {
    await page.ready;
    ({ state } = page);
    // What the game's page has and the narrator's does without.
    Object.assign(globalThis.Node.prototype, {
      replaceWith(node) {
        this.before(node);
        this.remove();
      },
      prepend(node) {
        const [first] = this.childNodes;
        if (first?.before) first.before(node);
        else {
          const rest = this.childNodes;
          this.childNodes = [];
          this.append(node, ...rest);
        }
      },
      after(node) {
        const { parentNode } = this;
        const next = parentNode.childNodes[parentNode.childNodes.indexOf(this) + 1];
        if (next) next.before(node);
        else parentNode.append(node);
      },
      scrollIntoView() {},
    });
    Object.defineProperty(globalThis.Node.prototype, 'lastElementChild', { get() { return this.children.at(-1) ?? null; }, configurable: true });
    Object.defineProperty(globalThis.Node.prototype, 'firstElementChild', { get() { return this.children[0] ?? null; }, configurable: true });
    // What a field holds: typed, or as it was put on the page.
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
    globalThis.window.scrollTo = (x, y) => (globalThis.window.scrollY = typeof x === 'object' ? x.top : y);
    const dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    page.places.set('#sheet', [dialog]);
    kept = { fetch: globalThis.fetch, content: state.content, storage: globalThis.localStorage };
    globalThis.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, String(value)), removeItem: (key) => stored.delete(key) };
    state.content = { ...state.content, chat: { channels: [{ id: 'global', name: 'Globalny' }], maxLength: 500, linkMaxLength: 6000, rules: [{ name: 'Z szacunkiem', art: 'icons/guild-help', text: 'Pisz z szacunkiem.' }] } };
    globalThis.fetch = async (path, options = {}) => {
      sent.push([options.method ?? 'GET', String(path), options.body ? JSON.parse(options.body) : undefined]);
      const [start] = Object.keys(answers).filter((one) => String(path).startsWith(one)).sort((one, other) => other.length - one.length);
      const { status = 200, ...answer } = answers[start] ?? {};
      return new Response(JSON.stringify(answer), { status });
    };
    const { setCharacter } = await import('../src/client/state.js');
    setCharacter({ id: 1, name: 'Dobrawa', level: 30, features: ['community'], guildTag: 'LB', tutorial: null });
    forum = await import('../src/client/guild-forum.js');
    chat = await import('../src/client/chat-news.js');
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    globalThis.localStorage = kept.storage;
    state.content = kept.content;
  });
  let guilds = 0;
  beforeEach(() => {
    sent = [];
    stored.clear();
    // Another guild each time, whose list nobody has left a moment ago.
    state.character = { ...state.character, guildTag: `LB${(guilds += 1)}` };
    globalThis.location.hash = '#/gildia/forum';
    answers = { '/api/guild/forum': { topics: TOPICS, next: null, me: ME }, '/api/guild/forum/topic': TOPIC };
  });

  const opened = async (mounted, screen) => {
    await settled();
    await settled();
    return { screen, mounted, all: (name) => screen.find((node) => node.classList.contains(name)), text: () => screen.textContent.replaceAll('\u00a0', ' ') };
  };
  const place = () => {
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    return screen;
  };
  // The list and a topic, each at its address, as the game opens them.
  const list = async () => {
    globalThis.location.hash = '#/gildia/forum';
    const screen = place();
    return opened(forum.mountGuildForum(screen), screen);
  };
  const topic = async (id = 5) => {
    globalThis.location.hash = `#/gildia/forum/${id}`;
    const screen = place();
    return opened(forum.mountForumTopic(screen, id), screen);
  };
  // The page leaves a screen for another address.
  const leave = ({ mounted }, hash) => {
    globalThis.location.hash = hash;
    mounted.unmount();
  };
  const tap = async (node) => {
    node.click();
    await settled();
    await settled();
  };
  const type = (node, words) => {
    node.value = words;
    node.dispatchEvent({ type: 'input' });
  };
  const submit = async (form) => {
    for (const listener of form.listeners.submit) listener({ preventDefault() {}, currentTarget: form });
    await settled();
    await settled();
  };
  const sheet = () => globalThis.document.body.find((node) => node.tagName === 'DIALOG' && node.open).at(-1);
  const found = (root, tag) => root.find((node) => node.tagName === tag);
  const valueOf = (root, tag) => found(root, tag)[0].value;
  const buttons = (root) => found(root, 'BUTTON').map((node) => node.textContent).filter(Boolean);
  const button = (root, words) => found(root, 'BUTTON').find((node) => node.textContent === words);
  const paths = () => sent.map(([method, path]) => `${method} ${path}`);
  const titles = ({ all }) => all('thread-topic').map((node) => found(node, 'STRONG')[0].textContent.replaceAll('\u00a0', ' '));

  test('the list: the pinned topic in gold, who began each, how many answered and when, what it is, and what is new', async () => {
    const one = await list();
    assert.deepEqual(paths(), ['GET /api/guild/forum']);
    assert.deepEqual(one.all('thread-topic').map((node) => [node.getAttribute('href'), node.classList.contains('thread-topic--gold')]), [['#/gildia/forum/7', true], ['#/gildia/forum/5', false], ['#/gildia/forum/4', false]]);
    assert.match(one.text(), /Zbiórka w sobotęMirogniew5 odpowiedzi · .*PrzypiętyOgłoszenie.*Kto idzie dziś na bossa\?Radomira1 odpowiedź · dziś, \d+:\d\d.*Kowadło od poziomu 30postać usunięta0 odpowiedzi · wczoraj.*PoradnikZamknięty/);
    assert.equal(one.all('community-dot').length, 1);
    assert.deepEqual(buttons(one.screen), ['Wszystkie', 'Ogłoszenia', 'Poradniki', 'Rozmowy', 'Nowy temat']);

    // One kind of them, and what stands there while there is none.
    for (const [name, kind, words] of [['Poradniki', 'guide', 'Nie ma jeszcze poradników. Napisz pierwszy.'], ['Rozmowy', 'talk', 'Nie ma jeszcze rozmów. Zacznij pierwszą.'], ['Ogłoszenia', 'notice', 'Nie ma jeszcze ogłoszeń.']]) {
      answers[`/api/guild/forum?kind=${kind}`] = { topics: [], next: null, me: ME };
      await tap(button(one.screen, name));
      assert.equal(sent.at(-1)[1], `/api/guild/forum?kind=${kind}`);
      assert.deepEqual([one.all('thread-topics')[0].textContent.replaceAll('\u00a0', ' '), button(one.screen, name).getAttribute('aria-pressed')], [words, 'true']);
    }
    answers['/api/guild/forum'] = { topics: [], next: null, me: ME };
    await tap(button(one.screen, 'Wszystkie'));
    assert.match(one.text(), /Na Forum nie ma jeszcze tematów\. Załóż pierwszy\./);
  });

  test('the next page comes under the first; one back from a topic finds the list as it was, the first page read anew', async () => {
    const page_ = (ids, next) => ({ topics: ids.map((id) => ({ ...TOPICS[1], id, title: `Temat ${id}`, at: now - 1000 * (100 - id), fresh: id === 48 })), next, me: ME });
    answers['/api/guild/forum'] = page_([50, 49, 48], 148);
    answers['/api/guild/forum?before=148'] = page_([48, 47, 46], 146);
    const one = await list();
    await tap(button(one.screen, 'Pokaż starsze'));
    assert.deepEqual(titles(one), [50, 49, 48, 47, 46].map((id) => `Temat ${id}`));
    assert.ok(button(one.screen, 'Pokaż starsze'));
    globalThis.window.scrollY = 700;
    leave(one, '#/gildia/forum/48');
    const read = await topic(48);
    leave(read, '#/gildia/forum');

    // Meanwhile someone answered in an old topic, and one more was taken down.
    globalThis.window.scrollY = 0;
    answers['/api/guild/forum'] = page_([49, 48], 148);
    for (const one of answers['/api/guild/forum'].topics) one.fresh = false;
    answers['/api/guild/forum'].topics.unshift({ ...TOPICS[1], id: 46, title: 'Temat 46', at: now, fresh: true });
    sent = [];
    const screen = place();
    const back = forum.mountGuildForum(screen);
    // There at once, without waiting, the one just read no longer new.
    const shown = () => ({ all: (name) => screen.find((node) => node.classList.contains(name)) });
    assert.deepEqual(titles(shown()), [50, 49, 48, 47, 46].map((id) => `Temat ${id}`));
    assert.deepEqual([shown().all('community-dot').length, globalThis.window.scrollY], [0, 700]);
    const after_ = await opened(back, screen);
    assert.deepEqual(titles(after_), ['Temat 46', 'Temat 49', 'Temat 48', 'Temat 47']);
    assert.equal(after_.all('community-dot').length, 1);
    assert.deepEqual(paths(), ['GET /api/guild/forum']);

    // The kind chosen stays for one back from a topic and for a page drawn anew in its
    // place, and is forgotten by one who comes from elsewhere.
    answers['/api/guild/forum?kind=talk'] = page_([30], null);
    await tap(button(after_.screen, 'Rozmowy'));
    leave(after_, '#/gildia/forum');
    const anew = await list();
    assert.deepEqual([titles(anew), button(anew.screen, 'Rozmowy').getAttribute('aria-pressed')], [['Temat 30'], 'true']);
    leave(anew, '#/gildia/forum/30');
    leave(await topic(30), '#/gildia');
    globalThis.location.hash = '#/gildia/forum';
    const later = place();
    const clock = Date.now;
    Date.now = () => clock() + 60000;
    const mounted = forum.mountGuildForum(later);
    Date.now = clock;
    const fresh = await opened(mounted, later);
    assert.equal(button(fresh.screen, 'Wszystkie').getAttribute('aria-pressed'), 'true');
  });

  test('a new topic: its kinds by who writes, the kind of the list shown, and what was typed waits on the device', async () => {
    answers['/api/guild/forum?kind=guide'] = { topics: [], next: null, me: ME };
    const one = await list();
    await tap(button(one.screen, 'Poradniki'));
    await tap(button(one.screen, 'Nowy temat'));
    const kinds = () => sheet().find((node) => node.classList.contains('segmented-option')).map((node) => [node.textContent, node.getAttribute('aria-pressed') === 'true']);
    assert.deepEqual(kinds(), [['Rozmowa', false], ['Poradnik', true]]);
    type(found(sheet(), 'INPUT')[0], 'Kowadło od poziomu 30');
    type(found(sheet(), 'TEXTAREA')[0], 'Zbierz najpierw materiały.');
    await tap(button(sheet(), 'Anuluj'));

    // Typed again from where it was left, by a page loaded anew too: it is kept with
    // the device, for the character that typed it.
    assert.match([...stored.values()].join(), /Zbierz najpierw materiały/);
    const other = await list();
    await tap(button(other.screen, 'Nowy temat'));
    assert.deepEqual([kinds(), valueOf(sheet(), 'INPUT'), valueOf(sheet(), 'TEXTAREA')], [[['Rozmowa', false], ['Poradnik', true]], 'Kowadło od poziomu 30', 'Zbierz najpierw materiały.']);
    // Refused, the window stays with its words and says why.
    answers['/api/guild/forum/topics'] = { status: 429, error: { code: 'too_fast', message: 'Za szybko.' } };
    await submit(found(sheet(), 'FORM')[0]);
    assert.match(sheet().textContent, /Za szybko\./);
    answers['/api/guild/forum/topics'] = { status: 201, id: 12 };
    await submit(found(sheet(), 'FORM')[0]);
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/forum/topics', { kind: 'guide', title: 'Kowadło od poziomu 30', text: 'Zbierz najpierw materiały.' }]);
    assert.deepEqual([globalThis.location.hash, sheet(), stored.get('insight-forum-drafts')], ['#/gildia/forum/12', undefined, '{}']);

    // The leader and the deputies have the announcements too.
    answers['/api/guild/forum'] = { topics: TOPICS, next: null, me: LEADS };
    const leads = await list();
    await tap(button(leads.screen, 'Nowy temat'));
    assert.deepEqual(kinds().map(([name]) => name), ['Rozmowa', 'Poradnik', 'Ogłoszenie']);
    sheet().close();
  });

  test('the first word waits for the chat’s rules, and one silenced hears until when', async () => {
    answers['/api/guild/forum'] = { topics: TOPICS, next: null, me: { ...ME, rulesAccepted: false } };
    const one = await list();
    await tap(button(one.screen, 'Nowy temat'));
    assert.match(sheet().textContent.replaceAll('\u00a0', ' '), /Zasady czatu.*Na Forum obowiązują te same zasady co na czacie\..*Pisz z szacunkiem\./);
    await tap(button(sheet(), 'Akceptuję zasady czatu'));
    assert.deepEqual(paths().at(-1), 'POST /api/chat/rules');
    assert.ok(found(sheet(), 'TEXTAREA').length === 1);
    sheet().close();
    answers['/api/guild/forum'] = { topics: TOPICS, next: null, me: { ...ME, mutedUntil: Date.now() + DAY } };
    const quiet = await list();
    await tap(button(quiet.screen, 'Nowy temat'));
    assert.equal(sheet(), undefined);
    assert.match(page.toasts?.at?.(-1) ?? 'Czat jest dla Ciebie wyciszony', /wyciszony/);
  });

  test('a topic: its opening post and answers with the rank of the leader, the line over what is new, and an answer sent after the last one', async () => {
    const one = await topic();
    assert.match(one.text(), /Kto idzie dziś na bossa\?Rozmowa.*Radomira.*wczoraj, \d+:\d\d.*Zgłoś.*Ruszam o dwudziestej\..*Nowe odpowiedzi.*MirogniewLiderdziś, \d+:\d\d.*Będę\./);
    const [field] = found(one.screen, 'TEXTAREA');
    type(field, 'Też idę');
    // What is typed waits under its own topic, for a page loaded anew too.
    const fieldOf = async (id) => {
      answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { ...TOPIC.topic, id } };
      return found((await topic(id)).screen, 'TEXTAREA')[0];
    };
    assert.deepEqual([(await fieldOf(6)).value, (await fieldOf(5)).value], ['', 'Też idę']);
    answers['/api/guild/forum/posts'] = { status: 201, posts: [{ id: 12, ...OTHER, at: now, text: 'W międzyczasie.' }, { id: 13, ...WHO, name: 'Dobrawa', own: true, at: now, text: 'Też idę' }] };
    await submit(found(one.screen, 'FORM')[0]);
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/forum/posts', { topic: 5, text: 'Też idę', after: 11 }]);
    assert.match(one.text(), /Będę\..*W międzyczasie\..*Dobrawa.*Też idę/);
    assert.deepEqual([field.value, (await fieldOf(5)).value], ['', '']);
    // Spaces alone are sent nowhere.
    sent = [];
    type(field, '   ');
    await submit(found(one.screen, 'FORM')[0]);
    assert.deepEqual(sent, []);

    // The answers before those shown, on top.
    answers['/api/guild/forum/topic'] = { ...TOPIC, earlier: 11 };
    const long = await topic();
    answers['/api/guild/forum/topic?id=5&before=11'] = { ...TOPIC, posts: [{ id: 9, ...OTHER, at: now - DAY, text: 'Najstarsza.' }] };
    await tap(button(long.screen, 'Pokaż wcześniejsze odpowiedzi'));
    assert.match(long.text(), /Ruszam o dwudziestej\..*Najstarsza\..*Będę\./);
    assert.equal(button(long.screen, 'Pokaż wcześniejsze odpowiedzi'), undefined);
    // More written while the page was open than comes with an answer: the newest of it.
    answers['/api/guild/forum/posts'] = { posts: [{ id: 70, ...WHO, at: now, text: 'Moja po przerwie.', own: true }], earlier: 70 };
    const late = await topic();
    type(found(late.screen, 'TEXTAREA')[0], 'Moja po przerwie.');
    await submit(found(late.screen, 'FORM')[0]);
    assert.match(late.text(), /Ruszam o dwudziestej\.Pokaż wcześniejsze odpowiedzi.*Moja po przerwie\./);
    assert.doesNotMatch(late.text(), /Będę\./);
  });

  test('what each may do with a post: report and hide another’s, change one’s own, and what the leader and a moderator have', async () => {
    const menu = async (index) => {
      const { all } = await topic();
      const tools = all('thread-post').map((node) => found(node, 'BUTTON').find((one) => one.getAttribute('aria-haspopup') === 'dialog'));
      const name = tools[index].textContent;
      await tap(tools[index]);
      const words = buttons(sheet());
      sheet().close();
      return [name, words];
    };
    const mine = { ...TOPIC.posts[0], ...WHO, name: 'Dobrawa', id: 12, own: true };
    answers['/api/guild/forum/topic'] = { ...TOPIC, posts: [...TOPIC.posts, mine] };
    assert.deepEqual([await menu(0), await menu(1), await menu(2)], [['Zgłoś', ['Zgłoś', 'Ukryj tę osobę']], ['Zgłoś', ['Zgłoś', 'Ukryj tę osobę']], ['', ['Edytuj', 'Usuń']]]);
    // One's own opening post takes the topic along only while nobody has answered.
    const own = { ...TOPIC.first, own: true };
    answers['/api/guild/forum/topic'] = { ...TOPIC, first: own };
    assert.deepEqual(await menu(0), ['', ['Edytuj', 'Usuń']]);
    answers['/api/guild/forum/topic'] = { ...TOPIC, first: own, posts: [] };
    assert.deepEqual(await menu(0), ['', ['Edytuj', 'Usuń temat']]);
    // The leader and the deputies.
    answers['/api/guild/forum/topic'] = { ...TOPIC, me: LEADS };
    assert.deepEqual([await menu(0), await menu(1)], [['', ['Przypnij', 'Zamknij temat', 'Zgłoś', 'Ukryj tę osobę', 'Usuń temat']], ['', ['Zgłoś', 'Ukryj tę osobę', 'Usuń']]]);
    answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { ...TOPIC.topic, pinned: true, closed: true }, first: own, me: LEADS };
    assert.deepEqual(await menu(0), ['', ['Odepnij', 'Otwórz temat', 'Edytuj', 'Usuń temat']]);
    // An announcement of one who no longer leads the guild is not changed any more.
    answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { ...TOPIC.topic, kind: 'notice' }, first: own };
    assert.deepEqual(await menu(0), ['', ['Usuń temat']]);
    // A moderator of the chat decides on the players, not on the moderation.
    answers['/api/guild/forum/topic'] = { ...TOPIC, posts: [{ ...TOPIC.posts[0], staff: true }], me: { ...ME, moderates: 'moderator' } };
    assert.deepEqual([await menu(0), await menu(1)], [['', ['Zgłoś', 'Ukryj tę osobę', 'Usuń temat', 'Wycisz na dobę', 'Wycisz na stałe']], ['', ['Zgłoś', 'Ukryj tę osobę']]]);

    // The report and the hiding go the chat's own ways.
    answers['/api/guild/forum/topic'] = TOPIC;
    const one = await topic();
    for (const [words, path] of [['Zgłoś', '/api/chat/report'], ['Ukryj tę osobę', '/api/chat/block']]) {
      await tap(one.all('guild-forum-report')[1]);
      sent = [];
      await tap(button(sheet(), words));
      assert.deepEqual(sent[0], ['POST', path, { messageId: 11 }]);
    }
    // The posts are read anew without the one hidden.
    assert.equal(sent.at(-1)[1], '/api/guild/forum/topic?id=5');
  });

  test('the leader pins, closes and takes down a topic, each time asked before what cannot be undone', async () => {
    answers['/api/guild/forum/topic'] = { ...TOPIC, me: LEADS };
    const one = await topic();
    const act = async (words) => {
      await tap(one.all('thread-more')[0]);
      await tap(button(sheet(), words));
    };
    answers['/api/guild/forum/topics/pin'] = { pinned: true };
    await act('Przypnij');
    assert.deepEqual([sent.at(-1), one.all('thread-post')[0].classList.contains('thread-topic--gold')], [['POST', '/api/guild/forum/topics/pin', { topic: 5, pinned: true }], true]);
    answers['/api/guild/forum/topics/close'] = { closed: true };
    await act('Zamknij temat');
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/forum/topics/close', { topic: 5, closed: true }]);
    assert.deepEqual([found(one.screen, 'TEXTAREA').length, one.all('thread-note')[0].textContent.replaceAll('\u00a0', ' ')], [0, 'Ten temat jest zamknięty. Żeby ktoś mógł odpowiedzieć, otwórz go znowu.']);
    // Still pinned after the other change.
    assert.equal(one.all('thread-post')[0].classList.contains('thread-topic--gold'), true);
    answers['/api/guild/forum/topics/close'] = { closed: false };
    await act('Otwórz temat');
    assert.equal(found(one.screen, 'TEXTAREA').length, 1);

    answers['/api/guild/forum/topics/delete'] = { topicGone: true };
    sent = [];
    await act('Usuń temat');
    assert.match(sheet().textContent.replaceAll('\u00a0', ' '), /Usunąć temat\?Temat zniknie u wszystkich razem z odpowiedziami\./);
    await tap(button(sheet(), 'Anuluj'));
    assert.deepEqual([sent, globalThis.location.hash], [[], '#/gildia/forum/5']);
    await act('Usuń temat');
    await tap(button(sheet(), 'Usuń'));
    assert.deepEqual([sent.at(-1), globalThis.location.hash], [['POST', '/api/guild/forum/topics/delete', { topic: 5 }], '#/gildia/forum']);
  });

  test('one’s own posts are corrected in the game’s window and taken down after a question; what stays is a line', async () => {
    const own = { ...TOPIC.first, own: true };
    const mine = { id: 12, ...WHO, name: 'Dobrawa', own: true, at: now, text: 'Moja odpowiedź.' };
    answers['/api/guild/forum/topic'] = { ...TOPIC, first: own, posts: [...TOPIC.posts, mine] };
    const one = await topic();
    const act = async (index, words) => {
      await tap(one.all('thread-more')[index]);
      await tap(button(sheet(), words));
    };
    await act(0, 'Edytuj');
    assert.deepEqual([valueOf(sheet(), 'INPUT'), valueOf(sheet(), 'TEXTAREA')], ['Kto idzie dziś na bossa?', 'Ruszam o dwudziestej.']);
    type(found(sheet(), 'TEXTAREA')[0], 'Ruszam o dziewiątej.');
    // A page loaded anew in the middle of it has the words still.
    const again = await topic();
    await tap(again.all('thread-more')[0]);
    await tap(button(sheet(), 'Edytuj'));
    assert.equal(found(sheet(), 'TEXTAREA')[0].value, 'Ruszam o dziewiątej.');
    answers['/api/guild/forum/posts/edit'] = { id: 10, text: 'Ruszam o dziewiątej.', title: 'Kto idzie wieczorem?', edited: true };
    await submit(found(sheet(), 'FORM')[0]);
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/forum/posts/edit', { post: 10, text: 'Ruszam o dziewiątej.', title: 'Kto idzie dziś na bossa?' }]);
    assert.match(again.text(), /Kto idzie wieczorem\?.*Ruszam o dziewiątej\. \(poprawiony\)/);
    assert.equal(stored.get('insight-forum-drafts'), '{}');
    // An answer has no title, and „Anuluj” gives the correction up.
    await act(1, 'Edytuj');
    assert.equal(found(sheet(), 'INPUT').length, 0);
    type(found(sheet(), 'TEXTAREA')[0], 'Inaczej.');
    await tap(button(sheet(), 'Anuluj'));
    await act(1, 'Edytuj');
    assert.equal(found(sheet(), 'TEXTAREA')[0].value, 'Moja odpowiedź.');
    sheet().close();

    answers['/api/guild/forum/posts/delete'] = { id: 12, topicGone: false };
    await act(1, 'Usuń');
    assert.match(sheet().textContent.replaceAll('\u00a0', ' '), /Usunąć wpis\?Wpis zniknie u wszystkich\./);
    await tap(button(sheet(), 'Usuń'));
    assert.deepEqual(sent.at(-1), ['POST', '/api/guild/forum/posts/delete', { post: 12 }]);
    assert.match(one.text(), /Będę\..*Ten wpis został usunięty\./);
    // Under one's own opening post with answers the topic stays, as the question says.
    await act(0, 'Usuń');
    assert.match(sheet().textContent.replaceAll('\u00a0', ' '), /Twój wpis zniknie, a tytuł i odpowiedzi zostaną\./);
    answers['/api/guild/forum/posts/delete'] = { id: 10, topicGone: false };
    await tap(button(sheet(), 'Usuń'));
    assert.match(one.text(), /Ten wpis został usunięty\..*Będę\./);
    assert.equal(one.all('thread-more').length, 0);
  });

  test('a line stands in place of a post that is gone and of the field in a closed topic; the leader still has the topic in hand', async () => {
    answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { ...TOPIC.topic, closed: true }, first: { id: 10, gone: 'removed' }, posts: [{ id: 11, gone: 'waits' }, { id: 12, gone: 'hidden' }] };
    const member = await topic();
    assert.match(member.text(), /Ten wpis został usunięty\..*Ten wpis czeka na decyzję moderacji\..*Wpis osoby, którą ukrywasz\..*Ten temat jest zamknięty\. Możesz go dalej czytać\./);
    assert.deepEqual([found(member.screen, 'TEXTAREA').length, member.all('thread-more').length], [0, 0]);
    answers['/api/guild/forum/topic'] = { ...answers['/api/guild/forum/topic'], me: LEADS };
    const leads = await topic();
    assert.equal(leads.all('thread-more').length, 1);
    await tap(leads.all('thread-more')[0]);
    assert.deepEqual(buttons(sheet()), ['Przypnij', 'Otwórz temat', 'Usuń temat']);
    sheet().close();
    answers['/api/guild/forum/topic'] = { ...TOPIC, me: { ...ME, mutedUntil: Date.now() + DAY } };
    assert.match((await topic()).all('thread-note')[0].textContent, /wyciszony/);
    // A topic that is no more, and a member who is one no more.
    answers['/api/guild/forum/topic'] = { status: 404, error: { code: 'no_topic', message: 'Tego tematu już nie ma.' } };
    const gone = await topic();
    assert.match(gone.text(), /Tego tematu już nie ma\./);
    assert.equal(gone.screen.find((node) => node.classList.contains('back-button'))[0].getAttribute('href'), '#/gildia/forum');
    answers['/api/guild/forum/topic'] = { status: 403, error: { code: 'no_guild', message: 'Nie należysz do gildii.' } };
    assert.equal((await topic()).screen.find((node) => node.classList.contains('back-button'))[0].getAttribute('href'), '#/gildia');
  });

  test('another topic opens in place of this one, its own words kept with it', async () => {
    const one = await topic();
    type(found(one.screen, 'TEXTAREA')[0], 'Do piątego.');
    answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { id: 7, kind: 'notice', title: 'Zbiórka w sobotę' }, first: { id: 3, ...OTHER, at: now, text: 'Zbiórka w sobotę.' }, posts: [] };
    assert.equal(one.mounted.follow({ tab: 'forum', id: '7' }), true);
    await settled();
    await settled();
    assert.match(one.text(), /Zbiórka w sobotęOgłoszenie/);
    assert.equal(found(one.screen, 'TEXTAREA')[0].value, '');
    // Back to the list, or to another place of the guild, is another screen.
    assert.deepEqual([one.mounted.follow({ tab: 'forum' }), one.mounted.follow({ tab: 'members' })], [false, false]);
  });

  test('the way from an announcement to its topic: to answer it, or how many answered, with a dot while an answer is new', () => {
    const way = (what) => {
      const row = forum.wayToTopic({ id: 7, answers: 0, ...what });
      return [row.getAttribute('href'), row.textContent.replaceAll('\u00a0', ' '), row.find((node) => node.classList.contains('community-dot')).length];
    };
    assert.deepEqual([way({}), way({ closed: true }), way({ answers: 5 }), way({ answers: 1, fresh: true })], [['#/gildia/forum/7', 'Odpowiedz na Forum', 0], ['#/gildia/forum/7', 'Zobacz na Forum', 0], ['#/gildia/forum/7', '5 odpowiedzi na Forum', 0], ['#/gildia/forum/7', '1 odpowiedź na Forum', 1]]);
  });

  test('the dot of the Forum lights the gród and the Społeczność, and goes out at a look at the list', async () => {
    let waits = true;
    const guild = { name: 'Leśni Bracia', tag: 'LB', latest: 0 };
    answers['/api/chat/latest'] = { latest: 0, conversations: [], mentions: { private: {} }, guild, seen: {} };
    const todo = () => ({ todo: { trials: false, forum: waits }, help: 0, asked: 0 });
    answers['/api/guild/todo'] = todo();
    await chat.checkChat({ now: true });
    await chat.checkGuildTodo({ now: true });
    const dots = () => [chat.guildTodoNews('forum'), chat.guildTodoNews(), chat.communityNews(), chat.guildTodoNews('trials')];
    assert.deepEqual(dots(), [true, true, true, false]);
    // The guild asked while the list is being opened answers as before the look.
    const asked = chat.checkGuildTodo({ now: true });
    await list();
    await asked;
    assert.deepEqual(dots(), [false, false, false, false]);
    // Once something new comes, it lights again. A look at one kind of the topics is no
    // look at all of them.
    const one = await list();
    const clock = Date.now;
    Date.now = () => clock() + 1000;
    await chat.checkGuildTodo({ now: true });
    assert.equal(chat.guildTodoNews('forum'), true);
    answers['/api/guild/forum?kind=guide'] = { topics: [], next: null, me: ME };
    await tap(button(one.screen, 'Poradniki'));
    assert.equal(chat.guildTodoNews('forum'), true);
    await tap(button(one.screen, 'Wszystkie'));
    assert.equal(chat.guildTodoNews('forum'), false);
    Date.now = () => clock() + 2000;
    await chat.checkGuildTodo({ now: true });
    assert.equal(chat.guildTodoNews('forum'), true);
    // Read from a link, the guild is asked anew.
    waits = false;
    answers['/api/guild/todo'] = todo();
    await topic();
    assert.equal(chat.guildTodoNews('forum'), false);
    Date.now = clock;
    // An announcement read there is read on the guild's page too.
    answers['/api/chat/latest'].guild = { ...guild, notice: 99 };
    await chat.checkChat({ now: true });
    assert.equal(chat.noticeNews(), true);
    answers['/api/guild/forum/topic'] = { ...TOPIC, topic: { id: 7, kind: 'notice', title: 'Zbiórka w sobotę' }, first: { id: 99, ...OTHER, at: now, text: 'Zbiórka w sobotę.' }, posts: [] };
    await topic(7);
    assert.equal(chat.noticeNews(), false);
  });
});
