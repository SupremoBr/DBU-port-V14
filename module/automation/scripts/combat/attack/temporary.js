import { CATALOGS_093 } from "../../../../rules/catalogs-v093.mjs";
import { profileAdvantages093 } from "../../../../rules/profiles-v093.mjs";
import { attackReferenceKiCost093, attackPowerShot093, validateTechnique093, withFavorite093 } from "../../../../rules/techniques-v093.mjs";
import { ignoresLongRange, talentActive } from "../../../../rules/character-options-v093.mjs";
import { uses093 } from "../../../../rules/v093.mjs";

export function savedRange(system, source) {
  return source?.key?.startsWith("ref_") ? Number(system.attackRefs?.[source.key.slice(4)]?.targetRange || 0) : 0;
}

// Only names travel over the socket. Each entry grants one rank for this use.
export function temporaryAttack(system, source, use, selection) {
  const names = selection.temporary || [];
  if (use.issue || (!names.length && !selection.enhanced)) return use;
  const signature = source.key.startsWith("tech_");
  const ref = !signature && source.key.startsWith("ref_") && system.attackRefs?.[source.key.slice(4)];
  const original = signature && system.signatureTechniques?.find(t => "tech_" + t.id === source.key);
  if (!uses093(system) || (!ref && !original) || (selection.enhanced && !signature))
    return {issue:"Ataque indisponível para vantagens temporárias."};
  const tech = ref ? {foundation:ref.foundation, profile:ref.profile, advantages:ref.grantedAdvantages || []}
    : use.tech || withFavorite093(original, system);
  const advantages = profileAdvantages093(tech, tech.advantages || []).map(row => ({...row}));
  if (ref) {
    const power = advantages.find(row => row.name === "Power Shot");
    if (power) power.ranks = Math.max(power.ranks || 1, ref.powerShot || 0);
    else if (ref.powerShot) advantages.push({name:"Power Shot", ranks:ref.powerShot});
    for (const row of advantages) row.freeRanks = row.ranks || 1;
  }
  for (const name of selection.enhanced ? [...names,"Power Shot"] : names) {
    const defs = CATALOGS_093.advantages;
    if (!Object.hasOwn(defs,name)) return {issue:"Vantagem desconhecida."};
    const prior = advantages.find(row => row.name === name);
    const ranks = prior ? Number(prior.ranks || 1) + 1 : 1;
    if (ranks > defs[name].maxRanks) return {issue:"Limite de ranks atingido para " + name + "."};
    const row = prior || {name, grantSource:"Temporária"};
    row.ranks = ranks;
    row.freeRanks = Number(row.freeRanks || 0) + 1;
    if (name === "Twin-Linked" && !prior) row.notes = selection.linkWound ? "Wound" : "Strike";
    if (!prior) advantages.push(row);
  }
  const candidate = {...tech, advantages};
  const validation = validateTechnique093(candidate,system);
  if (!validation.ok) return {issue:validation.issues.join(" ")};
  return ref ? {...use, ref:{...ref, grantedAdvantages:advantages}} : {...use, tech:candidate};
}

function adjusted(formula, amount) {
  return amount ? (formula || "1d10") + (amount > 0 ? "+" : "") + amount : formula;
}

export function applyAttackRange(actor, source, use, selection) {
  const s = actor.system;
  if (!uses093(s) || source.triggerIssue) return source;
  const threshold = Number(s.status?.longRangeNumeric || 9);
  const distance = savedRange(s,source);
  const long = selection.longRange ?? (distance >= threshold);
  const ref = source.key.startsWith("ref_") && s.attackRefs?.[source.key.slice(4)];
  const reach = 1 + Number(s.status?.meleeReach?.match(/\+(\d+)/)?.[1] || 0);
  const tier = s.tier || 1;
  const weapon = source.weaponId && actor.items?.get?.(source.weaponId);
  const ignore = ignoresLongRange(s, source.weaponCategory, weapon?.system.qualities);
  const penalty = long && !ignore ? 2 * (s.baseTier || 1) : 0;
  const targetRange = long ? Math.max(distance,threshold) : distance >= threshold ? 0 : distance;
  let strike = 0, wound = 0;
  if (ref && (use.ref || targetRange !== distance)) {
    // Recalculate instead of subtracting twice when Attack Ref has a saved distance.
    const attack = {...(use.ref || ref),targetRange};
    const context = {};
    actor.sheet._prepareAttackRefData(context, {...s, attackRefs:[attack]});
    const prep = context.attackRefs[0];
    source = {...source, strikeFormula:prep.strikeFormula, woundFormula:prep.woundFormula,
      advantages:profileAdvantages093(attack, attack.grantedAdvantages || []),
      powerShot:attackPowerShot093(attack),
      kiCost:attackReferenceKiCost093(attack,s,actor._getActiveAura?.(s),prep.selectedWeapon)};
  } else if (!ref && long) {
    const eyesight = Number(s.aptitudes?.longRangeCombatRollPenalty || 0);
    const longShot = targetRange >= 9 ? (source.advantages?.find(a=>a.name==="Long Shot")?.ranks || 0) * tier : 0;
    strike = longShot - penalty - eyesight + Number(s.equipmentFlags?.weaponLongRangeStrikeBonus?.[source.weaponId] || 0);
    wound = longShot - eyesight;
  }
  if (long && targetRange > reach) {
    const short = source.disadvantages?.find(a=>a.name==="Short Range");
    if (short?.ranks >= 2) return {...source,triggerIssue:"Short Range 2 exige alcance corpo a corpo."};
    if (short) { strike -= 2 * (s.baseTier || 1); wound -= 2 * (s.baseTier || 1); }
    if (source.foundation === "Energy" && talentActive(s,"r093_enhanced_shot",3)) wound += tier;
  }
  if (!long && !selection.temporary?.length) return source;
  const twin = source.advantages?.find(a=>a.name==="Twin-Linked");
  return {...source, longRange:long, rangePenalty:penalty,
    twinLinked:twin?.notes?.toLowerCase() || source.twinLinked,
    strikeFormula:adjusted(source.strikeFormula,strike), woundFormula:adjusted(source.woundFormula,wound)};
}
