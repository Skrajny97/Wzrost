// The orders on the Tablica zleceń as notes of parchment nailed to its planks
// (3549; the author, 25.12.2026: „Niech te zlecenia się też lepiej wyświetlają
// w sensie będą ładniej zwizualizowane”): the day's golden and wide, the
// week's wide too, with the master of the Bractwo who posts it, and the others
// two by two on a phone and four in a row on a computer. Each shows who asks,
// what for and how much of it there is, the gold and the share of an acorn of
// the oak (the author: „niech te zlecenia mają napisane ile procent żołędzia
// dają albo coś”), „Oddaj” and the die. What a note has no room for is in its
// window, which a tap anywhere else on the note opens: the sentence, till when
// the order hangs, how much of the good lies in the Skrzynia Konta, what goes
// of any materials, „Poproś gildię”.
//
// The orders come from the server (orderView in src/server/settlement.js): up
// to three goods each (`goods`), who asks (`who`) and the percent of an acorn
// (`acorn`); `chest` has the pieces of each of those goods in the Skrzynia
// Konta, by the order's id.

import { oakLeaf } from './oak-mark.js';
import { cropSprite, dishSprite, fishSprite, goldArt, herbSprite, itemSprite, materialSprite, mineralSprite, orderSprite, potionSprite, resourceArt, oakSprite } from './art.js';
import { fxOrderDelivered, noteHanging, noteTurning, pinNotes } from './board-fx.js';
import { h, icon, setTimer } from './dom.js';
import { countOf, formatCountdown, formatDecimal, formatHours, formatNumber, plural } from './format.js';
import { askGuildButton } from './guild-requests.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { sharp } from './sharp.js';
import { playSound } from './sound.js';
import { call, serverNow } from './state.js';
import { closeSheet, confirmAction, openSheet, rerollDie, rerollsText, toast, withButton } from './ui.js';
// [Bractwa]
import { worldOn } from './screens/brotherhoods.js';
// [/Bractwa]

// The day's order and the week's by their ids; any other hangs in a slot.
const lookOf = ({ id }) => (id === 'daily' ? 'day' : id === 'weekly' || id === 'weekly-more' ? 'week' : 'slot');
const goodsOf = (order) => order.goods ?? [order];

// Whether the character itself has all an order asks for (the gold dots).
export const orderReady = (order) => Boolean(order) && goodsOf(order).every((good) => good.have >= good.count);

// What is left of an order's time on the board: days, then hours.
function timeLeft(ms) {
  const hours = Math.max(0, ms) / 3600000;
  const days = Math.floor(hours / 24);
  return days > 0 ? countOf(days, 'dzień', 'dni', 'dni') : formatHours(Math.max(hours, 1 / 60));
}

// "21 × Kwarc", and for any materials of a rarity "16 materiałów rzadkich". The
// count and its sign stay on one line of a long name.
const askOf = (good) => (good.forms ? countOf(good.count, ...good.forms) : `${formatNumber(good.count)}\u00a0× ${good.label}`);

// The goods of an order with what there is of each: the character's own pieces
// that go (`own`), those the Skrzynia Konta adds to them (`fromChest`), all it
// holds (`inChest`), and how many are missing with both.
function stockOf(order, chest) {
  const inside = [chest[order.id] ?? []].flat();
  return goodsOf(order).map((good, index) => {
    const own = Math.min(good.have, good.count);
    const inChest = inside[index] ?? 0;
    const fromChest = Math.min(inChest, good.count - own);
    return { good, own, inChest, fromChest, missing: good.count - own - fromChest };
  });
}
const whole = ({ good, own }) => own >= good.count;
// How an order can be handed over: with the character's own goods, with the
// chest's too, or not yet.
const wayOf = (stock) => (stock.every(whole) ? 'own' : stock.every(({ missing }) => missing === 0) ? 'chest' : null);

// The picture of a good (#459; the author, 18.12.2026: „niech też przy każdym
// zleceniu będzie ikona danego przedmiotu który jest oczekiwany”): for any
// materials of a rarity the material of that rarity, for a Warsztat's or a
// jeweler's item its pattern. The oak's window shows it too (oak.js).
const GOOD_ART = {
  herb: herbSprite,
  potion: potionSprite,
  material: (key) => materialSprite(key.startsWith('any:') ? `material:${key.slice(4)}` : key),
  part: materialSprite,
  resource: (key) => resourceArt(key, 32),
  fish: fishSprite,
  crop: cropSprite,
  dish: dishSprite,
  mineral: mineralSprite,
  craft: (key) => itemSprite({ base: key }),
  jewel: (key) => itemSprite({ base: key }),
};
export const orderArt = ({ kind, key }) => sharp(GOOD_ART[kind]?.(key) ?? null);

// A good in its frame, with a tick once there is enough of it, or a small
// chest where the Skrzynia Konta makes up the rest.
function goodPicture(stock) {
  const state = whole(stock) ? 'whole' : stock.missing === 0 ? 'chest' : null;
  return h('span', { class: 'order-pic' }, orderArt(stock.good), state && h('span', { class: `order-mark order-mark--${state}` }, icon(state === 'whole' ? 'check' : 'coffer', { size: 14 })));
}

// The bar of a good: the character's own pieces, then the chest's, lighter.
function fillBar({ good, own, fromChest }) {
  const part = (className, count) => count > 0 && h('i', { class: className, style: { width: `${Math.round((count / good.count) * 1000) / 10}%` } });
  return h('span', { class: `order-fill${own >= good.count ? ' is-whole' : ''}` }, part('order-fill-own', own), part('order-fill-chest', fromChest));
}

// "9 / 21", and with the chest's pieces "9 + 12 / 21", a small chest by them.
function countText({ good, own, fromChest, missing }) {
  const chest = fromChest > 0 && [own > 0 && `${formatNumber(own)} + `, h('span', { class: 'order-count-chest' }, icon('coffer', { size: 14 }), formatNumber(fromChest))];
  return h('span', { class: `order-count${missing === 0 ? ' is-whole' : ''}` }, chest || formatNumber(good.have), ` /\u00a0${formatNumber(good.count)}`);
}

// A good's name, its bar and its count, one under another.
const goodLine = (stock) => h('span', { class: 'order-line' }, h('b', { class: 'order-name', text: askOf(stock.good) }), fillBar(stock), countText(stock));

const goldPay = (order) => h('span', {}, sharp(goldArt(32)), formatNumber(order.gold));
const acornPay = (order) => order.acorn > 0 && h('span', { class: 'order-share' }, orderSprite('acorn'), `+${formatDecimal(order.acorn)}%`);
const pointsPay = (order) => order.systemPoints > 0 && h('span', { class: 'order-points' }, icon(SYSTEM_POINTS_ICON, { size: 22 }), t('+{points} PS', { points: formatNumber(order.systemPoints) }));

const storyText = (order) => h('p', { class: 'order-story', text: t('„{line}”', { line: order.story }) });
// Who asks, with their Bractwo: "Dobrochna, Bractwo Kowali", and on the week's
// note, by its `short` name, "…, Kowale".
const whoText = (order, short = order.brotherhoodName) => [order.who?.name, short].filter(Boolean).join(', ');
const labelsOf = (order, look) =>
  [look === 'day' && t('Zlecenie dnia'), look === 'week' && t('Zlecenie tygodnia'), order.special && t('Zlecenie specjalne'), order.extra && t('Dodatkowe zlecenie')].filter(Boolean);

/**
 * The orders' part of the Tablica: the board with its notes and, under it,
 * the day's rerolls left. `board` and `brotherhoods` are the Osada's as the
 * server tells them, `apply` takes the server's answer to an action and draws
 * the screen again, and `clocks` gets what keeps the countdowns right every
 * second. `oakFrom`: the level the oak's privileges open from, for a character
 * still below it (the author, 25.12.2026: „Ten dąb to powinien być
 * odblokowywany od 100 poziomu”), or null; till then the orders come without
 * their share of an acorn.
 */
export function ordersBoard({ board, brotherhoods, chest, apply, clocks, oakFrom = null }) {
  // Till when an order hangs: a slot's its own week, the day's and the week's
  // till the next one comes.
  const endOf = (order, look) => ({ day: board.dailyEndsAt, week: board.weeklyEndsAt })[look] ?? order.expiresAt;

  // Handing an order over; with goods of the Skrzynia Konta the game asks
  // first (#534, the author, 20.12.2026) and says what is taken of each.
  async function deliver(order, stock) {
    const withChest = wayOf(stock) === 'chest';
    if (withChest) {
      const taken = stock.filter(({ fromChest }) => fromChest > 0);
      const sure = await confirmAction({
        title: t('Wziąć ze Skrzyni Konta?'),
        text:
          stock.length === 1
            ? t('Brakuje Ci {count} szt. Weźmiesz je ze Skrzyni Konta i od razu oddasz zlecenie.', { count: formatNumber(taken[0].fromChest) })
            : t('Brakujące sztuki weźmiesz ze Skrzyni Konta i od razu oddasz zlecenie.'),
        details:
          stock.length > 1 &&
          h('ul', { class: 'order-taken' }, taken.map(({ good, fromChest }) => h('li', {}, orderArt(good), h('span', { text: `${formatNumber(fromChest)} × ${good.label}` })))),
        confirmLabel: t('Weź i oddaj'),
      });
      if (!sure) return;
    }
    const answer = await call('POST', '/api/settlement/deliver', { orderId: order.id, ...(withChest && { fromChest: true }) });
    const { gold, systemPoints, generous, parts, gem } = answer.delivered;
    const paid = systemPoints
      ? t('Zlecenie oddane: +{gold} złota, +{points} PS.', { gold: formatNumber(gold), points: systemPoints })
      : t('Zlecenie oddane: +{gold} złota.', { gold: formatNumber(gold) });
    // What the oak's privileges added (oakPayment on the server).
    const more = [
      generous && t('Hojny klient: zapłata jest podwójna.'),
      parts && t('Części: {list}.', { list: parts.map((one) => `${one.name} ×${one.count}`).join(', ') }),
      gem && t('Kamień tygodnia: {gem}.', { gem }),
    ].filter(Boolean);
    // The note as it hangs, stamped and falling once the board is drawn without it.
    const hanging = noteHanging(order.id);
    closeSheet();
    toast([paid, ...more].join(' '));
    apply(answer);
    fxOrderDelivered(hanging);
  }
  const deliverButton = (order, stock) => {
    const short = !wayOf(stock);
    return h('button', { type: 'button', class: `order-button${short ? ' order-button--short' : ''}`, text: t('Oddaj'), disabled: short, onClick: (event) => withButton(event.currentTarget, () => deliver(order, stock)) });
  };

  // The die (24.11.2026): the order drawn anew at once, for free, while
  // today's rerolls last; not the week's nor the day's. It is the only way to
  // change an order: „Odrzuć” is gone (the author, 24.11.2026: „Usuń odrzuć z
  // tablicy zleceń zostaw samo przelosowanie”).
  const die = (order) =>
    board.reroll &&
    rerollDie({
      label: t('Przelosuj zlecenie: {order}', { order: goodsOf(order).map(askOf).join(', ') }),
      rerolls: board.reroll,
      className: 'order-die',
      reroll: async () => {
        const answer = await call('POST', '/api/settlement/reroll', { orderId: order.id });
        playSound('system');
        toast(t('Nowe zlecenie na tablicy.'));
        noteTurning(order.id);
        apply(answer);
      },
    });

  // "Poproś gildię" for what is missing of a good with the chest's pieces too
  // (346 A): the herb, the potion or the material, for any materials of a
  // rarity the material of that rarity; fish, crops and dishes as the guild's
  // requests name them (#459). Nobody is asked for the others.
  function askGuild({ good, missing }) {
    if (missing === 0) return null;
    const { kind, key, label } = good;
    if (['herb', 'potion', 'mineral'].includes(kind)) return askGuildButton({ kind, key, name: label, missing });
    if (['fish', 'crop', 'dish'].includes(kind)) return askGuildButton({ kind: 'pantry', key, name: label, missing });
    if (kind !== 'material') return null;
    return askGuildButton(good.forms ? { kind, rarity: key.slice(key.lastIndexOf(':') + 1), missing } : { kind, key, name: label, missing });
  }

  // An order's window: who asks and their sentence, each good larger with what
  // there is of it here and in the Skrzynia Konta, what the order gives, till
  // when it hangs and how it is handed over.
  function openOrder(order, look) {
    const stock = stockOf(order, chest);
    const has = (...kinds) => stock.some(({ good }) => kinds.includes(good.kind));
    const good = (one) => {
      const { have, count } = one.good;
      return h(
        'li',
        { class: 'order-good' },
        goodPicture(one),
        h(
          'div',
          { class: 'order-line' },
          h('b', { class: 'order-name', text: askOf(one.good) }),
          localStorage.getItem('mock.marks') && h('span', { class: 'order-half' }, 'O połowę mniej niż zwykle', oakLeaf()),
          fillBar(one),
          h('span', { class: `order-count${whole(one) ? ' is-whole' : ''}`, text: whole(one) ? t('Masz {count}', { count: formatNumber(have) }) : t('Masz {have} z {count}', { have: formatNumber(have), count: formatNumber(count) }) }),
          one.inChest > 0 && h('span', { class: 'order-count order-count--inside' }, icon('coffer', { size: 16 }), t('W Skrzyni Konta: {count}', { count: formatNumber(one.inChest) })),
          askGuild(one),
        ),
      );
    };
    const gives = (art, text) => h('li', {}, h('span', { class: 'order-gives-art' }, art), h('span', {}, text));
    const fact = (text) => h('p', { class: 'order-fact', text });
    const end = endOf(order, look);
    openSheet(
      h(
        'div',
        { class: `order-window order-window--${look}` },
        h(
          'div',
          { class: 'order-stage', 'aria-hidden': 'true' },
          order.who && orderSprite(look === 'week' ? `master-${order.brotherhood}` : `folk-${order.who.id}`),
          orderSprite(`seal-${order.brotherhood}`),
        ),
        h('div', { class: 'order-window-head' }, labelsOf(order, look).map((text) => h('p', { class: 'order-label', text })), h('h2', { class: 'sheet-title order-title', text: whoText(order) }), storyText(order)),
        h('ul', { class: `order-goods order-goods--${stock.length}` }, stock.map(good)),
        h('p', { class: 'order-gives-title', text: t('Za to zlecenie dostaniesz:') }),
        h(
          'ul',
          { class: 'order-gives' },
          gives(sharp(goldArt(32)), t('{gold} złota', { gold: formatNumber(order.gold) })),
          localStorage.getItem('mock.marks') && [gives(oakSprite('perk-generous-client'), ['Szansa 1 na 5 na dwa razy więcej złota', oakLeaf()]), gives(oakSprite('perk-order-parts'), ['3 losowe części do Rzemiosła', oakLeaf()])],
          order.acorn > 0 && gives(orderSprite('acorn'), t('{percent}% żołędzia na Dębie Bractw', { percent: formatDecimal(order.acorn) })),
          // [Bractwa]
          // Only with the Bractwa module has a Bractwo a reputation of its own.
          worldOn() &&
            order.reputation > 0 &&
            gives(orderSprite(`seal-${order.brotherhood}`), t('{points} reputacji: {brotherhood}', { points: formatNumber(order.reputation), brotherhood: order.brotherhoodName })),
          // [/Bractwa]
          order.systemPoints > 0 && gives(icon(SYSTEM_POINTS_ICON, { size: 26 }), `${formatNumber(order.systemPoints)} ${plural(order.systemPoints, 'Punkt Systemu', 'Punkty Systemu', 'Punktów Systemu')}`),
        ),
        order.extra && fact(t('Dodatkowe zlecenie nie daje Punktów Systemu.')),
        end && fact(t('Termin: jeszcze {time}', { time: timeLeft(end - serverNow()) })),
        has('craft') && fact(t('Wyroby z Warsztatu oddajesz z plecaka, najpierw najsłabsze. Z Przechowalni włożysz je do plecaka w Warsztacie.')),
        has('jewel') && fact(t('Biżuterię od jubilera oddajesz z plecaka, najpierw najsłabszą. Liczy się ta zrobiona od wersji 0.8.11.')),
        // Materials of a rarity: what goes, once there are enough (#295: the
        // one material of the rarity).
        goodsOf(order).map(({ takes }) => takes && fact(t('Oddasz: {list}.', { list: takes.map((one) => `${formatNumber(one.count)} × ${one.name}`).join(', ') }))),
        wayOf(stock) && deliverButton(order, stock),
      ),
    );
  }

  // Zlecenia po Twojemu, the oak's privilege (a player's idea, 26.12.2026:
  // „opcja kliknięcia w materiał do oddania i wyboru innego, np z 2 czy 3
  // propozycji”): what else this order may ask for, one of which takes its
  // place, once.
  function openSwap(order) {
    const goodsRow = (one, does) => {
      const stock = stockOf(one, chest);
      return h(
        'li',
        { class: `order-offer${does ? '' : ' order-offer--now'}` },
        !does && h('p', { class: 'order-label', text: t('Teraz') }),
        h('div', { class: 'order-offer-goods' }, stock.map((each) => h('div', { class: 'order-good' }, goodPicture(each), goodLine(each)))),
        h('div', { class: 'order-offer-foot' }, h('div', { class: 'order-pay' }, goldPay(one), acornPay(one)), does && h('button', { type: 'button', class: 'order-button', text: t('Wybierz'), onClick: (event) => withButton(event.currentTarget, does) })),
      );
    };
    const choose = (choice) => async () => {
      const answer = await call('POST', '/api/settlement/swap', { orderId: order.id, choice });
      playSound('system');
      noteTurning(order.id);
      closeSheet();
      apply(answer);
    };
    openSheet(
      h(
        'div',
        { class: 'order-window order-window--slot order-swaps' },
        h('div', { class: 'order-window-head' }, h('h2', { class: 'sheet-title order-title', text: t('Co chcesz oddać?') }), h('p', { class: 'order-story', text: t('W każdym zleceniu zmienisz towar raz.') })),
        h('ul', { class: 'order-offers' }, goodsRow(order, null), order.swaps.map((one, index) => goodsRow(one, choose(index)))),
      ),
    );
  }
  const swapButton = (order) => order.swaps?.length > 0 && h('button', { type: 'button', class: 'order-swap', 'aria-haspopup': 'dialog', onClick: () => openSwap(order) }, icon('swap', { size: 18 }), t('Zmień towar'));

  // A note's own button, over all of it but „Oddaj” and the die, which opens
  // its window. It says the whole note to a screen reader, so the note's own
  // words are left out there.
  const openButton = (order, look, stock) =>
    h('button', {
      type: 'button',
      class: 'order-open',
      'aria-haspopup': 'dialog',
      'aria-label': [
        ...labelsOf(order, look),
        ...stock.map(({ good, inChest }) =>
          [askOf(good), t('Masz {have} z {count}', { have: formatNumber(good.have), count: formatNumber(good.count) }), inChest > 0 && t('W Skrzyni Konta: {count}', { count: formatNumber(inChest) })].filter(Boolean).join(', '),
        ),
        t('{gold} złota', { gold: formatNumber(order.gold) }),
        order.acorn > 0 && t('{percent}% żołędzia na Dębie Bractw', { percent: formatDecimal(order.acorn) }),
      ]
        .filter(Boolean)
        .join('. '),
      onClick: () => openOrder(order, look),
    });

  // A note: its face, then what the order gives beside its buttons.
  const note = (order, look, stock, className, ...face) =>
    h(
      'article',
      // What it is and what it asks for, for the board's motion (board-fx.js).
      { class: `order-note${className}`, 'data-order': order.id, 'data-key': [order.id, ...goodsOf(order).map((good) => `${good.kind}:${good.key}:${good.count}`)].join('|') },
      openButton(order, look, stock),
      h('span', { class: 'order-nail', 'aria-hidden': 'true' }),
      h('div', { class: 'order-face', 'aria-hidden': 'true' }, face),
      h(
        'div',
        { class: 'order-foot' },
        look === 'slot' && swapButton(order),
        h('div', { class: 'order-pay', 'aria-hidden': 'true' }, goldPay(order), look !== 'slot' && acornPay(order), pointsPay(order)),
        h('div', { class: 'order-do' }, deliverButton(order, stock), look === 'slot' && die(order)),
      ),
    );

  // The day's order: who asks and the good, then what for.
  function dayNote(order) {
    const stock = stockOf(order, chest);
    const [first] = stock;
    const name = askOf(first.good);
    return note(
      order,
      'day',
      stock,
      ' order-note--wide order-note--day',
      h('div', { class: 'order-pics' }, order.who && orderSprite(`folk-${order.who.id}`), stock.map(goodPicture)),
      h(
        'div',
        { class: 'order-text' },
        h('p', { class: 'order-label', text: t('Zlecenie dnia') }),
        h('b', { class: `order-name${name.length > 14 ? ' order-name--long' : ''}`, text: name }),
        storyText(order),
        whole(first) ? h('span', { class: 'order-count is-whole', text: t('Masz {count}', { count: formatNumber(first.good.have) }) }) : [fillBar(first), countText(first)],
      ),
    );
  }

  // The week's order: the master who posts it, then its one to three goods
  // side by side.
  function weekNote(order) {
    const stock = stockOf(order, chest);
    return note(
      order,
      'week',
      stock,
      ' order-note--wide order-note--week',
      board.weeklyEndsAt && h('p', { class: 'order-term', text: t('jeszcze {time}', { time: timeLeft(board.weeklyEndsAt - serverNow()) }) }),
      h(
        'div',
        { class: 'order-head' },
        orderSprite(`master-${order.brotherhood}`),
        h(
          'div',
          { class: 'order-text' },
          [t('Zlecenie tygodnia'), order.extra && t('Dodatkowe')].filter(Boolean).map((text) => h('p', { class: 'order-label', text })),
          h('b', { class: 'order-who', text: whoText(order, brotherhoods.find((one) => one.id === order.brotherhood)?.short) }),
          storyText(order),
        ),
      ),
      h('div', { class: `order-goods order-goods--${stock.length}` }, stock.map((one) => h('div', { class: 'order-good' }, goodPicture(one), goodLine(one)))),
    );
  }

  // Any other order: an acorn's share and the wax seal of the Bractwo in the
  // corners, who asks with the good, or two goods alone. Without the oak, the
  // name of who asks stands in the acorn's corner.
  function slotNote(order) {
    const stock = stockOf(order, chest);
    const label = order.special ? t('Specjalne') : order.extra ? t('Dodatkowe') : null;
    return note(
      order,
      'slot',
      stock,
      '',
      h('div', { class: 'order-top' }, acornPay(order) || h('span', { class: 'order-asker', text: order.who?.name }), orderSprite(`seal-${order.brotherhood}`)),
      h('div', { class: 'order-pics' }, stock.length === 1 && order.who && orderSprite(`folk-${order.who.id}`), stock.map(goodPicture)),
      stock.map(goodLine),
      label && h('p', { class: 'order-label', text: label }),
    );
  }

  // A place on the planks without a note, and what comes there; `art`: the dim
  // picture over the words. With `at` its words count down to that moment.
  function emptyPlace(words, { at = null, art = null, thin = false } = {}) {
    const line = h('p', {});
    const show = (now) => (at ? setTimer(line, words(formatCountdown(at - now))) : (line.textContent = words));
    show(serverNow());
    if (at) clocks.push(show);
    return h('div', { class: `order-place${thin ? ' order-place--thin' : ''}` }, art, line);
  }

  const wide = [
    board.daily ? dayNote(board.daily) : board.dailyDone && emptyPlace((time) => t('Zlecenie dnia oddane. Następne za {time}', { time }), { at: board.dailyEndsAt, thin: true }),
    board.weekly ? weekNote(board.weekly) : board.weeklyDone && emptyPlace(t('Zlecenie tygodnia oddane. Następne w poniedziałek.'), { thin: true }),
    board.weeklyMore && weekNote(board.weeklyMore),
  ].filter(Boolean);
  // Two wide notes share a row of a computer's board; one alone, or the first
  // of three, takes all of it.
  const notes = wide.filter((one) => one.classList.contains('order-note'));
  if (notes.length % 2 === 1) notes[0].classList.add('order-note--row');
  const slots = board.slots.map((slot) => (slot.order ? slotNote(slot.order) : emptyPlace((time) => t('Nowe zlecenie za {time}', { time }), { at: slot.readyAt })));
  // The fourth place, till the oak's privilege opens it.
  const fourth =
    slots.length === 3 &&
    emptyPlace(oakFrom ? t('Czwarte zlecenie odblokujesz na Dębie Bractw, od {level}. poziomu', { level: oakFrom }) : t('Czwarte zlecenie odblokujesz na Dębie Bractw'), { art: orderSprite('acorn') });
  const planks = h('div', { class: 'orders-board' }, wide, slots, fourth);
  pinNotes(planks);
  return h(
    'section',
    { class: 'orders-part', 'aria-label': t('Zlecenia') },
    planks,
    // The dice's rerolls left today, while an order has its die (24.11.2026).
    board.reroll && board.slots.some((slot) => slot.order) && h('p', { class: 'board-rerolls orders-rerolls', text: rerollsText(board.reroll) }),
  );
}
