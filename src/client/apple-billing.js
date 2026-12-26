// Punkty Systemu through Apple in the iPhone app (stage 3; src/server/
// app-store.js, screens/shop-points-app.js). Apple's sheet takes the money;
// the server asks Apple about the purchase and gives the points; only then
// is the purchase finished, so one cut short is brought up again by Apple
// at the next start, and nothing paid is ever lost.

import { offersStore, storeFinish, storeUnfinished } from './native-app.js';
import { call } from './state.js';

// The purchases the server did not credit yet, given to it, each once
// (src/server/payments.js, confirmApplePurchase). One round at a time.
// Answers the `points` that came to this character, `failed`, the last
// refusal: that purchase waits for the next time, and `elsewhere` when one was
// of the game's other server, which has given its points there.
let round = null;
export function settleApplePurchases() {
  if (!offersStore()) return Promise.resolve({ points: 0, failed: null, limited: false });
  round ??= settle().finally(() => {
    round = null;
  });
  return round;
}

async function settle() {
  const result = { points: 0, failed: null, limited: false };
  for (const { transaction } of await storeUnfinished()) {
    try {
      const done = await call('POST', '/api/payments/app-store', { transaction });
      // Credited, given back, or one free purchase of a tester too many: the
      // server is done with it either way.
      await storeFinish(transaction);
      if (done.credited) result.points += done.purchase?.points ?? 0;
      if (done.elsewhere) result.elsewhere = true;
      if (done.state === 'limit') result.limited = true;
    } catch (error) {
      result.failed = error;
    }
  }
  return result;
}
