// The Wieże in the Walka (src/server/towers.js), from character level 50:
// each tower with its next floor, entered without a daily limit (0.5.93):
// always the first one not won yet, never one lower or higher (the author,
// 7.11.2026: "stopień po prostu masz konkretny i nie mozesz zejsc nizej ani
// wyżej"). Since the rework of 2.12.2026 the floors go on without end, each
// with a fixed group of creatures of different lands, the same for
// everyone (DECISIONS.md, "Nowe Wieże: przebudowa"). The card shows the
// next floor, its level, its creatures (an elite and a champion marked),
// what waits there (a champion's trophies while its floor is not won yet,
// the tower's chest not taken yet), what a win pays, who climbs beside the
// character in the Wieża Przymierzy, and "Wejdź", whose report opens at
// once. While the character is on an exploration, or its report waits,
// the towers wait for it (towers.js). Over each card its tower, huge and
// grim (data/towers.json, place; the author: "ogromne budzące grozę
// Wieże"). A board of the floors comes later. The words are shown in the
// page's language (t(), i18n.js).

import { placeArt } from '../art.js';
import { combatModes } from '../combat-modes.js';
import { fill, h } from '../dom.js';
import { formatDecimal, formatNumber } from '../format.js';
import { t } from '../i18n.js';
import { activityFinished, call, isUnlocked, reportCache, state, unlockInfo } from '../state.js';
import { howItWorks, systemLink, systemPanel, withButton } from '../ui.js';

export function mountTowers(container, { navigate }) {
  let view = null;
  let gone = false;

  const heading = () => [h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Walka') })), combatModes('towers', navigate)];

  function show(message) {
    if (gone) return;
    if (message) {
      fill(container, ...heading(), systemPanel(message));
      return;
    }
    fill(
      container,
      ...heading(),
      h(
        'section',
        { class: 'card towers-intro' },
        h('p', { class: 'towers-entries', 'data-guide': 'towers-entries', text: t('Do Wież wchodzisz bez limitu.') }),
        howItWorks(
          t('Wejście to jedna walka na pierwszym niezdobytym piętrze, z wynikiem od razu.'),
          t(
            'Postać walczy z pełnym HP, bez mikstur i bez ich bonusów. W czasie pracy w profesji wejść można, a w czasie wyprawy Wieże czekają na powrót postaci. Wygrana prowadzi piętro wyżej, a po przegranej czeka to samo piętro z tymi samymi stworami. Każde piętro ma stały skład, ten sam dla wszystkich: od 2 do 5 stworów z różnych krain. Piętro 1 ma poziom {first}, każde następne o jeden więcej, aż do {cap}, a z każdym piętrem System coraz mocniej wzmacnia stwory. Co {eliteEvery}. piętro czeka elita, co {championEvery}. czempion z obstawą, a co {bossEvery}. kilku czempionów naraz. Co {chestEvery}. piętro daje skrzynię Wieży, a czempion zostawia trofeum tylko za pierwszym zwycięstwem na swoim piętrze. Im wyżej, tym większa szansa na rzadsze przedmioty i materiały, a przedmioty mają Twój poziom. W Wieży Przymierzy stwory są silniejsze z każdym walczącym po Twojej stronie. Otwartych pięter jest {open}, a z początkiem każdego miesiąca dochodzi {more} nowych.',
            {
              first: view.firstFloorLevel,
              cap: view.levelCap,
              eliteEvery: view.eliteEvery,
              championEvery: view.championEvery,
              bossEvery: view.bossEvery,
              chestEvery: view.chestEvery,
              open: formatNumber(view.open.floors),
              more: formatNumber(view.open.next.floors - view.open.floors),
            },
          ),
        ),
      ),
      exploring() && systemPanel(exploring(), waitLink()),
      view.towers.map(towerCard),
    );
  }

  // Why the towers wait: an exploration under way, or its report to claim,
  // in the server's words; null when the character may go in.
  function exploring() {
    const activity = state.character.activity;
    if (activity?.kind !== 'hunt') return null;
    return activityFinished(activity)
      ? t('Wyprawa się skończyła. Odbierz raport w Walce, a potem wejdź do Wieży.')
      : t('Postać jest na wyprawie. Wejdziesz do Wież po jej powrocie.');
  }

  // Where the wait ends: the Walka for an exploration's report.
  function waitLink() {
    const activity = state.character.activity;
    return activityFinished(activity) && systemLink('#/walka', t('Odbierz raport'));
  }

  // What a win on the floor `next` pays, in words: its gold, the materials'
  // pieces with the odds of a rarer piece on that floor, and the chance of
  // an item (towerGold, towerMaterials in the engine; the author: "o wiele
  // więcej - rzadkie łupy i materiały szczególnie legendarne i mityczne",
  // and on 1.12.2026: „Za dużo też zewsząd leci mitycznych, boskich a nawet
  // legendarnych materiałów i przedmiotów”). A piece is never below its
  // creature's rarity, so the step's lowest rarity is the creature's own
  // and the others, each rarer than any ordinary creature's material
  // (tools/validate-data.mjs), the chances of a rarer piece.
  function lootText(next) {
    const { pieces, rarities, itemChance } = view.loot;
    const step = rarities.filter((one) => one.fromFloor <= next.floor).at(-1) ?? rarities[0];
    const total = Object.values(step.rarities).reduce((sum, weight) => sum + weight, 0);
    const order = state.content.rarities.map((rarity) => rarity.id);
    const lowest = Math.min(...Object.keys(step.rarities).map((id) => order.indexOf(id)));
    const odds = Object.entries(step.rarities)
      .filter(([id]) => order.indexOf(id) > lowest)
      .map(([id, weight]) => `${state.content.rarities.find((rarity) => rarity.id === id)?.forms.pl ?? id} ${formatDecimal((weight / total) * 100)}%`)
      .join(', ');
    const values = { gold: formatNumber(next.gold), pieces, odds, chance: Math.round(itemChance * 100) };
    return odds
      ? t('Za wygraną zgarniesz: {gold} złota, {pieces} materiały stworów piętra (czasem rzadsze: {odds}), a z szansą {chance}% przedmiot.', values)
      : t('Za wygraną zgarniesz: {gold} złota, {pieces} materiały stworów piętra, a z szansą {chance}% przedmiot.', values);
  }

  // The floor's creatures, an elite and a champion marked.
  const creatures = (next) =>
    next.members
      .map((member) =>
        member.champion
          ? t('{name} (czempion, poz. {level})', { name: member.name, level: member.level })
          : member.elite
            ? t('{name} (elita, poz. {level})', { name: member.name, level: member.level })
            : t('{name} (poz. {level})', { name: member.name, level: member.level }),
      )
      .join(', ');

  function towerCard(tower) {
    const next = tower.next;
    const floor = next.floor;
    // The narrator's Wieże chapter points at the cards and at what waits on
    // the Wieża Solo's floor (narrator.js).
    const chest = next.chest && !tower.chests.includes(floor);
    // A champion leaves its trophy only at the first win of its floor (483
    // A), and only on a floor of trophiesFrom's level or higher
    // (next.trophy); of several champions one.
    const trophy = next.trophy && !(tower.champions ?? []).includes(floor);
    const champions = next.members.filter((member) => member.champion).length;
    const waits = [
      next.kind === 'boss'
        ? trophy
          ? t('{count} czempionów i trofeum', { count: champions })
          : t('{count} czempionów', { count: champions })
        : next.kind === 'champion'
          ? trophy
            ? t('czempion i jego trofeum')
            : t('czempion')
          : next.kind === 'elite'
            ? t('elita')
            : null,
      chest && t('skrzynia Wieży'),
    ].filter(Boolean);
    const details = h(
      'div',
      { class: 'tower-floor', 'data-guide': `tower-${tower.id}-floor` },
      h(
        'div',
        { class: 'tower-floor-text' },
        h('p', { class: 'tower-floor-title', text: t('Piętro {floor} · poz. {level}', { floor: formatNumber(floor), level: next.level }) }),
        h('p', { text: t('Stwory: {creatures}.', { creatures: creatures(next) }) }),
        waits.length > 0 && h('p', { class: 'tower-waits', text: t('Czeka: {gifts}.', { gifts: waits.join(', ') }) }),
        h('p', { class: 'muted', text: t('System wzmacnia tu stwory ×{strength}.', { strength: formatDecimal(next.strength) }) }),
        view.loot && h('p', { text: lootText(next) }),
      ),
    );
    const enter = h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: Boolean(tower.missing) || Boolean(exploring()),
      text: t('Wejdź na piętro {floor}', { floor }),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const { report } = await call('POST', '/api/towers/enter', { tower: tower.id, floor });
          reportCache.set(String(report.id), report);
          state.freshReport = String(report.id);
          navigate(`#/raport/${report.id}`);
        }),
    });

    const art = tower.place && placeArt(tower.place);
    const head = h('div', { class: `tower-head${art ? ' tower-head--art' : ''}` }, h('h2', { class: 'card-title', text: tower.name }));
    if (art) head.style.setProperty('--place-art', `url("${art}")`);
    const climbers =
      tower.missing ??
      (tower.partners.length > 0 || tower.companions.length > 0
        ? t('Z Tobą: {climbers}.', {
            climbers: [...tower.partners.map((partner) => t('{name} (poz. {level})', { name: partner.name, level: partner.level })), ...tower.companions].join(', '),
          })
        : null);
    return h(
      'section',
      { class: 'card tower-card', 'data-guide': `tower-${tower.id}`, 'aria-label': tower.name },
      head,
      h('p', { class: 'muted', text: t('Najwyżej zdobyte: {best}.', { best: tower.best > 0 ? t('piętro {floor}', { floor: formatNumber(tower.best) }) : t('jeszcze żadne') }) }),
      climbers && h('p', { class: tower.missing ? 'tower-missing' : 'muted', text: climbers }),
      details,
      enter,
    );
  }

  if (!isUnlocked('towers')) {
    const unlock = unlockInfo('towers');
    show(t('Wieże odblokujesz na poziomie postaci {level}. Twój poziom: {own}.', { level: unlock.level, own: state.character.level }));
    return { unmount() {} };
  }

  fill(container, ...heading(), h('p', { class: 'muted', text: t('Wczytywanie…') }));
  call('GET', '/api/towers')
    .then(({ towers }) => {
      view = towers;
      show();
    })
    .catch((error) => show(error.message ?? t('Nie udało się wczytać Wież.')));

  return {
    // The character changed (an exploration began or its report was
    // claimed): the cards again, as they are now.
    update() {
      if (view) show();
    },
    unmount() {
      gone = true;
    },
  };
}
