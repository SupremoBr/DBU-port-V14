import { hasUncannyMonster093 } from './bio-android-v093.mjs';
import { racialPassiveBonuses093 } from "./racial-passives-v093.mjs";
import { perfectKiControlTier093 } from "./transformation-aspects-v093.mjs";
import { adversaryRound093 } from "./adversaries-v093.mjs";
import { attackWeapon093 } from '../helpers/weapon-state.mjs';
import { SUPER_PROFILES_093, superProfileKiUnits093 } from "./super-profiles-v093.mjs";
import { limitedMartialPower, martialEnergyCharges, martialLevel } from './path-to-power-v093.mjs';
import { isLegacyLimitBreakType, modifierPointCost, techniqueCapUsage093, techniquePointCap, techniquePointCost, techniqueBaseKiUnits } from './v093.mjs';
import { PROFILES_093, validFoundation, profileAdvantages093 } from './profiles-v093.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { talentPassiveBonus093 } from './talent-passives-v093.mjs';
import { attackKiWithBuffs } from '../helpers/custom-buffs.mjs';
import { isNullStage093 } from './majin-transformations-v093.mjs';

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
  const tiring = (aura?.disadvantages || []).filter(row => row.name === 'Tiring')
    .reduce((total, row) => total + (row.ranks || 1), 0);
  const efficiency = grantedAdvantageRanks093(attack, 'Efficiency');
  const legacyFist = (system.talents || []).includes('supreme_fist') && attack.foundation === 'Physical' && !weapon;
  const weaponDiscount = weapon?.system.weaponCategory === 'efficient' || (attack.foundation === 'Magic' && system._magicStaff093) ? 2 * tier : 0;
  const base = legacyFist ? Math.max(0, profileCost - 2 * tier) : profileCost;
  return attackKiWithBuffs(base - weaponDiscount + (tiring - 4 * efficiency) * tier, profileCost / 2, system.aptitudes, perfectKiControlTier093(system));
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
export function techniqueKiCost093(technique, { usageDiscount = 0, usageSurcharge = 0, system } = {}) {
  technique = martialTechnique(technique, system);
  const validation = validateTechnique093(technique, system);
  if (!validation.ok) return { ...validation, finalKP: null, profileBaseKP: null, kpCost: null, tpFull: techniquePointCost(technique, { includeFreeTP: false }), kpReduction: 0, kpIncrease: 0 };
  const profile = PROFILES_093[technique.profile];
  const profileBaseKP = profile.kpCost + superProfileKiUnits093(technique);
  const tpFull = techniquePointCost(technique, { includeFreeTP: false });
  const kpCost = techniqueBaseKiUnits(technique, profileBaseKP);
  const efficiency = (technique.advantages || []).filter(a => a.name === 'Efficiency').reduce((n, a) => n + 4 * (a.ranks || 1), 0);
  const inefficiency = (technique.disadvantages || []).filter(a => a.name === 'Inefficiency').reduce((n, a) => n + 4 * (a.ranks || 1), 0);
  const creationKP = Math.max(profileBaseKP, kpCost - efficiency + inefficiency);
  const physicalDiscount = technique.foundation === 'Physical' ? talentPassiveBonus093(system, 'physicalSignatureKiDiscount') : 0;
  const advantages = profileAdvantages093(technique, technique.advantages || []);
  const backFlipDiscount = ['Back Flip', 'Charging Assault'].every(name => advantages.some(row => row.name === name)) ? 1 : 0;
  const discount = Math.max(0, Number(usageDiscount) || 0) + (profile.signatureKiDiscount || 0) + physicalDiscount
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
