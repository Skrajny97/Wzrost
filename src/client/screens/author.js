// The author's panel (src/server/author.js), opened from the settings of the
// author's account: how many accounts and characters the game has, and every
// account, newest first, with its e-mail, its character, its silence in the
// chat and the chat's moderator role to give or take back. It is read anew
// on every visit and with "Odśwież". The preview of the skills opens with its
// own button, so the accounts show without scrolling (the author: "schowaj
// pod osobnym przyciskiem"): a tap on a skill plays a short fight that shows
// it, in the report's arena.

import { createArena } from '../arena.js';
import { changeFields, createChangeRatings } from './author-changes.js';
import { createFaqEditor } from './author-faq.js';
import { createRanksPart } from './author-ranks.js';
import { createSalesPart } from './author-sales.js';
// [Autorski Wgląd]
import { createInsightPart } from './author-insight.js';
// [/Autorski Wgląd]
import { fill, h, icon } from '../dom.js';
import { dateFormat, dateTimeFormat, formatNumber } from '../format.js';
import { copyText } from '../native-app.js';
import { addressHere } from '../server.js';
import { call, state } from '../state.js';
import { confirmAction, rankMark, systemPanel, toast, withButton } from '../ui.js';

export function mountAuthor(container, { backHash = '#/walka' }) {
  if (!state.user?.author) {
    location.replace(backHash);
    return {};
  }
  let panel = null;
  let error = null;
  let skills = null;
  let skillsOpen = false;
  // "Co nowego?" (595 A): the drafts, a new entry and the published ones,
  // read the first time the part opens.
  let news = null;
  let newsOpen = false;
  // The FAQ's questions, to add and correct (author-faq.js).
  const faq = createFaqEditor(() => {
    if (!gone) render();
  });
  // [Autorski Wgląd]
  // Who has „Autorski Wgląd”, and days of it given (author-insight.js).
  const insight = createInsightPart(() => {
    if (!gone) render();
  });
  // [/Autorski Wgląd]
  // Who has a rank in the chat, to give and take back (author-ranks.js).
  const ranks = createRanksPart(() => {
    if (!gone) render();
  });
  // What was sold, by quarter and month (author-sales.js).
  const sales = createSalesPart(() => {
    if (!gone) render();
  });
  const ratings = createChangeRatings({ read: () => news, write: (answer) => (news = answer), render: () => render() });
  let arena = null;
  // The new players' path (1027): the period shown, in days (0: ever).
  let funnelDays = 7;
  // A player by name (1027): the words, the answer, and its error.
  let words = '';
  let found = null;
  let searchError = null;
  // Gift codes made here (the author, 17.11.2026: „Musisz mi dodac opcję w
  // Panel Autora generowania takich kodów z pozycji gry, które działają od
  // razu”; gift-codes.js): read the first time the part opens. The form
  // stays the same across renders, so what is typed stays after an error.
  let gifts = null;
  let giftsOpen = false;
  let giftForm = null;
  // „Nazwy do zmiany” (22.12.2026; author-names.js): the names that wait,
  // read with the panel, and the guilds found by name or tag, each to order
  // a new name for.
  let names = [];
  let namesOpen = false;
  let guildWords = '';
  let guilds = null;
  let guildError = null;
  // Answers that come after the panel was left are dropped (the code
  // review: a skill's fight played on with sound on the next screen).
  let gone = false;
  // Whether the iPhone app has the Salon Gier's games (src/server/parlour.js).
  let parlour = null;
  const preview = h('div', { class: 'author-skill-preview', 'aria-live': 'polite' });

  async function load() {
    try {
      [panel, { waiting: names }, { open: parlour }] = await Promise.all([call('GET', '/api/author'), call('GET', '/api/author/names'), call('GET', '/api/author/ios-parlour')]);
      error = null;
      // The dot on the settings follows the reports still open.
      state.user.bugReports = panel.counts.bugs;
    } catch (failure) {
      error = failure.message;
    }
    if (!gone) render();
  }

  async function find(text) {
    words = text.trim();
    if (words.length < 2) {
      found = null;
      searchError = 'Wpisz co najmniej 2 znaki.';
    } else {
      try {
        found = await call('GET', `/api/author/search?q=${encodeURIComponent(words)}`);
        searchError = null;
      } catch (failure) {
        found = null;
        searchError = failure.message;
      }
    }
    if (!gone) render();
  }

  async function findGuilds(text) {
    guildWords = text.trim();
    guilds = null;
    guildError = guildWords.length < 2 ? 'Wpisz co najmniej 2 znaki.' : null;
    if (!guildError) {
      try {
        ({ guilds } = await call('GET', `/api/author/guilds?q=${encodeURIComponent(guildWords)}`));
      } catch (failure) {
        guildError = failure.message;
      }
    }
    if (!gone) render();
  }

  // One skill's fight, played at once; the one before stops.
  async function play(skill) {
    const { fight } = await call('GET', `/api/author/skills/${skill.id}`);
    if (gone) return;
    arena?.stop();
    arena = createArena(fight, { autoplay: 'now' });
    fill(preview, h('h3', { class: 'author-skill-title', text: `${skill.name} · ${skill.className}` }), arena.element);
    // Just below the top bar, which stays over the page and would hide the foes.
    const top = document.getElementById('topbar')?.getBoundingClientRect().bottom ?? 0;
    window.scrollTo({ top: window.scrollY + preview.getBoundingClientRect().top - top - 8, behavior: 'smooth' });
  }

  // The skills are read the first time the preview opens.
  async function toggleSkills() {
    if (!skillsOpen && !skills) skills = (await call('GET', '/api/author/skills')).skills;
    skillsOpen = !skillsOpen;
    if (!skillsOpen) {
      arena?.stop();
      arena = null;
      fill(preview);
    }
    render();
  }

  async function toggleGifts() {
    if (!giftsOpen) gifts = await call('GET', '/api/author/gift-codes');
    giftsOpen = !giftsOpen;
    render();
  }

  function giftsToggle() {
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-gifts-toggle',
      'aria-expanded': String(giftsOpen),
      text: giftsOpen ? 'Zwiń kody podarunkowe' : 'Kody podarunkowe',
      onClick: (event) => withButton(event.currentTarget, toggleGifts),
    });
  }

  // A day as the date field writes it, "2026-12-17", in the phone's time.
  const dayValue = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // The new code's form: its text, what it gives, its last day (a month
  // ahead to start with) and, if it is one character's, the name.
  function newGiftForm() {
    const field = (id, label, input, hint) => h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint && h('p', { class: 'field-hint', text: hint }));
    const number = (id) => h('input', { id, type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: '0' });
    const code = h('input', { id: 'gift-code', type: 'text', maxlength: '24', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', placeholder: 'np. ZIMA100' });
    const systemPoints = number('gift-system-points');
    const timePoints = number('gift-time-points');
    const gold = number('gift-gold');
    const until = h('input', { id: 'gift-until', type: 'date', value: dayValue(new Date(Date.now() + 30 * 24 * 3600000)) });
    const name = h('input', { id: 'gift-name', type: 'text', maxlength: '20', autocomplete: 'off', spellcheck: 'false', placeholder: 'puste: dla wszystkich' });
    const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const create = (event) =>
      withButton(event.currentTarget, async () => {
        try {
          gifts = await call('POST', '/api/author/gift-codes', { code: code.value, systemPoints: systemPoints.value, timePoints: timePoints.value, gold: gold.value, until: until.value, name: name.value });
          failure.hidden = true;
          toast(`Kod ${gifts.codes[0].code} działa od teraz.`);
          for (const input of [code, systemPoints, timePoints, gold, name]) input.value = '';
        } catch (error) {
          failure.textContent = error.message;
          failure.hidden = false;
        }
        render();
      });
    return h(
      'div',
      { class: 'author-gift-form' },
      field('gift-code', 'Kod', code, 'Litery i cyfry, bez polskich znaków. Gracz wpisuje go w Ustawieniach.'),
      h('div', { class: 'author-gift-rewards' }, field('gift-system-points', 'Punkty Systemu', systemPoints), field('gift-time-points', 'Punkty Czasu', timePoints), field('gift-gold', 'Złoto', gold)),
      field('gift-until', 'Działa do (włącznie)', until),
      field('gift-name', 'Tylko dla postaci', name, 'Imię postaci. Puste: kod dla wszystkich, raz na konto.'),
      failure,
      h('button', { type: 'button', class: 'button button--system', text: 'Utwórz kod', onClick: create }),
    );
  }

  // A code's last day: its end is the midnight after it.
  const lastDay = (until) => dateFormat.format(new Date(until - 1));
  const usesText = (uses) => `Użyty: ${formatNumber(uses)} ${uses === 1 ? 'raz' : 'razy'}`;

  function giftCard(gift) {
    const end = async () => {
      const sure = await confirmAction({ title: 'Zakończyć kod?', text: `Kod ${gift.code} przestanie działać od razu. To, co już dał, zostaje.`, confirmLabel: 'Zakończ', danger: true });
      if (!sure) return;
      gifts = await call('POST', '/api/author/gift-codes/end', { id: gift.id });
      render();
    };
    return h(
      'li',
      { class: 'card author-gift' },
      h(
        'p',
        { class: 'author-gift-head' },
        h('strong', { class: 'author-gift-code', text: gift.code }),
        h('span', { class: `author-gift-state${gift.open ? ' author-gift-state--open' : ''}`, text: gift.open ? 'działa' : gift.endedAt ? 'zakończony' : 'wygasł' }),
      ),
      h('p', { class: 'author-gift-rewards-text', text: gift.rewards }),
      h('p', { class: 'muted author-gift-meta', text: gift.forName ? `Tylko dla postaci ${gift.forName}` : 'Dla wszystkich, raz na konto' }),
      h('p', { class: 'muted author-gift-meta', text: gift.endedAt ? `Zakończony ${dateTimeFormat.format(new Date(gift.endedAt))}` : `Działa do ${lastDay(gift.until)} włącznie` }),
      h('p', { class: 'author-gift-meta', text: usesText(gift.uses) }),
      gift.open && h('button', { type: 'button', class: 'button button--danger button--small', text: 'Zakończ', onClick: (event) => withButton(event.currentTarget, end) }),
    );
  }

  function giftsPart() {
    if (!giftsOpen || !gifts) return null;
    giftForm ??= newGiftForm();
    return h(
      'section',
      { class: 'card stack author-gifts', 'aria-label': 'Kody podarunkowe' },
      h('h2', { class: 'card-title', text: 'Kody podarunkowe' }),
      h('p', { class: 'muted', text: 'Kod działa od razu po utworzeniu, bez nowej wersji gry. Każde konto użyje go raz.' }),
      giftForm,
      h('h3', { class: 'author-news-head', text: gifts.codes.length > 0 ? `Utworzone w panelu: ${gifts.codes.length}` : 'Utworzone w panelu' }),
      gifts.codes.length === 0 ? h('p', { class: 'muted', text: 'Nie ma jeszcze kodów z panelu.' }) : h('ul', { class: 'author-gift-list' }, gifts.codes.map(giftCard)),
      h(
        'details',
        { class: 'author-news-entry' },
        h('summary', { text: `Kody z plików gry: ${gifts.files.length}` }),
        h(
          'ul',
          { class: 'author-gift-list' },
          gifts.files.map((gift) =>
            h(
              'li',
              { class: 'author-gift author-gift--file' },
              h('p', { class: 'author-gift-head' }, h('strong', { class: 'author-gift-code', text: gift.code }), h('span', { class: `author-gift-state${gift.open ? ' author-gift-state--open' : ''}`, text: gift.open ? 'działa' : 'nie działa' })),
              h('p', { class: 'author-gift-rewards-text', text: gift.rewards }),
              h('p', { class: 'muted author-gift-meta', text: `${gift.personal ? 'Dla jednej postaci' : 'Dla wszystkich'} · do ${lastDay(gift.until)} · ${usesText(gift.uses).toLowerCase()}` }),
            ),
          ),
        ),
      ),
    );
  }

  function namesToggle() {
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-names-toggle',
      'aria-expanded': String(namesOpen),
      text: `${namesOpen ? 'Zwiń nazwy do zmiany' : 'Nazwy do zmiany'}${names.length > 0 ? ` (${formatNumber(names.length)})` : ''}`,
      onClick: () => {
        namesOpen = !namesOpen;
        render();
      },
    });
  }

  // „Każ zmienić nazwę”: the names `kinds` of a character, an account or a
  // guild (`id`) wait for a new one from now, after a short question; what
  // was found is read again, to show them so.
  function orderButton(label, kinds, id, name) {
    const order = async () => {
      const sure = await confirmAction({
        title: 'Kazać zmienić nazwę?',
        text: `„${name}” zniknie z gry od razu, a inni zobaczą neutralną nazwę z numerem. ${kinds.some((kind) => kind === 'guild' || kind === 'tag') ? 'Lider' : 'Gracz'} wybierze nową przy najbliższym wejściu do gry. Do tego czasu cofniesz to w „Nazwy do zmiany”.`,
        confirmLabel: 'Każ zmienić',
        danger: true,
      });
      if (!sure) return;
      ({ waiting: names } = await call('POST', '/api/author/names', { kinds, id }));
      toast('Polecenie zapisane.');
      if (found) await find(words);
      if (guilds) await findGuilds(guildWords);
      if (!gone) render();
    };
    return h('button', { type: 'button', class: 'button button--danger button--small', text: label, onClick: (event) => withButton(event.currentTarget, order) });
  }

  const NAME_KINDS = { character: 'postać', account: 'konto', guild: 'Gildia', tag: 'skrót Gildii' };
  const REASONS = { terror: 'zbrodnicza ideologia albo organizacja', hate: 'obraża ludzi', vulgar: 'wulgaryzm' };

  // The waiting name whose new one is being written (its id), and what was
  // written, kept over the panel's redrawing.
  let giving = null;
  let given = '';

  // „Nadaj nową teraz”: the new name at once, without waiting for the
  // player: the author's own, or one the System draws.
  function giveForm(one) {
    const id = `author-give-${one.id}`;
    const field = h('input', { id, type: 'text', maxlength: { tag: '4', guild: '24' }[one.kind] ?? '20', autocomplete: 'off', enterkeyhint: 'done', placeholder: one.kind === 'account' ? 'Puste: konto bez nazwy' : 'Puste: wylosuje System' });
    field.value = given;
    field.addEventListener('input', () => {
      given = field.value;
    });
    const give = async () => {
      const answer = await call('POST', '/api/author/names/give', { id: one.id, name: field.value });
      names = answer.waiting;
      giving = null;
      given = '';
      toast(answer.name ? `Nowa nazwa: ${answer.name}.` : 'Konto zostaje bez nazwy.');
      if (found) await find(words);
      if (guilds) await findGuilds(guildWords);
      if (!gone) render();
    };
    const form = h(
      'form',
      { class: 'author-search-form', onSubmit: (event) => { event.preventDefault(); withButton(form.querySelector('button'), give); } },
      h('div', { class: 'field author-search-field' }, h('label', { class: 'field-label', for: id, text: one.kind === 'tag' ? 'Nowy skrót' : 'Nowa nazwa' }), field),
      h('button', { type: 'submit', class: 'button button--system', text: 'Nadaj' }),
    );
    return form;
  }

  function nameCard(one) {
    const own = one.source === 'author';
    const back = async () => {
      const sure = await confirmAction({
        title: own ? 'Cofnąć polecenie?' : 'Zostawić tę nazwę?',
        text: `„${one.name}” wróci do gry od razu${own ? '' : ', a filtr już jej nie ruszy'}.`,
        confirmLabel: own ? 'Cofnij' : 'Zostaw',
      });
      if (!sure) return;
      try {
        ({ waiting: names } = await call('POST', '/api/author/names/withdraw', { id: one.id }));
      } catch (failure) {
        ({ waiting: names } = await call('GET', '/api/author/names'));
        toast(failure.message);
      }
      if (found) await find(words);
      if (guilds) await findGuilds(guildWords);
      if (!gone) render();
    };
    return h(
      'li',
      { class: 'card author-account' },
      h('p', { class: 'author-account-head' }, h('strong', { text: one.name }), h('span', { class: 'author-google', text: NAME_KINDS[one.kind] })),
      h('p', { class: 'author-account-character', text: own ? 'Twoje polecenie' : `Filtr${REASONS[one.reason] ? `: ${REASONS[one.reason]}` : ''}` }),
      h('p', { class: 'author-account-date', text: [`czeka od ${dateTimeFormat.format(new Date(one.since))}`, one.kind === 'tag' && `Gildia „${one.guild}”`, one.now ? `teraz: ${one.now}` : 'teraz bez nazwy'].filter(Boolean).join(' · ') }),
      h('p', { class: 'author-account-date', text: `${one.login ? `${one.kind === 'guild' || one.kind === 'tag' ? 'Lider' : 'Login'}: ${one.login}` : 'bez konta'} · ostatnio w grze: ${one.seenAt ? dateTimeFormat.format(new Date(one.seenAt)) : 'brak zapisu'}` }),
      h(
        'div',
        { class: 'author-account-chat' },
        h('button', { type: 'button', class: 'button button--world button--small', text: own ? 'Cofnij' : 'Zostaw nazwę', onClick: (event) => withButton(event.currentTarget, back) }),
        h('button', {
          type: 'button',
          class: 'button button--system button--small',
          text: 'Nadaj nową teraz',
          'aria-expanded': String(giving === one.id),
          onClick: () => {
            giving = giving === one.id ? null : one.id;
            given = '';
            render();
            document.getElementById(`author-give-${giving}`)?.focus();
          },
        }),
      ),
      giving === one.id && giveForm(one),
    );
  }

  function guildCard(guild) {
    const waits = (kind) => guild.waiting.includes(kind);
    return h(
      'li',
      { class: 'card author-account' },
      h('p', { class: 'author-account-head' }, h('strong', { text: `${guild.name} [${guild.tag}]` })),
      h('p', { class: 'author-account-character', text: `Członkowie: ${formatNumber(guild.members)}${guild.leader ? ` · lider: ${guild.leader}` : ''}` }),
      guild.waiting.length > 0 && h('p', { class: 'author-account-date', text: `Czeka na zmianę: ${[waits('guild') && 'nazwa', waits('tag') && 'skrót'].filter(Boolean).join(' i ')}` }),
      h(
        'div',
        { class: 'author-account-chat' },
        !waits('guild') && orderButton('Każ zmienić nazwę', ['guild'], guild.id, guild.name),
        !waits('tag') && orderButton('Każ zmienić skrót', ['tag'], guild.id, guild.tag),
        guild.waiting.length === 0 && orderButton('Każ zmienić oba', ['guild', 'tag'], guild.id, `${guild.name} [${guild.tag}]`),
      ),
    );
  }

  // The names that wait, whoever refused them, and the search of a guild; a
  // character's and an account's name is ordered changed in „Szukaj gracza”.
  function namesPart() {
    if (!namesOpen) return null;
    const field = h('input', { id: 'author-guild', type: 'search', maxlength: '64', autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Nazwa albo skrót Gildii' });
    field.value = guildWords;
    const form = h(
      'form',
      { class: 'author-search-form', onSubmit: (event) => { event.preventDefault(); withButton(form.querySelector('button'), () => findGuilds(field.value)); } },
      h('div', { class: 'field author-search-field' }, h('label', { class: 'field-label', for: 'author-guild', text: 'Szukaj Gildii' }), field),
      h('button', { type: 'submit', class: 'button button--system', text: 'Szukaj' }),
    );
    return h(
      'section',
      { class: 'card stack author-search', 'aria-label': 'Nazwy do zmiany' },
      h('h2', { class: 'card-title', text: 'Nazwy do zmiany' }),
      h('p', { class: 'muted small', text: 'Te nazwy zatrzymał filtr albo Ty. Gracz wybierze nową przy najbliższym wejściu do gry, a po 14 dniach bez niego nazwę nada System. „Nadaj nową teraz” robi to od razu. Nazwę postaci albo konta każesz zmienić w „Szukaj gracza” niżej.' }),
      form,
      guildError && h('p', { class: 'muted', text: guildError }),
      guilds && (guilds.length === 0 ? h('p', { class: 'muted', text: `Nie ma takiej Gildii: „${guildWords}”.` }) : h('ol', { class: 'author-accounts', 'aria-label': 'Znalezione Gildie' }, guilds.map(guildCard))),
      names.length === 0 ? h('p', { class: 'muted', text: 'Żadna nazwa nie czeka na zmianę.' }) : h('ol', { class: 'author-accounts', 'aria-label': 'Czekają na zmianę' }, names.map(nameCard)),
    );
  }

  async function toggleNews() {
    if (!newsOpen) news = await call('GET', '/api/author/news');
    newsOpen = !newsOpen;
    render();
  }

  function newsToggle() {
    const drafts = news?.drafts.length ?? 0;
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-news-toggle',
      'aria-expanded': String(newsOpen),
      text: newsOpen ? 'Zwiń „Co nowego?”' : 'Wpisy „Co nowego?”',
      onClick: (event) => withButton(event.currentTarget, toggleNews),
    }, !newsOpen && drafts > 0 && h('span', { class: 'author-news-count', text: ` (szkice: ${drafts})` }));
  }

  // A title and a text to correct, with the actions under them: "Opublikuj"
  // and "Usuń" for a draft, "Opublikuj" for a new entry, "Zapisz" and "Usuń"
  // for a published one.
  function newsForm(entry, { label, send, remove }) {
    const { limits } = news;
    const title = h('input', { type: 'text', class: 'author-news-title', maxlength: String(limits.title), value: entry.title ?? '', 'aria-label': 'Tytuł' });
    const body = h('textarea', { class: 'author-news-body', rows: '7', maxlength: String(limits.body), 'aria-label': 'Treść' });
    body.value = entry.body ?? '';
    const change = changeFields(news, entry.big ?? null, entry.offer);
    const act = (handler) => (event) =>
      withButton(event.currentTarget, async () => {
        news = await handler();
        render();
      });
    return h(
      'div',
      { class: 'author-news-form' },
      title,
      body,
      change.element,
      h(
        'div',
        { class: 'author-news-actions' },
        h('button', { type: 'button', class: 'button button--system button--small', text: label, onClick: act(() => send({ title: title.value, body: body.value, big: change.read() })) }),
        remove && h('button', { type: 'button', class: 'button button--danger button--small', text: 'Usuń', onClick: act(remove) }),
      ),
    );
  }

  function newsPart() {
    if (!newsOpen || !news) return null;
    const post = (path, body) => call('POST', path, body);
    return h(
      'section',
      { class: 'card stack author-news', 'aria-label': 'Co nowego?' },
      h('h2', { class: 'card-title', text: 'Co nowego?' }),
      h('p', { class: 'muted', text: 'Gracze widzą tylko opublikowane wpisy, pod ikoną zwoju w górnym pasku i pod „Nowości” przy tytule Czatu. Wiersz zaczynający się od „- ” jest punktem listy.' }),
      h('h3', { class: 'author-news-head', text: news.drafts.length > 0 ? `Szkice do zatwierdzenia: ${news.drafts.length}` : 'Szkice do zatwierdzenia' }),
      news.drafts.length === 0
        ? h('p', { class: 'muted', text: 'Wszystkie szkice są opublikowane.' })
        : news.drafts.map((draft) =>
            newsForm(draft, {
              label: 'Opublikuj',
              send: (written) => post('/api/author/news', { draft: draft.id, ...written }),
              remove: async () => {
                const sure = await confirmAction({ title: 'Usunąć szkic?', text: `„${draft.title}” zniknie ze szkiców na zawsze. Gracze go nie zobaczą.`, confirmLabel: 'Usuń', danger: true });
                return sure ? post('/api/author/news/dismiss', { draft: draft.id }) : news;
              },
            }),
          ),
      h('h3', { class: 'author-news-head', text: 'Nowy wpis' }),
      newsForm({}, { label: 'Opublikuj', send: (written) => post('/api/author/news', written) }),
      h('h3', { class: 'author-news-head', text: news.entries.length > 0 ? `Opublikowane: ${news.entries.length}` : 'Opublikowane' }),
      news.entries.length === 0
        ? h('p', { class: 'muted', text: 'Nic jeszcze nie jest opublikowane.' })
        : news.entries.map((entry) =>
            h(
              'details',
              { class: 'author-news-entry' },
              h('summary', { text: `${entry.title} · ${dateTimeFormat.format(new Date(entry.publishedAt))}` }),
              newsForm(entry, {
                label: 'Zapisz poprawkę',
                send: (written) => post('/api/author/news/edit', { id: entry.id, ...written }),
                remove: async () => {
                  const sure = await confirmAction({ title: 'Usunąć wpis?', text: `„${entry.title}” zniknie z gry.${entry.draft ? ' Szkic, z którego powstał, wróci do szkiców, chyba że go usunięto.' : ''}`, confirmLabel: 'Usuń', danger: true });
                  return sure ? post('/api/author/news/delete', { id: entry.id }) : news;
                },
              }),
            ),
          ),
    );
  }

  function skillsToggle() {
    return h('button', {
      type: 'button',
      class: 'button button--world button--small author-skills-toggle',
      'aria-expanded': String(skillsOpen),
      text: skillsOpen ? 'Zwiń podgląd umiejętności' : 'Podgląd umiejętności',
      onClick: (event) => withButton(event.currentTarget, toggleSkills),
    });
  }

  function skillsPreview() {
    if (!skillsOpen || !skills) return null;
    const classes = [...new Set(skills.map((skill) => skill.className))];
    return h(
      'section',
      { class: 'card author-skills', 'aria-label': 'Podgląd umiejętności' },
      h('h2', { class: 'card-title', text: 'Podgląd umiejętności' }),
      h('p', { class: 'muted', text: 'Wybierz umiejętność: krótka walka pokazowa postaci na poziomie 20, z umiejętnością na poziomie 10. Umiejętności ewolucji: postać na poziomie 60, umiejętność na poziomie 20, w drugiej formie 110 i 40, a od trzeciej 210 i 60.' }),
      classes.map((className) =>
        h(
          'div',
          { class: 'author-skill-group' },
          h('h3', { class: 'author-skill-class', text: className }),
          h(
            'div',
            { class: 'author-skill-buttons' },
            skills
              .filter((skill) => skill.className === className)
              .map((skill) =>
                h('button', {
                  type: 'button',
                  class: 'button button--world button--small',
                  text: skill.name,
                  onClick: (event) => withButton(event.currentTarget, () => play(skill)),
                }),
              ),
          ),
        ),
      ),
      preview,
    );
  }

  function render() {
    fill(
      container,
      h(
        'div',
        { class: 'page-heading page-heading--back' },
        h('div', { class: 'page-heading-text' }, h('h1', { class: 'page-title', tabindex: '-1', text: 'Panel autora' }), h('p', { class: 'page-subtitle', text: 'Zgłoszenia błędów, konta i postacie' })),
        h('a', { class: 'button button--system back-button', href: backHash }, icon('back', { size: 20 }), 'Powrót'),
      ),
      // [Serwery]
      // What is one for both servers, and what is of the one the panel is on.
      state.user.servers &&
        h('p', { class: 'muted author-server', text: `To Panel autora na ${state.user.servers.here.at}. Kody, nazwy do zmiany i konta są tylko z tego serwera. Wspólne dla obu są „Co nowego?”, FAQ, rozmowy, głosowania, moderatorzy czatu, zgłoszenia błędów i Salon Gier na iPhonie.` }),
      // [/Serwery]
      error
        ? systemPanel(error)
        : panel === null
          ? h('p', { class: 'muted', text: 'Wczytywanie…' })
          : [
              [newsToggle(), newsPart(), ratings.toggle(), ratings.part(), ranks.toggle(), ranks.part(), faq.toggle(), faq.part(), giftsToggle(), giftsPart()],
              // [Autorski Wgląd]
              [insight.toggle(), insight.part()],
              // [/Autorski Wgląd]
              [sales.toggle(), sales.part()],
              [namesToggle(), namesPart(), skillsToggle(), skillsPreview(), parlourCard(), numbers(), search(), funnel(panel.funnel, panel.servers), mails(panel.emails), bugs(panel.bugs), accounts(panel.accounts)],
            ],
      h('button', {
        type: 'button',
        class: 'button button--world',
        text: 'Odśwież',
        onClick: (event) => withButton(event.currentTarget, load),
      }),
    );
  }

  // The switch of the Salon Gier on the iPhone, should Apple refuse it. A
  // browser and Android have the Salon whole either way.
  function parlourCard() {
    const turn = async () => {
      const sure = await confirmAction(
        parlour
          ? {
              title: 'Schować gry Salonu na iPhonie?',
              text: 'W aplikacji na iPhone’a znikną Loteria, Koło Fortuny, Jednoręki bandyta i partie kart o stawkę. Karty zostaną, z treningiem, pakietami i Areną. W przeglądarce i na Androidzie nic się nie zmieni. Zadziała w pół minuty, a gracze zobaczą to po ponownym otwarciu gry.',
              confirmLabel: 'Schowaj',
              danger: true,
            }
          : {
              title: 'Pokazać gry Salonu na iPhonie?',
              text: 'Zrób to tylko wtedy, gdy Apple zgodziło się na Salon Gier. Włączenie go bez wiedzy Apple może kosztować konto.',
              confirmLabel: 'Pokaż',
              danger: true,
            },
      );
      if (!sure) return;
      ({ open: parlour } = await call('POST', '/api/author/ios-parlour', { open: !parlour }));
      toast(parlour ? 'Salon Gier na iPhonie jest cały.' : 'Gry Salonu na iPhonie są schowane.');
      if (!gone) render();
    };
    return h(
      'section',
      { class: 'card stack author-parlour', 'aria-label': 'Salon Gier na iPhonie' },
      h('h2', { class: 'card-title', text: 'Salon Gier na iPhonie' }),
      h('p', { class: 'muted', text: parlour ? 'Jest cały, tak jak w przeglądarce.' : 'Są tylko karty bez stawek. Loteria, Koło Fortuny i Jednoręki bandyta są schowane.' }),
      h('button', { type: 'button', class: 'button button--system button--small', text: parlour ? 'Schowaj gry na iPhonie' : 'Pokaż gry na iPhonie', onClick: (event) => withButton(event.currentTarget, turn) }),
    );
  }

  function counts(numbers, label = 'Liczby') {
    const tile = (label, value, note) =>
      h('li', { class: 'author-count' }, h('span', { class: 'author-count-label', text: label }), h('strong', { text: formatNumber(value) }), note && h('span', { class: 'author-count-note', text: note }));
    return h(
      'ul',
      { class: 'author-counts', 'aria-label': label },
      tile('Konta', numbers.accounts, `nowe w 24 h: ${formatNumber(numbers.newAccounts)}`),
      tile('Postacie', numbers.characters, `nowe w 24 h: ${formatNumber(numbers.newCharacters)}`),
      numbers.online === undefined ? tile('Z Google', numbers.google) : tile('Gra teraz', numbers.online),
    );
  }

  // Where the one looked for is not, as each server has characters of its own.
  const where = () => {
    // [Serwery]
    if (state.user.servers) return ` na ${state.user.servers.here.at}`;
    // [/Serwery]
    return '';
  };

  // [Serwery]
  const serverName = (id) => `Serwer ${id}`;
  const silent = (id) => h('p', { class: 'muted', text: `${serverName(id)} teraz nie odpowiada. Odśwież za chwilę.` });
  // [/Serwery]
  function numbers() {
    // [Serwery]
    // Of each of the game's servers, with how many play on it now.
    if (panel.servers) {
      return [
        panel.servers.map((one) => [h('h2', { class: 'author-news-head', text: serverName(one.id) }), one.away ? silent(one.id) : counts(one.counts, serverName(one.id))]),
        h('p', { class: 'muted small', text: 'Konto jest jedno na oba serwery. Przy Serwerze 0 liczą się wszystkie konta w grze, a przy Serwerze 1 te, które choć raz na niego weszły.' }),
      ];
    }
    // [/Serwery]
    return counts(panel.counts);
  }

  // A player by name (1027; the author: „opcje wyszukania konkretnego
  // gracza po pseudonimie w grze (jakbym chcial jego maila albo
  // cokolwiek)”): the character's name, the account's name, its login or
  // its e-mail; each account found with its e-mail, when it was last in
  // the game and every character it has.
  function search() {
    const field = h('input', {
      id: 'author-search',
      type: 'search',
      maxlength: '64',
      autocomplete: 'off',
      enterkeyhint: 'search',
      placeholder: 'Imię postaci, nazwa konta, login, e-mail',
    });
    field.value = words;
    const form = h(
      'form',
      { class: 'author-search-form', onSubmit: (event) => { event.preventDefault(); withButton(form.querySelector('button'), () => find(field.value)); } },
      h('div', { class: 'field author-search-field' }, h('label', { class: 'field-label', for: 'author-search', text: 'Szukaj gracza' }), field),
      h('button', { type: 'submit', class: 'button button--system', text: 'Szukaj' }),
    );
    return h(
      'section',
      { class: 'card stack author-search', 'aria-label': 'Szukaj gracza' },
      form,
      searchError && h('p', { class: 'muted', text: searchError }),
      found && (found.accounts.length === 0 ? h('p', { class: 'muted', text: `Nikogo nie znaleziono${where()}: „${words}”.` }) : h('ol', { class: 'author-accounts author-found', 'aria-label': 'Znalezieni gracze' }, found.accounts.map(foundCard))),
      found?.more && h('p', { class: 'muted small', text: 'Pokazano 20 kont, które ostatnio były w grze. Wpisz więcej liter, żeby zawęzić.' }),
    );
  }

  function foundCard(account) {
    const seen = `Ostatnio w grze: ${account.seenAt ? dateTimeFormat.format(new Date(account.seenAt)) : 'brak zapisu'}`;
    return h(
      'li',
      { class: 'card author-account' },
      h(
        'p',
        { class: 'author-account-head' },
        h('strong', { text: account.accountName ?? account.login }),
        rankMark({ role: account.chatModerator ? 'moderator' : null, veteran: account.chatVeteran }),
        account.google && h('span', { class: 'author-google', text: 'Google' }),
      ),
      account.accountName && h('p', { class: 'author-account-date', text: `Login: ${account.login}` }),
      account.refused && h('p', { class: 'author-account-date', text: `Nazwa konta czeka na zmianę: „${account.refused}”` }),
      account.accountName && h('div', { class: 'author-account-chat' }, orderButton('Każ zmienić nazwę konta', ['account'], account.id, account.accountName)),
      h('p', { class: 'author-account-mail', text: account.email ? `${account.email}${account.emailConfirmed ? '' : ' (niepotwierdzony)'}` : 'bez adresu e-mail' }),
      account.characters.length === 0
        ? h('p', { class: 'author-account-character', text: 'bez postaci' })
        : h(
            'ul',
            { class: 'author-found-characters' },
            account.characters.map((one) =>
              h(
                'li',
                { class: 'author-account-character' },
                `${one.name} · ${one.className}, poziom ${one.level}, klasa ${one.classLevel}${one.playing ? ' · gra nią teraz' : ''}${one.refused ? ` · czeka na zmianę: „${one.refused}”` : ''}`,
                !one.refused && h('div', { class: 'author-account-chat' }, orderButton('Każ zmienić nazwę', ['character'], one.id, one.name)),
              ),
            ),
          ),
      h('p', { class: 'author-account-date', text: `${seen} · konto od ${dateTimeFormat.format(new Date(account.createdAt))}` }),
      chatRow(account),
    );
  }

  // The new players' path (1027): of the accounts made in the period, how
  // many made a character, came back from a first expedition (in the middle
  // of the introduction), read the introduction to its end, and were in the
  // game again a day and a week
  // after making the account (of the accounts old enough for it). In a game of
  // two servers (`servers`) how many of them chose a server, and then the same of
  // each server's own, from the day they came there.
  function funnel(list, servers) {
    if (!list?.length) return null;
    const of = (all) => all.find((one) => one.days === funnelDays) ?? all[0];
    const period = of(list);
    const share = (part, whole) => (whole > 0 ? part / whole : 0);
    const step = (label, part, whole, note) =>
      h(
        'li',
        { class: 'author-funnel-step', vars: { '--share': String(share(part, whole)) } },
        h('span', { class: 'author-funnel-label', text: label }),
        h('strong', { class: 'author-funnel-value', text: whole > 0 ? `${formatNumber(part)} · ${Math.round(share(part, whole) * 100)}%` : '–' }),
        note && h('span', { class: 'author-funnel-note', text: note }),
      );
    const steps = (path, first) =>
      h(
        'ol',
        { class: 'author-funnel-steps' },
        step(first, path.accounts, path.accounts),
        step('Utworzyli postać', path.characters, path.accounts),
        step('Wrócili z pierwszej wyprawy', path.trip, path.accounts),
        step('Przeszli całe wprowadzenie', path.intro, path.accounts),
        step('Wrócili po dniu', path.dayBack, path.dayOld, `z ${formatNumber(path.dayOld)} kont starszych niż doba`),
        step('Wrócili po tygodniu', path.weekBack, path.weekOld, `z ${formatNumber(path.weekOld)} kont starszych niż tydzień`),
      );
    let paths = [
      steps(period, 'Założone konta'),
      h('p', { class: 'muted small', text: 'Procent z kont założonych w tym okresie. „Wrócili po dniu” i „po tygodniu”: konto było w grze co najmniej dobę albo tydzień po założeniu.' }),
    ];
    // [Serwery]
    if (servers) {
      const made = servers.find((one) => one.funnel?.[0].made !== undefined)?.funnel;
      paths = [
        made && h('ol', { class: 'author-funnel-steps' }, step('Założone konta', of(made).made, of(made).made), step('Wybrali serwer', of(made).chose, of(made).made)),
        servers.map((one) => [h('h3', { class: 'author-news-head', text: serverName(one.id) }), one.away ? silent(one.id) : steps(of(one.funnel), 'Zaczęli tutaj')]),
        h('p', { class: 'muted small', text: 'Procent z kont, które w tym okresie zaczęły na danym serwerze. Na Serwerze 1 liczą się też starzy gracze, od dnia, w którym tam weszli. „Wrócili po dniu” i „po tygodniu”: konto było na tym serwerze co najmniej dobę albo tydzień po tym, jak na nim zaczęło.' }),
      ];
    }
    // [/Serwery]
    return h(
      'section',
      { class: 'card stack author-funnel', 'aria-label': 'Nowi gracze' },
      h('h2', { class: 'card-title', text: 'Nowi gracze' }),
      h(
        'div',
        { class: 'segmented segmented--three', role: 'group', 'aria-label': 'Konta założone' },
        list.map((one) =>
          h('button', {
            type: 'button',
            class: 'segmented-option',
            'aria-pressed': String(one.days === period.days),
            text: one.days ? `${one.days} dni` : 'Wszystkie',
            onClick: () => {
              funnelDays = one.days;
              render();
            },
          }),
        ),
      ),
      paths,
    );
  }

  // The e-mails of the accounts that sign in with Google in one go,
  // separated by commas, for the list of testers of the Google Play test
  // (the author, 14.11.2026): copied with the tap itself, or shown selected
  // where the phone will not copy.
  function mails(list) {
    if (!list?.length) return null;
    const text = list.join(', ');
    const shown = h('div', { class: 'author-mails-shown' });
    const show = () => {
      const box = h('textarea', { class: 'author-mails-box', rows: '6', readonly: true, 'aria-label': 'Adresy e-mail' });
      box.value = text;
      fill(shown, h('p', { class: 'muted small', text: 'Telefon nie pozwolił skopiować: przytrzymaj tekst i wybierz „Kopiuj”.' }), box);
      box.focus();
      box.select();
    };
    const copy = () => {
      try {
        copyText(text).then(() => toast(`Skopiowano adresy: ${formatNumber(list.length)}.`), show);
      } catch {
        show();
      }
    };
    return h(
      'section',
      { class: 'card stack author-mails', 'aria-label': 'Adresy e-mail' },
      h('button', { type: 'button', class: 'button button--system button--small', text: `Kopiuj adresy z Google (${formatNumber(list.length)})`, onClick: copy }),
      h('p', { class: 'muted small', text: 'Adresy kont, które logują się przez Google, oddzielone przecinkami. Wklej je w Play Console: Test zamknięty → Testerzy → lista e-maili.' }),
      shown,
    );
  }

  const small = (label, onClick, kind = 'world') => h('button', { type: 'button', class: `button button--${kind} button--small`, text: label, onClick });
  const untilText = (until) => (until >= 8.64e15 ? 'na stałe' : `do ${dateTimeFormat.format(new Date(until))}`);
  // A tap that changes an account in the chat, then the panel anew.
  const change = (path, body) => (event) =>
    withButton(event.currentTarget, async () => {
      await call('POST', path, body);
      await load();
    });

  // The account's place in the chat (chat.js): its silence with "Przywróć
  // czat", and the moderator's role to give or take back (the author's own
  // account is the admin).
  function chatRow(account) {
    const own = account.login === state.user?.login;
    return h(
      'div',
      { class: 'author-account-chat' },
      account.chatMutedUntil && h('span', { class: 'author-account-muted', text: `Czat wyciszony ${untilText(account.chatMutedUntil)}` }),
      account.chatMutedUntil && small('Przywróć czat', change('/api/author/chat/unmute', { login: account.login })),
      !own &&
        small(
          account.chatModerator ? 'Odbierz moderację' : 'Mianuj moderatorem',
          change('/api/author/chat/moderator', { login: account.login, moderator: !account.chatModerator }),
          account.chatModerator ? 'danger' : 'world',
        ),
      !own &&
        small(
          account.chatVeteran ? 'Odbierz rangę weterana' : 'Nadaj rangę weterana',
          change('/api/author/chat/veteran', { login: account.login, veteran: !account.chatVeteran }),
          account.chatVeteran ? 'danger' : 'world',
        ),
    );
  }

  // The screenshot sent with a report (screenshot.js): small, as wide as the
  // card after a tap, small again after another. Read only once in sight.
  const shot = (bug) =>
    h(
      'button',
      {
        type: 'button',
        class: 'author-bug-shot',
        'aria-expanded': 'false',
        onClick: (event) => event.currentTarget.setAttribute('aria-expanded', String(event.currentTarget.getAttribute('aria-expanded') !== 'true')),
      },
      h('img', { src: addressHere(`/api/author/bugs/image?id=${bug.id}`), alt: 'Zrzut ekranu od gracza', loading: 'lazy', decoding: 'async' }),
    );

  // The players' bug reports ("Zgłoś błąd", bugs.js): the open ones, newest
  // first, each with who sent it, its screenshot, from which screen and
  // version, and "Załatwione"; the done ones folded below, with "Przywróć".
  function bugs(list) {
    const open = list.filter((bug) => !bug.resolvedAt);
    const done = list.filter((bug) => bug.resolvedAt);
    const card = (bug) =>
      h(
        'li',
        { class: 'card author-bug' },
        h('p', { class: 'author-bug-head' }, h('strong', { text: bug.login ?? 'konto usunięte' }), bug.character && ` · ${bug.character}`),
        h('p', { class: 'author-bug-text', text: bug.text }),
        bug.image && shot(bug),
        h('p', { class: 'author-bug-meta', text: [dateTimeFormat.format(new Date(bug.createdAt)), bug.screen && `ekran ${bug.screen}`, bug.version && `wersja ${bug.version}`].filter(Boolean).join(' · ') }),
        bug.device && h('p', { class: 'author-bug-meta', text: bug.device }),
        // How smoothly the game ran there, then the page's version and the
        // notifications' state (app.js, openBugReport), a line each.
        bug.details?.split('\n').map((line) => h('p', { class: 'author-bug-meta', text: line })),
        small(bug.resolvedAt ? 'Przywróć' : 'Załatwione', change('/api/author/bugs/resolve', { id: bug.id, done: !bug.resolvedAt })),
      );
    return h(
      'section',
      { class: 'stack author-bugs', 'aria-label': 'Zgłoszenia błędów' },
      h('h2', { class: 'card-title', text: open.length > 0 ? `Zgłoszenia błędów: nowe ${open.length}` : 'Zgłoszenia błędów' }),
      open.length === 0 ? h('p', { class: 'muted', text: 'Brak nowych zgłoszeń.' }) : h('ol', { class: 'author-bug-list' }, open.map(card)),
      done.length > 0 && h('details', { class: 'author-bugs-done' }, h('summary', { text: `Załatwione (${done.length})` }), h('ol', { class: 'author-bug-list' }, done.map(card))),
    );
  }

  function accounts(list) {
    if (list.length === 0) return h('p', { class: 'muted', text: 'Nie ma jeszcze kont.' });
    return h(
      'ol',
      { class: 'author-accounts', 'aria-label': 'Konta, od najnowszego' },
      list.map((account) =>
        h(
          'li',
          { class: 'card author-account' },
          h(
            'p',
            { class: 'author-account-head' },
            h('strong', { text: account.login }),
            rankMark({ role: account.chatModerator ? 'moderator' : null, veteran: account.chatVeteran }),
            account.google && h('span', { class: 'author-google', text: 'Google' }),
          ),
          h('p', { class: 'author-account-mail', text: account.email ? `${account.email}${account.emailConfirmed ? '' : ' (niepotwierdzony)'}` : 'bez adresu e-mail' }),
          h(
            'p',
            { class: 'author-account-character' },
            // [Serwery]
            account.there && 'Serwer 0: ',
            // [/Serwery]
            account.character
              ? `${account.character.name} · ${account.character.className}, poziom ${account.character.level}, klasa ${account.character.classLevel}${account.characters > 1 ? ` · postaci na koncie: ${account.characters}` : ''}`
              : account.characters > 0
                ? `postaci na koncie: ${account.characters}, żadna wybrana`
                : 'bez postaci',
          ),
          // [Serwery]
          account.there && h('p', { class: 'author-account-character', text: `Serwer 1: ${account.there.name} · ${account.there.className}, poziom ${account.there.level}, klasa ${account.there.classLevel}` }),
          // [/Serwery]
          h('p', { class: 'author-account-date', text: `Konto od ${dateTimeFormat.format(new Date(account.createdAt))}` }),
          chatRow(account),
        ),
      ),
    );
  }

  render();
  load();
  return {
    unmount() {
      gone = true;
      arena?.stop();
    },
  };
}
