import { racialPassiveBonuses093 } from "./racial-passives-v093.mjs";
export const sizeCategories = ['nano', 'tiny', 'small', 'medium', 'large', 'enormous', 'gigantic', 'colossal'];
export function sizeRank(actor) {
  return sizeCategories.indexOf(actor?.system?.status?.currentSize || actor?.system?.baseSize);
}
export function sizeLead(actor, other) {
  const a = sizeRank(actor), b = sizeRank(other);
  return actor?.system?.rulesVersion === '0.9.3' && a >= 0 && b >= 0 ? a - b : 0;
}

export function punchingSizeLead093(larger, smaller, direction) {
  if (larger?.system?.rulesVersion !== '0.9.3') return 0;
  const large = sizeCategories.indexOf('large');
  const enormous = large + 1;
  const rank = actor => {
    const size = sizeRank(actor);
    if (size < enormous) return size;
    const bonuses = racialPassiveBonuses093(actor.system, 1, 1);
    if (direction === 'up' && bonuses.giantGeneDefenseSize) return large;
    return direction === 'down' && size === enormous && bonuses.giantGenePunchingDown ? size + 1 : size;
  };
  const a = rank(larger), b = rank(smaller);
  return a >= 0 && b >= 0 ? a - b : 0;
}
