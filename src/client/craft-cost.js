// What one common item of a pattern of the Warsztat takes at an item level,
// as the server counts it (src/engine/workshop.js: slotParts, craftParts,
// craftCost; test/workshop.test.js holds the two together): the parts of
// its slot (`slotParts`), all of them from fullCostLevel on and below it
// their share, rounded up and at least one, and one part more every
// partsLevelStep levels, less the oak's Oszczędny kowal (`thrift`); each resource `perPart` of the slot. For the
// items' level chosen in the Warsztat (the author, 3.12.2026).

/**
 * @param {{ slotParts: number, resources: { id: string, name: string, perPart: number }[] }} pattern
 * @param {number} level
 * @param {{ fullCostLevel: number, partsLevelStep: number, thrift?: number }} rule
 * @returns {{ parts: number, resources: { id: string, name: string, perPart: number, amount: number }[] }}
 */
export function patternCost(pattern, level, rule) {
  const each = Math.max(1, Math.ceil((pattern.slotParts * Math.min(level, rule.fullCostLevel)) / rule.fullCostLevel));
  return {
    parts: Math.ceil((each + Math.floor(level / rule.partsLevelStep)) * (1 - (rule.thrift ?? 0))),
    resources: pattern.resources.map((resource) => ({ ...resource, amount: resource.perPart * each })),
  };
}

// The ore one jewel takes at a jewellery level, as the server counts it
// (src/engine/jewelcraft.js: jewelOres; test/mining.test.js holds the two
// together): its slot's ore (`oreBase`) once more every `oreLevelStep`
// levels. For the jewellery's level chosen in the Szlifiernia (the author,
// 13.12.2026: „Jubilerstwo powinno mieć te sama opcje co Rzemiosło”).
/**
 * @param {{ oreBase: number }} slot
 * @param {number} level
 * @param {number} oreLevelStep
 * @returns {number}
 */
export const jewelOresAt = (slot, level, oreLevelStep) => slot.oreBase * (oreLevelStep ? 1 + Math.floor(Math.max(0, level) / oreLevelStep) : 1);
