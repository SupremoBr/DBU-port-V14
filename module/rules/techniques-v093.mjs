import { hasHoldingForm, holdingCountForRules, holdingState } from "./holding-back-effects-v093.mjs";
import { talentActive } from './character-options-v093.mjs';
import { hasUncannyMonster093 } from './bio-android-v093.mjs';
import { racialPassiveBonuses093 } from "./racial-passives-v093.mjs";
import { perfectKiControlTier093 } from "./transformation-aspects-v093.mjs";
import { adversaryRound093 } from "./adversaries-v093.mjs";
import { attackWeapon093 } from '../helpers/weapon-state.mjs';
import { SUPER_PROFILES_093, superProfileKiUnits093 } from "./super-profiles-v093.mjs";
import { limitedMartialPower, martialEnergyCharges, martialLevel } from './path-to-power-v093.mjs';
import { uses093, isLegacyLimitBreakType, modifierPointCost, techniqueCapUsage093, techniquePointCap, techniquePointCost, techniqueBaseKiUnits } from './v093.mjs';
import { PROFILES_093, validFoundation, profileAdvantages093 } from './profiles-v093.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { talentPassiveBonus093 } from './talent-passives-v093.mjs';
import { attackKiWithBuffs } from '../helpers/custom-buffs.mjs';
import { effectiveRacialTraitIds093, isNullStage093 } from './majin-transformations-v093.mjs';

export { modifierPointCost };

export function grantedAdvantageRanks093(attack, name) {
  const row = (attack.grantedAdvantages || []).find(advantage => advantage.name === name);
  return row ? Math.max(0, Math.min(CATALOGS_093.advantages[name]?.maxRanks || 0, Math.trunc(Number(row.ranks) || 1))) : 0;
}

export function attackPowerShot093(attack) {
  return Math.max(Number(attack.powerShot) || 0, grantedAdvantageRanks093(attack, 'Power Shot'));
}

export function attackReferenceKiCost093(attack, system, aura, weapon) {
  const tier = system.baseTier || 1;
  const profileCost = (PROFILES_093[attack.profile]?.kpCost || 0) * tier;
  if (hasHoldingForm(system,"connoisseur") && holdingCountForRules(system) && !holdingState(system).revealed) return Math.floor(profileCost / 2);
  const tiring = (aura?.disadvantages || []).filter(row => row.name === 'Tiring')
    .reduce((total, row) => total + (row.ranks || 1), 0);
  const efficiency = grantedAdvantageRanks093(attack, 'Efficiency');
  const legacyFist = (system.talents || []).includes('supreme_fist') && attack.foundation === 'Physical' && !weapon;
  const weaponDiscount = weapon?.system.weaponCategory === 'efficient' || (attack.foundation === 'Magic' && system._magicStaff093) ? 2 * tier : 0;
  const base = legacyFist ? Math.max(0, profileCost - 2 * tier) : profileCost;
  return attackKiWithBuffs(base - weaponDiscount - (talentActive(system, "r093_balanced_warrior", 2) ? tier : 0) + (tiring - 4 * efficiency) * tier, profileCost / 2, system.aptitudes, perfectKiControlTier093(system));
}
export function martialTechnique(technique, system) {
  return limitedMartialPower(system) ? { ...technique, type: 'Super Signature' } : technique;
}
export function startingTechniqueAvailable093(system) {
  const level = martialLevel(system);
  return level === 0 || level >= 3;
}
export function martialTechniqueTPCap(technique, system, normalCap) {
  if (!limitedMartialPower(system)) return normalCap;
  return technique.startingTechnique && startingTechniqueAvailable093(system) ? 20 : 15;
}
const requiredProfile = {
  'Hurricane Assault': 'Sweeping', 'Reinforced Plantlife': 'Elemental (Plantlife)', 'Armor-Piercing': 'Pinpoint',
  'Brutal Blitz': 'Blitz', 'Peppering Blows': 'Combination', 'Shattering Blow': 'Crushing', 'Perfect Strike': 'Simple',
  'Sudden Blast': 'Clearing', 'Alotta Lotta Attacks': 'Combination', 'Forceful Launch': 'Launching',
  'Precise Strike': 'Launching', 'Low-Power Crush': 'Crushing', 'Shoot and Pray': 'Combination'
};
const ultimateOnly = new Set(['Maximum Charge','Final Chance','Last Legs','Power Burst','Super Advantage','Transformation Boost','Perfect Strike']);
export function modifierProfileIssue093(technique, name) {
  if (requiredProfile[name] && technique.profile !== requiredProfile[name]) return name + ' exige ' + requiredProfile[name] + '.';
  if (ultimateOnly.has(name) && !/ultimate|dramatic[ _-]*finisher/i.test(technique.type || technique.techType)) return name + ' exige Ultimate.';
  const energyOrMagic = ['Energy', 'Magic'].includes(technique.foundation);
  if (['Sky Assault', 'Splitting', 'Short Range', 'Hostile Chase'].includes(name) && !energyOrMagic) return name + ' exige Energy ou Magic.';
  if (['Splitting', 'Short Range', 'Widespread Assault'].includes(name) && PROFILES_093[technique.profile]?.area) return name + ' exige um ataque sem área.';
  if (name === 'Condition' && /^Elemental \((?:Fire|Ice|Water|Lightning|Poison)\)$/.test(technique.profile)) {
    return name + ' é incompatível com este subperfil Elemental.';
  }
  if (name === 'Throwing Technique' && (technique.foundation !== 'Physical' || !['Simple', 'Combination'].includes(technique.profile))) return name + ' exige Physical e Simple ou Combination.';
  return '';
}

export function validateTechnique093(technique, system) {
  const legacyType = isLegacyLimitBreakType(technique.type ?? technique.techType);
  technique = martialTechnique(technique, system);
  const issues = [];
  if (legacyType && !limitedMartialPower(system)) issues.push('Selecione um tipo de Signature Technique da 0.9.3.');
  const dramatic = /dramatic[ _-]*finisher/i.test(String(technique.type ?? technique.techType));
  if (dramatic && !technique.superProfile) issues.push('Dramatic Finisher exige um Super Profile.');
  if (technique.superProfile) {
    const profile = SUPER_PROFILES_093[technique.superProfile];
    if (superProfileKiUnits093(technique) === null) issues.push('Super Profile ou configuração inválida.');
    if (!dramatic && !technique.superProfileGranted) issues.push('Super Profile exige Dramatic Finisher ou um efeito que o conceda.');
    if (profile?.requiresProfile && technique.profile !== profile.requiresProfile) issues.push('Super Profile exige '+profile.requiresProfile+'.');
  }
  const cap = martialTechniqueTPCap(technique, system, techniquePointCap(system?.baseTier));
  if (techniqueCapUsage093(technique) > cap) {
    issues.push(`${limitedMartialPower(system) ? "Path to Power: " : ""}esta técnica pode ter até ${cap} TP no total.`);
  }
  if (!validFoundation(technique.profile, technique.foundation)) issues.push('Perfil incompatível ou removido: ' + technique.profile);
  const advantages = new Map(profileAdvantages093(technique, technique.advantages || []).map(row => [row.name, row]));
  const disadvantages = new Map((technique.disadvantages || []).map(row => [row.name, row]));
  if (advantages.has('Drain Life') && (technique.foundation !== 'Physical' || (system && !hasUncannyMonster093(system)))) {
    issues.push('Drain Life exige uma técnica Physical e acesso a Draining Attack.');
  }
  const area = PROFILES_093[technique.profile]?.area;
  const wide = advantages.get('Widespread Assault');
  const shape = area?.type || (wide ? String(wide.notes || '').toLowerCase().match(/sphere|line|cone/)?.[0] || 'choose' : '');
  const has = name => advantages.has(name) || disadvantages.has(name);
  for (const name of ['Controlled Blast','Intense Blast','Pinpoint Precision','Terrain Destruction',
    'Encompassing Attack','Concentrated Strike','Personal Bomb','Distant Explosion','Self-Explosion',
    'Small Scale Blast','Volatile Explosion','Limited Line']) {
    if (has(name) && !shape) issues.push(name + ' exige AoE.');
  }
  for (const name of ['Homing','Exploiting Technique','Consolidated Strike','Skyward Strike','Splitting','Short Range']) {
    if (has(name) && shape) issues.push(name + ' exige um ataque sem AoE.');
  }
  if (shape && shape !== 'choose') {
    for (const [expected,names] of Object.entries({
      sphere:['Personal Bomb','Distant Explosion','Self-Explosion','Small Scale Blast','Volatile Explosion'],
      line:['Limited Line','Back Flip','Penetration'], cone:['Controlled Blast']
    })) {
      if (shape !== expected) for (const name of names) if (has(name)) issues.push(name + ' incompatível com AoE ' + shape + '.');
    }
  }
  if (has('Hostile Chase') && !(advantages.get('Homing')?.ranks >= 2)) issues.push('Hostile Chase exige Homing 2+.');
  if (has('Compressed Element') && !/^Elemental \((Fire|Ice|Lightning|Poison|Water|Dark|Light|Plantlife)\)$/.test(technique.profile)) {
    issues.push('Compressed Element exige um elemento compatível.');
  }
  if (technique.foundation === 'Physical' && !advantages.has('Charging Assault')) {
    for (const name of ['Skyward Strike','Two-Step Strike','Back Flip','Concentration']) {
      if (!has(name) || (name !== 'Skyward Strike' && technique.profile === 'Soaring')
        || (name === 'Concentration' && wide)) continue;
      issues.push(name + ' exige Charging Assault para este ataque Physical.');
    }
  }
  if (technique.foundation !== 'Physical' && (has('Powerbomb') || has('Deadly Drop'))) issues.push('Powerbomb e Deadly Drop exigem Physical.');
  if ((has('Fake Out') || has('Ascended Signature')) && /ultimate|dramatic/i.test(technique.type || technique.techType)) issues.push('Fake Out e Ascended Signature exigem Super.');
  if (system?.skills) {
    const bluff = system.skills.bluff?.rank || 0;
    if (has('Fake Out') && bluff < 2) issues.push('Fake Out exige Bluff 2+.');
    if (has('Trick Attack') && Math.max(bluff, system.skills.acrobatics?.rank || 0) < 2) issues.push('Trick Attack exige Bluff ou Acrobatics 2+.');
  }
  const conflicts = [
    [advantages, 'Efficiency', disadvantages, 'Inefficiency'],
    [advantages, 'Accurate', disadvantages, 'Inaccurate'],
    [advantages, 'Power Shot', disadvantages, 'Low Penetration'],
    [advantages, 'Penetration', disadvantages, 'Low Penetration'],
    [advantages, 'Pinpoint Precision', advantages, 'Concentrated Strike'],
    [disadvantages, 'Distant Explosion', disadvantages, 'Self-Explosion'],
    [disadvantages, 'Lead Up', disadvantages, 'Mandatory Charge'],
    [disadvantages, 'Special Set Up', disadvantages, 'Mandatory Charge'],
    [disadvantages, 'Special Set Up', disadvantages, 'Lead Up'],
    [disadvantages, 'Restricted – Transformation', disadvantages, 'Restricted – Untransformed'],
    [advantages, 'Terrain Destruction', disadvantages, 'Small Scale Blast'],
    [advantages, 'Two-Step Strike', disadvantages, 'Concentration']
  ];
  for (const [first, a, second, b] of conflicts) {
    if (first.has(a) && second.has(b)) issues.push(`${a} é incompatível com ${b}.`);
  }
  const dependencies = [
    [advantages, 'Back Flip', advantages, 'Hit and Run'],
    [advantages, 'Deadly Drop', disadvantages, 'Grappling'],
    [advantages, 'Deadly Drop', disadvantages, 'Restricted – Environment'],
    [disadvantages, 'Drop Down', disadvantages, 'Restricted – Environment'],
    [disadvantages, 'Drop Down', advantages, 'Charging Assault'],
    [advantages, 'Express Ticket', advantages, 'Charging Assault'],
    [advantages, 'High-Speed Dash', advantages, 'Hit and Run'],
    [advantages, 'Rebound', advantages, 'Homing'],
    [advantages, 'Low Stakes Attack', advantages, 'Fake Out'],
    [advantages, 'Hefty Stagger', advantages, 'Staggering Attack'],
    [advantages, 'Personal Bomb', advantages, 'Delayed'],
    [advantages, 'Terrain Slam', advantages, 'Powerbomb'],
    [advantages, 'Powerbomb', disadvantages, 'Grappling'],
    [advantages, 'Transformation Flare', disadvantages, 'Restricted – Untransformed'],
    [disadvantages, 'Required Counter', advantages, 'Counter'],
    [disadvantages, 'Short Delay', advantages, 'Delayed'],
    [disadvantages, 'Recoil', advantages, 'Hit and Run'],
    [disadvantages, 'Restricted – Weapon', advantages, 'Weapon Assisted']
  ];
  for (const [group, name, requiredGroup, required] of dependencies) {
    if (group.has(name) && !requiredGroup.has(required)) issues.push(`${name} exige ${required}.`);
  }
  if (technique.isWeapon && !advantages.has('Weapon Assisted')) issues.push('Técnicas armadas exigem Weapon Assisted.');
  const chosenRoll = row => String(row?.notes || '').trim().toLowerCase();
  const twin = chosenRoll(advantages.get('Twin-Linked'));
  if (['strike', 'wound'].includes(twin) && twin === chosenRoll(disadvantages.get('Dead-Link'))) {
    issues.push('Twin-Linked e Dead-Link não podem alterar a mesma rolagem.');
  }
  for (const [field, definitions] of [['advantages', CATALOGS_093.advantages], ['disadvantages', CATALOGS_093.disadvantages]]) {
    const seen = new Set();
    for (const row of technique[field] || []) {
      if (row.name && seen.has(row.name)) issues.push('Use uma única linha para os ranks de ' + row.name + '.');
      seen.add(row.name);
      const issue = modifierProfileIssue093(technique, row.name);
      if (issue) issues.push(issue);
      const cost = modifierPointCost(definitions[row.name], row.ranks ?? 1);
      if (cost === null) issues.push('Revisar ' + field + ': ' + row.name);
    }
  }
  return { ok: issues.length === 0, issues };
}

export function startingTechniqueEligible093(technique, system) {
  if (!startingTechniqueAvailable093(system)) return false;
  technique = martialTechnique(technique, system);
  return !/dramatic[ _-]*finisher/i.test(String(technique.type ?? technique.techType))
    && techniqueCapUsage093(technique) <= 20
    && validateTechnique093({ ...technique, startingTechnique: true }, system).ok;
}
/** Creation reductions stop at the full Profile floor. Usage reductions have a half-Profile floor. */
export function techniqueKiCost093(technique, { usageDiscount = 0, usageSurcharge = 0, ignoreDisadvantages = false, system } = {}) {
  technique = martialTechnique(technique, system);
  const validation = validateTechnique093(technique, system);
  if (!validation.ok) return { ...validation, finalKP: null, profileBaseKP: null, kpCost: null, tpFull: techniquePointCost(technique, { includeFreeTP: false }), kpReduction: 0, kpIncrease: 0 };
  const profile = PROFILES_093[technique.profile];
  const profileBaseKP = profile.kpCost + superProfileKiUnits093(technique);
  const tpFull = techniquePointCost(technique, { includeFreeTP: false });
  const kpCost = techniqueBaseKiUnits(technique, profileBaseKP);
  const efficiency = (technique.advantages || []).filter(a => a.name === 'Efficiency').reduce((n, a) => n + 4 * (a.ranks || 1), 0);
  const inefficiency = ignoreDisadvantages ? 0 : (technique.disadvantages || []).filter(a => a.name === 'Inefficiency').reduce((n, a) => n + 4 * (a.ranks || 1), 0);
  const creationKP = Math.max(profileBaseKP, kpCost - efficiency + inefficiency);
  const physicalDiscount = technique.foundation === 'Physical' ? talentPassiveBonus093(system, 'physicalSignatureKiDiscount') : 0;
  const advantages = profileAdvantages093(technique, technique.advantages || []);
  const backFlipDiscount = ['Back Flip', 'Charging Assault'].every(name => advantages.some(row => row.name === name)) ? 1 : 0;
  const discount = Math.max(0, Number(usageDiscount) || 0) + (profile.signatureKiDiscount || 0) + physicalDiscount
    + (talentActive(system, "r093_balanced_warrior", 2) ? 1 : 0)
    + backFlipDiscount
    + (technique.foundation === 'Magic' && system?._magicStaff093 ? 2 : 0)
    + (racialPassiveBonuses093(system, 1, 1).signatureKiDiscount || 0);
  const surcharge = Math.max(0, Number(usageSurcharge) || 0);
  return { ...validation, profileBaseKP, tpFull, kpCost, creationKP, kpReduction: efficiency + discount, kpIncrease: inefficiency + surcharge, finalKP: Math.max(profileBaseKP / 2, creationKP - discount) + surcharge };
}

export function mandatoryChargeRanks093(technique) {
  const row = technique?.disadvantages?.find(entry => String(entry.name || '').trim().toLowerCase() === 'mandatory charge');
  return row ? Math.max(1, Number(row.ranks) || 1) : 0;
}

export function mandatoryChargeReleaseUses093(actor, sourceKey) {
  const state = actor.getFlag?.('world', 'dbuEnergyChargeState');
  const release = globalThis.DBU_CHARGE_RELEASE;
  if (!state?.active || !release || release.actorId !== actor.id || release.sourceKey !== sourceKey
    || state.sourceKey !== sourceKey || (state.stateId && state.stateId !== release.stateId)) return 0;
  return Number(state.maneuverUses) || 0;
}

export function concentratedStrikeCharge093(system, source, hasArea, targetCount, extraCharges = 0) {
  if (!source.key?.startsWith('tech_') || !hasArea || targetCount !== 1
    || !source.advantages?.some(row => row.name === 'Concentrated Strike')) return 0;
  const cap = chargeLimit093(system, source.key, source.profile);
  return (Number(source.energyCharges) || 0) + extraCharges < cap ? 1 : 0;
}

export function signatureUseIssue093(actor, technique, { chargeUses = 0 } = {}) {
  const { system } = actor;
  const disadvantages = technique.disadvantages || [];
  const restrictedWeapon = disadvantages.find(row => row.name === 'Restricted – Weapon');
  if (technique.isWeapon || restrictedWeapon) {
    const { item, issue } = attackWeapon093(actor, technique);
    if (issue) return issue;
    if (!item || !technique.isWeapon) return 'Selecione a arma usada nesta técnica.';
    if (restrictedWeapon) {
      const choice = String(restrictedWeapon.notes || '').trim();
      const normalized = choice.toLowerCase();
      if (Number(restrictedWeapon.ranks) >= 2) {
        const weapons = Array.from(actor.items || []).filter(other => other.type === 'equipment' && other.system?.equipmentType === 'weapon');
        const named = weapons.filter(other => other.name.trim().toLowerCase() === normalized);
        if (choice !== item.id && (named.length !== 1 || named[0].id !== item.id)) {
          return 'Restricted – Weapon (rank 2): informe a arma específica em Notes e selecione esse item na técnica.';
        }
      } else {
        const category = item.system.weaponCategory;
        const name = globalThis.CONFIG?.DBU?.weaponCategories?.[category]?.name;
        if (!choice || ![category, name].some(value => value?.toLowerCase() === normalized)) {
          return 'Restricted – Weapon (rank 1): informe a categoria em Notes e selecione uma arma dessa categoria.';
        }
      }
    }
  }
  if (disadvantages.some(row => row.name === 'Restricted – Untransformed')) {
    const activeForms = [...(system.transformations || []).filter(row => row.active), ...(system._gainedActiveTransformations || [])];
    if (activeForms.some(row => /^(form|enhancement)/.test(row.transformationType || '') && !isNullStage093(row))) {
      return 'Restricted – Untransformed exige Normal State: desative a Form ou Enhancement.';
    }
  }
  const requiredUses = mandatoryChargeRanks093(technique) * 2;
  if (chargeUses < requiredUses) {
    return `Mandatory Charge: use Energy Charge ${requiredUses} vezes nesta técnica e então libere o ataque.`;
  }
  const climax = (technique.disadvantages || []).find(row => row.name === 'Climax Attack');
  if (climax) {
    const threshold = ['bruised', 'injured', 'critical'][(climax.ranks || 1) - 1];
    if (!system.thresholds?.[threshold]?.crossed) return `Climax Attack exige o limiar ${threshold}.`;
  }
  return '';
}

export function validateTechniqueUsage093(actor, technique, { excludeIndex = -1 } = {}) {
  const source = 'tech_' + technique.id;
  const rounds = actor.system.combatTabState?.rounds || [];
  const current = rounds.at(-1);
  const limited = limitedMartialPower(actor.system);
  if (!limited && /dramatic[ _-]*finisher/i.test(String(technique.type ?? technique.techType)) && (actor.system.signatureTechniques || []).filter(t => /dramatic[ _-]*finisher/i.test(String(t.type ?? t.techType))).length > 1) return { ok: false, reason: 'Somente um Dramatic Finisher por personagem.' };
  const other = (current?.actions || []).filter((r,i) => i !== excludeIndex && r.source?.startsWith('tech_') && !r.dbuOutsideCombat);
  if (other.length) return { ok: false, reason: 'Signature Technique Maneuver: uma vez por rodada.' };
  if (limited) {
    const used = rounds.some(round => (round.actions || []).some((action, index) =>
      !(round === current && index === excludeIndex) && !action.dbuOutsideCombat && action.source === source
    ));
    return used ? { ok: false, reason: 'Path to Power: esta Signature já foi usada neste encontro.' } : { ok: true };
  }
  const ultimate = /ultimate|dramatic[ _-]*finisher/i.test(String(technique.type ?? technique.techType));
  if (ultimate) {
    const own = actor.system.signatureTechniques || [];
    const isUltimate = t => /ultimate|dramatic[ _-]*finisher/i.test(String(t.type ?? t.techType));
    const keys = new Set(own.filter(isUltimate).map(t => 'tech_'+t.id));
    const declared = rounds.flatMap(r => (r.actions || []).filter((a,i) => !(r === current && i === excludeIndex) && !a.dbuOutsideCombat && keys.has(a.source)));
    if (declared.some(a => a.source === source)) return { ok: false, reason: 'Esta Ultimate já foi usada neste encontro.' };
    if (declared.length >= 3) return { ok: false, reason: 'Limite de três Ultimates por encontro.' };
  }
  return { ok: true };
}
export function chargeLimit093(system, key, profileName, current = null) {
  const technique = current || system.signatureTechniques?.find(t => 'tech_' + t.id === key);
  const profile = PROFILES_093[technique?.profile || profileName];
  const ultimate = /ultimate|dramatic[ _-]*finisher/i.test(technique?.type || technique?.techType);
  return martialEnergyCharges(system, (profile?.chargeLimit || 7) + Number(ultimate) + (profile?.freeChargesOutsideLimit || 0));
}
export function signatureEnergyCharges093(technique, system) {
  technique = martialTechnique(technique, system);
  const profile = PROFILES_093[technique.profile];
  const ultimate = /ultimate|dramatic[ _-]*finisher/i.test(String(technique.type ?? technique.techType));
  const charges = Math.max(0, Number(technique.baseEnergyCharges) || 0) + Math.max(0, Number(technique.extraEnergyCharges) || 0)
    + Number(isFavorite093(system, technique))
    + (ultimate ? Number(system.thresholds?.crossedCount) || 0 : 0) + (profile?.freeCharges || 0) + (profile?.freeChargesOutsideLimit || 0);
  return Math.min(martialEnergyCharges(system, charges), chargeLimit093(system, 'tech_' + technique.id, technique.profile, technique));
}
export function maximumWager093(actor, technique, kiCost = 0) {
  const system = actor.system, max = Math.max(0, Number(system.status?.maxCapacity ?? system.capacity?.max) || 0);
  const stamina = system.adversary?.partyRules?.staminaForKi === false ? 0 : (adversaryRound093(actor)?.stamina || 0);
  const remaining = Math.max(0, max - (Number(system.status?.capacitySpent) || 0) + stamina - kiCost);
  const full = technique?.advantages?.some(a => a.name === 'Full Wager') || technique?.profile === 'Elemental (Light)';
  return Math.max(0, Math.min(full ? Math.min(max, remaining) : Math.floor(max / 2), remaining, (Number(system.kiPool?.value) || 0) + stamina - kiCost));
}

// These grants belong to the user, never to the saved or copied technique.
export function isFavorite093(system, technique) {
  return technique.id != null && String(technique.id) === system?.talentSelections?.favoredTechnique
    && talentActive(system, 'r093_favored_technique');
}

function grantRank(tech, name, grantSource) {
  if (!Object.hasOwn(CATALOGS_093.advantages, name)) return null;
  const definition = CATALOGS_093.advantages[name];
  const existing = profileAdvantages093(tech, tech.advantages || []).find(a => a.name === name);
  const rank = existing ? Number(existing.ranks || 1) + 1 : 1;
  const cost = modifierPointCost(definition, rank);
  if (cost == null || cost - (rank > 1 ? modifierPointCost(definition, rank - 1) : 0) > 10) return null;
  const row = { ...existing, name, ranks: rank, grantSource,
    freeRanks: 1 + Math.max(Number(existing?.freeRanks || 0), Number(!!PROFILES_093[tech.profile]?.freeAdvantages?.includes(name))) };
  return { ...tech, advantages: [...(tech.advantages || []).filter(a => a.name !== name), row] };
}

export function grantChoices093(tech, system) {
  if (!tech) return [];
  return Object.keys(CATALOGS_093.advantages).filter(name => {
    const candidate = grantRank(tech, name, 'Preview');
    return candidate && validateTechnique093(candidate, system).ok;
  }).sort();
}

export function withFavorite093(tech, system) {
  if (system && ['Physical','Energy'].includes(tech.foundation) && racialPassiveBonuses093(system,1,1).amplifier &&
    !tech.advantages?.some(a=>a.freeRanks && /signature amplifier/i.test(a.grantSource || ''))) {
    const boosted = grantRank(tech,'Power Shot','Signature Amplifier');
    if (boosted && validateTechnique093(boosted,system).ok) tech = boosted;
  }
  const name = system?.talentSelections?.favoredAdvantage;
  if (!name || !isFavorite093(system, tech) || !talentActive(system, 'r093_favored_technique', 2)) return tech;
  if (tech.advantages?.some(row => row.name === name && row.freeRanks > 0
    && /favored technique/i.test(row.grantSource || ''))) return tech;
  const candidate = grantRank(tech, name, 'Favored Technique');
  return candidate && validateTechnique093(candidate, system).ok ? candidate : tech;
}

export function signatureTriggers093(system, source, round) {
  if (!source?.key?.startsWith('tech_')) return {};
  const tech = system.signatureTechniques?.find(t => 'tech_' + t.id === source.key);
  if (!tech) return {};
  if (!uses093(system)) return {};
  const traits = effectiveRacialTraitIds093(system);
  const room = chargeLimit093(system, source.key, tech.profile, tech) - Number(source.energyCharges || 0);
  const technician = traits.includes("r093_mutation_technician") && !!round && system.rules093State?.attackUses?.technician !== round;
  const amplifier = ['Physical','Energy'].includes(tech.foundation) && room > Number(technician)
    && !!racialPassiveBonuses093(system,1,1).amplifierCharge && !system.combatTabState?.resourceUsage?.encounter?.signatureAmplifier;
  return { amplifier, technician, quick: traits.includes("r093_earthlings_quick_to_master"), room,
    ignore: technician && !!tech.disadvantages?.length
      && !system.combatTabState?.resourceUsage?.encounter?.technicianIgnore };
}

export function signatureForUse093(system, source, round, selection) {
  const { technician, quick, ignore, room, amplifier } = signatureTriggers093(system, source, round);
  const choice = selection.quickMaster;
  if ((selection.amplifier && !amplifier) || (choice && !quick) || (selection.technicianIgnore && !ignore)) return { issue: 'Gatilho indisponível para esta técnica.' };
  if (!technician && !choice && !selection.amplifier) return {};
  const base = system.signatureTechniques.find(t => 'tech_' + t.id === source.key);
  let tech = withFavorite093(base, system);
  if (choice && choice !== 'charge') {
    tech = grantRank(tech, choice, 'Quick to Master');
    if (!tech || !validateTechnique093(tech, system).ok) return { issue: 'Vantagem incompatível ou acima de 10 TP.' };
  }
  const required = Number(technician) + Number(!!selection.amplifier);
  if (choice === 'charge' && room <= required) return { issue: 'Limite de Energy Charges atingido.' };
  const charges = Math.min(Math.max(0, room), required + Number(choice === 'charge'));
  return { technician, charges, tech: selection.technicianIgnore ? { ...tech, disadvantages: [] } : tech };
}

export function technicianUnited093(system, ally, key) {
  if (!uses093(system) || !effectiveRacialTraitIds093(system).includes('r093_mutation_technician')
    || system.combatTabState?.resourceUsage?.encounter?.technicianUnited) return null;
  const technique = ally?.signatureTechniques?.find(t => 'tech_' + t.id === key);
  if (!technique) return null;
  const cost = techniqueKiCost093(technique, { system, ignoreDisadvantages: true });
  if (!cost.ok) return null;
  const tier = system.baseTier || 1;
  return { name: technique.name, ranks: tier,
    cost: attackKiWithBuffs(cost.finalKP * tier, cost.profileBaseKP * tier / 2, system.aptitudes, perfectKiControlTier093(system)),
    advantages: profileAdvantages093(technique, technique.advantages || []).map(a => a.name) };
}
