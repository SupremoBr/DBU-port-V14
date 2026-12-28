import { offerDemonTrigger093 } from "../../rules/demon-triggers-v093.mjs";
import { armsAttackAvailable } from "./combat/attack/effects.js";
import { primary, registerHudAttacks, requestHudAttack } from "./combat/attack/gm-request.js";
import { applyDimensionBladeWear093 } from "../../helpers/weapon-state.mjs";
import { validateActionUse } from "./action-economy.js";
import { dbuRunVisual } from "./combat/attack/visuals.js";
import { attackSources } from "./combat/attack/sources.js";
import { promptAttack } from "./combat/attack/dialog.js";
import { resolveAttackTargets } from "./combat/attack/targets.js";
import { attackSourceIssue, resolveAttackModifiers } from "./combat/attack/validation.js";
import { checkAttackCosts } from "./combat/attack/costs.js";
import { prepareAttackBonuses } from "./combat/attack/modifiers.js";
import { rollTrackerAttack } from "./combat/attack/tracker.js";
import { resolveAttackRolls } from "./combat/attack/rolls.js";
import { buildAttackReveal } from "./combat/attack/reveal.js";
import { buildAttackData, logAttack } from "./combat/attack/data.js";
import { prepareDefenseCard } from "./combat/attack/card.js";
import { publishAttack } from "./combat/attack/publish.js";

export { chooseAttackTargets } from "./combat/attack/targets.js";

export async function attack(context = {}) {
  const attackerToken =
    context?.attackerToken
    ?? context?.token
    ?? (context.actor ? context.actor.getActiveTokens?.()[0] : canvas.tokens.controlled[0]);

  if (!attackerToken) return ui.notifications.warn("Selecione o token atacante.");

  // A scene token is the authoritative Actor for linked and unlinked creatures.
  const actor = attackerToken.actor || context?.actor || context?.attacker;

  if (!actor) return ui.notifications.error("Actor atacante não encontrado.");

  if (!context?.__dbuaActionValidated) {
    const validation = validateActionUse(actor, {
      label: context?.dialogTitle || "Ataque",
      actionCost: 1,
      effectiveType: context?.effectiveType || "standard",
      attacking: true
    });
    if (!validation.ok) return null;
  }

  const explicitTargets = context?.targets ?? context?.targetTokens ?? null;
  const singleTarget = context?.target ?? context?.targetToken ?? null;
  const initialTargets = explicitTargets
    ? Array.from(explicitTargets)
    : singleTarget
      ? [singleTarget]
      : Array.from(game.user.targets);

  const sheet = actor.sheet;
  if (!sheet) return ui.notifications.error("Ficha não encontrada.");

  try {
    await sheet.getData();
  } catch (error) {
    console.error("DBU | Erro preparando ficha:", error);
    return ui.notifications.error("Erro preparando a ficha.");
  }

  const options = attackSources(actor, sheet, context);
  if (!options?.sources) return options;
  const choice = await promptAttack(actor, context, initialTargets, options);
  if (!choice?.selection) return choice;
  const issue = attackSourceIssue(actor, context, choice.source);
  if (issue) return ui.notifications.warn(issue);

  // Attacks with an area template can start without any selected targets.
  const targets = await resolveAttackTargets({
    actor, attackerToken, context, choice, initialTargets, hasExplicitTargets: !!(explicitTargets || singleTarget)
  });
  if (!targets?.targetTokens) return targets;

  return executeAttack(actor, attackerToken, sheet, context, choice, targets);
}

export function registerAttackRequests() {
  registerHudAttacks(executeAttack);
}

async function executeAttack(actor, attackerToken, sheet, context, choice, targets, requestId) {
  if (context.attackMode === "multipleArms" && (!armsAttackAvailable(actor) || !choice.source.key?.startsWith("ref_") ||
      choice.selection.calledShot || choice.selection.drainingAttack || choice.chargeReleaseActive)) {
    return ui.notifications.warn("Multiple Arms exige Basic Attack, 2 Counter Actions e um uso disponível nesta rodada.");
  }
  choice.trackerAttack = context.trackerAttack;
  const modifiers = resolveAttackModifiers(actor, choice, targets);
  if (!modifiers?.chosenDamageCategory) return modifiers;
  const costs = checkAttackCosts(actor, choice, modifiers);
  if (costs?.attackKiCost === undefined) return costs;
  // Keep validation feedback in the player's dialog. The GM repeats all
  // checks from the live actor before evaluating any dice or charging uses.
  if (!game.user.isGM && primary() && !context.trackerAttack) {
    return requestHudAttack(actor, attackerToken, choice, targets, context);
  }
  const bonuses = prepareAttackBonuses(choice);
  if (!bonuses?.preparedStrikeBonus) return bonuses;

  const tracker = await rollTrackerAttack({ actor, sheet, context, choice, modifiers, costs });
  if (!tracker?.reveal) return tracker;
  const { reveal, messageId } = tracker;
  const rolls = await resolveAttackRolls({ actor, sheet, choice, modifiers, bonuses, reveal });
  if (!rolls?.strikeRoll) return rolls;

  const updatedReveal = buildAttackReveal(reveal, choice, modifiers, rolls);
  const attackData = buildAttackData({
    actor, attackerToken, context, choice, targets, modifiers, costs, bonuses, rolls, messageId
  });
  const card = await prepareDefenseCard({
    actor, choice, targets, modifiers, costs, tracker, rolls, attackData, updatedReveal
  });
  if (game.user.isGM) card.flags.world.dbuGMDefense = true;
  if (requestId) {
    card.flags.world.dbuAttackRequestId = requestId;
    card.speaker = ChatMessage.getSpeaker({ actor, token: attackerToken.document });
  }
  const published = await publishAttack(actor, choice, modifiers, tracker, card, rolls.strikeRoll);
  if (published !== true) return published;

  if (attackData.profileRules093 && (attackData.profile === "Elemental (Wind)" || attackData.weaponCategory === "slashing")) {
    for (const target of new Set(targets.targetTokens.map(t => t.actor))) {
      if (!target?.isOwner || !target.system.combatTabState) continue;
      try { await declareSlashing(target, messageId); }
      catch (error) { console.warn("DBU | Slashing será aplicado na defesa", error); }
    }
  }
  const uses = { strike: rolls.strikeTrigger, wound: rolls.woundTrigger,
    technician: choice.use?.technician, enhanced: choice.selection.enhanced, combination: choice.selection.combination };
  const spent = Object.entries(uses).filter(([, used]) => used);
  const usesUpdate = Object.fromEntries(spent.map(([key]) =>
    [`system.rules093State.attackUses.${key}`, choice.blueprintRound]));
  if (modifiers.fighter) usesUpdate["system.rules093State.fighter.mode"] = "";
  if (choice.selection.explosiveCharge) usesUpdate["system.rules093State.holdingEffects.explosiveChargeRound"] = choice.blueprintRound;
  if (choice.selection.amplifier) usesUpdate["system.combatTabState.resourceUsage.encounter.signatureAmplifier"] = 1;
  if (choice.selection.technicianIgnore) usesUpdate["system.combatTabState.resourceUsage.encounter.technicianIgnore"] = 1;
  if (choice.selection.lastResort) usesUpdate["system.combatTabState.resourceUsage.encounter.lastResort"] = 1;
  if (Object.keys(usesUpdate).length) await actor.update(usesUpdate);
  await applyDimensionBladeWear093(actor, reveal.weaponId);
  if (!requestId) await dbuRunVisual(actor, attackerToken, targets.targetTokens, choice.source, attackData, choice.selected.visual);
  attackData.messageId = messageId;
  const demonTriggers = [
    offerDemonTrigger093(actor,"attack",choice.combat,`attack:${messageId}`),
    ...[...new Set(targets.targetTokens.map(token=>token.actor))].map(target =>
      offerDemonTrigger093(target,"defense",choice.combat,`defense:${messageId}`))
  ];
  void Promise.all(demonTriggers).catch(error=>console.warn("DBU | Pressure Check", error));
  logAttack(choice, modifiers, rolls);
  return attackData;
}

// Prepay this maneuver's defense stack. The defender consumes the marker
// instead of charging a second stack when resolving a pending Dodge.
export async function declareSlashing(target, id) {
  const state = target.system.combatTabState;
  const count = Number(state.roundDodgeCount || 0);
  const pending = count ? state.slashingDeclarations || [] : [];
  if (pending.includes(id)) return;
  await target.update({
    "system.combatTabState.roundDodgeCount": count + 1,
    "system.tracking.diminishingDefense": count + 1,
    "system.combatTabState.slashingDeclarations": [...pending, id]
  });
}
