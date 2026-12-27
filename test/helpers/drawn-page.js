// What a board drawn on a canvas (src/client/pixel-scene.js) needs of the browser,
// over the page of narrator-page.js: a phone's width, pictures that come at once, and
// a canvas that keeps which of them were drawn on it. Called once the page is ready;
// `takeBack` leaves the page as it was.

const NAMES = ['Image', 'HTMLElement', 'SVGElement', 'getComputedStyle'];

export function drawnPage() {
  const saved = Object.fromEntries(NAMES.map((name) => [name, globalThis[name]]));
  const { prototype } = globalThis.Node;
  globalThis.HTMLElement ??= globalThis.Node;
  globalThis.SVGElement ??= class {};
  globalThis.getComputedStyle = () => ({ paddingLeft: '0px', paddingRight: '0px', overflow: 'visible' });
  globalThis.Image = class {
    naturalWidth = 8;
    naturalHeight = 8;
    decode = async () => {};
  };
  Object.defineProperty(prototype, 'clientWidth', { configurable: true, get: () => 390 });
  Object.defineProperty(prototype, 'parentElement', { configurable: true, get() { return this.parentNode; } });
  prototype.getContext = function getContext() {
    // A picture turned round comes as a canvas with the one it was drawn from.
    return { clearRect: () => (this.pieces = []), scale: () => {}, drawImage: (picture) => (this.pieces ??= []).push(picture.src ?? `${picture.pieces[0]} turned`) };
  };
  return {
    /** The names of the pictures drawn in a part of the page, from the back to the front. */
    painted: (node) => (node.find((one) => one.tagName === 'CANVAS')[0].pieces ?? []).map((src) => src.split('/').pop().replace('.png', '')),
    takeBack() {
      delete prototype.getContext;
      delete prototype.clientWidth;
      delete prototype.parentElement;
      for (const [name, value] of Object.entries(saved)) globalThis[name] = value;
    },
  };
}
