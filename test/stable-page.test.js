// The Stajnia's screen, on just enough of a page (helpers/narrator-page.js,
// helpers/drawn-page.js): the mounts as tiles with their cards, and the choice
// of the last horse, once and for good, in a scene with the koniuszy
// (src/client/stable.js, src/client/stable-choice.js; the author, 29.12.2026:
// „Jeden wybór, można do tego zrobić jakąś scenkę ze Stajennym”, „Niech gra tez
// ostrzega przed wyborem, że to ostateczny wybór”, „Wszechstronny powinien być
// w środku”). The Stajnia is as the server tells it (stableView), and the
// shares and prices come from the data into every sentence.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';

import { content } from '../src/server/content.js';
import { stableView } from '../src/server/stable.js';
import { drawnPage } from './helpers/drawn-page.js';
import { narratorPage, settled } from './helpers/narrator-page.js';
import { rulesOf } from './helpers/rules-window.js';

const page = narratorPage();
const { stable, residents } = content().settlement;
const groom = residents.find((one) => one.id === stable.resident);
const steed = stable.mounts.at(-1);
const [war, all, pack] = stable.kinds;
const { choice } = stable;
const percent = (share) => `${String(Math.round(share * 1000) / 10).replace('.', ',')}%`;
const gold = (count) => String(count).replace(/\B(?=(\d{3})+$)/g, ' ');

let drawn;
let nodes;
let dialog;
let state;
let stableCard;
let told;
let answers;
before(async () => {
  await page.ready;
  drawn = drawnPage();
  nodes = globalThis.Node.prototype;
  Object.defineProperty(nodes, 'offsetHeight', { configurable: true, get: () => 0 });
  ({ state } = page);
  state.content = { ...state.content, resources: [], rarities: [], how: { stable: stable.how } };
  dialog = globalThis.document.createElement('dialog');
  page.places.set('#sheet', [dialog]);
  ({ stableCard } = await import('../src/client/stable.js'));
  globalThis.fetch = async (path, options = {}) => {
    page.sent.push({ method: options.method ?? 'GET', path: String(path), body: options.body ? JSON.parse(options.body) : null });
    return new Response(JSON.stringify({ settlement: { stable: 'as it is now' }, character: { ...state.character } }), { status: 200 });
  };
});
after(() => {
  delete nodes.offsetHeight;
});
beforeEach(() => {
  page.sent.length = 0;
  page.toastBox.textContent = '';
  dialog.replaceChildren();
  dialog.open = false;
  answers = [];
});

// The Stajnia of a character of `level` with `gold` and the mount of `stage`.
function open({ level = war.level, gold: has = war.gold, stage = 3 } = {}) {
  state.character = { id: 1, name: 'Próbna', level, classLevel: 60, gold: has, features: [], activity: null, bag: [], equipment: {} };
  const view = stableView({ prefs: '{}', level, class_level: 60 }, { mount: stage, relations: {} });
  told = stableCard(view, groom, (answer) => answers.push(answer));
  return view;
}
const under = (node, name) => node.find((one) => one.classList.contains(name));
const plain = (text) => text.replace(/[\s\u00a0\u202f]+/g, ' ').trim();
const tiles = () => under(told, 'stable-tile');
const tile = (id) => tiles().find((one) => one.getAttribute('data-mount') === id);
const words = () => plain(under(dialog, 'horse-words')[0].textContent);
const horses = () => under(dialog, 'horse-stand');
const press = (text) => dialog.find((node) => node.tagName === 'BUTTON' && plain(node.textContent) === text)[0].click();
const posts = () => page.sent.filter((one) => one.method === 'POST').map(({ path, body }) => [path, body]);

describe('the mounts as tiles', () => {
  test('the three travel horses, then the place of the last one, which says that one chooses but once', () => {
    open({ stage: 1 });
    assert.deepEqual(tiles().map((one) => one.getAttribute('data-mount')), ['pony', 'horse', 'steed', 'last']);
    assert.deepEqual(tiles().map((one) => plain(one.textContent)), [
      'KucWyprawy krótsze o 5%Twój',
      'Koń wierzchowyWyprawy krótsze o 11%30 000',
      'RumakWyprawy krótsze o 16%180 000',
      `${choice.name}${choice.about}Zobacz konie`,
    ]);
    assert.match(choice.about, /raz na zawsze/);
    // The narrator points at the first.
    assert.equal(told.find((node) => node.getAttribute('data-guide') === 'stable-mounts').length, 1);
    // Below its level the last place opens nothing and says from which it does.
    open({ level: war.level - 1 });
    assert.deepEqual([tile('last').tagName, plain(tile('last').textContent)], ['DIV', `${choice.name}${choice.about}Od ${war.level}. poziomu postaci`]);
    // The game of before tells of no kinds: the three as they were.
    told = stableCard({ ...open(), kinds: undefined, choice: undefined }, groom, () => {});
    assert.equal(tiles().length, 3);
  });

  test('a tap opens the mount’s card with what it gives, its price and the purchase, or what is missing', async () => {
    open({ stage: 1, gold: 200000 });
    tile('steed').click();
    const text = plain(dialog.textContent);
    for (const said of ['Rumak', steed.description, 'Wyprawy krótsze o 16%', 'Godzinna wyprawa trwa z nim 50 min 24 s.', `Cena: 180 000 zł, z Twoim wierzchowcem w rozliczeniu. Od ${steed.level}. poziomu postaci.`]) assert.ok(text.includes(said), said);
    press('Kup za 180 000 zł');
    await settled();
    assert.deepEqual(posts(), [['/api/settlement/stable', { stage: 3 }]]);
    assert.deepEqual([answers.length, dialog.open], [1, false]);
    assert.equal(plain(page.toastBox.textContent), 'Nowy wierzchowiec: Rumak. Wyprawy są krótsze o 16%.');
    for (const [character, last] of [
      [{ stage: 1, gold: 150000 }, 'Brakuje Ci 30 000 zł'],
      [{ stage: 1, gold: 0 }, 'Brakuje Ci 180 000 zł'],
    ]) {
      open(character);
      tile('steed').click();
      assert.ok(plain(dialog.textContent).endsWith(last), last);
    }
    open({ stage: 2 });
    tile('pony').click();
    assert.ok(plain(dialog.textContent).endsWith('Masz już lepszego.'));
  });

  test('a mount above the character’s level is grey under a padlock, says from which level it is sold, and takes no tap', () => {
    // Every one of them (the author, 29.12.2026: „To samo cała reszta”), the last place too.
    const stands = (level, stage) => {
      open({ level, stage });
      return tiles().map((one) => [one.tagName, one.classList.contains('stable-tile--locked'), under(one, 'stable-tile-lock').length, plain(under(one, 'stable-tile-foot')[0].textContent)]);
    };
    const [first, second] = stableView({ prefs: '{}', level: war.level, class_level: 60 }, { mount: 0, relations: {} }).mounts;
    const locked = (level) => ['DIV', true, 1, `Od ${level}. poziomu postaci`];
    assert.deepEqual(stands(first.level - 1, 0), [locked(first.level), locked(second.level), locked(steed.level), locked(war.level)]);
    assert.deepEqual(stands(second.level, 1), [['BUTTON', false, 0, 'Twój'], ['BUTTON', false, 0, '30 000'], locked(steed.level), locked(war.level)]);
    // One the character has already stays its own, whatever the level it is sold from now.
    assert.deepEqual(stands(first.level - 1, 3).slice(0, 3), [['BUTTON', false, 0, 'Masz już lepszego'], ['BUTTON', false, 0, 'Masz już lepszego'], ['BUTTON', false, 0, 'Twój']]);
  });

  test('after the choice the last place shows the horse chosen, with all it gives, and offers no other', () => {
    open({ stage: 5 });
    assert.deepEqual(tiles().map((one) => one.getAttribute('data-mount')), ['pony', 'horse', 'steed', 'all']);
    assert.equal(plain(tile('all').textContent), `${all.name}Wyprawy krótsze o 15%+${percent(all.damage)} obrażeń, −${percent(all.taken)} otrzymywanychPrace krótsze o ${percent(all.work)}Twój`);
    assert.equal(plain(tile('steed').textContent), 'RumakWyprawy krótsze o 15%Masz już lepszego');
    tile('all').click();
    const text = plain(dialog.textContent);
    for (const said of [all.line, `Na eksploracji zadajesz o ${percent(all.damage)} więcej obrażeń i otrzymujesz o ${percent(all.taken)} mniej.`, `Prace w Profesjach, Twoje i Awatarów, krótsze o ${percent(all.work)}.`, 'Twój koń, wybrany raz na zawsze.']) assert.ok(text.includes(said), said);
    assert.equal(dialog.find((node) => node.tagName === 'BUTTON').length, 1, 'only the cross');
  });

  test('„Jak to działa?” tells of all three in the same order, with the shares of the data', () => {
    open();
    const rules = rulesOf(page, told);
    const at = [
      `skraca wyprawy z wierzchowcem o dodatkowy ${percent(stable.relationShorter)}.`,
      `Od ${war.level}. poziomu postaci wybierasz jednego z trzech najlepszych koni i już go nie zmienisz.`,
      `zadajesz o ${percent(war.damage)} więcej obrażeń i otrzymujesz o ${percent(war.taken)} mniej.`,
      `zadajesz o ${percent(all.damage)} więcej obrażeń i otrzymujesz o ${percent(all.taken)} mniej. Prace w Profesjach są krótsze o ${percent(all.work)}.`,
      `Prace w Profesjach, Twoje i Awatarów, są krótsze o ${percent(pack.work)}.`,
    ].map((said) => rules.findIndex((rule) => rule.includes(said)));
    assert.ok(at.every((place, index) => place >= 0 && (index === 0 || place > at[index - 1])), `${at}: ${rules}`);
  });
});

describe('the choice of the last horse', () => {
  const PRICE = gold(war.gold - steed.gold);
  const fights = ({ damage, taken }) => (damage ? `Na eksploracji zadajesz o ${percent(damage)} więcej obrażeń i otrzymujesz o ${percent(taken)} mniej.` : '');
  const works = ({ work }) => (work ? `Prace w Profesjach, Twoje i Awatarów, krótsze o ${percent(work)}.` : '');

  test('the three stand in the stable, the all-round one in the middle, and the koniuszy warns before any is tapped', () => {
    open();
    tile('last').click();
    assert.ok(dialog.open);
    assert.deepEqual(horses().map((one) => [one.getAttribute('aria-label'), one.getAttribute('aria-pressed')]), [[war.name, 'false'], [all.name, 'false'], [pack.name, 'false']]);
    assert.ok(words().includes(choice.opening.replace('[mogła|mógł]', 'mógł')), words());
    assert.match(choice.opening, /nie przyjmuję zwrotów/);
    assert.deepEqual(posts(), []);
  });

  test('each says what it gives and costs, warns again by the button, and what is missing when there is too little gold', () => {
    open();
    tile('last').click();
    stable.kinds.forEach((kind, index) => {
      horses()[index].click();
      assert.deepEqual(horses().map((one) => one.getAttribute('aria-pressed')), stable.kinds.map((one) => String(one === kind)));
      assert.equal(
        words(),
        `${kind.name}${groom.name}, ${groom.title}„${kind.line}”Wyprawy krótsze o 16%${fights(kind)}${works(kind)}Cena: ${PRICE} zł, z Twoim wierzchowcem w rozliczeniu.Wybierasz raz na zawsze. Dwóch pozostałych już nie kupisz.Wybieram tego konia`,
      );
    });
    open({ gold: 50000 });
    tile('last').click();
    horses()[2].click();
    assert.ok(words().endsWith(`Brakuje Ci ${gold(pack.gold - steed.gold - 50000)} zł`), words());
    assert.equal(under(dialog, 'horse-take')[0].getAttribute('disabled'), '');
    assert.deepEqual(posts(), []);
  });

  test('the game asks once more and says it plainest; nothing is paid before the answer, and one may go back', async () => {
    open();
    tile('last').click();
    horses()[0].click();
    press('Wybieram tego konia');
    assert.equal(
      words(),
      `To ostateczny wybór${war.name} zostanie z Tobą na zawsze. Nigdy już nie kupisz ${all.genitive} ani ${pack.genitive} i nic tego później nie zmieni.Cena: ${PRICE} zł, z Twoim wierzchowcem w rozliczeniu.Jeszcze się zastanowięWybieram na zawsze`,
    );
    // The horses take no taps under the question.
    assert.equal(under(dialog, 'horse-stable')[0].inert, true);
    press('Jeszcze się zastanowię');
    assert.ok(words().startsWith(war.name) && words().endsWith('Wybieram tego konia'));
    assert.deepEqual([under(dialog, 'horse-stable')[0].inert, posts()], [false, []]);
    // Another horse, and its answer.
    horses()[2].click();
    press('Wybieram tego konia');
    assert.ok(words().includes(`Nigdy już nie kupisz ${war.genitive} ani ${all.genitive}`));
    press('Wybieram na zawsze');
    await settled();
    assert.deepEqual(posts(), [['/api/settlement/stable', { stage: 6 }]]);
    assert.equal(answers.length, 1);
    assert.equal(words(), `${pack.name} jest TwójKoniuszy podaje Ci wodze.${groom.name}, ${groom.title}„${choice.closing}”Działa od następnej eksploracji i od następnej pracy w Profesjach.W drogę`);
    // It stands there alone.
    assert.deepEqual(horses().map((one) => one.classList.contains('is-gone')), [true, true, false]);
    press('W drogę');
    assert.equal(dialog.open, false);
  });

  test('the one for the fights works from the next exploration, and without a mount none goes in part-exchange', async () => {
    open({ stage: 0 });
    tile('last').click();
    horses()[0].click();
    press('Wybieram tego konia');
    assert.ok(words().includes(`Cena: ${gold(war.gold)} złJeszcze`), words());
    press('Wybieram na zawsze');
    await settled();
    assert.ok(words().includes('Działa od następnej eksploracji.W drogę'), words());
  });
});

describe('the drawing of the stable', () => {
  const size = (path) => {
    const png = readFileSync(new URL(`../src/client/art/${path}.png`, import.meta.url));
    return [png.readUInt32BE(16), png.readUInt32BE(20)];
  };

  test('the horses stand in the columns in sight, the left one the nearest, each free but for a third of its width at the most', async () => {
    const { standsAt } = await import('../src/client/stable-choice.js');
    assert.deepEqual(size('places/stable-choice'), [400, 240]);
    const widths = stable.kinds.map(({ id }) => size(`mounts/${id}`)[0]);
    assert.deepEqual([standsAt(400), standsAt(360), standsAt(320)], [[4, 138, 263], [24, 136, 243], [42, 135, 225]]);
    for (let across = 320; across <= 400; across += 2) {
      const at = standsAt(across);
      const left = (400 - across) / 2;
      assert.ok(at[0] >= left && at[2] + widths[2] <= 400 - left, `${across}: ${at}`);
      for (const index of [0, 1]) assert.ok(at[index] + widths[index] - at[index + 1] <= widths[index] / 3, `${across}: ${at}`);
    }
  });

  test('on the tiles a pixel of a horse is a whole number of the screen’s where that comes near one of the page’s, and else just one of them', async () => {
    const { mountPixel } = await import('../src/client/stable.js');
    const told = (ratio, size) => { const { times, px, soft = false } = mountPixel(size, ratio); return [times, Math.round(px * 1000) / 1000, soft]; };
    assert.deepEqual([1, 2, 2.625, 2.8125, 3, 4].map((ratio) => told(ratio, 1)), [[1, 1, false], [2, 1, false], [3, 1.143, false], [3, 1.067, false], [3, 1, false], [4, 1, false]]);
    // A computer set to 125 or 150%.
    assert.deepEqual([told(1.25, 1), told(1.5, 1), told(1.25, 2), told(1.5, 2)], [[2, 1, true], [2, 1, true], [3, 2, true], [3, 2, false]]);
  });

  test('as large as lets the three stand in the window, on every screen', async () => {
    const { stablePixel } = await import('../src/client/stable-choice.js');
    // The screen’s pixels across: phones of 320, 360, 375, 384, 390, 412, 414 and 430 px, and a computer’s window of 800.
    const across = { 640: 2, 1080: 3, 750: 2, 1170: 3, 1442: 4, 828: 2, 1290: 3, 800: 2, 1600: 4 };
    for (const [own, times] of Object.entries(across)) assert.equal(stablePixel(Number(own)), times, own);
    for (let own = 320; own < 2000; own += 1) assert.ok(own / stablePixel(own) >= 320, `${own}`);
  });
});
