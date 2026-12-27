// Which of the game's servers this page plays on (DECISIONS.md, „Wybór serwera
// i strona dwóch serwerów”; src/server/door.js): "0", the game's own, or
// another by its number, which every request then names (/api/s1/…, api.js).
//
// A tab keeps its own through its reloads, and the device the one played last,
// for a page opened anew, so two tabs may play on two servers. An address may
// name one, as a notice of the phone's and the way back from the payment
// gateway do (#/s1/sklep/punkty): the page is on that one then, and goes on at
// the address without it. While the game is open another server means the page
// loaded anew, as every part of it keeps what it knows of its own.
//
// The iPhone app's copy of the page is on the game's own server alone until it
// has the choice too (the marks, tools/ios-client.mjs): it only takes the
// number off an address.

const KEY = 'insight-server';
export const OWN_SERVER = '0';
const NAMED = /^#\/s(\d)(?=\/)/;

// The tab's store, then the device's. Without them, as in the tests' modules in
// Node, the server is known until the page is closed.
const STORES = ['sessionStorage', 'localStorage'];
function kept() {
  for (const store of STORES) {
    try {
      const found = /^\d$/.exec(globalThis[store].getItem(KEY) ?? '');
      if (found) return found[0];
    } catch {
      // The next one.
    }
  }
  return null;
}
function keep(server) {
  for (const store of STORES) {
    try {
      if (server === null) globalThis[store].removeItem(KEY);
      else globalThis[store].setItem(KEY, server);
    } catch {
      // Known until the page is closed.
    }
  }
}

// The server an address names (its part after "#"), or null.
export const serverIn = (hash) => NAMED.exec(hash)?.[1] ?? null;
const addressNow = () => globalThis.location?.hash ?? '';
const withoutServer = () => history.replaceState(null, '', `${location.pathname}${location.search}${location.hash.replace(NAMED, '#')}`);

const named = serverIn(addressNow());
let here = OWN_SERVER;
// [Serwery]
here = named ?? kept() ?? OWN_SERVER;
// [/Serwery]
if (named !== null) {
  keep(here);
  withoutServer();
}

export const serverHere = () => here;

// The page goes on, on this one: before the game is open, where nothing of it
// is kept yet (app.js).
export function playOn(server) {
  here = server;
  keep(server);
}

// Signed out: the next account's own last server counts.
export function forgetServer() {
  here = OWN_SERVER;
  keep(null);
}

// The game open on another server: the page loads anew there.
export function goToServer(server, hash = '#/walka') {
  history.replaceState(null, '', hash.replace('#/', `#/s${server}/`));
  location.reload();
}

// An address of the server the page is on. What every server answers alike is
// asked of the game's own: the version, and the page's words.
const ALIKE = /^\/api\/(health|strings)$/;
export const addressHere = (path) => (here === OWN_SERVER || ALIKE.test(path) ? path : path.replace(/^\/api\//, `/api/s${here}/`));

// An address with a server while the page is open, as a notice tapped: another
// one's loads the page anew, this one's goes on without it. Before the game's
// own listeners, which know no such address.
globalThis.addEventListener?.('hashchange', (event) => {
  const wanted = serverIn(addressNow());
  if (wanted === null) return;
  // [Serwery]
  if (wanted !== here) {
    event.stopImmediatePropagation();
    location.reload();
    return;
  }
  // [/Serwery]
  withoutServer();
});
