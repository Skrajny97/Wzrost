// The Panel autora's part of the FAQ (src/server/faq.js; the author,
// 22.12.2026: „Powinna tam być opcja łatwego dodawania z pozycji Panelu
// Autora kolejnych pytań i odpowiedzi”), made for a phone: the questions by
// topic, each moved within its topic by its ≡ (reorder.js), and a window for
// a new question or a tapped one, with how the player will see it under the
// fields. The English comes by itself.

import { faqEntry } from './faq.js';
import { fill, h, icon } from '../dom.js';
import { reorderable } from '../reorder.js';
import { call } from '../state.js';
import { closeSheet, confirmAction, openDecision, toast, withButton } from '../ui.js';

export function createFaqEditor(render) {
  let faq = null;
  let open = false;

  const send = async (path, body) => {
    faq = await call('POST', `/api/author/faq${path}`, body);
    render();
  };
  // The topic a new question starts in: the last one written in.
  let lastTopic = null;

  function toggle() {
    return h('button', {
      type: 'button',
      class: 'button button--system button--small author-faq-toggle',
      'aria-expanded': String(open),
      text: open ? 'Zwiń FAQ' : 'FAQ: pytania i odpowiedzi',
      onClick: (event) =>
        withButton(event.currentTarget, async () => {
          if (!open) faq = await call('GET', '/api/author/faq');
          open = !open;
          render();
        }),
    });
  }

  // The window with a question's fields. `entry` has no id for a new one;
  // `typed`: what was typed before a question about deleting it.
  function edit(entry, typed = entry) {
    const { limits } = faq;
    const isNew = !entry.id;
    const field = (id, label, input, hint) => h('div', { class: 'field' }, h('label', { for: id, text: label }), input, hint && h('p', { class: 'field-hint', text: hint }));
    const area = (id, rows, most, value) => {
      const input = h('textarea', { id, class: 'author-news-body', rows: String(rows), maxlength: String(most) });
      input.value = value ?? '';
      return input;
    };
    const pick = (id, options, value) => {
      const input = h('select', { id }, options.map((option) => h('option', { value: option.id, text: option.name })));
      input.value = value ?? '';
      return input;
    };
    const question = area('faq-question', 2, limits.question, typed.question);
    question.classList.add('author-faq-question');
    const answer = area('faq-answer', 7, limits.answer, typed.answer);
    const topic = pick('faq-topic', faq.topics, typed.topic ?? lastTopic ?? faq.topics[0].id);
    const screen = pick('faq-screen', [{ id: '', name: 'Bez przycisku' }, ...faq.screens.map((one) => ({ id: one.id, name: one.label }))], typed.screen);
    const preview = h('div', { class: 'faq-topic author-faq-preview' });
    const failure = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const written = () => ({ question: question.value, answer: answer.value, topic: topic.value, screen: screen.value || null });
    const draw = () => {
      const button = faq.screens.find((one) => one.id === screen.value);
      fill(preview, faqEntry({ id: 0, question: question.value.trim() || 'Pytanie', answer: answer.value.trim() || 'Odpowiedź', screen: button && { label: button.label } }, { open: true }));
    };
    for (const input of [question, answer, topic, screen]) input.addEventListener('input', draw);
    draw();
    const save = (event) =>
      withButton(event.currentTarget, async () => {
        try {
          await send(isNew ? '' : '/edit', { id: entry.id, ...written() });
        } catch (error) {
          failure.textContent = error.message;
          failure.hidden = false;
          return;
        }
        lastTopic = topic.value;
        closeSheet();
        toast(isNew ? 'Pytanie jest już w FAQ.' : 'Zapisano.');
      });
    const remove = async () => {
      const kept = written();
      const sure = await confirmAction({ title: 'Usunąć pytanie?', text: `„${entry.question}” zniknie z FAQ na zawsze. Jeśli chcesz je tylko schować, wybierz „Ukryj”.`, confirmLabel: 'Usuń', danger: true });
      if (!sure) {
        edit(entry, kept);
        return;
      }
      try {
        await send('/delete', { id: entry.id });
        toast('Usunięto pytanie.');
      } catch (error) {
        toast(error.message);
      }
    };
    const hide = (event) =>
      withButton(event.currentTarget, async () => {
        await send('/hide', { id: entry.id, hidden: !entry.hidden });
        closeSheet();
        toast(entry.hidden ? 'Gracze znowu widzą to pytanie.' : 'Pytanie ukryte przed graczami.');
      });
    openDecision(
      h('h2', { class: 'sheet-title', text: isNew ? 'Nowe pytanie' : 'Popraw pytanie' }),
      h(
        'div',
        { class: 'author-faq-form' },
        field('faq-question', 'Pytanie', question),
        field('faq-answer', 'Odpowiedź', answer, 'Nowy wiersz to nowy akapit. Wiersz zaczynający się od „- ” jest punktem listy.'),
        h('div', { class: 'author-faq-picks' }, field('faq-topic', 'Temat', topic), field('faq-screen', 'Przycisk pod odpowiedzią', screen)),
        failure,
        h(
          'div',
          { class: 'sheet-actions author-faq-save' },
          h('button', { type: 'button', class: 'button button--world', text: 'Anuluj', onClick: closeSheet }),
          h('button', { type: 'button', class: 'button button--system', text: isNew ? 'Dodaj' : 'Zapisz', onClick: save }),
        ),
        h('h3', { class: 'author-news-head', text: 'Tak zobaczy to gracz' }),
        preview,
        !isNew &&
          h(
            'div',
            { class: 'sheet-actions' },
            h('button', { type: 'button', class: 'button button--world', text: entry.hidden ? 'Pokaż graczom' : 'Ukryj', onClick: hide }),
            h('button', { type: 'button', class: 'button button--danger', text: 'Usuń', onClick: remove }),
          ),
      ),
    );
  }

  // A question moved by its ≡, or by the arrows on it.
  async function moved(row, next, { keyboard }) {
    const { faq: id } = row.dataset;
    try {
      await send('/move', { id: Number(id), before: next ? Number(next.dataset.faq) : null });
      if (keyboard) document.querySelector(`.author-faq-row[data-faq="${id}"] .author-faq-handle`)?.focus();
    } catch (error) {
      toast(error.message);
      throw error;
    }
  }

  function row(entry, moves) {
    const marks = [entry.hidden && 'ukryte', !entry.english && 'jeszcze bez angielskiego'].filter(Boolean);
    return h(
      'li',
      { class: `author-faq-row${moves ? ' author-faq-row--moves' : ''}${entry.hidden ? ' author-faq-row--hidden' : ''}`, 'data-faq': entry.id },
      moves && h('button', { type: 'button', class: 'craft-handle author-faq-handle', text: '≡', 'aria-label': `Przesuń: ${entry.question}`, 'aria-keyshortcuts': 'ArrowUp ArrowDown' }),
      h(
        'button',
        { type: 'button', class: 'author-faq-open', 'aria-label': `Popraw: ${entry.question}`, onClick: () => edit(entry) },
        h('span', { class: 'author-faq-words' }, h('span', { text: entry.question }), marks.length > 0 && h('span', { class: 'author-faq-marks', text: marks.join(' · ') })),
        icon('chevron', { size: 18 }),
      ),
    );
  }

  function part() {
    if (!open || !faq) return null;
    return h(
      'section',
      { class: 'card stack author-faq', 'aria-label': 'FAQ' },
      h('h2', { class: 'card-title', text: `FAQ: ${faq.entries.length}` }),
      h('p', { class: 'muted', text: 'Stuknij pytanie, żeby je poprawić, ukryć albo usunąć. Przytrzymaj ≡ i przesuń, żeby zmienić kolejność. Zmiany widać w grze od razu, a angielski dorobi się sam.' }),
      h('button', { type: 'button', class: 'button button--system author-faq-add', onClick: () => edit({}) }, icon('plus', { size: 20 }), 'Dodaj pytanie'),
      faq.topics.map((topic) => {
        const entries = faq.entries.filter((entry) => entry.topic === topic.id);
        if (entries.length === 0) return null;
        const moves = entries.length > 1;
        const list = h('ol', { class: 'author-faq-list' }, entries.map((entry) => row(entry, moves)));
        if (moves) reorderable(list, { row: '.author-faq-row--moves', handle: '.author-faq-handle', onDrop: moved });
        return [h('h3', { class: 'author-news-head', text: topic.name }), list];
      }),
    );
  }

  return { toggle, part };
}
