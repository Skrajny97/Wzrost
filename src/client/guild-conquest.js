// Podbój, the Ziemie Niczyje of the new Gildia (1415–1428; CONQUEST, the
// server's features.js; data/guilds.json `conquest`; src/server/conquest.js),
// on its own page (#/podboj), for the mock-ups the author rates before it is
// built: the map from PixelLab (1423 A) with its nine territories, each with
// a plate of its name and a pip for every copy (free, the character's
// guild's or another guild's); a tap on one shows its copies (I, II, …):
// who holds each and how long it has left on its 24 h clock (1428 B), the
// guild's own bar of a free one's guardian and the attacks left (1425 A),
// the three defenders' echoes of another guild's with "Wyzwij" and those
// broken (1426 A), and the loot at the character's level, an hour and the
// bonus after 12 hours in a row (1424 A). Under the map, the guild's part:
// its territories with their hours and what the members have collected so
// far, its free slot and the chests of holds ended. On a phone a territory
// opens in a sheet; on a computer the board fits the screen's height and
// the territory takes the panel beside it, where the guild's part is
// otherwise. The server's answer is made up; every button answers that
// this is a mock-up.

import { conquestArt, cropSprite, fishSprite, goldArt, herbSprite, materialSprite, mineralSprite, monsterSprite, portraitFace, resourceArt, scrollArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { formatDecimal, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { desktopLayout, onLayoutChange } from './layout-mode.js';
import { dayPart } from './scenes.js';
import { lockedScreen } from './screens/locked.js';
import { call, isUnlocked, serverNow, state } from './state.js';
import { guildTag, howItWorks, openSheet, toast } from './ui.js';

const BOARD_WIDTH = 320;
const BOARD_HEIGHT = 512;
const HOUR = 3600000;
// On a computer: the room left beside the board for the panel, and the gap.
const SIDE_MIN = 340;
const SIDE_GAP = 20;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : whole));
const roman = (copy) => ROMAN[copy - 1] ?? String(copy);
const span = (ms) => formatMinutes(Math.max(1, Math.round(ms / 60000)));
// A count of loot: whole from 10 up, else to a tenth (two places under 0.1).
const amount = (value) => (value >= 10 ? formatNumber(Math.round(value)) : value >= 0.1 ? formatDecimal(Math.round(value * 10) / 10) : formatDecimal(Math.round(value * 100) / 100));

// Pieces of loot in words: "9 × Kwarc", and gold as its number beside its
// coin.
const pieceText = (entry, count, format = formatNumber) => (entry.kind === 'gold' ? format(count) : `${format(count)} × ${entry.name}`);

// A territory's state for the character: free (the System's), its guild's
// or another guild's.
const stateOf = (territory) => (!territory.holder ? 'free' : territory.holder.own ? 'ours' : 'theirs');

// A piece of the map as a small picture: the territory's place on it, cut
// out by the map as a background (its area, data/guilds.json), `size` px
// across its longer side.
function thumb(kind, size) {
  const art = conquestArt(state.content.conquest.art);
  const [left, top, right, bottom] = kind.area;
  const scale = size / Math.max(right - left, bottom - top);
  const box = h('span', { class: 'conquest-thumb', 'aria-hidden': 'true' });
  box.style.width = `${Math.round((right - left) * scale)}px`;
  box.style.height = `${Math.round((bottom - top) * scale)}px`;
  if (art) {
    box.style.backgroundImage = `url("${art}")`;
    box.style.backgroundSize = `${BOARD_WIDTH * scale}px ${BOARD_HEIGHT * scale}px`;
    box.style.backgroundPosition = `${-left * scale}px ${-top * scale}px`;
  }
  return box;
}

// The picture of a piece of loot (src/server/conquest.js, conquestLoot).
function lootArt(entry) {
  const art =
    entry.kind === 'gold'
      ? goldArt(32)
      : entry.kind === 'resource'
        ? resourceArt(entry.id, 32)
        : entry.kind === 'scroll'
          ? scrollArt(entry.id, 32)
          : entry.kind === 'herb'
            ? herbSprite(entry.id)
            : entry.kind === 'fish'
              ? fishSprite(entry.id)
              : entry.kind === 'crop'
                ? cropSprite(entry.id)
                : entry.kind === 'mineral'
                  ? mineralSprite(entry.id)
                  : entry.id && materialSprite(entry.id);
  return h('span', { class: 'conquest-loot-art', 'aria-hidden': 'true' }, art ?? icon('pouch', { size: 20 }));
}

// The odds of the rare bonus piece, each rarity in its colour: "epicka 60%".
function oddsLine(odds) {
  const rarities = state.content.rarities ?? [];
  return odds.flatMap(({ rarity, share }, index) => {
    const known = rarities.find((one) => one.id === rarity);
    const word = h('span', { class: 'conquest-odds', text: `${known?.forms?.f ?? known?.name ?? rarity} ${formatNumber(Math.round(share * 100))}%` });
    if (known?.color) word.style.color = known.color;
    return index > 0 ? [', ', word] : [word];
  });
}

export function mountConquest(container, context) {
  if (!isUnlocked('community')) return lockedScreen('community', 'Gildia')(container, context);
  const rules = state.content.conquest;
  const texts = rules.texts;
  const kinds = rules.kinds;
  const kindById = new Map(kinds.map((kind) => [kind.id, kind]));
  let view = null;
  // The territory shown in the computer's panel, or null for the guild's part.
  let shown = null;
  let ticker = null;

  const mock = () => toast(texts.mock);
  const copiesOf = (kindId) => view.territories.filter((territory) => territory.kind === kindId).sort((a, b) => a.copy - b.copy);
  const ownOf = (kindId) => view.territories.some((territory) => territory.kind === kindId && territory.holder?.own);

  // --- The board --------------------------------------------------------

  // A territory's place on the map: its area tapped, its plate under it
  // with its name and a pip for every copy.
  function place(kind) {
    const copies = copiesOf(kind.id);
    const count = (which) => copies.filter((territory) => stateOf(territory) === which).length;
    const [left, top, right, bottom] = kind.area;
    const label = filled(texts.plate, { name: kind.name, count: copies.length, free: count('free'), ours: count('ours') });
    const button = h(
      'button',
      {
        type: 'button',
        class: `conquest-place${ownOf(kind.id) ? ' conquest-place--ours' : ''}${shown === kind.id ? ' conquest-place--shown' : ''}`,
        'data-kind': kind.id,
        'aria-label': label,
        onClick: () => openTerritory(kind.id),
      },
      h(
        'span',
        { class: 'conquest-plate', 'aria-hidden': 'true' },
        h('span', { class: 'conquest-plate-name', text: kind.name }),
        h(
          'span',
          { class: 'conquest-pips' },
          copies.map((territory) => h('span', { class: `conquest-pip conquest-pip--${stateOf(territory)}`, title: roman(territory.copy) })),
        ),
      ),
    );
    button.style.left = `${(left / BOARD_WIDTH) * 100}%`;
    button.style.top = `${(top / BOARD_HEIGHT) * 100}%`;
    button.style.width = `${((right - left) / BOARD_WIDTH) * 100}%`;
    button.style.height = `${((bottom - top) / BOARD_HEIGHT) * 100}%`;
    return button;
  }

  function board() {
    const art = conquestArt(rules.art);
    return h(
      'div',
      { class: `conquest-map conquest-map--${dayPart()}`, role: 'group', 'aria-label': texts.board },
      art && h('img', { class: 'conquest-map-ground', src: art, alt: '', decoding: 'async', draggable: 'false' }),
      kinds.map(place),
    );
  }

  const legend = () =>
    h(
      'p',
      { class: 'conquest-legend' },
      ['free', 'ours', 'theirs'].map((which) => h('span', { class: 'conquest-legend-item' }, h('span', { class: `conquest-pip conquest-pip--${which}` }), texts.legend[which])),
    );

  // The guild's territories and the character's attacks, over the board.
  function status() {
    if (!view.guild) return h('p', { class: 'conquest-status muted', text: texts.noGuild });
    return h(
      'div',
      { class: 'conquest-status' },
      h('span', { class: 'conquest-status-item' }, icon('banner', { size: 16 }), filled(texts.held, { held: view.held, max: rules.maxHeld })),
      h('span', { class: 'conquest-status-item' }, icon('swords', { size: 16 }), filled(texts.attacksLeft, { left: view.attacks.left, perDay: view.attacks.perDay })),
    );
  }

  // --- A territory ------------------------------------------------------

  // A held copy's clock: how long it has been held and how long it has left
  // of its 24 hours.
  function clockLines(territory, now) {
    return [
      h('p', { class: 'conquest-copy-line', text: filled(territory.holder.own ? texts.ownSince : texts.heldSince, { time: span(now - territory.since) }) }),
      h('p', { class: 'conquest-copy-line', text: filled(texts.endsIn, { time: span(territory.endsAt - now) }) }),
    ];
  }

  // The 24 hours of a held copy as a bar, with the mark of the bonus at 12.
  function holdBar(territory, now) {
    const share = Math.max(0, Math.min(1, (now - territory.since) / (territory.endsAt - territory.since)));
    const fill = h('span', { class: 'conquest-hold-fill' });
    fill.style.width = `${share * 100}%`;
    const mark = h('span', { class: 'conquest-hold-mark' });
    mark.style.left = `${((territory.bonusAt - territory.since) / (territory.endsAt - territory.since)) * 100}%`;
    const reached = now >= territory.bonusAt;
    return h(
      'div',
      { class: 'conquest-hold' },
      h('span', { class: 'conquest-hold-track', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 24, 'aria-valuenow': Math.floor((now - territory.since) / HOUR) }, fill, mark),
      h('span', { class: `conquest-hold-bonus${reached ? ' conquest-hold-bonus--reached' : ''}`, text: reached ? texts.bonusReached : filled(texts.bonusIn, { time: span(territory.bonusAt - now) }) }),
    );
  }

  // The guardian of a free copy and the guild's own bar of it.
  function guardianPart(territory) {
    const { guardian } = territory;
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${guardian.maxHp > 0 ? Math.max(0, Math.min(1, guardian.hp / guardian.maxHp)) * 100 : 0}%`;
    const disabled = !view.guild || view.attacks.left === 0;
    return [
      h(
        'div',
        { class: 'conquest-guardian' },
        h('span', { class: 'conquest-guardian-art' }, monsterSprite(guardian.monsterId)),
        h(
          'div',
          { class: 'conquest-guardian-who' },
          h('p', { class: 'conquest-guardian-name', text: filled(texts.guardian, { name: guardian.name }) }),
          h('p', { class: 'muted', text: filled(texts.level, { level: guardian.level }) }),
        ),
      ),
      h(
        'div',
        { class: 'meter meter--hp conquest-bar' },
        h('div', { class: 'meter-label' }, h('span', { text: texts.bar }), h('span', { class: 'meter-value', text: filled(texts.barLine, { hp: formatNumber(guardian.hp), max: formatNumber(guardian.maxHp) }) })),
        h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': texts.bar, 'aria-valuemin': 0, 'aria-valuemax': guardian.maxHp, 'aria-valuenow': guardian.hp }, bar),
      ),
      h('p', { class: 'conquest-note muted', text: texts.race }),
      view.guild && h('p', { class: 'conquest-attacks', text: [filled(texts.attacksLeft, { left: view.attacks.left, perDay: view.attacks.perDay }), texts.newAttacks].join('. ') }),
      h('button', { type: 'button', class: 'button button--system conquest-act', text: texts.attack, disabled, onClick: mock }),
    ];
  }

  // Why the character's guild cannot challenge a copy, or null.
  function challengeBlock(territory, now) {
    if (!view.guild) return texts.noGuild;
    if (territory.shieldUntil > now) return texts.shielded;
    if (ownOf(territory.kind)) return texts.kindTaken;
    if (view.held >= rules.maxHeld) return filled(texts.full, { max: rules.maxHeld });
    return null;
  }

  // The three defenders' echoes of a held copy: another guild's with
  // "Wyzwij" and those the character's guild has broken; its own as they
  // stand.
  function defendersPart(territory, now) {
    const own = territory.holder.own;
    const blocked = own ? null : challengeBlock(territory, now);
    const broken = territory.defenders.filter((echo) => echo.broken).length;
    return h(
      'div',
      { class: 'conquest-defenders' },
      h('h4', { class: 'conquest-subtitle', text: own ? texts.ownDefenders : texts.defenders }),
      h('p', { class: 'conquest-note muted', text: own ? texts.ownDefendersLead : texts.defendersLead }),
      h(
        'ul',
        { class: 'conquest-echoes' },
        territory.defenders.map((echo) =>
          h(
            'li',
            { class: `conquest-echo${echo.broken ? ' conquest-echo--broken' : ''}` },
            h('span', { class: 'conquest-echo-face' }, portraitFace(echo.classId, echo.appearance, { skin: echo.skin, evolution: echo.evolution }) ?? icon('person', { size: 20 })),
            h('span', { class: 'conquest-echo-who' }, h('span', { class: 'conquest-echo-name', text: echo.name }), h('span', { class: 'conquest-echo-level muted', text: filled(texts.level, { level: echo.level }) })),
            own
              ? null
              : echo.broken
                ? h('span', { class: 'conquest-echo-broken' }, icon('check', { size: 14 }), texts.broken)
                : h('button', { type: 'button', class: 'button button--system button--small conquest-challenge', text: texts.challenge, disabled: Boolean(blocked), onClick: mock }),
          ),
        ),
      ),
      !own && h('p', { class: 'conquest-copy-line', text: filled(texts.brokenCount, { broken, total: territory.defenders.length }) }),
      blocked && h('p', { class: 'conquest-note conquest-note--blocked', text: blocked }),
    );
  }

  function copyPart(territory, now) {
    const which = stateOf(territory);
    const kind = kindById.get(territory.kind);
    const holder =
      which === 'free'
        ? h('span', { class: 'conquest-holder', text: texts.system })
        : which === 'ours'
          ? h('span', { class: 'conquest-holder' }, texts.yours, ' ', guildTag(territory.holder.tag))
          : h('span', { class: 'conquest-holder' }, guildTag(territory.holder.tag), ' ', territory.holder.name);
    const shielded = which !== 'free' && territory.shieldUntil > now;
    return h(
      'li',
      { class: `conquest-copy conquest-copy--${which}` },
      h(
        'div',
        { class: 'conquest-copy-head' },
        h('span', { class: `conquest-pip conquest-pip--${which}`, 'aria-hidden': 'true' }),
        h('h3', { class: 'conquest-copy-title', text: `${kind.name} ${roman(territory.copy)}` }),
        holder,
      ),
      shielded && h('p', { class: 'conquest-shield' }, icon('shield', { size: 14 }), filled(texts.shield, { time: span(territory.shieldUntil - now) })),
      which === 'free' ? guardianPart(territory) : [clockLines(territory, now), which === 'ours' && holdBar(territory, now), defendersPart(territory, now)],
    );
  }

  // The loot of a kind at the character's level: an hour and a whole day,
  // and the bonus after bonusHours in a row.
  function lootPart(kind) {
    const loot = view.loot[kind.id];
    const { bonus } = loot;
    return h(
      'section',
      { class: 'conquest-loot' },
      h('h4', { class: 'conquest-subtitle', text: texts.hourly }),
      h(
        'table',
        { class: 'conquest-loot-table' },
        h('thead', {}, h('tr', {}, h('th', { scope: 'col' }), h('th', { scope: 'col', text: texts.perHour }), h('th', { scope: 'col', text: texts.perDay }))),
        h(
          'tbody',
          {},
          loot.hourly.map((entry) =>
            h(
              'tr',
              {},
              h('th', { scope: 'row' }, h('span', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: entry.name }))),
              h('td', { text: amount(entry.count) }),
              h('td', { text: amount(entry.count * rules.holdHours) }),
            ),
          ),
        ),
      ),
      h('p', { class: 'conquest-note muted', text: filled(texts.levelNote, { level: view.level }) }),
      h(
        'div',
        { class: 'conquest-bonus' },
        h('h4', { class: 'conquest-subtitle', text: filled(texts.bonus, { hours: rules.bonusHours }) }),
        bonus.rare && [h('p', {}, filled(texts.bonusRare, { odds: '' }), oddsLine(bonus.rare)), !bonus.rare.some((one) => one.rarity === 'mythic') && h('p', { class: 'conquest-note muted', text: texts.rareLater })],
        bonus.items && h('ul', { class: 'conquest-bonus-items' }, bonus.items.map((entry) => h('li', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: pieceText(entry, entry.count) })))),
        bonus.hours &&
          h(
            'p',
            { class: 'conquest-loot-name' },
            lootArt(loot.hourly[0]),
            h('span', { text: `${filled(texts.bonusHours, { hours: bonus.hours })}: ${loot.hourly.map((entry) => pieceText(entry, entry.count * bonus.hours, amount)).join(', ')}` }),
          ),
      ),
    );
  }

  // A territory: its picture, name and loot in words, its copies and its
  // loot at the character's level.
  function territoryPart(kindId, { back = false } = {}) {
    const kind = kindById.get(kindId);
    const now = serverNow();
    return h(
      'div',
      { class: 'conquest-territory' },
      back && h('button', { type: 'button', class: 'link-button conquest-back-panel', onClick: () => showPanel(null) }, icon('back', { size: 16 }), texts.summary),
      h(
        'div',
        { class: 'conquest-territory-head' },
        thumb(kind, 72),
        h('div', { class: 'conquest-territory-who' }, h('h2', { class: 'card-title', text: kind.name }), h('p', { class: 'muted', text: kind.description }), h('p', { class: 'conquest-territory-loot', text: filled(texts.loot, { loot: kind.loot }) })),
      ),
      h(
        'ul',
        { class: 'conquest-copies' },
        copiesOf(kindId).map((territory) => copyPart(territory, now)),
      ),
      lootPart(kind),
    );
  }

  // --- The guild's part -----------------------------------------------------

  // What the members have collected of a held copy so far: its hours times
  // an hour's loot, whole pieces.
  const collected = (territory, now) => {
    const hours = Math.floor((now - territory.since) / HOUR);
    return view.loot[territory.kind].hourly.map((entry) => ({ ...entry, count: Math.floor(entry.count * hours) })).filter((entry) => entry.count > 0);
  };

  function summary() {
    const now = serverNow();
    const held = view.territories.filter((territory) => territory.holder?.own);
    const free = Math.max(0, rules.maxHeld - held.length);
    const [lead, ...rest] = texts.how;
    return h(
      'section',
      { class: 'card conquest-summary', 'aria-labelledby': 'conquest-summary-title' },
      h('h2', { class: 'card-title', id: 'conquest-summary-title', text: texts.summary }),
      !view.guild && h('p', { class: 'muted', text: texts.noGuild }),
      view.guild && [
        h(
          'ul',
          { class: 'conquest-slots' },
          held.map((territory) => {
            const kind = kindById.get(territory.kind);
            const got = collected(territory, now);
            return h(
              'li',
              { class: 'conquest-slot' },
              h('button', { type: 'button', class: 'conquest-slot-thumb', 'aria-label': `${kind.name} ${roman(territory.copy)}`, onClick: () => openTerritory(territory.kind) }, thumb(kind, 56)),
              h(
                'div',
                { class: 'conquest-slot-body' },
                h('h3', { class: 'conquest-copy-title', text: `${kind.name} ${roman(territory.copy)}` }),
                clockLines(territory, now),
                holdBar(territory, now),
                got.length > 0 &&
                  h(
                    'div',
                    { class: 'conquest-collected' },
                    h('span', { class: 'conquest-collected-title', text: texts.collected }),
                    h('span', { class: 'conquest-collected-items' }, got.map((entry) => h('span', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: pieceText(entry, entry.count) })))),
                  ),
              ),
            );
          }),
          Array.from({ length: free }, () => h('li', { class: 'conquest-slot conquest-slot--free' }, h('span', { class: 'conquest-slot-empty', 'aria-hidden': 'true' }, icon('plus', { size: 18 })), h('div', { class: 'conquest-slot-body' }, h('h3', { class: 'conquest-copy-title', text: texts.slotFree }), h('p', { class: 'conquest-copy-line muted', text: texts.slotFreeLine })))),
        ),
        view.chests.length > 0 &&
          h(
            'div',
            { class: 'conquest-chests' },
            h('h3', { class: 'conquest-subtitle', text: texts.chests }),
            view.chests.map((chest) => {
              const kind = kindById.get(chest.kind);
              return h(
                'div',
                { class: 'conquest-chest' },
                h('p', { class: 'conquest-chest-line', text: filled(texts.chestLine, { territory: `${kind.name} ${roman(chest.copy)}`, hours: chest.hours }) }),
                h('p', { class: 'conquest-collected-items' }, chest.contents.map((entry) => h('span', { class: 'conquest-loot-name' }, lootArt(entry), h('span', { text: pieceText(entry, Math.floor(entry.count)) })))),
                h('button', { type: 'button', class: 'button button--system button--small', text: texts.chestOpen, onClick: mock }),
              );
            }),
          ),
      ],
      howItWorks(lead, rest),
    );
  }

  // --- The page ---------------------------------------------------------------

  const panel = h('div', { class: 'conquest-panel' });
  function showPanel(kindId) {
    shown = kindId;
    fill(panel, kindId ? territoryPart(kindId, { back: true }) : summary());
    for (const element of container.querySelectorAll('.conquest-place')) element.classList.toggle('conquest-place--shown', element.dataset.kind === kindId);
  }

  // A territory: on a computer in the panel beside the board, on a phone in
  // a sheet over the page.
  function openTerritory(kindId) {
    if (!desktopLayout()) {
      openSheet(territoryPart(kindId));
      return;
    }
    showPanel(kindId);
    // The panel's top in sight when the page was scrolled past it.
    const bar = document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0;
    const top = panel.getBoundingClientRect().top;
    if (top < bar) window.scrollBy(0, top - bar - 12);
  }

  function render() {
    const heading = h('div', { class: 'page-heading conquest-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: texts.title }), h('p', { class: 'page-subtitle', text: texts.lead }));
    fill(
      container,
      h('a', { class: 'link-button guild-back', href: '#/gildia' }, icon('back', { size: 16 }), t('Gildia')),
      h('div', { class: 'conquest-view' }, h('div', { class: 'conquest-head' }, heading, status()), h('div', { class: 'conquest-board' }, board(), legend()), panel),
    );
    showPanel(desktopLayout() ? shown : null);
    fitBoard();
  }

  // A plate by the map's edge moves inwards, so its name shows whole, as the
  // Osada's names do (--plate-shift, styles.css).
  function keepPlates() {
    const map = container.querySelector('.conquest-map');
    if (!map) return;
    const box = map.getBoundingClientRect();
    const margin = 3;
    for (const plate of map.querySelectorAll('.conquest-plate')) {
      plate.style.setProperty('--plate-shift', '0px');
      const rect = plate.getBoundingClientRect();
      const shift = rect.left < box.left + margin ? box.left + margin - rect.left : rect.right > box.right - margin ? box.right - margin - rect.right : 0;
      plate.style.setProperty('--plate-shift', `${Math.round(shift)}px`);
    }
  }

  // On a computer the board fits the screen's height, shrunk evenly, with
  // SIDE_MIN beside it, as the Osada's.
  function fitBoard() {
    const viewBox = container.querySelector('.conquest-view');
    const map = container.querySelector('.conquest-map');
    if (viewBox && map && desktopLayout()) {
      const page = container.closest('.screen--game');
      const below = (page ? parseFloat(getComputedStyle(page).paddingBottom) || 0 : 0) + 40;
      const room = window.innerHeight - (viewBox.getBoundingClientRect().top + window.scrollY) - below;
      const beside = viewBox.clientWidth - SIDE_GAP - SIDE_MIN;
      viewBox.style.setProperty('--board-fit', `${Math.floor(Math.max(288, Math.min((room * BOARD_WIDTH) / BOARD_HEIGHT, beside)))}px`);
    }
    // The plates once the board has its size.
    requestAnimationFrame(keepPlates);
  }

  fill(container, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  call('GET', '/api/guild/conquest')
    .then((data) => {
      view = data.conquest;
      render();
      // The plates' letters come with the fonts.
      document.fonts?.ready.then(fitBoard);
      // The clocks move on by the minute.
      ticker = setInterval(() => showPanel(desktopLayout() ? shown : null), 60000);
    })
    .catch((error) => fill(container, h('p', { class: 'muted', text: error.message })));
  const stopLayout = onLayoutChange(() => view && render());
  window.addEventListener('resize', fitBoard);
  return {
    unmount() {
      clearInterval(ticker);
      stopLayout();
      window.removeEventListener('resize', fitBoard);
    },
  };
}
