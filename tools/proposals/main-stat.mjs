// The main statistic gives the most (DECISIONS.md, „Główna statystyka ma dawać najwięcej”): the draft's
// numbers (main-stat.json) laid over the game's data, for the tools that weigh it on the live
// characters (tools/stat-worth-census.mjs, tools/draft-effects.mjs). From the 50th level on the weapon
// counts for less and less of a blow (`later`, and each class's own curve of what a point of its main
// statistic gives, `classes`); the forms: what a point of each statistic gives them (`statGives`), their
// HP (`hp`), their blow (`weaponDamage`) and what keeps a companion as strong as it is
// (`companionBlows`, `companionHp`); and how many times more HP a level gives after each evolution
// (`evolutionHp`). `later` and the companions' two need tools/drafts/main-stat-engine.patch.
import { readFileSync } from 'node:fs';

export const numbers = JSON.parse(readFileSync(new URL('./main-stat.json', import.meta.url), 'utf8'));

// `data`: { evolutions: { evolutions: [...] }, classes: [...], balance }, as tools/validate-data.mjs reads it.
export function apply(data) {
  data.balance.statRule.evolutionHp = numbers.evolutionHp;
  data.balance.combat.statDamage.later = numbers.later;
  for (const cls of Array.isArray(data.classes) ? data.classes : data.classes.classes) cls.statDamage = numbers.classes[cls.id];
  for (const form of data.evolutions.evolutions) {
    const own = numbers.forms[form.id];
    if (!own) continue;
    delete form.statGives;
    Object.assign(form, structuredClone(own));
  }
}

export const VARIANTS = [['szkic: od 50. poziomu broń waży w ciosie coraz mniej, część darów drugiej statystyki w głównej, mniej HP z Witalności, więcej z poziomu', apply]];
