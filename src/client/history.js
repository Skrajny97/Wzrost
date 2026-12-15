// Views below a main view (a region, an inner region, a building of the camp)
// go on the browser history with their depth below it, so "Powrót" and the
// phone's back button lead to the same place. `key` names the main view.

const depth = (key) => history.state?.[key] ?? 0;

// Opens a view one level deeper, from a tapped link.
export function openView(event, hash, key) {
  event.preventDefault();
  pushView(hash, key);
}

// Opens a view one level deeper without a link: the Karty's deck, shown
// once Szczęsny's starter deck is taken (cards.js).
export function pushView(hash, key) {
  history.pushState({ [key]: depth(key) + 1 }, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// Opens views several levels deeper at once, from a tapped link: a place
// of a land straight from the main Walka view („Twoja wyprawa”, 1575), so
// "Powrót" leads to its land, as from a place opened there.
export function openViews(event, hashes, key) {
  event.preventDefault();
  for (const hash of hashes) history.pushState({ [key]: depth(key) + 1 }, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// Goes back `levels` views, or straight to `hash` when the page was opened
// at a deeper address.
export function leaveView(hash, levels, key) {
  if (depth(key) >= levels) history.go(-levels);
  else location.replace(hash);
}

// Shows a view of the same depth in place of the one on the screen, from a
// tapped link: the safer place the Walka screen points to by a threat too
// high (1579), so "Powrót" still leads one level up.
export function swapView(event, hash) {
  event.preventDefault();
  history.replaceState(history.state, '', hash);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
