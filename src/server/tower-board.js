// The Wieże as a board (TOWER_BOARD, features.js; DECISIONS.md, "Nowe Wieże:
// przebudowa", 4): the answers of the board's mock-up, which the author
// rates before the new climb is built (src/client/tower-board.js). The
// floors are the fixture's (src/engine/tower-board-fixture.js,
// data/towers.json board): every one with its fixed lineup from the whole
// Bestiariusz, the same for everyone. The character's progress is its
// record of today's towers (towers.js), the highest floor won in each, read
// as if it were the new climb's, and who would climb beside it in the Wieża
// Przymierzy is asked as today (climbersFor), but without today's cap by
// the class level, which the new Wieże do not have (1398 A). Nothing is
// saved, and no fight is fought: the board's "Wejdź" answers on the page
// that it is a mock-up. Off (TOWER_BOARD), every route answers "not
// found".

import { isUnlocked, newTowerFloor, towerTop } from '../engine/index.js';
import { requirePlayer } from './characters.js';
import { content } from './content.js';
import { towerBoardOn } from './features.js';
import { ApiError, json } from './http.js';
import { t } from './i18n.js';
import { climbersFor } from './towers.js';

// The most floors one answer gives: the page asks for those around the part
// of the tower in sight.
const MOST_FLOORS = 60;

function requireBoard() {
  if (!towerBoardOn()) throw new ApiError(404, 'not_found', 'Nie znaleziono.');
}

async function requireClimber(context) {
  requireBoard();
  const found = await requirePlayer(context);
  if (!isUnlocked('towers', found.player.row.level, content())) {
    throw new ApiError(403, 'locked', t('Wieże odblokujesz na poziomie postaci {level}.', { level: content().unlocksById.towers.level }));
  }
  return found;
}

// The highest floor won in each tower, as towers.js keeps it.
function bestOf(row) {
  try {
    return JSON.parse(row.towers ?? '{}').best ?? {};
  } catch {
    return {};
  }
}

// The character's climb of both towers: for each its name, the highest floor
// won, the next one to enter (none once the last floor is won), why it may
// not go in now (no allies or companions for the Wieża Przymierzy; never
// its class level, 1398 A) and who would climb beside it.
export async function getTowerBoard(context) {
  const { player } = await requireClimber(context);
  const best = bestOf(player.row);
  const { floors } = content().towers.board;
  const towers = await Promise.all(
    content().towers.towers.map(async (tower) => {
      const climbers = await climbersFor(context.env.DB, player, tower);
      const won = Math.min(floors, Math.max(0, best[tower.id] ?? 0));
      return {
        id: tower.id,
        name: tower.name,
        best: won,
        next: won >= floors ? null : towerTop(won),
        missing: climbers.short,
        partners: climbers.partners.map((partner) => ({ name: partner.name, level: partner.level })),
        companions: climbers.companions.map((companion) => companion.name),
      };
    }),
  );
  return json({ board: { towers } });
}

// ?from=&to=: the floors from `from` to `to`, each with its level, whether
// it has the elite, how many champions, whether it holds the chest, and its
// creatures with their names in the request's language.
export async function getTowerBoardFloors(context) {
  await requireClimber(context);
  const { searchParams } = new URL(context.request.url);
  const { floors } = content().towers.board;
  const from = Math.max(1, Math.floor(Number(searchParams.get('from')) || 1));
  const to = Math.min(floors, Math.floor(Number(searchParams.get('to')) || from), from + MOST_FLOORS - 1);
  if (to < from) throw new ApiError(404, 'not_found', t('Nie znaleziono.'));
  const { monstersById } = content();
  return json({
    floors: Array.from({ length: to - from + 1 }, (_, index) => {
      const floor = newTowerFloor(from + index, content());
      return { ...floor, creatures: floor.creatures.map((creature) => ({ ...creature, name: monstersById[creature.monsterId]?.name ?? creature.monsterId })) };
    }),
  });
}
