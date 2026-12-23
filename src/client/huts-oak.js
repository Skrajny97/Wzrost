// Under the oak of the Teren Bractw (huts-view.js; brotherhood-oak.js in the
// engine): its sheet with the four guilds' boughs and what the two of them
// share, each privilege with what it changes, and the old feasts, prepared a
// week ahead and kept at the table under the oak.
//
// The oak is drawn in its own pixels (168 × 168): bare, with the leaves of
// each bough as many as the privileges taken on it, and a candle on the
// stone steps for each one shared.

import { hutsArt } from './art.js';
import { fill, h } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { call } from './state.js';
import { openSheet, toast } from './ui.js';

const SIZE = 168;
const COLOURS = { hunters: '#e0a04c', merchants: '#8fb2da', herbalists: '#a5bd6c', smiths: '#d9785a', joints: '#d8c48a' };
// Where a bough's label hangs on the oak, and where on a bough's own picture
// its privileges stand, in shares of the picture.
const TAGS = { hunters: [0.345, 0.298], merchants: [0.655, 0.298], herbalists: [0.268, 0.524], smiths: [0.726, 0.524], joints: [0.5, 0.929] };
const SPOTS = [[0.25, 0.77], [0.25, 0.47], [0.25, 0.17], [0.75, 0.77], [0.75, 0.47], [0.75, 0.17]];
const CANDLES = [[57, 150], [110, 150], [62, 143], [105, 143], [70, 134], [97, 134]];
// The leaves round a privilege taken, from its middle.
const RING = [[-25, -10], [25, -12], [-26, 7], [26, 6], [-13, -21], [14, -21], [-27, -2], [27, -3]];
const boughTitle = (id) => ({ hunters: t('Konar Łowców'), merchants: t('Konar Kupców'), herbalists: t('Konar Zielarzy'), smiths: t('Konar Kowali'), joints: t('Razem') })[id];

const pictures = new Map();
// A drawing of the oak, loaded once; null where there is none.
function picture(id) {
  if (!pictures.has(id)) {
    const src = hutsArt(id);
    pictures.set(id, src ? new Promise((done) => { const image = new Image(); image.onload = () => done(image); image.onerror = () => done(null); image.src = src; }) : Promise.resolve(null));
  }
  return pictures.get(id);
}

// The oak with so many leaves on each bough, and a candle for each joint.
async function drawOak(canvas, taken) {
  const guilds = Object.keys(TAGS).filter((id) => id !== 'joints');
  const [bare, ...leaves] = await Promise.all([picture('oak-bare'), ...guilds.map((id) => (taken[id] > 0 ? picture(`leaf-${id}-${taken[id]}`) : null))]);
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  for (const image of [bare, ...leaves]) if (image) c.drawImage(image, 0, 0);
  for (const [x, y] of CANDLES.slice(0, taken.joints)) {
    const glow = c.createRadialGradient(x + 0.5, y - 3, 0, x + 0.5, y - 3, 9);
    glow.addColorStop(0, 'rgba(255,196,90,.55)');
    glow.addColorStop(1, 'rgba(255,196,90,0)');
    c.fillStyle = glow;
    c.fillRect(x - 9, y - 12, 20, 20);
    for (const [dx, dy, colour] of [[-1, 0, '#2a2016'], [2, 0, '#2a2016'], [-1, 1, '#2a2016'], [2, 1, '#2a2016'], [-1, 2, '#2a2016'], [2, 2, '#2a2016'], [0, 0, '#f3e6c0'], [1, 0, '#d9c79a'], [0, 1, '#f3e6c0'], [1, 1, '#d9c79a'], [0, 2, '#f3e6c0'], [1, 2, '#d9c79a'], [0, -1, '#ffb347'], [1, -1, '#ffb347'], [0, -2, '#ffe9a8'], [0, -3, '#ffd166']]) {
      c.fillStyle = colour;
      c.fillRect(x + dx, y + dy, 1, 1);
    }
  }
}

// A bough closer, with leaves of its guild round each privilege taken.
async function drawBough(canvas, bough, taken) {
  const guilds = bough.id === 'joints' ? ['hunters', 'merchants', 'herbalists', 'smiths'] : [bough.id];
  const [back, ...tufts] = await Promise.all([picture(`bough-${bough.id}`), ...guilds.map((id) => picture(`tufts-${id}`))]);
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  if (back) c.drawImage(back, 0, 0);
  bough.leaves.forEach((leaf, n) => {
    if (!taken.includes(leaf.id)) return;
    RING.forEach(([dx, dy], k) => {
      const strip = tufts[guilds.indexOf(leaf.of ? leaf.of[k % 2] : bough.id)];
      if (!strip) return;
      const [x, y] = [Math.round(SPOTS[n][0] * SIZE) + dx, Math.round(SPOTS[n][1] * SIZE) - 5 + dy];
      c.drawImage(strip, 24 * ((k + n) % (strip.width / 24)), 0, 24, 20, x - 12, y - 10, 24, 20);
    });
  });
}

// `now()` is the place as it is, `change` asks the server for something
// done here (huts-view.js), the rest are the screen's own small pieces.
export function oakSheets({ now, change, nameOf, face, facesRow, storeArt, stage, says, goodsRow }) {
  let words = null;

  const art = (id, size = 32) => h('img', { src: hutsArt(id), alt: '', width: size, height: size, class: 'sprite', draggable: 'false' });
  const styled = (element, vars) => {
    for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
    return element;
  };
  // The picture in whole pixels of the screen, as large as the sheet and the
  // window have room for. Where that is too small for what hangs on it (a
  // narrow window at one pixel a pixel), it fills the room instead.
  function room(...children) {
    const box = h('div', { class: 'huts-oak' }, children);
    const fit = () => {
      if (!box.isConnected) return;
      const space = Math.min(box.parentElement.clientWidth, Math.max(280, window.innerHeight - 330), 504);
      const whole = (SIZE * Math.max(1, Math.floor((space * devicePixelRatio) / SIZE))) / devicePixelRatio;
      const side = whole < 240 ? space : whole;
      box.style.width = `${side}px`;
      box.style.height = `${side}px`;
      // On a small picture the privileges' own are smaller, so none lies on another.
      styled(box, { '--zoom': side < 300 ? '1.3' : '2' });
    };
    requestAnimationFrame(fit);
    return box;
  }
  const at = ([x, y]) => ({ left: `${x * 100}%`, top: `${y * 100}%` });

  // The whole oak: the feast of these days, and the boughs, the ones with
  // something to take in gold.
  async function oakSheet() {
    try {
      words ??= await call('GET', '/api/brotherhoods/place/oak');
    } catch (error) {
      toast(error.message);
      return;
    }
    const { oak } = now();
    const canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-hidden': 'true' });
    const taken = Object.fromEntries(words.boughs.map((bough) => [bough.id, bough.leaves.filter((leaf) => oak.leaves.includes(leaf.id)).length]));
    const waits = words.boughs.filter((bough) => bough.leaves.some((leaf) => oak.ready.includes(leaf.id)));
    const tag = (bough) =>
      styled(
        h('button', { type: 'button', class: `huts-bough${waits.includes(bough) ? ' is-ready' : ''}`, 'data-bough': bough.id, style: at(TAGS[bough.id]), onClick: () => boughSheet(bough.id) }, bough.id !== 'joints' && art(`seal-${bough.id}`, 24), h('small', { text: t('{count} z {all}', { count: taken[bough.id], all: bough.leaves.length }) }), h('strong', { text: bough.name ?? t('Razem') })),
        { '--bough': COLOURS[bough.id] },
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }),
      feastCard(),
      room(canvas, words.boughs.map(tag)),
      h('p', { class: waits.length > 0 ? 'huts-asks' : 'muted', text: waits.length > 0 ? t('Na dębie jest żołądź. Stuknij konar w złotej ramce i wybierz przywilej.') : t('Każdy liść to przywilej. Konar rośnie, gdy rozbudowujesz jego chatę i gdy jej mieszkańcy lubią Cię coraz bardziej.') }),
    );
    drawOak(canvas, taken);
  }

  const back = (text, to) => h('button', { type: 'button', class: 'button button--world huts-oak-back', text, onClick: to });

  // A bough with its six privileges, three on each side, from the bottom up.
  function boughSheet(id) {
    const { oak } = now();
    const bough = words.boughs.find((one) => one.id === id);
    const canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-hidden': 'true' });
    const status = (leaf) => (oak.leaves.includes(leaf.id) ? 'taken' : oak.ready.includes(leaf.id) ? 'ready' : 'far');
    openSheet(
      h('h2', { class: 'sheet-title', text: boughTitle(id) }),
      styled(
        room(
          canvas,
          bough.leaves.map((leaf, n) =>
            h('button', { type: 'button', class: `huts-leaf is-${status(leaf)}`, 'data-leaf': leaf.id, style: at(SPOTS[n]), onClick: () => leafSheet(id, leaf) }, h('span', { class: 'huts-leaf-art' }, art(`perk-${leaf.id}`), status(leaf) === 'taken' && h('i', { 'aria-hidden': 'true', text: '✓' }), leaf.of && h('span', { class: 'huts-leaf-pair' }, leaf.of.map((guild) => art(`seal-${guild}`, 20)))), h('span', { class: 'huts-leaf-name', text: leaf.name })),
          ),
        ),
        { '--bough': COLOURS[id] },
      ),
      h('p', { class: bough.leaves.some((leaf) => status(leaf) === 'ready') ? 'huts-asks' : 'muted', text: bough.leaves.some((leaf) => status(leaf) === 'ready') ? t('Przywileje w złotych ramkach możesz teraz wybrać.') : t('Stuknij przywilej, żeby zobaczyć, co zmienia.') }),
      back(t('Cały dąb'), oakSheet),
    );
    drawBough(canvas, bough, oak.leaves);
  }

  // What a privilege is like now and with it: the pictures' own pixels, and
  // how many of each.
  function shown(leaf, list) {
    const count = (one) => (one.count !== undefined ? `×${one.count}` : one.plus !== undefined ? `+${one.plus}` : one.hours !== undefined ? formatMinutes(one.hours * 60) : null);
    return h('div', { class: 'huts-leaf-shown' }, list.map((one) => (one.image === 'cross' ? h('span', { class: 'huts-leaf-cross', text: '✕' }) : h('span', {}, one.image === 'perk' ? art(`perk-${leaf.id}`, 48) : h('img', { src: `/${one.image}`, alt: '', class: 'sprite', draggable: 'false' }), count(one) && h('b', { text: count(one) })))));
  }

  function leafSheet(boughId, leaf) {
    const { oak } = now();
    const taken = oak.leaves.includes(leaf.id);
    const ready = oak.ready.includes(leaf.id);
    openSheet(
      styled(
        h(
          'div',
          { class: 'huts-leaf-sheet' },
          h('div', { class: 'huts-leaf-head' }, h('span', { class: 'huts-leaf-art' }, art(`perk-${leaf.id}`)), h('div', {}, h('h2', { class: 'sheet-title', text: leaf.name }), h('p', { class: 'muted', text: leaf.where }))),
          h('p', { class: 'huts-happened', text: leaf.text }),
          h('div', { class: 'huts-leaf-change' }, h('figure', {}, h('small', { text: t('Dziś') }), shown(leaf, leaf.now), h('figcaption', { text: leaf.today })), h('figure', { class: 'is-then' }, h('small', { text: t('Z przywilejem') }), shown(leaf, leaf.then), h('figcaption', { text: leaf.with }))),
          h('button', { type: 'button', class: 'button button--world', disabled: !ready, text: taken ? t('Masz ten przywilej') : ready ? t('Wybierz na zawsze: {name}', { name: leaf.name }) : oak.ready.some((id) => words.boughs.find((one) => one.id === boughId).leaves.some((other) => other.id === id)) ? t('Najpierw przywilej pod nim') : t('Potrzebny jest żołądź'), onClick: () => change('leaf', { leaf: leaf.id }, () => boughSheet(boughId)) }),
        ),
        { '--bough': COLOURS[boughId] },
      ),
      back(t('Wróć do konaru'), () => boughSheet(boughId)),
    );
  }

  // The feasts.

  // What the oak says of a feast: a week ahead what it will take, on its days
  // the table to lay, and in the evening that it goes on.
  function feastCard() {
    const { feast, evening, house } = now();
    if (evening) return h('section', { class: 'huts-build huts-feast' }, h('h3', { class: 'section-title', text: evening.name }), h('p', { text: t('Wszyscy siedzą pod dębem. Do pracy wrócą rano.') }));
    if (!feast) return null;
    const food = h('p', { class: `huts-feast-food${house.food.have < feast.food ? ' is-short' : ''}` }, storeArt('food', 24), h('span', { text: t('Na stół potrzeba {count} jedzenia. W domu jest {have}.', { count: feast.food, have: house.food.have }) }));
    const sign = hutsArt(`feast-${feast.id}`) && art(`feast-${feast.id}`, 64);
    const when = feast.in > 1 ? t('Za {days} dni: {name}', { days: feast.in, name: feast.name }) : feast.in === 1 ? t('Jutro: {name}', { name: feast.name }) : t('Dziś: {name}', { name: feast.name });
    return h(
      'section',
      { class: 'huts-build huts-feast' },
      h('div', { class: 'huts-feast-head' }, sign, h('div', {}, h('h3', { class: 'section-title', text: when }), h('p', { text: feast.gives }))),
      food,
      feast.in > 0 && h('p', { class: 'muted', text: t('Święto trwa siedem dni. Stół pod dębem nakryjesz w dowolnym z nich.') }),
      // How long there is still to put the food together.
      feast.in === 0 && h('p', { class: 'muted', text: feast.left > 1 ? t('Święto trwa jeszcze {days} dni.', { days: feast.left }) : t('To ostatni dzień święta.') }),
      feast.in === 0 && h('button', { type: 'button', class: 'button button--world', 'data-feast': '', disabled: house.food.have < feast.food, text: t('Nakryj stół'), onClick: feastSheet }),
    );
  }

  // Beside whom the player sits, and on Noc Kupały which two become friends.
  function feastSheet() {
    const { feast } = now();
    if (!feast || feast.in > 0) return oakSheet();
    let beside = null;
    let pair = [];
    const body = h('div', { class: 'huts-road' });
    const mates = feast.mates && Object.keys(feast.mates);
    // The second of a pair is one who can be a friend of the first.
    const pick = (id) => {
      if (pair.includes(id)) pair = pair.filter((one) => one !== id);
      else if (pair.length === 1 && feast.mates[pair[0]].includes(id)) pair = [...pair, id];
      else pair = [id];
      show();
    };
    const show = () => {
      // A row of faces stays where the finger has left it.
      const slid = [...body.querySelectorAll('.huts-builders')].map((row) => row.scrollLeft);
      const can = pair.length === 1 ? [pair[0], ...feast.mates[pair[0]]] : (mates ?? []);
      fill(
        body,
        h('p', { class: 'huts-happened', text: feast.what }),
        mates && [h('h3', { class: 'section-title', text: pair.length === 2 ? t('{one} i {other}: od dziś przyjaciele', { one: nameOf(pair[0]), other: nameOf(pair[1]) }) : t('Kto ma się zaprzyjaźnić? Wskaż dwie osoby') }), facesRow(pair.length === 2 ? mates : can, () => pair, pick)],
        h('h3', { class: 'section-title', text: beside ? t('Obok kogo siadasz? {name}', { name: nameOf(beside) }) : t('Obok kogo siadasz?') }),
        facesRow(feast.beside, () => [beside], (id) => { beside = id; show(); }),
        h('p', { class: 'muted', text: t('Tego wieczoru nikt nie pracuje.') }),
        h('button', { type: 'button', class: 'button button--world', disabled: !beside || (mates && pair.length < 2), text: t('Zaproś wszystkich do stołu'), onClick: () => keep(beside, pair) }),
      );
      body.querySelectorAll('.huts-builders').forEach((row, index) => { row.scrollLeft = slid[index] ?? 0; });
    };
    openSheet(h('h2', { class: 'sheet-title', text: feast.name }), body);
    show();
  }

  async function keep(beside, pair) {
    const { feast } = now();
    const answer = await change('feast', { beside, ...(pair.length === 2 && { pair }) }, null);
    if (!answer) return;
    const { feast: kept } = answer;
    openSheet(
      stage(null, { table: true }),
      h('h2', { class: 'sheet-title', text: feast.name }),
      h('div', { class: 'huts-feast-beside' }, face(beside), h('div', {}, h('strong', { text: nameOf(beside) }), kept.says ? says(kept.says) : h('p', { text: t('Siedzicie razem przy stole.') }))),
      h('p', { class: 'huts-asks', text: kept.pair ? t('{one} i {other} są od dziś przyjaciółmi.', { one: nameOf(kept.pair[0]), other: nameOf(kept.pair[1]) }) : feast.gives }),
      kept.goods.length > 0 && goodsRow(kept.goods),
    );
  }

  return { oakSheet, feastSheet };
}
