import { explosiveCharge093 } from "../../../../rules/holding-back-effects-v093.mjs";
import { fighterAttack } from "./effects.js";
import { leadUpIssue } from "./lead-up.js";
import { attackOptions } from '../../../../rules/character-options-v093.mjs';
import { combatBlueprint093, hasUncannyMonster093 } from "../../../../rules/bio-android-v093.mjs";
import { roundKey } from "../../../../rules/racial-resources-v093.mjs";
import { punchingSizeLead093 } from "../../../../rules/size-v093.mjs";
import { surgingCharge093 } from "../../../../rules/states-v093.mjs";
import { attackWeapon093 } from "../../../../helpers/weapon-state.mjs";
import { inCombat093 } from "../../../../rules/actions-v093.mjs";
import { validFoundation } from "../../../../rules/profiles-v093.mjs";
import { uses093 } from "../../../../rules/v093.mjs";
import { chargeLimit093, withFavorite093, validateTechnique093, validateTechniqueUsage093, signatureUseIssue093, mandatoryChargeReleaseUses093, concentratedStrikeCharge093 } from "../../../../rules/techniques-v093.mjs";
import { validateActionUse } from "../../action-economy.js";
import { dbuNormalizeDamageCategory } from "./common.js";

export function attackSourceIssue(actor, context, source) {
  if (source.triggerIssue) return source.triggerIssue;
  if (uses093(actor.system) && source.key?.startsWith("ref_")) {
    const ref = actor.system.attackRefs?.[Number(source.key.slice(4))];
    if (ref && !validFoundation(ref.profile, ref.foundation)) return "Selecione um Profile compatível com a Foundation.";
    const issue = ref && attackWeapon093(actor, ref).issue;
    if (issue) return issue;
  }
  if (uses093(actor.system) && source.key?.startsWith("tech_")) {
    const technique = (actor.system.signatureTechniques || []).find(t => "tech_"+t.id === source.key);
    if (technique) {
      const validation = validateTechnique093(withFavorite093(technique, actor.system), actor.system);
      if (!validation.ok) return validation.issues.join("; ");
      const restriction = signatureUseIssue093(actor, source.ignoreDisadvantages ? { ...technique, disadvantages: [] } : technique, { chargeUses: mandatoryChargeReleaseUses093(actor, source.key) });
      if (restriction) return restriction;
      if (inCombat093(actor, context.combat)) {
        const tracker = context.trackerAttack;
        const current = actor.system.combatTabState?.rounds?.at(-1);
        const row = current?.actions?.[tracker?.actionIndex];
        const excludeIndex = tracker && current?.roundNumber === tracker.roundNum && row?.type === "attack" && row.source === source.key
          ? tracker.actionIndex : -1;
        const usage = validateTechniqueUsage093(actor, technique, { excludeIndex });
        if (!usage.ok) return usage.reason;
      }
    }
  }
  return null;
}

export function resolveAttackModifiers(actor, choice, targets) {
  const { tier, blueprintRound, selection, source, adaptStrike } = choice;
  const { targetTokens, areaSpec, areaEnabled } = targets;
  const issue = leadUpIssue(actor, choice, targetTokens);
  if (issue) return ui.notifications.warn(issue);
  const available = attackOptions(actor.system, choice.selected?.source || source, blueprintRound);
  if ((selection.lastResort && !available.lastResort) || (selection.enhanced && !available.enhanced) || (selection.combination && !available.combination)) {
    return ui.notifications.warn("Efeito indisponível para este ataque ou já usado nesta rodada.");
  }
  const originalDamageCategory = dbuNormalizeDamageCategory(source.damageCat);
  let chosenDamageCategory = dbuNormalizeDamageCategory(
    selection.damageCategory || originalDamageCategory
  );
  const damageCategoryAdjusted = chosenDamageCategory !== originalDamageCategory;

  const focusCharge = surgingCharge093(actor.system, source);
  const concentratedCharge = uses093(actor.system)
    ? concentratedStrikeCharge093(actor.system, source, areaEnabled, targetTokens.length, focusCharge) : 0;
  const blueprintCharge = selection.blueprintAggressor ? 1 : 0;
  if (blueprintCharge && (adaptStrike < 2 || roundKey(actor, choice.combat) !== blueprintRound ||
      combatBlueprint093(actor.system, blueprintRound) !== "Genetic Aggressor")) {
    return ui.notifications.warn("Combat Blueprint exige 2 ou mais Adaptation Points em Strike e está limitado a um uso por rodada.");
  }
  const explosive = selection.explosiveCharge ? explosiveCharge093(actor,blueprintRound) : 0;
  if (selection.explosiveCharge && !explosive) return ui.notifications.warn("Explosive Power já foi usado nesta rodada.");
  const extra = explosive + focusCharge + concentratedCharge + blueprintCharge + (choice.use?.charges || 0);
  const bonusCharges = uses093(actor.system) && source.key?.startsWith("tech_")
    ? Math.min(extra, Math.max(0, chargeLimit093(actor.system, source.key, source.profile) - (source.energyCharges || 0))) : extra;
  let calledStrikePenalty = 0;
  let calledWoundBonus = 0;
  if (selection.calledShot) {
    if (areaEnabled || areaSpec.isAoE || targetTokens.length !== 1 || !selection.calledLocation) return ui.notifications.warn("Called Shot exige um ataque sem área, um alvo e o local visado.");
    if (actor.system.combatTabState?.rounds?.at(-1)?.actions?.some(row => row.dbuCalledShot)) return ui.notifications.warn("Called Shot já usado nesta rodada.");
    if (!validateActionUse(actor, { label: "Called Shot + Ataque", actionCost: 2, attacking: true }).ok) return;
    const difference = punchingSizeLead093(targetTokens[0].actor, actor, "up");
    const precision = source.weaponCategory === "precision";
    calledStrikePenalty = (difference >= 2 ? 0 : 2 * tier) - (precision ? tier : 0);
    calledWoundBonus += (difference >= 2 ? difference * tier : 0) + (precision ? 2 * tier : 0);
    chosenDamageCategory = chosenDamageCategory === "Standard" ? "Direct" : "Lethal";
  }
  const wager = Number(selection.wager || 0);
  const drainingRound = roundKey(actor, choice.combat);
  const draining = !!selection.drainingAttack;
  if (draining) {
    const signature = source.key.startsWith("tech_") && source.advantages?.some(row => row.name === "Drain Life");
    const basic = source.key.startsWith("ref_") && !source.weaponId && !areaEnabled && !areaSpec.isAoE && !wager && targetTokens.length === 1;
    if (!hasUncannyMonster093(actor.system) || source.foundation !== "Physical" || (!basic && !signature)) {
      return ui.notifications.warn("Draining Attack exige Basic Attack Physical desarmado, sem área ou Wager, ou uma técnica Physical com Drain Life.");
    }
    if (actor.system.rules093State?.drainingAttackRound === drainingRound) return ui.notifications.warn("Draining Attack já usado nesta rodada.");
    const extraCost = 2 + Number(selection.calledShot);
    if (!validateActionUse(actor, { label: "Draining Attack", actionCost: extraCost, attacking: true }).ok) return;
    chosenDamageCategory = chosenDamageCategory === "Standard" ? "Direct" : "Lethal";
  }
  const fighter = fighterAttack(actor, targetTokens);
  if (fighter === "wound") {
    calledWoundBonus += 3 * tier;
    chosenDamageCategory = chosenDamageCategory === "Standard" ? "Direct" : "Lethal";
  }
  return {
    fighter, originalDamageCategory, chosenDamageCategory, damageCategoryAdjusted, concentratedCharge,
    blueprintCharge, bonusCharges, calledStrikePenalty, calledWoundBonus, wager, drainingRound, draining
  };
}
