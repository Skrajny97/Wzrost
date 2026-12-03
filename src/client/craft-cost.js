// What one common item of a pattern of the Warsztat takes at an item level,
// as the server counts it (src/engine/workshop.js: slotParts, craftParts,
// craftCost; test/workshop.test.js holds the two together): the parts of
// its slot (`slotParts`), all of them from fullCostLevel on and below it
// their share, rounded up and at least one, and one part more every
// partsLevelStep levels; each resource `perPart` of the slot. For the
// items' level chosen in the Warsztat (the author, 3.12.2026).

/**
 * @param {{ slotParts: number, resources: { id: string, name: string, perPart: number }[] }} pattern
 * @param {number} level
 * @param {{ fullCostLevel: number, partsLevelStep: number }} rule
 * @returns {{ parts: number, resources: { id: string, name: string, perPart: number, amount: number }[] }}
 */
export function patternCost(pattern, level, rule) {
  const each = Math.max(1, Math.ceil((pattern.slotParts * Math.min(level, rule.fullCostLevel)) / rule.fullCostLevel));
  return {
    parts: each + Math.floor(level / rule.partsLevelStep),
    resources: pattern.resources.map((resource) => ({ ...resource, amount: resource.perPart * each })),
  };
}
