// „Ozdoby Obozu” (the author, 1.12.2026: „te ozdoby co wchodzą do Obozu to
// trzeba bedzię w Obozie zrobić na nie osobny moduł rozwijany z opcją
// włączania konkretnych ozdób i wyłączania jak ktoś je zdobędzie”; #292,
// 12.12.2026: „Trzeba będzie tez utworzyc kategorie i wygodniejsze wybieranie
// i włączanie ozdób obozu”): under the camp's board (screens/camp.js), a
// card folded at first, then as the player left it on this device (ui.js,
// foldPart), in two tabs.
//
// „Ozdoby”: the decorations by category (data/winter.json,
// decorationCategories), each with its picture as the board draws it, its
// name, its place in the camp and where it came from or what it is. One the
// character owns has a switch: on, it stands in its place all year, off, out
// of sight. On the old board, which „Stary Obóz” brings back (old-boards.js), one
// decoration stands in a place: the one switched on sends the others of its place
// off; on the new one each has its own. One sold for Punkty Systemu and not owned
// yet has "Kup", and bought it stands in its place at once. Those of the calendar
// and of Mikołaj's gift show only once owned.
//
// „Wygląd Obozu”: the camp's own look and the looks of the whole camp of
// the Sklep Systemu (data/cosmetics.json, kind campStyle), each with a
// picture of the camp in it, "Kup" for its price, "Włącz" once owned, and
// "W użyciu" for the one worn.
//
// The server keeps every choice (POST /api/camp/decorations,
// /api/camp/decorations/buy, /api/cosmetics/buy and /api/cosmetics/wear),
// and the board draws itself anew with the character it gives back.

import { decorationArt } from './art.js';
// [Nowy Obóz]
import { decorationFile, styleFile } from './camp-board.js';
// [/Nowy Obóz]
import { drawnLook, oldBoards } from './old-boards.js';
import { screenPixels } from './crest.js';
import { fill, h, icon } from './dom.js';
import { formatNumber } from './format.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { buyAt, inShop, limitedLabel, priceCut, priceLowest, priceNow, priceWas, saleOf } from './limited-goods.js';
import { systemPoints } from './quests.js';
import { call, state } from './state.js';
import { confirmAction, foldPart, toast, withButton } from './ui.js';

const ART = 48;

// The tab and the category last chosen, kept while the game is open.
let shownTab = 'decor';
let shownCategory = 'all';

export function campDecorationsPart() {
  const character = state.character;
  const winter = state.content?.winter;
  const words = winter?.texts;
  if (!character || !words || !winter.decorations) return null;
  const body = h('div', { class: 'camp-decor-body' });
  const tabs = h('div', { class: 'chat-tabs market-tabs camp-decor-tabs', role: 'tablist', 'aria-label': words.decorTitle });
  const draw = () => {
    fill(tabs, tab('decor', words.decorTab), tab('style', words.styleTab));
    fill(body, shownTab === 'style' ? stylesPart(character, words) : decorationsPart(character, winter, words, draw));
  };
  const tab = (id, label) =>
    h('button', {
      type: 'button',
      class: 'chat-tab',
      role: 'tab',
      'aria-selected': String(shownTab === id),
      text: label,
      onClick: () => {
        shownTab = id;
        draw();
      },
    });
  draw();
  return h(
    'section',
    { class: 'card camp-decor', 'aria-labelledby': 'camp-decor-title' },
    foldPart({ key: 'camp-decorations', title: words.decorTitle, line: lineOver(words), card: true, id: 'camp-decor-title', open: false }, tabs, body),
  );
}

// The words over the decorations.
function lineOver(words) {
  // [Nowy Obóz]
  if (state.content.campBoard && !oldBoards()) return state.content.campBoard.line;
  // [/Nowy Obóz]
  return words.decorLine;
}

// The decorations of the category chosen: owned ones in the data's order
// with their switch, and those for sale not owned yet with "Kup".
function decorationsPart(character, winter, words, draw) {
  const owned = new Map((character.campDecorations ?? []).map((one) => [one.id, one]));
  const all = Object.entries(winter.decorations)
    .map(([id, decoration]) => ({ id, ...decoration, own: owned.get(id) ?? null }))
    .filter((decoration) => decoration.own || Number.isInteger(decoration.price));
  const categories = (winter.decorationCategories ?? []).filter((category) => all.some((decoration) => decoration.category === category.id));
  if (shownCategory !== 'all' && !categories.some((category) => category.id === shownCategory)) shownCategory = 'all';
  const chip = (id, label, count) =>
    h(
      'button',
      {
        type: 'button',
        class: 'market-filter',
        'aria-pressed': String(shownCategory === id),
        onClick: () => {
          if (shownCategory === id) return;
          shownCategory = id;
          draw();
        },
      },
      label,
      ' ',
      h('span', { class: 'market-filter-count', text: formatNumber(count) }),
    );
  const shown = all.filter((decoration) => shownCategory === 'all' || decoration.category === shownCategory);
  return [
    categories.length > 1 &&
      h(
        'div',
        { class: 'market-filters camp-decor-chips', role: 'group', 'aria-label': words.decorTab },
        chip('all', words.decorAll, all.length),
        categories.map((category) => chip(category.id, category.name, all.filter((decoration) => decoration.category === category.id).length)),
      ),
    h(
      'ul',
      { class: 'camp-decor-list' },
      shown.map((decoration) => decorationRow(decoration, character, winter, words)),
    ),
  ];
}

// A decoration's row: its picture, its name, its place, where it came from
// (the calendar's day, or its own words: Mikołaj's gift) or, while on sale,
// what it is, and its switch or "Kup". The switch's words agree with the
// name (`gender`: „Włączona” for the podłaźniczka, „Włączony” for the
// snopek, „Włączone” for the sanie and the latarnie).
function decorationRow(decoration, character, winter, words) {
  const own = decoration.own;
  const on = own?.on ?? false;
  const nameId = `camp-decor-${decoration.id}`;
  const spot = spotName(winter, decoration, character);
  // The picture as the board draws it, in the look of the whole camp worn,
  // and what it is in that look when the look draws it anew
  // (data/winter.json descriptionByLook, #292).
  const look = drawnLook(character.campStyle);
  const description = (look && decoration.descriptionByLook?.[look]) || decoration.description;
  return h(
    'li',
    { class: `camp-decor-item${own && !on ? ' camp-decor-item--off' : ''}${own ? '' : ' camp-decor-item--sale'}` },
    decorationPicture(decoration.art, character),
    h(
      'span',
      { class: 'camp-decor-text' },
      h('strong', { class: 'camp-decor-name', id: nameId, text: decoration.name }),
      spot && h('span', { class: 'camp-decor-spot', text: t(words.decorSpot, { spot }) }),
      own?.day
        ? h('span', { class: 'camp-decor-from', text: t(words.decorFrom, { day: own.day }) })
        : decoration.from
          ? h('span', { class: 'camp-decor-from', text: decoration.from })
          : description && h('span', { class: 'camp-decor-from', text: description }),
      !own && h('span', { class: 'shop-price camp-decor-price' }, icon(SYSTEM_POINTS_ICON, { size: 16 }), systemPoints(decoration.price)),
    ),
    own ? decorationSwitch(decoration, on, nameId) : buyButton(decoration, character, words),
  );
}

function decorationPicture(art, { campStyle, winterLook }) {
  const style = drawnLook(campStyle);
  // [Nowy Obóz]
  // As the new board draws it, each of its pixels as many whole ones of the screen
  // as the frame lets it (camp-board.js).
  const drawn = state.content.campBoard && !oldBoards() && decorationFile({ style, winter: Boolean(winterLook) }, art);
  if (drawn) {
    const px = Math.max(1, Math.floor((ART * screenPixels()) / Math.max(drawn.columns, drawn.rows))) / screenPixels();
    return h('span', { class: 'camp-decor-art camp-decor-art--drawn' }, h('img', { src: drawn.src, alt: '', style: { width: `${drawn.columns * px}px`, height: `${drawn.rows * px}px` }, decoding: 'async', draggable: 'false' }));
  }
  // [/Nowy Obóz]
  const src = decorationArt(art, style);
  return src ? h('img', { class: 'camp-decor-art', src, alt: '', width: ART, height: ART, decoding: 'async', draggable: 'false' }) : h('span', { class: 'camp-decor-art' });
}

// The name of a decoration's place: in a look of the whole camp worn that
// sets it elsewhere, that look's (data/winter.json decorationSpotsByLook;
// `<look>-fortress` where it differs on the Warownia's board), else the
// camp's own.
function spotName(winter, { id, spot }, character) {
  // [Nowy Obóz]
  // On the new board each has a place of its own, the same in every look of it.
  if (state.content.campBoard && !oldBoards()) return state.content.campBoard.places[id];
  // [/Nowy Obóz]
  const look = drawnLook(character.campStyle);
  const byLook = winter.decorationSpotsByLook ?? {};
  const fortress = Boolean(character.camp?.cornerstone?.fortress?.stands);
  return (look && ((fortress && byLook[`${look}-fortress`]?.[spot]) || byLook[look]?.[spot])) || winter.decorationSpots?.[spot];
}

function decorationSwitch(decoration, on, nameId) {
  const [onText, offText] =
    decoration.gender === 'f' ? [t('Włączona'), t('Wyłączona')] : decoration.gender === 'pl' ? [t('Włączone'), t('Wyłączone')] : [t('Włączony'), t('Wyłączony')];
  return h('button', {
    type: 'button',
    class: 'toggle camp-decor-switch',
    role: 'switch',
    'aria-checked': String(on),
    'aria-labelledby': nameId,
    text: on ? onText : offText,
    onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/camp/decorations', { id: decoration.id, on: !on })),
  });
}

// "Kup" (the price stands over it), or how many Punkty Systemu are missing.
function buyButton(item, character, words, { then = null, className = 'camp-decor-switch' } = {}) {
  const short = item.price - character.systemPoints;
  return h('button', {
    type: 'button',
    class: `button button--system button--small ${className}`,
    text: short > 0 ? t(words.decorShort, { count: formatNumber(short) }) : words.decorBuy,
    disabled: short > 0,
    onClick: (event) => (then ? then(event.currentTarget) : buyDecoration(event.currentTarget, item, words)),
  });
}

async function buyDecoration(button, decoration, words) {
  const sure = await confirmAction({
    title: words.decorSure,
    text: t(words.decorSureText, { name: decoration.name, price: systemPoints(decoration.price) }),
    confirmLabel: t('Kup'),
  });
  if (!sure) return;
  await withButton(button, async () => {
    await call('POST', '/api/camp/decorations/buy', { id: decoration.id });
    toast(t(words.decorBought, { name: decoration.name }));
  });
}

// The looks of the whole camp: its own first, then those of the Sklep
// Systemu, each with a picture of the camp in it; the same cards open in the
// Sklep Systemu's part Obóz (screens/shop.js; the author, 13.12.2026:
// „oczywiście nowy wyglad obozu do kupienia w Sklepie Systemu?”), bought and
// switched on there as here.
function stylesPart(character) {
  return h('ul', { class: 'camp-style-list' }, campStyles(character).map((style) => campStyleCard(style, character)));
}

export function campStyles(character) {
  const words = state.content?.winter?.texts;
  if (!words) return [];
  const styles = (state.content?.cosmetics?.items ?? []).filter((item) => item.kind === 'campStyle' && inShop(item, character));
  return [{ id: null, kind: 'campStyle', look: 'plain', name: words.stylePlain, description: words.stylePlainLine }, ...styles];
}

// A look of the camp's card, here and in the Sklep Systemu's „Limitowane”
// while it is sold only until some day (limited-goods.js), with until when.
export function campStyleCard(style, character) {
  const worn = character.cosmetics?.campStyle ?? null;
  const owned = character.cosmetics?.owned ?? [];
  // Cheaper on some days, as the shop's other goods (limited-goods.js).
  const sale = style.id === null ? null : saleOf(style.id);
  return styleCard({ ...style, price: sale?.price ?? style.price, sale }, { worn: style.id === worn, owned: style.id === null || owned.includes(style.id) }, character, state.content.winter.texts);
}

// A piece of the camp's board in a look of the whole of it.
export function stylePicture(look) {
  // [Nowy Obóz]
  if (state.content.campBoard) return styleFile(look);
  // [/Nowy Obóz]
  return `/art/camp-styles/${look}.png`;
}

function styleCard(style, { worn, owned }, character, words) {
  return h(
    'li',
    { class: `camp-style${worn ? ' camp-style--worn' : ''}` },
    h('img', { class: 'camp-style-art', src: stylePicture(style.look), alt: '', width: 96, height: 144, decoding: 'async', draggable: 'false' }),
    h(
      'span',
      { class: 'camp-style-text' },
      h('strong', { class: 'camp-style-name' }, style.name, worn && [' ', h('span', { class: 'chip chip--success', text: words.styleWorn })]),
      limitedLabel(style, owned),
      h('span', { class: 'camp-style-line', text: style.description }),
      !owned && h('span', { class: 'shop-price camp-decor-price' }, icon(SYSTEM_POINTS_ICON, { size: 16 }), priceWas(style.sale), priceNow(style.sale) ?? systemPoints(style.price), priceCut(style.sale)),
      !owned && priceLowest(style.sale),
      worn
        ? null
        : owned
          ? h('button', {
              type: 'button',
              class: 'button button--system button--small camp-style-action',
              text: words.styleWear,
              onClick: (event) => withButton(event.currentTarget, () => call('POST', '/api/cosmetics/wear', { kind: 'campStyle', id: style.id })),
            })
          : buyButton(style, character, words, { then: (button) => buyStyle(button, style, words), className: 'camp-style-action' }),
    ),
  );
}

// A look of the camp bought, then worn at once.
async function buyStyle(button, style, words) {
  const sure = await confirmAction({
    title: words.styleSure,
    text: t(words.styleSureText, { name: style.name, price: systemPoints(style.price) }),
    confirmLabel: t('Kup'),
  });
  if (!sure) return;
  await withButton(button, async () => {
    await buyAt(style.id, style.price);
    await call('POST', '/api/cosmetics/wear', { kind: 'campStyle', id: style.id });
    toast(t(words.styleBought, { name: style.name }));
  });
}
