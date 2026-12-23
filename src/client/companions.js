// A candidate's card in the Karczma (questions 104–113), where the
// candidates wait for the werbunek, and the camp's Kwatery, where the hired
// companions live (the author: "Po zwerbowaniu postac powinna zniknąć z
// Karczmy i pojawić się w Kwaterach - stamtąd ewentualne Odprawy, więcej
// info o postaci [...] zmiana wyposażenia"): since 1287 B (1.12.2026) the
// Kwatery list each companion on a short card that opens its own page
// (companion-page.js; the author: „karta Towarzyszy będzie musiala być
// osobną stroną jak Labirynt żeby była czytelna”), and the parts of that
// page that the Kwatery had before live here: its gift, its relation and
// talks, its stay in the Kwatery and "Zwolnij". Those sent away
// not long ago wait below the companions, to be called back. `apply` takes
// an action's answer (the Osada after it).

import { companionBust } from './art.js';
import { bulkSheet } from './bulk.js';
import { h, icon } from './dom.js';
import { formatCountdown, formatDecimal, formatNumber } from './format.js';
import { openView } from './history.js';
import { language, t } from './i18n.js';
import { simpleMode } from './power.js';
import { call, serverNow } from './state.js';
import { closeSheet, confirmAction, openSheet, toast, withButton } from './ui.js';

// The address of a hired companion's own page (app.js), and the depth the
// camp's views keep on the browser history (camp.js), so its "Powrót" and
// the phone's back button lead to the Kwatery.
export const companionHash = (id) => `#/towarzysz/${encodeURIComponent(id)}`;
export const CAMP_HISTORY = 'oboz';

// The slot to open at once on a companion's page, with a bag item unfolded
// in it: from a name in „Może założyć:” on the item's card in the bag (a
// player, 2.12.2026: „fajnie by było jakby z mojego plecaka jak klikam Item
// i jest "może założyć .." towarzysz to po kliknięciu od razu odsyła do
// niego bo wchodzenie w namiot i szukanie jest uciążliwe”). The page takes
// it once (companion-page.js), and its "Powrót" leads back to the bag.
let focus = null;
export function openCompanionFor(event, companionId, item) {
  focus = { companionId: String(companionId), slot: item.slot, itemId: item.id };
  closeSheet();
  openView(event, companionHash(companionId), CAMP_HISTORY);
}
export function takeCompanionFocus(companionId) {
  if (focus?.companionId !== String(companionId)) return null;
  const taken = focus;
  focus = null;
  return taken;
}

// The id an item a hired companion wears has in the lists of the Osada's
// services (companionItemId in src/server/settlement.js; gracz (poz. 213),
// 1.12.2026: „możliwość ulepszania zaklinania przedmiotów prosto z
// ekwipunku towarzyszy”): its companion's and its slot's, so the item
// brought from the companion's page is found among the Zaklinaczka's.
export const companionItemId = (companionId, slot) => `c:${companionId}:${slot}`;

// "Odbierz prezent": a companion's gift of the week from its profession
// (question 112 A), into the bag, also while the character is away.
export const giftButton = (companion, apply) =>
  h('button', {
    type: 'button',
    class: 'button button--world button--small',
    text: t('Odbierz prezent'),
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/gift', { companionId: companion.id });
        apply(answer);
        toast(t('Odebrano: {count} × {name}.', { count: answer.gift.count, name: answer.gift.name }));
      }),
  });

// The gift's line: what the week's gift is.
export const giftText = (gift) => t('Prezent tygodnia z profesji: {count} × {name}.', { count: gift.count, name: gift.name });

// The switch of whether the companion goes on the explorations or stays in
// the Kwatery (the author: "[Zostań w kwaterze]"), or null where there is
// none: a reserve waits for a place (its `stay.text` says why).
export function stayButton(companion, apply) {
  const { action } = companion.stay;
  if (!action) return null;
  return h('button', {
    type: 'button',
    class: 'button button--world button--small',
    text: action.label,
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/companion-stay', { companionId: companion.id, stays: action.stays });
        apply(answer);
        toast(answer.text);
      }),
  });
}

// The relation with a hired companion (296 A): its standing, its bonus in
// a fight and the points to the next standing, in one line.
export function bondLine(bond) {
  const parts = [t('Relacja: {standing}', { standing: bond.standing })];
  if (bond.bonus > 0) parts.push(t('w walce +{bonus}% obrażeń i HP', { bonus: formatDecimal(bond.bonus * 100) }));
  // The points grow by fractions of a point (341 A): the rest rounded up.
  if (bond.next) parts.push(t('do stopnia {name}: {points} pkt', { name: bond.next.name, points: formatNumber(Math.ceil(bond.next.points - bond.points)) }));
  return `${parts.join(' · ')}.`;
}

// What it told in talks (295 A), folded, or null before its first piece.
export const talksFold = (bond) =>
  bond.told.length > 0 &&
  h(
    'details',
    { class: 'settlement-companion-talks' },
    h('summary', { text: t('Z rozmów ({count})', { count: bond.told.length }) }),
    h('ul', {}, bond.told.map((piece) => h('li', { text: t('„{line}”', { line: piece }) }))),
  );

// Its wounds heal with the character's rest (the author: "Niech rany
// towarzyszy goją się wraz z ranami postaci"): a sentence for each form
// and case (t()), one English for both forms; null when it is not wounded.
export function woundedText(companion) {
  if (!companion.wounded) return null;
  const female = companion.appearance === 'female';
  const healsIn = companion.healsAt ? { time: formatCountdown(companion.healsAt - serverNow()) } : null;
  return healsIn
    ? female
      ? t('Ranna. Wróci do sił, gdy postać odpocznie do pełna HP (jeszcze {time}).', healsIn)
      : t('Ranny. Wróci do sił, gdy postać odpocznie do pełna HP (jeszcze {time}).', healsIn)
    : female
      ? t('Ranna. Wróci do sił, gdy postać po wyprawie odpocznie do pełna HP.')
      : t('Ranny. Wróci do sił, gdy postać po wyprawie odpocznie do pełna HP.');
}

// Its class's name, its form's once it has evolved (896 A), with the
// class's beside it.
export const classLine = (companion) => (companion.baseClassName ? t('{name} (z klasy: {base})', { name: companion.className, base: companion.baseClassName }) : companion.className);

// The last day one sent away can be called back ("30 grudnia"), its end the
// midnight after it by the game's clock.
const lastDay = (until) => new Intl.DateTimeFormat(language() === 'en' ? 'en-GB' : 'pl-PL', { day: 'numeric', month: 'long', timeZone: 'Europe/Warsaw' }).format(new Date(until - 1));

// "Zwolnij": the companion leaves, giving back what it got from
// the bag; asked first. Until 0.8.63 it was "Odpraw", beside the stay's
// switch and in its look, and a player took it for sending the companion on
// an exploration. So the window says that it is not, and until when the
// companion can be called back with its relation (`until`). Not „na zawsze”
// (the author, 23.12.2026), as it can come back. `done` after it left (its
// page goes back to the Kwatery).
export const dismissButton = (companion, until, apply, done = () => {}) =>
  h('button', {
    type: 'button',
    class: 'button button--world button--small companion-dismiss',
    text: t('Zwolnij'),
    onClick: async (event) => {
      const button = event.currentTarget;
      const female = companion.appearance === 'female';
      const given = companion.wear.some((place) => place.item?.given);
      const { bond } = companion;
      // A sentence for each case and form (t()), one English for both forms.
      const day = { day: lastDay(until) };
      const back =
        bond.points > 0
          ? female
            ? t('Do {day} zawołasz ją z powrotem w Kwaterach i Wasza relacja też wróci. Potem odejdzie na dobre.', day)
            : t('Do {day} zawołasz go z powrotem w Kwaterach i Wasza relacja też wróci. Potem odejdzie na dobre.', day)
          : female
            ? t('Do {day} zawołasz ją z powrotem w Kwaterach. Potem odejdzie na dobre.', day)
            : t('Do {day} zawołasz go z powrotem w Kwaterach. Potem odejdzie na dobre.', day);
      const sure = await confirmAction({
        title: t('Zwolnić: {name}?', { name: companion.name }),
        text: t('{name} odejdzie z Twojej drużyny. To nie jest wysłanie na wyprawę.', { name: companion.name }),
        details: h(
          'div',
          { class: 'companion-dismiss-more' },
          given && h('p', { text: female ? t('Odda Ci wszystko, co od Ciebie dostała.') : t('Odda Ci wszystko, co od Ciebie dostał.') }),
          h('p', { class: 'muted', text: back }),
        ),
        confirmLabel: t('Zwolnij'),
        danger: true,
      });
      if (!sure) return;
      await withButton(button, async () => {
        apply(await call('POST', '/api/settlement/dismiss', { companionId: companion.id }));
        done();
      });
    },
  });

// What a talk brought, under its line: a new piece of the story and the
// relation's points.
const talkGain = (talk) => `${talk.story ? `${t('Nowy kawałek historii.')} ` : ''}${t('Relacja +{points} pkt.', { points: talk.points })}`;

// What a companion said in a talk, with its face, and what it brought.
function talkSheet(companion, talk) {
  const bust = companionBust(companion.classId, companion.appearance, companion.form);
  openSheet(
    h('div', { class: 'settlement-resident-head' }, bust && h('span', { class: 'settlement-resident-bust' }, bust), h('h2', { class: 'sheet-title', text: companion.name })),
    h('p', { class: 'sheet-text settlement-talk', text: t('„{line}”', { line: talk.text }) }),
    h('p', { class: 'muted', text: talkGain(talk) }),
    h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: t('Zamknij'), onClick: closeSheet })),
  );
}

// "Porozmawiaj", once a day with each companion (295 A: "w Kwaterach
// przycisk „Porozmawiaj” raz dziennie").
export const talkButton = (companion, apply) =>
  h('button', {
    type: 'button',
    class: 'button button--world button--small',
    text: t('Porozmawiaj'),
    disabled: companion.bond.talked,
    onClick: (event) =>
      withButton(event.currentTarget, async () => {
        const answer = await call('POST', '/api/settlement/talk', { companionId: companion.id });
        apply(answer);
        talkSheet(companion, answer.talk);
      }),
  });

// „Porozmawiaj ze wszystkimi” (1491 B, the author's choice, 5.12.2026):
// a talk with each companion not talked to today, at once
// (/api/settlement/talk-all), and one sheet with what each said and what
// it brought (bulk.js). `apply` takes the answer.
function talkAllButton(hired, apply) {
  const waiting = hired.filter((companion) => !companion.bond.talked);
  if (waiting.length < 2) return null;
  return h(
    'button',
    {
      type: 'button',
      class: 'button button--world quarters-talk-all',
      'data-guide': 'quarters-talk-all',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          const answer = await call('POST', '/api/settlement/talk-all');
          apply(answer);
          bulkSheet({
            title: t('Rozmowy w Kwaterach'),
            rows: answer.talks.map(({ companionId, talk }) => {
              const companion = hired.find((one) => one.id === companionId);
              return {
                art: companion && companionBust(companion.classId, companion.appearance, companion.form),
                title: companion?.name ?? '',
                text: t('„{line}”', { line: talk.text }),
                sub: talkGain(talk),
              };
            }),
          });
        }),
    },
    icon('chat', { size: 18 }),
    h('span', { text: t('Porozmawiaj ze wszystkimi ({count})', { count: waiting.length }) }),
  );
}

// A hired companion on its short card in the Kwatery (1287 B), the whole
// card the way to its own page: its face, name, class and levels, its blow,
// HP and armour, whether it goes on the explorations, and what waits for
// the player there (a gift, a talk, a wound).
function quartersCard(companion) {
  const bust = companionBust(companion.classId, companion.appearance, companion.form);
  const hash = companionHash(companion.id);
  const { stats } = companion;
  const marks = [
    companion.gift && h('span', { class: 'quarters-mark quarters-mark--ready', text: t('Prezent czeka') }),
    !companion.bond.talked && h('span', { class: 'quarters-mark', text: t('Można porozmawiać') }),
    companion.wounded && h('span', { class: 'quarters-mark quarters-mark--wounded', text: companion.appearance === 'female' ? t('Ranna') : t('Ranny') }),
  ].filter(Boolean);
  return h(
    'a',
    { class: 'card quarters-card', href: hash, 'data-guide': 'quarters-card', onClick: (event) => openView(event, hash, CAMP_HISTORY) },
    bust && h('span', { class: 'quarters-card-bust' }, bust),
    h(
      'span',
      { class: 'quarters-card-text' },
      h('span', { class: 'quarters-card-name', text: companion.name }),
      h('span', { class: 'quarters-card-class', text: t('{className} · poz. {level}', { className: classLine(companion), level: formatNumber(companion.level) }) }),
      h(
        'span',
        { class: 'quarters-card-stats' },
        // In the simplified mode its Moc in place of the numbers (#287).
        simpleMode() && companion.power
          ? t('Moc {power}', { power: formatNumber(companion.power.now) })
          : t('Obrażenia {min}–{max} · HP {hp} · pancerz {armor}', { min: formatNumber(stats.damageMin), max: formatNumber(stats.damageMax), hp: formatNumber(stats.maxHp), armor: formatNumber(stats.armor) }),
      ),
      h('span', { class: 'quarters-card-stay', text: companion.stay.text }),
      marks.length > 0 && h('span', { class: 'quarters-card-marks' }, marks),
    ),
    h('span', { class: 'quarters-card-open', 'aria-hidden': 'true' }, icon('chevron', { size: 20 })),
  );
}

// Those sent away not long ago (`departed`), below the companions: each with
// its face, name, class and the last day to call it back, free, while the
// Kwatery have a bed for it. Null with none.
function departedSection({ departed, hired, places, moreBeds }, apply) {
  if (!departed?.length) return null;
  const full = hired.length >= places;
  return h(
    'section',
    { class: 'stack quarters-departed' },
    h('h2', { class: 'section-title', text: t('Odeszli niedawno') }),
    h('p', { class: 'muted', text: t('Możesz ich zawołać z powrotem za darmo.') }),
    full && h('p', { class: 'region-warning', text: [t('Wszystkie posłania w Kwaterach są zajęte.'), moreBeds && t('Kolejne da rozbudowa Kwater.')].filter(Boolean).join(' ') }),
    h(
      'div',
      { class: 'quarters-cards' },
      departed.map((companion) => {
        const bust = companionBust(companion.classId, companion.appearance, companion.form);
        return h(
          'div',
          { class: 'card quarters-gone' },
          bust && h('span', { class: 'quarters-card-bust' }, bust),
          h(
            'span',
            { class: 'quarters-card-text' },
            h('span', { class: 'quarters-card-name', text: companion.name }),
            h('span', { class: 'quarters-card-class', text: classLine(companion) }),
            h('span', { class: 'quarters-card-stay', text: t('Czeka do {day}.', { day: lastDay(companion.until) }) }),
          ),
          h('button', {
            type: 'button',
            class: 'button button--world button--small',
            text: t('Zawołaj z powrotem'),
            disabled: full,
            onClick: (event) =>
              withButton(event.currentTarget, async () => {
                const answer = await call('POST', '/api/settlement/recall', { companionId: companion.id });
                apply(answer);
                toast(answer.text ?? t('{name} wraca do Kwater i znów chodzi z Tobą na wyprawy.', { name: companion.name }));
              }),
          }),
        );
      }),
    ),
  );
}

// The camp's Kwatery: the companions who live there, each on its short card
// that opens its page, how many beds there are, and those sent away not long
// ago. It loads the Osada for them and redraws itself after each action;
// `holder` keeps it.
export function mountQuarters(holder) {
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
  function render() {
    if (failure) {
      holder.replaceChildren(h('p', { class: 'muted', text: failure.message }));
      return;
    }
    if (!companions) {
      holder.replaceChildren(h('p', { class: 'muted', text: t('Wczytywanie towarzyszy…') }));
      return;
    }
    const { hired, places } = companions;
    const apply = (answer) => {
      companions = answer.settlement.companions;
      if (!gone) render();
    };
    const departed = departedSection(companions, apply);
    holder.replaceChildren(
      h(
        'section',
        { class: 'stack' },
        h('h2', { class: 'section-title', text: t('Towarzysze: {count} z {all}', { count: hired.length, all: places }) }),
        hired.length === 0
          ? h(
              'p',
              { class: 'muted' },
              t('Nikt tu jeszcze nie mieszka. Towarzyszy zwerbujesz w '),
              h('a', { href: '#/osada/tavern/companions', text: t('Karczmie') }),
              t(' w Osadzie.'),
            )
          : [
              h('p', { class: 'muted', text: t('Stuknij towarzysza, żeby zobaczyć jego statystyki, ekwipunek i umiejętności.') }),
              talkAllButton(hired, apply),
              h('div', { class: 'quarters-cards' }, hired.map(quartersCard)),
            ],
      ),
      ...(departed ? [departed] : []),
    );
  }
  render();
  load();
  return {
    refresh: () => {
      if (!gone) render();
    },
    unmount() {
      gone = true;
    },
  };
}
