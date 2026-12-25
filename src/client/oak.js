// The oak of the Bractwa in the Osada (DECISIONS.md, „Dąb Bractw w Osadzie”;
// settlement-oak.js on the server; the author, 25.12.2026: „w ładny sposób
// zaabsorbować do Osady […] Znaleźć gdzieś na nie miejsce, wtedy zniknie ta
// rozwijania lista akceptacji bractw”). It stands on the board
// (screens/settlement.js) and opens this window: the tree at dusk with its
// thirty privileges hanging in the leaves of their own Bractwo's colour and
// those two share at its roots; in the middle the acorns to spend and how
// ripe the next one is. A tap on a privilege says in a line what it does, and
// one gold button takes it. Under it what brings the next acorn nearest, and
// the four Bractwa with the player's standing, its reward and, unfolded, what
// it gives.
//
// It wakes at level 100 (the author, the same evening: „powinien być
// odblokowywany od 100 poziomu”). Below it the tree sleeps, and the page
// speaks of acorns nowhere: the server says nothing of them (`oak.opensAt`
// alone, settlement-oak.js there).
//
// An acorn ripens by the reputation with all four together, so whatever gives
// reputation says how much of one it is (acornChip): the author, the same
// day: „niech te zlecenia mają napisane ile procent żołędzia dają”.

import { goldArt, monsterSprite, oakSprite } from './art.js';
import { materialIcon } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatDecimal, formatNumber } from './format.js';
import { rewardGoodArt } from './goods.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { motionOn } from './motion.js';
import { sharp } from './sharp.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { openSheet, toast, withButton } from './ui.js';

// The boughs' colours, and the order of the Bractwa in the window.
const COLOURS = { hunters: '#e8a64c', herbalists: '#a9c46c', smiths: '#e07f5e', merchants: '#93b9e6', joints: '#e6d3a0' };
const GUILDS = ['hunters', 'herbalists', 'smiths', 'merchants'];
// Where each bough's privileges hang on the picture (oak-dusk), in its own
// pixels: the side by the trunk from the lowest up, then the outer one; the
// acorn in the middle. A medal is 10.6% of the picture wide (styles.css), so
// none stand nearer than 18.5 pixels.
const TREE = 168;
const MEDALS = {
  hunters: [[61, 47], [61, 28.5], [61, 10], [40, 49.5], [40, 31], [40, 12.5]],
  merchants: [[107, 47], [107, 28.5], [107, 10], [128, 49.5], [128, 31], [128, 12.5]],
  herbalists: [[36, 105.5], [36, 87], [36, 68.5], [15, 98], [15, 79.5], [15, 61]],
  smiths: [[132, 105.5], [132, 87], [132, 68.5], [153, 98], [153, 79.5], [153, 61]],
  joints: [[12, 138], [31, 147], [50, 157], [118, 157], [137, 147], [156, 138]],
};
const HEART = [84, 53];
// The one shown at first, which says best what an acorn is for.
const FIRST = 'fourth-order';

const at = ([x, y]) => ({ left: `${(x / TREE) * 100}%`, top: `${(y / TREE) * 100}%` });
const say = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const listOf = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')}${t(' i ')}${names.at(-1)}` : names[0]);

/** The oak's acorn as a small picture. */
export const acornArt = (size = 20) => oakSprite('oak-acorn', size);

/** How much of an acorn some reputation is, beside where it is written: the acorn and „+5%”. Null where the oak is not (`percent` null). */
export const acornChip = (percent, className = '') =>
  percent > 0 && h('span', { class: `acorn-chip ${className}`.trim(), role: 'img', 'aria-label': t('{percent}% żołędzia', { percent: formatDecimal(percent) }) }, acornArt(), h('b', { 'aria-hidden': 'true', text: `+${formatDecimal(percent)}%` }));

/** The day's trade with a resident in acorns, or null where the oak is not. */
export const tradeAcorn = (trade) => trade?.acorn && h('p', { class: 'acorn-trade' }, acornArt(), h('span', { text: t('Dziś z tego handlu: {today}% żołędzia z {daily}%.', { today: formatDecimal(trade.acorn.today), daily: formatDecimal(trade.acorn.daily) }) }));

/** Whether something waits at the oak: an acorn to spend or a reward for a new standing. */
export const oakWaits = ({ oak, brotherhoods }) => Boolean(oak) && (oak.left > 0 || brotherhoods.some((one) => one.reward));

// An acorn as ripe as it is, from its tip up: grey, and gold as far as `percent`.
const ripening = (percent) => h('span', { class: `oak-acorn${percent >= 100 ? ' is-ripe' : ''}`, 'aria-hidden': 'true', vars: { '--share': `${percent}%` } }, acornArt(null), acornArt(null));

/** The acorns in words: to spend, or how ripe the next one is. */
function acornsSay({ left, share }) {
  if (share === null) return t('Masz już wszystkie przywileje.');
  const next = t('Następny żołądź: {percent}%.', { percent: share });
  return left > 0 ? `${t('Do wydania: {acorns}.', { acorns: countOf(left, 'żołądź', 'żołędzie', 'żołędzi') })} ${next}` : next;
}

/** The oak in one line, with a bar of the next acorn: beside the board on a computer. `open` opens the window. Null while the oak sleeps. */
export function oakLine({ oak, brotherhoods }, open) {
  if (oak.opensAt) return null;
  const { left, share } = oak;
  const waits = brotherhoods.some((one) => one.reward);
  const said = left > 0 ? countOf(left, 'żołądź do wydania', 'żołędzie do wydania', 'żołędzi do wydania') : waits ? t('Czeka nagroda') : share === null ? t('Masz wszystkie przywileje') : t('Dojrzewa żołądź');
  return h(
    'button',
    { type: 'button', class: `oak-line${left > 0 || waits ? ' is-waiting' : ''}`, 'aria-label': `${t('Dąb Bractw')}. ${acornsSay(oak)}`, onClick: open },
    ripening(left > 0 || share === null ? 100 : share),
    h('span', { class: 'oak-line-words' }, h('b', { text: t('Dąb Bractw') }), h('small', { text: said })),
    share !== null && h('span', { class: 'oak-line-share', text: `${share}%` }),
    share !== null && h('span', { class: 'oak-bar' }, h('i', { style: { width: `${share}%` } })),
  );
}

// A good of a reward as a picture.
export function rewardPicture(good) {
  if (good.kind === 'systemPoints') return icon(SYSTEM_POINTS_ICON, { size: 24 });
  const art = good.kind === 'gold' ? goldArt(28) : good.kind === 'material' ? materialIcon(good.key, 24) : rewardGoodArt({ ...good, id: good.key }, 24);
  const image = art?.matches?.('img') ? art : art?.querySelector?.('img');
  return image ? sharp(image) : art;
}

// Fireflies over the still picture; they are the browser's own to move.
const flies = (count) =>
  motionOn() &&
  h(
    'span',
    { class: 'oak-flies', 'aria-hidden': 'true' },
    Array.from({ length: count }, (_, n) => h('i', { style: { left: `${(n * 47 + 9) % 97}%`, top: `${8 + ((n * 31) % 80)}%`, animationDelay: `${-n * 1.7}s`, animationDuration: `${7 + (n % 5)}s` } })),
  );

/**
 * Opens the oak's window. `data()` is the Osada as it is, `apply` takes the
 * server's answer and `reload` asks for the Osada anew (screens/settlement.js),
 * `orderArt` is its picture of what an order asks for, and `go` leads to one
 * of its places.
 */
export function openOak({ data, apply, reload, orderArt, go }) {
  const all = (state.content.oak?.boughs ?? []).flatMap((bough) => bough.leaves.map((leaf, n) => ({ bough: bough.id, leaf, spot: MEDALS[bough.id][n] })));
  const unfolded = new Set();
  const tree = h('div', { class: 'oak-tree' });
  const card = h('div', { 'aria-live': 'polite' });
  const soon = h('div', {});
  const standings = h('div', { class: 'oak-standings' });
  let shown = null;
  // The one just taken opens like a flower.
  let fresh = null;

  // The one shown at first: FIRST, or another not taken that does something already.
  const first = () => {
    const open = all.filter((one) => statusOf(one) !== 'taken');
    return open.find(({ leaf }) => leaf.id === FIRST) ?? open.find(({ leaf }) => !data().oak.lacks[leaf.id]) ?? open[0] ?? all[0];
  };

  const statusOf = ({ leaf }) => (data().oak.leaves.includes(leaf.id) ? 'taken' : data().oak.left > 0 ? 'ready' : 'far');

  function drawTree() {
    const { left, share } = data().oak;
    const heart = h(
      'span',
      { class: `oak-heart${left > 0 || share === null ? ' is-ripe' : ''}`, role: 'img', 'aria-label': acornsSay(data().oak), style: at(HEART) },
      ripening(left > 0 || share === null ? 100 : share),
      h('b', { text: left > 0 ? countOf(left, 'żołądź', 'żołędzie', 'żołędzi') : share === null ? t('Komplet') : `${share}%` }),
      share !== null && h('small', { text: left > 0 ? t('następny: {percent}%', { percent: share }) : t('dojrzewa') }),
    );
    const medals = all.map((one) => {
      const status = statusOf(one);
      const on = one === shown;
      return h(
        'button',
        {
          type: 'button',
          class: `oak-medal is-${status}${on ? ' is-on' : ''}${fresh === one ? ' is-fresh' : ''}`,
          'data-leaf': one.leaf.id,
          'aria-label': status === 'taken' ? t('{name}, już Twój', { name: one.leaf.name }) : one.leaf.name,
          'aria-pressed': on,
          style: at(one.spot),
          vars: { '--bough': COLOURS[one.bough] },
          onClick: (event) => show(one, event.currentTarget),
        },
        oakSprite(`perk-${one.leaf.id}`),
        status === 'taken' && h('span', { class: 'oak-tick' }, icon('check', { size: 11 })),
      );
    });
    fill(tree, oakSprite('oak-dusk', null, 'oak-tree-art'), flies(12), heart, medals);
    fresh = null;
  }

  // Asleep, till the character is at `level`: the same picture in the dark, its
  // medals only shapes with nothing to tap, a padlock with the level, and in a
  // line what will come then.
  function drawAsleep(level) {
    fill(
      tree,
      oakSprite('oak-dusk', null, 'oak-tree-art'),
      all.map((one) => h('span', { class: 'oak-medal', 'aria-hidden': 'true', style: at(one.spot) }, oakSprite(`perk-${one.leaf.id}`))),
      h('span', { class: 'oak-heart', style: at(HEART) }, icon('lock', { size: 32 }), h('b', { text: t('Od {level}. poziomu', { level }) })),
    );
    fill(card, h('p', { class: 'oak-asleep', text: t('Dąb obudzi się na {level}. poziomie. Od tej pory będą na nim dojrzewać żołędzie, a za każdy wybierzesz przywilej.', { level }) }));
  }

  // The privilege tapped: what it does, and the one thing to do about it.
  function drawCard() {
    const { bough, leaf } = shown;
    const status = statusOf(shown);
    const lacks = data().oak.lacks[leaf.id];
    const does = {
      taken: () => h('p', { class: 'oak-note oak-note--has' }, icon('check', { size: 20 }), h('span', { text: t('Masz go') })),
      ready: () => h('button', { type: 'button', class: 'oak-golden', onClick: (event) => act(event.currentTarget, take(shown)) }, acornArt(28), h('span', { text: t('Wybierz') })),
      far: () => h('p', { class: 'oak-note' }, ripening(data().oak.share), h('span', { text: t('Potrzebny żołądź') })),
    }[status];
    fill(
      card,
      h(
        'section',
        { class: 'oak-card', vars: { '--bough': COLOURS[bough] } },
        h('span', { class: 'oak-medal oak-medal--big' }, oakSprite(`perk-${leaf.id}`)),
        h('div', { class: 'oak-card-words' }, h('h3', { text: leaf.name }), h('p', { text: leaf.text }), lacks && h('p', { class: 'oak-card-lacks', text: t('Zadziała, gdy w Obozie stanie {building}.', { building: lacks }) })),
        does(),
      ),
    );
  }

  function show(one, medal = null) {
    shown = one;
    for (const other of tree.querySelectorAll('.oak-medal')) {
      const on = other.getAttribute('data-leaf') === one.leaf.id;
      other.classList.toggle('is-on', on);
      other.setAttribute('aria-pressed', String(on));
    }
    medal?.classList.remove('is-fresh');
    drawCard();
  }

  // What a button asks the server for: the window as the Osada is after it,
  // also when it could not be done, as the page may be from before.
  const act = (button, action) =>
    withButton(button, async () => {
      try {
        apply(await action());
        playSound('collect');
      } catch (error) {
        await reload();
        throw error;
      } finally {
        draw();
      }
    });

  const take = (one) => async () => {
    const answer = await call('POST', '/api/settlement/oak', { leaf: one.leaf.id });
    fresh = one;
    return answer;
  };

  // What brings the next acorn nearest: an order, the week's and a wanted
  // poster, each a tap that leads there.
  function drawSoon() {
    const tiles = data().oak.soon.map((one) => {
      const art = one.kind === 'wanted' ? monsterSprite(one.monsterId) : orderArt(one.good);
      const picture = art?.matches('img') ? art : art?.querySelector('img');
      const label = one.kind === 'weekly' ? t('Zlecenie tygodnia: {name}', { name: one.name }) : one.kind === 'wanted' ? t('List gończy: {name}', { name: one.name }) : t('Zlecenie: {name}', { name: one.name });
      const said = `${label}. ${t('{percent}% żołędzia', { percent: formatDecimal(one.acorn) })}`;
      return h('button', { type: 'button', class: `oak-soon-tile${one.ready ? ' is-ready' : ''}`, 'aria-label': said, title: said, onClick: () => go(one.kind === 'wanted' ? 'board/wanted' : 'board') }, picture && sharp(picture), h('b', { text: `+${formatDecimal(one.acorn)}%` }));
    });
    fill(soon, tiles.length > 0 && h('section', { class: 'oak-soon' }, h('h3', { text: t('Co przyspieszy następny żołądź') }), h('div', {}, tiles)));
  }

  // A Bractwo's standing with its bar to the next one, and its reward while
  // one waits; a tap unfolds what the standing gives now and what the next
  // one adds.
  function standingRow(one) {
    const { panel, id, name, points, standing, perks, reward } = one;
    const { next } = standing;
    const share = next ? Math.max(0, Math.min(1, (points - standing.points) / (next.points - standing.points))) : 1;
    const list = (label, gives, more = '') => gives.length > 0 && h('div', { class: `settlement-standing-perks${more}` }, h('p', { class: 'settlement-standing-label', text: label }), h('ul', {}, gives.map((text) => h('li', { text }))));
    const gives = h('div', { class: 'oak-standing-gives' }, list(panel.now, perks.now), next && list(say(panel.next, { next: next.name }), perks.next, ' settlement-standing-perks--next'), h('p', { class: 'muted', text: panel.how }));
    gives.hidden = !unfolded.has(id);
    const head = h(
      'button',
      {
        type: 'button',
        class: 'oak-standing-head',
        'aria-expanded': unfolded.has(id),
        onClick: () => {
          gives.hidden = !gives.hidden;
          head.setAttribute('aria-expanded', String(!gives.hidden));
          if (gives.hidden) unfolded.delete(id);
          else unfolded.add(id);
        },
      },
      oakSprite(`seal-${id}`, 32),
      h('strong', { text: `${one.short ?? name}: ${standing.name}` }),
      h('small', { text: next ? t('{points} z {next}', { points: formatNumber(points), next: formatNumber(next.points) }) : t('najwyższy stopień') }),
      icon('chevron', { size: 14, className: 'oak-standing-chevron' }),
      h('span', { class: 'oak-bar', role: 'progressbar', 'aria-label': t('{name}: reputacja', { name }), 'aria-valuemin': standing.points, 'aria-valuemax': next?.points ?? standing.points, 'aria-valuenow': points }, h('i', { style: { width: `${share * 100}%` } })),
    );
    return h(
      'section',
      { class: `oak-standing${reward ? ' is-rewarded' : ''}`, 'data-standing': id, vars: { '--bough': COLOURS[id] } },
      head,
      reward &&
        h(
          'div',
          { class: 'oak-reward' },
          h('p', { text: say(reward.standings.length > 1 ? panel.rewards : panel.reward, { standings: listOf(reward.standings) }) }),
          h('ul', {}, reward.goods.map((good) => h('li', { title: good.name, 'aria-label': `${good.name}: ${formatNumber(good.count)}` }, h('span', { 'aria-hidden': 'true' }, rewardPicture(good)), h('b', { text: formatNumber(good.count) })))),
          h('button', { type: 'button', class: 'button button--world', text: panel.claim, onClick: (event) => act(event.currentTarget, claim(one)) }),
        ),
      gives,
    );
  }

  const claim = ({ id, panel }) => async () => {
    const answer = await call('POST', '/api/settlement/brotherhoods/reward', { brotherhood: id });
    toast(say(panel.claimed, { list: answer.reward.goods.map((good) => `${good.name} ×${formatNumber(good.count)}`).join(', ') }));
    return answer;
  };

  function drawStandings() {
    const { brotherhoods, brotherhoodsPanel: panel } = data();
    fill(standings, GUILDS.map((id) => standingRow({ ...brotherhoods.find((one) => one.id === id), panel })));
  }

  function draw() {
    const { opensAt } = data().oak;
    tree.classList.toggle('is-asleep', Boolean(opensAt));
    if (opensAt) drawAsleep(opensAt);
    else {
      shown ??= first();
      drawTree();
      drawCard();
      drawSoon();
    }
    drawStandings();
  }

  draw();
  openSheet(h('h2', { class: 'sheet-title', text: t('Dąb Bractw') }), h('div', { class: 'oak-window' }, tree, h('div', { class: 'oak-words' }, card, soon, standings)));
}
