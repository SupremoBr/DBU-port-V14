import { uses093 } from "./v093.mjs";
import { talentActive } from "./character-options-v093.mjs";

export const holdingForms = {
  allOut:"r093_all_out_form_all_out_form", hidden:"r093_hidden_beast_hidden_beast",
  restrained:"r093_self_restraint_restrained_form", base:"r093_self_restraint_base_form",
  suppressed:"r093_suppressed_evolution_suppressed_evolution", larva:"r093_larva_form_larva_form",
  relaxed:"r093_relaxed_warrior_relaxed_warrior", explosive:"r093_explosive_power_explosive_power",
  enthusiast:"r093_combat_enthusiast_combat_enthusiast", connoisseur:"r093_combat_connoisseur_combat_connoisseur"
};

export const holdingPath = "system.rules093State.holdingEffects";
export const holdingState = system => system.rules093State?.holdingEffects || {};
export const hasHoldingForm = (system, key) => uses093(system) && (system.transformations || [])
  .some(row => row.active && row.catalogKey === holdingForms[key]);
export const formGrade = form => Math.max(1, Number(String(form.gradeOrStacks || "").match(/\d+/)?.[0]) || 1);
const requirement = form => Number(String(form.tierRequirement || "").match(/\d+/)?.[0]) || 0;
export const holdingCount = system => Math.min(Math.max(1, Number(system.baseTier) || 1),
  Math.max(0, Math.trunc(Number(system.tracking?.holdingBackStacks) || 0)));
// Revealed also changes whether a rule considers the character to possess stacks.
export const holdingCountForRules = system => uses093(system) && holdingState(system).revealedIgnore
  ? 0 : holdingCount(system);
export const effectiveHoldingCount = system => uses093(system) && holdingState(system).warmTurns > 0
  ? 0 : holdingCountForRules(system);
const patience = system => Math.max(0, Number(system.tracking?.patienceStacks) || 0);
const recover = (pool, amount) => Math.min(pool?.max || 0, (pool?.value || 0) + amount);
const tier = system => system.baseTier || 1;

export function holdingEntryIssue(system, row) {
  if (!uses093(system)) return "";
  const stacks = holdingCountForRules(system);
  if ([holdingForms.restrained, holdingForms.hidden].includes(row.catalogKey) && !stacks)
    return "Esta Form exige pelo menos um stack de Holding Back.";
  if (row.catalogKey === holdingForms.relaxed && stacks) return "Relaxed Warrior exige zero stacks de Holding Back.";
  if (row.catalogKey === holdingForms.suppressed && stacks < formGrade(row))
    return "Suppressed Evolution exige pelo menos um stack de Holding Back por Grade.";
  return "";
}

export function patienceSpend(system) {
  return {
    "system.tracking.patienceStacks":0,
    "system.kiPool.value":recover(system.kiPool, 2 * tier(system) * patience(system)),
    [holdingPath+".patiencePending"]:false
  };
}

export function holdingRoundUpdates(system, key) {
  const state = holdingState(system);
  if (state.patienceRound === key || !talentActive(system,"r093_reserved_combatant")) return {};
  const conserving = talentActive(system,"conserving_strength",3);
  const canGain = holdingCountForRules(system) || (conserving && !(system.transformations || []).some(row=>row.active && requirement(row)>=4));
  if (!canGain) return {};
  return {
    [holdingPath+".patienceRound"]:key,
    "system.tracking.patienceStacks":Math.min(talentActive(system,"conserving_strength") ? 15 : 10, patience(system)+1)
  };
}

export function holdingTransition(system, next, rows = system.transformations || [], maneuver = false) {
  const before = holdingCount(system);
  const state = holdingState(system);
  const updates = {};
  let forms = rows;
  if (maneuver && before !== next && (system.transformations || []).some(row=>row.catalogKey === holdingForms.explosive && !row.active)) {
    updates[holdingPath+".explosivePending"] = true;
  }
  if (maneuver && before !== next && hasHoldingForm(system,"relaxed")) {
    forms = forms.map(row=>row.catalogKey === holdingForms.relaxed ? {...row,active:false} : row);
    updates[holdingPath+".explosivePending"] = true;
  }
  if (maneuver && next < before && hasHoldingForm(system,"connoisseur")) {
    const gain = before-next;
    updates[holdingPath+".revealed"] = (state.revealed || 0) + gain;
    updates[holdingPath+".revealedOffer"] = true;
    updates["system.lifePoints.value"] = recover(system.lifePoints, 3*tier(system)*gain);
    updates["system.kiPool.value"] = recover(system.kiPool, 3*tier(system)*gain);
  }
  if (before && !next) {
    if (talentActive(system,"slow_starter",4) && !state.legendUsed) updates[holdingPath+".legendPending"] = true;
    if (talentActive(system,"r093_warm_up",2) && !state.warmFollowed) updates[holdingPath+".warmPending"] = true;
    if (!state.patienceUsed && talentActive(system,"r093_reserved_combatant",2) && patience(system)) {
      updates[holdingPath+".patienceUsed"] = true;
      if (talentActive(system,"conserving_strength",2)) updates[holdingPath+".patiencePending"] = true;
      else Object.assign(updates, patienceSpend({...system,kiPool:{...system.kiPool,value:updates["system.kiPool.value"] ?? system.kiPool?.value}}));
    }
    if (hasHoldingForm(system,"relaxed") || rows.some(row=>row.catalogKey===holdingForms.relaxed && !row.active))
      updates[holdingPath+".relaxedPending"] = true;
    if (hasHoldingForm(system,"restrained")) {
      forms = forms.map(row=>row.catalogKey===holdingForms.restrained ? {...row,active:false} : row);
      updates[holdingPath+".restrainedPending"] = true;
    }
    if (hasHoldingForm(system,"explosive") && !state.explosiveUsed)
      updates[holdingPath+".explosiveRelease"] = before;
  }
  if (forms !== rows) updates["system.transformations"] = forms;
  return updates;
}

export function holdingFormEntryUpdates(system, rows) {
  const entered = rows.filter(row=>row.active && !(system.transformations || []).some(old=>old.active && old.id===row.id));
  const updates = {};
  if (entered.some(row=>row.catalogKey===holdingForms.allOut) && holdingCount(system)) {
    updates["system.tracking.holdingBackStacks"] = 0;
    Object.assign(updates, holdingTransition(system,0,rows));
  }
  if (entered.some(row=>row.catalogKey===holdingForms.explosive))
    updates[holdingPath+".explosion"] = 3 * holdingCountForRules(system);
  if (entered.some(row=>requirement(row)>=4) && patience(system) && talentActive(system,"conserving_strength",4))
    Object.assign(updates,patienceSpend(system));
  return updates;
}

export function explosiveCharge093(actor, round) {
  return hasHoldingForm(actor.system,"explosive") && round && holdingState(actor.system).explosiveChargeRound !== round
    ? Math.max(1, Math.floor(holdingCountForRules(actor.system)/2)) : 0;
}

export function holdingTurnUpdates(system, phase) {
  if (!uses093(system)) return {};
  const state = holdingState(system);
  if (phase === "end") return {
    ...(state.warmTurns > 0 ? {[holdingPath+".warmTurns"]:state.warmTurns-1} : {}),
    ...(state.enthusiastTurns > 0 ? {[holdingPath+".enthusiastTurns"]:state.enthusiastTurns-1} : {}),
    ...(state.enthusiastOffer ? {[holdingPath+".enthusiastOffer"]:false} : {})
  };
  // Revealed ends at the start of the turn, so start-of-turn effects see the restored stacks.
  const stacks = holdingCount(system);
  const amount = stacks * Number(hasHoldingForm(system,"restrained")) * 2
    + Number(stacks > 0 && hasHoldingForm(system,"enthusiast")) * 2
    + Number(stacks > 0 && hasHoldingForm(system,"explosive")) * 3;
  return {
    ...(amount ? {"system.kiPool.value":recover(system.kiPool, amount*tier(system))} : {}),
    ...(stacks && hasHoldingForm(system,"enthusiast") && !state.enthusiastUsed
      ? {[holdingPath+".enthusiastOffer"]:true} : {}),
    ...(state.revealedIgnore ? {[holdingPath+".revealedIgnore"]:false} : {}),
    ...(hasHoldingForm(system,"explosive") || state.explosion ? {
      [holdingPath+".explosion"]:hasHoldingForm(system,"explosive") ? 3*stacks : 0
    } : {})
  };
}

export function stressBaseDie(system) {
  return uses093(system) && holdingState(system).enthusiastTurns > 0 ? "10" : "1d10";
}

export function availableRevealed(actor, round) {
  const state = holdingState(actor.system);
  return hasHoldingForm(actor.system,"connoisseur") && round && state.revealedSpendRound !== round
    ? Math.max(0, Number(state.revealed) || 0) : 0;
}
