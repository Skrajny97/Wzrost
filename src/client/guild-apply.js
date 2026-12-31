// Applying to a Gildia (src/server/guild-applications.js; the author, 22.12.2026:
// „Zrób też opcję aplikowania do Gildii, bo można tylko kogoś zaprosić póki co”;
// the mock-ups 3243 and 3244 A). Outside a guild (screens/guild.js): one's own
// applications and the guilds that take people. A guild's card, from that list,
// the Ranking's "Gildie" (screens/ranking.js) and a character's card
// (profile.js): who leads it, what it says of itself (descriptions.js), how many
// it has, and "Zgłoś się" with a few words, or why not. For the leader and the deputies, in the Sala Narad: who waits, and
// whom the guild takes. The rows and the numbers are the Targowisko's (.mk-…).

import { crestMark } from './crest.js';
import { described } from './descriptions.js';
import { fill, h, icon } from './dom.js';
import { countOf, formatNumber } from './format.js';
import { byRank } from './guild-may.js';
import { t } from './i18n.js';
import { lastSeen } from './last-seen.js';
import { counter } from './market-sell.js';
import { simpleMode } from './power.js';
import { openProfile } from './profile.js';
import { bust } from './screens/select.js';
import { call, serverNow } from './state.js';
import { closeSheet, confirmAction, guildTag, openSheet, toast, withButton } from './ui.js';

const DAY = 86400000;
const HOUR = 3600000;

// How long till `at`: days while there is one, then hours. A minute less, for the
// clocks of the page and the server, so that seven days are not eight.
function time(at) {
  const left = Math.max(0, at - serverNow() - 60000);
  return left > DAY ? countOf(Math.ceil(left / DAY), 'dzień', 'dni', 'dni') : `${Math.max(1, Math.ceil(left / HOUR))} h`;
}
// How long ago, in the words of the Znajomi.
const AGO = { now: 'teraz', minutes: '{count} min temu', hours: '{count} godz. temu', yesterday: 'wczoraj', days: '{count} dni temu' };
function ago(at) {
  const seen = lastSeen(at, serverNow(), false);
  return t(AGO[seen.unit], { count: formatNumber(seen.count) });
}

const label = (text, more = null) => h('p', { class: 'mk-label' }, h('span', { text }), more !== null && h('span', { text: more }));
const card = (name, ...parts) => h('section', { class: 'card ex-card mk-card', 'aria-label': name }, h('div', { class: 'ex-body' }, parts));
const small = (text, kind, onClick, more = {}) => h('button', { type: 'button', class: `button button--${kind} button--small`, text, onClick, ...more });
// A guild's name with its tag after it.
const titled = (guild) => [`${guild.name} `, guildTag(guild.tag)];
// A line of a list: the guild's crest (crest.js) and two lines of words, all of
// it a button with `onClick`, and what stands at its end.
const row = (guild, words, end, onClick) =>
  h('li', {}, h('div', { class: 'mk-parcel' }, h('button', { type: 'button', class: 'mk-row', onClick }, crestMark(guild.crest, { guild: guild.tag }), h('span', { class: 'mk-row-words' }, h('strong', {}, titled(guild)), h('span', {}, words))), end));

// --- Outside a guild ---------------------------------------------------------

// The card of one's own applications and of the guilds that take people, asked
// for as it comes; `show(answer)` draws the Gildia's page anew. It keeps itself
// through the page's redraws: `draw(applications)`.
export function recruitingCard(show) {
  const body = h('div', { class: 'ex-body' });
  const element = h('section', { class: 'card ex-card mk-card', 'aria-label': t('Gildie, które szukają ludzi') }, body);
  let own = { atOnce: 0, own: [] };
  let list = null;
  let failure = null;
  let asks = 0;
  let gone = false;

  const open = (id) => (event) => withButton(event.currentTarget, () => openGuildCard(id, { after: show }));

  function render() {
    const waiting = own.own.filter((one) => one.until);
    fill(
      body,
      own.own.length > 0 && [
        label(t('Twoje zgłoszenia'), t('{count} z {all}', { count: waiting.length, all: own.atOnce })),
        h(
          'ul',
          { class: 'mk-rows' },
          own.own.map((one) =>
            row(
              one,
              one.until ? t('czeka na odpowiedź, jeszcze {time}', { time: time(one.until) }) : [h('span', { class: 'mk-bad', text: t('nie tym razem') }), ` · ${t('znów możesz za {time}', { time: time(one.again) })}`],
              one.until && small(t('Wycofaj'), 'world', (event) => withButton(event.currentTarget, () => withdraw(one.guildId, show))),
              open(one.guildId),
            ),
          ),
        ),
      ],
      label(t('Szukają ludzi'), list?.guilds.length > 1 ? t('najaktywniejsze najpierw') : null),
      failure
        ? h('p', { class: 'mk-empty', text: failure })
        : !list
          ? h('p', { class: 'mk-empty', text: t('Wczytywanie…') })
          : list.guilds.length === 0
            ? h('p', { class: 'mk-empty', text: t('Żadna gildia nie szuka teraz nikogo na Twoim poziomie.') })
            : [
                h(
                  'ul',
                  { class: 'mk-rows' },
                  list.guilds.map((guild) =>
                    row(
                      guild,
                      `${countOf(guild.size - guild.members, 'wolne miejsce', 'wolne miejsca', 'wolnych miejsc')} · ${guild.from > 1 ? t('od {level}. poz.', { level: guild.from }) : t('każdy poziom')}`,
                      small(t('Zgłoś się'), 'system', open(guild.id), { 'aria-label': t('{name}: zgłoś się', { name: guild.name }) }),
                      open(guild.id),
                    ),
                  ),
                ),
                list.total > list.guilds.length && h('button', { type: 'button', class: 'button button--world', text: t('Pokaż kolejne ({count})', { count: formatNumber(list.total - list.guilds.length) }), onClick: (event) => withButton(event.currentTarget, () => load(list.guilds.length)) }),
              ],
    );
  }

  // The guilds from `offset` on, after those already shown; from 0 all anew.
  async function load(offset = 0) {
    const ask = ++asks;
    try {
      const answer = await call('GET', `/api/guild/recruiting?offset=${offset}`);
      if (gone || ask !== asks) return;
      const before = offset > 0 && list ? list.guilds : [];
      list = { total: answer.total, guilds: [...before, ...answer.guilds.filter((guild) => !before.some((one) => one.id === guild.id))] };
      failure = null;
    } catch (error) {
      if (gone || ask !== asks) return;
      if (list) throw error;
      failure = error.message;
    }
    render();
  }

  return {
    element,
    draw(applications) {
      own = applications ?? own;
      render();
      load();
    },
    unmount() {
      gone = true;
    },
  };
}

async function withdraw(guildId, after) {
  const answer = await call('POST', '/api/guild/withdraw', { guildId });
  toast(answer.text);
  after?.(answer);
}

// --- A guild's card ----------------------------------------------------------

// Why one cannot apply, in place of "Zgłoś się".
function reason({ state, guild, level, until, again, rules }) {
  if (state === 'waiting') return t('Twoje zgłoszenie czeka na odpowiedź, jeszcze {time}.', { time: time(until) });
  if (state === 'refused') return t('Ta gildia odmówiła. Znów możesz się zgłosić za {time}.', { time: time(again) });
  if (state === 'invited') return t('Ta gildia zaprosiła Cię do siebie.');
  if (state === 'member') return t('To Twoja gildia.');
  if (state === 'elsewhere') return t('Żeby się zgłosić, opuść najpierw swoją gildię.');
  if (state === 'closed') return t('Ta gildia nie przyjmuje teraz zgłoszeń. Wejdziesz do niej tylko na zaproszenie.');
  if (state === 'hidden') return t('Ta gildia nie przyjmuje teraz Twoich zgłoszeń.');
  if (state === 'own') return byRank('applyOwn', t('Tę gildię prowadzą tylko Twoje postacie, więc nie ma kto przyjąć zgłoszenia.'));
  if (state === 'asleep') return byRank('applyAsleep', t('Nikt z prowadzących tę gildię nie grał od {days} dni, więc nikt by nie odpowiedział.', { days: rules.quietDays }), { days: rules.quietDays });
  if (state === 'full') return t('Gildia jest pełna. Zajrzyj, gdy zwolni się miejsce.');
  if (state === 'level') return t('Ta gildia przyjmuje od {from}. poziomu postaci. Twój poziom: {level}.', { from: guild.from, level });
  if (state === 'crowded') return t('Ta gildia ma teraz dużo zgłoszeń. Spróbuj za kilka dni.');
  return t('Masz już {count} zgłoszenia. Wycofaj któreś, żeby zgłosić się tutaj.', { count: rules.atOnce });
}

// A guild's card over the page it was opened from. An answer that comes once the
// player has gone elsewhere opens nothing. `after(answer)`: the Gildia's page
// drawn anew, where the card was opened there.
export async function openGuildCard(id, { after = null } = {}) {
  const here = location.hash;
  const view = await call('GET', `/api/guild/card?id=${encodeURIComponent(id)}`);
  if (location.hash !== here) return;
  const { guild, state, rules } = view;
  const act = (path, body) => async () => {
    const answer = await call('POST', path, { guildId: guild.id, ...body });
    closeSheet();
    if (answer.text) toast(answer.text);
    if (location.hash === here) after?.(answer);
  };
  // What stands in the way may have changed since the card was asked for.
  const send = (event, run) =>
    withButton(event.currentTarget, async () => {
      try {
        await run();
      } catch (error) {
        if (error.status === 409 && location.hash === here) await openGuildCard(id, { after }).catch(() => {});
        throw error;
      }
    });
  const input = h('textarea', { id: 'apply-word', class: 'apply-word', rows: '2', maxlength: String(rules.wordLength), placeholder: t('Np. gram codziennie wieczorem') });
  const left = h('span', { text: `0 / ${rules.wordLength}` });
  input.addEventListener('input', () => (left.textContent = `${[...input.value].length} / ${rules.wordLength}`));
  // Its description, a message of the chat, to the moderation (chat.js).
  const { description } = guild;
  const report = async () => {
    const sure = await confirmAction({ title: t('Zgłosić opis gildii?'), text: t('Moderacja przeczyta opis i zdecyduje, czy go zdjąć.'), confirmLabel: t('Zgłoś') });
    if (sure) {
      await call('POST', '/api/chat/report', { messageId: description.id });
      toast(t('Zgłoszone. Dziękujemy.'));
    }
    if (location.hash === here) await openGuildCard(id, { after });
  };
  const taken = !guild.open ? t('na zaproszenie') : guild.from > 1 ? t('od {level}. poz.', { level: guild.from }) : t('każdego');
  openSheet(
    h(
      'div',
      { class: 'item-head apply-head' },
      crestMark(guild.crest, { look: 'big', guild: guild.tag }),
      h('div', {}, h('h2', { class: 'item-title' }, titled(guild)), h('p', { class: 'item-meta', text: [guild.fame > 0 && guild.place && t('{place}. miejsce w Sławie tygodnia', { place: formatNumber(guild.place) }), guild.leader && t('lider: {name}', { name: guild.leader })].filter(Boolean).join(' · ') })),
    ),
    description && described(description, !description.own && h('button', { type: 'button', class: 'quiet-button', text: t('Zgłoś opis'), onClick: (event) => withButton(event.currentTarget, report) })),
    h(
      'div',
      { class: 'mk-worth mk-worth--3' },
      [
        [t('Członkowie'), `${formatNumber(guild.members)} / ${formatNumber(guild.size)}`],
        [t('Sława w tym tygodniu'), formatNumber(guild.fame)],
        [t('Przyjmuje'), taken],
      ].map(([name, value]) => h('div', {}, h('span', { text: name }), h('strong', { text: value }))),
    ),
    state === 'open'
      ? [
          view.word === 'open'
            ? h('div', { class: 'apply-field' }, h('label', { for: 'apply-word', class: 'mk-label' }, h('span', { text: t('Kilka słów od Ciebie (nie musisz)') }), left), input)
            : h('p', { class: 'mk-total', text: view.word === 'muted' ? t('Masz wyciszony czat, więc zgłosisz się bez słów od siebie.') : t('Kilka słów od siebie dopiszesz, gdy zaakceptujesz zasady w Czacie.') }),
          h('div', { class: 'mk-buttons' }, h('button', { type: 'button', class: 'button button--system', 'data-apply': 'send', text: t('Zgłoś się'), onClick: (event) => send(event, act('/api/guild/apply', { word: input.value })) })),
          h('p', { class: 'mk-legend', text: byRank('applyAnswer', t('Odpowie lider albo zastępca. Zgłoszenie czeka {days} dni, a naraz możesz mieć {count}.', { days: rules.days, count: rules.atOnce }), { days: rules.days, count: rules.atOnce }) }),
        ]
      : [
          h('p', { class: 'mk-total', 'data-apply': 'why', text: reason(view) }),
          state === 'waiting' && h('div', { class: 'mk-buttons' }, h('button', { type: 'button', class: 'button button--world', text: t('Wycofaj zgłoszenie'), onClick: (event) => send(event, act('/api/guild/withdraw', {})) })),
          state === 'invited' && h('div', { class: 'mk-buttons' }, h('button', { type: 'button', class: 'button button--system', text: t('Dołącz'), onClick: (event) => send(event, act('/api/guild/accept', {})) })),
        ],
  );
}

// --- Those who take people in ------------------------------------------------

// Who waits for the guild, and whom it takes. `guild` as the Gildia's page has it;
// `act(path, body)` sends and draws the page anew; `reload()` asks for it anew.
export function waitingCard(guild, { act, reload }) {
  const view = guild.applications;
  const full = guild.members.length >= guild.size;
  // Another of them answered first, or the player took it back: the list anew.
  const decide = (event, path, one) =>
    withButton(event.currentTarget, async () => {
      try {
        await act(path, { characterId: one.id });
      } catch (error) {
        if (error.status === 409) await reload().catch(() => {});
        throw error;
      }
    });
  const applicant = (one) =>
    h(
      'li',
      { class: 'apply-one', 'data-applicant': String(one.id) },
      h(
        'button',
        { type: 'button', class: 'mk-row', 'aria-label': t('{name}: zobacz postać', { name: one.name }), onClick: (event) => withButton(event.currentTarget, () => openProfile(one.name)) },
        h('span', { class: 'slot apply-face', 'aria-hidden': 'true' }, bust(one)),
        h(
          'span',
          { class: 'mk-row-words' },
          h('strong', { text: one.name }),
          h('span', { text: [t('poz. {level}', { level: one.level }), t('{className}, poz. klasy {level}', { className: one.className, level: one.classLevel }), simpleMode() && one.power !== undefined && t('Moc {power}', { power: formatNumber(one.power) })].filter(Boolean).join(' · ') }),
          h('span', { text: [one.online ? t('w grze') : one.lastSeen !== null && t('w grze {ago}', { ago: ago(one.lastSeen) }), t('zgłoszenie {ago}', { ago: ago(one.at) })].filter(Boolean).join(' · ') }),
        ),
      ),
      one.word && h('p', { class: 'apply-quote' }, `„${one.word}” `, h('button', { type: 'button', class: 'quiet-button apply-report', text: t('Zgłoś słowa'), onClick: () => wordSheet(one, reload) })),
      one.own && h('p', { class: 'mk-note apply-aside', text: byRank('applyOther', t('To Twoja postać: przyjmie ją ktoś inny z prowadzących gildię.')) }),
      h(
        'div',
        { class: 'apply-actions' },
        small(t('Odrzuć'), 'world', (event) => decide(event, '/api/guild/applications/refuse', one), { 'aria-label': t('{name}: odrzuć', { name: one.name }) }),
        small(t('Przyjmij'), 'system', (event) => decide(event, '/api/guild/applications/accept', one), { disabled: full || one.own, 'aria-label': t('{name}: przyjmij', { name: one.name }) }),
      ),
    );
  return card(
    t('Zgłoszenia do gildii'),
    label(t('Zgłoszenia do gildii'), view.waiting.length > 0 ? formatNumber(view.waiting.length) : null),
    full && view.waiting.length > 0 && h('p', { class: 'mk-note', text: t('Gildia jest pełna. Przyjmiesz kogoś, gdy zwolni się miejsce.') }),
    view.waiting.length === 0 ? h('p', { class: 'mk-empty', text: view.open ? t('Nikt teraz nie czeka.') : t('Gildia nie przyjmuje teraz zgłoszeń.') }) : h('ul', { class: 'mk-rows' }, view.waiting.map(applicant)),
    h(
      'div',
      { class: 'mk-under' },
      h(
        'button',
        { type: 'button', class: 'ex-line mk-line', 'data-apply': 'settings', onClick: () => settingsSheet(view, act) },
        h('span', { class: 'ex-line-name', text: t('Kto może się zgłosić') }),
        h('span', { class: 'ex-line-value', text: !view.open ? t('nikt') : view.from > 1 ? t('od {level}. poziomu', { level: view.from }) : t('każdy') }),
        icon('chevron', { size: 18 }),
      ),
    ),
  );
}

// The words of one who applied, as a message of the chat: reported to the
// moderation, or no more from this player.
function wordSheet(one, reload) {
  const button = (text, kind, run) => h('button', { type: 'button', class: `button button--${kind}`, text, onClick: (event) => withButton(event.currentTarget, run) });
  openSheet(
    h('h2', { class: 'sheet-title', text: one.name }),
    h('p', { class: 'sheet-text', text: `„${one.word}”` }),
    h(
      'div',
      { class: 'mk-buttons' },
      button(t('Zgłoś moderacji'), 'danger', async () => {
        const { text } = await call('POST', '/api/chat/report', { messageId: one.messageId });
        closeSheet();
        toast(text);
      }),
      button(t('Ukryj wiadomości tej postaci'), 'world', async () => {
        await call('POST', '/api/chat/block', { messageId: one.messageId });
        closeSheet();
        toast(t('Wiadomości postaci {name} są ukryte. Pokażesz je znowu w ustawieniach czatu, pod zębatką przy tytule.', { name: one.name }));
        await reload();
      }),
    ),
  );
}

const LEVELS = [1, 50, 100, 150, 200];

function settingsSheet(view, act) {
  let { open, from } = view;
  const body = h('div', { class: 'apply-settings' });
  const draw = () => {
    const level = counter('apply-from', t('Najniższy poziom postaci'), from, view.levelMost, (value) => {
      from = value;
      for (const chip of body.querySelectorAll('[data-level]')) chip.setAttribute('aria-pressed', String(Number(chip.dataset.level) === value));
    });
    fill(
      body,
      h(
        'div',
        { class: 'apply-switch' },
        h('span', { class: 'mk-field-name' }, h('span', { id: 'apply-open', text: t('Przyjmujemy zgłoszenia') }), h('span', { class: 'mk-note', text: open ? t('Gildia stoi na liście „Szukają ludzi”.') : t('Do gildii wejdzie się tylko na zaproszenie.') })),
        h('button', { type: 'button', class: 'toggle', role: 'switch', 'aria-checked': String(open), 'aria-labelledby': 'apply-open', text: open ? t('Włączone') : t('Wyłączone'), onClick: () => { open = !open; draw(); } }),
      ),
      open && h('div', { class: 'mk-count' }, h('span', { class: 'mk-field-name', text: t('Najniższy poziom postaci') }), level.element),
      open &&
        h(
          'div',
          { class: 'market-filters mk-chips mk-chips--center', role: 'group', 'aria-label': t('Najniższy poziom postaci') },
          LEVELS.map((value) => h('button', { type: 'button', class: 'market-filter', 'data-level': String(value), 'aria-pressed': String(value === from), text: value === 1 ? t('Każdy') : formatNumber(value), onClick: () => level.set(value) })),
        ),
    );
    if (open) level.tell();
  };
  draw();
  openSheet(
    h('h2', { class: 'sheet-title', text: t('Kto może się zgłosić') }),
    body,
    h(
      'div',
      { class: 'mk-buttons' },
      h('button', {
        type: 'button',
        class: 'button button--system',
        'data-apply': 'save',
        text: t('Zapisz'),
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            await act('/api/guild/applications/settings', { open, from });
            closeSheet();
          }),
      }),
    ),
    h('p', { class: 'mk-legend', text: byRank('applySettings', t('Ustawiają lider i zastępcy. Pełna gildia znika z listy sama i wraca, gdy zwolni się miejsce.')) }),
  );
}
