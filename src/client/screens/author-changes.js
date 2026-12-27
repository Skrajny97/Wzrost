// The Panel autora's part of the bigger changes (src/server/news.js;
// 3169–3172, 22.12.2026; the author: „dzięki czemu miałbym wgląd w to co
// gracze sądzą”): "Większa zmiana" with its name, picture and question by
// every entry of "Co nowego?", and "Oceny zmian": how many liked each change,
// the new, the middle and the old players apart, the comments with how their
// writers voted, to take down, and the author's answer pinned over them. An
// entry already published that the data offers as a bigger change is marked
// in one tap.

import { changeArt, shareBar, shareUp } from '../change-votes.js';
import { fill, h, icon } from '../dom.js';
import { countOf, dateTimeFormat } from '../format.js';
import { CLASS_ICONS } from '../icons.js';
import { call } from '../state.js';
import { confirmAction, toast, withButton } from '../ui.js';

// The fields under an entry's text. `big`: what the entry has, or null;
// `offer`: what the data offers for it. read(): what to send as `big`. The
// fields are made when "Większa zmiana" is ticked and the pictures when they
// are asked for, as the panel lists every entry ever published.
export function changeFields({ limits, arts }, big, offer = null) {
  const start = big ?? offer ?? {};
  let art = start.art ?? arts[0];
  let name = null;
  let question = null;
  const fields = h('div', { class: 'author-change-fields', hidden: true });
  const show = () => {
    fields.hidden = false;
    if (name) return;
    const line = (value, most, label, placeholder) => h('input', { type: 'text', class: 'author-news-title', maxlength: String(most), value: value ?? '', 'aria-label': label, placeholder });
    name = line(start.name, limits.name, 'Nazwa zmiany', 'Nazwa zmiany, np. Nowe ekrany eksploracji');
    question = line(start.question, limits.question, 'Pytanie w grze', 'Pytanie w grze (może zostać puste)');
    const picked = h('span', {}, changeArt(art, 'change-art--small'));
    const pictures = h('div', { class: 'author-change-arts' });
    const draw = () => {
      fill(picked, changeArt(art, 'change-art--small'));
      fill(pictures, arts.map((one) => h('button', { type: 'button', class: 'author-change-art', 'aria-pressed': one === art, 'aria-label': `Obrazek ${one.split('/').at(-1)}`, onClick: () => ((art = one), draw()) }, changeArt(one, 'change-art--small'))));
    };
    fill(
      fields,
      h('div', { class: 'author-change-name' }, picked, name),
      h('details', { class: 'author-change-pick', onToggle: (event) => event.currentTarget.open && draw() }, h('summary', { text: 'Zmień obrazek' }), pictures),
      question,
      h('p', { class: 'change-note', text: 'To pytanie gracz zobaczy w grze raz, dzień po zmianie. Puste pole: gra nie pyta.' }),
    );
  };
  const on = h('input', { type: 'checkbox', checked: Boolean(big), onChange: () => (on.checked ? show() : (fields.hidden = true)) });
  if (big) show();
  return {
    element: h('div', { class: 'author-change' }, h('label', { class: 'author-change-check' }, on, h('span', {}, h('strong', { text: 'Większa zmiana' }), h('span', { class: 'change-meta', text: 'Gracze mogą ją ocenić i skomentować.' }))), fields),
    read: () => (on.checked ? { name: name.value, art, question: question.value } : null),
  };
}

// "Oceny zmian": `read` gives the panel's news (authorView), `write` keeps a
// newer one and draws the panel anew.
export function createChangeRatings({ read, write, render }) {
  let open = false;
  let unfolded = null;
  let comments = null;
  let filter = 'all';

  const load = async () => write(await call('GET', '/api/author/news'));

  function toggle() {
    const news = read();
    const reported = news?.entries.reduce((sum, { big }) => sum + (big?.reported ?? 0), 0) ?? 0;
    return h(
      'button',
      {
        type: 'button',
        class: 'button button--system button--small author-changes-toggle',
        'aria-expanded': String(open),
        text: open ? 'Zwiń oceny zmian' : 'Oceny zmian',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            if (!open) await load();
            open = !open;
            render();
          }),
      },
      !open && reported > 0 && h('span', { text: ` (zgłoszenia: ${reported})` }),
    );
  }

  async function unfold(id) {
    comments = null;
    filter = 'all';
    unfolded = id;
    if (id !== null && read().talk) comments = (await call('GET', `/api/author/news/comments?id=${id}`)).comments;
    render();
  }

  const moderate = (comment, action, words) => async () => {
    if (action === 'hide' && !(await confirmAction({ title: 'Usunąć komentarz?', text: `„${comment.text}” zniknie u wszystkich.`, confirmLabel: 'Usuń', danger: true }))) return;
    await call('POST', '/api/news/talk/moderate', { messageId: comment.id, action });
    toast(words);
    await load();
    await unfold(unfolded);
  };
  const quiet = (text, run) => h('button', { type: 'button', class: 'quiet-button', text, onClick: (event) => withButton(event.currentTarget, run) });

  const commentItem = (comment) =>
    h(
      'li',
      { class: `chat-message change-comment${comment.reports > 0 ? ' change-comment--reported' : ''}` },
      h(
        'div',
        { class: 'chat-head' },
        icon(CLASS_ICONS[comment.classId] ?? 'person', { size: 14, className: 'chat-class' }),
        h('strong', { class: 'change-comment-name', text: comment.name }),
        h('span', { class: 'chat-level', text: `poz. ${comment.level}` }),
        comment.vote && h('span', { class: `change-said change-said--${comment.vote}`, role: 'img', 'aria-label': comment.vote === 'up' ? 'łapka w górę' : 'łapka w dół' }, icon(comment.vote === 'up' ? 'thumbUp' : 'thumbDown', { size: 16 })),
        h('time', { class: 'chat-time', datetime: new Date(comment.createdAt).toISOString(), text: dateTimeFormat.format(new Date(comment.createdAt)) }),
      ),
      // [Serwery]
      comment.server && h('p', { class: 'change-comment-server', text: `Serwer ${comment.server}` }),
      // [/Serwery]
      h('p', { class: 'chat-text', text: comment.text }),
      comment.reports > 0 && h('p', { class: 'change-note', text: `Zgłoszenia: ${comment.reports}${comment.hidden ? ', ukryty do Twojej decyzji' : ''}.` }),
      h(
        'div',
        { class: 'change-comment-row' },
        comment.reports > 0 && quiet('Zostaw', moderate(comment, 'keep', 'Komentarz zostaje.')),
        quiet('Usuń', moderate(comment, 'hide', 'Komentarz usunięty.')),
        quiet('Wycisz na dobę', moderate(comment, 'muteDay', 'Czat wyciszony na dobę.')),
      ),
    );

  function details(entry) {
    const news = read();
    const [newest, middle] = news.groups;
    const names = [
      ['Nowi', `poz. 1–${newest}`],
      ['Średni', `poz. ${newest + 1}–${middle}`],
      ['Starzy', `od poz. ${middle + 1}`],
    ];
    const answer = h('textarea', { class: 'author-news-body author-change-answer', rows: '2', maxlength: String(news.limits.answer), 'aria-label': 'Twoja odpowiedź', placeholder: 'Twoja odpowiedź, przypięta nad komentarzami…' });
    answer.value = entry.big.answer;
    const pin = (text, words) => async () => {
      write(await call('POST', '/api/author/news/answer', { id: entry.id, text }));
      render();
      toast(words);
    };
    const shown = (comments ?? []).filter((one) => (filter === 'down' ? one.vote === 'down' : filter === 'reported' ? one.reports > 0 : true));
    return h(
      'div',
      { class: 'author-change-body' },
      h(
        'div',
        { class: 'author-change-groups' },
        entry.big.votes.map(([up, down], index) =>
          h(
            'div',
            { class: 'author-change-group' },
            h('span', { class: 'author-change-group-name' }, h('strong', { text: names[index][0] }), h('span', { class: 'change-meta', text: names[index][1] })),
            shareBar(up, down),
            h('span', { class: 'author-change-group-value' }, up + down > 0 ? [h('b', { text: `${shareUp(up, down)}%` }), ` ${up} z ${up + down}`] : 'brak głosów'),
          ),
        ),
      ),
      h(
        'div',
        { class: 'author-change-pin' },
        answer,
        h(
          'div',
          { class: 'author-news-actions' },
          h('button', { type: 'button', class: 'button button--system button--small', text: entry.big.answer ? 'Zapisz odpowiedź' : 'Przypnij odpowiedź', onClick: (event) => withButton(event.currentTarget, () => pin(answer.value, answer.value.trim() ? 'Odpowiedź przypięta.' : 'Odpowiedź zdjęta.')()) }),
          entry.big.answer && h('button', { type: 'button', class: 'button button--world button--small', text: 'Zdejmij', onClick: (event) => withButton(event.currentTarget, pin('', 'Odpowiedź zdjęta.')) }),
        ),
      ),
      news.talk && [
        h(
          'div',
          { class: 'segmented segmented--three news-tabs' },
          [['all', 'Najnowsze'], ['down', 'Na nie'], ['reported', 'Zgłoszone']].map(([id, text]) => h('button', { type: 'button', class: 'segmented-option', 'aria-pressed': id === filter, text, onClick: () => ((filter = id), render()) })),
        ),
        shown.length === 0 ? h('p', { class: 'muted', text: comments === null ? 'Wczytywanie…' : 'Nie ma tu komentarzy.' }) : h('ol', { class: 'chat-list' }, shown.map(commentItem)),
      ],
    );
  }

  function row(entry) {
    const { big } = entry;
    const up = big.votes.reduce((sum, [one]) => sum + one, 0);
    const down = big.votes.reduce((sum, [, one]) => sum + one, 0);
    const share = shareUp(up, down);
    const here = unfolded === entry.id;
    const facts = [countOf(up + down, 'głos', 'głosy', 'głosów'), read().talk && countOf(big.comments, 'komentarz', 'komentarze', 'komentarzy'), big.reported > 0 && `zgłoszone: ${big.reported}`].filter(Boolean).join(' · ');
    return h(
      'section',
      { class: 'author-change-row', 'data-news': entry.id },
      h(
        'button',
        { type: 'button', class: 'author-change-head', 'aria-expanded': String(here), onClick: (event) => withButton(event.currentTarget, () => unfold(here ? null : entry.id)) },
        changeArt(big.art, 'change-art--small'),
        h('span', { class: 'change-words' }, h('strong', { text: big.name }), h('span', { class: 'change-meta', text: facts })),
        h('b', { class: share === null ? '' : share < 70 ? 'change-low' : 'change-high', text: share === null ? '–' : `${share}%` }),
      ),
      shareBar(up, down),
      here && details(entry),
    );
  }

  const offerRow = (entry) =>
    h(
      'div',
      { class: 'author-change-offer', 'data-news': entry.id },
      changeArt(entry.offer.art, 'change-art--small'),
      h('span', { class: 'change-words' }, h('strong', { text: entry.offer.name }), h('span', { class: 'change-meta', text: entry.title })),
      h('button', {
        type: 'button',
        class: 'button button--system button--small',
        text: 'Oznacz',
        onClick: (event) =>
          withButton(event.currentTarget, async () => {
            write(await call('POST', '/api/author/news/big', { id: entry.id }));
            render();
            toast(`„${entry.offer.name}”: gracze mogą już oceniać.`);
          }),
      }),
    );

  function part() {
    const news = read();
    if (!open || !news) return null;
    const rated = news.entries.filter((entry) => entry.big);
    const offered = news.entries.filter((entry) => entry.offer);
    return h(
      'section',
      { class: 'card stack author-changes', 'aria-label': 'Oceny zmian' },
      h('h2', { class: 'card-title', text: 'Oceny zmian' }),
      offered.length > 0 && [
        h('h3', { class: 'author-news-head', text: `Propozycje większych zmian: ${offered.length}` }),
        h('p', { class: 'muted small', text: 'Te wpisy są już opublikowane. „Oznacz” pozwoli graczom je ocenić, a treść wpisu zostanie bez zmian.' }),
        offered.map(offerRow),
      ],
      rated.length === 0 ? h('p', { class: 'muted', text: 'Żaden opublikowany wpis nie jest jeszcze większą zmianą. Zaznaczysz ją przy szkicu albo przy opublikowanym wpisie w „Wpisy „Co nowego?””.' }) : rated.map(row),
    );
  }

  return { toggle, part };
}
