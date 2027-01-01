// The rules of „Jak to działa?” in an answer (src/server/guild-how.js) as lines to look through:
// „Nazwa: słowa” of a rule, and a group's heading as it is.
export const linesOf = (rules) => rules.map(({ part, name, text }) => part ?? `${name}: ${text}`);
