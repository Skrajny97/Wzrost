// Two looks of the oak's window for the author to choose from (3500-3; his
// words on today's, 25.12.2026: „jakieś to takie brzydkie też”): pictures to
// tap, and one line of words for the one tapped.
// - `tree`: the oak itself at night, the privileges hanging in the leaves of
//   their own Bractwo's colour and those two Bractwa share at its roots; what
//   the one tapped does is told under it;
// - `cards`: the oak's boughs with the four seals on them, and the chosen
//   one's six privileges as cards in the game's own frames; a card tapped
//   grows and says what it does.
// An acorn says by itself how ripe it is: grey, and gold from its tip up.
// Kept on the device till he has chosen; huts-oak.js opens the look there is.

import { hutsSprite, landArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { counted } from './huts-now.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { sharp } from './sharp.js';
import { openSheet } from './ui.js';

export const OAK_LOOK_KEY = 'insight.glade-oak';
export const OAK_LOOKS = ['tree', 'cards'];
export const oakLook = () => {
  try {
    const look = localStorage.getItem(OAK_LOOK_KEY);
    return OAK_LOOKS.includes(look) ? look : null;
  } catch {
    return null;
  }
};

const GUILDS = ['hunters', 'herbalists', 'smiths', 'merchants'];
const LEAVES = { hunters: '#e8a64c', merchants: '#93b9e6', herbalists: '#a9c46c', smiths: '#e07f5e', joints: '#e6d3a0' };
// The game's own card frames that go with the leaves.
const FRAMES = { hunters: 'legendary', merchants: 'unique', herbalists: 'rare', smiths: 'mythic', joints: 'common' };
// The night's oak (oak-dusk), in its own pixels. Of each bough three
// privileges hang on one side from the lowest up, then three on the other, as
// they open; beside the leaves the bough's acorn, and in the middle all there are.
const TREE = 168;
const MEDALS = {
  hunters: [[63, 45], [63, 27], [62, 10], [40, 48], [38, 30], [41, 13]],
  merchants: [[113, 45], [111, 27], [108, 10], [137, 48], [138, 30], [134, 13]],
  herbalists: [[38, 97], [40, 79], [36, 62], [15, 93], [12, 76], [15, 59]],
  smiths: [[130, 97], [128, 79], [132, 62], [153, 93], [156, 76], [153, 59]],
  joints: [[12, 138], [31, 147], [50, 157], [118, 157], [137, 147], [156, 138]],
};
const ACORNS = { hunters: [9, 24], merchants: [159, 24], herbalists: [57, 105], smiths: [111, 105] };
const HEART = [84, 50];
// The part of the night's boughs over the cards, in the picture's own pixels.
const BOUGHS = [13, 5, 166, 58];

const styled = (element, vars) => {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  return element;
};
const at = ([x, y]) => ({ left: `${(x / TREE) * 100}%`, top: `${(y / TREE) * 100}%` });

// Fireflies over a still picture; they are the browser's own to move.
export const flies = (count) =>
  motionOn() &&
  h(
    'span',
    { class: 'huts-flies', 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, n) => h('i', { style: { left: `${(n * 47 + 9) % 97}%`, top: `${8 + ((n * 31) % 80)}%`, animationDelay: `${-n * 1.7}s`, animationDuration: `${7 + (n % 5)}s` } })),
  );

// A part of a picture, each of its pixels of one size on any screen
// (sharp.js): enlarged without smoothing, and brought down by the browser.
export function cut(src, [x, y, width, height], className = '') {
  const canvas = h('canvas', { width: width * 6, height: height * 6, class: className, 'aria-hidden': 'true' });
  const image = new Image();
  image.onload = () => {
    const c = canvas.getContext('2d');
    c.imageSmoothingEnabled = false;
    c.drawImage(image, x, y, width, height, 0, 0, canvas.width, canvas.height);
  };
  image.src = src;
  return canvas;
}

/**
 * `now()` is the place as it is; `change` asks the server for something done
 * here; `statusOf(bough, leaf, nth)` tells taken, ready, after or far;
 * `shown(leaf, list)` draws what is so now or will be; `nearer()` gives what
 * brings the next acorns; `go` does it; `storeArt` is a store's picture and
 * `feastSheet` lays the table.
 */
export function oakLooks({ now, change, statusOf, shown, nearer, go, storeArt, feastSheet }) {
  const art = (id, size = 32) => hutsSprite(id, size);

  // A bough's acorn as ripe as it is, or whole, with how many there are.
  function acornOf(id) {
    const { oak } = now();
    const count = oak.of[id] ?? 0;
    const share = count > 0 ? 1 : (oak.share[id] ?? 0);
    const percent = Math.floor(share * 100);
    const says = count > 0 ? t('Żołędzie: {count}', { count }) : t('Żołądź dojrzały w {percent}%', { percent });
    return styled(h('span', { class: `huts-ripening${count > 0 ? ' is-ripe' : ''}`, role: 'img', 'aria-label': says }, art('oak-acorn'), art('oak-acorn'), h('b', { text: count > 0 ? String(count) : oak.share[id] === null ? '✓' : `${percent}%` })), { '--share': `${Math.round(share * 100)}%` });
  }

  // How many acorns there are to spend, or how ripe the ripest one is.
  function heart() {
    const { oak } = now();
    const ripest = Math.floor(Math.max(0, ...GUILDS.map((id) => oak.share[id] ?? 0)) * 100);
    const says = oak.left > 0 ? counted(oak.left, '{count} żołądź', '{count} żołędzie', '{count} żołędzi') : t('dojrzewa');
    return styled(h('span', { class: `huts-heart${oak.left > 0 ? ' is-ripe' : ''}`, style: at(HEART) }, h('span', { class: 'huts-ripening', 'aria-hidden': 'true' }, art('oak-acorn'), art('oak-acorn')), h('b', { text: oak.left > 0 ? says : `${ripest}%` }), oak.left > 0 ? null : h('small', { text: says })), { '--share': `${oak.left > 0 ? 100 : ripest}%` });
  }

  // The one thing to do about the privilege tapped, or why it waits.
  function actOf({ bough, leaf, n, status }, again) {
    const { oak } = now();
    if (status === 'taken') return h('p', { class: 'huts-perk-has' }, icon('check', { size: 20 }), h('span', { text: t('Masz go na zawsze') }));
    if (status === 'ready') return h('button', { type: 'button', class: 'huts-golden', onClick: () => change('leaf', { leaf: leaf.id }, () => again(leaf.id, true)) }, art('oak-acorn'), h('span', { text: t('Wybierz na zawsze') }));
    if (status === 'after') return h('p', { class: 'huts-perk-lacks' }, art(`perk-${bough.leaves[n - 1].id}`), h('span', { text: t('Najpierw: {name}', { name: bough.leaves[n - 1].name }) }));
    const next = [...(leaf.of ?? [bough.id])].sort((a, b) => (oak.share[b] ?? 0) - (oak.share[a] ?? 0))[0];
    return h('p', { class: 'huts-perk-lacks' }, art(`seal-${next}`, 40), acornOf(next), h('span', { text: t('Potrzebny żołądź') }));
  }
  // What is so now and will be with the privilege, in pictures.
  const changeOf = (leaf) => h('div', { class: `huts-perk-change${leaf.now.length + leaf.then.length > 3 ? ' is-long' : ''}` }, h('span', { role: 'img', 'aria-label': leaf.today }, shown(leaf, leaf.now)), icon('chevron', { size: 26, className: 'huts-perk-arrow' }), h('span', { role: 'img', 'aria-label': leaf.with }, shown(leaf, leaf.then)));
  const pairOf = (leaf) => leaf.of && h('span', { class: 'huts-perk-pair' }, leaf.of.map((guild) => art(`seal-${guild}`, 40)));

  // Three things that bring the next acorn nearest, each a picture with how
  // much of the way it is.
  function soon() {
    const list = nearer(now()).slice(0, 3);
    if (list.length === 0) return null;
    const pictureOf = ([kind, id]) => (kind === 'person' ? h('span', { class: 'huts-soon-face' }, bust(id)) : art(kind === 'feast' ? `feast-${now().feast.id}` : 'sign-house', 48));
    return h(
      'section',
      { class: 'huts-soon' },
      h('h3', { text: t('Co przyspieszy następny żołądź') }),
      h('div', {}, list.map(({ bough, text, share, go: to }) => styled(h('button', { type: 'button', 'aria-label': text, title: text, onClick: () => go(to) }, pictureOf(to), h('b', { text: `+${Math.max(1, Math.round(Math.min(1, share) * 100))}%` })), { '--bough': LEAVES[bough] }))),
    );
  }
  function bust(id) {
    const face = art(`folk-${id}`, null);
    const grow = () => styled(face, { width: `${face.naturalWidth * 2}px`, height: `${face.naturalHeight * 2}px` });
    if (face.complete && face.naturalHeight > 0) grow();
    else face.addEventListener('load', grow, { once: true });
    return face;
  }

  // These days' feast: its picture, its name and the food for its table.
  function feastStrip() {
    const { feast, evening, house } = now();
    if (evening) return h('section', { class: 'huts-strip' }, h('p', {}, h('strong', { text: evening.name }), h('small', { text: t('Wszyscy siedzą pod dębem. Do pracy wrócą rano.') })));
    if (!feast) return null;
    const when = feast.in > 1 ? t('Za {days} dni: {name}', { days: feast.in, name: feast.name }) : feast.in === 1 ? t('Jutro: {name}', { name: feast.name }) : t('Dziś: {name}', { name: feast.name });
    const short = house.food.have < feast.food;
    return h(
      'section',
      { class: 'huts-strip' },
      art(`feast-${feast.id}`, 64),
      h('p', {}, h('strong', { text: when }), h('span', { class: `huts-strip-food${short ? ' is-short' : ''}`, role: 'img', 'aria-label': t('Na stół potrzeba {count} jedzenia. W domu jest {have}.', { count: feast.food, have: house.food.have }) }, storeArt('food', 24), h('b', { text: `${house.food.have} / ${feast.food}` }))),
      feast.in === 0 && h('button', { type: 'button', class: 'button button--world', 'data-feast': '', disabled: short, text: t('Nakryj stół'), onClick: feastSheet }),
    );
  }

  const spread = (words) => words.boughs.flatMap((bough) => bough.leaves.map((leaf, n) => ({ bough, leaf, n, status: statusOf(bough, leaf, n) })));
  // The one shown at first: what has just been taken, else one there is an
  // acorn for, else the lowest one of the ripest bough.
  function firstOf(all, id) {
    const { oak } = now();
    const ripest = [...GUILDS].sort((a, b) => (oak.share[b] ?? 0) - (oak.share[a] ?? 0))[0];
    return all.find(({ leaf }) => leaf.id === id) ?? all.find(({ status, bough }) => status === 'ready' && bough.id !== 'joints') ?? all.find(({ status }) => status === 'ready') ?? all.find(({ bough, status }) => bough.id === ripest && status === 'far') ?? all[0];
  }

  // The night's oak with everything that hangs on it.
  function treeSheet(words, id = null, fresh = false) {
    const all = spread(words);
    const said = h('div', { class: 'huts-said', 'aria-live': 'polite' });
    const medals = all.map((one) => {
      const { bough, leaf, n, status } = one;
      const bud = status === 'after' && bough.id !== 'joints';
      return styled(
        h('button', { type: 'button', class: `huts-medal is-${status}${bud ? ' is-bud' : ''}${fresh && leaf.id === id ? ' is-fresh' : ''}`, 'data-leaf': leaf.id, 'aria-label': leaf.name, style: at(MEDALS[bough.id][n]), onClick: () => show(one) }, art(`perk-${leaf.id}`)),
        { '--bough': LEAVES[bough.id] },
      );
    });
    // The twigs from a privilege to the one it opens.
    const twigs = h('span', { class: 'huts-twigs', 'aria-hidden': 'true' });
    for (const { bough, leaf, n } of all) {
      if (bough.id === 'joints' || n % 3 === 0) continue;
      const [[x0, y0], [x1, y1]] = [MEDALS[bough.id][n - 1], MEDALS[bough.id][n]];
      const long = Math.hypot(x1 - x0, y1 - y0);
      twigs.append(styled(h('i', { class: now().oak.leaves.includes(leaf.id) ? 'is-taken' : '', style: { ...at([x0, y0]), width: `${(long / TREE) * 100}%`, transform: `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)` } }), { '--bough': LEAVES[bough.id] }));
    }
    function show(one) {
      const { bough, leaf, status } = one;
      medals.forEach((each, index) => each.classList.toggle('is-on', all[index] === one));
      fill(
        said,
        styled(
          h('section', { class: `huts-perk is-${status}` }, h('span', { class: 'huts-medal huts-medal--big' }, art(`perk-${leaf.id}`)), h('div', { class: 'huts-perk-words' }, h('h3', {}, h('span', { text: leaf.name }), pairOf(leaf)), h('p', { text: leaf.text })), changeOf(leaf), actOf(one, (taken, isNew) => treeSheet(words, taken, isNew))),
          { '--bough': LEAVES[bough.id] },
        ),
      );
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }),
      h(
        'div',
        { class: 'huts-oaken huts-oaken--tree' },
        h('div', { class: 'huts-grand huts-grand--tree' }, hutsSprite('oak-dusk', null, 'huts-grand-art'), flies(12), twigs, heart(), GUILDS.map((guild) => h('span', { class: 'huts-grand-acorn', style: at(ACORNS[guild]) }, art(`seal-${guild}`, 20), acornOf(guild))), medals),
        said,
        soon(),
        feastStrip(),
      ),
    );
    show(firstOf(all, id));
  }

  // The boughs with the seals, and the cards of the one chosen.
  function cardsSheet(words, id = null, fresh = false) {
    const all = spread(words);
    const seals = h('div', { class: 'huts-pendants', role: 'tablist' });
    const deck = h('div', { class: 'huts-deck', 'aria-live': 'polite' });
    const card = ({ bough, leaf, status }, more = {}) =>
      styled(
        h(
          more.onClick ? 'button' : 'div',
          { ...(more.onClick && { type: 'button' }), 'data-leaf': leaf.id, 'aria-label': leaf.name, ...more, class: `huts-card is-${status} ${more.class ?? ''}`.trim() },
          sharp(h('img', { class: 'huts-card-frame', src: `/art/cards/frame-${FRAMES[bough.id]}.png`, alt: '', draggable: 'false' })),
          h('span', { class: 'huts-card-art' }, art(`perk-${leaf.id}`)),
          h('span', { class: 'huts-card-name', text: leaf.name }),
          status === 'ready' && h('i', { class: 'huts-card-acorn', 'aria-hidden': 'true' }, art('oak-acorn')),
          status === 'taken' && h('i', { class: 'huts-card-mark', 'aria-hidden': 'true' }, icon('check', { size: 16 })),
          (status === 'after' || status === 'far') && h('i', { class: 'huts-card-mark is-lock', 'aria-hidden': 'true' }, icon('lock', { size: 16 })),
        ),
        { '--bough': LEAVES[bough.id] },
      );
    // A bough's six cards: in each row those that open one after another.
    function lay(bough) {
      fill(
        seals,
        words.boughs.map((each) => {
          const name = each.name ?? t('Wspólne');
          const on = each.id === bough.id;
          return styled(h('button', { type: 'button', role: 'tab', 'aria-selected': String(on), 'aria-label': name, class: `huts-pendant${on ? ' is-on' : ''}`, onClick: () => lay(each) }, h('span', { class: 'huts-pendant-seal' }, each.id === 'joints' ? GUILDS.map((guild) => art(`seal-${guild}`, 20)) : [art(`seal-${each.id}`, 40), acornOf(each.id)]), h('small', { text: name })), { '--bough': LEAVES[each.id] });
        }),
      );
      fill(deck, h('div', { class: 'huts-deck-cards' }, all.filter((each) => each.bough === bough).map((each) => card(each, { onClick: () => grow(each) }))));
    }
    // One of them grown, with what it does.
    function grow(one, isNew = false) {
      const { bough, leaf, status } = one;
      fill(
        deck,
        styled(
          h(
            'section',
            { class: `huts-perk huts-perk--card is-${status}` },
            card(one, { class: `huts-card--big${isNew ? ' is-fresh' : ''}`, onClick: () => lay(bough) }),
            h('div', { class: 'huts-perk-words' }, h('p', { text: leaf.text }), pairOf(leaf), changeOf(leaf)),
            actOf(one, (taken, justNow) => cardsSheet(words, taken, justNow)),
            h('button', { type: 'button', class: 'huts-back', 'aria-label': t('Wszystkie karty'), onClick: () => lay(bough) }, icon('close', { size: 18 })),
          ),
          { '--bough': LEAVES[bough.id] },
        ),
      );
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }),
      h('div', { class: 'huts-oaken huts-oaken--cards' }, h('div', { class: 'huts-boughs' }, h('div', { class: 'huts-grand' }, cut(landArt('sky-boughs'), BOUGHS, 'huts-grand-art'), flies(8)), seals), deck, soon(), feastStrip()),
    );
    const first = firstOf(all, id);
    lay(first.bough);
    if (fresh) grow(first, true);
  }

  return { tree: treeSheet, cards: cardsSheet };
}
