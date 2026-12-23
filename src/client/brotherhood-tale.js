// The masters' tales drawn (#504; the author on the mock-ups 2625–2631:
// „Opowieści muszą być jakoś graficznie reprezentowane i to najlepiej jakąś
// animacją efektowną bardzo”, „zbyt rozległe te ekrany za dużo napisów”):
// - a tale is a row of seven wax seals in its brotherhood's colour, one a
//   chapter: broken where the chapter is read (a tap reads it again),
//   glowing where the chapter is the next, brighter still with sparks once
//   the master will tell it, dim before its hearts;
// - the chapter is read on a scroll like the narrator's, with its
//   illustration;
// - told for the first time („Posłuchaj”), its seal drops in, trembles and
//   bursts in a flash and sparks, and the scroll unrolls with the chapter,
//   sentence by sentence. A tap skips to the end; with the game's animations
//   off the scroll is simply there.

import { itemSprite, taleArt } from './art.js';
import { h } from './dom.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { rewardGoodArt } from './goods.js';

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
      gift.item && h('li', { vars: { '--rarity': gift.item.color } }, itemSprite({ base: gift.item.base }), h('span', { class: 'item-name', text: gift.item.name })),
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
      h('span', { class: 'narrator-rod', 'aria-hidden': 'true' }),
      h(
        'div',
        { class: 'tale-show-paper narrator-sheet' },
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
      h('span', { class: 'narrator-rod', 'aria-hidden': 'true' }),
    ),
  );
  if (!motionOn()) scene.classList.add('tale-show--done');
  document.body.append(scene);
  // The illustration as large as the paper has room for in whole pixels of
  // the screen, so that each of its own is as large as the others.
  const fit = () => {
    if (!picture) return;
    const frame = picture.parentElement;
    const step = Math.max(1, Math.floor((Math.min(frame.clientWidth, PICTURE_MOST) * devicePixelRatio) / PICTURE_WIDTH));
    picture.style.width = `${(PICTURE_WIDTH * step) / devicePixelRatio}px`;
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
