// Moc, the simplified mode's one number (1690 A, 1692 B, 1693 A, 1698 A;
// the author, 12.12.2026: „Moze zastąpić wtedy widok statystyk widokiem
// "Mocy przedmiotu"”, and for the companions: „trzeba jeszcze Towarzyszy
// tak samo uprościć”): switched in Ustawienia and kept with the character
// (`simpleMode`). An item shows its Moc and whether it is better or worse
// by that alone, the server's `power` and `verdict` (preview.js), never
// "coś za coś"; every other number waits under "Szczegóły".

import { BARE_LINES, compareBare, followBare, setCompareBare } from './compare-bare.js';
import { fill, h } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { state } from './state.js';

export const simpleMode = () => Boolean(state.character?.simpleMode);

// A change of Moc as the cards show it („+276”, „−89”), its arrow before it
// (the bag's green up, red down).
export const signedPower = (change) => `${change > 0 ? '+' : change < 0 ? '−' : ''}${formatNumber(Math.abs(change))}`;
export const powerChange = (change) =>
  h('span', { class: `simple-change verdict verdict--${change > 0 ? 'better' : change < 0 ? 'worse' : 'same'}`, text: signedPower(change) });

const verdictOf = (change) => (change > 0 ? 'better' : change < 0 ? 'worse' : 'same');

// The verdict's line under the card: against what is worn in the slot, or,
// for an empty slot, of the change alone; for the character or a companion
// (`female`: a towarzyszka).
const LINES = {
  character: {
    worn: {
      better: 'Lepszy od założonego: postać będzie silniejsza.',
      worse: 'Gorszy od założonego: postać będzie słabsza.',
      same: 'Taki sam jak założony.',
    },
    empty: {
      better: 'Postać będzie silniejsza.',
      worse: 'Postać będzie słabsza.',
      same: 'Postać nie będzie ani silniejsza, ani słabsza.',
    },
  },
  male: {
    worn: {
      better: 'Lepszy od założonego: towarzysz będzie silniejszy.',
      worse: 'Gorszy od założonego: towarzysz będzie słabszy.',
      same: 'Taki sam jak założony.',
    },
    empty: {
      better: 'Towarzysz będzie silniejszy.',
      worse: 'Towarzysz będzie słabszy.',
      same: 'Towarzysz nie będzie ani silniejszy, ani słabszy.',
    },
  },
  female: {
    worn: {
      better: 'Lepszy od założonego: towarzyszka będzie silniejsza.',
      worse: 'Gorszy od założonego: towarzyszka będzie słabsza.',
      same: 'Taki sam jak założony.',
    },
    empty: {
      better: 'Towarzyszka będzie silniejsza.',
      worse: 'Towarzyszka będzie słabsza.',
      same: 'Towarzyszka nie będzie ani silniejsza, ani słabsza.',
    },
  },
};
export const powerLine = (verdict, { who = 'character', empty = false, bare = false } = {}) => (bare && !empty ? BARE_LINES[verdict] : LINES[who]?.[empty ? 'empty' : 'worn']?.[verdict]) ?? null;

// An item's Moc in one line, for a sheet that names it and leaves its card
// to a tap (guild-chest-open.js).
export const itemPower = (power) => h('p', { class: 'item-stats item-power' }, `${t('Moc przedmiotu: {power}', { power: formatNumber(power.item) })} `, power.change !== undefined && powerChange(power.change));

// An item's Moc now and after a work on it, with the change („Moc przedmiotu: 340 →
// 365 +25”): the Kowadło's next upgrade, the smith's raise of its level. `power`: the
// Moc after it (`item`) and by how much it grows (`change`).
export const raisedPower = ({ item, change }) =>
  h(
    'p',
    { class: 'simple-anvil' },
    h('span', { text: t('Moc przedmiotu: {now} → {after}', { now: formatNumber(item - change), after: formatNumber(item) }) }),
    ' ',
    powerChange(change),
  );

// The card of what an item gives (1690 A, accepted by the author on
// 12.12.2026): its Moc, how much stronger its wearer is with it than with
// its slot empty, big, and beside it by how much that is more or less than
// what is worn there; under it the Moc of what is worn there, the wearer's
// Moc before and after, and the verdict by it. `power`: { now, item,
// change, worn } (worn: null for an empty slot). `who`: 'character', or a
// companion's 'male' or 'female', with its `name`. A worn item (`equipped`)
// has its own Moc and its wearer's. `named`: the card says whose it is
// under its title, where nothing else on the screen does (powerBox). `real`:
// the numbers are without what was put into the two items (bareSwitch), and
// these ({ now, change }) say what putting it on at once does to the wearer's.
export function powerCard(power, { who = 'character', name = '', equipped = false, named = false, real = null } = {}) {
  const mine = who === 'character';
  const own = (now, after) =>
    mine
      ? after === undefined
        ? t('Twoja Moc: {now}', { now: formatNumber(now) })
        : t('Twoja Moc: {now} → {after}', { now: formatNumber(now), after: formatNumber(after) })
      : after === undefined
        ? t(who === 'female' ? 'Moc towarzyszki: {now}' : 'Moc towarzysza: {now}', { now: formatNumber(now) })
        : t(who === 'female' ? 'Moc towarzyszki: {now} → {after}' : 'Moc towarzysza: {now} → {after}', { now: formatNumber(now), after: formatNumber(after) });
  if (equipped) {
    return h(
      'div',
      { class: 'simple-card' },
      h('p', { class: 'compare-title', text: t('Moc przedmiotu') }),
      h('p', { class: 'simple-number', text: formatNumber(power.item) }),
      h('p', { class: 'simple-note', text: own(power.now) }),
    );
  }
  const verdict = verdictOf(power.change);
  const empty = power.worn === null || power.worn === undefined;
  return h(
    'div',
    { class: 'simple-card' },
    h('div', { class: 'simple-head' }, h('p', { class: 'compare-title', text: t('Moc przedmiotu') }), powerChange(power.change)),
    named && !mine && name && h('p', { class: 'simple-for', text: t(who === 'female' ? 'Dla towarzyszki: {name}' : 'Dla towarzysza: {name}', { name }) }),
    h('p', { class: 'simple-number', text: formatNumber(power.item) }),
    h(
      'p',
      { class: 'simple-note' },
      empty
        ? mine
          ? t('Nic tu nie nosisz.')
          : t('W tym miejscu {name} nic teraz nie nosi.', { name })
        : t('Założony w tym miejscu: {power}', { power: formatNumber(power.worn) }),
    ),
    !real && h('p', { class: 'simple-note', text: own(power.now, power.now + power.change) }),
    h('p', { class: `verdict verdict-line verdict--${verdict}`, text: t(powerLine(verdict, { who, empty, bare: Boolean(real) })) }),
    real &&
      h('p', {
        class: 'simple-note',
        text:
          real.change === 0
            ? t('Gdy założysz go od razu, Moc się nie zmieni.')
            : t('Gdy założysz go od razu, Moc zmieni się z {now} na {after}.', { now: formatNumber(real.now), after: formatNumber(real.now + real.change) }),
      }),
  );
}

// "Bez ulepszeń i kamieni" over the card of the Moc, where something was put
// into the item or the one worn in its place (compare-bare.js): `draw(off)`
// gives the card as the box says, at once or as a promise (the server counts
// it), the one shown staying till the next is there. `nodes` for the page,
// `box` its box, and `start()`, once the card is on the screen or unfolds,
// draws it: nothing is asked of the server for one folded. `onChange` for what
// else follows the box, `waiting` the line while the server counts.
let switches = 0;
export function bareSwitch(draw, { onChange = null, waiting = t('Liczenie Mocy…') } = {}) {
  const card = h('div', { class: 'simple-bare', 'aria-live': 'polite' });
  let asked = 0;
  const show = async () => {
    const mine = ++asked;
    const drawn = draw(box.checked);
    if (!(drawn instanceof Promise)) {
      fill(card, drawn);
      return;
    }
    if (card.childNodes.length === 0) fill(card, h('p', { class: 'muted', text: waiting }));
    try {
      const nodes = await drawn;
      if (mine === asked) fill(card, nodes);
    } catch {
      if (mine !== asked) return;
      box.checked = false;
      fill(card, draw(false));
    }
  };
  const box = h('input', { type: 'checkbox', class: 'avoid-rare-box', id: `moc-bare-${++switches}`, checked: compareBare(), onChange: () => setCompareBare(box.checked) });
  let started = false;
  const start = () => {
    started = true;
    box.checked = compareBare();
    show();
  };
  followBare(() => {
    if (card.isConnected === false) return false;
    if (started) start();
    onChange?.();
    return true;
  });
  return { box, start, nodes: [h('label', { class: 'avoid-rare', for: box.id }, box, h('span', { text: t('Bez ulepszeń i kamieni') })), card] };
}

// A fold of all the numbers under a simplified card („Szczegóły: wszystkie
// liczby”), `onOpen` called the first time it opens (for numbers asked of
// the server only then). A fold standing on a page of its own names itself
// (`keep`): the page draws itself anew with every news of the character and
// with every tap on a stat, and the fold the player opened stays open there,
// also after a look at another page, until the player closes it.
const openFolds = new Set();
const foldKey = (keep) => `${globalThis.location?.hash ?? ''} ${keep}`;

export function detailsFold(title, children, { onOpen = null, keep = null } = {}) {
  let opened = false;
  const key = keep === null ? null : foldKey(keep);
  return h(
    'details',
    {
      class: 'simple-more',
      open: key !== null && openFolds.has(key),
      onToggle: (event) => {
        if (key !== null && event.currentTarget.open) openFolds.add(key);
        else if (key !== null) openFolds.delete(key);
        if (!event.currentTarget.open || opened) return;
        opened = true;
        onOpen?.();
      },
    },
    h('summary', { class: 'simple-more-title', text: title }),
    children,
  );
}

// The Moc of an item from elsewhere than the bag (the Targowisko's offers,
// the Skrzynia Gildii, the Przechowalnia; 1690 A: "everywhere the game
// shows arrows by the items"), asked of the server by `load` the first time
// `start` is called, as its card unfolds (itemPowers on the server: { power,
// companions }): the card of the one it is looked at for (`first`: 'me', the
// character, or a companion's id of `team`), then a line for each other
// who can put it on, with the item's Moc for them and the change; the
// comparisons as they were (`details`) under "Szczegóły". Where the answer
// has the same without what was put into the items (`bare`), the box for it
// over them (bareSwitch). Where it cannot be asked, the comparisons alone.
export function powerBox(load, { team = [], first = 'me', details = [] } = {}) {
  const box = h('div', { class: 'simple-box', 'aria-live': 'polite' }, h('p', { class: 'muted', text: t('Liczenie Mocy…') }));
  const fold = () => detailsFold(t('Szczegóły: wszystkie liczby'), details);
  let asked = false;
  const start = async () => {
    if (asked) return;
    asked = true;
    try {
      const counted = await load();
      const { companions = {} } = counted;
      const companion = (id) => team.find((one) => String(one.id) === String(id)) ?? null;
      const of = (who, by = counted) => (who === 'me' ? by.power : (by.companions?.[String(who)] ?? null));
      const order = [first, ...(first === 'me' ? [] : ['me']), ...Object.keys(companions).filter((id) => String(id) !== String(first))];
      const shown = order.filter((who) => of(who));
      if (shown.length === 0) {
        fill(box, details);
        return;
      }
      const [head, ...rest] = shown;
      const cards = (by, bare) => [
        head === 'me'
          ? powerCard(of('me', by), { real: bare ? of('me') : null })
          : powerCard(of(head, by), { who: companion(head)?.appearance === 'female' ? 'female' : 'male', name: companion(head)?.name ?? '', named: true, real: bare ? of(head) : null }),
        rest.map((who) =>
          h(
            'p',
            { class: 'simple-line' },
            h('span', { class: 'simple-line-name', text: who === 'me' ? t('Twoja postać') : (companion(who)?.name ?? '') }),
            ` ${t('Moc przedmiotu: {power}', { power: formatNumber(of(who, by).item) })} `,
            powerChange(of(who, by).change),
          ),
        ),
      ];
      const moc = counted.bare ? bareSwitch((off) => cards(off ? counted.bare : counted, off)) : null;
      fill(box, moc ? moc.nodes : cards(counted, false), fold());
      moc?.start();
    } catch {
      asked = false;
      fill(box, details);
    }
  };
  return { box, start };
}
