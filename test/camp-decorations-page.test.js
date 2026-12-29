// „Ozdoby Obozu” under the camp's board (the author, 1.12.2026: „osobny
// moduł rozwijany z opcją włączania konkretnych ozdób i wyłączania jak ktoś
// je zdobędzie”; #292, 12.12.2026: „Trzeba będzie tez utworzyc kategorie i
// wygodniejsze wybieranie i włączanie ozdób obozu”;
// src/client/camp-decorations.js), on just enough of a page
// (helpers/narrator-page.js): a card folded at first, always there, in two
// tabs. „Ozdoby”: a chip for each category with how many; each decoration
// with its picture, its name, its place in the camp and where it came from
// or what it is; those owned with a switch whose words agree with the name,
// those sold and not owned yet with "Kup" for their Punkty Systemu (or how
// many are missing), a tap asking the server after a question. „Wygląd
// Obozu”: the camp's own look and the looks of the Sklep Systemu, "W
// użyciu", "Włącz" or "Kup". And the board's touches (camp-art.js,
// campTouches): each decoration in its place, the podłaźniczka on her
// string between two poles, the lanterns on both sides of the road; the
// string's lights only in the winter look. The names are synthetic.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, beforeEach, describe, test } from 'node:test';

import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const winter = JSON.parse(readFileSync(new URL('../data/winter.json', import.meta.url), 'utf8'));
const cosmetics = JSON.parse(readFileSync(new URL('../data/cosmetics.json', import.meta.url), 'utf8'));
const decoration = (id, day, on) => ({
  id,
  day,
  spot: winter.decorations[id].spot,
  on,
  name: winter.decorations[id].name,
  art: winter.decorations[id].art,
  gender: winter.decorations[id].gender,
});
const textOf = (node) => node.textContent.replace(/\s+/g, ' ').trim();

describe('„Ozdoby Obozu”', () => {
  let state;
  let campDecorationsPart;
  let dialog;
  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = {
      ...state.content,
      winter: { texts: winter.texts, decorations: winter.decorations, decorationSpots: winter.decorationSpots, decorationSpotsByLook: winter.decorationSpotsByLook, decorationCategories: winter.decorationCategories },
      // Without the camp's new board the server sells no „Stary Obóz”.
      cosmetics: { items: cosmetics.items.filter((item) => item.switch !== 'campBoard') },
    };
    // The game's one sheet (index.html's #sheet), for the question before a purchase.
    dialog = globalThis.document.createElement('dialog');
    page.places.set('#sheet', [dialog]);
    globalThis.HTMLElement ??= globalThis.Node;
    ({ campDecorationsPart } = await import('../src/client/camp-decorations.js'));
  });
  beforeEach(() => {
    page.sent.length = 0;
    dialog.open = false;
    dialog.replaceChildren();
    page.toastBox.textContent = '';
  });

  const rowsOf = (part) => part.find((node) => node.classList.contains('camp-decor-item'));
  const look = (row) => {
    const [art] = row.find((node) => node.tagName === 'IMG');
    const [name] = row.find((node) => node.classList.contains('camp-decor-name'));
    const [spot] = row.find((node) => node.classList.contains('camp-decor-spot'));
    const [from] = row.find((node) => node.classList.contains('camp-decor-from'));
    const [button] = row.find((node) => node.tagName === 'BUTTON');
    return [art.getAttribute('src'), name.textContent, spot.textContent, from.textContent, button.getAttribute('role'), button.getAttribute('aria-checked'), button.textContent, typeof button.getAttribute('disabled') === 'string'];
  };
  const chipsOf = (part) => part.find((node) => node.classList.contains('market-filter'));
  const buttonNamed = (root, text) => root.find((node) => node.tagName === 'BUTTON' && node.textContent === text)[0];

  test('always there, folded at first: the decorations by category, those owned with their switch, those sold with "Kup"', async () => {
    state.character = { id: 1, name: 'Próbna', systemPoints: 80, campDecorations: [decoration('podlaznniczka', 12, true), decoration('snopek', 19, false)] };
    const part = campDecorationsPart();
    assert.ok(part.classList.contains('card') && part.classList.contains('camp-decor'));
    const [fold] = part.find((node) => node.tagName === 'DETAILS');
    assert.equal(fold.open, false);
    assert.equal(part.find((node) => node.classList.contains('card-title'))[0].textContent, 'Ozdoby Obozu');
    assert.equal(part.find((node) => node.classList.contains('fold-part-line'))[0].textContent, winter.texts.decorLine);
    const tabs = part.find((node) => node.getAttribute('role') === 'tab');
    assert.deepEqual(
      tabs.map((tab) => [tab.textContent, tab.getAttribute('aria-selected')]),
      [
        ['Ozdoby', 'true'],
        ['Wygląd Obozu', 'false'],
      ],
    );
    // The categories with something in them, with how many; the sleigh of
    // Mikołaj's gift only once owned.
    assert.deepEqual(
      chipsOf(part).map((chip) => [textOf(chip), chip.getAttribute('aria-pressed')]),
      [
        ['Wszystkie 9', 'true'],
        ['Zimowe 2', 'false'],
        ['Natura 3', 'false'],
        ['Obozowe 2', 'false'],
        ['Magiczne 2', 'false'],
      ],
    );
    const from = (day) => `Nagroda z kalendarza Szczodrych Godów, ${day} grudnia.`;
    const rows = rowsOf(part);
    assert.equal(rows.length, 9);
    assert.deepEqual(rows.slice(0, 5).map(look), [
      ['/art/winter/podlaznniczka.png', 'Podłaźniczka', 'Miejsce: Nad Ogniskiem', from(12), 'switch', 'true', 'Włączona', false],
      ['/art/winter/snopek.png', 'Snopek', 'Miejsce: Przy Ognisku', from(19), 'switch', 'false', 'Wyłączony', false],
      ['/art/camp-decor/decor-lantern.png', 'Latarnie', 'Miejsce: Przy drodze od Ogniska', winter.decorations['decor-lanterns'].description, null, null, 'Brakuje 20 PS', true],
      ['/art/camp-decor/decor-well.png', 'Studnia', 'Miejsce: Przy ścieżce do Kopalni', winter.decorations['decor-well'].description, null, null, 'Kup', false],
      ['/art/camp-decor/decor-flowerbed.png', 'Kwietnik', 'Miejsce: Przy ścieżce do Magazynu', 'Maki, chabry i rumianki w kręgu z kamieni.', null, null, 'Kup', false],
    ]);
    assert.ok(rows[1].classList.contains('camp-decor-item--off'));
    assert.ok(rows[2].classList.contains('camp-decor-item--sale'));
    // The price over "Kup", in Punkty Systemu.
    assert.equal(textOf(rows[3].find((node) => node.classList.contains('camp-decor-price'))[0]), '75 Punktów Systemu');
    // The switch asks the server.
    rows[0].find((node) => node.getAttribute('role') === 'switch')[0].click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/camp/decorations', body: { id: 'podlaznniczka', on: false } }]);
  });

  test("in the camp of the future its own names of the places, the same on the Warownia's board", () => {
    state.character = { id: 1, name: 'Próbna', systemPoints: 0, campStyle: 'future', campDecorations: [] };
    const spots = () =>
      Object.fromEntries(
        rowsOf(campDecorationsPart()).map((row) => [
          row.find((node) => node.classList.contains('camp-decor-name'))[0].textContent,
          row.find((node) => node.classList.contains('camp-decor-spot'))[0].textContent,
        ]),
      );
    const camp = spots();
    assert.deepEqual(camp, {
      Latarnie: 'Miejsce: Przy drodze od Ogniska',
      Studnia: 'Miejsce: Przy murze, między Tartakiem a Kowadłem',
      Kwietnik: 'Miejsce: Przy murze, tuż przy drodze',
      'Strach na wróble': 'Miejsce: Na lewo od Stołu rozbiórki',
      Ul: 'Miejsce: Na lewo od Stołu rozbiórki',
      'Kryształ Systemu': 'Miejsce: Przy murze, między Tartakiem a Kowadłem',
      Światowid: 'Miejsce: Przy murze, między Kowadłem a Kamieniołomem',
    });
    // The places by the north wall stand above every band, so the
    // Warownia's board has them in the same place (the author, 13.12.2026).
    state.character = { ...state.character, camp: { cornerstone: { fortress: { stands: true } } } };
    assert.deepEqual(spots(), camp);
    // The camp's own look keeps the camp's names, on any board.
    state.character = { ...state.character, campStyle: null };
    assert.equal(spots().Studnia, 'Miejsce: Przy ścieżce do Kopalni');
  });

  test('in the camp of the future a decoration on sale says what it is in that look', () => {
    const descriptions = () =>
      Object.fromEntries(
        rowsOf(campDecorationsPart()).map((row) => [
          row.find((node) => node.classList.contains('camp-decor-name'))[0].textContent,
          row.find((node) => node.classList.contains('camp-decor-from'))[0]?.textContent,
        ]),
      );
    state.character = { id: 1, name: 'Próbna', systemPoints: 0, campStyle: 'future', campDecorations: [] };
    const future = descriptions();
    assert.equal(future.Ul, 'Biała kapsuła na nóżkach, z okienkami pełnymi miodu. Wokół niej latają pszczoły.');
    assert.equal(future.Studnia, 'Okrągły stalowy basen ze świecącą wodą, pod szklanym daszkiem, z pompą zamiast korby.');
    state.character = { ...state.character, campStyle: null };
    assert.equal(descriptions().Ul, 'Słomiany ul na drewnianej podstawie, przy płocie.');
  });

  test('a chip shows its category; "Kup" asks first, then buys', async () => {
    state.character = { id: 1, name: 'Próbna', systemPoints: 150, campDecorations: [] };
    const part = campDecorationsPart();
    chipsOf(part)
      .find((chip) => textOf(chip).startsWith('Magiczne'))
      .click();
    assert.deepEqual(
      rowsOf(part).map((row) => row.find((node) => node.classList.contains('camp-decor-name'))[0].textContent),
      ['Kryształ Systemu', 'Światowid'],
    );
    assert.equal(chipsOf(part).find((chip) => chip.getAttribute('aria-pressed') === 'true').textContent.startsWith('Magiczne'), true);
    // Without the winter decorations, no winter chip.
    assert.equal(chipsOf(part).some((chip) => textOf(chip).startsWith('Zimowe')), false);
    buttonNamed(rowsOf(part)[0], 'Kup').click();
    await settled();
    assert.equal(dialog.open, true);
    assert.equal(dialog.find((node) => node.classList.contains('sheet-title'))[0].textContent, 'Kupić ozdobę?');
    assert.equal(
      dialog.find((node) => node.classList.contains('sheet-text'))[0].textContent,
      'Kryształ Systemu za 100 Punktów Systemu. Ozdoba zostanie w Obozie tej postaci na zawsze i od razu stanie na swoim miejscu.',
    );
    assert.deepEqual(page.sent, []);
    buttonNamed(dialog, 'Kup').click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/camp/decorations/buy', body: { id: 'decor-crystal' } }]);
    assert.equal(page.toastBox.textContent, 'Kupiono: Kryształ Systemu. Już stoi w Twoim Obozie.');
    // Back to them all.
    chipsOf(part)[0].click();
    assert.equal(rowsOf(part).length, 7);
  });

  // Where CAMP_BOARD is on (camp-board.js; the author's 3713).
  test("with the camp's new board they are drawn as it draws them, each in a place of its own, and the looks are pieces of it", () => {
    const { board } = JSON.parse(readFileSync(new URL('../data/camp.json', import.meta.url), 'utf8'));
    const sold = state.content.cosmetics;
    Object.assign(state.content, { campBoard: board, cosmetics: { items: cosmetics.items } });
    try {
      const seen = (character) => {
        state.character = { id: 1, name: 'Próbna', systemPoints: 0, campDecorations: [decoration('snopek', 19, true)], cosmetics: { owned: [], campStyle: null }, ...character };
        const part = campDecorationsPart();
        const rows = rowsOf(part);
        buttonNamed(part, 'Wygląd Obozu').click();
        const styles = part.find((node) => node.classList.contains('camp-style-art')).map((node) => node.getAttribute('src'));
        buttonNamed(part, 'Ozdoby').click();
        return [part.find((node) => node.classList.contains('fold-part-line'))[0].textContent, look(rows[0]).slice(0, 3), look(rows[2]).slice(0, 3), styles];
      };
      const styles = ['/art/camp-board/style-plain.png', '/art/camp-board/style-future.png', '/art/camp-board/style-old.png'];
      assert.deepEqual(seen({}), [board.line, ['/art/camp-board/snopek.png', 'Snopek', 'Miejsce: Przy Ognisku'], ['/art/camp-board/decor-well.png', 'Studnia', `Miejsce: ${board.places['decor-well']}`], styles]);
      assert.equal(seen({ winterLook: true })[1][0], '/art/camp-board/snopek-snow.png');
      // The camp of the future has no other places on it.
      assert.deepEqual(seen({ campStyle: 'future', winterLook: true })[2], ['/art/camp-board/future-decor-well.png', 'Studnia', `Miejsce: ${board.places['decor-well']}`]);
      // „Stary Obóz” (old-boards.js) has the pictures and the places of the old board,
      // and one decoration in a place; the looks of the camp stay what they are.
      assert.deepEqual(seen({ campStyle: 'old' }), [
        winter.texts.decorLine,
        ['/art/winter/snopek.png', 'Snopek', 'Miejsce: Przy Ognisku'],
        ['/art/camp-decor/decor-well.png', 'Studnia', 'Miejsce: Przy ścieżce do Kopalni'],
        styles,
      ]);
      // „Stary obóz przyszłości” those of the old camp of the future.
      const [line, ...rows] = seen({ campStyle: 'old-future' });
      assert.deepEqual([line, rows[1]], [winter.texts.decorLine, ['/art/camp-decor-future/decor-well.png', 'Studnia', `Miejsce: ${winter.decorationSpotsByLook.future?.east ?? winter.decorationSpots.east}`]]);
      // It is among the looks only with both it comes with.
      const both = { owned: ['camp-style-future', 'camp-style-old', 'camp-style-old-future'], campStyle: null };
      assert.deepEqual(seen({ cosmetics: both }).at(-1), [...styles, '/art/camp-board/style-old-future.png']);
    } finally {
      delete state.content.campBoard;
      state.content.cosmetics = sold;
    }
  });

  test("„Wygląd Obozu”: the camp's own look first; a look not owned bought and worn, one owned on „Włącz”", async () => {
    state.character = { id: 1, name: 'Próbna', systemPoints: 2500, campDecorations: [], cosmetics: { owned: [], campStyle: null } };
    const part = campDecorationsPart();
    buttonNamed(part, 'Wygląd Obozu').click();
    const cards = part.find((node) => node.classList.contains('camp-style'));
    const card = (one) => [
      one.find((node) => node.tagName === 'IMG')[0].getAttribute('src'),
      textOf(one.find((node) => node.classList.contains('camp-style-name'))[0]),
      one.find((node) => node.tagName === 'BUTTON')[0]?.textContent ?? null,
      one.classList.contains('camp-style--worn'),
    ];
    assert.deepEqual(cards.map(card), [
      ['/art/camp-styles/plain.png', 'Zwykły W użyciu', null, true],
      ['/art/camp-styles/future.png', 'Obóz przyszłości', 'Kup', false],
    ]);
    buttonNamed(cards[1], 'Kup').click();
    await settled();
    assert.equal(dialog.find((node) => node.classList.contains('sheet-title'))[0].textContent, 'Kupić wygląd Obozu?');
    buttonNamed(dialog, 'Kup').click();
    await settled();
    assert.deepEqual(page.sent, [
      { method: 'POST', path: '/api/cosmetics/buy', body: { id: 'camp-style-future', price: 2000 } },
      { method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id: 'camp-style-future' } },
    ]);
    assert.equal(page.toastBox.textContent, 'Kupiono: Obóz przyszłości. Twój Obóz już tak wygląda.');
    // Worn, the camp's own look comes back on „Włącz”.
    state.character = { ...state.character, cosmetics: { owned: ['camp-style-future'], campStyle: 'camp-style-future' } };
    const again = campDecorationsPart();
    assert.deepEqual(again.find((node) => node.classList.contains('camp-style')).map(card), [
      ['/art/camp-styles/plain.png', 'Zwykły', 'Włącz', false],
      ['/art/camp-styles/future.png', 'Obóz przyszłości W użyciu', null, true],
    ]);
    page.sent.length = 0;
    buttonNamed(again, 'Włącz').click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id: null } }]);
    // Owned and taken off, it goes back on with its own „Włącz”.
    state.character = { ...state.character, cosmetics: { owned: ['camp-style-future'], campStyle: null } };
    const owned = campDecorationsPart();
    const ownedCards = owned.find((node) => node.classList.contains('camp-style'));
    assert.deepEqual(ownedCards.map(card), [
      ['/art/camp-styles/plain.png', 'Zwykły W użyciu', null, true],
      ['/art/camp-styles/future.png', 'Obóz przyszłości', 'Włącz', false],
    ]);
    page.sent.length = 0;
    buttonNamed(ownedCards[1], 'Włącz').click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/cosmetics/wear', body: { kind: 'campStyle', id: 'camp-style-future' } }]);
    // Back to the decorations, for the tests after.
    buttonNamed(again, 'Ozdoby').click();
  });
});

describe("the camp board's touches", () => {
  let campTouches;
  before(async () => {
    await page.ready;
    ({ campTouches } = await import('../src/client/camp-art.js'));
  });
  const count = (markup, pattern) => (markup.match(pattern) ?? []).length;
  const podlaznniczka = { spot: 'fire-string', art: 'podlaznniczka' };
  const snopek = { spot: 'fire-side', art: 'snopek' };

  test('the decorations kept on stand all year; the podłaźniczka on her string between two poles, without lights', () => {
    const both = campTouches(false, [podlaznniczka, snopek]);
    assert.equal(count(both.things, /<image /g), 2);
    assert.equal(count(both.things, /stroke-linecap="round"/g), 2);
    assert.equal(both.lights, '');
    // The snopek alone needs no string.
    const alone = campTouches(false, [snopek]);
    assert.equal(count(alone.things, /<image /g), 1);
    assert.equal(count(alone.things, /<path /g), 0);
    assert.deepEqual(campTouches(false, []), { things: '', lights: '' });
  });

  test('the winter look hangs its lights on the string, with or without the decorations', () => {
    const bare = campTouches(false, [], true);
    assert.equal(count(bare.things, /<path /g), 3);
    assert.equal(count(bare.lights, /class="camp-light /g), 11);
    assert.equal(count(campTouches(false, [podlaznniczka, snopek], true).things, /<image /g), 2);
  });

  test('the lanterns on both sides of the road, the right one turned to it, glowing; the place right of the road moves on the Warownia', () => {
    const lanterns = campTouches(false, [{ spot: 'road', art: 'decor-lantern' }]);
    assert.equal(count(lanterns.things, /<image /g), 2);
    assert.equal(count(lanterns.things, /matrix\(-1 0 0 1 /g), 1);
    assert.equal(count(lanterns.lights, /class="camp-decor-glow"/g), 2);
    const right = (tall) => campTouches(tall, [{ spot: 'right', art: 'decor-idol' }]).things.match(/x="([\d.]+)" y="([\d.]+)"/).slice(1).map(Number);
    // A quarter bigger, from its top down: its top stays where it stood.
    assert.deepEqual(right(false), [270, 382]);
    assert.deepEqual(right(true), [270, 476]);
    assert.deepEqual(right('fortress'), [187, 384]);
    // The Chata's band moves the one down; in the Warownia the Chata stands where the
    // other was, so it has a place across the road, in the row below.
    assert.deepEqual([right('home'), right('fortress-home')], [[270, 585], [140, 481]]);
  });
});
