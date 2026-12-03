import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';

export const PURE_FORM_093 = 'r093_pure_form_pure_form';

export function hasChaoticMajin093(system) {
  return system.race === 'majin' && system.racialTraits?.includes('r093_chaotic_majin_absolute_chaos');
}

export function isNullStage093(transformation) {
  return CATALOGS_093.transformations[transformation?.catalogKey]?.stage === 0;
}

export function pureFormTraitOptions093(system, transformation) {
  if (!uses093(system) || system.race !== 'majin' || transformation?.catalogKey !== PURE_FORM_093) return [];
  return CATALOGS_093.racialTraits.majin.filter(trait => trait.traitCategory === 'secondary');
}

export function racialTraitIdsWithPureForm093(system) {
  const ids = system.racialTraits || [];
  if (!uses093(system) || system.race !== 'majin') return ids;
  const active = system.transformations?.find(trans => trans.active && trans.catalogKey === PURE_FORM_093);
  if (!active?.pureFormTraitId || ids.includes(active.pureFormTraitId)) return ids;
  return pureFormTraitOptions093(system, active).some(trait => trait.id === active.pureFormTraitId)
    ? [...ids, active.pureFormTraitId] : ids;
}
