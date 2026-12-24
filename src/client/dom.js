// Small DOM helpers. Elements are built with textContent, never from HTML
// strings with game data, so names chosen by players cannot inject markup.
// Styles are set through the CSSOM, which the page's CSP allows (it blocks
// style attributes in markup).

import { ICONS } from './icons.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export function h(tag, props, ...children) {
  const element = document.createElement(tag);
  setProps(element, props);
  return append(element, children);
}

// The colour of the rarity that shines (data/rarities.json, `shine`), told by
// state.js with the game's content: whatever takes it as its `--rarity` is
// marked `data-shine`, for the thicker frame and the glow of styles.css.
let shining = null;
export const shineOn = (color) => (shining = color ?? null);

// The colours of the sparks that fly from a thing of a rarity: an opal's from
// the one that shines (--shine-frame in styles.css).
export const sparkColors = (color) => (shining && color === shining ? ['#ffffff', '#7fefff', '#ff9ff0', '#ffdf7a'] : [color]);

function setProps(element, props) {
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === undefined || value === null) continue;
    // ARIA states are written out as "true"/"false"; other false values mean "leave out".
    if (key.startsWith('aria-')) element.setAttribute(key, String(value));
    else if (value === false) continue;
    else if (key === 'class') element.className = value;
    else if (key === 'text') element.textContent = value;
    else if (key === 'style') Object.assign(element.style, value);
    else if (key === 'vars') {
      for (const [name, v] of Object.entries(value)) element.style.setProperty(name, v);
      if (shining && value['--rarity'] === shining) element.dataset.shine = '';
    }
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (/^on[A-Z]/.test(key)) element.addEventListener(key.slice(2).toLowerCase(), value);
    else element.setAttribute(key, value === true ? '' : String(value));
  }
}

// A countdown's text with each digit in a box of one width (.timer-digit,
// the font's widest digit), so the text keeps its width and its place as
// the seconds go, whatever the font draws: the System's font has no digits
// of one width, and a phone set to bold text draws them wider still (a
// player, 16.11.2026: „drga interfejs na samej górze jak upływa czas pod
// ikonką osady”; others, through the author: „mówią że to może być grubość
// czcionki u niektórych”). Drawn anew only when the text changes. Each run
// of digits and colons ("4:42:12") stands in one unbreakable span
// (.timer-run): a line may break between the digits' boxes, and a narrow
// frame broke a build's countdown on the camp's map into three lines (the
// author, 16.11.2026: „rozjeżdża się ekran czasu budowy”). Words around it
// ("2 dni") still wrap as words.
export function setTimer(element, text) {
  if (element.textContent === text && element.firstElementChild) return;
  // Only the time went on: the digits that are others now, in their boxes. The
  // whole line taken out and put in again made Safari's page a line shorter
  // for a moment, and one read to its end moved up (inPlace, below).
  const shape = (words) => words.replace(/\d/g, '0');
  const next = text.match(/\d/g) ?? [];
  const boxes = element.querySelectorAll('.timer-digit');
  if (boxes.length > 0 && boxes.length === next.length && shape(element.textContent) === shape(text)) {
    boxes.forEach((box, index) => {
      if (box.textContent !== next[index]) box.firstChild.nodeValue = next[index];
    });
    return;
  }
  const digits = (run) => [...run].map((char) => (char >= '0' && char <= '9' ? h('span', { class: 'timer-digit', text: char }) : char));
  element.replaceChildren(
    ...text
      .split(/(\d(?:[\d:]*\d)?)/)
      .filter(Boolean)
      .map((part) => (/^\d/.test(part) ? h('span', { class: 'timer-run' }, digits(part)) : part)),
  );
}

// Text told again every second (the top bar's), written only when it
// changes: the same words written anew are taken out of the page and put
// back in, and laid out again.
export function say(element, text) {
  if (element.textContent !== String(text)) element.textContent = text;
}

// A bar that fills with time (an exploration, a build, a camp's store), told
// its share, 0 to 1, every second. It grows by a transform, which the
// phone's graphics draw alone: as its width slid from second to second, the
// whole page was laid out anew sixty times a second for as long as the
// screen was open. The share goes by thousandths, a pixel of a phone's
// screen each, so a long one rests between them.
export function growBar(bar, share) {
  const grown = `scaleX(${Math.min(1, Math.max(0, share)).toFixed(3)})`;
  if (bar.style.transform !== grown) bar.style.transform = grown;
}

export function append(parent, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    parent.append(child instanceof Node ? child : String(child));
  }
  return parent;
}

export function clear(element) {
  element.replaceChildren();
  return element;
}

// Replaces the contents; empty values (false, null) are skipped, as in h().
export function fill(element, ...children) {
  return append(clear(element), children);
}

// Part of the page drawn anew (`draw`) while `box` around it stays as high as
// it was, so that the page keeps its place. When Safari lays out a page whose
// content was changed for another, it counts it short for a moment, though the
// new content is as high, and goes back to its top: the player who came back
// to the hunt under way, the Profesje or the Społeczność found them there
// (23.12.2026). So the new content is laid out while the box is held. The place
// is not put back afterwards instead, as that would stop a finger that is
// scrolling.
export function inPlace(box, draw) {
  box.style.minHeight = `${box.offsetHeight}px`;
  try {
    draw();
    // Laid out while it is held.
    void box.offsetHeight;
  } finally {
    box.style.minHeight = '';
  }
}

// A 24×24 stroke icon from icons.js, coloured by CSS through currentColor.
export function icon(name, { size = 22, className } = {}) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const attributes = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.6,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
    focusable: 'false',
  };
  for (const [key, value] of Object.entries(attributes)) svg.setAttribute(key, String(value));
  if (className) svg.setAttribute('class', className);
  for (const [tag, shape] of ICONS[name] ?? ICONS.unknown) {
    const child = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(shape)) child.setAttribute(key, String(value));
    svg.append(child);
  }
  return svg;
}
