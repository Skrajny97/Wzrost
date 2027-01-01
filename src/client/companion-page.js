// A hired companion's own page (1287 B, 1288; the author, 1.12.2026:
// „karta Towarzyszy będzie musiala być osobną stroną jak Labirynt żeby była
// czytelna, trzeba to dobrze zrobić w tych Kwaterach”), from its card in
// the camp's Kwatery (companions.js): who it is and the levels it fights
// at (its character's), its relation and talks, its gift, whether it goes
// on the explorations, "Zwolnij"; its numbers in a fight (1288:
// „Statystyki Towarzysza na jego karcie”); its equipment in every slot of the
// character's but the Rdzeń, drawn as the character's Ekwipunek, each slot
// opening its item's card with the Kowadło, the way to the Zaklinaczka
// (1.12.2026) and the bag's items for it, each
// of those with what putting it on would change in those numbers
// (companionPreview on the server, as the bag's comparison for the
// character); and its skills and traits.

import { companionBust, itemSprite } from './art.js';
import { bindingNote, sureToBind } from './binding.js';
import { previewNodes } from './companion-preview.js';
import { bareSwitch, detailsFold, powerCard, powerChange, simpleMode } from './power.js';
import { bondLine, CAMP_HISTORY, classLine, companionItemId, dismissButton, giftButton, giftText, stayButton, takeCompanionFocus, talkButton, talksFold, woundedText } from './companions.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatDecimal, formatNumber, formatPrecise } from './format.js';
import { leaveView } from './history.js';
import { t } from './i18n.js';
import { SLOT_ICONS, itemIcon } from './icons.js';
import { itemTip } from './item-tip.js';
import { portrait } from './portraits.js';
import { call, state } from './state.js';
import { closeSheet, openSheet, systemPanel, toast, withButton } from './ui.js';
import { followBare } from './compare-bare.js';
import { anvilSection, anyImproved, bareCompare, bareOf, bareTitle, compareBare, compareTable, enchanterLink, itemDetails, itemProperties, itemSummary, itemTitle, simpleHead, slotGem, upgradeBadge, verdictMark } from './screens/character.js';

const QUARTERS = '#/oboz/quarters';

const percent = (share) => `${formatDecimal(Math.round(share * 1000) / 10)}%`;

// The simplified mode on this companion (1690 A, 1692 B; the author,
// 12.12.2026: „trzeba jeszcze Towarzyszy tak samo uprościć”): its Moc and
// the Moc of each item for it, as the server counts them with the
// character's mode on (`power`, `powers`; settlement.js).
const simpleFor = (companion) => simpleMode() && Boolean(companion.power);
// Its Moc now: a hired one's comes with its worn items' ({ now, worn }), a
// Karczma candidate's alone, a number (settlement.js; the code review, #370).
const powerNow = (companion) => (typeof companion.power === 'number' ? companion.power : (companion.power?.now ?? 0));
const whoOf = (companion) => (companion.appearance === 'female' ? 'female' : 'male');

// An item of the character's bag by its id (the bag's own view, with its
// lines for the comparison).
const bagItem = (id) => (state.character.bag ?? []).find((one) => one.id === id) ?? null;

// Why the companion cannot put a bag item on yet (companionWearBlock's code,
// sent with the companion), with the item's own numbers.
function laterText(item, block) {
  if (block === 'class_level') return t('Założy go od poziomu klasy {level}.', { level: item.classLevel });
  if (block === 'item_level') return t('Założy go od {level}. poziomu postaci albo klasy.', { level: item.wearLevel });
  return t('Klasa towarzysza nie może go używać.');
}

// The numbers in a fight (1288): its blow, armour and Odporność na magię
// (#193), HP and mana, the chances of a dodge (with Zręczność's armour
// pierce under it, 1588 B), a critical hit and keeping off an effect
// (Wola), its speed and its stats' totals, all as they count
// in a fight for its character, against a creature of the character's
// level. The blow's card spans the row, so the rest go in pairs.
function statsCard(companion) {
  const { stats } = companion;
  const values = [
    [t('Obrażenia'), `${formatNumber(stats.damageMin)}–${formatNumber(stats.damageMax)}`, t('jeden cios')],
    [t('Pancerz'), formatNumber(stats.armor), t('redukcja obrażeń {percent}', { percent: percent(stats.reduction) })],
    [t('Odporność na magię'), formatNumber(stats.magicRating ?? 0), t('redukcja obrażeń od magii {percent}', { percent: percent(stats.magicResist ?? 0) })],
    [t('Maks. HP'), formatNumber(stats.maxHp), null],
    [t('Maks. mana'), formatNumber(stats.mana), null],
    [t('Unik'), percent(stats.dodge), t('przebicie pancerza {percent}', { percent: percent(stats.armorPierce ?? 0) })],
    [t('Trafienie krytyczne'), percent(stats.crit), null],
    [t('Szybkość'), formatPrecise(stats.speed), null],
    [t('Odporność na efekty'), percent(stats.effectResist), t('Wola {will}', { will: formatNumber(stats.points.will ?? 0) })],
  ];
  const boost = stats.boost > 1 ? stats.boost : null;
  const note = [
    t('Liczby jak w walce: na poziomie Twojej postaci ({level}) i jej klasy ({classLevel}), z cechami i relacją.', { level: formatNumber(companion.level), classLevel: formatNumber(companion.classLevel) }),
    boost && t('Od 100. poziomu klasy towarzysze biją mocniej i mają więcej HP: ×{boost}.', { boost: formatDecimal(boost) }),
    t('Procenty liczą się przeciw stworowi na poziomie Twojej postaci.'),
  ].filter(Boolean);
  const numbers = [
    h(
      'div',
      { class: 'value-grid companion-values' },
      values.map(([label, value, sub], index) =>
        h(
          'div',
          { class: `value-card${index === 0 ? ' value-card--wide' : ''}` },
          h('span', { class: 'value-label', text: label }),
          h('span', { class: 'value-number', text: value }),
          sub && h('span', { class: 'value-note', text: sub }),
        ),
      ),
    ),
    h('h3', { class: 'companion-subtitle', text: t('Atrybuty') }),
    h(
      'ul',
      { class: 'companion-chips' },
      state.content.stats.map((stat) => h('li', { class: 'companion-chip' }, h('span', { text: stat.name }), h('span', { class: 'num', text: formatNumber(stats.points[stat.id] ?? 0) }))),
    ),
    h('p', { class: 'muted small companion-note', text: note.join(' ') }),
  ];
  return h(
    'section',
    { class: 'card companion-stats', 'aria-labelledby': 'companion-stats-title', 'data-guide': 'companion-stats' },
    h('h2', { class: 'card-title', id: 'companion-stats-title', text: t('Statystyki') }),
    // In the simplified mode its Moc, as the character's Statystyki have
    // theirs, and these numbers under "Szczegóły".
    simpleFor(companion)
      ? [
          h(
            'div',
            { class: 'simple-card simple-card--character' },
            h('p', { class: 'compare-title', text: whoOf(companion) === 'female' ? t('Moc towarzyszki') : t('Moc towarzysza') }),
            h('p', { class: 'simple-number', text: formatNumber(powerNow(companion)) }),
            h('p', { class: 'simple-note', text: t('Rośnie z poziomami Twojej postaci, relacją i lepszymi przedmiotami.') }),
          ),
          detailsFold(t('Szczegóły: wartości bojowe i atrybuty'), numbers, { keep: 'numbers' }),
        ]
      : numbers,
  );
}

// The skills it fights with at its class level, as the Umiejętności show
// one (its level of the top, what it does and its cost; in the simplified
// mode what it does in short, the rest under "Szczegóły", #299), and its
// traits, its form's last (in the simplified mode in short too, its full
// text under "Szczegóły").
function skillsCard(companion) {
  const traitItem = (trait, text = trait.text) => h('li', {}, h('strong', { text: trait.name }), trait.form && h('span', { class: 'muted', text: ` (${t('cecha formy')})` }), `: ${text}`);
  const shortTraits = simpleMode() && companion.traits.some((trait) => trait.brief);
  return h(
    'section',
    { class: 'card companion-skills', 'aria-labelledby': 'companion-skills-title', 'data-guide': 'companion-skills' },
    h('h2', { class: 'card-title', id: 'companion-skills-title', text: t('Umiejętności i cechy') }),
    h(
      'ul',
      { class: 'companion-skill-list' },
      companion.skills.map((skill) =>
        h(
          'li',
          { class: 'companion-skill' },
          h(
            'p',
            { class: 'companion-skill-head' },
            h('strong', { text: skill.name }),
            h('span', { class: 'companion-skill-level', text: skill.level > 0 ? t('poz. {level} z {max}', { level: skill.level, max: skill.maxLevel }) : t('jeszcze nie umie') }),
          ),
          ...(simpleMode() && skill.brief
            ? [
                h('p', { class: 'companion-skill-effect', text: skill.brief }),
                detailsFold(t('Szczegóły: wszystkie liczby'), [h('p', { class: 'companion-skill-effect', text: skill.effect }), skill.cost && h('p', { class: 'muted small', text: skill.cost })], { keep: `skill:${skill.name}` }),
              ]
            : [h('p', { class: 'companion-skill-effect', text: skill.effect }), skill.cost && h('p', { class: 'muted small', text: skill.cost })]),
        ),
      ),
    ),
    h('h3', { class: 'companion-subtitle', text: t('Cechy') }),
    h(
      'ul',
      { class: 'settlement-companion-list' },
      companion.traits.map((trait) => traitItem(trait, (shortTraits && trait.brief) || trait.text)),
    ),
    shortTraits &&
      detailsFold(
        t('Szczegóły: wszystkie liczby'),
        h(
          'ul',
          { class: 'settlement-companion-list' },
          companion.traits.filter((trait) => trait.brief).map((trait) => traitItem(trait)),
        ),
        { keep: 'traits' },
      ),
  );
}

// Who it is and what waits for the player, short, so its numbers stand
// high on a phone: its face, the relation, whether it goes on the
// explorations, its profession with the week's gift and its story, a
// wound; the actions in one row ("Porozmawiaj", "Odbierz prezent", the
// stay's switch); what it told in talks, folded; and at the end, on a line
// of its own away from the switch, "Zwolnij" (`until`: when one
// sent away now can be called back until).
function statusCard(companion, until, apply) {
  const bust = companionBust(companion.classId, companion.appearance, companion.form);
  const wounded = woundedText(companion);
  const work = [companion.profession && t('Profesja: {name}.', { name: companion.profession }), companion.gift && giftText(companion.gift)].filter(Boolean).join(' ');
  return h(
    'section',
    { class: 'card companion-status', 'aria-label': companion.name, 'data-guide': 'companion-status' },
    h(
      'div',
      { class: 'companion-status-head' },
      bust && h('span', { class: 'companion-status-bust' }, bust),
      h(
        'div',
        { class: 'companion-status-text' },
        h('p', { text: bondLine(companion.bond) }),
        h('p', { class: 'muted', text: companion.stay.text }),
        work && h('p', { class: 'muted', text: work }),
        h('p', { class: 'muted companion-story', text: companion.story }),
      ),
    ),
    wounded && h('p', { class: 'region-warning', text: wounded }),
    h(
      'div',
      { class: 'settlement-actions companion-actions' },
      talkButton(companion, apply),
      companion.gift && giftButton(companion, apply),
      stayButton(companion, apply),
    ),
    companion.bond.talked && h('p', { class: 'muted small', text: t('Następna rozmowa jutro.') }),
    talksFold(companion.bond),
    h('div', { class: 'companion-dismiss-line' }, dismissButton(companion, until, apply, () => leaveView(QUARTERS, 1, CAMP_HISTORY))),
  );
}

export function mountCompanionPage(container, { params }) {
  const id = decodeURIComponent(params.id ?? '');
  let companions = null;
  let failure = null;
  let gone = false;

  const apply = (answer) => {
    if (answer.settlement) companions = answer.settlement.companions;
    if (!gone) render();
  };
  async function load() {
    try {
      companions = (await call('GET', '/api/settlement')).settlement.companions;
      failure = null;
    } catch (error) {
      failure = error;
    }
    if (gone) return;
    render();
    // Come from a name in „Może założyć:” of a bag item's card: the item's
    // slot at once, the item unfolded in it (openCompanionFor).
    const focus = current() && takeCompanionFocus(id);
    if (focus) slotSheet(current().id, focus.slot, false, focus.itemId);
  }
  const current = () => companions?.hired.find((one) => String(one.id) === id) ?? null;

  const back = () =>
    h('button', { type: 'button', class: 'button button--system back-button', onClick: () => leaveView(QUARTERS, 1, CAMP_HISTORY) }, icon('back', { size: 20 }), t('Powrót'));

  function heading(title, subtitle) {
    return h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('div', { class: 'page-title-row' }, h('h1', { class: 'page-title', tabindex: '-1', text: title })), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
      back(),
    );
  }

  function render() {
    if (failure) {
      fill(container, heading(t('Towarzysz'), null), systemPanel(failure.message));
      return;
    }
    if (!companions) {
      fill(container, heading(t('Towarzysz'), null), h('p', { class: 'muted', text: t('Wczytywanie towarzyszy…') }));
      return;
    }
    const companion = current();
    if (!companion) {
      fill(container, heading(t('Towarzysz'), null), systemPanel(t('Tego towarzysza nie ma już w Kwaterach.')), h('a', { class: 'button button--world', href: QUARTERS, text: t('Do Kwater') }));
      return;
    }
    fill(
      container,
      heading(companion.name, t('{className} · poz. {level} · poz. klasy {classLevel}', { className: classLine(companion), level: formatNumber(companion.level), classLevel: formatNumber(companion.classLevel) })),
      h(
        'div',
        { class: 'companion-page' },
        h('div', { class: 'companion-side' }, gearCard(companion), skillsCard(companion)),
        h('div', { class: 'companion-main' }, statusCard(companion, companions.recallUntil, apply), statsCard(companion)),
      ),
    );
  }

  // Its equipment as the character's Ekwipunek: the forest in the
  // portrait's frame and over it, where the character's whole figure
  // stands, the companion's bust, big, filling the frame, never a whole
  // figure (the author, 1.12.2026: „te portrety towarzyszy są tragiczne,
  // trzeba je poprawić jakoś najlepiej usunąć i zostawic same popiersia -
  // tak odroznic od gracza”, and on mock-up 1304: „usuwamy portret i
  // dajemy duże popiersie”), so it tells at a glance from the character's
  // own Ekwipunek; the slots in two columns over it, the character's own
  // order (data/slots.json) without the Rdzeń.
  function gearCard(companion) {
    const bust = companionBust(companion.classId, companion.appearance, companion.form);
    const scenery = portrait(companion.classId, { figure: false });
    scenery.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const slots = state.content.slots.filter((slot) => companion.wear.some((place) => place.slot === slot.id));
    // In the simplified mode, while an item it may put on now would raise
    // its Moc (#287).
    const best = simpleFor(companion) && !companion.away && companion.wearable.some((itemId) => companion.verdicts?.[itemId] === 'better');
    const column = (side) =>
      h(
        'div',
        { class: `slots slots--${side}` },
        slots.filter((slot) => slot.column === side).map((slot) => slotButton(companion, slot, companion.wear.find((place) => place.slot === slot.id)?.item ?? null)),
      );
    return h(
      'section',
      { class: 'card companion-gear', 'aria-labelledby': 'companion-gear-title', 'data-guide': 'companion-gear' },
      h('h2', { class: 'card-title', id: 'companion-gear-title', text: t('Ekwipunek') }),
      h(
        'div',
        { class: 'portrait-wrap' },
        h(
          'div',
          { class: 'portrait companion-portrait' },
          h('div', { class: 'portrait-art' }, scenery),
          bust && h('div', { class: 'companion-portrait-stage', 'aria-hidden': 'true' }, bust),
          column('left'),
          column('right'),
        ),
      ),
      h('p', { class: 'muted small', text: t('Stuknij miejsce, żeby założyć przedmiot z plecaka, ulepszyć go albo zdjąć.') }),
      best &&
        h(
          'div',
          { class: 'bag-actions companion-best' },
          h('button', { type: 'button', class: 'button button--system button--small', text: t('Załóż najlepsze'), onClick: (event) => withButton(event.currentTarget, () => bestSheet(companion)) }),
        ),
      companion.away && h('p', { class: 'muted', text: companion.away }),
    );
  }

  // „Załóż najlepsze” in the simplified mode (#287; the author, 12.12.2026:
  // „trzeba jeszcze Towarzyszy tak samo uprościć”), as the character's own
  // (screens/character.js): what the server picks for the companion from
  // the bag by its Moc (companionBestPlan), each pick with what it replaces
  // and its share of the rise, and its Moc before and after; „Załóż” puts
  // it all on at once. When the bag or its gear changed meanwhile, the
  // sheet shows the picks anew.
  async function bestSheet(companion) {
    const female = whoOf(companion) === 'female';
    const plan = await call('GET', `/api/settlement/best?companionId=${encodeURIComponent(companion.id)}`);
    const picks = plan.picks.map((pick) => ({ ...pick, item: bagItem(pick.id), off: companion.wear.find((place) => place.slot === pick.slot)?.item ?? null }));
    if (picks.length === 0 || picks.some((pick) => !pick.item)) {
      toast(female ? t('Nic w plecaku nie podniesie Mocy towarzyszki.') : t('Nic w plecaku nie podniesie Mocy towarzysza.'));
      return;
    }
    const putOn = async () => {
      let answer;
      try {
        answer = await call('POST', '/api/settlement/best', { companionId: companion.id, ids: picks.map((pick) => pick.id) });
      } catch (error) {
        if (error.code !== 'picks_changed') throw error;
        toast(error.message);
        closeSheet();
        await load();
        const fresh = current();
        if (fresh) await bestSheet(fresh);
        return;
      }
      closeSheet();
      apply(answer);
      const items = countOf(picks.length, 'przedmiot', 'przedmioty', 'przedmiotów');
      const power = formatNumber(plan.after);
      toast(female ? t('Założono: {items}. Moc towarzyszki: {power}.', { items, power }) : t('Założono: {items}. Moc towarzysza: {power}.', { items, power }));
    };
    const total = { now: formatNumber(plan.before), after: formatNumber(plan.after) };
    openSheet(
      h('h2', { class: 'sheet-title', text: t('Załóż najlepsze') }),
      h(
        'p',
        { class: 'best-total' },
        h('span', { text: female ? t('Moc towarzyszki: {now} → {after}', total) : t('Moc towarzysza: {now} → {after}', total) }),
        ' ',
        powerChange(plan.after - plan.before),
      ),
      h(
        'ul',
        { class: 'item-list best-picks' },
        picks.map((pick) =>
          h(
            'li',
            { class: 'best-pick' },
            h(
              'span',
              { class: 'best-pick-item' },
              itemSummary(pick.item),
              h('span', { class: 'muted best-pick-off', text: pick.off ? t('Zamiast: {name}', { name: pick.off.name }) : t('W tym miejscu {name} nic teraz nie nosi.', { name: companion.name }) }),
            ),
            powerChange(pick.change),
          ),
        ),
      ),
      h('p', { class: 'muted', text: t('Zdjęte przedmioty trafią do plecaka.') }),
      bindingNote(picks.map((pick) => pick.item)),
      h(
        'div',
        { class: 'sheet-actions' },
        h('button', { type: 'button', class: 'button button--world', text: t('Anuluj'), onClick: closeSheet }),
        h('button', { type: 'button', class: 'button button--system', text: t('Załóż'), onClick: (event) => withButton(event.currentTarget, putOn) }),
      ),
    );
  }

  function slotButton(companion, slot, item) {
    const fitting = companion.wearable.filter((itemId) => bagItem(itemId)?.slot === slot.id).length;
    if (!item) {
      return h(
        'button',
        {
          type: 'button',
          class: `slot slot--empty${fitting > 0 ? ' slot--fits' : ''}`,
          'data-guide': `companion-slot-${slot.id}`,
          'aria-label': t('{slot}: pusty slot', { slot: slot.name }),
          onClick: () => slotSheet(companion.id, slot.id),
        },
        icon(SLOT_ICONS[slot.id], { size: 24 }),
      );
    }
    // Something better for it in the bag (the server's `better`): the bag's
    // corners in the companions' colour (1409 A) around what it wears (the
    // author, 2.12.2026).
    const better = ((compareBare() && companion.bareBetter) || (companion.better ?? [])).includes(slot.id);
    return itemTip(
      h(
        'button',
        {
          type: 'button',
          class: `slot${better ? ' slot--companion' : ''}`,
          'data-guide': `companion-slot-${slot.id}`,
          vars: { '--rarity': item.color },
          'aria-label': [`${slot.name}: ${itemTitle(item)}`, item.rarityName, better && t('w plecaku jest coś lepszego')].filter(Boolean).join(', '),
          onClick: () => slotSheet(companion.id, slot.id),
        },
        itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
        upgradeBadge(item),
        slotGem(item.gem),
      ),
      item,
    );
  }

  // A slot under a tap, as the character's own (screens/character.js): the
  // item it wears there with its card, the line of who pays for its
  // upgrades, the Kowadło, the way to the Zaklinaczka (1.12.2026, gracz
  // (poz. 213): „możliwość ulepszania zaklinania przedmiotów prosto z
  // ekwipunku towarzyszy”) and "Zdejmij"; then the bag's items for the slot,
  // those it can put on first, each unfolding its comparison with the item
  // worn and, asked of the server once, what it would change in the
  // companion's numbers, with "Załóż"; those it cannot put on yet greyed,
  // with why. While the companion is away on an exploration its gear waits
  // for its return. `anvil`: the Kowadło open, as after a try. `focusId`:
  // the bag item to unfold and show at once (openCompanionFor). Each item
  // has its mark (better, worse, a trade-off) from the start, as the
  // server counts it along the companion's class's path (`verdicts`; a
  // player, 2.12.2026: „dopiero po rozwinięciu pokazuje się czy dany
  // przedmiot jest lepszy czy gorszy”).
  function slotSheet(companionId, slotId, anvil = false, focusId = null) {
    const companion = current();
    if (!companion) {
      closeSheet();
      return;
    }
    const slot = state.content.slots.find((one) => one.id === slotId);
    const worn = companion.wear.find((place) => place.slot === slotId)?.item ?? null;
    const away = Boolean(companion.away);
    // In the simplified mode each item with its Moc for the companion, the
    // best first, as the character's own slot has them (1690 A).
    const simple = simpleFor(companion);
    const powerOf = (item) => (simple ? (companion.powers?.[item.id] ?? null) : null);
    const wearable = companion.wearable.map(bagItem).filter((item) => item?.slot === slotId);
    // As the box over any of them has it (compare-bare.js): its line in the list.
    const seenPower = (item) => (simple && compareBare() && companion.barePowers?.[item.id]) || powerOf(item);
    if (simple) wearable.sort((one, other) => (seenPower(other)?.change ?? -Infinity) - (seenPower(one)?.change ?? -Infinity));
    const wornPower = simple ? (companion.power.worn?.[slotId] ?? null) : null;
    const later = companion.later.map((one) => ({ item: bagItem(one.id), block: one.block })).filter((one) => one.item?.slot === slotId);
    const send = async (choices) => {
      try {
        const answer = await call('POST', '/api/settlement/companion-upgrade', { companionId, slot: slotId, roll: worn.lastRoll, ...choices });
        apply(answer);
        return answer;
      } catch (error) {
        if (error.status === 409) load();
        throw error;
      }
    };
    const reopen = (done, answer) => {
      const after = answer.settlement?.companions.hired.find((one) => one.id === companionId);
      if (after?.wear.find((place) => place.slot === slotId)?.item) slotSheet(companionId, slotId, true);
      else closeSheet();
    };
    const takeOff = (event) =>
      withButton(event.currentTarget, async () => {
        apply(await call('POST', '/api/settlement/unequip', { companionId, slot: slotId }));
        closeSheet();
        toast(t('{name} wraca do plecaka.', { name: worn.name }));
      });
    const put = (item) => async (event) => {
      const button = event.currentTarget;
      if (!(await sureToBind(item))) return slotSheet(companionId, slotId, false, item.id);
      return withButton(button, async () => {
        apply(await call('POST', '/api/settlement/equip', { companionId, itemId: item.id }));
        closeSheet();
        toast(t('{name} nosi teraz: {item}.', { name: companion.name, item: item.name }));
      });
    };
    let focused = null;
    const choice = (item) => {
      const preview = h('div', { class: 'preview', 'aria-live': 'polite' }, h('p', { class: 'muted', text: t('Liczenie zmian…') }));
      const verdictOf = (off) => verdictMark((off && companion.bareVerdicts?.[item.id]) || companion.verdicts?.[item.id]);
      const mark = h('span', { class: 'companion-verdict' }, verdictOf(compareBare()));
      const row = h('span', { class: 'item-row wear-choice-row' });
      const drawRow = () => fill(row, itemSummary(item, { stats: true, power: seenPower(item) }), mark, h('span', { class: 'wear-choice-mark', 'aria-hidden': 'true' }));
      drawRow();
      if (companion.bareVerdicts?.[item.id])
        followBare((off) => {
          if (row.isConnected === false) return false;
          fill(mark, verdictOf(off));
          drawRow();
          return true;
        });
      const unfolded = wearable.length === 1 || item.id === focusId;
      const power = powerOf(item);
      // "Bez ulepszeń i kamieni" over the comparison and „Po założeniu” where
      // something was put into the item or what the companion wears (a player
      // through the author, 15.12.2026, as on the bag's card): the server's
      // answer for each state of the box asked for once, the last one asked
      // for shown.
      const upgraded = Boolean(worn) && anyImproved(item, worn);
      let bare = upgraded && compareBare();
      const answers = {};
      const pathOf = (off) => `/api/settlement/companion-preview?companionId=${encodeURIComponent(companionId)}&itemId=${encodeURIComponent(item.id)}${off ? '&upgrades=off' : ''}`;
      const answerOf = (path) => {
        answers[path] ??= call('GET', path).catch((error) => {
          delete answers[path];
          throw error;
        });
        return answers[path];
      };
      let shown = 0;
      const ask = async () => {
        const off = bare;
        const path = pathOf(off);
        const mine = ++shown;
        if (!answers[path]) fill(preview, h('p', { class: 'muted', text: t('Liczenie zmian…') }));
        try {
          const answer = await answerOf(path);
          if (mine !== shown) return;
          fillPreview(preview, answer, off);
          const verdict = verdictMark(answer.verdict);
          if (verdict) mark.replaceChildren(verdict);
        } catch {
          if (mine === shown) fill(preview);
        }
      };
      // In the simplified mode the box stands over the card of the Moc, which
      // the numbers under "Szczegóły" follow (bareSwitch).
      const mocOf = (one, off) =>
        powerCard({ now: companion.power.now, item: one.item, change: one.change, worn: one.worn }, { who: whoOf(companion), name: companion.name, real: off ? { now: companion.power.now, change: power.change } : null });
      const moc =
        power && upgraded
          ? bareSwitch((off) => (off ? answerOf(pathOf(true)).then(({ power: one }) => mocOf({ ...one, change: one.after - one.now }, true)) : mocOf({ ...power, worn: wornPower }, false)))
          : null;
      const title = t('Porównanie z tym, co nosi {name}', { name: companion.name });
      let unfoldedNumbers = false;
      const compared = worn
        ? h(
            'div',
            {},
            bareCompare((off) => compareTable(bareOf(item, off), bareOf(worn, off), { title: off ? bareTitle(title) : title, wornLabel: t('Nosi'), counted: {} }), upgraded, {
              follows: Boolean(moc),
              onChange: (off) => {
                bare = off;
                // Under a fold not opened yet they are asked for as it opens.
                if (moc ? unfoldedNumbers : details.open) ask();
              },
            }),
          )
        : h('p', { class: 'muted', text: t('W tym miejscu {name} nic teraz nie nosi.', { name: companion.name }) });
      // In the simplified mode the item's Moc for the companion at once,
      // from the companion's numbers, and the rest, asked of the server
      // only then, under "Szczegóły".
      const details = h(
        'details',
        { class: 'wear-choice', open: unfolded, onToggle: (event) => event.currentTarget.open && (moc ? moc.start() : !power && ask()) },
        h(
          'summary',
          {},
          row,
        ),
        h(
          'div',
          { class: 'wear-choice-body' },
          power
            ? [
                moc ? moc.nodes : mocOf({ ...power, worn: wornPower }, false),
                detailsFold(t('Szczegóły: wszystkie liczby'), [worn ? compared : itemProperties(item), preview], {
                  onOpen: () => {
                    unfoldedNumbers = true;
                    bare = upgraded && compareBare();
                    ask();
                  },
                }),
              ]
            : [compared, preview],
          h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--system', text: t('Załóż'), disabled: away, onClick: put(item) })),
        ),
      );
      if (unfolded && !power) ask();
      if (unfolded) moc?.start();
      if (item.id === focusId) focused = details;
      return details;
    };
    const greyed = ({ item, block }) =>
      h('div', { class: 'item-row slot-later' }, h('span', { class: 'slot-later-text' }, itemSummary(item, { stats: true }), h('span', { class: 'slot-later-why', text: laterText(item, block) })));
    openSheet(
      h('h2', { class: 'sheet-title', text: t('{slot}: {name}', { slot: slot.name, name: companion.name }) }),
      worn
        ? [
            // In the simplified mode its Moc for the companion over its
            // lines under "Szczegóły", as the character's worn items.
            simple && wornPower !== null
              ? [
                  simpleHead(worn),
                  powerCard({ now: companion.power.now, item: wornPower }, { who: whoOf(companion), equipped: true }),
                  detailsFold(t('Szczegóły: wszystkie liczby'), itemProperties(worn)),
                ]
              : itemDetails(worn),
            h('p', { class: 'muted', text: companion.wornBy }),
            anvilSection(worn, away, anvil, { send, reopen }),
            enchanterLink(worn, { id: companionItemId(companionId, slotId), away }),
            h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zdejmij'), disabled: away, onClick: takeOff })),
          ]
        : h('p', { class: 'sheet-text', text: t('Pusty slot.') }),
      away && h('p', { class: 'muted', text: companion.away }),
      h(
        'section',
        { class: 'slot-choices', 'aria-label': t('Z plecaka na to miejsce') },
        h('p', { class: 'compare-title', text: t('Z plecaka na to miejsce') }),
        wearable.length === 0 && later.length === 0
          ? h('p', { class: 'muted', text: t('W plecaku nie ma przedmiotu do tego slotu.') })
          : [
              wearable.length > 0 && h('ul', { class: 'item-list' }, wearable.map((item) => h('li', {}, choice(item)))),
              later.length > 0 && [h('p', { class: 'muted slot-later-title', text: t('Jeszcze ich nie założy:') }), h('ul', { class: 'item-list' }, later.map((one) => h('li', {}, greyed(one))))],
            ],
        h('p', {
          class: 'muted small',
          text:
            companion.appearance === 'female'
              ? t('To, co nosiła w tym miejscu, wróci do plecaka. Gdy ją zwolnisz, odda wszystko, co od Ciebie dostała.')
              : t('To, co nosił w tym miejscu, wróci do plecaka. Gdy go zwolnisz, odda wszystko, co od Ciebie dostał.'),
        }),
      ),
    );
    // The item come for in sight, its comparison under it.
    if (focused) requestAnimationFrame(() => focused.scrollIntoView({ block: 'start' }));
  }

  // What putting the item on changes in the companion's numbers (the
  // server's companionPreview, previewNodes): the verdict on the whole, then
  // each number that changes.
  function fillPreview(box, answer, bare = false) {
    fill(box, previewNodes(answer, { judged: !answer.power, bare }));
  }

  render();
  load();
  return {
    update: () => {
      if (!gone) render();
    },
    unmount() {
      gone = true;
    },
  };
}

// A candidate of the Karczma's werbunek on a page of its own, as a hired
// companion's (#454; the author, 18.12.2026: „po kliknięciu danego
// wyświetla się jego karta towarzysza porównywalna do tego co później mamy
// w Kwaterach? Czyli popiersie + umiejętności i cechy wszystkie?”): its
// equipment over its big bust, to look at only, its skills and traits, who
// it is with its story and the werbunek, and its numbers as it would fight
// once hired, all as the Kwatery's page shows a hired one's. "Powrót" and a
// werbunek lead back to the Karczma.
// The Karczma's tab of the werbunek.
const TAVERN = '#/osada/tavern/companions';
const OSADA_HISTORY = 'osada';

export function mountCandidatePage(container, { params }) {
  const id = decodeURIComponent(params.id ?? '');
  let companions = null;
  let failure = null;
  let gone = false;

  async function load() {
    try {
      companions = (await call('GET', '/api/settlement')).settlement.companions;
      failure = null;
    } catch (error) {
      failure = error;
    }
    if (!gone) render();
  }
  const current = () => companions?.candidates.find((one) => String(one.id) === id) ?? null;
  const leave = () => leaveView(TAVERN, 1, OSADA_HISTORY);

  function heading(title, subtitle) {
    return h(
      'div',
      { class: 'page-heading page-heading--back' },
      h('div', { class: 'page-heading-text' }, h('div', { class: 'page-title-row' }, h('h1', { class: 'page-title', tabindex: '-1', text: title })), subtitle && h('p', { class: 'page-subtitle', text: subtitle })),
      h('button', { type: 'button', class: 'button button--system back-button', onClick: leave }, icon('back', { size: 20 }), t('Powrót')),
    );
  }

  function render() {
    if (failure) {
      fill(container, heading(t('Kandydat'), null), systemPanel(failure.message));
      return;
    }
    if (!companions) {
      fill(container, heading(t('Kandydat'), null), h('p', { class: 'muted', text: t('Wczytywanie kandydatów…') }));
      return;
    }
    const candidate = current();
    if (!candidate) {
      fill(container, heading(t('Kandydat'), null), systemPanel(t('Tego kandydata nie ma już w Karczmie.')), h('a', { class: 'button button--world', href: TAVERN, text: t('Do Karczmy') }));
      return;
    }
    fill(
      container,
      heading(candidate.name, t('{className} · poz. {level} · poz. klasy {classLevel}', { className: classLine(candidate), level: formatNumber(candidate.level), classLevel: formatNumber(candidate.classLevel) })),
      h(
        'div',
        { class: 'companion-page' },
        h('div', { class: 'companion-side' }, candidateGear(candidate), skillsCard(candidate)),
        h('div', { class: 'companion-main' }, hireCard(candidate), statsCard(candidate)),
      ),
    );
  }

  // Its equipment as a hired one's Ekwipunek shows it, its big bust in the
  // frame; a slot opens its item's card to read.
  function candidateGear(candidate) {
    const bust = companionBust(candidate.classId, candidate.appearance, candidate.form);
    const scenery = portrait(candidate.classId, { figure: false });
    scenery.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    const slots = state.content.slots.filter((slot) => candidate.wear.some((place) => place.slot === slot.id));
    const slotView = (slot) => {
      const item = candidate.wear.find((place) => place.slot === slot.id)?.item ?? null;
      if (!item) return h('span', { class: 'slot slot--empty', 'aria-label': t('{slot}: pusty slot', { slot: slot.name }) }, icon(SLOT_ICONS[slot.id], { size: 24 }));
      return itemTip(
        h(
          'button',
          {
            type: 'button',
            class: 'slot',
            vars: { '--rarity': item.color },
            'aria-label': [`${slot.name}: ${itemTitle(item)}`, item.rarityName].filter(Boolean).join(', '),
            onClick: () => openSheet(h('h2', { class: 'sheet-title', text: t('{slot}: {name}', { slot: slot.name, name: candidate.name }) }), itemSummary(item, { stats: true }), itemProperties(item)),
          },
          itemSprite(item) ?? icon(itemIcon(item), { size: 24 }),
          upgradeBadge(item),
          slotGem(item.gem),
        ),
        item,
      );
    };
    const column = (side) => h('div', { class: `slots slots--${side}` }, slots.filter((slot) => slot.column === side).map(slotView));
    return h(
      'section',
      { class: 'card companion-gear', 'aria-labelledby': 'companion-gear-title' },
      h('h2', { class: 'card-title', id: 'companion-gear-title', text: t('Ekwipunek') }),
      h(
        'div',
        { class: 'portrait-wrap' },
        h(
          'div',
          { class: 'portrait companion-portrait' },
          h('div', { class: 'portrait-art' }, scenery),
          bust && h('div', { class: 'companion-portrait-stage', 'aria-hidden': 'true' }, bust),
          column('left'),
          column('right'),
        ),
      ),
      h('p', { class: 'muted small', text: t('Stuknij miejsce, żeby zobaczyć przedmiot.') }),
    );
  }

  // Who it is, its profession and story, and the werbunek: its price, the
  // beds of the Kwatery and the gold.
  function hireCard(candidate) {
    const { places, hired } = companions;
    const full = hired.length >= places;
    const female = candidate.appearance === 'female';
    const why = places === 0 ? t('Najpierw zbuduj Kwatery w obozie.') : full ? t('Wszystkie posłania w Kwaterach są zajęte.') : state.character.gold < candidate.price ? t('Brakuje złota.') : null;
    return h(
      'section',
      { class: 'card companion-status', 'aria-label': candidate.name },
      h(
        'div',
        { class: 'companion-status-head' },
        h(
          'div',
          { class: 'companion-status-text' },
          candidate.profession && h('p', { text: t('Profesja: {name}.', { name: candidate.profession }) }),
          h('p', { class: 'muted companion-story', text: candidate.story }),
        ),
      ),
      h(
        'p',
        { class: 'muted small' },
        female
          ? t('Walczy na poziomie Twojej postaci. Po werbunku założysz jej przedmioty we wszystkich miejscach, jak postaci, poza Rdzeniem.')
          : t('Walczy na poziomie Twojej postaci. Po werbunku założysz mu przedmioty we wszystkich miejscach, jak postaci, poza Rdzeniem.'),
      ),
      h(
        'div',
        { class: 'settlement-actions companion-actions' },
        h('button', {
          type: 'button',
          class: 'button button--world',
          text: t('Zwerbuj ({gold} zł.)', { gold: formatNumber(candidate.price) }),
          disabled: Boolean(why),
          onClick: (event) =>
            withButton(event.currentTarget, async () => {
              const answer = await call('POST', '/api/settlement/hire', { candidateId: candidate.id });
              toast(answer.text ?? (female ? t('{name} zamieszkała w Kwaterach w obozie.', { name: candidate.name }) : t('{name} zamieszkał w Kwaterach w obozie.', { name: candidate.name })));
              leave();
            }),
        }),
      ),
      why && h('p', { class: 'muted small', text: why }),
    );
  }

  render();
  load();
  return {
    update: () => {
      if (!gone) render();
    },
    unmount() {
      gone = true;
    },
  };
}
