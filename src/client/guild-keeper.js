// The Opiekun Grodu on the guild's page (src/server/guild-keeper.js; DECISIONS.md,
// „Opiekun Grodu”; the author, 30.12.2026: „każda gildia na początku modułu miała
// jajko. Można z tego zrobić takie zaawansowane Tamagotchi”): the guild's own beast
// in its home, how it feels and what it asks for, its needs with a button each, the
// helps the character has left, how it grows and what the guild has from it, its
// adventure of the moment, and the Sunday's fight. What it eats, who helped, the
// bonuses, the rules and its name are quiet words that open sheets.
//
// The words come with the answer (data/keeper.json, `texts`). Its needs fall by the
// clock here as they do on the server; every few minutes, and after each deed, the
// answer comes anew.

import { createArena } from './arena.js';
import { h } from './dom.js';
import { formatNumber } from './format.js';
import { openGuildChest } from './guild-chest-open.js';
import { openKeeperFight } from './guild-keeper-fight.js';
import { t } from './i18n.js';
import { sheetUrl } from './scenes.js';
import { call, serverNow, state } from './state.js';
import { afterSheet, closeSheet, openSheet, toast, withButton } from './ui.js';

const HOUR = 3600000;
const LOW = 30;
// How often the page looks at the clock, and how often it asks the server.
const TICK = 20000;
const REFRESH = 180000;

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));
const percent = (value) => formatNumber(Math.round(value * 1000) / 10);
const art = (name) => `/art/keeper/${name}.png`;

// A picture in the home's own pixels, `size` wide and high.
export const keeperPicture = (name, className, size) =>
  h('img', { class: className, src: art(name), alt: '', width: size[0], height: size[1], draggable: 'false', vars: { '--w': String(size[0]), '--h': String(size[1]) } });

// A drawing in motion ({ art, size, round }): nine frames of `size` side by side in one
// file, played there and back, or round and round when the ninth is the first again
// (styles.css, .keeper-moving).
export function keeperMoving(drawing, className) {
  const [width, height] = drawing.size;
  const sheet = sheetUrl(`art/keeper/${drawing.art}.png`, { frames: 9, width, height });
  return h('span', { class: `keeper-moving${drawing.round ? ' keeper-moving--round' : ''} ${className}`, vars: { '--sheet': `url("${sheet}")`, '--w': String(width), '--h': String(height) } });
}

export const keeperMeter = (value, className, name) =>
  h(
    'span',
    { class: `keeper-meter ${className}`, role: 'meter', 'aria-label': name, 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(value)) },
    h('span', { class: 'keeper-meter-fill', vars: { '--part': `${value}%` } }),
  );

// A frame of the campfire by the nest.
const FIRE = [50, 66];

// The sizes of the drawings' pixels: each takes a whole number of the screen's.
export function keeperPixels() {
  const dpr = window.devicePixelRatio || 1;
  const whole = (size) => `${Math.max(1, Math.floor(size * dpr + 0.01)) / dpr}px`;
  return { '--z': whole(2), '--small': whole(0.75), '--fight': whole(dpr > 1 ? 1.07 : 2), '--icon': whole(dpr > 1 ? 1.07 : 1), '--food': whole(dpr > 1 ? 1.43 : 2) };
}

/**
 * The needs of the answer `view` as they stand at `now`: each falls to nothing in its
 * hours, one that is `after` the others only once the first of them is out.
 * @param {{ now: number, needs: { id: string, value: number, hours: number, after: boolean }[] }} view
 * @param {number} now
 */
export function needsNow({ now: then, needs }, now) {
  const passed = Math.max(0, now - then);
  const lasts = (need) => (need.value / 100) * need.hours * HOUR;
  const out = Math.min(...needs.filter((need) => !need.after).map(lasts));
  return needs.map((need) => {
    const time = need.after ? Math.max(0, passed - out) : passed;
    const value = Math.max(0, need.value - (time / (need.hours * HOUR)) * 100);
    return { ...need, value, low: value < LOW, left: need.after ? null : Math.max(0, lasts(need) - passed) };
  });
}

function leftText({ after, value, left }) {
  if (after) return value >= 99.5 ? t('w pełni') : `${Math.round(value)}%`;
  if (left <= 0) return t('pusto');
  return left >= HOUR ? t('na {hours} h', { hours: Math.floor(left / HOUR) }) : t('na {minutes} min', { minutes: Math.max(1, Math.floor(left / 60000)) });
}

export function mountGuildKeeper(container) {
  let view = null;
  let gone = false;
  const page = h('div', { class: 'guild-gate keeper-page', vars: keeperPixels() });
  container.append(page);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }
  const refresh = () =>
    call('GET', '/api/guild/keeper')
      .then(show)
      .catch((error) => view === null && !gone && page.replaceChildren(h('p', { class: 'muted', text: error.message })));

  // A deed on the server: its words, and the page as it is after it.
  async function done(path, body) {
    const answer = await call('POST', `/api/guild/keeper/${path}`, body);
    show(answer);
    if (answer.text) toast(answer.text);
    return answer;
  }

  // --- The home -----------------------------------------------------------------

  // The fire by the nest burns as warm as the egg is; once it grows cold only embers are left.
  const fireOf = (needs) => {
    const { value, low } = needs.find((need) => need.id === 'warm');
    return low ? 'embers' : value < 60 ? 'low' : 'high';
  };

  function homePart() {
    const { keeper, needs } = view;
    const egg = keeper.stage === 'egg';
    const away = keeper.mood.id === 'away';
    const { wish } = keeper.mood;
    return h(
      'div',
      { class: `keeper-home keeper-home--${keeper.mood.id}${egg ? ' keeper-home--nest' : ''}`, role: 'img', 'aria-label': [keeper.name, keeper.look, keeper.mood.text].join(', ') },
      keeperPicture(egg ? 'nest-yard' : 'lair', 'keeper-back', [320, 176]),
      !away && keeperMoving(keeper, `keeper-beast${egg ? ' keeper-beast--nested' : ''}`),
      egg && keeperPicture('nest', 'keeper-nest', [320, 176]),
      egg && keeperMoving({ art: `fire-${fireOf(needs)}`, size: FIRE, round: true }, 'keeper-fire'),
      h(
        'div',
        { class: 'keeper-top' },
        h('div', { class: `keeper-plate keeper-plate--${keeper.mood.id}` }, h('h2', { class: 'keeper-name', text: keeper.name }), h('p', { class: 'keeper-mood', text: keeper.mood.text })),
        wish && needs.some((need) => need.id === wish.need) && h('span', { class: 'keeper-wish' }, keeperPicture(`care-${wish.need === 'company' ? 'play' : wish.need}`, 'keeper-wish-art', [32, 32]), h('span', { class: 'keeper-wish-text', text: wish.text })),
      ),
    );
  }

  function needPart(need) {
    const { away } = view.event ?? {};
    const text = leftText(need);
    const full = need.value >= 99.5;
    const help = (event) => (need.id === 'food' ? openFeed() : withButton(event.currentTarget, () => done('care', { need: need.id })));
    return h(
      'li',
      { class: `keeper-need${need.low ? ' keeper-need--low' : ''}` },
      h(
        'button',
        { type: 'button', class: 'keeper-need-button', 'aria-label': `${need.action}: ${need.name}, ${text}`, 'data-guide': `keeper-${need.id}`, disabled: Boolean(away) || (full && need.id !== 'food') || view.care.left < 1, onClick: help },
        keeperPicture(`care-${need.id === 'company' ? 'play' : need.id}`, 'keeper-need-art', [32, 32]),
        keeperMeter(need.value, need.low ? 'keeper-meter--low' : '', need.name),
        h('span', { class: 'keeper-need-action', text: need.action }),
        h('span', { class: 'keeper-need-left', text }),
      ),
    );
  }

  function carePart() {
    const { care, texts } = view;
    const dots = Array.from({ length: care.of }, (_, index) => h('span', { class: `keeper-care-dot${index < care.left ? ' keeper-care-dot--on' : ''}` }));
    const hour = care.next && new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit' }).format(care.next);
    const text = care.left > 0 ? filled(texts.care, { left: care.left }) : filled(texts.careNext, { when: t('o {hour}', { hour }) });
    return h('p', { class: 'keeper-care' }, h('span', { class: 'keeper-care-dots', 'aria-hidden': 'true' }, dots), h('span', { text }));
  }

  function growthPart() {
    const { keeper, texts } = view;
    const { growth } = keeper;
    const text = growth ? filled(keeper.stage === 'egg' ? texts.growthEgg : texts.growth, { percent: growth.value }) : texts.growthDone;
    return h(
      'div',
      { class: 'keeper-growth' },
      h('p', { class: 'keeper-growth-line' }, h('span', { class: 'keeper-look', text: keeper.look }), h('span', { text })),
      growth && keeperMeter(growth.value, 'keeper-meter--growth', text),
    );
  }

  function bonusPart() {
    const { bonus, keeper, texts } = view;
    if (keeper.stage === 'egg') {
      return h('p', { class: 'keeper-bonus', text: filled(texts.eggHatches, { day: texts.days[(new Date(keeper.latest).getDay() + 6) % 7] }) });
    }
    if (bonus.rage) return null;
    const more = bonus.low ? texts.bonusLow : bonus.share < 1 ? texts.bonusMore : null;
    return h(
      'p',
      { class: 'keeper-bonus' },
      filled(texts.bonus, { gold: percent(bonus.whole.gold * bonus.share), work: percent(bonus.whole.work * bonus.share) }),
      more && h('span', { class: 'keeper-bonus-more', text: more }),
    );
  }

  // What has happened: a rage with what it took, or the adventure of the moment.
  function eventPart() {
    const { bonus, event, toll, texts, laboratory } = view;
    const box = (kind, text, button) => h('div', { class: `keeper-event keeper-event--${kind}` }, h('p', { class: 'keeper-event-text', text }), button);
    const button = (text, onClick) => h('button', { type: 'button', class: 'button button--system button--small', text, onClick });
    if (bonus.rage) {
      const took = toll === null ? null : toll ? filled(texts.toll, { amounts: toll }) : texts.tollNone;
      return box('rage', [took, filled(texts.bonusRage, { laboratory: percent(laboratory) })].filter(Boolean).join(' '), button(view.needs.find((need) => need.id === 'food').action, openFeed));
    }
    if (!event) return null;
    return box('now', event.text, event.action && button(event.action, (tap) => withButton(tap.currentTarget, () => done('event', {}))));
  }

  // --- The week -------------------------------------------------------------------

  function weekPart() {
    const { week, texts, keeper } = view;
    const parts = [];
    if (week.chest) {
      parts.push(
        h(
          'div',
          { class: 'keeper-event keeper-event--chest' },
          h('p', { class: 'keeper-event-text', text: `${texts.chest}: ${week.chest.won ? texts.weekWon : texts.weekLost}` }),
          h('button', { type: 'button', class: 'button button--system button--small', text: texts.chestOpen, onClick: (event) => withButton(event.currentTarget, openChest) }),
        ),
      );
    }
    if (keeper.stage === 'egg') return parts;
    if (week.state === 'before') return [...parts, h('p', { class: 'keeper-week-line', text: texts.weekBefore })];
    const side = (one, other) => h('span', { class: `keeper-duel-side${other ? ' keeper-duel-side--other' : ''}` }, keeperPicture(one.art, 'keeper-duel-art', one.size));
    const over = week.state === 'after';
    const line = over ? (week.won ? texts.weekWon : texts.weekLost) : texts.duels;
    return [
      ...parts,
      h(
        'button',
        { type: 'button', class: 'keeper-duel', onClick: (event) => (over ? withButton(event.currentTarget, watch) : openWeek()) },
        side(week.own, false),
        h(
          'span',
          { class: 'keeper-duel-words' },
          h('span', { class: 'keeper-duel-title', text: texts.week }),
          !over && h('span', { class: 'keeper-duel-score', text: `${week.own.won} : ${week.other.won}` }),
          h('span', { class: 'keeper-duel-line', text: line }),
          over && h('span', { class: 'keeper-duel-watch', text: texts.watch }),
        ),
        side(week.other, true),
        !over && week.duels.left > 0 && h('span', { class: 'community-dot keeper-duel-dot', 'aria-label': filled(texts.duelsLeft, { left: week.duels.left }) }),
      ),
    ];
  }

  const watch = async () => openKeeperFight((await call('GET', '/api/guild/keeper/fight')).fight, view.texts);

  async function openChest() {
    const { texts, week } = view;
    const line = week.chest.won ? texts.weekWon : texts.weekLost;
    const answer = await call('POST', '/api/guild/keeper/chest', {});
    show(answer);
    openGuildChest({ line, held: { ...answer.reward, materials: [] }, character: answer.character, chest: 'day', quiet: !answer.reward.won });
  }

  function openWeek() {
    const { week, texts } = view;
    const { own, other, duels } = week;
    const hour = new Intl.DateTimeFormat('pl-PL', { hour: 'numeric', timeZone: 'Europe/Warsaw' }).format(week.endsAt);
    const side = (one, right) =>
      h(
        'div',
        { class: `keeper-week-side${right ? ' keeper-week-side--other' : ''}` },
        keeperPicture(one.art, 'keeper-duel-art', one.size),
        h('p', { class: 'keeper-duel-title', text: one.name }),
        h('p', { class: 'keeper-duel-line', text: one.wild ? texts.wild : `${one.guild} [${one.tag}]` }),
      );
    const fight = (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/guild/keeper/duel', {});
        show(answer);
        playDuel(answer.duel);
      });
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.week }),
      h('p', { class: 'sheet-text', text: filled(texts.weekEnds, { hour }) }),
      h('div', { class: 'keeper-week', vars: keeperPixels() }, side(own, false), h('p', { class: 'keeper-duel-score', text: `${own.won} : ${other.won}` }), side(other, true)),
      h('p', { class: 'keeper-duel-line keeper-week-count', text: texts.duels }),
      h('button', { type: 'button', class: 'button button--system', text: texts.duel, disabled: duels.left < 1, onClick: fight }),
      h('p', { class: 'muted keeper-week-count', text: duels.left > 0 ? filled(texts.duelsLeft, { left: duels.left }) : texts.duelsNone }),
    );
  }

  // The duel just fought, on the Arena's scene; back to the week after it.
  function playDuel(duel) {
    const playback = createArena(duel.fight, { autoplay: 'now' });
    openSheet(h('h2', { class: 'sheet-title', text: duel.name }), h('p', { class: 'sheet-text', text: duel.text }), playback.element);
    afterSheet(() => {
      playback.stop();
      if (!gone && view?.week.state === 'on') openWeek();
    });
  }

  // --- The sheets --------------------------------------------------------------------

  function openFeed() {
    const { keeper, foods, texts, care } = view;
    const tastes = { loves: texts.loves, likes: texts.likes, hates: texts.hates };
    const food = (one) =>
      h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: `keeper-food keeper-food--${one.taste ?? 'unknown'}`,
            disabled: care.left < 1,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                await done('feed', { id: one.id });
                // Another portion at once, while it is hungry and there is a help left.
                const hungry = needsNow(view, serverNow()).find((need) => need.id === 'food');
                if (view.care.left > 0 && hungry.value < 85) openFeed();
                else closeSheet();
              }),
          },
          h('img', { class: 'keeper-food-art', src: `/art/${{ dish: 'dishes', fish: 'fish', crop: 'crops' }[one.group]}/${one.id}.png`, alt: '' }),
          h('span', { class: 'keeper-food-name', text: one.name }),
          h('span', { class: 'keeper-food-taste', text: one.taste ? `${tastes[one.taste]} · ${keeper.paths.find((path) => path.id === one.path).name}` : texts.unknown }),
          h('span', { class: 'keeper-food-count' }, h('span', { text: filled(texts.eats, { count: one.eats }) }), h('span', { text: filled(texts.have, { count: formatNumber(one.count) }) })),
        ),
      );
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.feedTitle }),
      h('p', { class: 'sheet-text', text: foods.length ? texts.feedText : texts.feedNone }),
      h('ul', { class: 'keeper-grows' }, keeper.paths.map((path) => h('li', {}, h('span', { text: path.name }), keeperMeter(path.value, 'keeper-meter--growth', path.name)))),
      foods.length > 0 && h('ul', { class: 'keeper-foods', vars: keeperPixels() }, foods.map(food)),
    );
  }

  const openHelpers = () => {
    const { helpers, texts } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.helpers }),
      helpers.length === 0 && h('p', { class: 'sheet-text', text: texts.helpersNone }),
      h('ul', { class: 'keeper-helpers' }, helpers.map((one) => h('li', { class: one.me ? 'keeper-helper keeper-helper--me' : 'keeper-helper' }, h('span', { text: one.name }), h('span', { text: one.text })))),
    );
  };

  const openBonuses = () => {
    const { stages, texts, keeper } = view;
    const row = (stage) =>
      h(
        'li',
        { class: `keeper-helper${stage.id === keeper.stage ? ' keeper-helper--me' : ''}` },
        h('span', { text: stage.name }),
        h('span', { text: t('+{gold}% złota i XP, Profesje o {work}% szybsze', { gold: percent(stage.bonus.gold), work: percent(stage.bonus.work) }) }),
      );
    openSheet(h('h2', { class: 'sheet-title', text: texts.bonuses }), h('ul', { class: 'keeper-helpers' }, stages.map(row)));
  };

  const openRules = () => openSheet(h('h2', { class: 'sheet-title', text: view.texts.rules }), h('ul', { class: 'keeper-rules' }, view.texts.how.map((line) => h('li', { text: line }))));

  function openName() {
    const { texts, keeper } = view;
    const field = h('input', { id: 'keeper-name', type: 'text', maxlength: '20', value: keeper.name, autocomplete: 'off', spellcheck: 'false', required: true });
    const save = async () => {
      await done('name', { name: field.value });
      closeSheet();
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.nameTitle }),
      h('p', { class: 'sheet-text', text: texts.nameText }),
      h(
        'form',
        {
          class: 'keeper-name-form',
          onSubmit: (event) => {
            event.preventDefault();
            withButton(event.currentTarget.querySelector('button'), save);
          },
        },
        h('div', { class: 'field' }, h('label', { for: 'keeper-name', text: texts.nameLink }), field),
        h('button', { type: 'submit', class: 'button button--system', text: t('Zapisz') }),
      ),
    );
  }

  function linksPart() {
    const { texts, keeper, canName } = view;
    const links = [
      [texts.helpers, openHelpers],
      keeper.stage !== 'egg' && [texts.bonuses, openBonuses],
      canName && [texts.nameLink, openName],
      [texts.rules, openRules],
    ].filter(Boolean);
    return h('div', { class: 'gate-links' }, links.map(([text, onClick]) => h('button', { type: 'button', class: 'quiet-button gate-link', text, onClick })));
  }

  // --- The page ------------------------------------------------------------------------

  let needsBox = null;
  const drawNeeds = () => {
    const needs = needsNow(view, serverNow());
    const box = h('ul', { class: `keeper-needs keeper-needs--${needs.length}` }, needs.map(needPart));
    needsBox?.replaceWith(box);
    needsBox = box;
    return box;
  };

  function render() {
    if (view.guild === null) {
      page.replaceChildren(h('p', { class: 'muted', text: t('Opiekuna mają tylko gildie. Najpierw dołącz do jednej z nich.') }));
      return;
    }
    needsBox = null;
    page.replaceChildren(
      h(
        'section',
        { class: `card keeper-card keeper-card--${view.keeper.stage}` },
        homePart(),
        h('div', { class: 'keeper-side' }, drawNeeds(), carePart(), growthPart(), bonusPart(), eventPart()),
        weekPart(),
        linksPart(),
      ),
    );
  }

  let asked = Date.now();
  const clock = setInterval(() => {
    if (!view || view.guild === null || document.hidden) return;
    if (Date.now() - asked >= REFRESH) {
      asked = Date.now();
      refresh();
    } else drawNeeds();
  }, TICK);
  if (state.character) refresh();
  return {
    unmount: () => {
      gone = true;
      clearInterval(clock);
      page.remove();
    },
  };
}
