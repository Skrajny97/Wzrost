// Which of the player's actions bring gold or Punkty Systemu, so that the coins
// of the top bar fly only for what was earned just now (ui-fx.js, showPurse).
// The author, 27.12.2026: „za często wyświetla się animacja wzrostu ilości
// złota posiadanego, bo nawet wyświetliła mi się przy zapisywaniu nowej talii”.
// Gold that had come in the meantime (a sale on the Targowisko, a defence on
// the Arena) was shown as the doing of whatever button was tapped next.

// By the ends of the addresses: a reward or a report claimed, a chest opened,
// things sold, a fight or a room with its prize, a gift, a refund asked for.
const EARNING = new RegExp(
  `/(?:${[
    ...['claim', 'claim-all', 'reward', 'gifts', 'present', 'chest', 'collect', 'streak', 'winter', 'wigilia', 'newyear', 'andrzejki', 'gift-code'],
    ...['sell', 'herbalist', 'tannery', 'deliver', 'trade/confirm', 'gold/take', 'house/guest'],
    ...['orb', 'hunts/quick', 'sweep', 'sweep-all', 'portals/enter', 'towers/enter', 'labyrinth/room', 'trial-hall', 'arena/fight', 'teams/fight'],
    ...['cards/turn', 'cards/quick', 'cards/arena/turn', 'cards/arena/quick', 'cards/duel/turn', 'casino/spin', 'casino/bandit'],
    ...['camp/cancel', 'places/return', 'winter/refund', 'payments/play', 'payments/app-store'],
  ].join('|')})$`,
);
const earning = [EARNING];
// [Bractwa]
// Whatever is done on the Teren Bractw may bring its reward.
earning.push(/\/brotherhoods\/place\//);
// [/Bractwa]
// What such an action brought shows for a moment after its answer.
const WHILE = 900;
let earnedAt = -Infinity;

/** The answer to a request that changed something came (api.js). */
export function noteAnswer(path) {
  const address = path.split('?')[0];
  if (earning.some((one) => one.test(address))) earnedAt = performance.now();
}

/** Whether more gold now is the player's earning of this moment. */
export const earnedNow = () => performance.now() - earnedAt < WHILE;
