// The pictures of „Autorski Wgląd”: the game's own, named by their file ("art/omens/star"),
// and the author's, sent from his phone ("phone/<id>-<width>x<height>", src/server/
// insight-pictures.js), which show large, so that a vote on an outfit shows the outfit, and
// open over the whole screen by a tap (picture-view.js).

import { h, icon } from './dom.js';
import { t } from './i18n.js';
import { viewPictures } from './picture-view.js';
import { sharp } from './sharp.js';

const PHONE = /^phone\/([0-9a-f]{32})-(\d+)x(\d+)$/;
// Up to so many pixels on its longer side a picture is taken for a drawing of the game's,
// which is made larger pixel by pixel; a bigger one is a photograph or a screenshot.
const DRAWN = 256;

export const fromPhone = (picture) => PHONE.test(picture);
export function pictureSrc(picture) {
  const [, id] = PHONE.exec(picture) ?? [];
  return id ? `/api/insight/picture?id=${id}` : `/${picture}.png`;
}

// Its size, and whether it is such a drawing.
function sizeOf(picture) {
  const [, , width, height] = PHONE.exec(picture).map(Number);
  return { width, height, drawn: Math.max(width, height) <= DRAWN };
}

// One of the author's pictures, its place kept before it comes.
export function phonePicture(picture) {
  const { width, height, drawn } = sizeOf(picture);
  const image = h('img', { class: drawn ? 'sprite insight-picture' : 'insight-picture', src: pictureSrc(picture), alt: '', width, height, loading: 'lazy', decoding: 'async', draggable: 'false' });
  return drawn ? sharp(image) : image;
}

// Some of them side by side, each of which opens over the whole screen with the others to turn
// to, or nothing.
export function phonePictures(pictures = []) {
  const own = pictures.filter(fromPhone);
  if (own.length === 0) return false;
  const open = (index) => () => viewPictures(own.map((picture) => ({ src: pictureSrc(picture), ...sizeOf(picture) })), index);
  return h(
    'span',
    { class: `insight-pictures insight-pictures--${Math.min(own.length, 2)}` },
    own.map((picture, index) =>
      h('button', { type: 'button', class: 'insight-open', 'aria-label': t('Powiększ obrazek'), onClick: open(index) }, phonePicture(picture), h('span', { class: 'insight-open-sign', 'aria-hidden': 'true' }, icon('search', { size: 18 }))),
    ),
  );
}
