import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';

const automaticAspects = new Set([
  'Armored', 'Bulky', 'Enhanced Save', 'God Ki', 'Growth', 'High Speed',
  'Mindful', 'Perfect Ki Control', 'Power High', 'Raging', 'Super Saiyan Form'
]);

function aspectName(aspect) {
  return String(aspect).split('(')[0].trim();
}

export function isAutomaticAspect093(aspect) {
  return automaticAspects.has(aspectName(aspect));
}

export function transformationAspects(system, transformation, legacy = []) {
  const stored = transformation.aspects?.length ? transformation.aspects : legacy;
  if (!uses093(system)) return [...stored];
  const reference = CATALOGS_093.transformations[transformation.catalogKey]?.referenceAspects || [];
  const excluded = new Set(transformation.excludedAspects || []);
  if (transformation.catalogKey === 'r093_super_saiyan_super_saiyan_1' && masteryLevel093(transformation) > 0)
    excluded.add('Power High (LV1)');
  const official = reference.filter(aspect => isAutomaticAspect093(aspect) && !excluded.has(aspect));
  const names = new Set(official.map(aspectName));
  return [...official, ...stored.filter(aspect => !names.has(aspectName(aspect)) && !excluded.has(aspect))];
}

export function masteryLimit093(transformation) {
  const reference = CATALOGS_093.transformations[transformation.catalogKey]?.referenceAspects || [];
  const aspects = [...reference, ...(transformation.aspects || [])];
  if (aspects.some(aspect => aspectName(aspect) === 'Peaked')) return 0;
  const difficulty = aspects.reduce((max, aspect) => {
    const match = /^Difficult(?:\s*\(\s*LV\s*(\d+)\s*\))?$/i.exec(aspect);
    return match ? Math.max(max, Math.min(3, Number(match[1] ?? 1))) : max;
  }, 0);
  return 1 + difficulty;
}

export function masteryLevel093(transformation) {
  const saved = transformation.masteryLevel ?? (transformation.mastered ? 1 : 0);
  return Math.max(0, Math.min(masteryLimit093(transformation), Math.trunc(Number(saved) || 0)));
}

export function ignoresBulky093(system, transformation) {
  return uses093(system) && transformation.ignoreBulky
    && (masteryLevel093(transformation) > 0 || masteryLimit093(transformation) === 0);
}

export function perfectKiControlTier093(system) {
  return uses093(system) && system.aspectEffects?.perfectKiControlActive ? system.tier || 1 : 0;
}
