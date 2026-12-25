// Under the oak of the Teren Bractw (huts-view.js; brotherhood-oak.js in the
// engine): its sheet with the four guilds' boughs and what the two of them
// share, each privilege with what it changes, and the old feasts, prepared a
// week ahead and kept at the table under the oak. The author, 25.12.2026:
// „niby jakis mialem ale nie pokazywalo ile tak naprawde i moglem tylko dac
// do konkretnych miejsc, ale nie wiadomo dlaczego”. So the first line says how
// many acorns there are and from which boughs, the next why each fits only
// there, every bough shows its own or how far the next one is, and every
// privilege whether it can be chosen and, if not, what is missing.
//
// The oak is drawn in its own pixels (168 × 168): bare, with the leaves of
// each bough as many as the privileges taken on it, and a candle on the
// stone steps for each one shared.

import { hutsArt, hutsSprite } from './art.js';
import { fill, h } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { counted, listed } from './huts-now.js';
import { oakLook, oakLooks } from './huts-oak-looks.js';
import { t } from './i18n.js';
import { call } from './state.js';
import { openSheet, toast } from './ui.js';

const SIZE = 168;
const COLOURS = { hunters: '#e0a04c', merchants: '#8fb2da', herbalists: '#a5bd6c', smiths: '#d9785a', joints: '#d8c48a' };
// Where a bough's label hangs on the oak, and where on a bough's own picture
// its privileges stand, in shares of the picture.
const TAGS = { hunters: [0.3, 0.298], merchants: [0.7, 0.298], herbalists: [0.268, 0.524], smiths: [0.726, 0.524], joints: [0.5, 0.929] };
const SPOTS = [[0.25, 0.834], [0.25, 0.5], [0.25, 0.166], [0.75, 0.834], [0.75, 0.5], [0.75, 0.166]];
const CANDLES = [[57, 150], [110, 150], [62, 143], [105, 143], [70, 134], [97, 134]];
// The leaves round a privilege taken, from its middle.
const RING = [[-25, -10], [25, -12], [-26, 7], [26, 6], [-13, -21], [14, -21], [-27, -2], [27, -3]];
const GUILDS = ['hunters', 'herbalists', 'smiths', 'merchants'];
const boughTitle = (id) => ({ hunters: t('Konar Łowców'), merchants: t('Konar Kupców'), herbalists: t('Konar Zielarzy'), smiths: t('Konar Kowali'), joints: t('Wspólne przywileje') })[id];
// Whose: „żołądź Łowców”.
const guildOf = (id) => ({ hunters: t('Łowców'), merchants: t('Kupców'), herbalists: t('Zielarzy'), smiths: t('Kowali') })[id];
const percentOf = (share) => Math.min(99, Math.floor((share ?? 0) * 100));

/** How many acorns the player has and from which boughs, or where the next one ripens. */
export function acornsSay({ left, of, share, none }) {
  const from = GUILDS.filter((id) => of[id] > 0);
  const all = from.reduce((sum, id) => sum + of[id], 0);
  if (left > 0) {
    const have = counted(left, 'Masz żołądź', 'Masz {count} żołędzie', 'Masz {count} żołędzi');
    if (from.length === 0) return `${have}.`;
    if (from.length === 1) return t('{have} z konaru {of}.', { have, of: guildOf(from[0]) });
    // One spent on what two guilds share came from either of them, so the
    // boughs may hold more between them than there are left.
    return all === left ? t('{have}: {from}.', { have, from: listed(from.map((id) => t('{count} z konaru {of}', { count: formatNumber(of[id]), of: guildOf(id) }))) }) : t('{have}. Każdy możesz wydać na konarze {boughs}.', { have, boughs: from.map(guildOf).join(t(' albo ')) });
  }
  if (none) return t('Nie masz jeszcze żołędzi. Pierwszy dojrzeje, gdy zdobędziesz u kogoś pierwsze serce.');
  const next = GUILDS.filter((id) => share[id] !== null).sort((a, b) => share[b] - share[a])[0];
  if (!next) return t('Wszystkie żołędzie już dojrzały i każdy ma swój przywilej.');
  return t('Nie masz teraz żołędzi. Najbliższy dojrzewa na konarze {of} ({percent}%).', { of: guildOf(next), percent: percentOf(share[next]) });
}

/** What brings the next acorns nearest now, the most first: { bough, text, share, go }. */
export function nearerAcorns(place) {
  const { oak, huts, people, builds, builders, bag, feast } = place;
  const bough = (hutId) => huts.find((hut) => hut.id === hutId).brotherhood;
  const list = [];
  const add = (id, points, text, go) => oak.needs[id] && points > 0 && list.push({ bough: id, text, go, share: points / oak.needs[id] });
  for (const one of people) {
    const { id, name, of, hut } = one;
    if (one.busy || one.asleep || one.sick) continue;
    if (one.ask && (one.ask.done || (one.ask.tap && one.ask.enough))) add(bough(hut), oak.gives.ask, t('Spełnij prośbę {of}', { of }), ['person', id]);
    else if (one.scene) add(bough(hut), oak.gives.scene, t('{name} Cię potrzebuje', { name }), ['person', id]);
    else if (one.dots) add(bough(hut), oak.gives.talk, t('{name} chce Ci coś powiedzieć', { name }), ['person', id]);
  }
  if (bag?.length > 0) {
    const wished = people.find((one) => one.wish && !one.busy && bag.some((good) => good.kind === one.wish.kind && good.key === one.wish.key));
    const loved = people.find((one) => !one.busy && one.tastes.some(({ key, taste }) => taste === 'loved' && bag.some((good) => good.key === key)));
    const to = wished ?? loved;
    if (to) add(bough(to.hut), (wished ? oak.gives.gift.wished : oak.gives.gift.loved) * (to.birthday ? 2 : 1), t('{name} ucieszy się dziś z podarunku', { name: to.name }), ['person', to.id]);
  }
  if (builders.length > 0) for (const build of builds) if (build.enough) add(bough(build.hut), oak.gives.work, build.level > 1 ? t('Rozbuduj izbę: {name}', { name: build.name }) : t('Zbuduj izbę: {name}', { name: build.name }), build.level > 1 ? ['room', build.room] : ['guild', bough(build.hut)]);
  if (feast?.ready) add(GUILDS.filter((id) => oak.needs[id]).sort((a, b) => oak.share[b] - oak.share[a])[0], oak.gives.feast, t('Nakryj świąteczny stół pod dębem'), ['feast']);
  return list.sort((a, b) => b.share - a.share);
}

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
export function oakSheets({ now, change, nameOf, face, facesRow, storeArt, stage, says, goodsRow, ripeCard, go }) {
  let words = null;

  const art = (id, size = 32) => hutsSprite(id, size);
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
      styled(box, { '--zoom': side < 300 ? '1.3' : side < 334 ? '1.7' : '2' });
    };
    requestAnimationFrame(fit);
    return box;
  }
  const at = ([x, y]) => ({ left: `${x * 100}%`, top: `${y * 100}%` });

  // The way to a bough's next acorn, as a bar with its number.
  const way = (share) => {
    const bar = h('span', { class: 'huts-bough-bar', 'aria-hidden': 'true' }, h('span', {}));
    bar.style.setProperty('--share', `${percentOf(share)}%`);
    return bar;
  };
  const line = (text) => h('p', { class: 'muted', text });
  const readyOn = (bough, { oak } = now()) => bough.leaves.some((leaf) => oak.ready.includes(leaf.id));

  // What to do now for the next acorns: three at most, each with how much of
  // the way it is.
  function nearerCard() {
    const list = nearerAcorns(now()).slice(0, 3);
    if (list.length === 0) return null;
    return h(
      'section',
      { class: 'huts-nearer' },
      h('h3', { class: 'section-title', text: t('Co teraz przybliży następny żołądź') }),
      list.map(({ bough, text, share, go: to }) => h('button', { type: 'button', class: 'huts-line huts-line--hint', onClick: () => go(to) }, h('span', { class: 'huts-line-art', 'aria-hidden': 'true' }, art(`seal-${bough}`, 40)), h('span', { class: 'huts-line-text', text }), h('span', { class: 'huts-line-act', text: share >= 1 ? t('cały żołądź') : `+${Math.max(1, Math.round(share * 100))}%` }))),
    );
  }

  // The whole oak: how many acorns there are, why each fits only its boughs,
  // the boughs with their acorns, what brings the next ones, and the feast of
  // these days.
  async function oakSheet() {
    try {
      words ??= await call('GET', '/api/brotherhoods/place/oak');
    } catch (error) {
      toast(error.message);
      return;
    }
    // A look to choose from (3500-3) in the stead of today's window.
    const chosen = oakLook();
    if (chosen) return looks[chosen](words);
    const { oak } = now();
    const canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-hidden': 'true' });
    const taken = Object.fromEntries(words.boughs.map((bough) => [bough.id, bough.leaves.filter((leaf) => oak.leaves.includes(leaf.id)).length]));
    const waits = words.boughs.filter((bough) => readyOn(bough));
    const mine = GUILDS.find((id) => oak.of[id] > 0) ?? 'hunters';
    const under = (bough) => {
      if (bough.id === 'joints') return waits.includes(bough) && h('small', { text: t('możesz wybrać') });
      const count = oak.of[bough.id];
      if (count > 0) return h('small', { text: counted(count, '{count} żołądź', '{count} żołędzie', '{count} żołędzi') });
      return oak.share[bough.id] === null ? null : [way(oak.share[bough.id]), h('small', { class: 'huts-bough-far', text: `${percentOf(oak.share[bough.id])}%` })];
    };
    const tag = (bough) =>
      styled(
        h('button', { type: 'button', class: `huts-bough${waits.includes(bough) ? ' is-ready' : ''}`, 'data-bough': bough.id, style: at(TAGS[bough.id]), onClick: () => boughSheet(bough.id) }, h('span', { class: 'huts-bough-name' }, bough.id !== 'joints' && art(`seal-${bough.id}`, 40), h('strong', { text: bough.name ?? t('Wspólne') })), h('span', { class: 'huts-bough-under' }, under(bough))),
        { '--bough': COLOURS[bough.id] },
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }),
      h('p', { class: `huts-acorns-say${oak.left > 0 ? ' is-gold' : ''}` }, art('oak-acorn'), h('span', { text: acornsSay(oak) })),
      line(t('Za żołądź wybierasz przywilej, który działa w całej grze. Każde Bractwo ma własny konar i własne żołędzie: za żołądź {of} weźmiesz przywilej {of} albo wspólny.', { of: guildOf(mine) })),
      room(canvas, words.boughs.map(tag)),
      h('p', { class: waits.length > 0 ? 'huts-asks' : 'muted', text: waits.length > 0 ? t('Stuknij konar w złotej ramce i wybierz przywilej.') : t('Stuknij konar, żeby zobaczyć jego przywileje.') }),
      nearerCard(),
      line(t('Konar rośnie, gdy ludzie z jego chaty coraz bardziej Cię lubią i gdy ją rozbudowujesz.')),
      feastCard(),
    );
    drawOak(canvas, taken);
  }

  const back = (text, to) => h('button', { type: 'button', class: 'button button--world huts-oak-back', text, onClick: to });

  // Whether a privilege is taken, can be chosen now, waits for the one under
  // it or for an acorn.
  function statusOf(bough, leaf, nth) {
    const { oak } = now();
    if (oak.leaves.includes(leaf.id)) return 'taken';
    if (oak.ready.includes(leaf.id)) return 'ready';
    const under = bough.id !== 'joints' && nth % words.side > 0 ? bough.leaves[nth - 1] : null;
    return under && !oak.leaves.includes(under.id) ? 'after' : 'far';
  }

  // A bough with its six privileges, three on each side, from the bottom up.
  function boughSheet(id) {
    const { oak } = now();
    const bough = words.boughs.find((one) => one.id === id);
    const canvas = h('canvas', { width: SIZE, height: SIZE, 'aria-hidden': 'true' });
    const short = { taken: t('wybrany'), ready: t('możesz wybrać'), after: t('najpierw ten niżej'), far: t('potrzebny żołądź') };
    const ready = readyOn(bough);
    const count = oak.of[id] ?? 0;
    const says =
      id === 'joints'
        ? ready
          ? t('Za taki przywilej oddajesz żołądź jednego z dwóch Bractw. Ich pieczęcie są w jego rogu.')
          : t('Za taki przywilej oddajesz żołądź jednego z dwóch Bractw. Ich pieczęcie są w jego rogu. Teraz nie masz żołędzia, który by tu pasował.')
        : count > 0
          ? counted(count, 'Czeka tu na Ciebie żołądź.', 'Czekają tu na Ciebie {count} żołędzie.', 'Czeka tu na Ciebie {count} żołędzi.')
          : oak.share[id] === null
            ? t('Ten konar dał już wszystkie swoje żołędzie.')
            : t('Następny żołądź dojrzeje tu przy 100%. Teraz jest {percent}%.', { percent: percentOf(oak.share[id]) });
    openSheet(
      h('h2', { class: 'sheet-title', text: boughTitle(id) }),
      h('p', { class: `huts-acorns-say${ready ? ' is-gold' : ''}` }, id !== 'joints' && art('oak-acorn'), h('span', { text: says })),
      styled(
        room(
          canvas,
          bough.leaves.map((leaf, n) => {
            const status = statusOf(bough, leaf, n);
            return h('button', { type: 'button', class: `huts-leaf is-${status === 'after' ? 'far' : status}`, 'data-leaf': leaf.id, style: at(SPOTS[n]), onClick: () => leafSheet(id, leaf) }, h('span', { class: 'huts-leaf-art' }, art(`perk-${leaf.id}`), status === 'taken' && h('i', { 'aria-hidden': 'true', text: '✓' }), leaf.of && h('span', { class: 'huts-leaf-pair' }, leaf.of.map((guild) => art(`seal-${guild}`, 40)))), h('span', { class: 'huts-leaf-name' }, h('span', { text: leaf.name }), h('small', { text: short[status] })));
          }),
        ),
        { '--bough': COLOURS[id] },
      ),
      line(ready ? t('Stuknij przywilej w złotej ramce. Zobaczysz, co zmieni, zanim go wybierzesz.') : t('Stuknij przywilej, żeby zobaczyć, co zmienia.')),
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

  // A privilege: whether it can be chosen now, what it does, and what is so
  // today and will be with it.
  function leafSheet(boughId, leaf) {
    const { oak } = now();
    const bough = words.boughs.find((one) => one.id === boughId);
    const nth = bough.leaves.findIndex((one) => one.id === leaf.id);
    const status = statusOf(bough, leaf, nth);
    const whose = (leaf.of ?? [boughId]).map(guildOf).join(t(' albo '));
    const says = {
      taken: () => t('Masz już ten przywilej i działa cały czas.'),
      ready: () => t('Możesz go teraz wybrać za żołądź {of}.', { of: whose }),
      after: () => t('Najpierw wybierz przywilej, który jest pod nim: {name}.', { name: bough.leaves[nth - 1].name }),
      far: () => (boughId === 'joints' || oak.share[boughId] === null ? t('Potrzebny jest żołądź {of}.', { of: whose }) : t('Potrzebny jest żołądź {of}. Następny dojrzeje przy 100%, a teraz jest {percent}%.', { of: whose, percent: percentOf(oak.share[boughId]) })),
    };
    openSheet(
      styled(
        h(
          'div',
          { class: 'huts-leaf-sheet' },
          h('div', { class: 'huts-leaf-head' }, h('span', { class: 'huts-leaf-art' }, art(`perk-${leaf.id}`)), h('div', {}, h('h2', { class: 'sheet-title', text: leaf.name }), h('p', { class: 'muted', text: leaf.where }))),
          h('p', { class: status === 'ready' || status === 'taken' ? 'huts-asks' : 'muted', text: says[status]() }),
          h('p', { class: 'huts-happened', text: leaf.text }),
          h('div', { class: 'huts-leaf-change' }, h('figure', {}, h('small', { text: t('Dziś') }), shown(leaf, leaf.now), h('figcaption', { text: leaf.today })), h('figure', { class: 'is-then' }, h('small', { text: t('Z przywilejem') }), shown(leaf, leaf.then), h('figcaption', { text: leaf.with }))),
          status === 'ready' && h('button', { type: 'button', class: 'button button--world', text: t('Wybierz na zawsze: {name}', { name: leaf.name }), onClick: () => change('leaf', { leaf: leaf.id }, () => boughSheet(boughId)) }),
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
    const sign = art(`feast-${feast.id}`, 64);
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
        h('p', { class: 'huts-happened', text: `${feast.what} ${feast.gives}` }),
        h('p', { class: 'huts-feast-food' }, storeArt('food', 24), h('span', { text: t('Na stół pójdzie {count} jedzenia, a w domu jest {have}.', { count: feast.food, have: now().house.food.have }) })),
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
      ripeCard(),
    );
  }

  const looks = oakLooks({ now, change, statusOf, shown, nearer: nearerAcorns, go, storeArt, feastSheet });

  return { oakSheet, feastSheet };
}
