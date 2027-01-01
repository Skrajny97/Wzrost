// The rules behind „Jak to działa?” of the guild's pages (src/client/how.js; DECISIONS.md, „Jak
// to działa? na pergaminie”) as an answer carries them: one with `when` only where that part of
// the guild is on, and each with the numbers of the rules in its words.

import { guildBetOn, guildKeeperOn, guildLeagueOn, siegesOn } from './features.js';

const PARTS = { league: guildLeagueOn, siege: siegesOn, keeper: guildKeeperOn, bet: guildBetOn };

// A {name} without a number of its own stays for the page to fill.
const filled = (text, vars) => text.replace(/\{(\w+)\}/g, (whole, name) => String(vars[name] ?? whole));

export const rulesFor = (rules, vars = {}) =>
  rules.filter(({ when }) => !when || PARTS[when]()).map(({ when: _, ...rule }) => ('part' in rule ? rule : { ...rule, text: filled(rule.text, vars) }));
