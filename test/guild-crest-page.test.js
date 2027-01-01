// The guilds' crests on the page (src/client/crest.js, crest-window.js; 3460,
// 3461), on just enough of a page (helpers/narrator-page.js): which piece of the
// sheets a crest shows and how large a pixel of it is; the crest beside a tag;
// the window that chooses one, for the leader and the deputies, and its new crest
// in every place at once; the Ramka Sztandaru with the banner of its wearer's
// guild and the glint on its sign; and the map of the Podbój, each territory held
// under the crest of the guild that holds it.

import assert from 'node:assert/strict';
import { before, describe, test } from 'node:test';

import { publicContent } from '../src/server/content.js';
import { readFeatures } from '../src/server/features.js';
import { content } from './helpers/content.js';
import { narratorPage, settled } from './helpers/narrator-page.js';

const page = narratorPage();
const { signs, colours, default: unchosen, texts } = content.guilds.crest;
const place = (element) => ['--sign', '--colour', '--dark'].map((name) => Number(element.style.getPropertyValue(name)));
const at = (sign, colour) => [signs.findIndex((one) => one.id === sign), colours.findIndex((one) => one.id === colour)];
const byClass = (node, name) => node.find((one) => one.classList.contains(name));

describe("a guild's crest on the page", () => {
  let state;
  let crest;
  let courtCrest;
  let ui;
  let cosmetics;
  let sheet;
  before(async () => {
    await page.ready;
    ({ state } = page);
    state.content = { ...state.content, guildCrest: { default: unchosen, signs, colours, texts }, cosmetics: { items: content.cosmetics } };
    state.character = { id: 1, name: 'Ala', level: 60, guildTag: 'DĄB', classId: 'archer', appearance: 'female', skin: 'fair', cosmetics: {} };
    sheet = new globalThis.Node('dialog');
    page.places.set('#sheet', [sheet]);
    globalThis.HTMLElement ??= globalThis.Node;
    globalThis.SVGElement ??= class {};
    globalThis.fetch = async (path, options) => {
      const body = JSON.parse(options.body);
      page.sent.push({ method: options.method, path, body });
      return new Response(JSON.stringify({ crest: `${body.sign}-${body.colour}`, text: texts.saved }), { status: 200 });
    };
    crest = await import('../src/client/crest.js');
    ({ courtCrest } = await import('../src/client/crest-window.js'));
    ui = await import('../src/client/ui.js');
    cosmetics = await import('../src/client/cosmetics.js');
  });

  test('its sign and colour by their places in the lists, a dark sign from its own row; the default without one, or with one the page does not know', () => {
    assert.deepEqual(place(crest.crestMark('oak-green')), [...at('oak', 'green'), 0]);
    assert.deepEqual(place(crest.crestMark('tower-amber')), [...at('tower', 'amber'), 1]);
    assert.deepEqual(place(crest.crestMark('tower-silver', { look: 'big' })), [...at('tower', 'silver'), 2]);
    for (const none of [null, undefined, '', 'cat-green', 'oak-pink', 'oak', 'oak-green-red'.slice(0, 4)]) assert.deepEqual(place(crest.crestMark(none)), [...at('deer', 'blue'), 0], String(none));
    assert.equal(crest.shownCrest('cat-green'), 'deer-blue');
    assert.ok(crest.crestMark('oak-green', { look: 'big' }).classList.contains('crest--big'));
  });

  test("each pixel of a drawing takes whole pixels of the screen, those closest to its size", () => {
    const { style } = document.documentElement;
    for (const [ratio, whole] of [[1, 1], [2, 2], [3, 3], [2.625, 3], [1.5, 2], [1.25, 1], [0.8, 1]]) {
      window.devicePixelRatio = ratio;
      crest.crestMark('oak-green');
      const size = Number.parseFloat(style.getPropertyValue('--crest-px'));
      assert.ok(Math.abs(size * ratio - whole) < 0.001 && size * ratio > whole, `${ratio}: ${size}`);
    }
    delete window.devicePixelRatio;
    assert.deepEqual([style.getPropertyValue('--crest-signs'), style.getPropertyValue('--crest-colours')], [String(signs.length), String(colours.length)]);
  });

  test('beside a tag, together with it; nothing outside a guild', () => {
    assert.equal(ui.tagAndCrest(null, null), null);
    const mark = ui.tagAndCrest('ŻMG', 'zmij-red');
    assert.equal(mark.textContent, '[ŻMG]');
    assert.deepEqual(place(byClass(mark, 'crest')[0]), [...at('zmij', 'red'), 0]);
    // A guild that has not chosen: the stag, as everyone had.
    assert.deepEqual(place(byClass(ui.tagAndCrest('ŻMG'), 'crest')[0]), [...at('deer', 'blue'), 0]);
  });

  test('over the gród: a pencil for its leader and deputies only', () => {
    const guild = { name: 'Dębowa Straż', tag: 'DĄB', crest: 'oak-green' };
    const plain = courtCrest({ ...guild, canCrest: false });
    assert.equal(plain.tagName, 'SPAN');
    assert.deepEqual(place(plain), [...at('oak', 'green'), 0]);
    const button = courtCrest({ ...guild, canCrest: true });
    assert.deepEqual([button.tagName, button.getAttribute('aria-label'), byClass(button, 'crest-pen').length], ['BUTTON', texts.change, 1]);
  });

  test('the window: a sign and a colour picked show at once, and "Zapisz" puts the crest up in every place of the page', async () => {
    const button = courtCrest({ name: 'Dębowa Straż', tag: 'DĄB', canCrest: true });
    const [own, other] = [ui.tagAndCrest('DĄB'), ui.tagAndCrest('ŻMG', 'zmij-red')].map((mark) => byClass(mark, 'crest')[0]);
    page.places.set('.crest[data-guild]', [byClass(button, 'crest')[0], own, other]);
    button.click();
    assert.equal(sheet.open, true);
    const labels = () => byClass(sheet, 'crest-label').map((label) => label.textContent);
    const pressed = () => sheet.find((one) => one.getAttribute('aria-pressed') === 'true').map((tile) => tile.getAttribute('aria-label'));
    const views = () => byClass(sheet, 'crest-view')[0].find((one) => one.classList.contains('crest')).map(place);
    assert.deepEqual([labels(), pressed()], [['Znak: jeleń', 'Płótno: błękit'], ['jeleń', 'błękit']]);
    assert.equal(byClass(sheet, 'crest-tile').length, signs.length + colours.length);
    const pick = (name) => byClass(sheet, 'crest-tile').find((tile) => tile.getAttribute('aria-label') === name).click();
    pick('wilk');
    pick('srebro');
    assert.deepEqual([labels(), pressed()], [['Znak: wilk', 'Płótno: srebro'], ['wilk', 'srebro']]);
    assert.deepEqual(views(), [[...at('wolf', 'silver'), 2], [...at('wolf', 'silver'), 2]]);
    // Every sign on the cloth picked, dark on the silver one.
    assert.ok(byClass(sheet, 'crest--sign').every((sign, index) => String(place(sign)) === String([index, at('wolf', 'silver')[1], 2])));
    page.sent.length = 0;
    sheet.find((one) => one.tagName === 'BUTTON' && one.textContent === texts.save)[0].click();
    await settled();
    assert.deepEqual(page.sent, [{ method: 'POST', path: '/api/guild/crest', body: { sign: 'wolf', colour: 'silver' } }]);
    assert.deepEqual([sheet.open, page.toastBox.textContent, state.character.guildCrest], [false, texts.saved, 'wolf-silver']);
    // The guild's crests on the page are the new one, another guild's is its own.
    assert.deepEqual([place(byClass(button, 'crest')[0]), place(own), place(other)], [[...at('wolf', 'silver'), 2], [...at('wolf', 'silver'), 2], [...at('zmij', 'red'), 0]]);
    // Opened again, it starts from the new one.
    button.click();
    assert.deepEqual(pressed(), ['wilk', 'srebro']);
  });

  describe('the Ramka Sztandaru', () => {
    const SRC = '/art/cosmetics/frame-guild-banner.png?180x240';
    const frameOf = (crestId) => cosmetics.portraitLayers({ classId: 'archer', appearance: 'female', skin: 'fair', evolution: null, outfit: null, crest: crestId }, { frame: 'frame-guild-banner' }).find((layer) => layer.classList.contains('portrait-frame'));
    const art = (layer) => byClass(layer, 'portrait-frame-art')[0];
    const glints = (layer) => byClass(layer, 'portrait-frame-glint').map((glint) => [glint.style.left, glint.style.top].map(Number.parseFloat));
    const percent = ([x, y]) => [((x + 0.5) / 180) * 100, ((y + 0.5) / 240) * 100];

    test("its own picture outside a guild and with the crest nobody chose; the glint on the stag", () => {
      for (const none of [null, unchosen]) {
        const layer = frameOf(none);
        assert.equal(art(layer).src, SRC);
        assert.deepEqual(glints(layer).at(-1), percent(signs[0].glint));
      }
    });

    test("with a crest, the cloth and the sign of the guild over the frame's own, and the glint on that sign", async () => {
      const drawn = [];
      globalThis.Image = class {
        naturalWidth = 180;
        naturalHeight = 240;
        async decode() {}
      };
      const { createElement } = document;
      const { createObjectURL } = URL;
      document.createElement = (tag) =>
        tag === 'canvas' ? { getContext: () => ({ drawImage: (image, ...numbers) => drawn.push([image.src.split('/').pop().replace(`?${signs.length}x${colours.length}`, ''), ...numbers]) }), toBlob: (done) => done('blob') } : createElement(tag);
      URL.createObjectURL = (blob) => `made:${blob}`;
      try {
        const layer = frameOf('moon-amber');
        await settled();
        assert.equal(art(layer).src, 'made:blob');
        const [sign, colour] = at('moon', 'amber');
        assert.deepEqual(drawn, [
          ['frame-guild-banner.png?180x240', 0, 0],
          ['cloths.png', colour * 84 + 10, 2, 64, 41, 58, 5, 64, 41],
          ['signs.png', sign * 84 + 10, 45 + 2, 64, 41, 58, 5, 64, 41],
        ]);
        assert.deepEqual(glints(layer).at(-1), percent(signs[sign].glint));
        // The band of light keeps to the frame's own shape, which the banner does not change.
        assert.equal(byClass(layer, 'portrait-frame-light')[0].style.maskImage, `url("${SRC}")`);
        // Made once for each crest.
        await frameOf('moon-amber');
        await settled();
        assert.equal(drawn.length, 3);
      } finally {
        document.createElement = createElement;
        URL.createObjectURL = createObjectURL;
        delete globalThis.Image;
      }
    });

    test('where the browser cannot draw it, the frame as it is', async () => {
      const layer = frameOf('bear-brown');
      await settled();
      assert.equal(art(layer).src, SRC);
    });
  });

  test('on the map of the Podbój a held territory has the crest of its guild, a free one its square, and the legend names only what is there', async () => {
    readFeatures({ GUILD_BOARD: 'on', CONQUEST: 'on', CONQUEST_BARS: 'on' });
    state.content = publicContent();
    readFeatures({});
    const { conquest } = state.content;
    const now = Date.now();
    const [mine, forge, lake] = ['mine', 'forge', 'lake'].map((id) => conquest.kinds.find((kind) => kind.id === id));
    const held = (kind, copy, holder) => ({ id: conquest.kinds.indexOf(kind) * 10 + copy, kind: kind.id, copy, name: `${kind.name} ${copy}`, holder, since: now - 7200000, endsAt: now + 7200000, shieldUntil: 0, bonusAt: now, surplus: false, defenders: [], assault: { leader: null, others: 0, hits: [], started: false } });
    const free = (kind, copy) => ({ id: conquest.kinds.indexOf(kind) * 10 + copy, kind: kind.id, copy, name: `${kind.name} ${copy}`, holder: null, defenders: [] });
    const loot = Object.fromEntries(conquest.kinds.map((kind) => [kind.id, { hourly: [] }]));
    const own = { id: 1, tag: 'DĄB', name: 'Dębowa Straż', crest: 'oak-green', own: true };
    const theirs = { id: 2, tag: 'ŻMG', name: 'Żmijowa Grań', crest: 'zmij-red', own: false };
    const { mountConquest } = await import('../src/client/guild-conquest.js');
    window.removeEventListener ??= () => {};
    const draw = async (guild, territories) => {
      globalThis.fetch = async () => new Response(JSON.stringify({ conquest: { guild, attacks: { left: 3, perDay: 3 }, takings: { left: 3, perDay: 3, kinds: [] }, chests: [], loot, territories } }), { status: 200 });
      const container = document.createElement('div');
      const mounted = mountConquest(container);
      await settled();
      await settled();
      const [drawn] = container.childNodes;
      // It would ask for the map every minute.
      mounted.unmount();
      return drawn;
    };
    const guild = { id: 1, tag: 'DĄB', name: 'Dębowa Straż', crest: 'oak-green', active: 9, qualifies: true, held: 1 };
    const first = await draw(guild, [held(mine, 1, own), held(mine, 2, theirs), free(mine, 3), free(forge, 1), held(lake, 1, { ...theirs, crest: undefined })]);
    const marks = (kind) => byClass(first, 'conquest-place').find((one) => one.getAttribute('data-kind') === kind.id).find((one) => one.classList.contains('conquest-pips'))[0].childNodes;
    assert.deepEqual(marks(mine).map((mark) => (mark.classList.contains('crest') ? place(mark) : mark.className)), [[...at('oak', 'green'), 0], [...at('zmij', 'red'), 0], 'conquest-pip conquest-pip--free']);
    // The guild's own is the one stamped as it takes a territory (guild-fx.js fxPlace).
    assert.deepEqual(marks(mine).map((mark) => mark.classList.contains('conquest-crest--ours')), [true, false, false]);
    assert.deepEqual(marks(forge).map((mark) => mark.className), ['conquest-pip conquest-pip--free']);
    assert.deepEqual(marks(lake).map(place), [[...at('deer', 'blue'), 0]]);
    const legend = (drawn) => byClass(drawn, 'conquest-legend-item').map((item) => [item.textContent, ...item.childNodes.filter((node) => typeof node !== 'string' && node.classList.contains('crest')).map(place)]);
    const words = conquest.texts.legend;
    assert.deepEqual(legend(first), [[words.free], [words.ours, [...at('oak', 'green'), 0]], [words.theirs, [...at('zmij', 'red'), 0]]]);
    // Outside a guild and with no territory taken: only the free ones.
    const second = await draw(null, [free(mine, 1), free(forge, 1), free(lake, 1)]);
    assert.deepEqual(legend(second), [[words.free]]);
  });
});
