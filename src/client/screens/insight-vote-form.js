// The author's hand on a vote of „Autorski Wgląd” (src/server/
// insight-votes.js), made for a phone: the window of a new vote or of one
// corrected, opened from the list of the votes and from a vote
// (insight-talks.js), and under a vote its three buttons. He writes a title, a
// few words or none, picks a picture over it, two to five choices, each with a
// name, a few sentences and up to two pictures or none, and its last day. Pictures of
// his own come from his phone (insight-picture-form.js). The English comes by itself.

import { fill, h, icon } from '../dom.js';
import { call, serverNow } from '../state.js';
import { closeSheet, confirmAction, openDecision, toast, withButton } from '../ui.js';
import { fromPhone, pictureSrc } from '../insight-pictures.js';
import { phoneButton, phonePicker } from './insight-picture-form.js';

const DAY = 24 * 3600000;
// A day as the date field writes it, "2027-01-04", Polish time.
const dayValue = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));
const pictureOf = (art) => h('img', { class: fromPhone(art) ? 'sprite insight-make-own' : 'sprite', loading: 'lazy', src: pictureSrc(art), alt: '' });
const field = (id, label, input, hint) => h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint && h('p', { class: 'field-hint', text: hint }));

// `rules`: votes in data/insight-talks.json, as the server gives them to the
// author; `vote`: the one corrected, or null; `send(written)` keeps it.
export function openVoteForm({ rules, vote = null, send }) {
  const start = vote?.edit ?? { title: '', words: '', choices: Array.from({ length: rules.choices.min }, () => ({ name: '', text: '', art: [] })), voted: false };
  const choices = start.choices.map((choice) => ({ ...choice, art: [...choice.art] }));
  let scene = vote?.scene ?? rules.scenes[0];

  const title = h('input', { type: 'text', id: 'vote-title', autocomplete: 'off', maxlength: String(rules.title.max), value: start.title, placeholder: 'np. Co złowimy w Stawie Midasa?' });
  const words = h('textarea', { id: 'vote-words', class: 'thread-words', rows: '3', maxlength: String(rules.words) });
  words.value = start.words;
  const today = serverNow();
  const until = h('input', { type: 'date', id: 'vote-until', min: dayValue(today), max: dayValue(today + rules.days * DAY), value: dayValue(vote?.open ? vote.endsAt - 1 : today + 7 * DAY) });
  const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });

  // The picture over the vote, and under it the others to pick from.
  const shown = h('span', { class: 'insight-make-scene' });
  const scenes = h('div', { class: 'insight-make-scenes' });
  const drawScenes = () => {
    fill(shown, pictureOf(scene));
    fill(
      scenes,
      rules.scenes.map((one) => h('button', { type: 'button', class: 'insight-make-scene', 'aria-pressed': one === scene, 'aria-label': `Obrazek ${one.split('/').at(-1)}`, onClick: () => ((scene = one), drawScenes()) }, pictureOf(one))),
    );
  };
  drawScenes();

  // One choice. A third picture takes the place of the first.
  function choiceBox(choice, index) {
    const letter = String.fromCharCode(65 + index);
    const name = h('input', { type: 'text', id: `vote-name-${index}`, autocomplete: 'off', maxlength: String(rules.name), value: choice.name, placeholder: 'np. Ryby do Gotowania', onInput: () => (choice.name = name.value) });
    const text = h('textarea', { id: `vote-text-${index}`, class: 'thread-words insight-words--short', rows: '3', maxlength: String(rules.sentence), placeholder: 'np. Nowe potrawy z ryb, w każdej krainie inne.', onInput: () => (choice.text = text.value) });
    text.value = choice.text;
    const picked = h('span', { class: 'insight-make-picked' });
    const pictures = h('div', { class: 'insight-make-pictures' });
    // The author's own from his phone, and besides them the game's.
    const own = () => choice.art.filter(fromPhone);
    const game = () => choice.art.filter((one) => !fromPhone(one));
    const photos = phonePicker({ most: rules.phonePictures, start: own(), changed: (pictures) => (choice.art = [...pictures, ...game()]) });
    const drawPicked = () => fill(picked, game().length > 0 ? game().map(pictureOf) : 'bez obrazka');
    const drawPictures = () =>
      fill(
        pictures,
        rules.pictures.map((one) =>
          h(
            'button',
            {
              type: 'button',
              class: 'insight-make-picture',
              'aria-pressed': choice.art.includes(one),
              'aria-label': `Obrazek ${one.split('/').at(-1)}`,
              onClick: () => {
                choice.art = [...own(), ...(choice.art.includes(one) ? game().filter((other) => other !== one) : [...game(), one].slice(-rules.picturesPerChoice))];
                drawPicked();
                drawPictures();
              },
            },
            pictureOf(one),
          ),
        ),
      );
    drawPicked();
    const drop = () => {
      choices.splice(index, 1);
      drawChoices();
    };
    return h(
      'section',
      { class: 'insight-make-choice', 'aria-label': `Odpowiedź ${letter}` },
      h('div', { class: 'insight-make-head' }, h('b', { text: letter }), !start.voted && choices.length > rules.choices.min && h('button', { type: 'button', class: 'quiet-button', text: 'Usuń', 'aria-label': `Usuń odpowiedź ${letter}`, onClick: drop })),
      field(name.id, 'Nazwa', name),
      field(text.id, 'Opis', text),
      photos.element,
      // The pictures are drawn as they are asked for, there are many of them.
      h('details', { class: 'insight-make-pick', onToggle: (event) => event.currentTarget.open && drawPictures() }, h('summary', {}, h('span', { text: 'Obrazek z gry:' }), picked), pictures, h('p', { class: 'field-hint', text: 'Najwyżej dwa. Drugie stuknięcie zdejmuje obrazek.' })),
    );
  }
  const list = h('div', { class: 'insight-make-choices' });
  const more = h(
    'button',
    {
      type: 'button',
      class: 'button button--world insight-add',
      onClick: () => {
        choices.push({ name: '', text: '', art: [] });
        drawChoices();
        list.lastElementChild?.querySelector('input')?.focus();
      },
    },
    icon('plus', { size: 20 }),
    'Dodaj odpowiedź',
  );
  function drawChoices() {
    fill(list, choices.map(choiceBox));
    more.hidden = start.voted || choices.length >= rules.choices.max;
  }
  drawChoices();

  const save = (event) =>
    withButton(event.currentTarget, async () => {
      try {
        await send({ title: title.value, words: words.value, scene, choices, until: until.value });
      } catch (error) {
        failure.textContent = error.message;
        failure.hidden = false;
        failure.scrollIntoView({ block: 'nearest' });
        return;
      }
      closeSheet();
      toast(vote ? 'Zapisano.' : 'Głosowanie ruszyło.');
    });
  openDecision(
    h('h2', { class: 'sheet-title', text: vote ? 'Popraw głosowanie' : 'Nowe głosowanie' }),
    h(
      'div',
      { class: 'thread-form' },
      field('vote-title', 'Tytuł', title),
      field('vote-words', 'Kilka słów (można bez nich)', words, 'Pokażą się pod obrazkiem.'),
      h('details', { class: 'insight-make-pick' }, h('summary', {}, h('span', { text: 'Obrazek nad głosowaniem:' }), shown), phoneButton({ added: (picture) => ((scene = picture), drawScenes()) }), scenes),
      h('h3', { class: 'author-news-head', text: 'Odpowiedzi do wyboru' }),
      start.voted && h('p', { class: 'field-hint', text: 'Ktoś już zagłosował, więc poprawisz słowa i obrazki, ale nie liczbę odpowiedzi.' }),
      list,
      more,
      field('vote-until', 'Ostatni dzień głosowania', until, vote && !vote.open ? 'To głosowanie już się skończyło. Po zapisaniu ruszy znowu, do tego dnia włącznie.' : 'Trwa do końca tego dnia. Angielski dorobi się sam.'),
      failure,
      h('div', { class: 'sheet-actions' }, h('button', { type: 'button', class: 'button button--world', text: 'Anuluj', onClick: closeSheet }), h('button', { type: 'button', class: 'button button--system', text: vote ? 'Zapisz' : 'Opublikuj', onClick: save })),
    ),
  );
}

// Under a vote, for the author: to correct it, to end it now and to take it
// away. `changed(answer)` shows the vote as it is then, `removed()` leaves it.
export function voteTools({ vote, rules, changed, removed }) {
  const { id } = vote;
  const small = (label, run) => h('button', { type: 'button', class: 'quiet-button', text: label, onClick: (event) => withButton(event.currentTarget, run) });
  const edit = () => openVoteForm({ rules, vote, send: async (written) => changed(await call('POST', '/api/insight/votes/edit', { id, ...written })) });
  const end = async () => {
    if (!(await confirmAction({ title: 'Zakończyć głosowanie?', text: 'Nikt już nie zagłosuje, a wynik zobaczą wszyscy wspierający.', confirmLabel: 'Zakończ' }))) return;
    changed(await call('POST', '/api/insight/votes/end', { id }));
  };
  const remove = async () => {
    if (!(await confirmAction({ title: 'Usunąć głosowanie?', text: `„${vote.edit.title}” zniknie razem ze wszystkimi głosami. Tego nie da się cofnąć.`, confirmLabel: 'Usuń', danger: true }))) return;
    await call('POST', '/api/insight/votes/delete', { id });
    removed();
  };
  return h('div', { class: 'insight-tools' }, h('p', { class: 'muted thread-note', text: vote.open ? 'Wynik widzisz od razu. Inni zobaczą go, gdy zagłosują.' : 'Wynik widzą wszyscy wspierający.' }), h('div', { class: 'insight-tools-row' }, small('Popraw', edit), vote.open && small('Zakończ teraz', end), small('Usuń', remove)));
}
