// The Stajnia in the Osada (327 A; stable.js in the engine): Mirosław the
// koniuszy sells mounts for good, any stage above the character's at once,
// taking its mount in part-payment (mountPrice), and the mount
// shortens the wait of every exploration of the character's own (beginHunt
// in hunts.js). The stage is kept in the character's Osada (`mount` in
// characters.settlement, settlementOf), so it needs no table of its own.
// Each mount bought raises the relation with Mirosław; the Stajnia gives no
// brotherhood's reputation (the author named none). Each standing of that
// relation above the first strengthens the mount (#394, relationShare).
// The last of the mounts is one of three kinds (`kinds`, 29.12.2026), taken
// once and for good: the engine refuses a second (mountBlock), and of two
// taken at the same moment the version of the character lets one through.

import { gendered, isKind, mountBlock, mountOf, mountPrice, mountStage, mountView, opensAt, relationShare } from '../engine/index.js';
import { content } from './content.js';
import { characterView, loadPlayer, requirePlayer, settlementBoard } from './characters.js';
import { ApiError, json, readJson } from './http.js';
import { keptLevel, rowLevels } from './kept.js';
import { withRelation } from './relations.js';
import { requireOpen, settlementOf, settlementView } from './settlement.js';

// The Stajnia for the page: the stage of the character's mount (0 for
// none), the koniuszy's name (`groom`) and what each standing of the
// relation with him adds (`step`), and every mount with its stage, name,
// words, price and level, and above the character's what it costs this
// character (`price`: less its mount, mountPrice). A mount's `shorter` is
// the whole share it would shorten the wait by with this character: its
// own (`own`) and the relation's (`relation`, #394), for the one it has at
// the relation it has, and for one above at the relation the purchase
// raises; one below is the mount's own. A mount that has stayed open to the
// character shows the level it was open from (opensAt in the engine). The
// kinds of the last mount are told the same way, with what each gives besides
// and the koniuszy's words on it, and the words of the choice (`choice`), in
// the form for a woman or a man.
export function stableView(row, stored) {
  const { stable, residents } = content().settlement;
  if (!stable) return null;
  const stage = mountStage(stored, content());
  const points = stored.relations?.[stable.resident] ?? 0;
  const now = relationShare(points, content());
  const after = relationShare(points + stable.relationGain, content());
  const chosen = isKind(stage, content());
  const told = (mount, own) => {
    const sold = own > stage && !(chosen && isKind(own, content()));
    const relation = own === stage ? now : sold ? after : 0;
    return {
      stage: own,
      ...mount,
      level: opensAt(mount, keptLevel(row)),
      shorter: Math.round((mount.shorter + relation) * 10000) / 10000,
      own: mount.shorter,
      relation,
      ...(sold && { price: mountPrice(own, stage, content()) }),
    };
  };
  return {
    stage,
    groom: residents.find((resident) => resident.id === stable.resident)?.name ?? '',
    step: stable.relationShorter ?? 0,
    mounts: stable.mounts.map((mount, index) => told(mount, index + 1)),
    ...(stable.kinds && { kinds: stable.kinds.map((mount, index) => told(mount, stable.mounts.length + index + 1)), choice: { ...stable.choice, opening: gendered(stable.choice.opening, row.appearance) } }),
  };
}

// { stage }: Mirosław sells a mount above the character's, for its price
// less the one the character has (mountPrice), from its level, in place of
// that one; the relation with him grows. Also
// while the character is away: the mount waits for the next exploration,
// as the one going on keeps its end.
export async function buyMount(context) {
  const { session, player } = await requirePlayer(context);
  const { row } = player;
  requireOpen(row, 'stable');
  const body = await readJson(context.request);
  const stored = settlementOf(row);
  const block = mountBlock(body.stage, mountStage(stored, content()), { ...rowLevels(row), gold: row.gold }, content());
  if (block) {
    const status = { invalid_mount: 400, locked: 403 }[block.code] ?? 409;
    throw new ApiError(status, block.code, block.message);
  }
  const mount = mountOf(body.stage, content());
  const price = mountPrice(body.stage, mountStage(stored, content()), content());
  const { resident, relationGain } = content().settlement.stable;
  const next = { ...withRelation(row, stored, { [resident]: relationGain }, context.now), mount: body.stage };
  const db = context.env.DB;
  const result = await db
    .prepare('UPDATE characters SET gold = gold - ?, settlement = ?, version = version + 1 WHERE id = ? AND version = ? AND gold >= ?')
    .bind(price, JSON.stringify(next), row.id, row.version, price)
    .run();
  if (result.meta.changes !== 1) throw new ApiError(409, 'character_changed', 'Postać zmieniła się w międzyczasie. Spróbuj jeszcze raz.');
  const after = await loadPlayer(db, session.userId);
  return json({
    bought: { stage: body.stage, name: mount.name, shorter: mountView(next, content())?.shorter ?? mount.shorter, gold: price },
    settlement: settlementView(after, next, settlementBoard(after.row, next, context.now), context.now),
    character: characterView(after, context.now),
  });
}
