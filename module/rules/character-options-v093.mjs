import { legendaryMonster, factorFields093 } from './additions-v093.mjs';
import { weatherNames } from './region-environment-v093.mjs';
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
  const species = ids.includes('r093_custom_species_monstrous');
  const plant = ids.includes('r093_monster_plant_monster');
  const monsters = [system.transformations?.find(t=>t.active && t.catalogKey === legendaryMonster)?.formChoices093?.monster, grant && choices.monster, uncanny?.monster,
    species && system.racialOptionSelections?.r093_custom_species_monstrous?.monster,
    plant && 'Elemental Assault', ids.includes('r093_monster_mummy') && 'Extension Attack'];
  const bestial = getActiveBestialTraits(system);
  return {
    selected, choices, monsters, species, plant, bestial,
    combat: selected && enabled.racial_factor_custom_monstrosity_2 !== false && Object.hasOwn(combatChoices, choices.combat) ? choices.combat : null,
    multipleArms: bestial.some(t => t.id === 'bestial_extra_limbs'),
    unrelenting: monsters.includes('Unrelenting') ||
      (ids.includes('r093_monster_goblin') && enabled.racial_factor_goblin_2 !== false),
    elemental: monsters.includes('Elemental Assault')
  };
}

export function monsterView(system) {
  const state = monsterOptions(system);
  const rows = (pairs, value) => pairs.map(([id, name]) => ({ id, name, selected: id === value }));
  const ids = effectiveRacialTraitIds093(system);
  const settings = system.racialOptionSelections || {};
  const config = settings.monsterConfig || {};
  const fields = factorFields093(system,globalThis.CONFIG?.DBU?.skillsData || []);
  const select = (path, label, options, value) => {
    const pairs = Array.isArray(options) ? options.map(name => [name, name]) : Object.entries(options);
    fields.push({ path, label, options: rows(pairs, value) });
  };
  const picks = (path, label, options, value) => select('racialOptionSelections.' + path, label, options, value);
  const list = bestialTraits.filter(t => !['bestial_movement','bestial_environmental_adaptability'].includes(t.id)
    || state.bestial?.some(row => row.id === t.id));
  if (ids.includes('r093_beast_man_part_beast')) {
    const saved = settings.r093_beast_man_part_beast || {};
    const old = system.transformationMeta?.mutationState?.partBeastBestialTraits || [];
    for (const [i,key] of ['first','second'].entries()) {
      const other = i ? saved.first ?? old[0] : saved.second ?? old[1];
      picks('r093_beast_man_part_beast.' + key, 'Part Beast · ' + (i + 1),
        Object.fromEntries(list.filter(t => t.id !== other).map(t => [t.id,t.name])), saved[key] ?? old[i]);
    }
  }
  if (state.species) picks('r093_custom_species_monstrous.monster','Monstrous',monstrousNames,settings.r093_custom_species_monstrous?.monster);
  const bestialOptions = {
    bestial_build: { thick_hide:'Thick Hide', slender:'Slender' },
    bestial_fangs: { savage:'Savage', venomous:'Venomous' },
    bestial_elemental_adaptation: ELEMENTAL_PROFILES_093,
    bestial_weather_resilient: weatherNames
  };
  for (const row of state.bestial || []) {
    if (!Object.hasOwn(bestialOptions,row.id)) continue;
    if ((row.id === 'bestial_build' && ids.includes('r093_monster_troll')) || (row.id === 'bestial_fangs' && ids.includes('r093_monster_vampire'))) continue;
    select('transformationMeta.mutationState.bestialTraitConfig.' + row.id + '.option',
      bestialTraits.find(t => t.id === row.id).name, bestialOptions[row.id], row.option);
  }
  const option = (key, label, values) => picks('monsterConfig.' + key, label, values, config[key]);
  if (state.monsters?.includes('Extension Attack')) option('extension','Extension Attack',['Extending Weapon','Mystic Attack']);
  if (state.monsters?.includes('Weather Environment')) {
    option('environment','Weather Environment',['Battle Weather','Light']);
    if (config.environment === 'Battle Weather') option('weather','Battle Weather',weatherNames);
  }
  if (state.monsters?.includes('Brood Parent')) {
    const minions = ['Draining','Exploiting','Mini','Many','Consumable'].map(n => n+' Minions');
    option('brood1','Brood Parent · 1',minions.filter(n => n !== config.brood2));
    option('brood2','Brood Parent · 2',minions.filter(n => n !== config.brood1));
  }
  if (state.elemental) {
    if (!state.plant) option('element','Elemental Assault',['Counter Elemental','Elemental Infusion']);
    if (state.plant || config.element === 'Counter Elemental') {
      const favored = state.plant ? 'Elemental (Plantlife)' : system.talentSelections?.elementalAssault;
      option('vulnerability','Vulnerability',ELEMENTAL_PROFILES_093.filter(n => n !== favored));
    }
  }
  return { ...state, fields, combatChoices: rows(Object.entries(combatChoices), state.choices?.combat),
    bestialChoices: rows(list.map(t => [t.id,t.name]), state.choices?.bestial),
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
  const state = monsterOptions(system);
  if (state.elemental && (state.plant ? profile === 'Elemental (Plantlife)' : system.talentSelections?.elementalAssault === profile)) return true;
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
  const config = system.racialOptionSelections?.monsterConfig;
  const state = element && monsterOptions(system);
  const counter = state?.elemental && (state.plant || config?.element === 'Counter Elemental')
    && config?.vulnerability && config.vulnerability !== attack.profile;
  return { strike: element ? tier : 0,
    wound: (Number(focused(system, attack.foundation)) + (element ? 2 : 0) + (counter ? 3 : 0)) * tier,
    force: element && !!system.talentSelections?.favoredForce };
}

export function ignoresLongRange(system, category, qualities = []) {
  return uses093(system) && (category === "precision" || qualities.some(q => q.qualityKey === "far_sight")
    || talentActive(system, "r093_3d_scan_mode", 2) || talentActive(system, "r093_zooming_third_eye", 2));
}

export const criticalTalents = {
  strike: { id: 'r093_artful_strike', name: 'Artful Strike' },
  wound: { id: 'r093_bruising_wound', name: 'Bruising Wound' },
  dodge: { id: 'r093_cunning_dodge', name: 'Cunning Dodge' }
};

export function defenseCritical(system, kind, natural, target, round) {
  const triggered = nearCritical(system, kind, natural, target, round);
  return {
    critical: natural >= target || triggered,
    label: triggered ? ' · ' + criticalTalents[kind].name : '',
    updates: triggered ? { [`system.rules093State.attackUses.${kind}`]: round } : {}
  };
}

export function nearCritical(system, kind, natural, target, round) {
  const talent = criticalTalents[kind]?.id;
  return !!talent && !!round && natural > 0 && natural === target - 1 && talentActive(system, talent, 2)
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
