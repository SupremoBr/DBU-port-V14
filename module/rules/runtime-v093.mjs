import { savior } from './additions-v093.mjs';
import { geneticSaves093 } from './bio-android-v093.mjs';
import { effectiveRacialTraitIds093 } from "./majin-transformations-v093.mjs";
import { matchesRacialSubrace093 } from './racial-tracker-v093.mjs';
import { RACES_093 } from './races-v093.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093 } from './v093.mjs';
import { applyTalentPassives093, talentPassiveBonus093 } from './talent-passives-v093.mjs';
import { racialPassiveBonuses093 } from './racial-passives-v093.mjs';

const racialById = new Map(Object.values(CATALOGS_093.racialTraits).flat().map(t => [t.id, t]));
const talentById = new Map(CATALOGS_093.talents.map(t => [t.id, t]));

export function racialSaves093(system) {
  const race = system.fusion?._possessionRace || system.race;
  if (race === 'bioAndroid' && system.race === race) {
    const saves = new Set(RACES_093.bioAndroid.saves);
    for (const gene of geneticSaves093(system)) {
      if (gene.selected) saves.add(gene.selected);
    }
    return [...saves];
  }
  return race === 'customSpecies' ? [system.customSpeciesSave || 'corporeal'] : (RACES_093[race]?.saves || []);
}
export function racialLife093(system, race = system.race) {
  return (RACES_093[race]?.life ?? 3) + talentPassiveBonus093(system, 'racialLife');
}
export function battleBornCaps093(system) {
  const cap = 2;
  const bonus = system.race === 'saiyan' ? racialPassiveBonuses093(system, 1, 1).battleBornWoundCap : 0;
  const unstable = uses093(system) && system.race === 'saiyan' && system.transformations?.some(t=>t.active && t.catalogKey === savior);
  // Expose the next available slot without allocating an unbounded pip list.
  return { strike: cap, dodge: cap, wound: unstable ? Math.max(cap, (system.battleBorn?.wound || 0)+1) : cap + (bonus || 0) };
}

export function warriorOfTwoWorldsWound093(system, tier) {
  return uses093(system) && system.battleBorn?.total >= 4
    && racialEffectEnabled093(system, 'Warrior of Two Worlds') ? 2 * tier : 0;
}

/** Only verified current passives belong here. Other changed traits remain manual. */
export function applyRacial093(system, tier, baseTier) {
  if (!uses093(system)) return;
  const traits = CATALOGS_093.racialTraits[system.race] || [];
  const has = (name, level = 1) => racialEffectEnabled093(system, name, level);
  const bb = system.battleBorn || {};
  const born = has('Born for Battle');
  const caps = battleBornCaps093(system);
  const heritageStackCount = system.rules093State?.bornLimitOverride ? 3 : 0;
  bb.cap = caps.strike;
  bb.woundCap = caps.wound;
  bb.unstable = system.race === 'saiyan' && !!system.transformations?.some(t=>t.active && t.catalogKey === savior);
  bb.maxTotal = 0;
  for (const [roll, cap] of Object.entries(caps)) {
    // Heritage 2 can set a roll to three stacks without changing its normal limit.
    bb[roll] = Math.min(Math.max(cap, heritageStackCount), Math.max(0, Number(bb[roll]) || 0));
    bb.maxTotal += Math.max(cap, bb[roll]);
  }
  bb.total = bb.strike + bb.dodge + bb.wound;
  bb.strikeBonus = born ? bb.strike * tier : 0;
  bb.dodgeBonus = born ? bb.dodge * tier : 0;
  bb.woundBonus = born ? bb.wound * tier : 0;
  system.battleBorn = bb;
  if (system.race !== 'saiyan') return;
  const twoWorldsWound = warriorOfTwoWorldsWound093(system, tier);
  const twoWorldsInjured = system.thresholds?.injured?.crossed && has('Warrior of Two Worlds', 2) ? tier : 0;
  if (twoWorldsWound || twoWorldsInjured) {
    system.aptitudes.woundBuffTotal = (system.aptitudes.woundBuffTotal || 0) + twoWorldsWound + twoWorldsInjured;
  }
  if (twoWorldsInjured) system.aptitudes.strikeBuffTotal = (system.aptitudes.strikeBuffTotal || 0) + twoWorldsInjured;
  if (has('Saiyan Heritage', 5)) {
    const trait = traits.find(t => t.name === 'Saiyan Heritage');
    const option = system.racialOptionSelections?.[trait.id]?.['5'];
    if (option === 'Tailed') system.aptitudes.stressBonus = (system.aptitudes.stressBonus || 0) + (baseTier >= 5 ? 2 : 1);
    if (option === 'Tailless' && system.transformations?.some(t => t.active && t.transformationType !== 'manifested_power')) {
      bb.woundBonus += tier; system.status.soak += tier;
    }
  }
  // Saving-throw base calculation also includes custom racial-save modifiers.
  if (has('Warrior’s Pride')) system.savingThrows.cognitive.bonus += system._racialSaveBonus093 ?? tier;
  const bloodBonus = has('Blood of the Warrior') ? (system.thresholds?.crossedCount || 0) * tier : 0;
  bb.woundBonus += bloodBonus;
  system.status.soak += bloodBonus;
  system.aptitudes.surgencyBonus093 = bloodBonus;
  if (bloodBonus) {
    system.status.surgency = (system.status.surgency || 0) + bloodBonus;
    system.status.healingSurge += '+' + bloodBonus;
    system.status.powerSurgeKi += bloodBonus;
  }
  if (has('Powerful Physique')) {
    const force = system.attributes.fo;
    const bonus = Math.ceil((force.totalScore ?? force.score ?? 0) / 4);
    system.status.soak += bonus;
    system.aptitudes.powerfulPhysiqueSoakBonus093 = bonus;
  }
}

export function applyCatalogPassives093(system, tier, baseTier, items) {
  if (!uses093(system)) return;
  const selected = [
    ...effectiveRacialTraitIds093(system).map(id => racialById.get(id)),
    ...(system._martialTalents ?? system.talents ?? []).map(id => talentById.get(id))
  ];
  for (const entry of selected.filter(t => t && t.automation !== "legacy-reviewed")) for (const effect of entry.effects) {
    const rule = effect.mechanic;
    const traitKey = entry.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const toggle = entry.race ? `racial_${entry.traitCategory}_${traitKey}_${effect.level}` : `talent_${entry.id}_${effect.level}`;
    if (!rule || system.effectTracking?.enabledPassives?.[toggle] === false) continue;
    const amount = rule.amount * (rule.scale === 'T' ? tier : rule.scale === 'bT' ? baseTier : 1);
    if (['soak','might'].includes(rule.target)) system.status[rule.target] = (system.status[rule.target] || 0) + amount;
    else if (rule.target === 'allSaves') for (const save of Object.values(system.savingThrows || {})) save.bonus += amount;
    else system.aptitudes[rule.target] = (system.aptitudes[rule.target] || 0) + amount;
  }
  applyTalentPassives093(system, tier, baseTier, items);
}

export function applyRacialAttribute093(system, tier, bonuses = racialPassiveBonuses093(system, tier, system.baseTier || 1)) {
  if (!uses093(system)) return;
  for (const [key, attribute] of Object.entries(system.attributes || {})) {
    if (!bonuses[key]) continue;
    attribute.modifier = (attribute.modifier || 0) + bonuses[key];
    attribute.totalScore = (attribute.score || 0) + attribute.modifier;
  }
  if (system.race !== 'saiyan' || (system.tracking?.powerStacks || 0) < 2) return;
  if (!racialEffectEnabled093(system, 'Powerful Physique', 2)) return;
  const force = system.attributes.fo;
  force.modifier += tier; force.totalScore = force.score + force.modifier;
}

export function racialEffectEnabled093(system, name, level = 1) {
  const trait = (CATALOGS_093.racialTraits[system.race] || []).find(t => t.name === name)
    ?? CATALOGS_093.racialTraits.factors.find(t => t.race === system.race && t.name === name);
  if (!trait || !effectiveRacialTraitIds093(system).includes(trait.id)) return false;
  if (system.race === 'demon' && !matchesRacialSubrace093(system, system.race, trait.id, true)) return false;
  const key = trait.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
  return system.effectTracking?.enabledPassives?.[`racial_${trait.traitCategory}_${key}_${level}`] !== false;
}
export function canChooseSurgencyAttribute093(system) {
  return uses093(system) && racialEffectEnabled093(system, 'Majin Regeneration');
}

export function ignoresSaiyanPenalties093(system) {
  return uses093(system) && !!system.combatStates?.superior && racialEffectEnabled093(system, 'Warrior’s Pride', 2);
}
