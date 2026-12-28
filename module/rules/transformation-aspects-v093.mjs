import { hasHoldingForm, holdingCountForRules } from "./holding-back-effects-v093.mjs";
import { formExtras093, savior } from './additions-v093.mjs';
import { bioAndroidStress093 } from './bio-android-v093.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';

const automaticAspects = new Set([
  'Armored', 'Bulky', 'Enhanced Save', 'God Ki', 'Growth', 'High Speed',
  'Mindful', 'Perfect Ki Control', 'Power High', 'Prelude', 'Raging', 'Scaling', 'Super Saiyan Form'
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
  for (const aspect of formExtras093(transformation, masteryLevel093(transformation))) {
    if (!excluded.has(aspect)) official.push(aspect);
  }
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
  if (!uses093(system) || !system.aspectEffects?.perfectKiControlActive) return 0;
  return (system.tier || 1) * (hasHoldingForm(system,"explosive") && holdingCountForRules(system) ? 2 : 1);
}

// Normal Transformation Traits end before separate Mastery, Legendary and Burst Limit entries.
const preludeTraits = {
  r093_sparking_aura_sparking_aura: 'Powerful Aura',
  r093_heightened_focus_heightened_focus: 'Determination to Overcome',
  r093_martial_focus_martial_focus: 'Blood, Sweat and Tears',
  r093_evil_saiyan_evil_saiyan: 'Aura Expansion',
  r093_mode_change_mode_change: 'The Final Mission',
  r093_monster_form_monster_form: 'Violent Monster',
  r093_super_form_super_form: 'Your Legend',
  r093_awoken_genetics_true_genetics: 'Genetic Gathering',
  r093_grudge_amplifier_humanoid_battle_form: 'Power of a Grudge',
  r093_dragon_shell_shattered_shell: 'Karmic Pulse',
  r093_brilliant_evolution_brilliant_evolution: 'Shining Evolution'
};

export function preludeTrait093(transformation, groups = transformation.structuredTraits || []) {
  return preludeTraits[transformation.catalogKey] || groups.filter(group => group.name && !group.name.startsWith('(')).at(-1)?.name;
}

export function transformationTraitsWithPrelude093(transformation, groups) {
  if (!transformation.preludeActive) return groups;
  const name = preludeTrait093(transformation, groups);
  let suppressed = false;
  return groups.map(group => {
    // Some catalog rows split one trait across unnamed continuation groups.
    if (!group.name?.startsWith('(')) suppressed = group.name === name;
    return suppressed ? {
      ...group, effects: (group.effects || []).filter(effect => /\bPermanent\b/i.test(effect.keyword || effect.activationType || ''))
    } : group;
  });
}

export function transformationEntryAspects(system, transformation, chosen = {}) {
  const current = uses093(system);
  const aspects = transformationAspects(system, transformation);
  const hasPrelude = aspects.some(aspect => aspectName(aspect) === 'Prelude');
  const preludeActive = hasPrelude && (chosen.preludeActive ?? !!transformation.preludeActive);
  const scalingExcluded = transformation.excludedAspects?.some(aspect => aspectName(aspect) === 'Scaling');
  let scalingLevel = 0;
  for (const aspect of aspects) {
    const match = /^Scaling(?:\s*\(\s*LV\s*(\d+)\s*\))?$/i.exec(aspect);
    if (match) scalingLevel = Math.max(scalingLevel, Number(match[1] ?? 1));
  }
  if (current && !scalingExcluded && masteryLevel093(transformation) > 0) {
    // These catalog Mastery Traits explicitly grant M levels as a Permanent effect.
    const groups = CATALOGS_093.transformations[transformation.catalogKey]?.traitGroups || [];
    const grant = groups.filter(group => /\(1\)$/.test(group.name)).flatMap(group => group.effects).find(effect =>
      /\bPermanent\b/i.test(effect.keyword) && /gains?.*\bM\b.*levels of the (?:Natural and )?Scaling Aspect/.test(effect.summary || ''))?.summary;
    if (grant) scalingLevel = Math.max(scalingLevel, Math.min(/max\. 2/i.test(grant) ? 2 : 4, masteryLevel093(transformation)));
  }
  scalingLevel = Math.min(current ? 4 : 2, scalingLevel);
  const originalTier = Number(String(transformation.tierRequirement || '').match(/\d+/)?.[0] || 0);
  const tier = Number((current ? system.tier : system.baseTier) || 1);
  const maxScales = originalTier ? Math.max(0, Math.min(scalingLevel, tier - originalTier)) : 0;
  const selected = chosen.higherScales ?? transformation.higherScales ?? (transformation.active || !current ? maxScales : 0);
  const higherScales = Math.max(0, Math.min(maxScales, Math.trunc(Number(selected) || 0)));
  const tierRequirement = Math.max(originalTier ? 1 : 0, originalTier + higherScales - Number(preludeActive));
  const baseStress = bioAndroidStress093(system, transformation) ?? (Number(transformation.stressTest) || 0);
  const stressRequirement = current ? Math.max(0, baseStress + (transformation.catalogKey === savior && masteryLevel093(transformation) >= 3 ? 9 : 0) + 2 * higherScales - (preludeActive ? 3 : 0))
    : Math.max(0, baseStress - (preludeActive ? 5 : 0)) + 2 * higherScales;
  return { hasPrelude, preludeActive, scalingLevel, maxScales, higherScales, tierRequirement, stressRequirement };
}
