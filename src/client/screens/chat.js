// The Czat on a screen of its own (782 C, the author 10.11.2026: „783.4
// wariant C ale niech można będzie przesuwać to kółko jak dymek messengera
// albo schować aż do samych ustawień”), opened by the round chat button
// over the game on a phone (../chat-bubble.js): its title with the gear of
// the Ustawienia czatu and the chat's rooms in tabs under it, which stay
// under the top bar while the page scrolls (#356), the messages and the line
// to write in, without the Społeczność's list above
// them (the author: „nawet się nie wyświetla ta nadkarta Społeczności przy
// nim”). The Społeczność has no Czat of its own any more (the author: „Czat
// miał zniknąć z zakładki Społeczność a dalej tam jest”, „tylko z
// zakładki”): with the button hidden, the chat waits for the Ustawienia's
// "Kółko czatu". The bell that mutes the Globalny's light stands by the
// line to write in (community.js, chatBell, 20.11.2026).

import { $, fill, h } from '../dom.js';
import { onChatNews, takeConversation, takeMention } from '../chat-news.js';
import { faqChatButton } from '../faq.js';
import { newsChatButton } from '../news.js';
import { t } from '../i18n.js';
import { isUnlocked } from '../state.js';
import { pageHeading } from '../ui.js';
import { mountChat } from './community.js';
import { lockedScreen } from './locked.js';

export function mountChatScreen(container, context) {
  if (!isUnlocked('community')) return lockedScreen('community', 'Społeczność')(container, context);
  const bar = h('div', { class: 'chat-screen-bar' });
  const body = h('div', { class: 'community-body' });
  const heading = h('div', { class: 'community-heading' }, pageHeading(t('Czat')));
  // The title, with "Ustawienia czatu" (#355), and the rooms' tabs stay under
  // the top bar together, as the Społeczność's list does, so the gear is at
  // hand by the newest messages too (#356, the author, 15.12.2026: „trzeba
  // scrollować na samą górę”, „powinien być w takim przypadku slideowany
  // razem z resztą czatu”).
  const strip = h('div', { class: 'community-picker chat-screen-top' }, heading, bar);
  fill(container, strip, body);

  const topbar = $('.topbar');
  const stick = () => strip.style.setProperty('--community-top', `${topbar?.offsetHeight ?? 0}px`);
  const watcher = topbar && typeof ResizeObserver === 'function' ? new ResizeObserver(stick) : null;
  watcher?.observe(topbar);
  stick();

  const chat = mountChat(body, { bar, person: takeConversation(), mention: takeMention(), id: 'chat-screen' });
  heading.append(...[chat.settingsButton, newsChatButton(), faqChatButton()].filter(Boolean));
  // "Prywatna wiadomość" and "Oznacz" on a character's sheet opened over
  // this screen.
  const stopAsking = onChatNews(() => {
    const person = takeConversation();
    const mention = takeMention();
    if (person) chat.talkTo(person);
    if (mention) chat.mention(mention);
  });
  return {
    unmount() {
      chat.unmount();
      stopAsking();
      watcher?.disconnect();
    },
  };
}
