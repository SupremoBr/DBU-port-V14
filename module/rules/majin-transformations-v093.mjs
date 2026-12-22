import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';

export const PURE_FORM_093 = 'r093_pure_form_pure_form';

export function hasChaoticMajin093(system) {
  return system.race === 'majin' && system.racialTraits?.includes('r093_chaotic_majin_absolute_chaos');
}

export function isInternalizedChaos093(transformation) {
  return transformation?.catalogKey === 'r093_chaotic_majin_internalized_chaos';
}

export function isNullStage093(transformation) {
  return CATALOGS_093.transformations[transformation?.catalogKey]?.stage === 0;
}

const traitGrants = {
  [PURE_FORM_093]: { field: 'pureFormTraitId', label: 'Erratic Majin Efeito 3', name: 'Pure Form' },
  r093_super_majin_super_majin: { field: 'grantedMajinTraitId', label: 'Majin Mania Efeito 5', name: 'Super Majin' }
};

export function majinTransformationTraitGrant093(system, transformation) {
  if (!uses093(system) || system.race !== 'majin') return null;
  const grant = Object.hasOwn(traitGrants, transformation?.catalogKey) && traitGrants[transformation.catalogKey];
  if (!grant) return null;
  const options = CATALOGS_093.racialTraits.majin.filter(trait => trait.traitCategory === 'secondary');
  const selected = options.find(trait => trait.id === transformation[grant.field]);
  return { ...grant, options, selected };
}

export function grantedMajinTraits093(system) {
  const grants = new Map();
  if (!uses093(system) || system.race !== 'majin') return grants;
  for (const transformation of system.transformations || []) {
    if (!transformation.active) continue;
    const grant = majinTransformationTraitGrant093(system, transformation);
    if (grant?.selected && !system.racialTraits?.includes(grant.selected.id)) {
      grants.set(grant.selected.id, grant.name);
    }
  }
  return grants;
}

export function effectiveRacialTraitIds093(system) {
  const ids = system.racialTraits || [];
  const granted = grantedMajinTraits093(system);
  return granted.size ? [...ids, ...granted.keys()] : ids;
}

export async function saveMajinTransformationTrait093(actor, transformation, traitId) {
  const rows = structuredClone(actor.system.transformations || []);
  const current = rows.find(row => row.id === transformation.id && row.catalogKey === transformation.catalogKey);
  const grant = majinTransformationTraitGrant093(actor.system, current);
  if (!grant || (traitId && !grant.options.some(trait => trait.id === traitId))) return false;
  if ((current[grant.field] || '') === traitId) return true;
  current[grant.field] = traitId;
  await actor.update({ 'system.transformations': rows });
  return true;
}
