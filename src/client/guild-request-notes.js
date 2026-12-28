// The Prośby Gildii on the guild's Tablica in squares and notes (guild-notice-
// board.js; NOTICE_TILES): the character's own request as the golden note, with the
// gifts not thanked for yet and "Podziękuj", or in its place "Poproś gildię" or when
// it may ask again; under it a note for each of the others' requests, with the face
// of who asks, the goods, how much of them is there already, what this character has
// and "Pomóż", those it can give to first. "Pomóż" gives nothing by itself: as a tap
// on the note, it opens the whole of it, with how many to give and "Daj" (the author,
// 28.12.2026: „Przycisk nie powinien mówić "daj x", bo to mylące, a raczej "Pomóż" i
// wtedy otwierać kartę wyboru ile dajemy sztuk.”). A tap on the own note opens all its
// gifts and "Wycofaj". Under the board the "Dobroczyńcy tygodnia" and "Jak to
// działa?", each a tap away.
//
// The same answers of the server as the tab of before (guild-requests.js), its words
// (data/guilds.json, requests.texts) and a few of the board's own (board.notice.texts).

import { heroArt, pantrySprite, scrollArt } from './art.js';
import { fxOrderDelivered, noteHanging, pinNotes } from './board-fx.js';
import { checkGuildTodo, onChatNews, requestNews, requestsSeen } from './chat-news.js';
import { h, icon } from './dom.js';
import { dateTimeFormat, formatNumber, plural } from './format.js';
import { openAskSheet } from './guild-requests.js';
import { wayButton } from './guild-trial-notes.js';
import { roundFace } from './guild-trips.js';
import { t } from './i18n.js';
import { countLine, emptyPlace, fact, fillBar, framed, noteCard, noteWindow, stepper } from './note-board.js';
import { orderArt } from './order-notes.js';
import { openProfile } from './profile.js';
import { sharp } from './sharp.js';
import { call, state } from './state.js';
import { thingFacts } from './thing-card.js';
import { closeSheet, confirmAction, toast, withButton } from './ui.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// The picture of goods, and the colour of their rarity round it.
const goodsArt = ({ kind, key }) => (kind === 'scroll' ? sharp(scrollArt(key, 32)) : kind === 'pantry' ? sharp(pantrySprite(key)) : orderArt({ kind, key }));
const rarityOf = ({ rarity }) => state.content.rarities.find((one) => one.id === rarity)?.color ?? null;

/**
 * The Prośby's part of the Tablica: `take(view)` keeps the server's answer and
 * `page()` draws it. `words`: the board's own; `apply`: takes the answer to an
 * action and draws the page again.
 */
export function guildRequests({ words, apply }) {
  let view = null;

  const pieces = (count) => `${formatNumber(count)} ${plural(count, ...view.texts.pieceForms)}`;
  const when = (at) => dateTimeFormat.format(new Date(at));
  const asked = ({ count, goods }) => `${formatNumber(count)}\u00a0× ${goods.name}`;
  const others = () => view.requests.filter((request) => !request.own);
  // The most this character may give, with what the Skrzynia Konta adds (#534), and
  // what the window starts at: its own first, the chest's only without any.
  const mostOf = (request) => Math.max(request.give, request.giveWithChest ?? 0);
  const giftOf = (request) => (request.give > 0 ? request.give : mostOf(request));

  // An action answered with the Prośby anew, its words in a toast.
  async function act(path, body) {
    const answer = await call('POST', path, body);
    checkGuildTodo({ now: true });
    closeSheet();
    apply(answer);
    if (answer.text) toast(answer.text);
  }

  // A name whose tap opens the character's profile.
  const nameButton = (person) =>
    person.name
      ? h('button', { type: 'button', class: 'chat-name', text: person.name, 'aria-label': t('{name}: zobacz postać', { name: person.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(person.name)) })
      : h('span', { text: '?' });
  const faceOf = (person, big = false) => roundFace(person.look ?? null, { big, free: 'person' });

  // --- The character's own request ---

  const thankButton = (gift) =>
    h('button', { type: 'button', class: 'order-button', text: view.texts.thank, onClick: (event) => withButton(event.currentTarget, () => act('/api/guild/requests/thank', { giftId: gift.id })) });
  const giftLine = (gift, name) => [faceOf(gift), h('span', { class: 'notice-gift-words' }, name, h('small', { text: pieces(gift.count) }))];

  // Who gave and was not thanked yet, on the note itself.
  const thanksDue = () => (view.mine?.gifts ?? []).filter((gift) => !gift.thanked);

  function ownNote() {
    const { mine, texts } = view;
    const due = thanksDue();
    return noteCard(
      { id: `own-${mine.id}`, key: `own-${mine.id}-${mine.given}`, look: 'order-note--wide order-note--day notice-note--own', label: [texts.mine, asked(mine), filled(texts.given, { given: formatNumber(mine.given), count: formatNumber(mine.count) }), stateText()].join('. '), open: openOwn },
      [
        h('div', { class: 'order-pics' }, framed(goodsArt(mine.goods), { rarity: rarityOf(mine.goods), mark: mine.state === 'filled' ? 'whole' : null })),
        h(
          'div',
          { class: 'order-text' },
          h('p', { class: 'order-label', text: texts.mine }),
          h('b', { class: 'order-name', text: asked(mine) }),
          fillBar(mine.given, mine.count),
          h('span', { class: 'notice-pair' }, countLine(`${formatNumber(mine.given)} / ${formatNumber(mine.count)}`, mine.given >= mine.count), h('small', { text: stateText() })),
        ),
      ],
      [
        due.length > 0 && h('ul', { class: 'notice-gifts' }, due.map((gift) => h('li', { class: 'notice-gift' }, giftLine(gift, h('b', { text: gift.name ?? '?' })), thankButton(gift)))),
        mine.state !== 'open' && !view.waiting && askLine(),
      ],
    );
  }
  const stateText = () => filled(view.texts.states[view.mine.state], { until: when(view.mine.endsAt) });
  // "Poproś gildię", or when it may ask again, or from which level.
  function askLine() {
    const { texts } = view;
    if (view.locked) return h('p', { class: 'notice-wait', text: texts.level });
    if (view.nextAt) return h('p', { class: 'notice-wait', text: filled(texts.waitNext, { at: when(view.nextAt) }) });
    return h('button', { type: 'button', class: 'order-button order-button--gold', text: texts.ask, onClick: () => openAskSheet({}, apply) });
  }
  const askPlace = () =>
    emptyPlace('order-place--thin notice-ask', sharp(heroArt('benefactor', 32)), h('p', { text: view.texts.intro }), h('div', { class: 'order-do' }, askLine()));

  function openOwn() {
    const { mine, texts } = view;
    const cancel = async () => {
      // One nobody gave anything to goes as if never made: a new one may be made at once.
      const text = mine.given > 0 ? texts.cancelText : texts.cancelTextFree;
      if (!(await confirmAction({ title: texts.cancelTitle, text, confirmLabel: texts.cancel }))) return;
      await act('/api/guild/requests/cancel');
    };
    noteWindow(
      { look: 'day', stage: [goodsArt(mine.goods)], label: texts.mine, title: asked(mine) },
      h('div', { class: 'order-line' }, fillBar(mine.given, mine.count), countLine(filled(texts.given, { given: formatNumber(mine.given), count: formatNumber(mine.count) }), mine.given >= mine.count)),
      fact(stateText()),
      mine.gifts.length === 0
        ? fact(texts.noGifts)
        : h('ul', { class: 'notice-gifts' }, mine.gifts.map((gift) => h('li', { class: 'notice-gift' }, giftLine(gift, nameButton(gift)), gift.thanked ? h('span', { class: 'notice-row-state', text: texts.thanked }) : thankButton(gift)))),
      thingFacts(mine.goods.kind, mine.goods.key),
      mine.state === 'open' && h('button', { type: 'button', class: 'order-button order-button--quiet', text: texts.cancel, onClick: (event) => withButton(event.currentTarget, cancel) }),
    );
  }

  // --- The others' requests ---

  // What it lacks comes out of the Skrzynia Konta, after the game asks.
  async function give(request, count) {
    const { texts } = view;
    const fromChest = count > request.have;
    if (fromChest && !(await confirmAction({ title: texts.chestTitle, text: filled(texts.chestText, { count: formatNumber(count - request.have) }), confirmLabel: texts.chestConfirm }))) return;
    // The note as it hangs, stamped and falling once the last piece is given.
    const hanging = noteHanging(noteId(request));
    await act('/api/guild/requests/give', { requestId: request.id, count, ...(fromChest && { fromChest: true }) });
    if (!view.requests.some((one) => one.id === request.id)) fxOrderDelivered(hanging);
  }
  const noteId = ({ id }) => `request-${id}`;
  // "Pomóż"; dim while it has none of the goods, at hand or in the Skrzynia Konta,
  // and then under the note's own button, so that a tap on it opens the note too.
  function helpButton(request) {
    if (giftOf(request) === 0) return h('button', { type: 'button', class: 'order-button order-button--short', text: words.help, disabled: true });
    return h('div', { class: 'order-do' }, h('button', { type: 'button', class: 'order-button', 'aria-haspopup': 'dialog', 'aria-label': `${words.help}: ${request.name}`, text: words.help, onClick: () => openRequest(request) }));
  }

  // "Masz: 12", and with the Skrzynia Konta's pieces a small chest by them.
  const haveLine = (request) =>
    h(
      'span',
      { class: `order-count${mostOf(request) >= request.left ? ' is-whole' : ''}` },
      filled(view.texts.have, { have: formatNumber(request.have) }),
      request.inChest > 0 && [' + ', h('span', { class: 'order-count-chest' }, icon('coffer', { size: 14 }), formatNumber(request.inChest))],
    );
  const markOf = (request) => (request.sameAccount ? null : request.give >= request.left ? 'whole' : (request.giveWithChest ?? 0) >= request.left ? 'chest' : null);

  const requestNote = (request) =>
    noteCard(
      {
        id: noteId(request),
        look: 'notice-note notice-note--ask',
        label: [`${request.name}: ${asked(request)}`, filled(view.texts.left, { left: formatNumber(request.left), count: formatNumber(request.count) }), filled(view.texts.have, { have: formatNumber(request.have) }), request.inChest > 0 && filled(view.texts.inChest, { count: formatNumber(request.inChest) })].filter(Boolean).join('. '),
        open: () => openRequest(request),
      },
      [
        h('div', { class: 'order-pics' }, faceOf(request, true), framed(goodsArt(request.goods), { rarity: rarityOf(request.goods), mark: markOf(request) })),
        h('span', { class: 'notice-asker', text: request.name }),
        h('div', { class: 'order-line' }, h('b', { class: 'order-name', text: asked(request) }), fillBar(request.given, request.count), h('span', { class: 'notice-pair' }, countLine(`${formatNumber(request.given)} / ${formatNumber(request.count)}`), haveLine(request))),
      ],
      helpButton(request),
    );

  function openRequest(request) {
    const { texts } = view;
    const most = mostOf(request);
    const pick = stepper({ most, start: giftOf(request), label: view.texts.giveCount });
    noteWindow(
      { look: 'slot', stage: [faceOf(request, true), goodsArt(request.goods)], label: words.request, title: nameButton(request) },
      h('div', { class: 'order-line' }, h('b', { class: 'order-name', text: asked(request) }), fillBar(request.given, request.count), countLine(filled(texts.left, { left: formatNumber(request.left), count: formatNumber(request.count) }))),
      thingFacts(request.goods.kind, request.goods.key),
      fact([filled(texts.have, { have: formatNumber(request.have) }), request.inChest > 0 && filled(texts.inChest, { count: formatNumber(request.inChest) })].filter(Boolean).join(' · ')),
      request.sameAccount
        ? fact(texts.sameAccount)
        : most > 0 &&
            h(
              'div',
              { class: 'notice-foot' },
              pick.row,
              h('button', { type: 'button', class: 'order-button', text: texts.give, onClick: (event) => withButton(event.currentTarget, () => give(request, pick.count())) }),
            ),
    );
  }

  function board() {
    const list = others().sort((a, b) => Number(giftOf(b) > 0) - Number(giftOf(a) > 0) || Number(b.give > 0) - Number(a.give > 0));
    const notes = [view.mine ? ownNote() : askPlace(), ...list.map(requestNote)];
    // The narrator's line about the Prośby rings the character's own and the first of
    // the others' (narrator.js).
    for (const note of notes.slice(0, 2)) note.setAttribute('data-guide', 'guild-requests');
    const planks = h('div', { class: 'orders-board notice-board' }, notes, list.length === 0 && emptyPlace('order-place--thin', h('p', { text: view.texts.empty })));
    pinNotes(planks);
    return planks;
  }

  // --- Under the board ---

  // The "Dobroczyńcy tygodnia": the pieces each gave since Monday and the thanks they brought.
  function openRanking() {
    const { ranking, texts } = view;
    noteWindow(
      { look: 'list', label: texts.title, title: texts.rankingTitle },
      fact(texts.ranking),
      ranking.length === 0
        ? fact(texts.rankingEmpty)
        : h(
            'ol',
            { class: 'notice-people' },
            ranking.map((one) =>
              h('li', { class: `notice-person${one.own ? ' notice-person--own' : ''}` }, h('b', { text: one.name }), h('span', { text: [pieces(one.pieces), one.thanks > 0 && `${formatNumber(one.thanks)} ${plural(one.thanks, ...texts.thankForms)}`].filter(Boolean).join(' · ') })),
            ),
          ),
    );
  }
  const openHow = () => noteWindow({ look: 'list', label: view.texts.title, title: t('Jak to działa?') }, h('p', { text: view.texts.intro }), view.texts.how.map((line) => h('p', { text: line })));

  return {
    take: (next) => (view = next),
    toFill: () => others().length,
    // The others' requests on the page are seen: the dots a new one lights go out.
    seen: () => requestsSeen(view.asked),
    // Whether a gift waits for its thanks, or a request nobody here has seen yet.
    news: () => thanksDue().length > 0 || requestNews(),
    // A request made while the page is open comes onto it (`load`); `changed` hears of
    // every other light of the chat's and the guild's.
    follow(load, changed) {
      let news = requestNews();
      return onChatNews(() => {
        const before = news;
        news = requestNews();
        if (news && !before) load();
        else changed();
      });
    },
    page: () => [
      board(),
      h(
        'div',
        { class: 'notice-ways' },
        wayButton('gift', view.texts.rankingTitle, filled(view.texts.rankingLine, { count: formatNumber(view.ranking.length) }), openRanking),
        wayButton('help', t('Jak to działa?'), null, openHow),
      ),
    ],
  };
}
