// The Bestia Gildii's card for the Gildia's page (src/server/guild-beast.js;
// DECISIONS.md, "Bestia Gildii"; the author: "344 A"): the guild's beast of
// the week with its sprite, name, level and region and its HP bar, shared
// by the whole guild; "Atakuj" with the attacks left today, the last
// attack's damage and the lines of its fight; the "Wkład tygodnia", whose
// names open the allies' character cards (profile.js); the
// Skrzynie Bestii to open, and what one held as icons to tap, which open
// the item's and the materials' cards as in the bag (the author: "ikonki
// przedmiotów do kliknięcia sprawdzenia po otworzeniu a nie same nazwy");
// and the rules under "Jak to działa?". The beast
// is attacked whatever the character is doing, on an exploration too. The
// card asks for the Bestia itself and takes its words from the
// answer (data/guilds.json, beast.texts), in the page's language; its own
// few words go through t() (i18n.js). mountGuildBeast(container) adds
// the card to the container and gives { unmount() }, which takes it away.

import { createArena } from './arena.js';
import { itemSprite, monsterSprite } from './art.js';
import { bulkSheet, repeated } from './bulk.js';
import { materialIcon, materialSheet, materialTitle } from './craft-table.js';
import { checkGuildTodo } from './chat-news.js';
import { fill, h, icon } from './dom.js';
import { dateTimeFormat, formatNumber, plural } from './format.js';
import { rewardGoodSlots } from './goods.js';
import { BOSS_PARTS, fxBossBlow, fxBossChest } from './game-fx.js';
import { bossBlow } from './game-fx-plan.js';
import { language, t } from './i18n.js';
import { openProfile } from './profile.js';
import { call, onCharacterChange, state } from './state.js';
import { afterSheet, foldPart, howItWorks, openSheet, toast, withButton } from './ui.js';
import { itemSheet } from './screens/character.js';
import { attackChoice, classDayPart, rallyCard, rallyTurn, undercutsPart } from './guild-strike.js';

const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (_, name) => String(vars[name] ?? ''));

// "26.10–1.11" ("26/10–1/11" in English): a week from the date of its
// Monday, its key.
function weekLabel(key) {
  const monday = new Date(`${key}T12:00:00Z`);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  const separator = language() === 'en' ? '/' : '.';
  const day = (date) => `${date.getUTCDate()}${separator}${date.getUTCMonth() + 1}`;
  return `${day(monday)}–${day(sunday)}`;
}

// The last day a chest opens: the day before the midnight it waits until,
// as the page's language writes a day.
const lastDay = (until) => new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'numeric' }).format(new Date(until - 1));

export function mountGuildBeast(container) {
  let view = null;
  // The last attack's answer and the last chest opened (its words, the item
  // as the bag showed it then and the materials with the chest's counts),
  // while the card stays.
  let last = null;
  let opened = null;
  let gone = false;
  // The Róg zbiórki's card over the beast's, and its next change by itself.
  const rallyBox = h('div', { class: 'guild-rally-box', hidden: true });
  let turn = null;
  const card = h('section', { class: 'card guild-beast', 'aria-labelledby': 'guild-beast-title' }, h('p', { class: 'muted', text: t('Wczytywanie…') }));
  container.append(rallyBox, card);

  function show(next) {
    if (gone) return;
    view = next;
    render();
  }

  // The words of the last attack: what it took off the bar, its bonuses,
  // what a podcięcie leaves for the others, and the fall. In a bulk
  // action's summary each attack's line opens with `lead` („Twój atak
  // zabrał…”, texts.bulkAttack) instead.
  const attackText = (attack, texts, strike, lead = texts.lastAttack) =>
    [filled(lead, { damage: formatNumber(attack.damage) }), attack.boostsText, attack.kind === 'undercut' && strike?.texts.undercut.undercutDone, attack.fell && texts.fell].filter(Boolean).join(' ');

  // A Cios or a Podcięcie (`kind`, 1203).
  async function attack(kind = 'strike') {
    const answer = await call('POST', '/api/guild/beast/attack', { kind });
    checkGuildTodo({ now: true });
    last = answer.attack;
    opened = null;
    show(answer);
    // The blow on the card, once its fight's playback is closed (GAME_FX,
    // game-fx.js).
    const blow = () => fxBossBlow(card, bossBlow(answer.beast, answer.attack), BOSS_PARTS.beast);
    // The fight played back at once, as a report's (the author: "Po Atakuj
    // w Bestii Gildii niech pokaże się ta walka symulacja").
    if (answer.attack.fight) {
      const arena = createArena(answer.attack.fight, { autoplay: 'now' });
      const dialog = openSheet(
        h('h2', { class: 'sheet-title', text: answer.texts.fightTitle }),
        h('p', { class: 'sheet-text', text: attackText(answer.attack, answer.texts, answer.strike) }),
        arena.element,
      );
      dialog.addEventListener('close', () => arena.stop(), { once: true });
      afterSheet(blow);
    } else blow();
    // The beast's fall and a card of Talia Systemu the attack left (903).
    const said = [answer.attack.fell && answer.texts.fell, ...(answer.cards ?? []).map((card) => card.text)].filter(Boolean);
    if (said.length > 0) toast(said.join(' '));
  }

  // „Atakuj {count} razy” (1491 B): the attacks left today one after
  // another, each a Cios or each a Podcięcie (`kind`), as so many taps
  // would, until the beast falls; their fights never play by themselves,
  // and one sheet sums them up (bulk.js), with the cards of Talia Systemu
  // they left. The blow on the card once the sheet is closed.
  async function attackMany(kind) {
    let answer = null;
    const cards = [];
    const { done, error } = await repeated(
      view.attacks.left,
      async () => {
        answer = await call('POST', '/api/guild/beast/attack', { kind });
        cards.push(...(answer.cards ?? []).map((one) => one.text));
        return answer.attack;
      },
      (attack) => !attack.fell,
    );
    checkGuildTodo({ now: true });
    if (answer) {
      last = answer.attack;
      opened = null;
      show(answer);
    }
    if (done.length === 0) {
      if (error) throw error;
      return;
    }
    const { texts, beast, strike } = answer;
    const damage = done.reduce((sum, attack) => sum + attack.damage, 0);
    const fell = done.some((attack) => attack.fell);
    bulkSheet({
      title: t('Ataki na Bestię'),
      rows: done.map((attack) => {
        const words = attackText(attack, texts, strike, texts.bulkAttack);
        return { text: words, fight: attack.fight, fightTitle: texts.fightTitle, fightText: words };
      }),
      total: t('Razem: {damage} HP.', { damage: formatNumber(damage) }),
      notes: cards,
      error,
      onClose: () => fxBossBlow(card, bossBlow(beast, { damage, fell, kind }), BOSS_PARTS.beast),
    });
  }

  async function claim(week) {
    const answer = await call('POST', '/api/guild/beast/claim', { week });
    checkGuildTodo({ now: true });
    const { chest, character } = answer;
    opened = { text: chest.text, item: chest.item && character.bag.find((one) => one.id === chest.item.id), materials: chest.materials };
    show(answer);
    toast(chest.text);
    fxBossChest(card);
  }

  // A tap on the chest's item or material: its card as the bag has it now,
  // or the item's as worn once put on; a word when it is gone.
  function openItem(id) {
    const { bag, equipment } = state.character;
    const inBag = bag.find((one) => one.id === id);
    if (inBag) return itemSheet(inBag, { equipped: false });
    const worn = Object.values(equipment).find((one) => one?.id === id);
    if (worn) return itemSheet(worn, { equipped: true });
    toast(view.texts.notInBag);
  }

  function openMaterial(key) {
    const stack = state.character.crafting?.materials.find((one) => one.key === key);
    if (stack) materialSheet(stack);
    else toast(view.texts.notInBag);
  }

  // What the chest held, as the bag shows it, with the chest's counts.
  function lootPart() {
    const { item, materials, goods } = opened;
    return h(
      'ul',
      { class: 'bag-grid guild-beast-loot' },
      item &&
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', class: 'slot slot--bag', vars: { '--rarity': item.color }, 'aria-label': `${item.name}, ${item.rarityName}`, onClick: () => openItem(item.id) },
            itemSprite(item) ?? icon('sword', { size: 24 }),
          ),
        ),
      materials.map((material) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: 'slot slot--bag',
              vars: { '--rarity': material.color },
              'aria-label': `${materialTitle(material)}, ${material.rarityName}, ${formatNumber(material.count)}`,
              onClick: () => openMaterial(material.key),
            },
            materialIcon(material.materialId),
            h('span', { class: 'slot-level', text: formatNumber(material.count) }),
          ),
        ),
      ),
      rewardGoodSlots(goods),
    );
  }

  const title = () => h('h2', { class: 'card-title', id: 'guild-beast-title', text: view.texts.title });

  function hpBar(beast) {
    const bar = h('div', { class: 'meter-fill' });
    bar.style.width = `${beast.maxHp > 0 ? Math.max(0, Math.min(1, beast.hp / beast.maxHp)) * 100 : 0}%`;
    return h(
      'div',
      { class: 'meter meter--hp guild-beast-hp', 'data-guide': 'guild-beast' },
      h('div', { class: 'meter-label' }, h('span', { text: 'HP' }), h('span', { class: 'meter-value', text: `${formatNumber(beast.hp)} / ${formatNumber(beast.maxHp)}` })),
      h('div', { class: 'meter-track', role: 'progressbar', 'aria-label': `${beast.name}: HP`, 'aria-valuemin': 0, 'aria-valuemax': beast.maxHp, 'aria-valuenow': beast.hp }, bar),
    );
  }

  // The beast, its bar, the classes of the day and the podcięcia waiting,
  // and "Cios" and "Podcięcie" with the attacks left today. The narrator's
  // line about the Bestia rings the three (narrator.js).
  function beastPart() {
    const { beast, attacks, texts, strike } = view;
    const disabled = beast.fallen || attacks.left === 0;
    const button = strike
      ? attackChoice(strike, { disabled, onAttack: attack, guide: 'guild-beast', bulk: { left: attacks.left, onAttack: attackMany } })
      : h('button', {
          type: 'button',
          class: 'button button--system',
          'data-guide': 'guild-beast',
          text: texts.attack,
          disabled,
          onClick: (event) => withButton(event.currentTarget, () => attack()),
        });
    return [
      h(
        'div',
        { class: 'guild-beast-head', 'data-guide': 'guild-beast' },
        h('span', { class: 'guild-beast-art' }, monsterSprite(beast.monsterId)),
        h(
          'div',
          { class: 'guild-beast-who' },
          h('p', { class: 'guild-beast-name', text: beast.name }),
          h('p', { class: 'guild-beast-meta', text: [filled(texts.level, { level: beast.level }), beast.regionName].filter(Boolean).join(' · ') }),
        ),
      ),
      hpBar(beast),
      beast.fallen
        ? h('p', { class: 'guild-beast-fallen', text: [filled(texts.fallen, { at: dateTimeFormat.format(new Date(beast.fallenAt)) }), beast.fallenBy && filled(texts.lastBlow, { name: beast.fallenBy })].filter(Boolean).join(' ') })
        : h('p', { class: 'muted', text: texts.until }),
      !beast.fallen && [
        strike && classDayPart(strike),
        strike && undercutsPart(strike),
        h('p', { class: 'guild-beast-attacks', text: [filled(texts.attacksLeft, { left: attacks.left, perDay: attacks.perDay }), attacks.left === 0 && texts.newAttacks].filter(Boolean).join('. ') }),
        button,
      ],
    ];
  }

  // The last attack: what it took off the bar and the lines of its fight.
  function lastPart() {
    if (!last) return null;
    const { texts } = view;
    return h(
      'div',
      { class: 'guild-beast-last' },
      h('p', { text: attackText(last, texts, view.strike) }),
      last.log.length > 0 &&
        h(
          'details',
          { class: 'guild-beast-log' },
          h('summary', { class: 'how-toggle', text: texts.log }),
          h(
            'ol',
            {},
            last.log.map((line) => h('li', { text: line })),
          ),
        ),
    );
  }

  function chestsPart() {
    const { chests, texts } = view;
    if (chests.length === 0 && !opened) return null;
    return h(
      'div',
      { class: 'guild-beast-chests' },
      h('h3', { class: 'guild-beast-subtitle', text: texts.chestTitle }),
      opened && h('p', { class: 'guild-beast-opened', text: opened.text }),
      opened && lootPart(),
      chests.map((chest) =>
        h(
          'div',
          { class: 'guild-beast-chest' },
          h('p', { text: filled(chest.fallen ? texts.chestFallen : texts.chestShare, { week: weekLabel(chest.week), share: chest.share }) }),
          h('p', { class: 'muted', text: filled(texts.chestUntil, { until: lastDay(chest.until) }) }),
          h('button', { type: 'button', class: 'button button--system', text: texts.open, onClick: (event) => withButton(event.currentTarget, () => claim(chest.week)) }),
        ),
      ),
    );
  }

  // The "Wkład tygodnia": who hit the beast, how much and how often, folded
  // under the number of them once someone has. A tap on an ally's name
  // opens its character card, as in the Ranking or the chat (profile.js),
  // with what that card offers (the author, 10.11.2026: „Przy bossie
  // gildii opcja kliknięcia i podejrzenia sojusznika - jego karty
  // postaci.”).
  function contributionPart() {
    const { contribution, own, texts } = view;
    const [one, few, many] = texts.attackForms;
    if (contribution.length === 0) return [h('h3', { class: 'guild-beast-subtitle', text: texts.contribution }), h('p', { class: 'muted', text: texts.noHits })];
    return foldPart(
      { key: 'guild-beast-contribution', title: texts.contribution, line: filled(texts.contributionLine, { count: formatNumber(contribution.length) }), open: false },
      own.hits > 0 && h('p', { class: 'guild-beast-own', text: filled(texts.own, { damage: formatNumber(own.damage) }) }),
      h(
            'ol',
            { class: 'guild-beast-ranking' },
            contribution.map((entry) =>
              h(
                'li',
                { class: `guild-beast-row${entry.own ? ' guild-beast-row--own' : ''}` },
                h(
                  'span',
                  { class: 'guild-beast-row-name' },
                  h('button', {
                    type: 'button',
                    class: 'chat-name guild-beast-ally',
                    text: entry.name,
                    'aria-label': t('{name}: zobacz postać', { name: entry.name }),
                    onClick: (event) => withButton(event.currentTarget, () => openProfile(entry.name)),
                  }),
                ),
                h('span', { class: 'guild-beast-row-damage', text: `${formatNumber(entry.damage)} HP · ${formatNumber(entry.hits)} ${plural(entry.hits, one, few, many)}` }),
              ),
            ),
          ),
    );
  }

  // The Róg zbiórki over the card, in a guild; it asks for the Bestia anew
  // when the rally starts or ends, so the bonus shows as it is.
  function rallyPart() {
    clearTimeout(turn);
    turn = null;
    const rally = view.strike?.rally;
    rallyBox.hidden = !rally;
    if (!rally) return fill(rallyBox);
    fill(rallyBox, rallyCard(rally, { onChange: (next) => show({ ...view, strike: { ...view.strike, rally: next } }) }));
    const wait = rallyTurn(rally);
    if (wait !== null && wait < 2 ** 31) turn = setTimeout(refresh, wait);
  }

  function render() {
    const { texts } = view;
    const how = howItWorks(texts.lead, [...texts.rules, ...(view.strike?.texts.how ?? [])]);
    rallyPart();
    if (!view.beast) {
      fill(card, title(), h('p', { class: 'muted', text: texts.noGuild }), chestsPart(), how);
      return;
    }
    fill(card, title(), how, beastPart(), lastPart(), chestsPart(), contributionPart());
  }

  // The character changed (an exploration began or its report was
  // claimed): the card again, as it is now.
  const unsubscribe = onCharacterChange(() => {
    if (view && !gone) render();
  });

  function refresh() {
    return call('GET', '/api/guild/beast')
      .then(show)
      .catch((error) => {
        if (!gone) fill(card, h('p', { class: 'muted', text: error.message ?? t('Nie udało się wczytać Bestii Gildii.') }));
      });
  }
  refresh();

  return {
    unmount() {
      gone = true;
      clearTimeout(turn);
      unsubscribe();
      rallyBox.remove();
      card.remove();
    },
  };
}
