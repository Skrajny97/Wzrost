// Najazdy, the Walka's sixth square, #/najazdy (src/server/invasions.js; the
// words and the numbers from data/invasions.json, in its answer; DECISIONS.md,
// „Najazdy”; the author, 22.12.2026: „ktoś komuś zaburza wyprawę i musi z
// nim stoczyć walkę”). One card in the style of the condensed Eksploracja
// (explore-compact.js, styles.css .ex-*): the Szczelina's picture, one thing
// to do under it, and a row of the same squares behind which the rest waits.
//
// Before the character's first choice the card asks whether to open the
// Szczelina; with it shut, it says so and offers to open it. With it open:
// a won invasion to claim, where the next echo waits (echoLine), and the
// explorations within the character's reach, the nearest in strength first,
// each a row with its faces and how strong its side is. A tap on one asks the
// server to try the two sides against each other and opens its window
// (targetSheet): the Kara Najeźdźcy or its Wzmocnienie as those trial fights
// found it, what a win brings and „Zakłóć wyprawę”. The squares: the rewards
// with the Honor (#/najazdy/nagrody), the last fights, the rules and the
// Szczelina itself.

import { createArena } from './arena.js';
import { companionPortrait, goldArt, honorArt, invasionArt, itemSprite, mountArt, navArt, riftShardArt, scrollArt } from './art.js';
import { combatHeading } from './combat-modes.js';
import { characterLook, portraitBox } from './cosmetics.js';
import { materialIcon } from './craft-table.js';
import { fill, h, icon } from './dom.js';
import { line, squares, square } from './explore-compact.js';
import { countOf, dateTimeFormat, formatDecimal, formatNumber, timeFormat } from './format.js';
import { t } from './i18n.js';
import { SYSTEM_POINTS_ICON } from './icons.js';
import { nameInFrame } from './name-color.js';
import { narrate } from './narrator.js';
import { openProfile } from './profile.js';
import { say } from './pvp-arena.js';
import { honorRoad } from './rift-honor.js';
import { walkScene } from './scenes.js';
import { playSound } from './sound.js';
import { call, isUnlocked, serverNow, state, unlockInfo } from './state.js';
import { afterSheet, closeSheet, confirmAction, openSheet, pageHeading, systemPanel, toast, withButton } from './ui.js';
import { bust } from './screens/select.js';

const PAGE = '#/najazdy';
export const REWARDS_PAGE = '#/najazdy/nagrody';
// The colour of how strong a side is, on the list: those of the threats.
const SIDES = { weaker: 'low', similar: 'moderate', stronger: 'high' };
const clock = (at) => timeFormat.format(new Date(at));
// The time alone today, with the day otherwise.
const moment = (at) => (new Date(at).toDateString() === new Date(serverNow()).toDateString() ? clock(at) : dateTimeFormat.format(new Date(at)));

// ---- Faces and spoils, here and on the report ----

const portrait = (one, className = '') => h('span', { class: `select-portrait rift-portrait ${className}`.trim(), 'aria-hidden': 'true' }, bust(one));
// Who goes along, small: the middle of the face, not the top of the head.
function mateFace(mate) {
  const art = mate.kind === 'companion' ? (companionPortrait(mate.classId, mate.appearance, mate.form) ?? icon('person', { size: 16 })) : bust(mate);
  if (art?.tagName === 'IMG') art.style.objectPosition = (art.style.objectPosition || '50% 0px').replace(/\S+$/, mate.kind === 'companion' ? '-17px' : '-7px');
  return h('span', { class: 'select-portrait rift-mate', title: mate.name }, art);
}
// Whose fight or exploration a window is about: its title, then the name
// where the title says something else, the class and the level, and `more`.
const who = (one, title, { name = null, more = null } = {}) =>
  h(
    'div',
    { class: 'rift-who' },
    portrait(one, 'rift-portrait--large'),
    h('div', { class: 'rift-who-text' }, h('h2', { class: 'sheet-title', text: title }), name && h('p', { text: name }), h('p', { class: 'muted', text: t('{className} · poz. {level}', { className: one.className, level: formatNumber(one.level) }) }), more && h('p', { class: 'muted', text: more })),
  );
const faces = (party) => party.length > 0 && h('span', { class: 'rift-faces', 'aria-hidden': 'true' }, party.map(mateFace));

// One thing of a prize or a loss: its picture, how much and what it is.
const spoil = (art, count, name, className = '') => h('li', { class: `rift-spoil ${className}`.trim() }, h('span', { class: 'rift-spoil-art', 'aria-hidden': 'true' }, art), h('strong', { text: count }), h('span', { class: 'rift-spoil-name', text: name }));

// What a last fight brought its winner, or took from the one who lost it
// (`loss`): the Honor and the Odłamki Szczeliny, the gold, the materials and
// the item.
export function spoilsRow(one, texts, { loss = false } = {}) {
  const sign = loss ? '−' : '+';
  return h(
    'ul',
    { class: `rift-spoils${loss ? ' rift-spoils--loss' : ''}` },
    one.shards > 0 && spoil(riftShardArt(32), `+${formatNumber(one.shards)}`, texts.shards),
    one.honor > 0 && spoil(honorArt(32), `+${formatNumber(one.honor)}`, texts.honor),
    one.gold > 0 && spoil(goldArt(26), `${sign}${formatNumber(one.gold)}`, t('Złoto')),
    (one.materials ?? []).map((material) => spoil(materialIcon(material, 26), `${sign}${formatNumber(material.count)}`, material.name)),
    one.item && h('li', { class: 'rift-spoil', vars: { '--rarity': one.item.color ?? one.item.rarityColor } }, h('span', { class: 'rift-spoil-art', 'aria-hidden': 'true' }, itemSprite(one.item) ?? icon('gift', { size: 26 })), h('span', { class: 'rift-spoil-name rift-spoil-item', text: one.item.name })),
  );
}

// The last fight of an invaded exploration on its report (screens/report.js):
// one row with the Najeźdźca and how it went, which opens a window with the
// spoils and „Obejrzyj walkę” (`onWatch`). The same of an echo (`echo`), a
// lost fight with which cost nothing.
export function invasionLine(invasion, onWatch) {
  const { invader, texts, won, echo } = invasion;
  const open = () => {
    openSheet(
      who(invader, texts.title, { name: invader.name }),
      h('p', { class: 'sheet-text', text: texts.text }),
      texts.penalty && h('p', { class: 'muted', text: texts.penalty }),
      texts.prize && [h('h3', { class: 'rift-heading', text: texts.prize }), spoilsRow(invasion, texts, { loss: !won })],
      texts.revenge && h('p', { class: 'muted', text: texts.revenge }),
      h('button', { type: 'button', class: 'button button--world rift-watch', onClick: () => (closeSheet(), onWatch()) }, icon('eye', { size: 18 }), h('span', { text: texts.watch })),
    );
  };
  const loss = (invasion.materials ?? []).reduce((sum, material) => sum + material.count, 0);
  return h(
    'button',
    { type: 'button', class: `rift-row rift-row--report rift-row--${won ? 'won' : 'lost'}`, onClick: open },
    portrait(invader),
    h('span', { class: 'rift-row-text' }, h('strong', { class: 'rift-row-name', text: texts.title }), h('span', { class: 'rift-row-line', text: `${invader.name} · ${t('poz. {level}', { level: formatNumber(invader.level) })}` })),
    won
      ? h('span', { class: 'rift-gain' }, h('span', {}, riftShardArt(20), `+${formatNumber(invasion.shards)}`), h('span', {}, honorArt(20), `+${formatNumber(invasion.honor)}`))
      : echo
        ? h('span', { class: 'rift-gain', text: texts.noLoss })
        : h('span', { class: 'rift-gain rift-gain--loss' }, h('span', {}, goldArt(18), `−${formatNumber(invasion.gold)}`), loss > 0 && h('span', {}, materialIcon(invasion.materials[0], 20), `−${formatNumber(loss)}`)),
    icon('chevron', { size: 16 }),
  );
}

// ---- The module ----

export function mountInvasions(container, { params = {} } = {}) {
  let view = null;
  let failure = null;
  let gone = false;
  let timer = null;
  let asked = 0;
  const rewards = params.part === 'nagrody';

  async function load() {
    asked += 1;
    const mine = asked;
    try {
      const answer = await call('GET', '/api/invasions');
      if (mine !== asked || gone) return;
      view = answer.invasions;
      failure = null;
    } catch (error) {
      if (mine !== asked || gone) return;
      failure = error;
    }
    render();
    tell();
  }

  // An action's answer is the module after it.
  function apply(answer) {
    asked += 1;
    view = answer.invasions;
    if (gone) return;
    render();
    tell();
  }
  // The narrator hears of the module once it is drawn: its lines come on the
  // first look at it and as soon as the Szczelina is open (narrator.js).
  function tell() {
    state.rift = view && { open: view.open };
    narrate(location.hash);
  }
  // One refused because something changed meanwhile: its window, with what
  // was, closes, its words show, and the module comes again as it is now.
  const orAgain = async (action) => {
    try {
      await action();
    } catch (error) {
      if (error.status === 409) {
        closeSheet();
        load();
      }
      throw error;
    }
  };

  // Asked again once the next of the character's fights is due.
  function wait() {
    clearTimeout(timer);
    const next = view?.underway[0]?.at;
    if (next) timer = setTimeout(load, Math.max(3000, next - serverNow() + 2500));
  }

  const scene = (marks, className = '') =>
    h(
      'div',
      { class: `ex-scene rift-scene ${className}`.trim(), 'data-guide': 'rift-scene', vars: { '--scene-art': `url("${invasionArt('rift')}")` } },
      h('span', { class: 'ex-scene-marks' }, marks.map((text) => h('span', { class: 'ex-mark', text }))),
    );
  const card = (picture, ...body) => h('section', { class: 'card ex-card rift-card' }, h('div', { class: 'ex-split rift-split' }, picture, h('div', { class: 'ex-body rift-body' }, body)));

  // The price of a change, with the Punkty Systemu's own icon.
  const priced = (text) => {
    const [before, after = ''] = text.split('{price}');
    return [before, h('span', { class: 'rift-price' }, formatNumber(view.price), icon(SYSTEM_POINTS_ICON, { size: 17 })), after];
  };

  // ---- The first choice, and the Szczelina shut ----

  const choose = (open, button) =>
    withButton(button, () =>
      orAgain(async () => {
        const answer = await call('POST', '/api/invasions/gate', { open });
        playSound(open ? 'portal' : 'open');
        closeSheet();
        toast(answer.text);
        apply(answer);
      }),
    );

  const FACT_ART = { defence: () => navArt('walka'), reward: () => riftShardArt(32), risk: () => goldArt(28) };
  function askCard() {
    const { texts, numbers } = view;
    return card(
      scene([], 'rift-scene--ask'),
      h('h2', { class: 'rift-title', text: texts.askTitle }),
      h('p', { class: 'rift-lead', text: texts.askLead }),
      h('ul', { class: 'rift-spoils rift-facts' }, texts.facts.map((fact) => spoil(FACT_ART[fact.id]?.(), fact.title, say(fact.text, { toll: formatDecimal(numbers.toll) })))),
      // Before the choice, not under it: what changing it will cost.
      h('p', { class: 'ex-hint rift-note', text: say(texts.askNote, { price: view.price }) }),
      h('button', { type: 'button', class: 'button button--system', text: texts.open, onClick: (event) => choose(true, event.currentTarget) }),
      h('button', { type: 'button', class: 'button button--world', text: texts.keepShut, onClick: (event) => choose(false, event.currentTarget) }),
      h('button', { type: 'button', class: 'quiet-button rift-how', onClick: rulesSheet }, icon('help', { size: 16 }), t('Jak to działa?')),
    );
  }

  function shutCard() {
    const { texts } = view;
    return card(
      scene([], 'rift-scene--shut'),
      h('h2', { class: 'rift-title', text: texts.shutTitle }),
      h('p', { class: 'rift-lead', text: texts.shutLead }),
      h('button', { type: 'button', class: 'button button--system', disabled: view.busy, onClick: reopen }, priced(texts.openFor)),
      view.busy && h('p', { class: 'ex-hint', text: texts.gateBusy }),
      squaresRow(),
    );
  }

  // Opening it again costs Punkty Systemu, so it is asked once more.
  async function reopen(event) {
    const button = event.currentTarget;
    const { texts, price } = view;
    if (await confirmAction({ title: texts.askTitle, text: texts.openLead, confirmLabel: say(texts.openFor, { price: `${price} ${t('Punktów Systemu')}` }) })) choose(true, button);
  }

  // The Szczelina's own window: open now, and what shutting it means.
  function gateSheet() {
    const { texts } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.openTitle }),
      h('p', { class: 'sheet-text', text: texts.openLead }),
      h('button', { type: 'button', class: 'button button--world', disabled: view.busy, onClick: (event) => choose(false, event.currentTarget) }, priced(texts.shutFor)),
      view.busy && h('p', { class: 'muted rift-note', text: texts.gateBusy }),
    );
  }

  // ---- The explorations within reach ----

  // How strong the side is by the strengths alone: a word, as the number of
  // the penalty comes with its window, from the trial fights.
  const sideWord = (one) => h('span', { class: `rift-threat threat--${SIDES[one.side]}`, text: view.texts.sides[one.side] });

  function targetRow(one) {
    const { texts } = view;
    return h(
      'li',
      {},
      h(
        'button',
        { type: 'button', class: 'rift-row', onClick: (event) => look(one, event.currentTarget), 'aria-label': `${one.name}, ${t('poz. {level}', { level: one.level })}, ${texts.side} ${texts.sides[one.side]}` },
        portrait(one),
        h('span', { class: 'rift-row-text' }, h('strong', { class: 'rift-row-name', text: one.name }), h('span', { class: 'rift-row-line' }, one.revenge ? h('span', { class: 'rift-revenge', text: texts.revenge }) : t('poz. {level}', { level: formatNumber(one.level) }), ` · ${say(texts.until, { time: clock(one.endsAt) })}`)),
        h('span', { class: 'rift-row-side' }, faces(one.party), sideWord(one)),
        icon('chevron', { size: 16 }),
      ),
    );
  }

  // The other character's card, as in the Ranking: its gear and statistics (a
  // player, 24.12.2026: „żeby podejrzeć z kim mamy doczynienia”).
  const cardButton = (name) => h('button', { type: 'button', class: 'quiet-button rift-profile', text: t('Zobacz postać'), onClick: (event) => withButton(event.currentTarget, () => openProfile(name)) });

  // The Kara Najeźdźcy, or below zero its Wzmocnienie: its name, how much and
  // what it does.
  const handicap = ({ penalty }, texts) =>
    penalty > 0
      ? { name: texts.penalty, value: `−${penalty}%`, text: say(texts.penaltyText, { penalty }) }
      : penalty < 0
        ? { name: texts.boost, value: `+${-penalty}%`, text: say(texts.boostText, { boost: -penalty }) }
        : { name: texts.penalty, value: texts.noPenalty, text: texts.noPenaltyText };

  // An exploration's window, once the server has tried the two sides.
  const look = (one, button) =>
    withButton(button, () =>
      orAgain(async () => {
        const { target } = await call('GET', `/api/invasions/targets/${one.id}`);
        if (!gone) targetSheet(target);
      }),
    );

  // One exploration to invade: whose it is and who goes along, the penalty or
  // the strengthening, what a win brings, and the attack.
  function targetSheet(one) {
    const { texts } = view;
    const own = handicap(one, texts);
    const names = one.party.map((mate) => mate.name).join(', ');
    openSheet(
      who(one, one.name, { more: `${one.area.name} · ${say(texts.ends, { time: clock(one.endsAt) })}` }),
      one.party.length > 0 && h('p', { class: 'rift-with' }, faces(one.party), h('span', { text: names })),
      cardButton(one.name),
      h(
        'dl',
        { class: 'rift-odds' },
        h('div', {}, h('dt', { text: own.name }), h('dd', { text: own.value })),
        h('div', {}, h('dt', { text: texts.chance }), h('dd', { class: `threat--${one.threat}`, text: say(texts.about, { chance: one.chance }) })),
      ),
      h('p', { class: 'sheet-text', text: own.text }),
      h('h3', { class: 'rift-heading', text: texts.win }),
      h('ul', { class: 'rift-spoils' }, spoil(riftShardArt(32), formatNumber(one.shards), texts.shards), spoil(honorArt(32), formatNumber(one.honor), texts.honor), spoil(goldArt(26), `${formatDecimal(one.toll)}%`, texts.spoils, 'rift-spoil--wide')),
      h('p', { class: 'muted rift-terms', text: say(texts.terms, { time: clock(one.endsAt) }) }),
      view.left > 0 || one.revenge
        ? h('button', {
            type: 'button',
            class: 'button button--system',
            text: texts.attack,
            onClick: (event) =>
              withButton(event.currentTarget, () =>
                orAgain(async () => {
                  // With the penalty it shows, so no other is fought by.
                  const answer = await call('POST', '/api/invasions/attack', { id: one.id, penalty: one.penalty });
                  playSound('portal');
                  closeSheet();
                  toast(say(texts.attacked, { time: clock(answer.attacked.endsAt) }));
                  apply(answer);
                }),
              ),
          })
        : h('p', { class: 'rift-note', text: texts.noneLeft }),
    );
  }

  // ---- The fights gone and to come ----

  const TITLES = {
    invader: { won: 'wonInvasion', lost: 'lostInvasion', none: 'voidInvasion' },
    target: { won: 'wonDefence', lost: 'lostDefence', none: 'voidInvasion' },
    echo: { won: 'wonEcho', lost: 'lostEcho' },
  };

  function fightRow(one, { onClick }) {
    const { texts } = view;
    const coming = one.result === 'coming';
    return h(
      'li',
      {},
      h(
        coming ? 'div' : 'button',
        { ...(!coming && { type: 'button', onClick }), class: `rift-row rift-row--${one.result}` },
        portrait(one.other),
        h('span', { class: 'rift-row-text' }, h('strong', { class: 'rift-row-name', text: one.other.name }), h('span', { class: 'rift-row-line', text: coming ? say(texts.fightAt, { time: clock(one.at) }) : `${one.echo ? texts.echoed : one.side === 'invader' ? texts.invaded : texts.defended} · ${moment(one.at)}` })),
        coming ? icon('hourglass', { size: 18 }) : h('span', { class: `rift-result rift-result--${one.result}`, text: { won: t('Wygrana'), lost: t('Przegrana'), none: texts.voidInvasion }[one.result] }),
        !coming && icon('chevron', { size: 16 }),
      ),
    );
  }

  // How one of them went, with its playback and, for a won invasion, its
  // spoils to claim.
  function resultSheet(one) {
    const { texts } = view;
    const words = TITLES[one.echo ? 'echo' : one.side][one.result];
    const [less, more] = one.echo ? [texts.echoPenalty, texts.echoBoost] : [texts.withPenalty, texts.withBoost];
    const claim = async (button) =>
      withButton(button, () =>
        orAgain(async () => {
          const answer = await call('POST', '/api/invasions/claim', { id: one.id });
          playSound('collect');
          closeSheet();
          toast(answer.text);
          apply(answer);
        }),
      );
    openSheet(
      who(one.other, texts[words], { name: one.other.name }),
      h('p', { class: 'sheet-text', text: say(texts[`${words}Text`], { name: one.other.name, toll: formatDecimal(one.toll) }) }),
      one.result !== 'none' && one.penalty !== 0 && h('p', { class: 'muted', text: one.penalty > 0 ? say(less, { penalty: one.penalty }) : say(more, { boost: -one.penalty }) }),
      one.result === 'won' && spoilsRow(one, texts),
      one.result === 'lost' && one.side === 'target' && !one.echo && [h('h3', { class: 'rift-heading', text: texts.taken }), spoilsRow(one, texts, { loss: true })],
      one.revengeUntil > serverNow() && h('p', { class: 'muted', text: say(texts.revengeNote, { time: moment(one.revengeUntil) }) }),
      h(
        'div',
        { class: 'rift-actions' },
        one.other.card && cardButton(one.other.name),
        one.waiting && one.result === 'won' && h('button', { type: 'button', class: 'button button--system', text: texts.claim, onClick: (event) => claim(event.currentTarget) }),
        one.replay && h('button', { type: 'button', class: 'button button--world rift-watch', onClick: (event) => withButton(event.currentTarget, () => watch(one, words)) }, icon('eye', { size: 18 }), h('span', { text: texts.watch })),
      ),
    );
  }

  async function watch(one, words) {
    const { fight } = await call('GET', `/api/invasions/fights/${one.id}`);
    if (gone) return;
    const playback = createArena(fight, { autoplay: 'now' });
    openSheet(h('h2', { class: 'sheet-title', text: view.texts[words] }), playback.element);
    afterSheet(() => playback.stop());
  }

  function historySheet() {
    const { texts, history, underway } = view;
    const list = (ones) => h('ul', { class: 'rift-list' }, ones.map((one) => fightRow(one, { onClick: () => resultSheet(one) })));
    openSheet(
      h('h2', { class: 'sheet-title', text: underway.length > 0 ? texts.underway : texts.history }),
      underway.length > 0 && [list(underway), h('h3', { class: 'rift-heading', text: texts.history })],
      history.length > 0 ? list(history) : h('p', { class: 'muted', text: texts.noHistory }),
    );
  }

  // The rules at a glance: each with its picture, its name and a sentence,
  // with the levels and the numbers of whoever looks.
  const RULE_ART = {
    rift: () => scrollArt('system-orb', 32),
    target: () => navArt('postac'),
    fight: () => navArt('walka'),
    party: () => navArt('spolecznosc'),
    penalty: () => navArt('stats'),
    toll: () => goldArt(32),
    limits: () => scrollArt('time-points', 32),
    revenge: () => scrollArt('rally-horn', 32),
    echo: () => riftShardArt(32),
  };
  function rulesSheet() {
    const { texts, numbers } = view;
    const words = { ...Object.fromEntries(Object.entries(numbers).map(([key, value]) => [key, formatNumber(value)])), example: formatNumber(numbers.toll * 10) };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Jak to działa?') }),
      h('ul', { class: 'rift-rules' }, texts.rules.map((rule) => h('li', {}, h('span', { class: 'rift-rule-art', 'aria-hidden': 'true' }, RULE_ART[rule.id]?.()), h('div', {}, h('strong', { text: rule.title }), h('p', { text: say(rule.text, words) }))))),
    );
  }

  // Where the next echo waits for whom nobody invades, in a line under the
  // squares; a tap says what an echo is, in the rules' own words.
  function echoLine() {
    const { texts, echo } = view;
    const row = line({ className: 'rift-echo', onClick: echoSheet });
    row.set(texts.echo, { here: texts.echoHere, next: texts.echoNext, later: say(texts.echoFrom, { time: moment(echo.from) }) }[echo.when]);
    return row.element;
  }
  function echoSheet() {
    const { texts, echo } = view;
    openSheet(
      h('h2', { class: 'sheet-title', text: texts.echo }),
      h('p', { class: 'sheet-text', text: texts.rules.find((rule) => rule.id === 'echo').text }),
      h('p', { class: 'muted', text: { here: texts.echoHereText, next: texts.echoNextText, later: say(texts.echoFromText, { time: moment(echo.from) }) }[echo.when] }),
    );
  }

  const waitingOnes = () => view.history.filter((one) => one.waiting && one.result === 'won');
  const squaresRow = () =>
    squares([
      square({ id: 'rift-rewards', guide: 'rift-rewards', art: riftShardArt(32), name: view.texts.rewards, value: formatNumber(view.shards), dot: view.honorGifts.waiting > 0, href: REWARDS_PAGE }),
      square({ id: 'rift-fights', art: navArt('walka'), name: t('Walki'), value: view.underway.length > 0 ? say(view.texts.going, { count: view.underway.length }) : '', dot: waitingOnes().length > 0, onClick: historySheet }),
      square({ id: 'rift-rules', art: scrollArt('encyclopedia', 32), name: t('Zasady'), onClick: rulesSheet }),
      view.open && square({ id: 'rift-gate', art: scrollArt('system-orb', 32), name: t('Szczelina'), value: t('otwarta'), onClick: gateSheet }),
    ]);

  function openCard() {
    const { texts, targets, beyond, left, made } = view;
    const waiting = waitingOnes();
    return card(
      scene([say(texts.left, { left, made })]),
      squaresRow(),
      waiting.length > 0 && h('ul', { class: 'rift-list rift-list--won' }, waiting.map((one) => h('li', {}, h('button', { type: 'button', class: 'rift-row rift-row--claim', onClick: () => resultSheet(one) }, portrait(one.other), h('span', { class: 'rift-row-text' }, h('strong', { class: 'rift-row-name', text: texts.wonInvasion }), h('span', { class: 'rift-row-line', text: one.other.name })), h('span', { class: 'rift-claim', text: texts.claim }))))),
      view.echo && echoLine(),
      h('div', { class: 'rift-list-head' }, h('h2', { class: 'rift-heading', text: texts.list }), targets.length > 0 && h('span', { text: texts.side })),
      targets.length > 0 ? h('ul', { class: 'rift-list' }, targets.map(targetRow)) : h('p', { class: 'rift-empty', text: texts.none }),
      beyond > 0 && h('p', { class: 'ex-hint rift-note', text: say(texts.beyond, { count: beyond }) }),
    );
  }

  // ---- The rewards and the Honor ----

  // What each good looks like: on its tile small, and in its window (`large`)
  // as the character will have it: the frame and the aura on its own
  // portrait, with what it wears besides, and the steed walking under it.
  const onOwn = (good, large) => {
    const { frame, background, aura, pet } = state.character.cosmetics ?? {};
    return portraitBox(characterLook(state.character), { frame, background, aura, pet, [good.kind]: good.id }, large ? 'rift-good-portrait rift-good-portrait--large' : 'rift-good-portrait');
  };
  const GOOD_ART = {
    title: () => h('span', { class: 'rift-good-title', 'aria-hidden': 'true' }, honorArt(64)),
    frame: onOwn,
    aura: onOwn,
    mountSkin: (good, large) =>
      large
        ? h('div', { class: 'rift-good-ride' }, walkScene({ kind: 'exploration', regionId: 'windfalls' }, { ...state.character, mount: state.character.mount ?? { id: 'steed' }, cosmetics: { ...state.character.cosmetics, mountSkin: good.id } })?.element)
        : mountArt('rift'),
  };

  function goodTile(good) {
    const { texts, honor, shards } = view;
    const short = honor < good.honor;
    const state_ = good.owned ? texts.owned : short ? say(texts.fromHonor, { honor: good.honor }) : null;
    return h(
      'li',
      {},
      h(
        'button',
        { type: 'button', class: `rift-good${good.owned ? ' rift-good--owned' : ''}${short && !good.owned ? ' rift-good--shut' : ''}`, onClick: () => goodSheet(good) },
        h('span', { class: 'rift-good-art' }, GOOD_ART[good.kind]?.(good)),
        h('span', { class: 'rift-good-name', text: good.name }),
        h('span', { class: `rift-good-price${shards >= good.shards ? '' : ' rift-good-price--short'}` }, good.owned ? texts.owned : [riftShardArt(18), formatNumber(good.shards)]),
        !good.owned && state_ && h('span', { class: 'rift-good-state', text: state_ }),
      ),
    );
  }

  function goodSheet(good) {
    const { texts, honor, shards } = view;
    const buy = async (button) =>
      withButton(button, () =>
        orAgain(async () => {
          const answer = await call('POST', '/api/invasions/buy', { id: good.id });
          playSound('collect');
          closeSheet();
          toast(answer.text);
          apply(answer);
        }),
      );
    // A title is worn like those of the achievements (achievements.js), the
    // rest like what the Sklep Systemu sells (screens/shop.js).
    const title = good.kind === 'title';
    const wear = (button) =>
      withButton(button, async () => {
        if (title) await call('POST', '/api/achievements/title', { id: good.id });
        else await call('POST', '/api/cosmetics/wear', { kind: good.kind, id: good.worn ? null : good.id });
        closeSheet();
        toast(title ? t('Tytuł: „{title}”', { title: good.name }) : good.worn ? t('Zdjęto: {name}.', { name: good.name }) : t('Założono: {name}.', { name: good.name }));
        load();
      });
    const block = good.noMount ? t('Najpierw kup wierzchowca w Stajni') : honor < good.honor ? say(texts.fromHonor, { honor: good.honor }) : shards < good.shards ? say(texts.missing, { count: good.shards - shards }) : null;
    const parts = [h('div', { class: 'rift-good-large' }, GOOD_ART[good.kind]?.(good, true)), h('h2', { class: 'sheet-title', text: good.name })];
    openSheet(
      // The steed's way is as wide as the window, so it goes under its name:
      // over it, it covered the button that closes the window.
      good.kind === 'mountSkin' ? parts.reverse() : parts,
      h('p', { class: 'sheet-text', text: good.description }),
      good.kind === 'frame' && nameInFrame(state.content.cosmetics?.items.find((item) => item.id === good.id)),
      good.owned
        ? title && good.worn
          ? h('p', { class: 'rift-note', text: t('Nosisz ten tytuł') })
          : h('button', { type: 'button', class: `button ${good.worn ? 'button--world' : 'button--system'}`, text: title ? t('Noś ten tytuł') : good.worn ? t('Zdejmij') : t('Załóż'), onClick: (event) => wear(event.currentTarget) })
        : [h('button', { type: 'button', class: 'button button--system rift-buy', disabled: Boolean(block), onClick: (event) => buy(event.currentTarget) }, h('span', { text: texts.buy }), riftShardArt(20), h('span', { text: formatNumber(good.shards) })), block && h('p', { class: 'muted rift-note', text: block })],
    );
  }

  const takeHonor = (button) =>
    withButton(button, () =>
      orAgain(async () => {
        const answer = await call('POST', '/api/invasions/honor');
        playSound('collect');
        toast(t('Odebrano: {points}.', { points: countOf(answer.points, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu') }));
        apply(answer);
      }),
    );

  function rewardsCard() {
    const { texts, honor, rank, next, share, shards, shop } = view;
    const bar = h('span', { class: 'rift-bar-fill' });
    bar.style.width = `${Math.round(Math.min(1, share) * 100)}%`;
    return h(
      'section',
      { class: 'card ex-card rift-card' },
      h(
        'div',
        { class: 'ex-body rift-body' },
        h(
          'div',
          { class: 'rift-honor' },
          honorArt(48),
          h('div', { class: 'rift-honor-text' }, h('p', { class: 'rift-honor-rank' }, h('strong', { text: rank.name }), h('span', { text: say(texts.honorCount, { count: honor }) })), h('span', { class: 'rift-bar' }, bar), h('p', { class: 'muted', text: next ? say(texts.toRank, { left: next.honor - honor, rank: next.name }) : texts.topRank })),
        ),
        h('p', { class: 'muted rift-honor-note', text: texts.honorNote }),
        honorRoad(view, texts, takeHonor),
        h('p', { class: 'rift-purse' }, riftShardArt(32), h('strong', { text: formatNumber(shards) }), h('span', { text: texts.shards })),
        h('ul', { class: 'rift-goods' }, shop.map(goodTile)),
      ),
    );
  }

  function render() {
    const heading = rewards && view ? [pageHeading(view.texts.rewards, view.texts.title, { back: PAGE })] : combatHeading('invasions');
    if (!isUnlocked('arena')) {
      const unlock = unlockInfo('arena');
      fill(container, ...combatHeading('invasions'), systemPanel(t('Dostęp zablokowany. {name}: od poziomu postaci {level}. Twój poziom: {own}.', { name: t('Najazdy'), level: unlock?.level ?? '', own: state.character.level })));
      return;
    }
    if (failure && !view) {
      fill(container, ...heading, systemPanel(failure.message));
      return;
    }
    if (!view) {
      fill(container, ...heading, h('p', { class: 'muted', text: t('Wczytywanie…') }));
      return;
    }
    fill(container, ...heading, rewards ? rewardsCard() : view.open === null ? askCard() : view.open ? openCard() : shutCard());
    wait();
  }

  render();
  if (isUnlocked('arena')) load();
  return {
    stop() {
      gone = true;
      state.rift = null;
      clearTimeout(timer);
    },
  };
}
