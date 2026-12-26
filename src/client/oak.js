// The oak of the Bractwa in the Osada (DECISIONS.md, „Dąb Bractw w Osadzie”;
// settlement-oak.js on the server; the author, 25.12.2026: „w ładny sposób
// zaabsorbować do Osady […] Znaleźć gdzieś na nie miejsce”). It stands on the
// board (screens/settlement.js) and opens this window: the tree at dusk with
// its thirty privileges hanging in the leaves of their own Bractwo's colour and
// those two share at its roots; in the middle the acorns to spend and how
// ripe the next one is. A tap on a privilege says in a line what it does, and
// one gold button takes it. Under it what brings the next acorn nearest.
//
// It wakes at level 100 (the author, the same evening: „powinien być
// odblokowywany od 100 poziomu”). Below it the tree sleeps, and the page
// speaks of acorns nowhere else: the server says nothing of them (`oak` has
// its `opensAt` and the acorns that wait for the standings of before alone,
// settlement-oak.js there).
//
// Acorns ripen by orders, wanted posters and the relation that gifts, trade
// and events bring, so each of these says how much of one it is (acornChip):
// the author, the same day: „niech te zlecenia mają napisane ile procent
// żołędzia dają”.

import { oakLeaf } from './oak-mark.js';
import { goldArt, monsterSprite, oakSprite, residentBust } from './art.js';
import { materialIcon, showTableItems } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatDecimal } from './format.js';
import { rewardGoodArt } from './goods.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { motionOn } from './motion.js';
import { sharp } from './sharp.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, withButton } from './ui.js';
import { fxLeafTaken } from './board-fx.js';
import { flyInto, slide, slideFill, swell, uiMoving } from './ui-fx.js';

// The boughs' colours.
const COLOURS = { hunters: '#e8a64c', herbalists: '#a9c46c', smiths: '#e07f5e', merchants: '#93b9e6', joints: '#e6d3a0' };
// Where each bough's privileges hang on the picture (oak-dusk), in its own
// pixels: the side by the trunk from the lowest up, then the outer one; the
// acorn in the middle. A medal is 10.6% of the picture wide (styles.css), so
// none stand nearer than 18.5 pixels.
const TREE = 168;
const MEDALS = {
  hunters: [[61, 47], [61, 28.5], [61, 10], [40, 49.5], [40, 31], [40, 12.5]],
  merchants: [[107, 47], [107, 28.5], [107, 10], [128, 49.5], [128, 31], [128, 12.5]],
  herbalists: [[36, 105.5], [36, 87], [36, 68.5], [15, 98], [15, 79.5], [15, 61]],
  smiths: [[132, 105.5], [132, 87], [132, 68.5], [153, 98], [153, 79.5], [153, 61]],
  joints: [[12, 138], [31, 147], [50, 157], [118, 157], [137, 147], [156, 138]],
};
const HEART = [84, 53];
// The one shown at first, which says best what an acorn is for.
const FIRST = 'fourth-order';

const at = ([x, y]) => ({ left: `${(x / TREE) * 100}%`, top: `${(y / TREE) * 100}%` });

/** The oak's acorn as a small picture. */
export const acornArt = (size = 20) => oakSprite('oak-acorn', size);

/** How much of an acorn an order, a poster or a gift brings, beside what it gives: the acorn and „+5%”. Nothing where the oak is not or sleeps (no `percent`). */
export const acornChip = (percent, className = '') =>
  percent > 0 && h('span', { class: `acorn-chip ${className}`.trim(), role: 'img', 'aria-label': t('{percent}% żołędzia', { percent: formatDecimal(percent) }) }, acornArt(), h('b', { 'aria-hidden': 'true', text: `+${formatDecimal(percent)}%` }));

/** The day's trade with a resident in acorns, or nothing where the oak is not or sleeps. */
export const tradeAcorn = (trade) => trade?.acorn && h('p', { class: 'acorn-trade' }, acornArt(), h('span', { text: t('Dziś z tego handlu: {today}% żołędzia z {daily}%.', { today: formatDecimal(trade.acorn.today), daily: formatDecimal(trade.acorn.daily) }) }));

/** Whether an acorn waits at the oak to be spent. */
export const oakWaits = ({ oak }) => Boolean(oak) && oak.left > 0;

// An acorn as ripe as it is, from its tip up: grey, and gold as far as `percent`.
const ripening = (percent) => h('span', { class: `oak-acorn${percent >= 100 ? ' is-ripe' : ''}`, 'aria-hidden': 'true', vars: { '--share': `${percent}%` } }, acornArt(null), acornArt(null));

/** The acorns in words: to spend, or how ripe the next one is. */
function acornsSay({ left, share }) {
  if (share === null) return t('Masz już wszystkie przywileje.');
  const next = t('Następny żołądź: {percent}%.', { percent: share });
  return left > 0 ? `${t('Do wydania: {acorns}.', { acorns: countOf(left, 'żołądź', 'żołędzie', 'żołędzi') })} ${next}` : next;
}

/**
 * The oak in one line, with a bar of the next acorn, which opens its window
 * (`open`): beside the board on a computer, and in one row (`short`: „2 żołędzie
 * · 45%”) over the notes of the Tablica (3549). Null while the oak sleeps.
 */
export function oakLine({ oak }, open, { short = false } = {}) {
  if (oak.opensAt) return null;
  const { left, share } = oak;
  const props = { type: 'button', class: `oak-line${short ? ' oak-line--short' : ''}${left > 0 ? ' is-waiting' : ''}`, 'aria-label': `${t('Dąb Bractw')}. ${acornsSay(oak)}`, onClick: open };
  const acorn = ripening(left > 0 || share === null ? 100 : share);
  const grown = h('i', { style: { width: `${share}%` } });
  const bar = share !== null && h('span', { class: 'oak-bar' }, grown);
  // An action that ripened it (ui-fx.js): an acorn flies in from its button, and
  // the bar goes on from where it stood, or from its start once one is ripe.
  slide('oak', left * 100 + (share ?? 0), (before) => {
    if (left * 100 + (share ?? 0) <= before) return;
    const lands = acorn.isConnected ? flyInto(acorn, () => acornArt(24)) : 0;
    slideFill(grown, before >= left * 100 ? (before - left * 100) / 100 : 0, (share ?? 0) / 100, lands);
    setTimeout(() => acorn.isConnected && swell(acorn), lands);
  });
  if (short) {
    const count = [left > 0 && countOf(left, 'żołądź', 'żołędzie', 'żołędzi'), `${share}%`].filter(Boolean).join(' · ');
    return h('button', props, acorn, h('b', { text: t('Dąb Bractw') }), bar, h('span', { class: 'oak-line-share', text: share === null ? t('Masz wszystkie przywileje') : count }));
  }
  const said = left > 0 ? countOf(left, 'żołądź do wydania', 'żołędzie do wydania', 'żołędzi do wydania') : share === null ? t('Masz wszystkie przywileje') : t('Dojrzewa żołądź');
  return h('button', props, acorn, h('span', { class: 'oak-line-words' }, h('b', { text: t('Dąb Bractw') }), h('small', { text: said })), share !== null && h('span', { class: 'oak-line-share', text: `${share}%` }), bar);
}

// A good of a reward as a picture.
export function rewardPicture(good) {
  if (good.kind === 'systemPoints') return icon(SYSTEM_POINTS_ICON, { size: 24 });
  const art = good.kind === 'gold' ? goldArt(28) : good.kind === 'material' ? materialIcon(good.key, 24) : rewardGoodArt({ ...good, id: good.key }, 24);
  const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
  return image ? sharp(image) : art;
}

// Fireflies over the still picture; they are the browser's own to move.
const flies = (count) =>
  motionOn() &&
  h(
    'span',
    { class: 'oak-flies', 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, n) => h('i', { style: { left: `${(n * 47 + 9) % 97}%`, top: `${8 + ((n * 31) % 80)}%`, animationDelay: `${-n * 1.7}s`, animationDuration: `${7 + (n % 5)}s` } })),
  );

// The privileges by the part of the game they work in.
const GROUPS = {
  fight: ['sixth-hunt', 'shortcut', 'full-bags', 'second-trail', 'elite-mark', 'big-game', 'elite-parts', 'saved-loot', 'two-meals', 'hearty-meal'],
  town: ['fourth-order', 'chosen-order', 'smaller-orders', 'generous-client', 'order-parts', 'second-weekly', 'weekly-gem', 'own-posters', 'relist', 'legendary-goods'],
  work: ['fourth-try', 'thrifty-smith', 'second-copy', 'favourite-herb', 'more-beds'],
  camp: ['gold-back', 'quick-scrap', 'double-scrap', 'second-herb', 'two-blessings'],
};

// The privileges that leave the player something to choose, by the page it is
// chosen on: of the Osada (`go`), or a whole address. A player, 26.12.2026, had
// taken Zlecenia po Twojemu and did not find it under the Tablica's notes.
const SET_AT = { 'chosen-order': 'board', 'own-posters': 'board/wanted', 'quick-scrap': '#/oboz/craft-table' };

// The choice (`data-choice`) brought into view once its page stands.
function showChoice(id, tries = 40) {
  const choice = document.querySelector(`[data-choice="${id}"]`);
  if (choice) choice.scrollIntoView({ block: 'center' });
  else if (tries > 0) setTimeout(showChoice, 50, id, tries - 1);
}

/**
 * Opens the oak's window. `data()` is the Osada as it is, `apply` takes the
 * server's answer and `reload` asks for the Osada anew (screens/settlement.js),
 * `orderArt` is its picture of what an order asks for, and `go` leads to one
 * of its places, by its address.
 */
export function openOak({ data, apply, reload, orderArt, go }) {
  const all = (state.content.oak?.boughs ?? []).flatMap((bough) => bough.leaves.map((leaf, n) => ({ bough: bough.id, leaf, spot: MEDALS[bough.id][n] })));
  const tree = h('div', { class: 'oak-tree' });
  const card = h('div', { 'aria-live': 'polite' });
  const soon = h('div', {});
  let shown = null;
  // The one just taken opens like a flower.
  let fresh = null;

  // The one shown at first: FIRST, or another not taken that does something already.
  const first = () => {
    const open = all.filter((one) => statusOf(one) !== 'taken');
    return open.find(({ leaf }) => leaf.id === FIRST) ?? open.find(({ leaf }) => !data().oak.lacks[leaf.id]) ?? open[0] ?? all[0];
  };

  // The privileges as a list, by where they work: what each changes, before and
  // after, and the one thing to do about it (the author, 26.12.2026:
  // „nieintuicyjne te bonusy z dębu w większości widzę, dziadowsko się je
  // ogarnia”). `tab`: the part of the game shown, `opened`: the row unfolded.
  const look = localStorage.getItem('mock.window');
  const list = h('div', { class: 'oak-list' });
  let tab = null;
  let opened = null;
  const inTab = (id) => (id === 'mine' ? all.filter((one) => statusOf(one) === 'taken') : GROUPS[id].map((leaf) => all.find((one) => one.leaf.id === leaf)).filter(Boolean));
  function row(one) {
    const { bough, leaf } = one;
    const status = statusOf(one);
    const lacks = data().oak.lacks[leaf.id];
    const open = opened === leaf.id;
    const setting = status === 'taken' && SET_AT[leaf.id] && !lacks;
    return h(
      'li',
      { class: `oak-row is-${status}${open ? ' is-open' : ''}`, vars: { '--bough': COLOURS[bough] } },
      h(
        'button',
        {
          type: 'button',
          class: 'oak-row-open',
          'aria-expanded': String(open),
          onClick: () => {
            opened = open ? null : leaf.id;
            shown = one;
            lightMedal();
            drawList();
            list.querySelector('.is-open')?.scrollIntoView({ block: 'nearest' });
          },
        },
        h('span', { class: `oak-medal oak-medal--row is-${status}` }, oakSprite(`perk-${leaf.id}`), status === 'taken' && h('span', { class: 'oak-tick' }, icon('check', { size: 11 }))),
        h('span', { class: 'oak-row-words' }, h('b', { text: leaf.name }), h('span', { class: 'oak-row-change' }, h('span', { text: leaf.today }), ' → ', h('strong', { text: leaf.with }))),
        !setting && h('span', { class: 'oak-row-fold', 'aria-hidden': 'true' }, icon('chevron', { size: 18 })),
      ),
      setting && h('button', { type: 'button', class: 'button button--world oak-row-set', text: t('Ustaw'), onClick: set(leaf.id) }),
      open &&
        h(
          'div',
          { class: 'oak-row-more' },
          h('p', { text: leaf.text }),
          h('p', { class: 'muted', text: t('Gdzie: {where}', { where: leaf.where }) }),
          lacks && h('p', { class: 'oak-card-lacks', text: t('Zadziała, gdy w Obozie stanie {building}.', { building: lacks }) }),
          status === 'ready' && h('button', { type: 'button', class: 'oak-golden', onClick: (event) => act(event.currentTarget, take(one)) }, acornArt(28), h('span', { text: t('Wybierz') })),
          status === 'far' && h('p', { class: 'oak-row-wait' }, ripening(data().oak.share), h('span', { text: t('Potrzebny żołądź') })),
        ),
    );
  }
  // What a setting waits for stands first among the player's own.
  const waitsFirst = (list) => (tab === 'mine' ? [...list].sort((a, b) => Number(Boolean(SET_AT[b.leaf.id])) - Number(Boolean(SET_AT[a.leaf.id]))) : list);
  function drawList() {
    const { left, share } = data().oak;
    const taken = inTab('mine').length;
    tab ??= left === 0 && taken > 0 ? 'mine' : Object.keys(GROUPS).find((id) => inTab(id).some((one) => statusOf(one) !== 'taken')) ?? 'mine';
    const chip = (id, label) => {
      const every = inTab(id);
      const mine = every.filter((one) => statusOf(one) === 'taken').length;
      return h(
        'button',
        {
          type: 'button',
          class: 'oak-tab',
          role: 'tab',
          'aria-selected': String(tab === id),
          onClick: () => {
            tab = id;
            opened = null;
            drawList();
          },
        },
        h('b', { text: label }),
        h('small', { text: id === 'mine' ? String(mine) : `${mine}/${every.length}` }),
      );
    };
    fill(
      list,
      h(
          'div',
          { class: 'oak-banner' },
          oakSprite('oak-dusk', null, 'oak-banner-art'),
          flies(8),
          ripening(left > 0 || share === null ? 100 : share),
          h('div', { class: 'oak-banner-words' }, h('b', { text: left > 0 ? countOf(left, 'żołądź do wydania', 'żołędzie do wydania', 'żołędzi do wydania') : share === null ? t('Masz wszystkie przywileje') : t('Dojrzewa żołądź') }), share !== null && h('span', { class: 'oak-bar' }, h('i', { style: { width: `${share}%` } })), share !== null && h('small', { text: t('następny: {percent}%', { percent: share }) })),
        ),
      h('div', { class: 'oak-tabs', role: 'tablist' }, taken > 0 && chip('mine', t('Moje')), chip('fight', t('Walka')), chip('town', t('Osada')), chip('work', t('Profesje')), chip('camp', t('Obóz'))),
      tab === 'mine' && h('p', { class: 'oak-sign-says' }, oakLeaf(), h('span', { text: t('Ten listek w grze znaczy: to daje Ci Dąb.') })),
      h('ul', { class: 'oak-rows' }, waitsFirst(inTab(tab)).map(row)),
    );
  }

  const statusOf = ({ leaf }) => (data().oak.leaves.includes(leaf.id) ? 'taken' : data().oak.left > 0 ? 'ready' : 'far');

  function drawTree() {
    const { left, share } = data().oak;
    const heart = h(
      'span',
      { class: `oak-heart${left > 0 || share === null ? ' is-ripe' : ''}`, role: 'img', 'aria-label': acornsSay(data().oak), style: at(HEART) },
      ripening(left > 0 || share === null ? 100 : share),
      h('b', { text: left > 0 ? countOf(left, 'żołądź', 'żołędzie', 'żołędzi') : share === null ? t('Komplet') : `${share}%` }),
      share !== null && h('small', { text: left > 0 ? t('następny: {percent}%', { percent: share }) : t('dojrzewa') }),
    );
    const medals = all.map((one) => {
      const status = statusOf(one);
      const on = one === shown;
      return h(
        'button',
        {
          type: 'button',
          class: `oak-medal is-${status}${on ? ' is-on' : ''}${fresh === one && !uiMoving() ? ' is-fresh' : ''}`,
          'data-leaf': one.leaf.id,
          'aria-label': status === 'taken' ? t('{name}, już Twój', { name: one.leaf.name }) : one.leaf.name,
          'aria-pressed': on,
          style: at(one.spot),
          vars: { '--bough': COLOURS[one.bough] },
          onClick: (event) => show(one, event.currentTarget),
        },
        oakSprite(`perk-${one.leaf.id}`),
        status === 'taken' && h('span', { class: 'oak-tick' }, icon('check', { size: 11 })),
      );
    });
    fill(tree, oakSprite('oak-dusk', null, 'oak-tree-art'), flies(12), heart, medals);
    // The acorn spent flies from the heart to the leaf, which opens then (board-fx.js).
    const taken = fresh && medals[all.indexOf(fresh)];
    fresh = null;
    if (taken && uiMoving()) fxLeafTaken(tree, heart, taken, () => acornArt(28));
  }

  // Asleep, till the character is at `level`: the same picture in the dark, its
  // medals only shapes with nothing to tap, a padlock with the level, and what
  // will come then, with the acorns that wait already.
  function drawAsleep({ opensAt: level, bonus }) {
    fill(
      tree,
      oakSprite('oak-dusk', null, 'oak-tree-art'),
      all.map((one) => h('span', { class: 'oak-medal', 'aria-hidden': 'true', style: at(one.spot) }, oakSprite(`perk-${one.leaf.id}`))),
      h('span', { class: 'oak-heart', style: at(HEART) }, icon('lock', { size: 32 }), h('b', { text: t('Od {level}. poziomu', { level }) })),
    );
    fill(
      card,
      h('p', { class: 'oak-asleep', text: t('Dąb obudzi się na {level}. poziomie. Od tej pory będą na nim dojrzewać żołędzie, a za każdy wybierzesz przywilej.', { level }) }),
      bonus > 0 &&
        h(
          'p',
          { class: 'oak-asleep-bonus' },
          acornArt(28),
          h('span', { text: bonus === 1 ? t('Za dawną akceptację u Bractw czeka tu na Ciebie 1 żołądź.') : t('Za dawną akceptację u Bractw czekają tu na Ciebie {count} żołędzie.', { count: bonus }) }),
        ),
    );
  }

  // Leads from the window to where the privilege taken is set.
  const set = (id) => () => {
    const at = SET_AT[id];
    if (at.startsWith('#')) {
      closeSheet();
      showTableItems();
      location.hash = at;
    } else go(at);
    showChoice(id);
  };

  // The privilege tapped: what it does, and the one thing to do about it.
  function drawCard() {
    const { bough, leaf } = shown;
    const status = statusOf(shown);
    const lacks = data().oak.lacks[leaf.id];
    const does = {
      taken: () => [
        h('p', { class: 'oak-note oak-note--has' }, icon('check', { size: 20 }), h('span', { text: t('Masz go') })),
        SET_AT[leaf.id] && !lacks && h('button', { type: 'button', class: 'button button--world oak-set', text: t('Ustaw'), onClick: set(leaf.id) }),
      ],
      ready: () => h('button', { type: 'button', class: 'oak-golden', onClick: (event) => act(event.currentTarget, take(shown)) }, acornArt(28), h('span', { text: t('Wybierz') })),
      far: () => h('p', { class: 'oak-note' }, ripening(data().oak.share), h('span', { text: t('Potrzebny żołądź') })),
    }[status];
    const { left, bonus } = data().oak;
    fill(
      card,
      // The acorns it starts with, till the first of them is spent.
      bonus > 0 && h('p', { class: 'oak-bonus', text: left > bonus ? t('W tym {count} za dawną akceptację u Bractw.', { count: bonus }) : t('To za Twoją dawną akceptację u Bractw.') }),
      h(
        'section',
        { class: 'oak-card', vars: { '--bough': COLOURS[bough] } },
        h('span', { class: 'oak-medal oak-medal--big' }, oakSprite(`perk-${leaf.id}`)),
        h('div', { class: 'oak-card-words' }, h('h3', { text: leaf.name }), h('p', { text: leaf.text }), lacks && h('p', { class: 'oak-card-lacks', text: t('Zadziała, gdy w Obozie stanie {building}.', { building: lacks }) })),
        does(),
      ),
    );
  }

  function lightMedal() {
    for (const other of tree.querySelectorAll('.oak-medal')) {
      const on = other.getAttribute('data-leaf') === shown.leaf.id;
      other.classList.toggle('is-on', on);
      other.setAttribute('aria-pressed', String(on));
    }
  }
  function show(one, medal = null) {
    shown = one;
    lightMedal();
    medal?.classList.remove('is-fresh');
    if (look) {
      tab = Object.keys(GROUPS).find((id) => GROUPS[id].includes(one.leaf.id));
      opened = one.leaf.id;
      drawList();
    } else drawCard();
  }

  // What a button asks the server for: the window as the Osada is after it,
  // also when it could not be done, as the page may be from before.
  const act = (button, action) =>
    withButton(button, async () => {
      try {
        apply(await action());
        playSound('collect');
      } catch (error) {
        await reload();
        throw error;
      } finally {
        draw();
      }
    });

  const take = (one) => async () => {
    const answer = await call('POST', '/api/settlement/oak', { leaf: one.leaf.id });
    fresh = one;
    return answer;
  };

  // What brings the next acorn nearest: an order, the week's, a wanted poster
  // or a gift, each a tap that leads there: to the Tablica, its Poszukiwani, or
  // the resident's place (the merchant stands among those of the Targowisko).
  const KINDS = {
    order: { said: (name) => t('Zlecenie: {name}', { name }), art: (one) => orderArt(one.good), at: () => 'board' },
    weekly: { said: (name) => t('Zlecenie tygodnia: {name}', { name }), art: (one) => orderArt(one.good), at: () => 'board' },
    wanted: { said: (name) => t('List gończy: {name}', { name }), art: (one) => monsterSprite(one.monsterId), at: () => 'board/wanted' },
    gift: { said: (name) => t('Podarunek: {name}', { name }), art: (one) => residentBust(one.resident), at: (one) => placeOf(one.resident) },
  };
  const placeOf = (resident) => {
    const { id } = data().places.find((place) => place.resident === resident);
    return id === 'market' ? 'market/merchants' : id;
  };
  function drawSoon() {
    const tiles = data().oak.soon.map((one) => {
      const { said, art: draw, at: place } = KINDS[one.kind];
      const art = draw(one);
      const picture = art?.matches('img') ? art : art?.querySelector('img');
      const words = `${said(one.name)}. ${t('{percent}% żołędzia', { percent: formatDecimal(one.acorn) })}`;
      return h('button', { type: 'button', class: `oak-soon-tile oak-soon-tile--${one.kind}${one.ready ? ' is-ready' : ''}`, 'aria-label': words, title: words, onClick: () => go(place(one)) }, picture && sharp(picture), h('b', { text: `+${formatDecimal(one.acorn)}%` }));
    });
    fill(soon, tiles.length > 0 && h('section', { class: 'oak-soon' }, h('h3', { text: t('Co przyspieszy następny żołądź') }), h('div', {}, tiles)));
  }

  function draw() {
    const { oak } = data();
    tree.classList.toggle('is-asleep', Boolean(oak.opensAt));
    if (oak.opensAt) return drawAsleep(oak);
    shown ??= first();
    drawTree();
    if (look) drawList();
    else drawCard();
    drawSoon();
  }

  draw();
  openSheet(h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }), h('div', { class: `oak-window${look ? ` oak-window--list oak-window--${look}` : ''}` }, tree, h('div', { class: 'oak-words' }, look ? list : card, soon)));
}
