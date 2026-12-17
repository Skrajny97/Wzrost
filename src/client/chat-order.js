// The order of the chat's channels on this device (1039; a player through
// the author, 16.11.2026: „ustawienie kolejności wyboru czatu który ma być
// pierwszy, czy global czy drużyna czy gildia”): their ids, the first one's
// tab opening when the chat opens. A channel not in it keeps the game's
// place after those that are. Kept in localStorage: a private window or
// cleared site data gives the game's order back.
const KEY = 'insight.chatOrder';

export function chatOrder() {
  try {
    const order = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(order) ? order.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function setChatOrder(ids) {
  try {
    if (ids.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Not kept: the game's order stays.
  }
}

// Channels ({ id }) in the player's order.
export function ordered(channels) {
  const order = chatOrder();
  return channels
    .map((channel, index) => ({ channel, rank: order.includes(channel.id) ? order.indexOf(channel.id) : order.length + index }))
    .sort((a, b) => a.rank - b.rank)
    .map(({ channel }) => channel);
}

// The chat's tabs with news waiting in front of all, the one with the
// newest message first, each marked `ahead`, then the others in their own
// order (#433; the author, 17.12.2026: „wyświetla się zawsze zakładka z
// najnowszą wiadomością (pomijając czat ogólny)”). `tabs`: { news, newest,
// keepsPlace } in their order, `newest` the number of the tab's newest
// message (the chat numbers them in one row across its channels), and
// `keepsPlace` for the Globalny's, which stays where it is.
export function newsFirst(tabs) {
  const ahead = tabs.filter((tab) => tab.news && !tab.keepsPlace).sort((a, b) => b.newest - a.newest);
  const front = new Set(ahead);
  return [...ahead.map((tab) => ({ ...tab, ahead: true })), ...tabs.filter((tab) => !front.has(tab)).map((tab) => ({ ...tab, ahead: false }))];
}
