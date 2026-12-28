// The Sklep Systemu on the fake page (screens/shop.js; helpers/narrator-page.js): its parts,
// two pictures over the pockets, its tiles, and a good's card in the game's one window.

// What the pocket Rozszerzenia counts (space-offers.js), of a character that bought none.
export const NO_SPACE = { chestLock: null, bagCapacity: 60, camp: { queueSize: 3 }, space: { bag: false, chest: false, queue: false, chestSlots: 60 } };

export const named = (root, className) => root.find((node) => node.classList.contains(className));
export const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();
export const buttonsOf = (root) => root.find((node) => node.tagName === 'BUTTON');
export const buttonNamed = (root, text) => buttonsOf(root).find((button) => textOf(button) === text);

// The parts in their order: „Limitowane” and „Przecenione” while there are any, then the
// pockets; each by its name, and those open now.
export const partsOf = (screen) => buttonsOf(named(screen, 'shop-sections')[0]);
export const partName = (part) => textOf(named(part, 'part-row-name')[0] ?? named(part, 'bag-pocket-name')[0]);
export const partNamed = (screen, name) => partsOf(screen).find((part) => partName(part) === name);
export const openParts = (screen) => partsOf(screen).filter((part) => [part.getAttribute('aria-selected'), part.getAttribute('aria-pressed')].includes('true')).map(partName);

// A tile's name without its tag, until when it is sold, and its price or that the character
// has it.
export const tilesOf = (screen) => named(screen, 'shop-good');
export const tileName = (tile) => named(tile, 'shop-good-name')[0].childNodes[0];
export const tileWords = (tile) => [tileName(tile), named(tile, 'shop-until').map(textOf)[0] ?? null, textOf(named(tile, 'shop-good-state')[0] ?? named(tile, 'shop-price')[0])];
export const tileNamed = (screen, name) => tilesOf(screen).find((tile) => tileName(tile) === name);

// The game's window, on the page as in index.html, and a tile's card opened in it.
export function shopWindow(page) {
  const dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  return dialog;
}
export function cardOf(dialog, tile) {
  tile.click();
  return named(dialog, 'shop-items--one')[0].childNodes[0];
}
