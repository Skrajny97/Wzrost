// The Warownia's buildings on their screens (screens/camp.js): the Plac
// treningowy's training, the Ołtarz Systemu's blessing, the Szklarnia's herb
// and store and the Zbrojownia's gear sets; and the camp's transformation in
// the Kamień węgielny's window. The Sala trofeów and the Kapliczka work by
// themselves, so their screens only say what they give; the Strażnica's
// chances show before an exploration (screens/combat.js). The words are shown
// in the page's language (t(), i18n.js).

import { herbSprite, resourceArt } from './art.js';
import { atHand, costUse, withChest } from './chest-goods.js';
import { growBar, h, icon } from './dom.js';
import { countOf, dateTimeFormat, formatCountdown, formatDecimal, formatHours, formatMinutes, formatNumber } from './format.js';
import { t } from './i18n.js';
import { playSound } from './sound.js';
import { call, costShortfall, fullBeds, state, walletEntries } from './state.js';
import { confirmAction, toast, withButton } from './ui.js';
import { itemSummary } from './screens/character.js';

const DAY = 24 * 3600000;
const fights = (count) => countOf(count, 'walka', 'walki', 'walk');
const tapped = (action) => (event) => withButton(event.currentTarget, action);

// A part of a building's screen: a card with a title.
const part = (title, ...children) => h('section', { class: 'card fortress-part', 'aria-label': title }, h('h2', { class: 'card-title', text: title }), ...children);

// The Plac treningowy (420 A, 1493): "Trenuj" once a day, the training under way
// with its bar, and "Odbierz trening" once it ends. `ticks` gets its update.
export function trainingSection(training, ticks) {
  const current = training.current;
  if (!current) {
    return part(
      t('Trening'),
      h('p', {
        class: 'muted',
        text: t('Klon postaci trenuje {time} za Ciebie, także w czasie wyprawy, i daje {xp} XP klasy, czyli {share} poziomu klasy.', {
          time: formatHours(training.hours),
          xp: formatNumber(training.xp),
          share: `${formatDecimal(training.levelShare * 100)}%`,
        }),
      }),
      training.canStart
        ? h('button', { type: 'button', class: 'button button--system', text: t('Trenuj'), onClick: tapped(startTraining) })
        : h('p', { class: 'store-hint', text: t('Dzisiejszy trening już był. Następny po północy.') }),
    );
  }
  const countdown = h('p', { class: 'store-hint', 'aria-live': 'off' });
  const fill = h('div', { class: 'bar-fill bar-fill--system' });
  const claim = h('button', { type: 'button', class: 'button button--system', text: t('Odbierz trening'), onClick: tapped(claimTraining) });
  ticks.push((now) => {
    const left = current.endsAt - now;
    countdown.textContent = left > 0 ? t('Do końca treningu: {time}', { time: formatCountdown(left) }) : t('Trening skończony.');
    growBar(fill, (now - current.startedAt) / (current.endsAt - current.startedAt));
    claim.disabled = left > 0;
  });
  return part(t('Trening'), h('p', { class: 'muted', text: t('Za ten trening: {xp} XP klasy.', { xp: formatNumber(current.xp) }) }), h('div', { class: 'bar' }, fill), countdown, claim);
}

async function startTraining() {
  await call('POST', '/api/fortress/training');
  playSound('build');
  toast(t('Klon postaci zaczął trening.'));
}

// From the yard's page, or from the bubble over it on the camp's board.
export async function claimTraining() {
  const { trained } = await call('POST', '/api/fortress/training/claim');
  playSound('collect');
  toast([t('Trening dał {xp} XP klasy.', { xp: formatNumber(trained.xp) }), ...trained.messages].join(' '));
}

// The Ołtarz Systemu (424 A, 425 A): once a day one of its three blessings
// for the fights of explorations, and the one in force with its fights left.
export function blessingSection(blessing) {
  const current = blessing.current;
  const every = { id: 'all', name: t('Wszystkie trzy błogosławieństwa') };
  const named = (kind) => (kind === 'all' ? every : blessing.choices.find((choice) => choice.id === kind))?.name ?? kind;
  return part(
    t('Błogosławieństwo'),
    current
      ? h('p', {}, h('strong', { text: named(current.kind) }), t(': jeszcze {fights} na wyprawach i w Wieżach.', { fights: fights(current.left) }))
      : h('p', { class: 'muted', text: t('Wybrane błogosławieństwo działa przez {fights} na wyprawach i w Wieżach.', { fights: fights(blessing.fights) }) }),
    blessing.canChoose
      ? h(
          'div',
          { class: 'fortress-choices' },
          blessing.choices.map((choice) => h('button', { type: 'button', class: 'button button--world', text: choice.name, onClick: tapped(() => chooseBlessing(choice, blessing.fights)) })),
          // All three at once, once a week, with the oak's privilege.
          blessing.all?.waits && h('button', { type: 'button', class: 'button button--system', text: every.name, onClick: tapped(() => chooseBlessing(every, blessing.fights)) }),
        )
      : h('p', { class: 'store-hint', text: t('Następne błogosławieństwo po północy.') }),
    blessing.all && !blessing.all.waits && h('p', { class: 'store-hint', text: t('Wszystkie trzy naraz wybierzesz znowu w poniedziałek.') }),
    blessing.canChoose && current && h('p', { class: 'store-hint', text: t('Nowe błogosławieństwo zastąpi resztę obecnego.') }),
  );
}

async function chooseBlessing(choice, count) {
  await call('POST', '/api/fortress/blessing', { kind: choice.id });
  playSound('build');
  toast(t('Błogosławieństwo: {name} na {fights}.', { name: choice.name, fights: fights(count) }));
}

// The Szklarnia (426 A): the herb it grows, one known from Zielarstwo, its
// store filling all day (a day's growth at most) and "Zbierz"; with the
// Zbieracz Systemu, that he collects the herbs as they grow (11.12.2026),
// with no "Zbierz", as at a production store (camp.js: storeView). `ticks`
// gets its update.
export function greenhouseSection(greenhouse, ticks) {
  const current = greenhouse.current;
  const collector = state.character?.camp.collector?.owned ? state.character.camp.collector : null;
  const herbs = h(
    'div',
    { class: 'fortress-choices' },
    greenhouse.herbs.filter((herb) => herb.id !== greenhouse.second?.current?.herb).map((herb) =>
      h(
        'button',
        {
          type: 'button',
          class: `button button--world fortress-herb${herb.id === current?.herb ? ' fortress-herb--chosen' : ''}`,
          'aria-pressed': herb.id === current?.herb,
          onClick: tapped(() => (herb.id === current?.herb ? null : chooseHerb(herb, current))),
        },
        // A herb not drawn yet (those of the mastery, 952.1) has the leaf.
        herbSprite(herb.id) ?? icon('leaf', { size: 24 }),
        h('span', { text: herb.name }),
      ),
    ),
  );
  const time = formatMinutes(Math.round(greenhouse.hours * 60));
  const intro = h('p', {
    class: 'muted',
    text: greenhouse.second
      ? t('Szklarnia hoduje dwa zioła znane z Zielarstwa. Pierwszego daje na dobę tyle, ile {time} zbierania w Systemowym Zagajniku.', { time })
      : t('Szklarnia hoduje jedno zioło znane z Zielarstwa: na dobę tyle, ile {time} zbierania w Systemowym Zagajniku.', { time }),
  });
  if (!current) return part(t('Grządki'), intro, h('p', { class: 'store-hint', text: t('Wybierz zioło:') }), herbs);
  const amount = h('strong', {});
  const fill = h('div', { class: 'bar-fill bar-fill--gold' });
  const hint = h('p', { class: 'store-hint' });
  let collecting = false; // the tick must not enable the button mid-request
  const collect = h('button', {
    type: 'button',
    class: 'button button--world',
    text: t('Zbierz'),
    onClick: tapped(async () => {
      collecting = true;
      try {
        await collectHerbs();
      } finally {
        collecting = false;
      }
    }),
  });
  // As the server counts it (greenhouseStore): a day's growth and the herb
  // still growing at most.
  const grown = (now) => Math.min(current.limit, ((now - current.since) / DAY) * current.perDay);
  ticks.push((now) => {
    const held = Math.floor(grown(now) + 1e-9);
    amount.textContent = `${formatNumber(held)} / ${formatNumber(current.capacity)}`;
    growBar(fill, grown(now) / current.capacity);
    const fullAt = current.since + (current.limit / current.perDay) * DAY;
    hint.textContent = held >= current.capacity ? t('Grządki pełne: zioła rosną dalej po zebraniu.') : t('Pełne za {time}.', { time: formatCountdown(fullAt - now) });
    hint.hidden = Boolean(collector);
    collect.disabled = collecting || held < 1;
  });
  return part(
    t('Grządki'),
    intro,
    h(
      'div',
      { class: 'store' },
      h('p', { class: 'store-head' }, herbSprite(current.herb) ?? icon('leaf', { size: 24 }), h('span', { text: t('{name}: {count} na dobę', { name: current.name, count: formatNumber(Math.floor(current.perDay)) }) }), amount),
      h('div', { class: 'bar' }, fill),
      hint,
      collector && h('p', { class: 'store-hint', text: collector.texts.herbHint }),
      !collector && collect,
    ),
    h('p', { class: 'store-hint', text: t('Zmień zioło:') }),
    herbs,
    secondHerb(greenhouse, collector, ticks),
  );
}

// The second herb of the Szklarnia, with the oak's privilege (Drugie zioło):
// slower, with a store, a "Zbierz" and a choice of its own; null without it.
function secondHerb({ second, current, herbs }, collector, ticks) {
  if (!second) return null;
  const now = second.current;
  const amount = h('strong', {});
  const collect = h('button', { type: 'button', class: 'button button--world', text: t('Zbierz'), onClick: tapped(() => collectHerbs({ second: true })) });
  if (now) {
    ticks.push((time) => {
      const held = Math.floor(Math.min(now.limit, ((time - now.since) / DAY) * now.perDay) + 1e-9);
      amount.textContent = `${formatNumber(held)} / ${formatNumber(now.capacity)}`;
      collect.disabled = held < 1;
    });
  }
  return h(
    'div',
    { class: 'store second-herb' },
    h('p', { class: 'store-hint', text: t('Drugie zioło rośnie {count} razy wolniej:', { count: second.slower }) }),
    now && h('p', { class: 'store-head' }, herbSprite(now.herb) ?? icon('leaf', { size: 24 }), h('span', { text: t('{name}: {count} na dobę', { name: now.name, count: formatNumber(Math.round(now.perDay * 10) / 10) }) }), amount),
    now && !collector && collect,
    h(
      'div',
      { class: 'fortress-choices' },
      herbs
        .filter((herb) => herb.id !== current.herb)
        .map((herb) =>
          h(
            'button',
            { type: 'button', class: `button button--world fortress-herb${herb.id === now?.herb ? ' fortress-herb--chosen' : ''}`, 'aria-pressed': herb.id === now?.herb, onClick: tapped(() => (herb.id === now?.herb ? null : chooseHerb(herb, now, { second: true }))) },
            herbSprite(herb.id) ?? icon('leaf', { size: 24 }),
            h('span', { text: herb.name }),
          ),
        ),
    ),
  );
}

async function chooseHerb(herb, current, extra = {}) {
  // What has grown of the herb before goes to the bag first.
  const { collected } = await call('POST', '/api/fortress/greenhouse', { herb: herb.id, ...extra });
  playSound('build');
  toast(collected > 0 ? t('Zebrano: {name} +{count}. Teraz rośnie: {herb}.', { name: current.name, count: formatNumber(collected), herb: herb.name }) : t('Teraz rośnie: {herb}.', { herb: herb.name }));
}

async function collectHerbs(extra) {
  const { collected } = await call('POST', '/api/fortress/greenhouse/collect', extra);
  playSound('collect');
  toast(t('Zebrano: {resource} +{amount}.', { resource: collected.name, amount: formatNumber(collected.count) }));
}

// „Zbierz” over the Szklarnia on the camp's board: every herb whose store is
// full (fullBeds).
export async function collectBeds() {
  for (const { second } of fullBeds()) await collectHerbs(second ? { second } : undefined);
}

// The Zbrojownia (421 A): its sets, each with what it keeps, "Załóż",
// "Zapisz" (what the character wears now, under a name) and "Usuń".
export function gearSetsSection(gearSets) {
  return part(
    t('Zestawy ekwipunku'),
    h('p', { class: 'muted', text: t('Zestaw zapamiętuje to, co postać ma na sobie. Rzeczy z zestawów, których nie nosisz, wiszą na stojakach i nie zajmują miejsca w plecaku.') }),
    h(
      'ul',
      { class: 'gear-sets' },
      gearSets.sets.map((set) => gearSetRow(set, gearSets.nameLength)),
    ),
  );
}

function gearSetRow(set, nameLength) {
  const fallback = t('Zestaw {number}', { number: set.index + 1 });
  const title = set.name ?? fallback;
  const saved = set.name !== null;
  const name = h('input', { type: 'text', maxlength: String(nameLength), autocomplete: 'off', value: set.name ?? '', placeholder: fallback, 'aria-label': t('Nazwa zestawu: {name}', { name: title }) });
  return h(
    'li',
    { class: 'gear-set' },
    h('p', { class: 'gear-set-head' }, h('strong', { text: title }), set.worn && h('span', { class: 'chip', text: t('założony') })),
    !saved
      ? h('p', { class: 'muted', text: t('Pusty stojak.') })
      : set.items.length === 0
        ? h('p', { class: 'muted', text: t('Rzeczy z tego zestawu już nie ma.') })
        : h(
            'ul',
            { class: 'item-list' },
            set.items.map((item) => h('li', { class: 'gear-set-item' }, itemSummary(item), !item.worn && h('span', { class: 'chip', text: t('na stojaku') }))),
          ),
    saved && set.items.length > 0 && !set.worn && h('button', { type: 'button', class: 'button button--system', text: t('Załóż'), onClick: tapped(() => wearSet(set, title)) }),
    h(
      'form',
      {
        class: 'gear-set-save',
        onSubmit: (event) => {
          event.preventDefault();
          withButton(event.currentTarget.querySelector('button'), () => saveSet(set, name.value, title));
        },
      },
      name,
      h('button', { type: 'submit', class: 'button button--world', text: t('Zapisz to, co masz na sobie') }),
    ),
    saved && h('button', { type: 'button', class: 'button button--world button--small', text: t('Usuń zestaw'), onClick: tapped(() => clearSet(set, title)) }),
  );
}

async function wearSet(set, title) {
  await call('POST', '/api/fortress/sets/wear', { index: set.index });
  toast(t('Założono zestaw „{name}”.', { name: title }));
}

async function saveSet(set, name, title) {
  if (set.name !== null) {
    const sure = await confirmAction({ title: t('Zapisać zestaw na nowo?'), text: t('Zestaw „{name}” zapamięta to, co postać ma teraz na sobie.', { name: title }), confirmLabel: t('Zapisz') });
    if (!sure) return;
  }
  await call('POST', '/api/fortress/sets', { index: set.index, name });
  playSound('build');
  toast(t('Zestaw zapisany.'));
}

async function clearSet(set, title) {
  const sure = await confirmAction({
    title: t('Usunąć zestaw?'),
    text: t('Rzeczy zestawu „{name}”, których nie trzyma inny zestaw ani postać, zejdą ze stojaka do plecaka.', { name: title }),
    confirmLabel: t('Usuń'),
  });
  if (!sure) return;
  await call('POST', '/api/fortress/sets/clear', { index: set.index });
  toast(t('Zestaw „{name}” usunięty.', { name: title }));
}

// The camp's transformation in the Kamień węgielny's window (419 A, 430 A):
// what it costs and takes and its button once the camp is at the top, the
// build under way or waiting, or the Warownia standing. `back` opens the
// window again with the new state.
export function fortressPart(fortress, back) {
  const title = h('h3', { class: 'fortress-subtitle', text: fortress.name });
  if (fortress.stands) return h('section', { class: 'fortress-transform' }, title, h('p', { text: fortress.texts.done }));
  if (fortress.building) {
    return h('section', { class: 'fortress-transform' }, title, h('p', { text: fortress.texts.building }), h('p', { class: 'store-hint', text: t('Koniec: {time}.', { time: dateTimeFormat.format(new Date(fortress.building.endsAt)) }) }));
  }
  if (fortress.queued) return h('section', { class: 'fortress-transform' }, title, h('p', { class: 'muted', text: t('Przemiana czeka w kolejce budowy.') }));
  return withChest(['resource'], () => transformPart(fortress, title, back));
}

// Its cost, with the Skrzynia Konta's resources among the character's
// (chest-goods.js), its time and the start.
function transformPart(fortress, title, back) {
  const mine = atHand(state.character);
  const have = Object.fromEntries(walletEntries(mine).map((entry) => [entry.id, entry.amount]));
  const lacking = costShortfall(fortress.cost, mine);
  const fromChest = lacking.length === 0 && costUse(fortress.cost);
  return h(
    'section',
    { class: 'fortress-transform' },
    title,
    h('p', { class: 'muted', text: fortress.description }),
    h(
      'ul',
      { class: 'cost-list', 'aria-label': t('Koszt') },
      Object.entries(fortress.cost).map(([resource, amount]) =>
        h(
          'li',
          { class: `cost${(have[resource] ?? 0) < amount ? ' cost--missing' : ''}` },
          resourceArt(resource, 16),
          h('span', { text: walletEntries().find((entry) => entry.id === resource)?.name ?? resource }),
          h('strong', { text: `${formatNumber(have[resource] ?? 0)} / ${formatNumber(amount)}` }),
        ),
      ),
    ),
    fromChest && h('p', { class: 'muted', text: fromChest }),
    h('p', { class: 'building-time' }, icon('hourglass', { size: 16 }), t('Czas przemiany: {time}', { time: formatMinutes(fortress.minutes) })),
    h('button', {
      type: 'button',
      class: 'button button--system',
      disabled: !fortress.ready || lacking.length > 0,
      text: fortress.ready && lacking.length > 0 ? t('Brakuje: {missing}', { missing: lacking.join(', ') }) : fortress.texts.start,
      onClick: tapped(async () => {
        await call('POST', '/api/camp/build', { buildingId: fortress.id });
        playSound('build');
        back();
      }),
    }),
    !fortress.ready && h('p', { class: 'system-hint', text: t('Przemianę zaczniesz, gdy Obóz i wszystkie jego budynki dojdą do najwyższego poziomu.') }),
  );
}
