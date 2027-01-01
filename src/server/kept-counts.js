// What an answer would count anew each time though nothing it hangs on has changed, kept in the
// Worker's own memory for its next answers (DECISIONS.md, „Lżejsze odpowiedzi serwera”): the
// verdicts and the Moc of the bag's items took more than half of the time of an answer with the
// character. Only what the engine counts from its arguments alone, and by all of them: `about` is
// everything the counts hang on, as it is, and the key of each count its own argument. A Worker
// just started counts all of it once; nothing is kept anywhere else, and nobody sees a difference.

// The keys kept at most, in letters, all together: a small part of a Worker's 128 MB. A character
// with fifty items in the bag and three companions takes about 70 000. Those asked for longest ago
// go first.
const MOST = 10_000_000;

/** @type {Map<string, Map<string, any>>} */
const sets = new Map();
let size = 0;

/**
 * The counts kept for `about`: a Map by the key of each.
 * @param {any[]} about
 * @returns {Map<string, any>}
 */
export function keptCounts(about) {
  const key = JSON.stringify(about);
  let counts = sets.get(key);
  // The one asked for now is the last to go.
  if (counts) sets.delete(key);
  else {
    counts = new Map();
    size += key.length;
  }
  sets.set(key, counts);
  for (const [oldest, gone] of sets) {
    if (size <= MOST || oldest === key) break;
    sets.delete(oldest);
    size -= oldest.length;
    for (const one of gone.keys()) size -= one.length;
  }
  return counts;
}

/**
 * Keeps a count by `key` among `counts`, and gives it back.
 * @template T
 * @param {Map<string, any>} counts
 * @param {string} key
 * @param {T} value
 * @returns {T}
 */
export function keep(counts, key, value) {
  if (!counts.has(key)) size += key.length;
  counts.set(key, value);
  return value;
}

/**
 * The count by `key` among `counts`, made once.
 * @template T
 * @param {Map<string, any>} counts
 * @param {string} key
 * @param {() => T} count
 * @returns {T}
 */
export const once = (counts, key, count) => (counts.has(key) ? counts.get(key) : keep(counts, key, count()));

// For the tests: how much is kept, and the memory of a Worker just started.
export const keptSize = () => size;
export function forgetCounts() {
  sets.clear();
  size = 0;
}
