// „Autorski Wgląd” (INSIGHT, features.js; DECISIONS.md, „Autorski Wgląd”; the
// author's 3595–3601 of 26.12.2026): 49,99 zł for 30 days, renewed or not;
// the talks with the author, votes before a new module, 80 Punkty Systemu a
// day and a thing of its own each month. An account has it, whichever way it
// was paid for.
//
// The payments and what a day and a month give are in insight-pass.js, the
// talks in insight-talks.js, the votes in insight-votes.js; all of them ask
// here who may.

import { insightOn } from './features.js';
import { ApiError } from './http.js';

/**
 * Whether the account has it now (`active`: writes and votes), and whether it
 * ever had (`member`: reads; 3601 A).
 */
export async function insightOf(db, userId, now) {
  const row = await db.prepare('SELECT since, paid_until FROM insight_members WHERE user_id = ?').bind(userId).first();
  return { member: Boolean(row), active: Boolean(row && row.paid_until > now), since: row?.since ?? null, until: row?.paid_until ?? null };
}

export function requireInsight() {
  if (!insightOn()) throw new ApiError(404, 'not_found', 'Nie ma takiej strony.');
}

// The renewals of an account that goes (accounts.js), detached from it as its
// purchases are and ended at their gateway by the cron (insight-pass.js). Here,
// and not beside the payments, as those lead to nearly every other module.
export const detachRenewals = (db, userId, now) =>
  db
    .prepare(
      `UPDATE insight_renewals SET user_id = -user_id, stop = 'account', stop_at = COALESCE(stop_at, ?), stopped_at = NULL, look_at = CASE status WHEN 'ended' THEN NULL ELSE ? END WHERE user_id = ?`,
    )
    .bind(now, now, userId);
