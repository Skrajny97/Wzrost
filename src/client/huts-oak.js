// Under the oak of the Teren Bractw (huts-view.js; brotherhood-oak.js in the
// engine): its window, and the old feasts, prepared a week ahead and kept at
// the table under the oak. The author, 25.12.2026, of the window of before:
// „jakieś to takie brzydkie też”, and he chose this one (3516-A): the oak
// itself at night, the thirty privileges hanging in the leaves of their own
// Bractwo's colour and those two Bractwa share at its roots. In the middle
// is how many acorns there are, by each bough how ripe its next one is. What
// can be had now glows; a tap tells under the picture what a privilege does,
// what is so now and will be with it, and one gold button takes it. That it
// is for good is said in the help alone („bez tego podkreślania »na zawsze«
// wszędzie”).
//
// An acorn says by itself how ripe it is: grey, and gold from its tip up.

import { hutsSprite } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatMinutes, formatNumber } from './format.js';
import { counted, listed } from './huts-now.js';
import { t } from './i18n.js';
import { motionOn } from './motion.js';
import { call } from './state.js';
import { openSheet, toast } from './ui.js';

const GUILDS = ['hunters', 'herbalists', 'smiths', 'merchants'];
const LEAVES = { hunters: '#e8a64c', merchants: '#93b9e6', herbalists: '#a9c46c', smiths: '#e07f5e', joints: '#e6d3a0' };
// The night's oak (oak-dusk), in its own pixels. Of each bough three
// privileges hang on one side from the lowest up, then three on the other, as
// they open; beside the leaves the bough's acorn, and in the middle all there
// are.
const TREE = 168;
const MEDALS = {
  hunters: [[63, 45], [63, 27], [62, 10], [40, 48], [38, 30], [41, 13]],
  merchants: [[113, 45], [111, 27], [108, 10], [137, 48], [138, 30], [134, 13]],
  herbalists: [[38, 97], [40, 79], [36, 62], [15, 93], [12, 76], [15, 59]],
  smiths: [[130, 97], [128, 79], [132, 62], [153, 93], [156, 76], [153, 59]],
  joints: [[12, 138], [31, 147], [50, 157], [118, 157], [137, 147], [156, 138]],
};
const ACORNS = { hunters: [9, 24], merchants: [159, 24], herbalists: [57, 105], smiths: [111, 105] };
const HEART = [84, 50];
// Whose: „żołądź Łowców”.
const guildOf = (id) => ({ hunters: t('Łowców'), merchants: t('Kupców'), herbalists: t('Zielarzy'), smiths: t('Kowali') })[id];
const percentOf = (share) => Math.min(99, Math.floor((share ?? 0) * 100));

const styled = (element, vars) => {
  for (const [name, value] of Object.entries(vars)) element.style.setProperty(name, value);
  return element;
};
const at = ([x, y]) => ({ left: `${(x / TREE) * 100}%`, top: `${(y / TREE) * 100}%` });
// Fireflies over the still picture; they are the browser's own to move.
const flies = (count) =>
  motionOn() &&
  h(
    'span',
    { class: 'huts-flies', 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, n) => h('i', { style: { left: `${(n * 47 + 9) % 97}%`, top: `${8 + ((n * 31) % 80)}%`, animationDelay: `${-n * 1.7}s`, animationDuration: `${7 + (n % 5)}s` } })),
  );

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

// `now()` is the place as it is, `change` asks the server for something
// done here (huts-view.js), the rest are the screen's own small pieces.
export function oakSheets({ now, change, nameOf, face, facesRow, storeArt, stage, says, goodsRow, ripeCard, go }) {
  let words = null;

  const art = (id, size = 32) => hutsSprite(id, size);

  // A bough's acorn as ripe as it is, or whole, with how many there are.
  function acornOf(id) {
    const { oak } = now();
    const count = oak.of[id] ?? 0;
    const share = count > 0 ? 1 : (oak.share[id] ?? 0);
    const percent = percentOf(share);
    const label = count > 0 ? t('Żołędzie: {count}', { count }) : t('Żołądź dojrzały w {percent}%', { percent });
    return styled(h('span', { class: `huts-ripening${count > 0 ? ' is-ripe' : ''}`, role: 'img', 'aria-label': label }, art('oak-acorn'), art('oak-acorn'), h('b', { text: count > 0 ? String(count) : oak.share[id] === null ? '✓' : `${percent}%` })), { '--share': `${Math.round(share * 100)}%` });
  }

  // How many acorns there are to spend, or how ripe the ripest one is.
  function heart() {
    const { oak } = now();
    const ripest = percentOf(Math.max(0, ...GUILDS.map((id) => oak.share[id] ?? 0)));
    const have = oak.left > 0;
    return styled(h('span', { class: `huts-heart${have ? ' is-ripe' : ''}`, role: 'img', 'aria-label': acornsSay(oak), style: at(HEART) }, h('span', { class: 'huts-ripening', 'aria-hidden': 'true' }, art('oak-acorn'), art('oak-acorn')), h('b', { text: have ? counted(oak.left, '{count} żołądź', '{count} żołędzie', '{count} żołędzi') : `${ripest}%` }), !have && h('small', { text: t('dojrzewa') })), { '--share': `${have ? 100 : ripest}%` });
  }

  // Whether a privilege is taken, can be chosen now, waits for the one under
  // it or for an acorn.
  function statusOf(bough, leaf, nth) {
    const { oak } = now();
    if (oak.leaves.includes(leaf.id)) return 'taken';
    if (oak.ready.includes(leaf.id)) return 'ready';
    const under = bough.id !== 'joints' && nth % words.side > 0 ? bough.leaves[nth - 1] : null;
    return under && !oak.leaves.includes(under.id) ? 'after' : 'far';
  }

  // The one thing to do about the privilege tapped, or why it waits.
  function actOf({ bough, leaf, n, status }) {
    const { oak } = now();
    if (status === 'taken') return h('p', { class: 'huts-perk-has' }, icon('check', { size: 20 }), h('span', { text: t('Masz go') }));
    if (status === 'ready') return h('button', { type: 'button', class: 'huts-golden', onClick: () => change('leaf', { leaf: leaf.id }, () => oakSheet(leaf.id, true)) }, art('oak-acorn'), h('span', { text: t('Wybierz') }));
    if (status === 'after') return h('p', { class: 'huts-perk-lacks' }, art(`perk-${bough.leaves[n - 1].id}`), h('span', { text: t('Najpierw: {name}', { name: bough.leaves[n - 1].name }) }));
    const next = [...(leaf.of ?? [bough.id])].sort((one, other) => (oak.share[other] ?? 0) - (oak.share[one] ?? 0))[0];
    return h('p', { class: 'huts-perk-lacks' }, art(`seal-${next}`, 40), acornOf(next), h('span', { text: t('Potrzebny żołądź') }));
  }

  // What a privilege is like now or with it: the pictures' own pixels, and
  // how many of each.
  function shown(leaf, list, label) {
    const count = (one) => (one.count !== undefined ? `×${one.count}` : one.plus !== undefined ? `+${one.plus}` : one.hours !== undefined ? formatMinutes(one.hours * 60) : null);
    return h('div', { class: 'huts-leaf-shown', role: 'img', 'aria-label': label }, list.map((one) => (one.image === 'cross' ? h('span', { class: 'huts-leaf-cross', text: '✕' }) : h('span', {}, one.image === 'perk' ? art(`perk-${leaf.id}`, 48) : h('img', { src: `/${one.image}`, alt: '', class: 'sprite', draggable: 'false' }), count(one) && h('b', { text: count(one) })))));
  }

  // The privilege tapped: what it does in one line, what is so today and will
  // be with it, and for a shared one whose acorn it takes.
  function perkCard(one) {
    const { bough, leaf, status } = one;
    return styled(
      h(
        'section',
        { class: `huts-perk is-${status}` },
        h('span', { class: 'huts-medal huts-medal--big' }, art(`perk-${leaf.id}`)),
        h('div', { class: 'huts-perk-words' }, h('h3', {}, h('span', { text: leaf.name }), leaf.of && h('span', { class: 'huts-perk-pair' }, leaf.of.map((guild) => art(`seal-${guild}`, 40)))), h('p', { text: leaf.text })),
        h('div', { class: 'huts-perk-change' }, shown(leaf, leaf.now, leaf.today), icon('chevron', { size: 26, className: 'huts-perk-arrow' }), shown(leaf, leaf.then, leaf.with)),
        actOf(one),
      ),
      { '--bough': LEAVES[bough.id] },
    );
  }

  // Three things that bring the next acorn nearest, each a picture with how
  // much of the way it is.
  function soonCard() {
    const list = nearerAcorns(now()).slice(0, 3);
    if (list.length === 0) return null;
    const pictureOf = ([kind, id]) => (kind === 'person' ? h('span', { class: 'huts-soon-face' }, bust(id)) : art(kind === 'feast' ? `feast-${now().feast.id}` : 'sign-house', 48));
    return h(
      'section',
      { class: 'huts-soon' },
      h('h3', { text: t('Co przyspieszy następny żołądź') }),
      h('div', {}, list.map(({ bough, text, share, go: to }) => styled(h('button', { type: 'button', 'aria-label': text, title: text, onClick: () => go(to) }, pictureOf(to), h('b', { text: `+${Math.max(1, Math.round(Math.min(1, share) * 100))}%` })), { '--bough': LEAVES[bough] }))),
    );
  }
  function bust(id) {
    const image = face(id);
    const grow = () => styled(image, { width: `${image.naturalWidth * 2}px`, height: `${image.naturalHeight * 2}px` });
    if (image.complete && image.naturalHeight > 0) grow();
    else image.addEventListener('load', grow, { once: true });
    return image;
  }

  // The one shown at first: what has just been taken, or else one there is an
  // acorn for, else the lowest one of the ripest bough; `wanted`: a privilege,
  // or a bough to begin with.
  function firstOf(all, wanted) {
    const { oak } = now();
    const ripest = GUILDS.includes(wanted) ? wanted : [...GUILDS].sort((one, other) => (oak.share[other] ?? 0) - (oak.share[one] ?? 0))[0];
    const ready = all.filter(({ status }) => status === 'ready');
    return all.find(({ leaf }) => leaf.id === wanted) ?? ready.find(({ bough }) => bough.id === wanted) ?? (GUILDS.includes(wanted) ? null : (ready.find(({ bough }) => bough.id !== 'joints') ?? ready[0])) ?? all.find(({ bough, status }) => bough.id === ripest && status === 'far') ?? all.find(({ bough }) => bough.id === ripest);
  }

  // The oak with everything that hangs on it; `fresh`: the one just taken
  // opens like a flower.
  async function oakSheet(wanted = null, fresh = false) {
    try {
      words ??= await call('GET', '/api/brotherhoods/place/oak');
    } catch (error) {
      toast(error.message);
      return;
    }
    const all = words.boughs.flatMap((bough) => bough.leaves.map((leaf, n) => ({ bough, leaf, n, status: statusOf(bough, leaf, n) })));
    const said = h('div', { class: 'huts-said', 'aria-live': 'polite' });
    const medals = all.map((one) => {
      const { bough, leaf, n, status } = one;
      const bud = status === 'after' && bough.id !== 'joints';
      return styled(
        h('button', { type: 'button', class: `huts-medal is-${status}${bud ? ' is-bud' : ''}${fresh && leaf.id === wanted ? ' is-fresh' : ''}`, 'data-leaf': leaf.id, 'aria-label': leaf.name, style: at(MEDALS[bough.id][n]), onClick: () => show(one) }, art(`perk-${leaf.id}`)),
        { '--bough': LEAVES[bough.id] },
      );
    });
    // The twigs from a privilege to the one it opens.
    const twigs = h('span', { class: 'huts-twigs', 'aria-hidden': 'true' });
    for (const { bough, leaf, n } of all) {
      if (bough.id === 'joints' || n % words.side === 0) continue;
      const [[x0, y0], [x1, y1]] = [MEDALS[bough.id][n - 1], MEDALS[bough.id][n]];
      twigs.append(styled(h('i', { class: now().oak.leaves.includes(leaf.id) ? 'is-taken' : '', style: { ...at([x0, y0]), width: `${(Math.hypot(x1 - x0, y1 - y0) / TREE) * 100}%`, transform: `rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)` } }), { '--bough': LEAVES[bough.id] }));
    }
    function show(one) {
      medals.forEach((each, index) => {
        each.classList.toggle('is-on', all[index] === one);
        each.setAttribute('aria-pressed', String(all[index] === one));
      });
      fill(said, perkCard(one));
    }
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }),
      h(
        'div',
        { class: 'huts-oaken' },
        h('div', { class: 'huts-grand huts-grand--tree' }, hutsSprite('oak-dusk', null, 'huts-grand-art'), flies(12), twigs, heart(), GUILDS.map((guild) => h('span', { class: 'huts-grand-acorn', style: at(ACORNS[guild]) }, art(`seal-${guild}`, 20), acornOf(guild))), medals),
        said,
        soonCard(),
        feastCard(),
      ),
    );
    show(firstOf(all, wanted));
  }

  // The feasts.

  // What the oak says of a feast: a week ahead what it will take, on its days
  // the table to lay, and in the evening that it goes on.
  function feastCard() {
    const { feast, evening, house } = now();
    if (evening) return h('section', { class: 'huts-strip' }, h('p', {}, h('strong', { text: evening.name }), h('small', { text: t('Wszyscy siedzą pod dębem. Do pracy wrócą rano.') })));
    if (!feast) return null;
    const when = feast.in > 1 ? t('Za {days} dni: {name}', { days: feast.in, name: feast.name }) : feast.in === 1 ? t('Jutro: {name}', { name: feast.name }) : t('Dziś: {name}', { name: feast.name });
    const short = house.food.have < feast.food;
    const left = feast.in > 0 ? null : feast.left > 1 ? t('jeszcze {days} dni', { days: feast.left }) : t('ostatni dzień');
    return h(
      'section',
      { class: 'huts-strip' },
      art(`feast-${feast.id}`, 64),
      h('p', {}, h('strong', { text: when }), h('span', { class: `huts-strip-food${short ? ' is-short' : ''}`, role: 'img', 'aria-label': t('Na stół potrzeba {count} jedzenia. W domu jest {have}.', { count: feast.food, have: house.food.have }) }, storeArt('food', 24), h('b', { text: `${formatNumber(house.food.have)} / ${feast.food}` })), left && h('small', { text: left })),
      feast.in === 0 && h('button', { type: 'button', class: 'button button--world', 'data-feast': '', disabled: short, text: t('Nakryj stół'), onClick: feastSheet }),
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

  return { oakSheet, feastSheet };
}
