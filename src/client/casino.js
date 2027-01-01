// The Salon Gier in the Osada (src/server/casino.js; answers 523–526 and
// 542 C): its board under Szczęsny's card, the games as squares with their
// scenes, as the Walka's parts (#354; the author, 15.12.2026: „Zaczniemy od
// Salonu Gier którego trzeba zrobić na tej samej zasadzie co ekran Walki -
// 3, czy z jednorękim bandytą 4 kwadratowe kafelki z tłami z PixelLab, po
// kliknięciu których pojawiają się kolejne opcje typu w Kartach Rozegraj
// partie, Otwórz pakiety, Ułóż talię. Ogólnie więcej klikania i otwierania
// jakby nowych stron, a mniej scrollowania”), each game on a page of its own
// (the author before: "Zadbaj o intuicyjne GUI jeśli chodzi o Salon Gier bo
// na screenach widzę znowu dużo scrollowania, opisy chowaj jak zawsze pod
// 'Jak to działa?'"):
// the Loteria, with today's pot, the choice of the ticket ×1, ×10 or ×100
// (1453 A) and the ticket of the day, and the last draw,
// the Koło Fortuny, with the stake, stepping through the day's stakes,
// the chances at the stake, the spin and the day's one pool, the same at
// every stake (the author on 4.11.2026: "Ma jedną pulę codziennie losowaną
// niezależnie od stawki"), and the Jednoręki bandyta (#350), its machine
// (bandit-machine.js) over the number of lines and the stake per line.
// The rules wait under "Jak to działa?". The words are the data's
// (data/settlement.json, casino.texts).
//
// The games happen on the screen too (the author: "Trzeba zrobić animację
// jeszcze do koła fortuny wyświetlającą się na ekranie i do kupowania losu,
// żeby nadać temu estetyki"): the Wheel turns under its pointer and stops on
// a gold wedge for a win, a crimson one for a loss, and a bought ticket
// falls into the Loteria's drum (casino.show in the data).
//
// The Osada's place screen mounts the panel once and keeps it while it
// redraws itself and goes from page to page, as the Targowisko's, so
// neither asks the server again.

import { monsterSprite, resourceArt, salonArt } from './art.js';
import { h, icon } from './dom.js';
import { formatDecimal, formatNumber, formatShort } from './format.js';
import { language, t } from './i18n.js';
import { adultLine, askAdult } from './adult.js';
import { motionOn } from './motion.js';
import { inIosApp } from './native-app.js';
import { openProfile } from './profile.js';
import { playSound } from './sound.js';
import { call, serverNow, state } from './state.js';
import { howItWorks, systemPanel, tagAndCrest, toast, withButton } from './ui.js';
import { itemEntry, stackButton } from './screens/market.js';
import { mountCards } from './cards.js';
import { banditMachine } from './bandit-machine.js';
import { squareDoors } from './square-doors.js';
import { WHEEL_MOCK, wheelMock } from './wheel-mock.js';

// The Salon's board and the Karty's, by their addresses.
const BOARD = '#/osada/casino';
const CARDS_BOARD = `${BOARD}/cards`;

// One of the Salon's texts with its {…} filled in: numbers as the game
// writes them, words as they are.
const say = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (whole, key) => (Object.hasOwn(values, key) ? (typeof values[key] === 'number' ? formatNumber(values[key]) : values[key]) : whole));

// A chance as a percent, "50", "0,5".
const percent = (chance) => formatDecimal(chance * 100);

// A day of the draws ("2026-11-02") as "2.11", in English "2/11".
const dayLabel = (key) => {
  const [, month, day] = key.split('-').map(Number);
  return language() === 'en' ? `${day}/${month}` : `${day}.${month}`;
};

// A prize's name in one line: an item's own, materials with their count.
const prizeName = (prize) => (prize.kind === 'item' ? prize.name : `${prize.name} ×${formatNumber(prize.count)}`);

// A ticket's multiplier as the Loteria writes it, "×10" (1453 A).
const times = (multiplier) => `×${formatNumber(multiplier)}`;

// Words in a list joined by "lub" ("or" in English): "×10 lub ×100".
const either = (words) =>
  typeof Intl.ListFormat === 'function' ? new Intl.ListFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { type: 'disjunction' }).format(words) : words.join(', ');

// Szczęsny's words after a spin, one of the data's.
const oneOf = (lines) => lines[Math.floor(Math.random() * lines.length)];

// The Jednoręki bandyta's stake per line and number of lines last chosen,
// for each character, kept in this browser, so the machine opens as it was
// left (#441: a player, via the author on 17.12.2026, asked for it, as both
// had to be set again at every visit). Without storage they are kept only
// while the page is open.
const BANDIT_KEY = 'insight-bandit';
function keptBandits() {
  try {
    const kept = JSON.parse(localStorage.getItem(BANDIT_KEY) ?? '{}');
    return kept && typeof kept === 'object' ? kept : {};
  } catch {
    return {};
  }
}
function keepBandit(id, stake, lines) {
  try {
    localStorage.setItem(BANDIT_KEY, JSON.stringify({ ...keptBandits(), [id]: { stake, lines } }));
  } catch {
    // Kept while the page is open.
  }
}

// A game on the screen over the page, gone after `seconds` or at a tap:
// `stage` is what it shows, `start` sets it going, `end` brings it to its
// last look at once (a tap), `close` plays its ending. Resolves when it is
// gone. With the game's animations off there is nothing to show.
function showOnScreen(stage, { start, end, close, seconds }) {
  return new Promise((resolve) => {
    const layer = h('div', { class: 'casino-show', role: 'presentation' }, stage);
    document.body.append(layer);
    let over = false;
    const finish = () => {
      if (over) return;
      over = true;
      end();
      close(layer);
      setTimeout(() => {
        layer.classList.add('casino-show--out');
        setTimeout(() => {
          layer.remove();
          resolve();
        }, 250);
      }, 900);
    };
    layer.addEventListener('click', finish);
    // Two frames, so the start look is painted before it moves.
    requestAnimationFrame(() => requestAnimationFrame(() => start()));
    setTimeout(finish, seconds * 1000 + 150);
  });
}

// The Koło Fortuny on the screen: the wheel under its pointer turns `turns`
// times and more, slower and slower, and stops on a win's wedge for a win,
// a loss's for a loss, somewhere inside it.
function wheelShow(win, show) {
  const { wheel, sounds } = show;
  const wedge = 360 / wheel.wedges;
  const which = Math.floor(Math.random() * (wheel.wedges / 2));
  const centre = wheel.winAt + (win ? 0 : wedge) + which * 2 * wedge + (Math.random() - 0.5) * wedge * 0.6;
  // Turned by this much clockwise, the wheel has that point under the pointer.
  const angle = wheel.turns * 360 + (360 - (((centre % 360) + 360) % 360));
  const disc = h('img', { class: 'casino-show-disc', src: salonArt(wheel.art), alt: '', draggable: 'false' });
  const [x, y] = wheel.pivot;
  disc.style.transformOrigin = `${(x / 128) * 100}% ${(y / 128) * 100}%`;
  disc.style.transitionDuration = `${wheel.seconds}s`;
  const stage = h(
    'div',
    { class: 'casino-show-wheel' },
    h('div', { class: 'casino-show-glow' }),
    disc,
    h('img', { class: 'casino-show-pointer', src: salonArt(wheel.pointer), alt: '', draggable: 'false' }),
  );
  return showOnScreen(stage, {
    seconds: wheel.seconds,
    start: () => {
      playSound(sounds.spin);
      disc.style.transform = `rotate(${angle}deg)`;
    },
    end: () => {
      disc.style.transition = 'none';
      disc.style.transform = `rotate(${angle}deg)`;
    },
    close: (layer) => {
      layer.classList.add(win ? 'casino-show--win' : 'casino-show--loss');
      playSound(win ? sounds.win : sounds.lose);
    },
  });
}

// The Loteria on the screen: the ticket bought falls into the drum, which
// rocks with it.
function ticketShow(show) {
  const { lottery, sounds } = show;
  const stage = h(
    'div',
    { class: 'casino-show-lottery' },
    h('img', { class: 'casino-show-drum', src: salonArt(lottery.drum), alt: '', draggable: 'false' }),
    h('img', { class: 'casino-show-ticket', src: salonArt(lottery.ticket), alt: '', draggable: 'false' }),
  );
  return showOnScreen(stage, {
    seconds: lottery.seconds,
    start: () => {
      playSound(sounds.ticket);
      stage.classList.add('casino-show-lottery--go');
    },
    end: () => stage.classList.add('casino-show-lottery--done'),
    close: () => {},
  });
}

// Whether the games may play on the screen: the animations on, and their
// pictures there.
const showable = (show) => Boolean(show) && motionOn() && Boolean(salonArt(show.wheel.art));

// `at`: the page the address names, `tab` a game's (lottery, wheel, cards;
// none for the board) and `sub` a page of the Karty's (play, packs, deck);
// `open(event, hash)` opens a page a view deeper from a tapped square,
// `push(hash)` without a tap, and `back(hash)` goes back to the page above
// (screens/settlement.js, history.js).
export function mountCasino(holder, { at = {}, open = () => {}, push = (hash) => (location.hash = hash), back = (hash) => location.replace(hash) } = {}) {
  let casino = null;
  let failure = null;
  let gone = false;
  let timer = null;
  // The page on the screen, as the address names it (go).
  let tab = at.tab ?? null;
  let sub = at.sub ?? null;
  // Talia Systemu's Karty (cards.js), where the game has them on: mounted
  // once their page opens and kept while the Salon goes from page to page.
  let cards = null;
  const cardsPanel = () => {
    if (!cards) {
      const element = h('div', { class: 'cards' });
      cards = { element, ...mountCards(element, { page: sub ?? 'board', open, push }) };
    } else cards.go(sub ?? 'board');
    return cards.element;
  };
  // The stake chosen, kept while the panel redraws; at first the server's
  // (the lowest).
  let stake = null;
  // The Loteria's ticket chosen (1453 A), kept while the panel redraws; at
  // first ×1, the cheapest, so that a tap never buys a dearer one unasked.
  let multiplier = null;
  // The newest answer's number, so an older one never draws over it.
  let asked = 0;
  // The last spin, for its words over the pool: { win, text, words }.
  let result = null;
  // The Jednoręki bandyta (#350): the stake per line and the number of
  // lines chosen, kept while the panel redraws and in this browser
  // (keptBandits, #441), at first as the character left them, else the
  // lowest, so a tap never stakes more unasked (as the Loteria's ticket);
  // its machine, made once and kept; its last spin's words; and whether
  // its reels run.
  let banditStake = null;
  let banditLines = null;
  let machine = null;
  let banditResult = null;
  let spinning = false;
  // Auto (#447, the author: „kręci kolejne próby aż nie wyczerpie się kasa
  // lub gracz nie kliknie Stop”): whether the machine spins on by itself,
  // and the wait before its next spin.
  let banditAuto = false;
  let autoTimer = null;
  const opened = new Set();
  // Whether today's players are unfolded, kept while the panel redraws.
  let playersOpen = false;
  let askedAdult = false;

  // The Salon as an answer brings it; the stake chosen stays while it is
  // still one of the day's. In the iPhone app it may have the Karty alone
  // (src/server/parlour.js).
  function take(answer) {
    casino = answer.casino;
    // The iPhone app asks for 18 once, at the first entry (adult.js).
    if (casino.adult === 'ask' && !askedAdult) {
      askedAdult = true;
      askAdult().then((adult) => adult && !gone && load());
    }
    if (!casino.wheel) return;
    if (!casino.wheel.stakes.includes(stake)) stake = casino.wheel.stake;
    if (!casino.lottery.multipliers.some((one) => one.multiplier === multiplier)) multiplier = casino.lottery.multipliers[0].multiplier;
    // The Jednoręki bandyta as the character left it (#441); a stake it may
    // not play any more becomes the highest below it, never a higher one.
    if (banditStake === null) {
      const kept = keptBandits()[state.character.id];
      banditStake = kept?.stake ?? null;
      banditLines = kept?.lines ?? null;
    }
    const { stakes: playable, lineChoices } = casino.bandit;
    if (!playable.includes(banditStake)) banditStake = playable.filter((one) => one <= banditStake).at(-1) ?? playable[0];
    if (!lineChoices.includes(banditLines)) banditLines = lineChoices[0];
  }

  async function load() {
    asked += 1;
    const mine = asked;
    try {
      const answer = await call('GET', `/api/settlement/casino${stake ? `?stake=${stake}` : ''}`);
      if (mine !== asked) return;
      take(answer);
      failure = null;
    } catch (error) {
      if (mine !== asked) return;
      // With the Salon already on the screen, it stays and the game asks
      // again in half a minute (as the Targowisko does).
      if (casino) {
        if (gone) return;
        clearTimeout(timer);
        timer = setTimeout(load, 30000);
        return;
      }
      failure = error;
    }
    if (!gone) render();
  }

  // An action's answer is the Salon after it, newer than any on its way.
  const apply = (answer) => {
    asked += 1;
    take(answer);
    if (!gone) render();
  };

  // Another stake: the pool stays, its chances change.
  function choose(next) {
    if (next === undefined || next === stake) return;
    stake = next;
    result = null;
    render();
  }

  // The board (#354): the Loteria, the Koło Fortuny with a dot while the
  // day's free spin waits, Talia Systemu's Karty (876 A) where the game has
  // them, and the Jednoręki bandyta (#350).
  function board() {
    const { lottery, wheel, bandit, texts } = casino;
    const doors = [
      lottery && { id: 'lottery', art: 'casino-lottery', name: lottery.name, hash: `${BOARD}/lottery` },
      wheel && { id: 'wheel', art: 'casino-wheel', name: wheel.name, hash: `${BOARD}/wheel`, dot: wheel.left > 0 && wheel.free ? texts.wheelFree : null },
      casino.cards && { id: 'cards', art: 'casino-cards', name: t('Karty'), hash: CARDS_BOARD },
      bandit && { id: 'bandit', art: 'casino-bandit', name: bandit.name, hash: `${BOARD}/bandit` },
    ].filter(Boolean);
    return [squareDoors(doors, { label: t('Salon Gier'), guide: 'casino-door', open }), adultLine(casino.adult)];
  }

  // A page's heading: its name, where it lies, and „Powrót” to the page
  // above. The board has the Osada's own, its squares under Szczęsny's
  // card (screens/settlement.js, #380).
  const heading = (title, where, up) =>
    h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: title }), h('p', { class: 'page-subtitle', text: where })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: () => back(up) }, icon('back', { size: 20 }), t('Powrót')),
    );
  function pageHeading() {
    if (tab === 'lottery') return heading(casino?.lottery?.name ?? t('Loteria'), t('Salon Gier'), BOARD);
    if (tab === 'wheel') return heading(casino?.wheel?.name ?? t('Koło Fortuny'), t('Salon Gier'), BOARD);
    if (tab === 'bandit') return heading(casino?.bandit?.name ?? t('Jednoręki bandyta'), t('Salon Gier'), BOARD);
    const page = { play: t('Rozegraj partie'), packs: t('Otwórz pakiety'), deck: t('Ułóż talię') }[sub];
    return page ? heading(page, t('Karty'), CARDS_BOARD) : heading(t('Karty'), t('Salon Gier'), BOARD);
  }

  // Who plays today (the author: "Dodaj do loterii możliwość dla gracza,
  // żeby widzieć kto bierze w niej udział"): folded under their count, in
  // the order the tickets were bought, each name with its guild's tag and
  // opening the character's card, as in the chat, and a ticket above ×1 with
  // its multiplier after them (1453 A).
  function players() {
    const { texts, lottery } = casino;
    if (lottery.players.length === 0) return null;
    const fold = h(
      'details',
      {
        class: 'how-more casino-players',
        'data-guide': 'casino-players',
        open: playersOpen,
        onToggle: () => {
          playersOpen = fold.open;
        },
      },
      h('summary', { class: 'quiet-button how-toggle', text: say(texts.lotteryPlayers, { tickets: lottery.players.length }) }),
      h(
        'ul',
        { class: 'casino-player-list' },
        lottery.players.map((player) =>
          h(
            'li',
            {},
            h('button', { type: 'button', class: 'name-button', text: player.name, onClick: () => openProfile(player.name) }),
            player.guildTag && [' ', tagAndCrest(player.guildTag, player.guildCrest)],
            player.multiplier > 1 && [' ', h('span', { class: 'casino-player-multiplier', text: times(player.multiplier) })],
          ),
        ),
      ),
    );
    return fold;
  }

  // The last draw in a line: the System's words of it, with the winning
  // ticket's multiplier above ×1, and the character's own win.
  function lastDraw() {
    const { texts } = casino;
    const { last } = casino.lottery;
    if (!last) return h('p', { class: 'muted', text: texts.lotteryNone });
    return h(
      'div',
      { class: 'casino-last' },
      h('p', {}, h('span', { class: 'muted', text: `${last.yesterday ? texts.lotteryYesterday : say(texts.lotteryEarlier, { date: dayLabel(last.day) })} ` }), h('span', { class: 'casino-announce', text: last.text })),
      last.own && h('p', { class: 'casino-own', text: texts.lotteryMine }),
    );
  }

  // The tickets on sale side by side (1453 A), as the Stół rozbiórki's
  // exchange lays its resources: each with its price and what it takes when
  // it wins with today's pot; one the character cannot pay for is grey, with
  // "Brakuje złota" instead. The one chosen is lit.
  function ticketChoice() {
    const { texts, lottery } = casino;
    const gold = state.character.gold;
    const choices = lottery.multipliers;
    return h(
      'div',
      { class: `segmented${choices.length === 3 ? ' segmented--three' : ''} casino-tickets`, role: 'group', 'aria-label': texts.lotteryPick, 'data-guide': 'casino-tickets' },
      choices.map((one) => {
        const short = gold < one.price;
        return h(
          'button',
          {
            type: 'button',
            class: 'segmented-option exchange-option',
            'aria-pressed': String(one.multiplier === multiplier),
            disabled: short,
            onClick: () => {
              if (one.multiplier === multiplier) return;
              multiplier = one.multiplier;
              render();
            },
          },
          h('span', { class: 'exchange-option-name', text: say(texts.lotteryTicket, { multiplier: one.multiplier }) }),
          h('small', { text: t('{gold} zł', { gold: formatNumber(one.price) }) }),
          // From a million on, "1,1 mln", to fit a phone's third.
          h('small', { text: short ? t('Brakuje złota') : say(texts.lotteryWin, { win: formatShort(one.win) }) }),
        );
      }),
    );
  }

  // The Loteria (524 A): today's pot and tickets, the choice of the ticket
  // ×1, ×10 or ×100 and the button that buys the one chosen (1453 A), or
  // the ticket of the day with its multiplier and what it takes when it
  // wins, which grows with each ticket bought; the last draw, and the rules
  // folded.
  function lotteryCard() {
    const { texts, lottery } = casino;
    const chosen = lottery.multipliers.find((one) => one.multiplier === multiplier) ?? lottery.multipliers[0];
    const short = state.character.gold < chosen.price;
    const higher = lottery.multipliers.filter((one) => one.multiplier > 1).map((one) => times(one.multiplier));
    return h(
      'section',
      { class: 'card stack casino-game', 'data-guide': 'casino-lottery' },
      h('p', { class: 'casino-pot', text: say(texts.lotteryToday, { pot: lottery.pot, tickets: lottery.tickets }) }),
      lottery.myTicket
        ? [
            h('p', {}, h('span', { class: 'chip chip--success', text: say(texts.lotteryHas, { multiplier: lottery.myTicket.multiplier }) })),
            h('p', { text: say(texts.lotteryHasWin, { win: lottery.myTicket.win }) }),
          ]
        : [
            ticketChoice(),
            h('button', {
              type: 'button',
              class: 'button button--world',
              text: short ? t('Brakuje złota') : say(texts.lotteryBuy, { multiplier: chosen.multiplier, price: chosen.price }),
              disabled: short,
              onClick: (event) =>
                withButton(event.currentTarget, async () => {
                  const answer = await call('POST', '/api/settlement/casino/ticket', { stake, multiplier: chosen.multiplier });
                  if (showable(casino.show)) await ticketShow(casino.show);
                  apply(answer);
                  toast(texts.lotteryBought);
                }),
            }),
          ],
      players(),
      lastDraw(),
      howItWorks(null, [say(texts.lotteryAbout, { ticket: lottery.ticket, base: lottery.base }), higher.length > 0 && say(texts.lotteryMultipliersAbout, { higher: either(higher) })].filter(Boolean)),
    );
  }

  // A prize of the pool with its tier: an item with its card and the
  // comparison with the one worn, materials as the Targowisko shows a
  // stack, or the camp's resources; one won is marked so.
  const tierName = (id) => casino.wheel.tiers.find((tier) => tier.id === id)?.name ?? '';
  const prizeEntry = (prize, index) =>
    h(
      'li',
      { class: `card market-offer casino-prize casino-prize--${prize.tier}${prize.won ? ' casino-prize--won' : ''}` },
      h('p', { class: 'casino-prize-tier' }, h('span', { class: `chip casino-tier casino-tier--${prize.tier}`, text: tierName(prize.tier) }), prize.won && h('span', { class: 'chip chip--success', text: casino.texts.wheelWon })),
      prize.kind === 'item'
        ? itemEntry(prize.item, `casino:${index}`, opened)
        : prize.kind === 'resource'
          ? h('p', { class: 'casino-resource' }, resourceArt(prize.key, 24), h('span', { text: prizeName(prize) }))
          : stackButton(prize),
    );

  // The chances at a stake in a line: the tiers from the best, and nothing.
  function oddsText(value) {
    const { texts, wheel } = casino;
    const odds = wheel.odds[Math.max(0, wheel.stakes.indexOf(value))];
    const by = Object.fromEntries(odds.tiers.map((tier) => [tier.id, percent(tier.chance)]));
    return say(texts.wheelOdds, { ...by, none: percent(odds.none) });
  }

  // The Koło Fortuny (525 A, 542 C, one pool since 4.11.2026): the stake and
  // its chances, a step either way and a slider through the day's stakes,
  // the spin, the last spin's words, the rules folded, and the day's pool.
  function wheelCard() {
    const { texts, wheel } = casino;
    const { stakes } = wheel;
    const gold = state.character.gold;
    const at = Math.max(0, stakes.indexOf(stake));
    const stakeText = (value) => say(texts.wheelStake, { stake: value });
    const fill = (index) => `${(index / Math.max(1, stakes.length - 1)) * 100}%`;
    const label = h('p', { class: 'casino-chance', text: stakeText(stake) });
    const chances = h('p', { class: 'casino-odds', text: oddsText(stake) });
    // The slider names the stake and its chances under the finger, and
    // chooses the stake when let go.
    const slider = h('input', {
      type: 'range',
      class: 'duration-slider',
      min: 0,
      max: stakes.length - 1,
      step: 1,
      value: at,
      'aria-label': t('Stawka w Kole Fortuny'),
      'aria-valuetext': t('{gold} zł', { gold: formatNumber(stake) }),
      vars: { '--fill': fill(at) },
      onInput: () => {
        const index = Number(slider.value);
        label.textContent = stakeText(stakes[index]);
        chances.textContent = oddsText(stakes[index]);
        slider.style.setProperty('--fill', fill(index));
        slider.setAttribute('aria-valuetext', t('{gold} zł', { gold: formatNumber(stakes[index]) }));
      },
      onChange: () => choose(stakes[Number(slider.value)]),
    });
    const stepButton = (sign, text) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': text,
        text: sign < 0 ? '−' : '+',
        disabled: stakes[at + sign] === undefined,
        onClick: () => choose(stakes[at + sign]),
      });
    const blocked = wheel.itemLeft && wheel.bagFree < 1;
    const short = gold < stake;
    // One spin: at the stake, or the day's free one (`body.free`, at the
    // lowest stake's chances; a player via the author, 12.11.2026).
    const spinWith = (event, body) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/casino/spin', body);
        const { win, prize, tier, free } = answer.spin;
        // A tier with nothing left in the pool: the Wheel stopped on a prize
        // already won. A free spin loses no stake.
        const lost = tier ? (free ? texts.wheelGoneFree : texts.wheelGone) : free ? texts.lostFree : texts.lost;
        result = { win, text: win ? say(texts.won, { prize: prizeName(prize) }) : lost, words: oneOf(win ? texts.win : free ? texts.lossFree : texts.loss) };
        // The Wheel turns on the screen first; without it, a sound alone.
        if (showable(casino.show)) await wheelShow(win, casino.show);
        else playSound(win ? 'chest' : 'tick');
        toast(result.text);
        apply(answer);
      });
    const freeSpin = wheel.left > 0 &&
      wheel.free && [
        h('button', {
          type: 'button',
          class: 'button button--system',
          text: texts.wheelFree,
          disabled: blocked,
          onClick: (event) => spinWith(event, { free: true, stake }),
        }),
        h('p', { class: 'muted', text: say(texts.wheelFreeAbout, { stake: stakes[0] }) }),
      ];
    const spin =
      wheel.left === 0
        ? h('p', { class: 'muted', text: texts.wheelEmpty })
        : h('button', {
            type: 'button',
            class: 'button button--world',
            text: short ? t('Brakuje złota') : say(texts.wheelSpin, { stake }),
            disabled: short || blocked,
            onClick: (event) => spinWith(event, { stake }),
          });
    return [
      h(
        'section',
        { class: 'card stack casino-game', 'data-guide': 'casino-wheel' },
        label,
        chances,
        // With one stake of the day there is nothing to step through.
        stakes.length > 1 && h('div', { class: 'duration-row' }, stepButton(-1, t('Mniejsza stawka')), slider, stepButton(1, t('Większa stawka'))),
        wheel.left > 0 && blocked && h('p', { class: 'region-warning', text: texts.wheelBag }),
        freeSpin,
        spin,
        result &&
          h(
            'div',
            { class: `casino-result${result.win ? ' casino-result--win' : ''}`, role: 'status' },
            h('p', { class: 'settlement-greeting', text: t('„{line}”', { line: result.words }) }),
            h('p', { class: 'casino-result-text', text: result.text }),
          ),
        howItWorks(null, [say(texts.wheelAbout, { step: wheel.step, low: percent(wheel.none.low), high: percent(wheel.none.high) }), texts.wheelPoolAbout]),
      ),
      h('h3', { class: 'casino-pool-title', text: say(texts.wheelPool, { left: wheel.left, all: wheel.prizes.length }) }),
      h('ul', { class: 'stack market-list casino-pool' }, wheel.prizes.map(prizeEntry)),
    ];
  }

  // Another stake per line or number of lines for the Jednoręki bandyta;
  // none while its reels run or Auto spins. The last spin's words go with
  // the old setting.
  function chooseBandit({ stake: nextStake = banditStake, lines: nextLines = banditLines }) {
    if (spinning || banditAuto || nextStake === undefined) return;
    if (nextStake === banditStake && nextLines === banditLines) return;
    banditStake = nextStake;
    banditLines = nextLines;
    banditResult = null;
    keepBandit(state.character.id, banditStake, banditLines);
    render();
  }

  // A spin of the Jednoręki bandyta at the stake and lines chosen, from its
  // lever: the server spins it, the machine shows the spin, and only then
  // the gold on the bar and the words under the machine tell how it ended
  // (call's `hold`). The page stays where it is (1862: the machine and its
  // controls fit on a phone's screen together).
  async function spinBandit() {
    if (spinning || !casino) return;
    const perLine = banditStake;
    const count = banditLines;
    if (state.character.gold < perLine * count) {
      stopAuto();
      toast(t('Brakuje złota'));
      return;
    }
    clearTimeout(autoTimer);
    autoTimer = null;
    spinning = true;
    banditResult = null;
    render();
    let answer = null;
    try {
      answer = await call('POST', '/api/settlement/casino/bandit', { stake: perLine, lines: count, wheelStake: stake }, { hold: true });
      const { texts, bandit, show } = casino;
      const { win, total, wins, stops, window: columns } = answer.bandit;
      const big = win >= bandit.bigWin * total;
      await machine.spin(stops, { window: columns, wins, big, prize: win > 0 ? `+${t('{gold} zł', { gold: formatNumber(win) })}` : null });
      banditResult = {
        win: win > 0,
        text: win > 0 ? say(big ? texts.banditBigWon : texts.banditWon, { win }) : null,
        words: oneOf(win > 0 ? (big ? texts.banditBig : texts.banditWin) : texts.banditLoss),
      };
      if (win > 0) playSound(big ? 'chest' : show.sounds.win);
    } catch (error) {
      banditAuto = false;
      toast(error.message);
    } finally {
      answer?.showCharacter?.();
      spinning = false;
      if (answer) apply(answer);
      else if (!gone) render();
    }
    if (answer) spinOn(answer.bandit);
  }

  // Auto's next spin (#447), a moment after this one ended so its win
  // shows, longer after a win and longest after a big one, while the page
  // is the bandit's, in sight, and the gold lasts for the stake; when it
  // does not, Auto stops (and the words under the machine say when the gold
  // is short).
  function spinOn({ win, total }) {
    clearTimeout(autoTimer);
    autoTimer = null;
    if (!banditAuto || gone) return;
    if (tab !== 'bandit' || document.hidden || state.character.gold < banditStake * banditLines) {
      stopAuto();
      return;
    }
    const pause = win <= 0 ? 700 : win >= casino.bandit.bigWin * total ? 2500 : 1500;
    autoTimer = setTimeout(() => {
      autoTimer = null;
      if (banditAuto && !gone && tab === 'bandit') spinBandit();
    }, pause);
  }

  // Auto on: a spin now, unless one runs (its end starts the next); off:
  // the spin that runs ends and no other follows.
  function toggleAuto() {
    if (banditAuto) {
      stopAuto();
      return;
    }
    banditAuto = true;
    render();
    if (!spinning) spinBandit();
  }

  function stopAuto() {
    clearTimeout(autoTimer);
    autoTimer = null;
    if (!banditAuto) return;
    banditAuto = false;
    if (!gone) render();
  }

  // Auto stops when the game goes out of sight (the phone's screen off,
  // another app): nobody would watch the gold go.
  const outOfSight = () => {
    if (document.hidden) stopAuto();
  };
  document.addEventListener('visibilitychange', outOfSight);

  // The Jednoręki bandyta (#350): its machine (bandit-machine.js), spun by
  // its lever, and under it, on a computer beside it, the rules in short
  // (2104, the author: „nie rozumiem tych zasad … jak to działa”) on two
  // plaques in a row: three of the cheapest creature, the stake times its
  // multiplier, and the wild, any creature. Then one row of the
  // settings (1862: „niepotrzebnie ten ekran jest tak rozjechany że trzeba
  // scrollować”): the number of lines side by side, and the stake per line
  // with a step either way and what the whole spin costs under it. Then a
  // line that the lever spins, or the last spin's win and words, and the
  // rules in full folded. On a phone the machine is as large as leaves all
  // this but the folded rules on the screen (styles.css).
  function banditCard() {
    const { texts, bandit, show } = casino;
    const { stakes, lineChoices } = bandit;
    const gold = state.character.gold;
    const cost = banditStake * banditLines;
    const short = gold < cost;
    machine ??= banditMachine(bandit, show, { pull: () => spinBandit(), auto: () => toggleAuto() });
    machine.update(bandit);
    machine.setLines(banditLines);
    machine.setLever({ label: short ? texts.banditShort : say(texts.banditSpin, { total: cost }), ready: !short && !spinning && !banditAuto });
    // Auto (#447): Stop while the machine spins by itself; with the gold
    // short for a spin it cannot start.
    machine.setAuto({
      on: banditAuto,
      label: banditAuto ? texts.banditStop : texts.banditAuto,
      title: banditAuto ? texts.banditStopHint : texts.banditAutoHint,
      disabled: !banditAuto && short,
    });
    const at = Math.max(0, stakes.indexOf(banditStake));
    const stepButton = (sign, text) =>
      h('button', {
        type: 'button',
        class: 'button button--world duration-step',
        'aria-label': text,
        text: sign < 0 ? '−' : '+',
        disabled: spinning || banditAuto || stakes[at + sign] === undefined,
        onClick: () => chooseBandit({ stake: stakes[at + sign] }),
      });
    const group = (caption, control) => h('div', { class: 'bandit-group' }, h('p', { class: 'bandit-caption', 'aria-hidden': 'true', text: caption }), control);
    const lineChoice = h(
      'div',
      { class: 'segmented segmented--three bandit-line-choice', role: 'group', 'aria-label': texts.banditLinesPick, 'data-guide': 'casino-bandit-lines' },
      lineChoices.map((count, index) =>
        h('button', {
          type: 'button',
          class: 'segmented-option',
          'aria-pressed': String(count === banditLines),
          'aria-label': texts.banditLineNames[index] ?? String(count),
          disabled: spinning || banditAuto,
          text: String(count),
          onClick: () => chooseBandit({ lines: count }),
        }),
      ),
    );
    const stakeChoice = h(
      'div',
      { class: 'bandit-stake', role: 'group', 'aria-label': texts.banditStake, 'data-guide': 'casino-bandit-stake' },
      stepButton(-1, t('Mniejsza stawka')),
      h(
        'p',
        { class: 'bandit-stake-value', 'aria-live': 'polite' },
        h('span', { class: 'bandit-stake-gold', text: t('{gold} zł', { gold: formatNumber(banditStake) }) }),
        h('span', { class: 'bandit-stake-total', text: say(texts.banditTotal, { total: cost }) }),
      ),
      stepButton(1, t('Większa stawka')),
    );
    // Under the settings one paragraph of two lines' room, so nothing moves
    // when it changes: what the lever does before the first spin, nothing
    // while the reels run, after a spin its win and Szczęsny's words, or that
    // the gold is short.
    const status = () => {
      if (short) return h('p', { class: 'bandit-status bandit-status--short', role: 'status', text: texts.banditShort });
      if (!banditResult) return h('p', { class: 'bandit-status', text: spinning ? '' : texts.banditLever });
      return h(
        'p',
        { class: `bandit-status${banditResult.win ? ' bandit-status--win' : ''}`, role: 'status' },
        h(
          'span',
          {},
          banditResult.text && h('strong', { class: 'bandit-status-win', text: banditResult.text }),
          banditResult.text && ' ',
          h('span', { class: 'bandit-status-words', text: t('„{line}”', { line: banditResult.words }) }),
        ),
      );
    };
    const wild = bandit.symbols.find((one) => one.wild);
    const [cheapest] = bandit.symbols;
    // The pictures read out by their creature's name and count.
    const pictures = (symbol, count) =>
      h(
        'span',
        { class: 'bandit-rule-pictures', role: 'img', 'aria-label': count > 1 ? `${count} × ${symbol.name}` : symbol.name },
        Array.from({ length: count }, () => monsterSprite(symbol.monster)),
      );
    const odds = say(texts.banditOdds, { chance: percent(bandit.hit), back: Math.round(bandit.back * 100) });
    const rules = h(
      'div',
      { class: 'bandit-rules', 'data-guide': 'casino-bandit-rules' },
      h('p', { class: 'bandit-rule' }, pictures(cheapest, 3), h('span', { text: say(texts.banditRuleThree, { pays: cheapest.pays }) })),
      wild && h('p', { class: 'bandit-rule' }, pictures(wild, 1), h('span', { text: texts.banditRuleWild })),
      // Apple wants the chances in sight, not under „Jak to działa?”.
      inIosApp() && h('p', { class: 'bandit-rule', text: odds }),
    );
    return h(
      'section',
      { class: 'card casino-game casino-bandit', 'data-guide': 'casino-bandit' },
      h(
        'div',
        { class: 'bandit-layout' },
        machine.element,
        h(
          'div',
          { class: 'stack bandit-controls' },
          rules,
          h('div', { class: 'bandit-deck' }, group(texts.banditLinesLabel, lineChoice), group(texts.banditStake, stakeChoice)),
          status(),
          howItWorks(null, [
            texts.banditAbout,
            texts.banditLinesAbout,
            texts.banditPaysAbout,
            wild && say(texts.banditWildAbout, { name: wild.name }),
            !inIosApp() && odds,
            texts.banditStakeAbout,
            texts.banditAutoAbout,
          ].filter(Boolean)),
        ),
      ),
    );
  }

  function render() {
    clearTimeout(timer);
    // Where the page stands, read before the redraw and kept after it
    // (#350): while the new panel is built the bandit's machine, kept
    // between redraws, has left the page, and a tapped button going with
    // the old panel makes the browser measure the page short for a moment
    // and take it back to its top, away from the controls under the
    // machine.
    const y = window.scrollY;
    // A game or the Karty where the Salon has them not: the board instead.
    if (tab && casino && !casino[tab]) {
      location.replace(BOARD);
      return;
    }
    const top = tab ? pageHeading() : null;
    if (failure && tab !== 'cards') {
      holder.replaceChildren(h('div', { class: 'stack' }, top, systemPanel(failure.message)));
      return;
    }
    // The Karty ask for their own (cards.js); the games wait for the Salon.
    const body =
      tab === 'cards'
        ? cardsPanel()
        : !casino
          ? h('p', { class: 'muted', text: t('Wczytywanie Salonu Gier…') })
          : tab === 'lottery'
            ? lotteryCard()
            : tab === 'wheel'
              ? WHEEL_MOCK // MAKIETA (?makieta=kolo): the Wheel by the proposal, in a made-up day.
                ? wheelMock(casino)
                : wheelCard()
              : tab === 'bandit'
                ? banditCard()
                : board();
    holder.replaceChildren(h('div', { class: 'stack' }, top, body));
    if (window.scrollY !== y) window.scrollTo(0, y);
    if (!casino?.wheel) return;
    // At midnight the draw comes and the pools are new: the Salon is asked
    // again then.
    const next = Math.min(casino.lottery.endsAt, casino.wheel.endsAt);
    timer = setTimeout(load, Math.max(5000, next - serverNow() + 60000));
  }

  render();
  load();
  return {
    // The page the address names now (screens/settlement.js, follow).
    go(next) {
      if (gone) return;
      tab = next.tab ?? null;
      sub = next.sub ?? null;
      // Auto spins only on the bandit's own page (#447).
      if (tab !== 'bandit') {
        clearTimeout(autoTimer);
        autoTimer = null;
        banditAuto = false;
      }
      render();
    },
    unmount() {
      gone = true;
      clearTimeout(timer);
      clearTimeout(autoTimer);
      document.removeEventListener('visibilitychange', outOfSight);
      cards?.unmount();
    },
  };
}
