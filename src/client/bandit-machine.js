// The Jednoręki bandyta's machine on its page (casino.js, #350; the author,
// 15.12.2026: „Trzeba będzie zrobić też odpowiednie animacje do tego.
// Najlepiej żebyś je chyba robił ręcznie, albo kodem”): drawn by code
// around three pictures of PixelLab (data/settlement.json, casino.show.bandit),
// the crest on top, the lever at the right and the coin tray below.
//
// The cabinet holds the window of three reels, three creatures' pictures
// each (the server's strips, casino.bandit.reels), with the lines' numbers
// at its sides, lit for the lines played, and under it the paytable on a
// plate of glass. The lever is the spin (1862, the author: „można by kręcić
// klikając wajchę”): while a spin can go its ball glows and now and then it
// dips a little, as if asking to be pulled. A spin pulls the lever, and the
// reels run down their strips, each a turn or more, and stop one after
// another, the left first, each with a little bounce, on the stops the
// server gave. Then each winning line is drawn across the window in gold and
// its pictures pulse, and coins fall into the tray, more of them for a
// bigger win, with the win's gold on a plate over it; a big win (bigWin
// times the spin's stake or more) flashes the whole machine and its plate
// glows. A tap on the reels while they run stops them at once.
//
// The machine is made once for the page and kept while the page redraws
// (casino.js), so a spin goes on whatever redraws the page meanwhile.

import { goldArt, monsterSprite, salonArt } from './art.js';
import { h } from './dom.js';
import { motionOn } from './motion.js';
import { playSound } from './sound.js';

const SVG = 'http://www.w3.org/2000/svg';

// A whole place of a strip, round its length.
const round = (index, length) => ((index % length) + length) % length;

export function banditMachine(bandit, show, { pull = () => {} } = {}) {
  const { reels, lines, symbols } = bandit;
  const art = show.bandit;
  const wild = symbols.find((one) => one.wild)?.monster;
  const nameOf = Object.fromEntries(symbols.map((one) => [one.monster, one.name]));
  // Where each reel stands: at first anywhere.
  let stops = reels.map((strip) => Math.floor(Math.random() * strip.length));
  // The run going on, which a tap or the page's end finishes.
  let running = null;

  const cell = (monster, highlight = false) =>
    h('div', { class: `bandit-cell${monster === wild ? ' bandit-cell--wild' : ''}${highlight ? ' bandit-cell--win' : ''}` }, monsterSprite(monster));

  // A reel standing at `stop`: its picture before the one above and after
  // the one below too, for the bounce and the pull back at a spin's start.
  const strips = reels.map(() => h('div', { class: 'bandit-strip' }));
  const place = (strip, shift, count) => {
    strip.style.transform = `translateY(${(-shift / count) * 100}%)`;
  };
  function stand(index, stop) {
    const strip = reels[index];
    strips[index].replaceChildren(...[-2, -1, 0, 1, 2].map((shift) => cell(strip[round(stop + shift, strip.length)])));
    place(strips[index], 1, 5);
  }
  reels.forEach((strip, index) => stand(index, stops[index]));

  // The lines' numbers at the window's sides: each line's at the row it
  // starts in on the left and ends in on the right, two in a row one over
  // the other.
  const marks = [];
  const side = (end) => {
    const column = h('div', { class: `bandit-marks bandit-marks--${end}` });
    [0, 1, 2].forEach((row) => {
      const here = lines.map((rows, line) => ({ line, row: end === 'left' ? rows[0] : rows[2] })).filter((one) => one.row === row);
      column.append(
        h(
          'div',
          { class: 'bandit-mark-row' },
          here.map(({ line }) => {
            const mark = h('span', { class: 'bandit-mark', text: String(line + 1), 'aria-hidden': 'true' });
            marks.push({ line, mark });
            return mark;
          }),
        ),
      );
    });
    return column;
  };

  // The winning lines over the window, drawn through the middles of their
  // pictures from edge to edge.
  const overlay = document.createElementNS(SVG, 'svg');
  overlay.setAttribute('class', 'bandit-lines');
  overlay.setAttribute('viewBox', '0 0 300 300');
  overlay.setAttribute('preserveAspectRatio', 'none');
  overlay.setAttribute('aria-hidden', 'true');
  const middle = (row) => 50 + row * 100;
  function drawLines(wins) {
    overlay.replaceChildren(
      ...wins.map(({ line }, order) => {
        const rows = lines[line];
        const path = document.createElementNS(SVG, 'polyline');
        path.setAttribute('points', `0,${middle(rows[0])} 50,${middle(rows[0])} 150,${middle(rows[1])} 250,${middle(rows[2])} 300,${middle(rows[2])}`);
        path.setAttribute('pathLength', '1');
        path.setAttribute('class', 'bandit-line');
        path.style.animationDelay = `${order * 0.22}s`;
        return path;
      }),
    );
  }

  const window_ = h('div', { class: 'bandit-reels', role: 'img' }, strips.map((strip) => h('div', { class: 'bandit-reel' }, strip)), overlay);
  const glass = h(
    'div',
    { class: 'bandit-pays' },
    [...symbols].reverse().map((one) =>
      h(
        'div',
        { class: `bandit-pay${one.wild ? ' bandit-pay--wild' : ''}`, title: `${one.name}: ×${one.pays}` },
        monsterSprite(one.monster),
        h('span', { text: `×${one.pays}` }),
      ),
    ),
  );
  const coins = h('div', { class: 'bandit-coins', 'aria-hidden': 'true' });
  const plate = h('p', { class: 'bandit-plate', 'aria-hidden': 'true' });
  const flash = h('div', { class: 'bandit-flash', 'aria-hidden': 'true' });
  const rod = h('img', { class: 'bandit-lever-rod', src: salonArt(art.lever), alt: '', draggable: 'false' });
  const hub = h('img', { class: 'bandit-lever-hub', src: salonArt(art.lever), alt: '', draggable: 'false' });
  const lever = h('button', { type: 'button', class: 'bandit-lever', 'data-guide': 'casino-bandit-lever', onClick: () => pull() }, rod, hub);
  const element = h(
    'div',
    { class: 'bandit', 'data-guide': 'casino-bandit-machine' },
    h('img', { class: 'bandit-crest', src: salonArt(art.crest), alt: '', draggable: 'false' }),
    h('div', { class: 'bandit-cabinet' }, h('div', { class: 'bandit-face' }, h('div', { class: 'bandit-window' }, side('left'), window_, side('right')), glass), flash),
    lever,
    h('div', { class: 'bandit-tray' }, h('img', { src: salonArt(art.tray), alt: '', draggable: 'false' }), coins, plate),
  );
  // The lever turns down about its hub's middle; the hub stays.
  const [px, py] = art.pivot;
  const sized = () => {
    if (!rod.naturalHeight) return;
    const hubAt = `${(art.hub / rod.naturalHeight) * 100}%`;
    rod.style.clipPath = `inset(0 0 calc(100% - ${hubAt}) 0)`;
    hub.style.clipPath = `inset(${hubAt} 0 0 0)`;
    rod.style.transformOrigin = `${(px / rod.naturalWidth) * 100}% ${(py / rod.naturalHeight) * 100}%`;
  };
  rod.addEventListener('load', sized);
  sized();
  // The pull done, the lever free again to dip while it waits.
  rod.addEventListener('animationend', (event) => {
    if (event.animationName === 'bandit-pull') lever.classList.remove('bandit-lever--pull');
  });

  // The picture names for a reader: the middle row from the left.
  const describe = () => {
    window_.setAttribute('aria-label', reels.map((strip, index) => nameOf[strip[stops[index]]] ?? strip[stops[index]]).join(', '));
  };
  describe();

  // The lines played lit at the sides.
  function setLines(count) {
    for (const { line, mark } of marks) mark.classList.toggle('bandit-mark--on', line < count);
  }

  // The lever's words for a reader (what a pull costs, or that the gold is
  // short), and whether a pull can go now: then its ball glows.
  function setLever({ label, ready }) {
    lever.setAttribute('aria-label', label);
    lever.title = label;
    lever.classList.toggle('bandit-lever--ready', ready);
  }

  // The last spin's look taken away: no lines, no pulsing pictures.
  function clear() {
    overlay.replaceChildren();
    element.classList.remove('bandit--won', 'bandit--big');
    plate.classList.remove('bandit-plate--on', 'bandit-plate--big');
    for (const { mark } of marks) mark.classList.remove('bandit-mark--win');
    window_.querySelectorAll('.bandit-cell--win').forEach((one) => one.classList.remove('bandit-cell--win'));
  }

  // A spin's end shown: its winning lines drawn and their pictures pulsing,
  // their numbers lit, coins into the tray, the flash for a big win.
  function showWins(wins, big, prize) {
    drawLines(wins);
    if (prize) {
      plate.textContent = prize;
      plate.classList.add('bandit-plate--on');
      plate.classList.toggle('bandit-plate--big', big);
    }
    const won = new Set(wins.map((one) => one.line));
    for (const { line, mark } of marks) mark.classList.toggle('bandit-mark--win', won.has(line));
    for (const { line } of wins) {
      lines[line].forEach((row, index) => {
        // The standing strip's pictures: the window's rows are its 2nd to 4th.
        strips[index].children[row + 1]?.classList.add('bandit-cell--win');
      });
    }
    element.classList.toggle('bandit--won', wins.length > 0);
    element.classList.toggle('bandit--big', big);
    if (wins.length === 0 || !motionOn()) return;
    const many = big ? 18 : Math.min(10, 3 + wins.length * 2);
    coins.replaceChildren(
      ...Array.from({ length: many }, (_, index) => {
        const coin = h('span', { class: 'bandit-coin' }, goldArt(16));
        coin.style.setProperty('--x', `${Math.round((Math.random() - 0.5) * 60)}%`);
        coin.style.animationDelay = `${index * 0.07}s`;
        return coin;
      }),
    );
  }

  // The lever pulled down and let go.
  function pullLever() {
    if (!motionOn()) return;
    lever.classList.remove('bandit-lever--pull');
    // A frame between, so the pull plays again at every spin.
    void lever.offsetWidth;
    lever.classList.add('bandit-lever--pull');
  }

  // A spin to `target` (each reel's stop): the reels run and stop one after
  // another; resolves when the last stands, its winning lines shown and the
  // win's gold (`prize`, as words) on the plate. With the game's animations
  // off, at once.
  function spin(target, { wins = [], big = false, prize = null } = {}) {
    clear();
    coins.replaceChildren();
    if (!motionOn()) {
      stops = [...target];
      reels.forEach((strip, index) => stand(index, stops[index]));
      describe();
      showWins(wins, big, prize);
      return Promise.resolve();
    }
    pullLever();
    playSound(show.sounds.spin);
    element.classList.add('bandit--spinning');
    const { seconds, stagger, spin: least } = art;
    const motions = reels.map((strip, index) => {
      const from = stops[index];
      const to = target[index];
      const duration = (seconds + index * stagger) * 1000;
      // At least `least` pictures by, more for a reel that runs longer, and
      // as many as bring it from where it stands to its stop.
      const want = Math.round((least * duration) / (seconds * 1000));
      let travel = round(from - to, strip.length);
      while (travel < want) travel += strip.length;
      // The strip from two above the stop down to two below where it stands.
      const count = travel + 5;
      strips[index].replaceChildren(...Array.from({ length: count }, (_, at) => cell(strip[round(to - 2 + at, strip.length)])));
      const at = (shift) => `translateY(${(-shift / count) * 100}%)`;
      place(strips[index], 1, count);
      const motion = strips[index].animate(
        [
          { transform: at(travel + 1), easing: 'ease-out' },
          { transform: at(travel + 1.3), offset: 0.05, easing: 'cubic-bezier(0.32, 0, 0.18, 1)' },
          { transform: at(0.8), offset: 0.92, easing: 'ease-in-out' },
          { transform: at(1) },
        ],
        { duration },
      );
      return motion.finished.then(
        () => {
          stand(index, to);
          playSound('tick');
        },
        () => stand(index, to),
      );
    });
    stops = [...target];
    const all = Promise.all(motions).then(() => {
      element.classList.remove('bandit--spinning');
      describe();
      showWins(wins, big, prize);
      running = null;
    });
    running = { finish: () => strips.forEach((strip) => strip.getAnimations().forEach((one) => one.finish())) };
    return all;
  }

  // A tap on the running reels stops them at once.
  window_.addEventListener('click', () => running?.finish());

  return {
    element,
    setLines,
    setLever,
    spin,
    // Whether the reels run now.
    get running() {
      return running !== null;
    },
    finish: () => running?.finish(),
  };
}
