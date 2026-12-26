// The stats screen: levels, the eight stats with their source bars, free
// points (chosen here, sent together with "Zatwierdź") and combat values,
// with the Parametry dodatkowe window behind them.

import { updateChatBubble } from '../chat-bubble.js';
import { scrollArt } from '../art.js';
import { cultivationBonusText } from '../cultivation.js';
import { fill, h, icon } from '../dom.js';
import { fightStyleSection } from '../fight-style.js';
import { formatDecimal, formatFixed, formatHours, formatNotZero, formatNumber, formatPrecise, plural } from '../format.js';
import { t } from '../i18n.js';
import { detailsFold, simpleMode } from '../power.js';
import { realDamageLine } from '../real-damage.js';
import { buildLocked, buildLockedText, call, isUnlocked, state, unlockInfo } from '../state.js';
import { pointsSheet, statArt, statsGiven } from '../stat-points.js';
import { closeSheet, confirmAction, openSheet, systemPanel, withButton } from '../ui.js';

// Segments of the source bar; profession and Core segments appear once unlocked.
// The labels here and below are shown in the page's language (t(), i18n.js).
const SOURCES = [
  { id: 'class', label: 'klasa' },
  { id: 'character', label: 'postać' },
  { id: 'professions', label: 'profesje', unlock: 'professions' },
  { id: 'equipment', label: 'ekwipunek' },
  { id: 'core', label: 'Rdzeń', unlock: 'core' },
];

// What a stat's whole total gives now, in numbers (the author: „lepiej pisz
// ile daja aktualne staty a nie jeden punkt”). Chances and reductions are
// percentage points, shown simply as "%". A value above zero is never
// written as zero (formatNotZero): one point at level 25 read „Wzrośnie:
// unik +0% · przebicie pancerza +0% · szybkość +0” (the audit of 23.12.2026).
const EFFECTS = [
  { key: 'damage', label: 'obrażenia', format: percentPoints, gain: gainPercent },
  // What a side Siła and a side Intelekt give (stat-gives.js), and what
  // Mądrość gives the heals and the shields.
  { key: 'plain', label: 'zwykłe ciosy', format: percentPoints, gain: gainPercent },
  { key: 'skillPower', label: 'umiejętności', format: percentPoints, gain: gainPercent },
  { key: 'wisdomForce', label: 'siła leczenia i osłon', format: percentPoints, gain: gainPercent },
  // What the mana gives a Druid's summons, and Percepcja a Łowca's.
  { key: 'summonForce', label: 'ciosy przywołańców', format: percentPoints, gain: gainPercent },
  { key: 'maxHp', label: 'maks. HP', format: whole },
  { key: 'regen', label: 'regeneracja', format: (v) => `+${formatNotZero(v, formatPrecise)} HP/min`, gain: (v, points) => `+${gainNumber(v, points)} HP/min` },
  { key: 'reduction', label: 'redukcja obrażeń', format: percentPoints, gain: gainPercent },
  { key: 'dodge', label: 'unik', format: percentPoints, gain: gainPercent },
  // Zręczność's armour pierce (1588 B).
  { key: 'armorPierce', label: 'przebicie pancerza', format: percentPoints, gain: gainPercent },
  { key: 'crit', label: 'trafienie krytyczne', format: percentPoints, gain: gainPercent },
  { key: 'critPower', label: 'siła krytyka', format: percentPoints, gain: gainPercent },
  { key: 'effectResist', label: 'odporność na efekty', format: percentPoints, gain: gainPercent },
  { key: 'resist', label: 'odporność na magię', format: whole },
  { key: 'speed', label: 'szybkość', format: (v) => `+${formatNotZero(v, formatPrecise)}`, gain: (v, points) => `+${gainNumber(v, points)}` },
  { key: 'recovery', label: 'odzysk HP po walce', format: percentPoints, gain: gainPercent },
  { key: 'mana', label: 'maks. mana', format: whole },
  // Mądrość's share more of what the healing and mana potions restore.
  { key: 'potions', label: 'mikstury leczenia i many', format: percentPoints, gain: gainPercent },
  // Siła and Intelekt the weapon does not use, outside the fights (1218).
  { key: 'resources', label: 'zasoby z wypraw', format: percentPoints, gain: gainPercent },
  { key: 'professionXp', label: 'doświadczenie profesji', format: percentPoints, gain: gainPercent },
];

function percentPoints(value) {
  return `+${formatNotZero(value * 100, formatDecimal)}%`;
}

// A gain with as many decimals as show what each point adds, two or more (a
// player, 26.12.2026: with one, two or three points in a row read the same
// „+0,1%”).
function gainNumber(value, points) {
  return formatFixed(value, Math.min(6, Math.max(2, Math.ceil(-Math.log10(value / points)))));
}
function gainPercent(value, points) {
  return `+${gainNumber(value * 100, points)}%`;
}
// The HP, the mana and the Odporność na magię: whole.
function whole(value) {
  return `+${formatNotZero(value, (one) => formatNumber(Math.round(one)))}`;
}

const percent = (value) => `${formatDecimal(value * 100)}%`;

// What the points chosen and not given yet add (#533, the author,
// 20.12.2026: „niech w trakcie rozdawania statystyk pokazuje się jakie
// wartości wzrosną dzięki danej statystyce, np. o ile urośnie HP dzięki
// dodaniu punktów w Witalność”): the server counts it for each stat on its
// own (POST /api/character/points/preview), asked a moment after the last
// change, and only the answer for the points chosen now is shown.
const pointsKey = (points) =>
  JSON.stringify(
    Object.entries(points)
      .filter(([, value]) => value > 0)
      .sort(([a], [b]) => a.localeCompare(b)),
  );

// The first tap asks at once, the next ones not more often than every 600 ms.
// `of(stat, points)` is what so many points of a stat add, or null before
// its first answer.
function gainsAsker(onGains) {
  let timer = null;
  let asked = '';
  let last = 0;
  let sent = 0;
  let answered = 0;
  // The last answer for each stat: of how many points, what they add and
  // what each of the next ones does.
  let answers = {};
  const ask = (points) => {
    clearTimeout(timer);
    const key = pointsKey(points);
    asked = key;
    if (key === '[]') return;
    timer = setTimeout(async () => {
      last = Date.now();
      sent += 1;
      const turn = sent;
      const chosen = Object.fromEntries(JSON.parse(key));
      try {
        const { gains, each } = await call('POST', '/api/character/points/preview', { points: chosen });
        if (turn < answered) return;
        answered = turn;
        for (const [stat, count] of Object.entries(chosen)) answers[stat] = { points: count, gains: gains?.[stat] ?? {}, each: each?.[stat] ?? {} };
        if (asked === key) onGains();
      } catch {
        // Without the line, as before.
      }
    }, Math.max(0, 600 - (Date.now() - last)));
  };
  return { ask, of: (stat, points) => gainsOf(answers[stat], points), forget: () => (answers = {}) };
}

// What `points` of a stat add by the last answer for it: as it says for as
// many points, and until the next answer comes with what each point more or
// fewer is worth. A player's film (26.12.2026): the line went away at every
// second tap and came back, and the page moved with it.
export function gainsOf(answer, points) {
  if (!answer) return null;
  const more = points - answer.points;
  if (more === 0) return answer.gains;
  return Object.fromEntries(Object.keys({ ...answer.gains, ...answer.each }).map((key) => [key, (answer.gains[key] ?? 0) + (answer.each[key] ?? 0) * more]));
}

// "Wzrośnie: maks. HP +620 · regeneracja +0,80 HP/min", the values a stat's
// points chosen raise, or null when none. `points`: how many are chosen, for
// the decimals (gainNumber).
export function gainWords(gains, points = 1) {
  const values = EFFECTS.filter((effect) => (gains?.[effect.key] ?? 0) > 0).map((effect) => `${t(effect.label)} ${effect.gain ? effect.gain(gains[effect.key], points) : effect.format(gains[effect.key])}`);
  return values.length > 0 ? t('Wzrośnie: {values}', { values: values.join(' · ') }) : null;
}

// The line of `points` chosen for a stat. Before the first answer an empty
// one, so what is under it moves once, with the tap.
function gainLine(gains, points, className) {
  const text = gains ? gainWords(gains, points) : '\u00a0';
  return text ? h('span', { class: className, text }) : null;
}

// Parametry dodatkowe (the author, after a player asked whether the total
// armour shows anywhere: "Mozna zbudować jakies okno w statystykach
// <Parametry dodatkowe>"): a window with the numbers behind the combat
// values, for those who like them. Each row is a name, its value and a note
// on where it comes from or what it does.
function openExtra(character) {
  const extra = character.combat.extra;
  const { armor, magicResist: magic, dodge, crit, effectResist, potions, elements } = extra;
  const row = (label, value, ...notes) =>
    h(
      'div',
      { class: 'extra-row' },
      h('dt', { text: label }),
      h('dd', { class: 'num', text: value }),
      notes.filter(Boolean).map((note) => h('dd', { class: 'extra-note', text: note })),
    );
  const rating = (value, stat, cap) => t('ocena {value} ({stat}), najwyżej {cap}', { value: formatNumber(value), stat, cap: percent(cap) });
  // The stat the dodge and the speed come from: Zręczność, or the one the
  // character's form counts it as (988, `countsAs`: the Nekromanta's Intelekt).
  const agile = character.stats.find((stat) => stat.id === 'dexterity')?.countsAs?.name ?? t('Zręczność');
  // The Rdzeń's share in a number, where its Artefakty give one (preview.js).
  const fromCore = (share) => share > 0 && t('Rdzeń +{share}%', { share: formatDecimal(share * 100) });
  const group = (title, ...rows) => [h('h3', { class: 'extra-title', text: title }), h('dl', { class: 'extra-list' }, rows.filter(Boolean))];
  // The stats that give it, each with how much (preview.js).
  const fromStats = (parts) => (parts ?? []).filter((part) => part.value > 0).map((part) => `${state.content.stats.find((stat) => stat.id === part.id)?.name ?? part.id} ${formatNumber(part.value)}`);
  const armorFrom = [
    t('ekwipunek {armor}', { armor: formatNumber(armor.equipment) }),
    ...fromStats(armor.stats),
    armor.trait && t('cecha {name} +{share}%', { name: armor.trait.name, share: formatDecimal(armor.trait.share * 100) }),
    fromCore(armor.core),
  ].filter(Boolean);
  // Odporność na magię (#193): one against every element's damage, with
  // its sources as the armour's, and the share less of an element's damage
  // the evolution's trait shelters from (preview.js).
  const magicFrom = magic
    ? [
        t('ekwipunek {armor}', { armor: formatNumber(magic.equipment) }),
        ...fromStats(magic.stats),
        magic.trait && t('cecha {name} +{share}%', { name: magic.trait.name, share: formatDecimal(magic.trait.share * 100) }),
        fromCore(magic.core),
      ].filter(Boolean)
    : [];
  // Poboczne statystyki (1218 D): Siła and Intelekt the weapon does not use,
  // only those the character has: what they give outside the fights, with the
  // rule's numbers (preview.js). What they give in the fights is in their own
  // rows of the Statystyki.
  const side = extra.side;
  const rule = side?.rule;
  const steps = rule && { step: formatDecimal(rule.step * 100), per: formatNumber(rule.per), cap: formatDecimal(rule.cap * 100) };
  const sideRows = side
    ? [
        side.ids.includes('strength') &&
          row(t('Zasoby z wypraw'), `+${formatDecimal(side.resources * 100)}%`, t('Siła {points}: +{step}% za każde {per} pkt, najwyżej +{cap}%', { points: formatNumber(side.strength), ...steps })),
        side.ids.includes('intellect') &&
          row(t('Doświadczenie profesji'), `+${formatDecimal(side.professionXp * 100)}%`, t('Intelekt {points}: +{step}% za każde {per} pkt, najwyżej +{cap}%', { points: formatNumber(side.intellect), ...steps })),
      ].filter(Boolean)
    : [];
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Parametry dodatkowe') }),
    h('p', {
      class: 'muted extra-intro',
      text: t('Procenty liczą się przeciw przeciwnikowi na Twoim poziomie ({level}). Silniejszy przeciwnik je zmniejsza, a słabszy zwiększa.', { level: formatNumber(extra.level) }),
    }),
    group(
      t('Obrona'),
      row(t('Pancerz'), formatNumber(armor.total), armorFrom.join(' · '), t('redukcja obrażeń fizycznych {percent}', { percent: percent(armor.reduction) })),
      magic &&
        row(
          t('Odporność na magię'),
          formatNumber(magic.total),
          magicFrom.join(' · '),
          t('redukcja obrażeń od magii {percent}', { percent: percent(magic.reduction) }),
          ...magic.shelter.map((one) => t('cecha: o {percent}% mniej obrażeń {from}', { percent: formatDecimal(one.share * 100), from: one.from })),
        ),
      // The armour's zaklęcia żywiołu (#342, preview.js): a resistance to
      // each element, against the extra damage of its element of an enchanted
      // weapon (and of the creatures' attacks, when the rule says so).
      ...(elements?.resist ?? []).map((one) =>
        row(
          one.name,
          formatNumber(one.value),
          t('z zaklętego pancerza'),
          elements.creatures
            ? t('o {percent} mniej obrażeń od tego żywiołu: z zaklętej broni i z ataków stworów', { percent: percent(one.reduction) })
            : t('o {percent} mniej obrażeń od tego żywiołu z zaklętej broni przeciwnika', { percent: percent(one.reduction) }),
        ),
      ),
      // What the character's level takes off every blow (from the 76th on).
      extra.hardening > 0 && row(t('Zahartowanie'), percent(extra.hardening), t('o tyle mniej zabiera Ci każdy cios, czar i trucizna, od graczy i od stworów. Rośnie z poziomem postaci')),
      row(t('Unik'), percent(dodge.chance), rating(dodge.rating, agile, dodge.cap), fromCore(dodge.core)),
      row(t('Odporność na efekty'), percent(effectResist.chance), rating(effectResist.rating, t('Wola'), effectResist.cap), fromCore(effectResist.core)),
    ),
    group(
      t('Atak'),
      row(t('Trafienie krytyczne'), percent(crit.chance), rating(crit.rating, t('Percepcja'), crit.cap), fromCore(crit.core)),
      row(t('Mnożnik krytyka'), `×${formatPrecise(crit.multiplier)}`, t('tyle razy mocniej uderza cios krytyczny')),
      // Zręczność's armour pierce (1588 B, preview.js): a share of the dodge
      // chance, without Widmowy krok.
      extra.armorPierce &&
        row(
          t('Przebicie pancerza'),
          percent(extra.armorPierce.chance),
          t('tyle pancerza celu omijają Twoje ciosy: {share}% szansy na unik ({stat}), najwyżej {cap}', {
            share: formatDecimal(extra.armorPierce.share * 100),
            stat: agile,
            cap: percent(extra.armorPierce.cap),
          }),
        ),
      // The Rdzeń's pierces and wounds (#532, preview.js), when it has them.
      extra.corePierce?.armor > 0 && row(t('Przebicie pancerza z Rdzenia'), percent(extra.corePierce.armor), t('tyle pancerza celu omijają dodatkowo Twoje ciosy fizyczne')),
      extra.corePierce?.magic > 0 && row(t('Przebicie odporności'), percent(extra.corePierce.magic), t('tyle odporności celu na magię omijają Twoje czary (Rdzeń)')),
      extra.corePierce?.wound > 0 && row(t('Głębokie rany'), percent(extra.corePierce.wound), t('o tyle słabiej leczą się Twoi wrogowie (Rdzeń)')),
      // The weapon's zaklęcie żywiołu (#342, preview.js): extra damage of its
      // element on top of every blow.
      elements?.damage &&
        row(
          elements.damage.name,
          `+${formatDecimal(elements.damage.share * 100)}%`,
          t('z zaklętej broni, dodatkowo do każdego ciosu'),
          t('stwór słaby na ten żywioł dostaje więcej, a przeciwnik odporny na niego mniej'),
        ),
      row(t('Szybkość'), formatPrecise(extra.speed), t('im wyższa, tym częściej postać rusza się w walce ({stat})', { stat: agile }), fromCore(extra.speedCore)),
    ),
    group(
      t('Zdrowie'),
      row(t('Regeneracja'), `${formatPrecise(extra.regen)} HP/min`, t('między wyprawami, z premią Ogniska')),
      row(t('Odzysk HP po walce'), percent(Math.min(1, extra.recovery)), t('tyle brakującego HP wraca po każdej walce na wyprawie'), extra.recoveryCore > 0 && t('Rdzeń +{share} pkt proc.', { share: formatDecimal(extra.recoveryCore * 100) })),
      // Mądrość strengthens the healing and mana potions (preview.js).
      potions && row(t('Mikstury leczenia i many'), `+${formatDecimal(potions.bonus * 100)}%`, t('tyle więcej HP i many przywracają, dzięki Mądrości')),
    ),
    sideRows.length > 0 && group(t('Poza walką'), ...sideRows),
  );
}

export function mountStats(container) {
  // Points chosen with "+" but not sent yet, and which stat rows are open.
  let pending = {};
  const open = new Set();
  // What the points chosen add, by stat (gainsAsker).
  const gains = gainsAsker(() => render());

  function render() {
    const character = state.character;
    if (!isUnlocked('stats')) {
      fill(container,
        h('div', { class: 'page-heading' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Statystyki') })),
        systemPanel(t('Ekran statystyk i wolne punkty odblokują się na poziomie {level}.', { level: unlockInfo('stats').level })),
      );
      return;
    }

    const pendingTotal = Object.values(pending).reduce((sum, value) => sum + value, 0);
    // Given, taken back or none yet: the next ones count from the points of now.
    if (pendingTotal === 0) gains.forget();
    const free = character.freePoints - pendingTotal;
    // Only an exploration counts its fights with the points (hunts.js).
    const busy = buildLocked(character);
    const sources = SOURCES.filter((source) => !source.unlock || isUnlocked(source.unlock));
    const widest = Math.max(1, ...character.stats.map((stat) => stat.total + (pending[stat.id] ?? 0)));
    // „Średnio w walce” under „Obrażenia” (real-damage.js), asked of the server
    // once it is in sight: in the simplified mode, as its fold opens.
    const average = realDamageLine(character);

    // The simplified mode (1692 B, accepted by the author on 12.12.2026;
    // switched in Ustawienia, power.js): the character's Moc over the
    // points the server gives out by the class's path (engineCharacter),
    // the attributes and the combat values under "Szczegóły".
    if (simpleMode() && character.combat.power !== undefined) {
      fill(container,
        h('div', { class: 'title-row' }, h('h1', { class: 'page-title', tabindex: '-1', text: t('Statystyki') })),
        levelsCard(character),
        h(
          'section',
          { class: 'simple-card simple-card--character' },
          h('p', { class: 'compare-title', text: t('Moc postaci') }),
          h('p', { class: 'simple-number', text: formatNumber(character.combat.power) }),
          h('p', { class: 'simple-note', text: t('Rośnie z poziomami, punktami i lepszymi przedmiotami.') }),
        ),
        h('p', { class: 'simple-auto', text: t('Wolne punkty rozdają się same, tak jak „Rozdaj według klasy”.') }),
        fightStyleSection(character),
        detailsFold(t('Szczegóły: atrybuty i wartości bojowe'), [
          h('section', { class: 'stat-list', 'aria-label': t('Atrybuty') }, statRows(character, sources, widest, false)),
          combatValues(character, average),
        ], { keep: 'stats', onOpen: () => average?.ask() }),
      );
      return;
    }

    fill(container,
      h(
        'div',
        { class: 'title-row' },
        h('h1', { class: 'page-title', tabindex: '-1', text: t('Statystyki') }),
        h('span', { class: `badge badge--system badge--tall${free > 0 ? ' badge--ready' : ''}`, text: t('WOLNE PUNKTY: {count}', { count: formatNumber(free) }) }),
      ),
      levelsCard(character),
      busy && systemPanel(buildLockedText(character, t('Punkty rozdzielisz'))),
      actions(character, busy, pendingTotal),
      h(
        'div',
        { class: 'legend', 'aria-hidden': 'true' },
        sources.map((source) =>
          h('span', { class: 'legend-item' }, h('span', { class: `swatch swatch--${source.id}` }), t(source.label)),
        ),
      ),
      h(
        'section',
        { class: 'stat-list', 'aria-label': t('Atrybuty') },
        statRows(character, sources, widest, free > 0 && !busy),
      ),
      combatValues(character, average),
      fightStyleSection(character),
      pendingTotal > 0 && pendingBar(pendingTotal),
    );
    average?.ask();
    // The round chat button goes up over the bar with „Zatwierdź”.
    updateChatBubble();
  }

  // Before the first evolution, the class waiting at it for its skills or
  // the choice (evolutionBlock in the engine), or the evolution taken. The
  // engine names what the skills will still need at the evolution's level,
  // counting the points of the levels to come, so the class waits only once
  // it stands at that level (as on the Umiejętności screen); before, the
  // hint shows where the evolution is.
  function evolutionHint(character, evolution) {
    const { need, level = evolution } = character.skills?.evolution ?? {};
    if (need === 'skill_points' && character.classLevel >= level) return t('KLASA CZEKA: ROZDAJ PUNKTY UMIEJĘTNOŚCI');
    // The second form waits to be taken (class level 100).
    if (need === 'evolve' && character.evolution?.current && character.classLevel >= level) return t('KLASA CZEKA: WYBIERZ EWOLUCJĘ');
    if (character.evolution?.current) return t('EWOLUCJA: {name}', { name: character.className.toUpperCase() });
    if (character.classLevel < evolution) return t('PIERWSZA EWOLUCJA: POZ. KLASY {level}', { level: evolution });
    if (need === 'second_path') return t('KLASA CZEKA: WYBIERZ ŚCIEŻKĘ POBOCZNĄ');
    // Where the deployment has the evolutions off (the live game), they are
    // still to come.
    if (!unlockInfo('evolution')) return t('EWOLUCJA KLASY: WKRÓTCE');
    return need === 'evolve' ? t('KLASA CZEKA: WYBIERZ EWOLUCJĘ') : t('WYBIERZ EWOLUCJĘ KLASY');
  }

  function levelsCard(character) {
    const evolution = state.content.classEvolutionLevels[0];
    const professions = unlockInfo('professions');
    return h(
      'section',
      { class: 'card levels', 'aria-label': t('Poziomy') },
      levelRow(t('Poziom postaci'), character.level, character.xp, character.xpToNext, 'level',
        t('DO POZ. {level}: OK. {time} EKSPLORACJI', { level: character.level + 1, time: formatHours(character.hoursToNext).toUpperCase() })),
      levelRow(t('Klasa · {name}', { name: character.className }), character.classLevel, character.classXp, character.classXpToNext, 'class', evolutionHint(character, evolution)),
      h(
        'div',
        { class: 'level-professions' },
        h('span', { text: t('Profesje') }),
        // The professions with work, and their levels; "wkrótce" while hidden.
        // Three long names go to a second line on a narrow phone.
        h(
          'span',
          { class: 'level-profession-chips' },
          character.professions
            ? character.professions.list
                .filter((profession) => !profession.soon)
                .map((profession) => h('span', { class: 'chip', text: `${profession.name} ${profession.level}` }))
            : isUnlocked('professions')
              ? h('span', { class: 'chip chip--dashed', text: t('wkrótce') })
              : h('span', { class: 'chip chip--dashed', text: t('od poz. {level}', { level: professions.level }) }),
        ),
      ),
      cultivationRow(character),
    );
  }

  // The Kultywacja under the Profesje, as they are: its level and, from
  // its first level, its share more character XP from explorations; before
  // its unlock, the level it opens at (the author, 16.12.2026: „wrzuć po
  // prostu krótką linię poziomu kultywacji wraz z bonusem krótko opisanym
  // pod poziomy Profesji w zakładce Statystyki w odpowiednim stylu”).
  function cultivationRow(character) {
    const cultivation = isUnlocked('cultivation') ? character.cultivation : null;
    const unlock = unlockInfo('cultivation');
    if (!cultivation && !unlock) return null;
    return h(
      'div',
      { class: 'level-professions' },
      h('span', { text: t('Kultywacja') }),
      h(
        'span',
        { class: 'level-profession-chips' },
        cultivation
          ? [
              h('span', { class: 'chip', text: t('poz. {level}', { level: cultivation.level }) }),
              cultivation.level > 0 && h('span', { class: 'chip chip--wrap', text: cultivationBonusText(cultivation) }),
            ]
          : h('span', { class: 'chip chip--dashed', text: t('od poz. {level}', { level: unlock.level }) }),
      ),
    );
  }

  function levelRow(label, level, xp, toNext, kind, note) {
    const fill = h('div', { class: `bar-fill bar-fill--${kind}` });
    fill.style.width = `${Math.min(100, (xp / toNext) * 100)}%`;
    return h(
      'div',
      { class: 'level-block' },
      h('div', { class: 'level-row' }, h('span', { text: label }), h('span', { class: 'num', text: level })),
      h('div', { class: 'bar', role: 'img', 'aria-label': t('{xp} z {max} XP', { xp: formatNumber(xp), max: formatNumber(toNext) }) }, fill),
      h('div', { class: 'level-note' }, h('span', { text: note }), h('span', { text: `${formatNumber(xp)} / ${formatNumber(toNext)} XP` })),
    );
  }

  // The stats' rows: where the player gives the points (stat-points.js) the
  // class's own first, and the others under a word of what they are.
  function statRows(character, sources, widest, canAdd) {
    if (!character.giving) return character.stats.map((stat) => statRow(stat, sources, widest, canAdd));
    const rows = (list) => list.map((one) => statRow(character.stats.find((stat) => stat.id === one.id), sources, widest, canAdd, one));
    const given = statsGiven(character);
    const others = given.filter((one) => !one.own);
    // What the green mark by some of them means: a player took it for a list of
    // the useful ones (23.12.2026). The simplified mode gives the points itself.
    const legend = !simpleMode() && given.some((one) => one.share > 0) && h('p', { class: 'points-side points-side--mark' }, h('i', { class: 'points-mark', 'aria-hidden': 'true' }), h('span', { text: t('Tu gra sugeruje dać wolne punkty. Pozostałe statystyki Twojej klasy też są przydatne.') }));
    // The points moved from the game's former advice to today's (stat-points.js in the server).
    const moved = character.giving.moved && h('p', { class: 'points-side', text: t('Rada gry dla Twojej klasy się zmieniła, więc Twoje punkty są teraz rozdane według nowej. Jeśli wolisz inaczej, wyzeruj je za darmo i rozdaj po swojemu.') });
    return [moved, legend, ...rows(given.filter((one) => one.own)), others.length > 0 && h('p', { class: 'points-side', text: t('To nie są statystyki Twojej klasy, więc dają tylko mały dodatek.') }), ...rows(others)];
  }

  // „Rozdawaj punkty automatycznie” (3331): the points of every new level go
  // out by the class by themselves.
  function autoSwitch(character, busy) {
    const { auto } = character.giving;
    const button = h('button', {
      type: 'button',
      class: 'toggle',
      role: 'switch',
      'aria-labelledby': 'points-auto',
      'aria-checked': auto,
      disabled: busy && !auto && character.freePoints > 0,
      text: auto ? t('Włączone') : t('Wyłączone'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          pending = {};
          await call('POST', '/api/character/points/auto-always', { on: !auto });
        }),
    });
    return h('div', { class: 'points-auto' }, h('div', {}, h('p', { id: 'points-auto', text: t('Rozdawaj punkty automatycznie') }), h('p', { class: 'points-text', text: t('Po każdym poziomie, według klasy.') })), button);
  }

  function actions(character, busy, pendingTotal) {
    const auto = h('button', {
      type: 'button',
      class: 'button button--world button--small',
      'data-guide': 'auto-points',
      disabled: busy || character.freePoints === 0,
      text: t('Rozdaj według klasy'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          pending = {};
          await call('POST', '/api/character/points/auto');
        }),
    });
    // "Rozdaj ręcznie" (the author, 8.11.2026: "dodaj suwak do rozdawania
    // punktów klas, jeśli ktoś chce ręcznie"): the sliders' window.
    const manual = h('button', {
      type: 'button',
      class: 'button button--world button--small',
      disabled: busy || character.freePoints === 0,
      text: character.giving ? t('Rozdaj suwakami') : t('Rozdaj ręcznie'),
      onClick: () =>
        character.giving
          ? pointsSheet({
              given: pending,
              onSent: () => {
                pending = {};
                render();
              },
            })
          : manualSheet(character),
    });
    const reset = character.canResetPoints
      ? h('button', {
          type: 'button',
          class: 'button button--world button--small',
          disabled: busy,
          text: t('Wyzeruj punkty'),
          onClick: async (event) => {
            const button = event.currentTarget;
            // Past the free reset's level a Zwój Niepamięci goes with it (989);
            // on some servers it is the class's (freeReset in the engine).
            const { freeResetMaxLevel, freeResetBelowClass } = state.content;
            const sure = await confirmAction({
              title: t('Wyzerować punkty?'),
              text: character.resetWithScroll
                ? t('Wszystkie rozdane punkty wrócą do puli i rozdasz je od nowa. Zużyjesz na to Zwój Niepamięci (masz {count}).', { count: formatNumber(character.oblivionScrolls) })
                : freeResetBelowClass === undefined
                  ? t('Wszystkie rozdane punkty wrócą do puli. Do poziomu {level} zerowanie jest darmowe.', { level: freeResetMaxLevel })
                  : t('Wszystkie rozdane punkty wrócą do puli. Zerowanie jest darmowe, dopóki klasa nie osiągnie {level}. poziomu.', { level: freeResetBelowClass }),
              confirmLabel: t('Wyzeruj'),
            });
            if (sure) {
              await withButton(button, async () => {
                pending = {};
                await call('POST', '/api/character/points/reset');
              });
            }
          },
        })
      : null;
    if (character.freePoints === 0 && !reset && pendingTotal === 0) return character.giving ? autoSwitch(character, busy) : null;
    return [
      h('div', { class: 'stat-actions' }, auto, manual, reset),
      character.giving && autoSwitch(character, busy),
      // The Zwój Niepamięci the character holds (989, mock-up 989.2).
      character.resetWithScroll &&
        h(
          'p',
          { class: 'muted stat-scroll' },
          scrollArt('oblivion-scroll', 32),
          h('span', { text: t('Masz Zwój Niepamięci ({count}): wyzerujesz nim punkty za darmo.', { count: formatNumber(character.oblivionScrolls) }) }),
        ),
    ];
  }

  // The free points by sliders: one for each stat, from the points chosen
  // with "+" so far. The sliders share the free points, so each goes up to
  // its own and what is left; "−" and "+" beside it move it by one, held
  // down on and on (hold.js). "Rozdaj" sends them as "Zatwierdź" does.
  function manualSheet(character) {
    const chosen = { ...pending };
    const total = () => Object.values(chosen).reduce((sum, value) => sum + value, 0);
    const left = () => character.freePoints - total();
    const leftText = h('p', { class: 'manual-left' });
    const send = h('button', { type: 'button', class: 'button button--system' });
    const sheetGains = gainsAsker(() => showGains());
    const rows = character.stats.map((stat) => {
      const value = h('output', { class: 'manual-value' });
      const gain = h('div', { class: 'manual-gain' });
      const set = (next) => {
        const own = chosen[stat.id] ?? 0;
        chosen[stat.id] = Math.max(0, Math.min(own + left(), next));
        refresh();
      };
      const slider = h('input', { type: 'range', class: 'duration-slider manual-slider', min: 0, step: 1, 'aria-label': stat.name, onInput: () => set(Number(slider.value)) });
      const step = (sign, label) =>
        h('button', { type: 'button', class: 'button button--world duration-step', 'aria-label': label, text: sign < 0 ? '−' : '+', onClick: () => set((chosen[stat.id] ?? 0) + sign) });
      const less = step(-1, t('O punkt mniej: {name}', { name: stat.name }));
      const more = step(1, t('O punkt więcej: {name}', { name: stat.name }));
      // The points typed in (a player at level 228: „miejsce do wpisania
      // liczby ile chce się dodać bo przy 3k punktów bardzo długo to
      // zajmuje”): as many as typed, at most what the stat may still take;
      // the field keeps what is typed while it has the focus and shows the
      // points given once it loses it.
      const typed = h('input', {
        type: 'number',
        class: 'trade-number manual-input',
        min: '0',
        step: '1',
        inputmode: 'numeric',
        placeholder: '0',
        'aria-label': t('Ile punktów dodać: {name}', { name: stat.name }),
        onInput: () => {
          const amount = Math.floor(Number(typed.value));
          set(Number.isFinite(amount) ? amount : 0);
        },
        onChange: () => refresh(),
        onBlur: () => refresh(),
      });
      const element = h(
        'div',
        { class: 'manual-stat' },
        h('div', { class: 'manual-head' }, h('span', { class: 'manual-name', text: stat.name }), value, typed),
        h('div', { class: 'duration-row' }, less, slider, more),
        gain,
      );
      return { stat, value, slider, less, more, typed, gain, element };
    });
    // Each stat's line from the last answer, while its points are chosen.
    function showGains() {
      for (const { stat, gain } of rows) {
        const own = chosen[stat.id] ?? 0;
        fill(gain, own > 0 && gainLine(sheetGains.of(stat.id, own), own, 'stat-gain'));
      }
    }
    function refresh() {
      for (const { stat, value, slider, less, more, typed } of rows) {
        const own = chosen[stat.id] ?? 0;
        const most = own + left();
        slider.max = String(most);
        slider.value = String(own);
        slider.disabled = most === 0;
        slider.style.setProperty('--fill', `${most > 0 ? (own / most) * 100 : 0}%`);
        typed.max = String(most);
        typed.disabled = most === 0;
        if (document.activeElement !== typed) typed.value = own > 0 ? String(own) : '';
        value.textContent = formatNumber(stat.total + own);
        value.classList.toggle('manual-value--added', own > 0);
        less.disabled = own <= 0;
        more.disabled = left() <= 0;
      }
      showGains();
      sheetGains.ask(chosen);
      leftText.textContent = t('Wolne punkty: {count}', { count: formatNumber(left()) });
      send.textContent = t('Rozdaj {count} {points}', { count: formatNumber(total()), points: plural(total(), 'punkt', 'punkty', 'punktów') });
      send.disabled = total() === 0;
    }
    send.addEventListener('click', (event) =>
      withButton(event.currentTarget, async () => {
        const points = Object.fromEntries(Object.entries(chosen).filter(([, value]) => value > 0));
        await call('POST', '/api/character/points', { points });
        pending = {};
        closeSheet();
        render();
      }),
    );
    refresh();
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Rozdaj ręcznie') }),
      leftText,
      h('div', { class: 'manual-list' }, rows.map((row) => row.element)),
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', onClick: closeSheet, text: t('Anuluj') }), send),
    );
  }

  // `given`: the stat as the points' screens tell it (statsGiven).
  function statRow(stat, sources, widest, canAdd, given = null) {
    const extra = pending[stat.id] ?? 0;
    const isOpen = open.has(stat.id);
    const segments = sources.map((source) => {
      const value = stat.sources[source.id] + (source.id === 'character' ? extra : 0);
      const segment = h('span', { class: `segment segment--${source.id}` });
      segment.style.width = `${(value / widest) * 100}%`;
      return segment;
    });
    const detailId = `stat-detail-${stat.id}`;
    const toggle = h(
      'button',
      {
        type: 'button',
        class: 'stat-main',
        'aria-expanded': isOpen,
        'aria-controls': detailId,
        onClick: () => {
          if (open.has(stat.id)) open.delete(stat.id);
          else open.add(stat.id);
          render();
        },
      },
      h(
        'span',
        { class: 'stat-head' },
        h('span', { class: 'stat-name' }, given && statArt(stat.id), stat.name, given?.share > 0 && !simpleMode() && h('i', { class: 'points-mark', title: t('sugerowane') })),
        h(
          'span',
          { class: 'stat-total' },
          extra > 0 && h('span', { class: 'stat-extra', text: `+${extra}` }),
          formatNumber(stat.total + extra),
        ),
      ),
      // A stat the character's form counts as another (988, `countsAs`)
      // says so instead of what the stat does elsewhere.
      h('span', { class: 'stat-effect', text: given ? given.text : stat.countsAs ? t('Każdy punkt liczy się u Ciebie jako {stat}.', { stat: stat.countsAs.name }) : stat.effect }),
      extra > 0 && gainLine(gains.of(stat.id, extra), extra, 'stat-gain'),
      h('span', { class: 'source-bar', 'aria-hidden': 'true' }, segments),
    );
    const add = canAdd
      ? h(
          'button',
          {
            type: 'button',
            class: 'stat-add',
            'aria-label': t('Dodaj punkt: {name}', { name: stat.name }),
            onClick: () => {
              pending = { ...pending, [stat.id]: extra + 1 };
              render();
              gains.ask(pending);
            },
          },
          icon('plus', { size: 18 }),
        )
      : h('span', { class: 'stat-add-space' });

    return h(
      'div',
      { class: 'stat-row' },
      h('div', { class: 'stat-line' }, toggle, add),
      isOpen && statDetail(stat, sources, detailId, given),
    );
  }

  // What a stat gives, and its points by source. Where the character's form
  // counts a stat as another (988; a gracz at level 86, 26.11.2026: the
  // Wielki Inkwizytor's Intelekt showed 0 from everywhere), that stat says
  // how many of its points count as the other, by source, as they all are
  // in the other's (`countsAs`), and the other how many of its points are
  // that stat's (`counted`): „w tym Intelekt: 594”.
  function statDetail(stat, sources, id, given) {
    const effects = EFFECTS.filter((effect) => stat.gives[effect.key] !== undefined);
    const as = stat.countsAs;
    const sourceLine = (values, shown) => shown.map((source) => `${t(source.label)} ${formatNumber(values[source.id])}`).join(' · ');
    return h(
      'div',
      { class: 'stat-detail', id },
      // The row says it in one sentence (stat-points.js), here it is whole.
      given && !as && h('p', { class: 'points-text', text: stat.effect }),
      h(
        'p',
        { class: 'stat-detail-title' },
        as
          ? t('{name} {total} liczy się u Ciebie jako {stat}:', { name: stat.name, total: formatNumber(as.total), stat: as.name })
          : effects.length > 0
            ? t('{name} {total} daje teraz:', { name: stat.name, total: formatNumber(stat.total) })
            : t('{name} nie zmienia teraz Twoich wartości bojowych.', { name: stat.name }),
      ),
      !as &&
        effects.length > 0 &&
        h(
          'ul',
          { class: 'stat-detail-list' },
          effects.map((effect) => h('li', {}, h('span', { text: t(effect.label) }), h('span', { class: 'num', text: effect.format(stat.gives[effect.key]) }))),
        ),
      h(
        'p',
        { class: 'stat-detail-sources' },
        as ? sourceLine(as.sources, sources.filter((source) => source.id in as.sources)) : sourceLine(stat.sources, sources),
      ),
      (stat.counted ?? []).map((one) => h('p', { class: 'stat-detail-sources', text: t('w tym {name}: {count}', { name: one.name, count: formatNumber(one.total) }) })),
    );
  }

  function combatValues(character, average) {
    // The weapon's zaklęcie żywiołu under the damage (#342, preview.js).
    const elemental = character.combat.extra?.elements?.damage;
    const values = [
      [t('Obrażenia'), character.combat.damage, character.combat.damageKind, elemental && `${elemental.name} +${formatDecimal(elemental.share * 100)}%`],
      [t('Redukcja obrażeń'), `${character.combat.reduction}%`, t('fizycznych')],
      // Odporność na magię (#193), what it takes off magic damage.
      character.combat.magicResist !== undefined && [t('Odporność na magię'), `${formatDecimal(character.combat.magicResist)}%`, t('mniej obrażeń od magii')],
      // Both grow with every character level, also without points (the
      // author: "Niech poziom Many i Zdrowia rośnie u każdej postaci
      // również bez zwiększania statystyk").
      [t('Maks. HP'), formatNumber(character.combat.maxHp), t('+{count} z każdym poziomem klasy', { count: formatNumber(character.combat.perClassLevel.hp) })],
      [t('Maks. mana'), formatNumber(character.combat.maxMana), t('+{count} z każdym poziomem klasy', { count: formatNumber(character.combat.perClassLevel.mana) })],
    ];
    return h(
      'section',
      { class: 'combat-values', 'aria-labelledby': 'combat-values-title' },
      h('h2', { class: 'section-title', id: 'combat-values-title', text: t('Wartości bojowe') }),
      h(
        'div',
        { class: 'value-grid' },
        values.filter(Boolean).map(([label, value, note, more], index) =>
          h(
            'div',
            { class: `value-card${index === 0 ? ' value-card--wide' : ''}` },
            h('span', { class: 'value-label', text: label }),
            h('span', { class: 'value-number', text: value }),
            note && h('span', { class: 'value-note', text: note }),
            more && h('span', { class: 'value-note value-note--element', text: more }),
          ),
        ).flatMap((card, index) => (index === 0 ? [card, average?.element] : [card])),
      ),
      character.combat.extra &&
        h('button', {
          type: 'button',
          class: 'button button--world button--small combat-extra',
          text: t('Parametry dodatkowe'),
          onClick: () => openExtra(character),
        }),
    );
  }

  function pendingBar(total) {
    const confirm = h('button', {
      type: 'button',
      class: 'button button--system button--small',
      text: t('Zatwierdź'),
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const points = pending;
          await call('POST', '/api/character/points', { points });
          pending = {};
          render();
        }),
    });
    return h(
      'div',
      { class: 'pending-bar', role: 'region', 'aria-label': t('Rozdane punkty') },
      h('span', { class: 'pending-text', text: t('Wybrano {count} {points}', { count: formatNumber(total), points: plural(total, 'punkt', 'punkty', 'punktów') }) }),
      h('button', {
        type: 'button',
        class: 'button button--world button--small',
        text: t('Cofnij'),
        onClick: () => {
          pending = {};
          render();
        },
      }),
      confirm,
    );
  }

  render();
  return {
    update: () => {
      // Points the server no longer has room for are dropped.
      const total = Object.values(pending).reduce((sum, value) => sum + value, 0);
      if (total > state.character.freePoints || buildLocked(state.character)) pending = {};
      render();
    },
  };
}
