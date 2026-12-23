// The masters' tales drawn (#504; the author on the mock-ups 2625–2631:
// „Opowieści muszą być jakoś graficznie reprezentowane i to najlepiej jakąś
// animacją efektowną bardzo”, „zbyt rozległe te ekrany za dużo napisów”):
// - a tale is a row of seven wax seals in its brotherhood's colour, one a
//   chapter: broken where the chapter is read (a tap reads it again),
//   glowing where the chapter is the next, brighter still with sparks once
//   the master will tell it, dim before its hearts;
// - the chapter is read on a parchment rolled up at both ends, in the pixels
//   of its illustration (3423 B);
// - told for the first time („Posłuchaj”), its seal drops in, trembles and
//   bursts in a flash and sparks, and the scroll unrolls with the chapter,
//   sentence by sentence. A tap skips to the end; with the game's animations
//   off the scroll is simply there.

import { itemSprite, taleArt } from './art.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { rewardGoodArt } from './goods.js';
import { signedPower, simpleMode } from './power.js';
import { state } from './state.js';
import { formatNumber } from './format.js';

// How long the claim's scene takes, and the read's.
// When the words begin (the CSS --d0): after the seal bursts and the scroll
// unrolls, or at once when the chapter is only read again.
const CLAIM_START = 2.3;
const READ_START = 0.45;
// A chapter's illustration: its own width, and the most of the page it takes.
const PICTURE_WIDTH = 160;
const PICTURE_MOST = 480;

// A brotherhood's seal: its picture, or a disc in its colour while the
// picture is not there.
function sealPicture(brotherhood) {
  const art = taleArt(`seal-${brotherhood}`);
  return art ?? h('span', { class: 'tale-seal-disc', 'aria-hidden': 'true' });
}

// A seal broken in two: the picture twice, each half shown.
const brokenSeal = (brotherhood) =>
  h('span', { class: 'tale-seal-broken', 'aria-hidden': 'true' }, h('span', { class: 'tale-seal-half tale-seal-half--left' }, sealPicture(brotherhood)), h('span', { class: 'tale-seal-half tale-seal-half--right' }, sealPicture(brotherhood)));

// The state of a master's chapter `index` (0–6): read, the next (ready when
// the master will tell it), or ahead.
function chapterState(master, index) {
  if (index < master.done) return 'read';
  if (master.chapter && index === master.chapter.index) {
    if (!master.chapter.scene) return 'locked';
    return master.chapter.ready ? 'ready' : 'current';
  }
  return 'ahead';
}

// The seven seals of a master's tale. `read(index)` opens a read chapter;
// `claim()` breaks the seal of the one the master will tell.
export function taleSeals(master, { read, claim }) {
  const brotherhood = master.brotherhood.id;
  return h(
    'ol',
    { class: 'tale-seals', 'aria-label': t('Opowieść: {name}', { name: master.name }) },
    Array.from({ length: master.chapters }, (_, index) => {
      const state = chapterState(master, index);
      const number = index + 1;
      const label =
        state === 'read'
          ? t('Rozdział {number}: przeczytaj jeszcze raz', { number })
          : state === 'ready'
            ? t('Rozdział {number}: złam pieczęć', { number })
            : t('Rozdział {number}', { number });
      const tappable = (state === 'read' && read) || (state === 'ready' && claim);
      return h(
        'li',
        { class: `tale-seal tale-seal--${state}` },
        h(
          tappable ? 'button' : 'span',
          {
            ...(tappable && { type: 'button', onClick: () => (state === 'read' ? read(index) : claim()) }),
            class: 'tale-seal-face',
            'aria-label': label,
            ...(!tappable && { role: 'img' }),
          },
          state === 'read' ? brokenSeal(brotherhood) : sealPicture(brotherhood),
          state === 'ready' && h('span', { class: 'tale-seal-sparks', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')),
        ),
      );
    }),
  );
}

// An item the master gives, by its name, and in the simplified mode its Moc
// and by how much it is above or below what is worn there: it lies in the bag
// already, where the server has reckoned both.
function givenItem(item) {
  const power = simpleMode() && state.character.bag.find((one) => one.base === item.base && one.name === item.name)?.power;
  return h(
    'span',
    {},
    h('span', { class: 'item-name', text: item.name }),
    power && h('span', { class: 'tale-show-power', text: `${t('Moc przedmiotu: {power}', { power: formatNumber(power.item) })} (${signedPower(power.change)})` }),
  );
}

// An end of the parchment, rolled up (3423 B), in pixels of the illustration:
// a dark line round it, its light, its middle and its shade, a curl at each
// side, the four corners cut. `out`: how far it reaches past the sheet.
const ROLL = { high: 9, curl: 7, out: 4, ink: '#54391d', bands: [['#f8efd6', 1, 2], ['#e9dab4', 3, 3], ['#c8ae7a', 6, 2]] };
function drawRoll(canvas, wide) {
  const { high, curl, ink, bands } = ROLL;
  canvas.width = wide;
  canvas.height = high;
  const c = canvas.getContext('2d');
  const box = (colour, x, y, w, tall) => {
    c.fillStyle = colour;
    c.fillRect(x, y, w, tall);
  };
  box(ink, 0, 0, wide, high);
  for (const [colour, y, tall] of bands) box(colour, curl, y, wide - 2 * curl, tall);
  for (const x of [0, wide - curl]) {
    box('#c8ae7a', x + 1, 1, curl - 2, high - 2);
    box('#e9dab4', x + 2, 3, 3, 3);
    box(ink, x + 3, 4, 1, 1);
  }
  for (const [x, y] of [[0, 0], [wide - 1, 0], [0, high - 1], [wide - 1, high - 1]]) c.clearRect(x, y, 1, 1);
}

// The chapter's sentences, each its own line to come in after the other.
const sentences = (text) => text.match(/[^.!?…]+[.!?…]+["”»]?\s*|[^.!?…]+$/g)?.map((one) => one.trim()).filter(Boolean) ?? [text];

// A chapter on its scroll, over the page: its number, title, illustration
// and words, and told for the first time (`claim`) the seal breaking first.
// `chapter`: { id, index, title, scene, gift }, `gift` what the master gives
// the player with it ({ goods, item }), last under the words. Returns a
// promise kept when it closes.
export function showChapter(master, chapter, { claim = false } = {}) {
  const brotherhood = master.brotherhood.id;
  const picture = taleArt(`chapter-${master.id}-${chapter.id}`);
  const lines = sentences(chapter.scene ?? '');
  const sparks = claim
    ? Array.from({ length: 18 }, (_, index) => {
        const angle = (index / 18) * Math.PI * 2 + Math.random() * 0.25;
        const reach = 80 + Math.random() * 110;
        return h('span', { class: 'tale-show-spark', vars: { '--sx': `${Math.round(Math.cos(angle) * reach)}px`, '--sy': `${Math.round(Math.sin(angle) * reach)}px` } });
      })
    : [];
  const rolls = [0, 1].map(() => h('canvas', { class: 'tale-show-roll', 'aria-hidden': 'true' }));
  const { gift } = chapter;
  const given =
    gift &&
    h(
      'ul',
      // Many goods at once (the herbs of the Zielnik) by their pictures.
      { class: `tale-show-gift${gift.goods.length > 4 ? ' tale-show-gift--many' : ''}` },
      h('li', { class: 'tale-show-gift-word', text: t('Dostajesz:') }),
      gift.goods.map((good) =>
        h('li', { title: good.name }, rewardGoodArt({ kind: good.kind, id: good.key }, 32), h('span', gift.goods.length > 4 ? { 'aria-label': `${good.name} ×${good.count}`, text: `×${good.count}` } : { text: `${good.name} ×${good.count}` })),
      ),
      gift.item && h('li', { vars: { '--rarity': gift.item.color } }, itemSprite({ base: gift.item.base }), givenItem(gift.item)),
    );
  const close = h('button', { type: 'button', class: 'button narrator-next tale-show-close', text: claim ? t('Dalej') : t('Zamknij') });
  const scene = h(
    'div',
    { class: `tale-show tale--${brotherhood}${claim ? ' tale-show--claim' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': chapter.title, vars: { '--lines': String(lines.length) } },
    h('div', { class: 'tale-show-rays', 'aria-hidden': 'true' }),
    claim && h('div', { class: 'tale-show-seal', 'aria-hidden': 'true' }, h('span', { class: 'tale-show-seal-half tale-show-seal-half--left' }, sealPicture(brotherhood)), h('span', { class: 'tale-show-seal-half tale-show-seal-half--right' }, sealPicture(brotherhood)), h('span', { class: 'tale-show-crack' })),
    claim && h('div', { class: 'tale-show-sparks', 'aria-hidden': 'true' }, sparks),
    claim && h('div', { class: 'tale-show-flash', 'aria-hidden': 'true' }),
    h(
      'div',
      { class: 'tale-show-scroll' },
      rolls[0],
      h(
        'div',
        { class: 'tale-show-paper' },
        h('p', { class: 'tale-show-number', text: t('Rozdział {index} z {count}', { index: chapter.index + 1, count: master.chapters }) }),
        h('h2', { class: 'tale-show-title', text: chapter.title }),
        picture && h('div', { class: 'tale-show-picture' }, picture),
        h(
          'p',
          { class: 'tale-show-story' },
          lines.map((line, index) => h('span', { class: 'tale-show-line', vars: { '--line': String(index) }, text: `${line} ` })),
        ),
        given,
        close,
      ),
      rolls[1],
    ),
  );
  if (!motionOn()) scene.classList.add('tale-show--done');
  document.body.append(scene);
  // The illustration as large as the paper has room for in whole pixels of
  // the screen, so that each of its own is as large as the others; the
  // scroll as wide as a whole number of them, its rolls and its edge in the
  // same pixel.
  const fit = () => {
    if (!picture) return;
    const scroll = rolls[0].parentElement;
    scroll.style.width = '';
    const room = Math.min(picture.parentElement.clientWidth, PICTURE_MOST) * devicePixelRatio;
    const pixel = Math.max(1, Math.floor(room / PICTURE_WIDTH)) / devicePixelRatio;
    const wide = Math.floor(scroll.clientWidth / pixel);
    picture.style.width = `${PICTURE_WIDTH * pixel}px`;
    scroll.style.width = `${wide * pixel}px`;
    scene.style.setProperty('--edge', `${pixel}px`);
    for (const roll of rolls) {
      drawRoll(roll, wide + 2 * ROLL.out);
      roll.style.width = `${(wide + 2 * ROLL.out) * pixel}px`;
      roll.style.height = `${ROLL.high * pixel}px`;
      // Half a pixel over the sheet, so no line of the night shows between.
      roll.style.margin = `-0.5px ${-ROLL.out * pixel}px`;
    }
  };
  fit();
  addEventListener('resize', fit);
  close.focus({ preventScroll: true });
  return new Promise((resolve) => {
    const finish = () => scene.classList.add('tale-show--done');
    // The last to come in is the „Dalej”: after every sentence (0.3 s
    // apart; styles.css, .tale-show-close).
    const timer = setTimeout(finish, ((claim ? CLAIM_START : READ_START) + 0.9 + lines.length * 0.3 + 0.4) * 1000 + 150);
    const end = () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', key);
      removeEventListener('resize', fit);
      scene.remove();
      resolve();
    };
    const key = (event) => event.key === 'Escape' && end();
    document.addEventListener('keydown', key);
    close.addEventListener('click', end);
    // A tap on the scene skips to its end; once there, a tap beside the
    // scroll closes it.
    scene.addEventListener('pointerdown', (event) => {
      if (event.target.closest('.tale-show-close')) return;
      if (!scene.classList.contains('tale-show--done')) {
        clearTimeout(timer);
        finish();
      } else if (!event.target.closest('.tale-show-paper')) end();
    });
  });
}
