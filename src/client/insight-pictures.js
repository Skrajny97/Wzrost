// The pictures of „Autorski Wgląd”: the game's own, named by their file ("art/omens/star"),
// and the author's, sent from his phone ("phone/<id>-<width>x<height>", src/server/
// insight-pictures.js), which show large, so that a vote on an outfit shows the outfit.

import { h } from './dom.js';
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

// One of the author's pictures, its place kept before it comes.
export function phonePicture(picture) {
  const [, , width, height] = PHONE.exec(picture);
  const drawn = Math.max(width, height) <= DRAWN;
  const image = h('img', { class: drawn ? 'sprite insight-picture' : 'insight-picture', src: pictureSrc(picture), alt: '', width, height, loading: 'lazy', decoding: 'async', draggable: 'false' });
  return drawn ? sharp(image) : image;
}

// Some of them side by side, or nothing.
export function phonePictures(pictures = []) {
  const own = pictures.filter(fromPhone);
  return own.length > 0 && h('span', { class: `insight-pictures insight-pictures--${Math.min(own.length, 2)}` }, own.map(phonePicture));
}
