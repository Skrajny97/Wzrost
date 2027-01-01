// „Obniżanie poziomu” at the Pustelnik's (a player, 30.12.2026: „mam mityczny
// talizman, który mogłabym założyć na moją drugą postać już teraz z uwagi na
// rangę […], ale nie mogę tego zrobić, gdyż sam poziom przedmiotu jest bardzo
// wysoki”; the mock-up accepted by the author on 1.01.2027, 4043). The fourth
// square of the Przestrzeń Czasu and its page, in the room of the Losowanie
// jakości beside it (hermit-quality.js, its scene hermit-glass.js): an item of
// the bag lies in the left bulb, and out of the right one looks the character of
// the account it is for, whose level it gets; under them the item as it is and as
// it would be. Then time runs it through the glass, its level running down
// beside it, and it waits for that character in the Skrzynia Konta.
//
// The server is asked only here, not with the Osada (src/server/hermit-level.js):
// for the account's characters and the items some of them could have (`page`:
// people, items, free), then for the item chosen as each of them would get it
// (`offer`: its level, main number and from when it is worn, and by character
// either `to`, the price and the numbers, or `why` it is not for them).

import { formShown, itemSprite, portraitFace, resourceArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { glideIntoSight } from './fx-kit.js';
import { breaking } from './guild-people-parts.js';
import { createGlass } from './hermit-glass.js';
import { t } from './i18n.js';
import { itemTip } from './item-tip.js';
import { detailsFold, powerChange, raisedPower, simpleMode } from './power.js';
import { itemTitle, sortedTiles, sortPlace, upgradeBadge } from './screens/character.js';
import { playSound } from './sound.js';
import { call, state } from './state.js';
import { closeSheet, confirmAction, openSheet, toast, withButton } from './ui.js';

const PATH = '/api/settlement/hermit/level';
const bagItems = () => state.character.bag ?? [];
const bagNow = () => bagItems().map(({ id }) => id).join();

// Why an item is not for a character, under its face.
const WHY = {
  chest: ({ from }) => t('od {level}. poziomu', { level: from }),
  class: () => t('inna klasa'),
  rank: () => t('za wysoka Ranga'),
  wears: () => t('już go założy'),
};

// The page stays the same one while the hut's is drawn anew around it, so what
// runs through the glass runs on; left and come back to, it begins again.
let kept = null;
export function levelPage(hermit, { load }) {
  if (kept?.element.isConnected) kept.follow(hermit, load);
  else kept = createPage(hermit, load);
  return kept.element;
}

function createPage(hermit, load) {
  // What the server said of the account and the bag, and the bag it said it of: a trip
  // that ends meanwhile brings more to it, and the page asks again.
  let page = null;
  let asked = null;
  // The item in the glass and its offer, and the character it is for.
  let item = null;
  let offer = null;
  let person = null;
  // The level running down while the scene plays, and once it has: done.
  let playing = null;
  let done = false;
  const glass = createGlass();
  const spots = h('div', { class: 'glass-spots' });
  glass.element.append(spots);
  const body = h('div', { class: 'quality-body' });
  const element = h('div', { class: 'card stack hermit-panel quality-panel level-panel', 'data-guide': 'hermit-level' }, glass.element, body);
  glass.element.addEventListener('click', () => playing !== null && glass.skip());

  const ready = async () => {
    const bag = bagNow();
    if (!page || asked !== bag) [page, asked] = [(await call('GET', PATH)).level, bag];
  };
  const terms = () => offer.people[person.id];

  function draw() {
    drawSpots();
    if (!offer) return fill(body, lead());
    fill(
      body,
      h('p', { class: 'quality-name' }, h('span', { class: 'quality-name-item', vars: { '--rarity': item.color }, text: itemTitle(item) })),
      h('div', { class: 'quality-sides' }, sideNow(), sideThen()),
      done ? whereItLies() : priceAndButton(),
    );
  }

  // What he does and the rules of it, until an item is chosen.
  const lead = () => [
    h('p', { class: 'quality-lead', text: hermit.spaces.level.description }),
    h('p', { class: 'chamber-hint', text: t('Rzadkość, afiksy, jakość, ulepszenia, gwiazdki i kamień zostają, maleją tylko liczby.') }),
    h('p', { class: 'chamber-hint', text: t('Kowal nie podniesie już poziomu takiego przedmiotu.') }),
  ];

  // Over the bulbs: the item in the left one, and whom it is for in the right one.
  function drawSpots() {
    const still = playing === null && !done;
    fill(
      spots,
      still && [
        h(
          'button',
          {
            type: 'button',
            class: `glass-spot glass-spot--left${item ? '' : ' glass-spot--empty'}`,
            'aria-label': item ? t('{name}: wybierz inny przedmiot', { name: itemTitle(item) }) : t('Wybierz przedmiot'),
            onClick: (event) => withButton(event.currentTarget, pickItem),
          },
          !item && icon('plus', { size: 26 }),
        ),
        h('span', { class: 'chamber-note glass-note', 'aria-hidden': 'true', text: item ? t('Zmień') : t('Wybierz') }),
      ],
      still &&
        offer && [
          h('button', { type: 'button', class: 'glass-spot glass-spot--right glass-who', 'aria-label': t('Dla kogo: {name}. Wybierz inną postać.', { name: person.name }), onClick: pickPerson }, face(person)),
          h('span', { class: 'chamber-note glass-note glass-note--right', 'aria-hidden': 'true', text: t('Dla kogo?') }),
        ],
    );
  }

  const face = (one) => portraitFace(one.classId, one.appearance, { skin: one.skin, evolution: formShown(one), outfit: one.outfit, span: 50 });

  // One side: its level large and the bar of it, the item's main number so (in the
  // simplified mode the Moc it gives the one it is for), and from when it is worn.
  const side = ({ label, level, line, fits, better = false }) =>
    h(
      'div',
      { class: `quality-side${better ? ' quality-side--better' : ''}` },
      h('p', { class: `quality-side-label${label.length > 16 ? ' quality-side-label--long' : ''}`, text: breaking(label) }),
      h('p', { class: 'quality-percent level-side' }, h('small', { text: t('poz.') }), ' ', h('span', { class: 'level-number', text: String(level) })),
      h('span', { class: 'quality-bar', vars: { '--roll': `${(100 * level) / offer.level}%` }, 'aria-hidden': 'true' }),
      h('p', { class: 'quality-line' }, line),
      h('p', { class: 'level-fits', text: fits }),
    );
  const byPower = () => simpleMode() && Boolean(terms().power);
  const number = (name, text) => [h('span', { class: 'quality-line-name', text: name }), ' ', h('strong', { text })];
  const sideNow = () =>
    side({
      label: done ? t('Przedtem') : t('Teraz'),
      level: offer.level,
      line: byPower() ? number(t('Moc'), formatNumber(terms().power.now)) : number(offer.label, offer.text),
      fits: t('pasuje od {level}. poziomu', { level: offer.wear }),
    });
  const sideThen = () => {
    if (playing !== null) return side({ label: person.name, level: playing, line: ' ', fits: '\u00a0' });
    const { to, main, power } = terms();
    return side({ label: person.name, level: to, line: byPower() ? [number(t('Moc'), formatNumber(power.item)), ' ', powerChange(power.change)] : number(offer.label, main), fits: t('pasuje od razu'), better: done });
  };

  function priceAndButton() {
    const { gold, timePoints } = terms();
    const still = playing === null;
    const short = { gold: still && state.character.gold < gold, time: still && (state.character.timePoints ?? 0) < timePoints, chest: still && !person.own && page.free < 1 };
    const price = (art, text, missing) => h('li', { class: missing ? 'quality-cost--missing' : null }, art, ' ', text);
    return h(
      'div',
      { class: 'quality-pay' },
      h(
        'ul',
        { class: 'quality-cost', 'aria-label': t('Koszt') },
        price(resourceArt('gold', 18), t('{gold} złota', { gold: formatNumber(gold) }), short.gold),
        price(timePointsArt(18), countOf(timePoints, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu'), short.time),
      ),
      h('button', {
        type: 'button',
        class: 'button button--system quality-draw',
        text: short.gold ? t('Brakuje złota') : short.time ? t('Brakuje Punktów Czasu') : short.chest ? t('Skrzynia Konta jest pełna') : t('Obniż poziom'),
        disabled: !still || short.gold || short.time || short.chest,
        onClick: (event) => bringDown(event.currentTarget),
      }),
    );
  }

  const whereItLies = () =>
    h(
      'div',
      { class: 'quality-pay' },
      h('p', { class: 'quality-lead', text: person.own ? t('Leży w Twoim plecaku.') : person.appearance === 'female' ? t('Czeka na nią w Skrzyni Konta.') : t('Czeka na niego w Skrzyni Konta.') }),
      h('button', { type: 'button', class: 'button button--world', text: t('Wybierz następny przedmiot'), onClick: () => empty() }),
    );

  // The glass empty again, as the page opens.
  function empty() {
    [item, offer, done] = [null, null, false];
    glass.show({});
    draw();
  }

  // On a small phone the page scrolls to what is played, unless the player has
  // left it meanwhile.
  const intoSight = (...parts) => (element.isConnected ? glideIntoSight(...parts) : null);

  // All its numbers before and after and a yes, as there is no way back; then it is
  // paid and done by the server at once, and the scene tells it.
  async function bringDown(button) {
    const { to, gold, timePoints, lines, power } = terms();
    const row = (name, was, will) => h('li', {}, h('span', { text: name }), h('span', { class: 'forge-line-was', text: was }), icon('chevron', { size: 14 }), h('strong', { text: will }));
    const level = row(t('Poziom'), String(offer.level), String(to));
    const numbers = lines.filter(({ was, will }) => was !== will).map(({ label, was, will }) => row(label, was, will));
    const list = (...rows) => h('ul', { class: 'forge-lines level-lines' }, rows);
    const sure = await confirmAction({
      title: t('Obniżyć do {level}. poziomu?', { level: to }),
      text: `${t('Nie da się tego odwrócić: Kowal nie podniesie już poziomu tego przedmiotu.')}${offer.bound ? '' : ` ${t('Przedmiot przypisze się też do konta.')}`}`,
      confirmLabel: t('Obniż'),
      details: byPower() ? [list(level), raisedPower({ item: power.item, change: power.item - power.now }), detailsFold(t('Szczegóły: wszystkie liczby'), list(numbers))] : list(level, numbers),
    });
    if (!sure) return;
    await withButton(button, async () => {
      try {
        ({ level: page } = await call('POST', '/api/settlement/hermit', { service: 'level', itemId: item.id, characterId: person.id, to, gold, timePoints }));
        asked = bagNow();
      } catch (error) {
        await again();
        throw error;
      }
      playing = offer.level;
      draw();
      await intoSight(glass.element, { then: body.querySelector('.quality-sides') });
      if (element.isConnected) playSound('system');
      await glass.draw({
        item,
        better: true,
        gone: true,
        onShare: (share) => {
          // Quick at first and slower to its place, as a wheel stops.
          const now = Math.round(offer.level - (offer.level - to) * (1 - (1 - share) ** 3));
          if (playing === null || now === playing) return;
          playing = now;
          const then = body.querySelectorAll('.quality-side')[1];
          then?.querySelector('.level-number').replaceChildren(String(now));
          then?.querySelector('.quality-bar').style.setProperty('--roll', `${(100 * now) / offer.level}%`);
        },
      });
      playing = null;
      done = true;
      if (element.isConnected) playSound('collect');
      draw();
      // The Osada again: the relation with him has grown.
      load();
      await intoSight(body.querySelector('.quality-sides'));
    });
  }

  // Refused, or its answer lost on the way: what is there now, or the glass empty
  // where the item is gone.
  async function again() {
    const { id: itemId } = item;
    page = null;
    try {
      await ready();
      offer = (await call('GET', `${PATH}?itemId=${itemId}`)).offer;
      person = page.people.find(({ id }) => id === person.id && offer.people[id]?.to) ?? page.people.find(({ id }) => offer.people[id]?.to);
      if (person) draw();
      else empty();
    } catch {
      empty();
    }
  }

  // The bag's items with their levels: those some character could have so, and the
  // others dimmed.
  async function pickItem() {
    await ready();
    const fits = new Set(page.items);
    const tile = (one) => {
      const button = h(
        'button',
        {
          type: 'button',
          class: 'slot slot--bag',
          vars: { '--rarity': one.color },
          'aria-label': [itemTitle(one), one.rarityName, t('poziom {level}', { level: one.level })].join(', '),
          onClick: () => (fits.has(one.id) ? take(one) : toast(t('Nie ma dla kogo go obniżyć.'))),
        },
        itemSprite(one),
        upgradeBadge(one),
      );
      return h('li', { class: `quality-pick${fits.has(one.id) ? '' : ' chamber-bag-off'}` }, itemTip(button, one), h('span', { class: 'quality-pick-percent', text: String(one.level) }));
    };
    const [some, none] = [bagItems().filter(({ id }) => fits.has(id)), bagItems().filter(({ id }) => !fits.has(id))];
    const [first, second] = [some, none].map(() => h('ul', { class: 'bag-grid quality-picks' }));
    const sorter = sortPlace('items', bagItems().length, () => {
      fill(first, sortedTiles('items', some, tile));
      fill(second, sortedTiles('items', none, tile));
    });
    const part = (name, items, grid) => items.length > 0 && [h('p', { class: 'field-label', text: name }), grid];
    openSheet(
      h(
        'section',
        { class: 'bag bag--pack ornate chamber-bag', 'aria-labelledby': 'level-pick-title' },
        h('div', { class: 'bag-head' }, h('h2', { class: 'section-title', id: 'level-pick-title', text: t('Wybierz przedmiot') })),
        bagItems().length === 0
          ? h('p', { class: 'muted', text: t('Plecak jest pusty. Łupy z wypraw trafiają tutaj.') })
          : [h('p', { class: 'bag-note', text: t('Liczba pod przedmiotem to jego poziom.') }), sorter, part(t('Dla Twoich postaci'), some, first), part(t('Nie ma dla kogo obniżyć'), none, second)],
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }

  // An item picked lies in the glass at once, and its numbers come after it: for the
  // character picked last, where it can have this one too, else for the first that can.
  async function take(one) {
    closeSheet();
    [item, offer] = [one, null];
    glass.show({ left: one });
    draw();
    try {
      const answer = (await call('GET', `${PATH}?itemId=${one.id}`)).offer;
      if (item !== one) return;
      const can = ({ id }) => Boolean(answer.people[id]?.to);
      person = page.people.find((who) => who.id === person?.id && can(who)) ?? page.people.find(can);
      if (!person) throw new Error(t('Nie ma dla kogo go obniżyć.'));
      offer = answer;
      draw();
    } catch (error) {
      if (item !== one) return;
      page = null;
      empty();
      toast(error.message);
    }
  }

  // The account's characters: each with the level the item would get, or why it is
  // not for it, in full at a tap.
  function pickPerson() {
    const tile = (one) => {
      const { to, why, from, says } = offer.people[one.id] ?? {};
      if (!to && !why) return null;
      return h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: `people-tile level-who${to ? '' : ' level-who--off'}${one === person ? ' people-tile--own' : ''}`,
            'aria-pressed': String(one === person),
            onClick: () => {
              if (!to) return toast(says);
              person = one;
              closeSheet();
              draw();
            },
          },
          h('span', { class: 'people-frame' }, h('span', { class: 'people-face' }, face(one))),
          h('b', { class: `people-name${one.name.length > 12 ? ' people-name--long' : ''}`, text: breaking(one.name) }),
          h('span', { class: 'people-line', text: to ? t('{level}. poziom', { level: to }) : WHY[why]({ from }) }),
        ),
      );
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Dla kogo?') }),
      h('p', { class: 'sheet-text', text: t('Przedmiot dostanie poziom tej postaci i poczeka na nią w Skrzyni Konta.') }),
      h('ul', { class: 'level-people' }, page.people.map(tile)),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
    );
  }

  draw();
  // Asked as the page opens, so that the list opens at once; a refusal is told
  // when the list is asked for.
  ready().catch(() => {});
  return {
    element,
    follow(next, reload) {
      [hermit, load] = [next, reload];
    },
  };
}
