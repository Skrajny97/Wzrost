// The talks with the author and the votes of „Autorski Wgląd” on the page
// (src/client/screens/insight-talks.js, insight-news.js): what each reader may
// do there, the author's posts in gold and without a character's name, the line
// over what is new, a post's sheet, and a vote whose shares show only after
// one's own. On just enough of a page (helpers/narrator-page.js); the names are
// synthetic.

import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

describe('Rozmowy z autorem na stronie', () => {
  const page = narratorPage();
  const ME = { writes: true, author: false, moderates: null, rulesAccepted: true, mutedUntil: null, title: { min: 3, max: 80 }, post: 2000 };
  const AUTHOR = { ...ME, author: true, moderates: 'admin', post: 5000 };
  const LOOK = { classId: 'mage', appearance: 'female', skin: 'light', evolution: null };
  const WHO = { name: 'Radomira', nameColor: null, look: LOOK };
  const TOPIC = { id: 5, title: 'Łowienie ryb w Stawie', ...WHO, answers: 2, at: Date.now(), answered: true, fresh: true };
  const POSTS = [{ id: 11, author: true, at: Date.now(), text: 'Podoba mi się.' }, { id: 12, ...WHO, name: 'Mirogniew', role: 'moderator', at: Date.now(), text: 'Karp i szczupak.' }];
  const VOTE = { id: 3, title: 'Co złowimy?', words: '', scene: 'art/places/arena', endsAt: Date.now() + 86400000, open: true, mine: null, choices: [{ name: 'Ryby', text: 'Nowe potrawy.', art: ['art/fish/golden-carp'] }, { name: 'Skrzynki', text: '', art: [] }] };
  let state;
  let kept;
  let sent;
  let answers;

  before(async () => {
    await page.ready;
    ({ state } = page);
    // What the game's page has and the narrator's does without.
    Object.assign(globalThis.Node.prototype, {
      replaceWith(node) {
        this.before(node);
        this.remove();
      },
      scrollIntoView() {},
    });
    Object.defineProperty(globalThis.Node.prototype, 'lastElementChild', { get() { return this.children.at(-1) ?? null; }, configurable: true });
    globalThis.HTMLElement ??= class {};
    // The game's one sheet (index.html's #sheet), found as the page finds it.
    const dialog = globalThis.document.createElement('dialog');
    globalThis.document.body.append(dialog);
    page.places.set('#sheet', [dialog]);
    kept = { fetch: globalThis.fetch, content: state.content, character: state.character };
    state.content = { ...state.content, chat: { maxLength: 500, adminMaxLength: 5000, linkMaxLength: 6000, rules: [{ name: 'Z szacunkiem', art: 'icons/guild-help', text: 'Pisz z szacunkiem.' }] } };
    state.character = { id: 1, name: 'Dobrawa', level: 30, tutorial: null, features: [] };
    globalThis.fetch = async (path, options) => {
      sent.push([options.method, String(path), options.body ? JSON.parse(options.body) : undefined]);
      const [start] = Object.keys(answers).filter((one) => String(path).startsWith(one)).sort((one, other) => other.length - one.length);
      const { status = 200, ...answer } = answers[start] ?? {};
      return new Response(JSON.stringify(answer), { status });
    };
  });
  after(() => {
    globalThis.fetch = kept.fetch;
    state.content = kept.content;
    state.character = kept.character;
  });
  beforeEach(() => {
    sent = [];
    globalThis.location.hash = '#/wglad';
    answers = {
      '/api/insight/talks': { section: 'ideas', topics: [TOPIC, { id: 4, title: 'Muzyka', answers: 0, at: Date.now() - 86400000, closed: true }], next: null, waits: { ideas: false, news: false, votes: true }, me: { ...ME, opens: true } },
      '/api/insight/topic': { topic: { id: 5, section: 'ideas', title: TOPIC.title }, first: { id: 10, ...WHO, at: Date.now() - 86400000, text: 'Staw stoi w Obozie.' }, posts: POSTS, earlier: false, seen: 11, me: { ...ME, answers: true } },
      '/api/insight/votes': { votes: [VOTE, { ...VOTE, id: 2, title: 'Stare', open: false, mine: 1 }].map(({ words, choices, ...vote }) => vote), waits: {}, me: ME },
      '/api/insight/vote': { vote: VOTE, me: ME },
    };
  });

  // A screen at its address, as app.js opens it.
  const open = async (params = {}) => {
    const { mountInsightTalks } = await import('../src/client/screens/insight-talks.js');
    const screen = globalThis.document.createElement('main');
    globalThis.document.body.append(screen);
    const mounted = mountInsightTalks(screen, { params });
    await settled();
    await settled();
    return { screen, mounted, all: (name) => screen.find((node) => node.classList.contains(name)), text: () => screen.textContent.replaceAll('\u00a0', ' ') };
  };
  const tap = async (node) => {
    node.click();
    await settled();
    await settled();
  };
  const sheet = () => globalThis.document.body.find((node) => node.tagName === 'DIALOG' && node.open).at(-1);
  const buttons = (root) => root.find((node) => node.tagName === 'BUTTON').map((node) => node.textContent).filter(Boolean);
  const button = (root, words) => root.find((node) => node.tagName === 'BUTTON' && node.textContent === words)[0];

  test('the list: who, how many answers and when, the marks, and the button only of one who may open a topic', async () => {
    const { all, text } = await open();
    assert.deepEqual(sent, [['GET', '/api/insight/talks?section=ideas', undefined]]);
    assert.deepEqual(all('thread-topic').map((node) => node.getAttribute('href')), ['#/wglad/temat/5', '#/wglad/temat/4']);
    assert.match(text(), /Radomira · 2 odpowiedzi · dziś, \d+:\d\d.*Autor odpisał.*Muzyka.*postać usunięta · 0 odpowiedzi · wczoraj.*Zamknięty/);
    // New: one of the topics and the tab of the votes.
    assert.equal(all('community-dot').length, 2);
    assert.equal(all('thread-add').length, 1);
    answers['/api/insight/talks'] = { ...answers['/api/insight/talks'], next: 4, topics: [TOPIC], me: { ...ME, writes: false, opens: false } };
    const lapsed = await open();
    assert.equal(lapsed.all('thread-add').length, 0);
    // The next page under the first, each topic once.
    answers['/api/insight/talks?section=ideas&before=4'] = { ...answers['/api/insight/talks'], next: null, topics: [TOPIC, { ...TOPIC, id: 3, title: 'Starszy' }] };
    await tap(button(lapsed.screen, 'Pokaż starsze'));
    assert.deepEqual(lapsed.all('thread-topic').map((node) => node.getAttribute('href')), ['#/wglad/temat/5', '#/wglad/temat/3']);
    assert.equal(button(lapsed.screen, 'Pokaż starsze'), undefined);
  });

  // The author, 28.12.2026 (3761): „gracze mogli tylko w Pomysłach tworzyć tematy,
  // w Zapowiedziach i Głosowaniach nie”.
  test('a subscriber begins something only in the Pomysły; the Zapowiedzi and the votes, empty or not, have no button of that, and the author has one in each', async () => {
    const lists = [[{}, 'Nowy temat'], [{ page: 'zapowiedzi' }, 'Nowa zapowiedź'], [{ page: 'glosowania' }, 'Nowe głosowanie']];
    const rules = { title: { min: 3, max: 80 }, words: 500, choices: { min: 2, max: 4 }, days: { min: 1, max: 14 }, scenes: ['art/places/arena'] };
    const say = (me, topics, votes, make) => {
      answers['/api/insight/talks?section=ideas'] = { section: 'ideas', topics, next: null, waits: {}, me: { ...me, opens: true } };
      answers['/api/insight/talks?section=news'] = { section: 'news', topics, next: null, waits: {}, me: { ...me, opens: me.author } };
      answers['/api/insight/votes'] = { votes, waits: {}, me, ...(make && { make }) };
    };
    for (const [topics, votes] of [[[], []], [[TOPIC], [VOTE]]]) {
      say(ME, topics, votes);
      const shown = [];
      for (const [params] of lists) {
        const { screen, all } = await open(params);
        shown.push(all('thread-add').map((node) => node.textContent));
        for (const words of ['Nowa zapowiedź', 'Nowe głosowanie']) assert.ok(!screen.textContent.includes(words), `${words}: ${screen.textContent}`);
      }
      assert.deepEqual(shown, [['Nowy temat'], [], []]);
      say(AUTHOR, topics, votes, rules);
      for (const [params, words] of lists) assert.deepEqual((await open(params)).all('thread-add').map((node) => node.textContent), [words]);
    }
    // An empty list says what it waits for, in the look of the page.
    say(ME, [], []);
    const empty = [];
    for (const [params] of lists) empty.push((await open(params)).all('insight-none').map((node) => node.textContent.replaceAll('\u00a0', ' ')).join());
    assert.deepEqual(empty, ['Nie ma jeszcze tematówZacznij od swojego pomysłu.', 'Nie ma jeszcze zapowiedziGdy autor coś zapowie, zobaczysz to tutaj.', 'Nie ma jeszcze głosowańPierwsze pojawi się, gdy autor zacznie nowy moduł.']);
  });

  test('a topic: the author in gold without a name, the line over what is new, and an answer sent after the last post', async () => {
    const { screen, all, text } = await open({ page: 'temat', id: '5' });
    assert.match(text(), /Radomirawczoraj, \d+:\d\d.*Staw stoi w Obozie\..*Autor grydziś, \d+:\d\d.*Podoba mi się\..*Nowe odpowiedzi.*Mirogniew\(moderator\)dziś, \d+:\d\dKarp i szczupak\./);
    assert.deepEqual([all('insight-post--author').length, all('thread-new').length], [1, 1]);
    // Nothing to report or to hide on the author's own words.
    assert.equal(all('thread-more').length, 2);
    const [field] = screen.find((node) => node.tagName === 'TEXTAREA');
    field.value = 'Dzięki!';
    answers['/api/insight/posts'] = { posts: [{ id: 13, ...WHO, name: 'Dobrawa', own: true, editable: true, at: Date.now(), text: 'Dzięki!' }] };
    const [form] = screen.find((node) => node.tagName === 'FORM');
    for (const listener of form.listeners.submit) listener({ preventDefault() {}, currentTarget: form });
    await settled();
    assert.deepEqual(sent.at(-1), ['POST', '/api/insight/posts', { topic: 5, text: 'Dzięki!', after: 12 }]);
    assert.match(text(), /Dobrawa.*Dzięki!/);
    assert.equal(field.value, '');

    // What is typed and not sent waits for the next visit, under its own topic.
    const fieldOf = async (id) => {
      answers['/api/insight/topic'].topic.id = Number(id);
      return (await open({ page: 'temat', id })).screen.find((node) => node.tagName === 'TEXTAREA')[0];
    };
    field.value = 'Jeszcze jed';
    field.dispatchEvent({ type: 'input' });
    assert.deepEqual([(await fieldOf('6')).value, (await fieldOf('5')).value], ['', 'Jeszcze jed']);
  });

  test('the sheet of a post: someone else’s, one’s own, the moderation’s and the author’s', async () => {
    const menu = async (index) => {
      const { all } = await open({ page: 'temat', id: '5' });
      await tap(all('thread-more')[index]);
      const words = buttons(sheet());
      sheet().close();
      return words;
    };
    const topic = answers['/api/insight/topic'];
    assert.deepEqual(await menu(0), ['Zgłoś', 'Ukryj tę osobę']);
    const mine = { ...topic.first, own: true };
    answers['/api/insight/topic'] = { ...topic, first: { ...mine, editable: true } };
    assert.deepEqual(await menu(0), ['Popraw', 'Usuń']);
    answers['/api/insight/topic'] = { ...topic, first: mine };
    assert.deepEqual(await menu(0), ['Usuń']);
    // A moderator decides on the players only, the author on anyone and on the topic.
    answers['/api/insight/topic'] = { ...topic, me: { ...topic.me, moderates: 'moderator' } };
    assert.deepEqual([await menu(0), await menu(1)], [['Zgłoś', 'Ukryj tę osobę', 'Usuń temat', 'Wycisz na dobę', 'Wycisz na stałe'], ['Zgłoś', 'Ukryj tę osobę']]);
    answers['/api/insight/topic'] = { ...topic, me: { ...AUTHOR, answers: true } };
    assert.deepEqual([await menu(0), await menu(1)], [['Zgłoś', 'Ukryj tę osobę', 'Zamknij temat', 'Usuń temat', 'Wycisz na dobę', 'Wycisz na stałe'], ['Zgłoś', 'Ukryj tę osobę', 'Usuń wpis', 'Wycisz na dobę', 'Wycisz na stałe']]);
  });

  test('a line stands in place of a post that is gone, and in place of the field for one who may not write', async () => {
    const topic = answers['/api/insight/topic'];
    answers['/api/insight/topic'] = { ...topic, first: { id: 10, gone: 'hidden' }, posts: [{ id: 11, gone: 'removed' }, { id: 12, gone: 'waits' }] };
    const gone = await open({ page: 'temat', id: '5' });
    assert.match(gone.text(), /Wpis osoby, którą ukrywasz\..*Ten wpis został usunięty\..*Ten wpis czeka na decyzję moderacji\./);
    const foot = async (topicNow, me) => {
      answers['/api/insight/topic'] = { ...topic, topic: { ...topic.topic, ...topicNow }, me: { ...topic.me, ...me } };
      const { screen, all, text } = await open({ page: 'temat', id: '5' });
      return [screen.find((node) => node.tagName === 'TEXTAREA').length, all('thread-note').length > 0 && all('thread-note')[0].textContent.replaceAll('\u00a0', ' '), text().includes('Przedłuż')];
    };
    assert.deepEqual(await foot({}, { writes: false, answers: false }), [0, 'Twój Autorski Wgląd się skończył. Możesz dalej czytać, a pisać znowu, gdy go przedłużysz.', true]);
    assert.deepEqual(await foot({ closed: true }, { answers: false }), [0, 'Autor zamknął ten temat. Możesz go dalej czytać.', false]);
    assert.deepEqual(await foot({ closed: true }, { ...AUTHOR, answers: true }), [1, false, false]);
    assert.deepEqual(await foot({ section: 'news' }, { answers: false }), [0, 'Zapowiedzi pisze tylko autor gry. Swoje pomysły dodasz w zakładce „Pomysły”.', false]);
    assert.match((await foot({}, { mutedUntil: Date.now() + 86400000 }))[1], /^Czat jest dla Ciebie wyciszony/);
  });

  test('the first post waits for the chat’s rules, and one who has no subscription gets the way to it', async () => {
    answers['/api/insight/talks'].me = { ...ME, rulesAccepted: false, opens: true };
    const { all } = await open();
    await tap(all('thread-add')[0]);
    assert.match(sheet().textContent.replaceAll('\u00a0', ' '), /Zasady czatu.*Pisz z szacunkiem\./);
    await tap(button(sheet(), 'Akceptuję zasady czatu'));
    assert.deepEqual(sent.at(-1), ['POST', '/api/insight/rules', {}]);
    assert.match(sheet().textContent, /Nowy temat.*Tytuł.*Twój pomysł/);
    sheet().close();
    // One silenced in the chat hears it before writing anything.
    answers['/api/insight/talks'].me = { ...ME, mutedUntil: Date.now() + 86400000, opens: true };
    const silenced = await open();
    await tap(silenced.all('thread-add')[0]);
    assert.equal(sheet(), undefined);
    assert.match(page.toastBox.textContent, /^Czat jest dla Ciebie wyciszony/);

    answers['/api/insight/talks'] = { status: 403, error: { code: 'no_insight', message: 'Rozmowy są dla wspierających.' } };
    const stranger = await open();
    assert.match(stranger.text(), /Rozmowy są dla wspierających\./);
    assert.equal(stranger.all('insight-way-in')[0].getAttribute('href'), '#/sklep/wglad');
  });

  test('a vote: no share before one’s own, then all of them; another choice hides them until it is sent; over, it only shows', async () => {
    const { screen, all, text } = await open({ page: 'glosowanie', id: '3' });
    assert.deepEqual([all('insight-share').length, button(screen, 'Głosuj').getAttribute('disabled')], [0, '']);
    await tap(all('insight-choose')[1]);
    assert.equal(all('insight-choose')[1].getAttribute('aria-checked'), 'true');
    assert.deepEqual(all('insight-choice').map((node) => node.classList.contains('insight-choice--on')), [false, true]);
    const cast = { vote: { ...VOTE, mine: 1, votes: 3, choices: VOTE.choices.map((choice, index) => ({ ...choice, share: [33, 67][index] })) }, me: ME };
    answers['/api/insight/vote'] = cast;
    await tap(button(screen, 'Głosuj'));
    assert.deepEqual(sent.at(-1), ['POST', '/api/insight/vote', { id: 3, choice: 1 }]);
    assert.match(text(), /Ryby.*33%.*SkrzynkiTwój głos.*67%.*3 głosy/);
    assert.equal(button(screen, 'Głosuj'), undefined);
    await tap(all('insight-choose')[0]);
    assert.deepEqual([all('insight-share').length, button(screen, 'Głosuj').getAttribute('disabled')], [0, null]);
    await tap(all('insight-choose')[1]);
    assert.equal(all('insight-share').length, 2);

    answers['/api/insight/vote'] = { ...cast, vote: { ...cast.vote, open: false } };
    const over = await open({ page: 'glosowanie', id: '3' });
    assert.match(over.text(), /Głosowanie zakończyło się/);
    assert.ok(over.all('insight-choose').every((node) => node.tagName === 'DIV'));
    const list = await open({ page: 'glosowania' });
    assert.match(list.text(), /Co złowimy\?.*Trwa do .*Zagłosuj.*Stare.*Zakończone .*Twój głos: B/);
  });

  test('the author’s pictures from his phone stand large by a choice, over the vote and under his post, and only he picks any', async () => {
    const PHONE = `phone/${'ab'.repeat(16)}-96x128`;
    const from = `/api/insight/picture?id=${'ab'.repeat(16)}`;
    const own = { ...VOTE, scene: PHONE, choices: VOTE.choices.map((choice, index) => ({ ...choice, art: index === 0 ? [PHONE, 'art/omens/star'] : [] })) };
    answers['/api/insight/vote'] = { vote: own, me: ME };
    const vote = await open({ page: 'glosowanie', id: '3' });
    const pictures = vote.all('insight-picture');
    assert.deepEqual(pictures.map((image) => [image.getAttribute('src'), Number(image.getAttribute('width')), Number(image.getAttribute('height'))]), [[from, 96, 128]]);
    // In the choice's frame, out of the button that chooses it: a tap on it opens it.
    assert.ok(pictures[0].parentNode.parentNode.parentNode.classList.contains('insight-choice'));
    await tap(vote.all('insight-open')[0]);
    assert.equal(vote.all('insight-choose')[0].getAttribute('aria-checked'), 'false');
    // The game's own stays small, by the letter.
    assert.deepEqual(vote.all('insight-choice-art')[0].find((node) => node.tagName === 'IMG').map((image) => image.getAttribute('src')), ['/art/omens/star.png']);
    assert.equal(vote.all('insight-pond--own').length, 1);

    const { topic, first, posts, ...rest } = answers['/api/insight/topic'];
    const seen = { ...rest, topic, first, posts: posts.map((post) => (post.author ? { ...post, pictures: [PHONE, PHONE] } : post)) };
    answers['/api/insight/topic'] = seen;
    const reader = await open({ page: 'temat', id: '5' });
    assert.deepEqual([reader.all('insight-picture').length, reader.all('insight-pictures--2').length, reader.all('insight-phone').length], [2, 1, 0]);
    answers['/api/insight/topic'] = { ...seen, topic: { ...topic, id: 7 }, me: { ...AUTHOR, answers: true, pictures: 6 } };
    assert.equal((await open({ page: 'temat', id: '7' })).all('insight-phone').length, 1);
  });

  test('the dot of the Sklep Systemu says what waits, and goes out as the player opens that place', async () => {
    const { insightHeard, insightWaits, insightWords } = await import('../src/client/insight-news.js');
    insightHeard('answer');
    assert.match(insightWords(), /autor gry odpisał w Twoim temacie/);
    await open();
    assert.equal(insightWaits(), 'answer');
    await open({ page: 'temat', id: '5' });
    assert.deepEqual([insightWaits(), insightWords()], [null, null]);
    insightHeard('vote');
    await open({ page: 'glosowania' });
    assert.equal(insightWaits(), null);
    insightHeard(undefined);
    assert.equal(insightWaits(), null);
  });
});
