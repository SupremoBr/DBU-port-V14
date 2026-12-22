import { getActiveBestialTraits } from '../racial-automation/bestial-traits.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';
import { effectiveRacialTraitIds093 } from './majin-transformations-v093.mjs';
import { bestialTraits, monstrousNames, uncannyTraitsView093 } from './bio-android-v093.mjs';
import { ELEMENTAL_PROFILES_093 } from './profiles-v093.mjs';

const custom = 'r093_monster_custom_monstrosity';
export const combatChoices = { strike: 'Strike', dodge: 'Dodge', wound: 'Wound', soak: 'Soak' };

export function monsterOptions(system) {
  if (!uses093(system)) return {};
  const ids = effectiveRacialTraitIds093(system);
  const enabled = system.effectTracking?.enabledPassives ?? {};
  const selected = ids.includes(custom);
  const choices = system.racialOptionSelections?.[custom] || {};
  const grant = selected && enabled.racial_factor_custom_monstrosity_3 !== false;
  const uncanny = uncannyTraitsView093(system)?.selection;
  const monster = grant && choices.monster;
  return {
    selected, choices,
    combat: selected && enabled.racial_factor_custom_monstrosity_2 !== false && Object.hasOwn(combatChoices, choices.combat) ? choices.combat : null,
    multipleArms: getActiveBestialTraits(system).some(t => t.id === 'bestial_extra_limbs'),
    unrelenting: monster === 'Unrelenting' || uncanny?.monster === 'Unrelenting' ||
      (ids.includes('r093_monster_goblin') && enabled.racial_factor_goblin_2 !== false),
    elemental: monster === 'Elemental Assault' || uncanny?.monster === 'Elemental Assault'
  };
}

export function monsterView(system) {
  const state = monsterOptions(system);
  const rows = (pairs, value) => pairs.map(([id, name]) => ({ id, name, selected: id === value }));
  return { ...state, combatChoices: rows(Object.entries(combatChoices), state.choices?.combat),
    bestialChoices: rows(bestialTraits.map(t => [t.id,t.name]), state.choices?.bestial),
    monsterChoices: rows(monstrousNames.map(n => [n,n]), state.choices?.monster),
    elements: ELEMENTAL_PROFILES_093 };
}

export function offenseStacks(system, attackNumber) {
  return Math.max(0, attackNumber - (monsterOptions(system).multipleArms ? 4 : 3));
}

export function talentActive(system, id, effect = 1) {
  return uses093(system) && !!(system._martialTalents ?? system.talents)?.includes(id)
    && system.effectTracking?.enabledPassives?.[`talent_${id}_${effect}`] !== false;
}

export function focused(system, foundation) {
  return !!foundation && talentActive(system, 'r093_archetype_focus') && system.talentSelections?.archetypeFocusFoundation === foundation;
}

export function favored(system, profile) {
  if (!uses093(system) || !ELEMENTAL_PROFILES_093.includes(profile)) return false;
  if (talentActive(system, 'r093_elementalist') && system.talentSelections?.elementalist === profile) return true;
  if (monsterOptions(system).elemental && system.talentSelections?.elementalAssault === profile) return true;
  const ids = effectiveRacialTraitIds093(system);
  return (CATALOGS_093.racialTraits[system.race] || []).some(trait => {
    const saved = system.racialOptionSelections?.[trait.id];
    if (!ids.includes(trait.id) || !saved?.elementalProfiles) return false;
    return trait.effects.some(effect => saved.elementalProfiles[effect.level] === profile &&
      effect.options?.some(option => option.selectElement && [saved[effect.level], saved.versatileDemon].flat().includes(option.name)));
  });
}

export function foundationModifiers(system, attack, tier) {
  const element = favored(system, attack.profile);
  return { strike: element ? tier : 0,
    wound: (Number(focused(system, attack.foundation)) + (element ? 2 : 0)) * tier,
    force: element && !!system.talentSelections?.favoredForce };
}

export function nearCritical(system, kind, natural, target, round) {
  const talent = kind === 'strike' ? 'r093_artful_strike' : 'r093_bruising_wound';
  return !!round && natural === target - 1 && talentActive(system, talent, 2)
    && system.rules093State?.attackUses?.[kind] !== round;
}

export function attackOptions(system, source, round) {
  const available = key => !!round && system.rules093State?.attackUses?.[key] !== round;
  const signature = source?.key?.startsWith('tech_');
  const arms = monsterOptions(system).multipleArms;
  return {
    lastResort: signature && uses093(system) && effectiveRacialTraitIds093(system).includes("r093_earthlings_last_resort")
      && system.thresholds?.injured?.crossed && !system.combatTabState?.resourceUsage?.encounter?.lastResort,
    enhanced: signature && source.foundation === 'Physical' && talentActive(system, 'r093_enhanced_fist', 2)
      && available('enhanced') && !source.disadvantages?.some(d => d.name === 'Low Penetration')
      && (source.advantages?.find(a => a.name === 'Power Shot')?.ranks || 0) < 3,
    combination: arms && source?.profile === 'Combination' && available('combination')
  };
}
