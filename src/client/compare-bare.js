// "Bez ulepszeń i kamieni" over the comparisons of an item with the one worn in its place (a
// player, 24.11.2026: „często nie jestem w stanie powiedzieć czy jest sens coś ulepszać, bo nie
// wiem czy statystyki będą lepsze niż to co mam założone”): ticked, they count neither's upgrade,
// stars, gem or zaklęcie żywiołu (bareItem in the engine). One choice for the whole game, kept in
// this browser and since 0.8.122 at first on (the author, 1.01.2027: „najlepiej wszędzie domyślnie
// pokazuj z zaznaczoną tą opcją, że porównuje bez ulepszeń i kamieni”). Over the numbers it is
// bareCompare's (screens/character.js), and in the simplified mode over the card of the Moc
// (bareSwitch in power.js; a player through the author, the same day: „A czasami coś jest lepsze
// tylko trzeba to ulepszyć”), the numbers under "Szczegóły" following it there.

const KEY = 'insight.compareBare';
// The choice of this visit, so that it holds also where the browser keeps nothing.
let chosen = null;

export function compareBare() {
  if (chosen === null) {
    try {
      chosen = localStorage.getItem(KEY) !== 'off';
    } catch {
      chosen = true;
    }
  }
  return chosen;
}

// A bag item with its verdict and its Moc as the choice has them: without upgrades (`bare`,
// characterView on the server) where something was put into it or the one worn in its place, so
// that the arrows on its tile and in the lists say what its card does (the author, 1.01.2027:
// „niby moc przedmiotu do góry a się okazuje ze nie do końca wedlug strzałek”).
export const asCompared = (item) => (compareBare() && item.bare ? { ...item, ...item.bare } : item);

// The verdict of a companion on a bag item, the same way.
export const companionCompared = (item, companionId) => (compareBare() && item.companionBare?.[companionId]) || (item.companionVerdicts?.[companionId] ?? null);

// What a verdict says then: not what wearing the item does now, as it has its upgrades and the worn
// one its own, but which of the two is worth upgrading.
export const BARE_LINES = {
  better: 'Przy takich samych ulepszeniach będzie lepszy od założonego.',
  worse: 'Przy takich samych ulepszeniach będzie gorszy od założonego.',
  mixed: 'Przy takich samych ulepszeniach jedne wartości wzrosną, inne spadną.',
  same: 'Przy takich samych ulepszeniach będzie tak samo dobry jak założony.',
};

// What follows the choice, whichever box it was made with: each told of a change, until it says
// (false) that it is no longer on the page. Only the newest are kept, so that the cards of a long
// visit do not pile up where nobody touches a box.
const MOST = 200;
const followers = new Set();
export function followBare(follower) {
  followers.add(follower);
  if (followers.size > MOST) followers.delete(followers.values().next().value);
}

// What follows it for as long as the game is open: the tiles of the bag's items, wherever they are
// (bagItemTile in screens/character.js); or till it is let go (the function given back): the
// Targowisko while it is on the page (market-screens.js).
const always = new Set();
export function alwaysFollowBare(follower) {
  always.add(follower);
  return () => always.delete(follower);
}

export function setCompareBare(on) {
  chosen = on;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Ticked again at the next visit.
  }
  for (const follower of always) follower(on);
  for (const follower of [...followers]) if (follower(on) === false) followers.delete(follower);
}
