// The box a message is written in, as high as its words: the chat's
// (screens/community.js) and the one under a topic (threads.js). One line of
// them stands among its buttons; with more the box takes a row of its own over
// them, as wide as the place allows, so what was written stays in sight (a
// moderator, 29.12.2026: „Czy podczas pisania wiadomości okno mogło by się
// rozwijać? Często jak muszę złapać myśl to się muszę wracać do tego co
// napisałem już”).

/**
 * The box measured anew after a change of its words, as high as they are up to a part
 * of the screen (styles.css), in `row`, where its buttons stand too.
 */
export function fitWords(box, row) {
  row.classList.remove('chat-form-row--tall');
  box.style.height = '';
  if (!box.value || !(box.scrollHeight > box.clientHeight)) return;
  row.classList.add('chat-form-row--tall');
  box.style.height = `${box.scrollHeight + 2}px`;
}

/**
 * A box for words without new lines: Enter, the phone's „Wyślij” too, sends them
 * (`send`), and those pasted in several lines go on in one.
 */
export function enterSends(box, send) {
  box.addEventListener('beforeinput', (event) => {
    if (event.inputType !== 'insertLineBreak') return;
    event.preventDefault();
    send();
  });
  box.addEventListener('input', () => {
    if (!box.value.includes('\n')) return;
    const caret = box.selectionStart;
    box.value = box.value.replaceAll('\n', ' ');
    box.setSelectionRange(caret, caret);
  });
}
