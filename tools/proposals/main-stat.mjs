// The main statistic gives the most (DECISIONS.md, „Główna statystyka ma dawać najwięcej”): the draft's
// numbers (main-stat.json) laid over the game's data, for the tools that weigh it on the live
// characters (tools/stat-worth-census.mjs, tools/draft-effects.mjs). Only the forms: what a point of
// each statistic gives them (`statGives`), their HP (`hp`) and their blow (`weaponDamage`), and how many
// times more HP a level gives after each evolution (`evolutionHp`).
import { readFileSync } from 'node:fs';

export const numbers = JSON.parse(readFileSync(new URL('./main-stat.json', import.meta.url), 'utf8'));

// `data`: { evolutions: { evolutions: [...] }, balance }, as tools/validate-data.mjs reads it.
export function apply(data) {
  data.balance.statRule.evolutionHp = numbers.evolutionHp;
  for (const form of data.evolutions.evolutions) {
    const own = numbers.forms[form.id];
    if (!own) continue;
    delete form.statGives;
    delete form.statDamage;
    Object.assign(form, structuredClone(own));
  }
}

export const VARIANTS = [['szkic: część darów drugiej statystyki w głównej, mniej HP z Witalności, więcej z poziomu', apply]];
