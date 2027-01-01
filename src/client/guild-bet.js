// The guild's weekly bet with the Czart in its Kącina (src/server/guild-bet.js; DECISIONS.md,
// „Zakład z Czartem”; the author accepted the mock-up this page comes from, 4017–4021, on
// 1.01.2027), at #/gildia/bet, a view deeper than the Kącina.
//
// Over everything the Czart at his table with what he says. Under him the notes: what came of
// the bets the character has signed, with its gold to claim, and the week's contract, to sign
// until Thursday and to watch from Friday on, with what each who signed has done under it.
// Then the vote for the week to come, three contracts side by side, folded to a row while
// there is a bet to look at, and „Jak to działa?”. The words come with the answer
// (data/guilds.json, bet), in the page's language.
//
// betWay() is the way there: a tile in the Kącina (guild-shrine.js), and on the page of one
// without a guild whose bet still goes on (screens/guild.js).

import { checkGuildTodo, guildTodoNews, onChatNews } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { formatNumber, plural } from './format.js';
import { art, breaking, face } from './guild-people-parts.js';
import { hermitHeading } from './hermit.js';
import { leaveView, openView } from './history.js';
import { t } from './i18n.js';
import { insideScene } from './inside-scene.js';
import { fillBar, noteCard, noteWindow, wayButton } from './note-board.js';
import { sharp } from './sharp.js';
import { call, serverNow, state } from './state.js';
import { held, together } from './threads.js';
import { closeSheet, toast, withButton } from './ui.js';

const PAGE = '#/gildia/bet';
const SCENE = '/art/places/guild-bet.png';
// The views' depth in the browser's history, the gród's (guild-board.js).
const HISTORY_KEY = 'gildia';
// The faces of those who signed on the week's contract, at most.
const FACES = 7;
// How often the time left is written anew.
const TICK = 30000;
const MINUTE = 60000;

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const gold = (amount) => together(t('{gold} zł', { gold: formatNumber(amount) }));
// A sum of gold stays whole in its line, and so do „150. poziomu” and „13 podpisów”.
const tidy = (text) => held(text).replace(/(\d) (?=\d{3}|zł)|(\d\.|(?:^|\D)\d{1,2}) (?=\p{Ll})/gu, '$1$2\u00a0');
const line = (text, look = null) => h('p', { class: look, text: tidy(text) });
const label = (text) => h('p', { class: 'order-label', text });

/** The way to the page, with a dot while something of the bet waits; null where there is none. */
export function betWay() {
  const words = state.content.guildBet;
  if (!words) return null;
  const dot = h('span', { class: 'community-dot', role: 'img', 'aria-label': t('do zrobienia') });
  const way = h(
    'a',
    { class: 'bet-way', href: PAGE, onClick: (event) => openView(event, PAGE, HISTORY_KEY) },
    h('span', { class: 'bet-way-scene' }, sharp(h('img', { src: SCENE, alt: '', width: 400, height: 240, decoding: 'async', draggable: 'false' })), dot),
    h('span', { class: 'bet-way-words' }, h('b', { text: held(words.title) }), h('small', { text: held(words.line) })),
    icon('chevron', { size: 20 }),
  );
  const draw = () => dot.toggleAttribute('hidden', !guildTodoNews('bet'));
  draw();
  const stop = onChatNews(() => (way.isConnected ? draw() : stop()));
  return way;
}

export function mountBet(container) {
  const { title } = state.content.guildBet;
  const inGuild = Boolean(state.character.guildTag);
  const where = state.content.guildBoard.partNames.shrine;
  const body = h('div', { class: 'stack bet-page' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  fill(container, hermitHeading(title, where, inGuild ? '#/gildia/shrine' : '#/gildia', (hash) => leaveView(hash, 1, HISTORY_KEY)), body);

  let view = null;
  let gone = false;
  const says = h('p', { class: 'bet-says' });
  let room = null;
  // What tells the time left, written anew as it goes by.
  let left = null;

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }
  const load = () =>
    call('GET', '/api/guild/bet')
      .then((next) => {
        show(next);
        // The page opened puts out the dot of a new contract and of a new catch.
        checkGuildTodo({ now: true });
      })
      .catch((error) => {
        if (!gone && !view) fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: error.message })));
      });
  // An action of the page: its answer is the page anew. One refused as the page stood (409)
  // brings it as it is now, under the words why.
  async function act(path, data) {
    const answer = await call('POST', path, data).catch((error) => {
      if (error?.status === 409) {
        closeSheet();
        load();
      }
      throw error;
    });
    closeSheet();
    show(answer);
    checkGuildTodo({ now: true });
    return answer;
  }

  function render() {
    const { bet, results, vote, texts } = view;
    left = null;
    if (!bet && results.length === 0) return fill(body, h('section', { class: 'card' }, h('p', { class: 'muted', text: texts.noGuild })));
    if (!room) {
      room = insideScene({ kind: 'bet-room', label: texts.room, src: SCENE });
      room.element.append(h('div', { class: 'bet-says-place' }, says));
    }
    says.textContent = tidy(view.says);
    const [first, ...others] = [...results.map(resultNote), bet && betNote(bet)].filter(Boolean);
    // While there is a bet or its end to look at, the vote waits in a row.
    const folded = results.length > 0 || bet?.state === 'running';
    fill(
      body,
      h('div', { class: 'inside-view' }, h('div', { class: 'bet-room' }, room.element), board(first)),
      others.map((one) => board(one)),
      bet?.state === 'running' && doers(bet),
      vote && (folded ? offersRow(vote) : part(texts.vote, texts.voteLead, offersBoard(vote))),
      wayButton('help', t('Jak to działa?'), null, openHow),
    );
    room.draw();
  }

  // --- Small parts ------------------------------------------------------------------

  const board = (...notes) => h('section', { class: 'orders-board bet-board' }, notes);
  // A part of the page under its heading and a line.
  const part = (heading, under, content) => h('section', { class: 'bet-part' }, h('div', { class: 'bet-part-head' }, h('h2', { class: 'card-title', text: heading }), line(under, 'muted')), content);
  const seal = () => h('span', { class: 'bet-seal', 'aria-hidden': 'true' }, art('icons/poster-seal', 32));
  // A picture in its frame, under it what a bet won adds to the stake.
  const framed = ({ art: path, size = 32, bonus = null, mine = false }) =>
    h(
      'span',
      { class: 'order-pic bet-pic', 'aria-hidden': 'true' },
      // A creature stands taller than the frame: its head is what shows.
      h('span', { class: `bet-pic-art${path.startsWith('monsters/') ? ' bet-pic-art--tall' : ''}` }, art(path, size)),
      mine === true && h('span', { class: 'order-mark order-mark--whole' }, icon('check', { size: 14 })),
      bonus && h('b', { class: 'bet-bonus', text: `+${bonus}%` }),
    );
  // A note that opens nothing.
  const note = (look, content, foot = null) => h('article', { class: `order-note ${look}` }, h('span', { class: 'order-nail', 'aria-hidden': 'true' }), h('div', { class: 'order-face' }, content), foot && h('div', { class: 'order-foot' }, foot));
  const headOf = (picture, name, ...words) => h('div', { class: 'bet-deed-head' }, picture, h('div', { class: 'order-text' }, h('b', { class: 'order-name', text: name }), words));
  // „Od piątku do niedzieli pokonajcie razem 1980 stworów.”, what is to be done in bold.
  function taskLine({ text, goal }) {
    const [before, after] = text.split('{goal}');
    return h('p', { class: 'bet-task' }, tidy(before), h('b', { text: together(goal) }), after);
  }
  const fact = (name, value) => h('p', {}, `${name}: `, h('b', { text: together(value) }));

  // --- The week's contract ------------------------------------------------------------

  const betNote = (bet) => (bet.state === 'open' ? openNote(bet) : bet.state === 'running' ? runningNote(bet) : offNote(view.texts.week, view.texts[bet.state], bet.lines, bet.state === 'void' ? 'icons/gold' : 'materials/cyrograf'));
  // One that is off, or none this week.
  const offNote = (over, name, lines, picture) => note('order-note--wide bet-deed', [label(over), headOf(framed({ art: picture }), name, lines.map((text) => line(text, 'bet-task')))]);

  // To sign, from Monday to Thursday: who has signed and what lies on the table, and then what
  // the character has to do or has done already.
  function openNote(bet) {
    const { texts } = view;
    const faces = bet.faces.slice(0, FACES);
    const more = bet.signed - faces.length;
    const facts =
      bet.signed > 0 &&
      h(
        'div',
        { class: 'bet-facts' },
        h('div', {}, h('span', { class: 'bet-faces' }, faces.map((one) => h('span', { class: 'bet-face' }, h('span', { class: 'people-small' }, face(one)))), more > 0 && h('span', { class: 'order-count', text: `+${more}` })), h('small', { text: bet.signatures })),
        h('div', { class: 'bet-pot' }, art('icons/gold', 32), h('b', { text: gold(bet.pot) }), h('small', { text: together(texts.onTable) })),
      );
    const words = [label(texts.week), headOf(framed(bet), bet.name, taskLine(bet.task), line(bet.small, 'bet-small'))];
    const look = 'order-note--wide bet-deed';
    if (!bet.sign) {
      const own = bet.mine ? [fact(texts.stake, gold(bet.mine.stake)), fact(texts.part, bet.part)] : line(bet.locked);
      return note(look, words, [facts, h('div', { class: 'bet-stakes' }, h('div', {}, own), seal())]);
    }
    const open = () => openSigning(bet);
    const poor = state.character.gold < bet.sign.least;
    return noteCard({ id: 'deed', look, label: `${texts.week}: ${bet.name}`, open }, words, [
      facts,
      h(
        'div',
        { class: 'bet-sign' },
        h(
          'div',
          {},
          bet.signed === 0 && h('p', { text: texts.nobodyYet }),
          h('button', { type: 'button', class: 'order-button', text: texts.sign, disabled: poor, onClick: open }),
          h('p', { text: poor ? tidy(t('Brakuje Ci złota na stawkę: potrzeba {stake} zł.', { stake: bet.sign.least })) : tidy(texts.signUntil) }),
        ),
        seal(),
      ),
    ]);
  }

  // From Friday to Sunday: how far those who signed have come together.
  function runningNote(bet) {
    const { texts } = view;
    const [before, after] = bet.score.split('{done}');
    left = line(leftText(bet.endsAt), 'order-count');
    return note(
      'order-note--wide bet-deed',
      [label(texts.week), headOf(framed(bet), bet.name, h('p', { class: 'bet-score' }, before, h('b', { text: formatNumber(bet.done) }), tidy(after)), fillBar(bet.done, bet.goal), left), line(bet.small, 'bet-small')],
      h(
        'div',
        { class: 'bet-stakes' },
        h('div', {}, line(filled(texts.pot, { signatures: bet.signatures, gold: gold(bet.pot) })), bet.mine ? fact(texts.stake, gold(bet.mine.stake)) : line(texts.apart)),
        seal(),
      ),
    );
  }

  // „został 1 dzień i 6 godzin”.
  function leftText(endsAt) {
    const { texts } = view;
    const minutes = Math.max(1, Math.ceil((endsAt - serverNow()) / MINUTE));
    const [days, hours] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60)];
    const say = (forms, count, more = {}) => filled(plural(count, ...forms), { count, ...more });
    if (days > 0) return hours > 0 ? say(texts.leftDaysHours, days, { hours: say(texts.hours, hours) }) : say(texts.leftDays, days);
    return hours > 0 ? say(texts.leftHours, hours) : say(texts.leftMinutes, minutes);
  }

  // --- What came of a bet ----------------------------------------------------------------

  function resultNote(result) {
    const { texts } = view;
    const lines = result.lines.map((text) => line(text, 'bet-task'));
    if (result.state === 'void') return offNote(result.label, result.title, result.lines, 'icons/gold');
    if (result.state === 'lost')
      return note('order-note--wide bet-deed bet-deed--lost', [label(result.label), headOf(framed({ art: 'materials/cursed-coin' }), result.title, lines, line(filled(texts.gone, { gold: gold(result.stake) }), 'bet-task'))]);
    const row = (name, amount) => h('div', {}, h('dt', { text: name }), h('dd', { text: gold(amount) }));
    return note(
      'order-note--wide order-note--day bet-deed',
      [label(result.label), headOf(framed({ art: 'labyrinth/room-treasure' }), result.title, lines)],
      [
        h('dl', { class: 'bet-ledger' }, row(texts.stake, result.stake), result.added > 0 && row(filled(texts.winnings, { bonus: result.bonus }), result.added)),
        result.idle && line(result.idle, 'bet-task'),
        line(result.fame, 'bet-task'),
        h('button', {
          type: 'button',
          class: 'order-button',
          text: filled(texts.claim, { gold: gold(result.pays) }),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const { claimed } = await act('/api/guild/bet/claim', { bet: result.id });
              toast(filled(claimed.whole ? texts.claimed : texts.stakeBack, { gold: gold(claimed.gold) }));
            }),
        }),
      ],
    );
  }

  // --- What each has done ---------------------------------------------------------------

  function doers(bet) {
    const { texts } = view;
    const tile = (one) =>
      h(
        'li',
        { class: `people-tile${one.own ? ' people-tile--own' : ''}` },
        h('span', { class: 'people-frame' }, face(one)),
        fillBar(one.done, one.of),
        h('b', { class: `people-name${one.name.length > 12 ? ' people-name--long' : ''}`, text: breaking(one.name) }),
        h('span', { class: `bet-done${one.done >= one.of ? ' is-whole' : ''}`, text: `${formatNumber(one.done)}/${formatNumber(one.of)}` }),
      );
    return part(texts.doers, texts.doersLead, h('ul', { class: 'people-grid bet-doers' }, bet.doers.map(tile)));
  }

  // --- The vote for the week to come --------------------------------------------------------

  function offerNote(offer, week) {
    const { texts } = view;
    const words = () => [h('p', { class: 'bet-goal', text: offer.goal }), line(offer.small, 'bet-small')];
    const votes = () => h('p', { class: 'order-count', text: together(offer.votes) });
    const cast = async () => {
      const { text } = await act('/api/guild/bet/vote', { contract: offer.id, week });
      toast(text);
    };
    return noteCard(
      {
        id: offer.id,
        look: `bet-offer${offer.leading ? ' order-note--day' : ''}`,
        label: [offer.name, offer.goal, `+${offer.bonus}%`, offer.votes, offer.mine && texts.mine].filter(Boolean).join('. '),
        open: () =>
          noteWindow(
            { look: 'list', label: texts.vote, title: offer.name },
            h('div', { class: 'bet-offer-open' }, framed({ ...offer, mine: false }), h('div', {}, words(), votes())),
            offer.mine ? h('p', { class: 'order-fact bet-offer-mine' }, icon('check', { size: 16 }), texts.mine) : h('button', { type: 'button', class: 'order-button', text: texts.cast, onClick: (event) => withButton(event.currentTarget, cast) }),
          ),
      },
      [framed(offer), h('div', { class: 'order-text' }, h('b', { class: 'order-name', text: offer.name }), words())],
      [seal(), votes()],
    );
  }
  const offersBoard = (vote) => h('div', { class: 'orders-board bet-board bet-offers' }, vote.offers.map((offer) => offerNote(offer, vote.week)));
  const offersRow = (vote) => wayButton('ballot', view.texts.vote, vote.line, () => noteWindow({ look: 'list', label: view.texts.voteUntil, title: view.texts.vote }, offersBoard(vote)));

  // --- The window of signing --------------------------------------------------------------

  // The stakes the slider goes through: the least, then whole hundreds or, from ten
  // thousand up, whole thousands, to the most the level allows and the purse holds.
  function openSigning(bet) {
    const { texts } = view;
    const { least, most, task } = bet.sign;
    const have = Math.max(least, Math.min(most, state.character.gold));
    const step = have < 10000 ? 100 : 1000;
    const [from, to] = [least < step ? 0 : 1, Math.floor(have / step)];
    const stakeAt = (index) => (index === 0 ? least : index * step);
    const [stake, won, lost] = [h('b', {}), h('b', {}), h('b', {})];
    const sign = h('button', {
      type: 'button',
      class: 'order-button',
      onClick: () => withButton(sign, () => act('/api/guild/bet/sign', { bet: bet.id, stake: stakeAt(Number(slider.value)) })),
    });
    const slider = h('input', { type: 'range', class: 'duration-slider bet-slider', min: from, max: to, step: 1, 'aria-label': texts.stake, onInput: () => draw() });
    // From the middle, so that no hasty tap stakes all there is.
    slider.value = Math.ceil((from + to) / 2);
    function draw() {
      const index = Number(slider.value);
      const amount = stakeAt(index);
      slider.style.setProperty('--fill', `${to > from ? ((index - from) / (to - from)) * 100 : 100}%`);
      slider.setAttribute('aria-valuetext', gold(amount));
      stake.textContent = gold(amount);
      won.textContent = gold(amount + (amount * bet.bonus) / 100);
      lost.textContent = gold(amount);
      sign.textContent = held(filled(texts.signWith, { gold: gold(amount) }));
    }
    draw();
    const term = (name, amount) => h('p', {}, h('span', { text: name }), amount);
    const outcome = (look, picture, name, what, amount) => h('div', { class: `bet-outcome${look}` }, h('span', { class: 'bet-outcome-art', 'aria-hidden': 'true' }, art(picture, 32)), h('p', {}, h('strong', { text: name }), h('span', { text: what }), amount));
    noteWindow(
      { look: 'list bet-signing', title: '' },
      h('div', { class: 'bet-signing-head' }, seal(), h('div', {}, label(texts.deed), h('h2', { class: 'sheet-title', text: bet.name }))),
      h('div', {}, taskLine(task), line(bet.small, 'bet-small')),
      h('div', { class: 'bet-terms' }, term(texts.part, h('b', { text: tidy(bet.part) })), term(texts.stake, stake)),
      h('div', {}, slider, line(filled(texts.stakeMost, { gold: gold(most) }), 'order-fact')),
      h('div', { class: 'bet-outcomes' }, outcome('', 'labyrinth/room-treasure', texts.ifWon, texts.get, won), outcome(' bet-outcome--lost', 'materials/cursed-coin', texts.ifLost, texts.lose, lost)),
      sign,
      line(texts.noReturn, 'order-fact bet-signing-last'),
    );
  }

  const openHow = () =>
    noteWindow(
      { look: 'list', label: title, title: t('Jak to działa?') },
      h('ul', { class: 'bet-how' }, view.rules.map(({ name, art: picture, text }) => h('li', {}, h('span', { 'aria-hidden': 'true' }, art(picture, 32)), h('div', {}, h('b', { text: name }), line(text))))),
    );

  load();
  const clock = setInterval(() => {
    if (!view || document.hidden) return;
    // The bet begins or ends: the page as it is from then on.
    if (serverNow() >= view.changesAt) load();
    else if (left && view.bet?.state === 'running') left.textContent = tidy(leftText(view.bet.endsAt));
  }, TICK);
  return {
    unmount() {
      gone = true;
      clearInterval(clock);
      closeSheet();
      body.remove();
    },
  };
}
