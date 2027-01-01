// MAKIETA (?makieta=poziom): „Obniżanie poziomu” at the Pustelnik's (DECISIONS.md, „Lista na
// później”, 10; a player, 30.12.2026: „mam mityczny talizman, który mogłabym założyć na moją
// drugą postać już teraz z uwagi na rangę […], ale nie mogę tego zrobić, gdyż sam poziom
// przedmiotu jest bardzo wysoki”). The fourth square of the Przestrzeń Czasu and its page, in
// the room of the Losowanie jakości beside it (hermit-quality.js, its scene hermit-glass.js):
// the item lies in the left bulb, and in the right one the face of the character of the account
// it is for, whose level it gets; under them the item now and brought down to that level.
//
// Real screens fed with a made-up account (hermit-level-fixture.js): the server is asked for
// nothing and told nothing, and without the query the hut is as it was (hermit.js). The words
// are the mock-up's, in Polish alone.

import { formShown, itemSprite, portraitFace, resourceArt, timePointsArt } from './art.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { glideIntoSight } from './fx-kit.js';
import { createGlass } from './hermit-glass.js';
import { ITEMS, PEOPLE } from './hermit-level-fixture.js';
import { itemTitle, upgradeBadge } from './screens/character.js';
import { playSound } from './sound.js';
import { closeSheet, confirmAction, openSheet, toast, withButton } from './ui.js';

/** Whether the address asks for the mock-up. */
export const LEVEL_MOCK = new URLSearchParams(globalThis.location?.search ?? '').get('makieta') === 'poziom';
export const LEVEL_NAME = 'Obniżanie poziomu';
/** What the Przestrzeń Czasu says of itself with the fourth square in it. */
export const TIME_LEAD = 'Kup Punkty Czasu albo zmień przedmiot: jego przypisanie do konta, jakość lub poziom.';
/** The square (hermit.js, timeDoors). */
export const levelDoor = (base) => ({ id: 'level', art: 'hermit-level', name: LEVEL_NAME, hash: `${base}/time/level`, note: 'Dla innej Twojej postaci' });

// Why an item is not for a character, under its face and in a toast.
const WHY = {
  chest: () => ({ short: 'od 20. poziomu', long: ({ name }) => `${name} ma jeszcze zamkniętą Skrzynię Konta. Otworzy się na 20. poziomie.` }),
  class: () => ({ short: 'inna klasa', long: ({ name }) => `${name} nie nosi takich przedmiotów.` }),
  rank: ({ from }) => ({ short: 'za wysoka Ranga', long: ({ name }) => `${name} założy przedmiot tej Rangi od ${from}. poziomu klasy.` }),
  wears: () => ({ short: 'już go założy', long: ({ name }) => `${name} może go założyć już teraz.` }),
};
const forSomeone = (item) => PEOPLE.some(({ id }) => item.people[id].to);

// The page stays the same one while the hut's is drawn anew around it.
let kept = null;
export function levelPage() {
  if (!kept?.isConnected) kept = createPage();
  return kept;
}

function createPage() {
  // What is in the glass and for whom; the level that runs down while it is played; what came of it.
  let item = null;
  let person = null;
  let playing = null;
  let done = false;
  const left = ITEMS.slice();
  const glass = createGlass();
  const spots = h('div', { class: 'glass-spots' });
  glass.element.append(spots);
  const body = h('div', { class: 'quality-body' });
  const element = h('div', { class: 'card stack hermit-panel quality-panel level-panel' }, glass.element, body);
  glass.element.addEventListener('click', () => playing && glass.skip());
  const offer = () => item.people[person.id];

  function draw() {
    drawSpots();
    if (!item) return fill(body, lead());
    fill(
      body,
      h('p', { class: 'quality-name' }, h('span', { class: 'quality-name-item', vars: { '--rarity': item.color }, text: itemTitle(item) })),
      h('div', { class: 'quality-sides' }, sideNow(), sideThen()),
      done ? whereItLies() : priceAndButton(),
    );
  }

  const lead = () => [
    h('p', { class: 'quality-lead', text: 'Wybierz przedmiot i swoją postać. Pustelnik cofnie przedmiot w czasie do jej poziomu.' }),
    h('p', { class: 'chamber-hint', text: 'Rzadkość, afiksy, jakość, ulepszenia, gwiazdki i kamień zostają, maleją tylko liczby.' }),
    h('p', { class: 'chamber-hint', text: 'Kowal nie podniesie już poziomu takiego przedmiotu.' }),
  ];

  // Over the bulbs: the item on the left, and whom it is for on the right.
  function drawSpots() {
    const busy = playing !== null || done;
    fill(
      spots,
      !busy && [
        h(
          'button',
          { type: 'button', class: `glass-spot glass-spot--left${item ? '' : ' glass-spot--empty'}`, 'aria-label': item ? `${itemTitle(item)}: wybierz inny przedmiot` : 'Wybierz przedmiot', onClick: pickItem },
          !item && icon('plus', { size: 26 }),
        ),
        h('span', { class: 'chamber-note glass-note', 'aria-hidden': 'true', text: item ? 'Zmień' : 'Wybierz' }),
      ],
      !busy &&
        item && [
          h('button', { type: 'button', class: 'glass-spot glass-spot--right glass-who', 'aria-label': `Dla kogo: ${person.name}. Wybierz inną postać`, onClick: pickPerson }, face(person)),
          h('span', { class: 'chamber-note glass-note glass-note--right', 'aria-hidden': 'true', text: 'Dla kogo?' }),
        ],
    );
  }

  const face = (one) => portraitFace(one.classId, one.appearance, { skin: one.skin, evolution: formShown(one), span: 50 });

  // One side: its level large and the bar of it, the item's main number so, and from when it can be worn.
  const side = ({ label, level, main, fits, better = false }) =>
    h(
      'div',
      { class: `quality-side${better ? ' quality-side--better' : ''}` },
      h('p', { class: 'quality-side-label', text: label }),
      h('p', { class: 'quality-percent level-side' }, h('small', { text: 'poz.' }), ' ', h('span', { text: String(level) })),
      h('span', { class: 'quality-bar', vars: { '--roll': `${(100 * level) / item.level}%` }, 'aria-hidden': 'true' }),
      h('p', { class: 'quality-line' }, main && [h('span', { class: 'quality-line-name', text: item.main.label }), ' ', h('strong', { text: main })]),
      h('p', { class: 'level-fits', text: fits }),
    );
  const sideNow = () => side({ label: done ? 'Przedtem' : 'Teraz', level: item.level, main: item.main.text, fits: `pasuje od ${item.wear}. poziomu` });
  const sideThen = () => (playing !== null ? side({ label: person.name, level: playing, main: null, fits: ' ' }) : side({ label: person.name, level: offer().to, main: offer().main, fits: 'pasuje od razu', better: done }));

  const price = () => {
    const { gold, timePoints } = offer();
    return h(
      'ul',
      { class: 'quality-cost', 'aria-label': 'Koszt' },
      h('li', {}, resourceArt('gold', 18), ' ', `${formatNumber(gold)} złota`),
      h('li', {}, timePointsArt(18), ' ', countOf(timePoints, 'Punkt Czasu', 'Punkty Czasu', 'Punktów Czasu')),
    );
  };
  const priceAndButton = () => h('div', { class: 'quality-pay' }, price(), h('button', { type: 'button', class: 'button button--system quality-draw', text: 'Obniż poziom', disabled: playing !== null, onClick: (event) => bringDown(event.currentTarget) }));

  const whereItLies = () =>
    h(
      'div',
      { class: 'quality-pay' },
      h('p', { class: 'quality-lead', text: `Czeka na ${person.appearance === 'female' ? 'nią' : 'niego'} w\u00a0Skrzyni Konta.` }),
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: 'Wybierz następny przedmiot',
        onClick: () => {
          left.splice(left.indexOf(item), 1);
          [item, person, done] = [null, null, false];
          glass.show({});
          draw();
        },
      }),
    );

  const intoSight = (...parts) => (element.isConnected ? glideIntoSight(...parts) : null);

  // All its numbers before and after, and a yes, as there is no way back; then the scene tells it.
  async function bringDown(button) {
    const { to, lines } = offer();
    const row = (name, was, will) => h('li', {}, h('span', { text: name }), h('span', { class: 'forge-line-was', text: was }), icon('chevron', { size: 14 }), h('strong', { text: will }));
    const numbers = item.lines.map(([name, was], index) => [name, was, lines[index]]).filter(([, was, will]) => was !== will);
    const sure = await confirmAction({
      title: `Obniżyć do ${to}. poziomu?`,
      text: 'Nie da się tego odwrócić: Kowal nie podniesie już poziomu tego przedmiotu. Przedmiot przypisze się też do konta.',
      confirmLabel: 'Obniż',
      details: h('ul', { class: 'forge-lines level-lines' }, row('Poziom', String(item.level), String(to)), numbers.map((line) => row(...line))),
    });
    if (!sure) return;
    await withButton(button, async () => {
      playing = item.level;
      draw();
      await intoSight(glass.element, { then: body.querySelector('.quality-sides') });
      if (element.isConnected) playSound('system');
      await glass.draw({
        item,
        better: true,
        gone: true,
        onShare: (share) => {
          // Quick at first and slower to its place, as a wheel stops.
          const level = Math.round(item.level - (item.level - to) * (1 - (1 - share) ** 3));
          if (playing === null || level === playing) return;
          playing = level;
          const now = body.querySelectorAll('.quality-side')[1];
          now?.querySelector('.level-side span').replaceChildren(String(level));
          now?.querySelector('.quality-bar').style.setProperty('--roll', `${(100 * level) / item.level}%`);
        },
      });
      playing = null;
      done = true;
      if (element.isConnected) playSound('collect');
      draw();
      await intoSight(body.querySelector('.quality-sides'));
    });
  }

  // The bag's items with their levels: those some character can have, and the others dimmed.
  function pickItem() {
    const tile = (one) => {
      const fits = forSomeone(one);
      return h(
        'li',
        { class: `quality-pick${fits ? '' : ' chamber-bag-off'}` },
        h(
          'button',
          { type: 'button', class: 'slot slot--bag', vars: { '--rarity': one.color }, 'aria-label': `${itemTitle(one)}, ${one.rarityName}, poziom ${one.level}`, onClick: () => (fits ? take(one) : toast('Nie ma dla kogo go obniżyć.')) },
          itemSprite(one),
          upgradeBadge(one),
        ),
        h('span', { class: 'quality-pick-percent', text: String(one.level) }),
      );
    };
    const take = (one) => {
      item = one;
      person = PEOPLE.find(({ id }) => id === person?.id && one.people[id].to) ?? PEOPLE.find(({ id }) => one.people[id].to);
      closeSheet();
      glass.show({ left: one });
      draw();
    };
    const part = (name, items) => items.length > 0 && [h('p', { class: 'field-label', text: name }), h('ul', { class: 'bag-grid quality-picks' }, items.map(tile))];
    openSheet(
      h(
        'section',
        { class: 'bag bag--pack ornate chamber-bag', 'aria-labelledby': 'level-pick-title' },
        h('div', { class: 'bag-head' }, h('h2', { class: 'section-title', id: 'level-pick-title', text: 'Wybierz przedmiot' })),
        h('p', { class: 'bag-note', text: 'Liczba pod przedmiotem to jego poziom.' }),
        part('Dla Twoich postaci', left.filter(forSomeone)),
        part('Nie ma dla kogo obniżyć', left.filter((one) => !forSomeone(one))),
      ),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: 'Zamknij', onClick: closeSheet })),
    );
  }

  // The account's characters: each with the level the item would get, or why it is not for it.
  function pickPerson() {
    const tile = (one) => {
      const { to, ...no } = item.people[one.id];
      const why = to ? null : WHY[no.why](no);
      return h(
        'li',
        {},
        h(
          'button',
          {
            type: 'button',
            class: `people-tile level-who${why ? ' level-who--off' : ''}${one === person ? ' people-tile--own' : ''}`,
            'aria-pressed': String(one === person),
            onClick: () => {
              if (why) return toast(why.long(one));
              person = one;
              closeSheet();
              draw();
            },
          },
          h('span', { class: 'people-frame' }, h('span', { class: 'people-face' }, face(one))),
          h('b', { class: 'people-name', text: one.name }),
          h('span', { class: 'people-line', text: why ? why.short : `${to}. poziom` }),
        ),
      );
    };
    openSheet(
      h('h2', { class: 'sheet-title', text: 'Dla kogo?' }),
      h('p', { class: 'sheet-text', text: 'Przedmiot dostanie poziom tej postaci i poczeka na nią w Skrzyni Konta.' }),
      h('ul', { class: 'level-people' }, PEOPLE.map(tile)),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: 'Zamknij', onClick: closeSheet })),
    );
  }

  draw();
  return element;
}
