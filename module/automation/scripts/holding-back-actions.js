import { activeCombatForActor, currentRoundData, standardActionBudget, validateActionUse } from "./action-economy.js";
import { powerUp } from "./standard-actions/power-up.js";
import { transformation } from "./transformations.js";
import { isOwnTurn093 } from "../../rules/actions-v093.mjs";
import { talentActive } from "../../rules/character-options-v093.mjs";
import { Dialog } from "../../helpers/foundry-compat.mjs";
import { holdingCount, holdingCountForRules, holdingPath, holdingState, patienceSpend, holdingForms, hasHoldingForm, holdingTransition } from "../../rules/holding-back-effects-v093.mjs";
import { luckyRoll } from "./core/lucky-roll.js";
import { sendLocalRoll } from "../../helpers/roll-origin.mjs";

export async function useWarmUp(actor) {
  if (!talentActive(actor.system,"r093_warm_up") || !holdingCountForRules(actor.system) || holdingState(actor.system).warmUsed) return;
  const fight = activeCombatForActor(actor)?.combat;
  if (!fight || !isOwnTurn093(actor,fight) || standardActionBudget(actor).remaining < 1 ||
    !validateActionUse(actor,{label:"Warm Up",notify:false}).ok) {
    return ui.notifications.warn("Warm Up exige 1 Ação Padrão disponível no seu turno.");
  }
  const {cts,round} = currentRoundData(actor);
  round.actions.push({type:"standard", dbuStandardKey:"warmUp", actionCost:1, description:"Warm Up"});
  return actor.update({"system.combatTabState":cts,[holdingPath+".warmUsed"]:true,[holdingPath+".warmTurns"]:2});
}

export async function useStoredPatience(actor) {
  if (!holdingState(actor.system).patiencePending || !talentActive(actor.system,"conserving_strength",2)) return;
  return actor.update(patienceSpend(actor.system));
}

export async function useSlowStarterLegend(actor) {
  const state = holdingState(actor.system);
  if (!state.legendPending || state.legendUsed || holdingCount(actor.system) || !activeCombatForActor(actor)
      || !talentActive(actor.system,"slow_starter",4)) return;
  const {tier,level} = actor.system;
  const roll = await new Roll(`${2*(tier || 1)}d10+${level || 1}`).evaluate();
  await luckyRoll(actor,roll,"Legend Realized");
  if (!holdingState(actor.system).legendPending || holdingCount(actor.system)) return;
  const {lifePoints,kiPool} = actor.system;
  await actor.update({
    "system.lifePoints.value":Math.min(lifePoints.max,lifePoints.value+roll.total),
    "system.kiPool.value":Math.min(kiPool.max,kiPool.value+roll.total),
    [holdingPath+".legendUsed"]:true,[holdingPath+".legendPending"]:false
  });
  await sendLocalRoll(roll,{speaker:ChatMessage.getSpeaker({actor}),flavor:"Slow Starter · Legend Realized"});
}

const followUps = {
  warmPending:{name:"Warm Up", both:true, used:"warmFollowed"},
  restrainedPending:{name:"Unleash Your Power",both:true},
  relaxedPending:{name:"Relaxed Warrior",form:holdingForms.relaxed},
  explosivePending:{name:"Explosive Power",form:holdingForms.explosive},
  explosiveRelease:{name:"Explosive Power · Liberar poder",used:"explosiveUsed"}
};
const resolving = new WeakSet();

export async function useHoldingFollowUp(actor, key) {
  const followUp = followUps[key];
  if (!followUp || !holdingState(actor.system)[key] || resolving.has(actor)) return;
  resolving.add(actor);
  try {
    const choice = followUp.both ? await Dialog.wait({
      title:followUp.name,
      content:"<p>Escolha a manobra fora de sequência.</p>",
      buttons:{
        power:{label:"Power Up",callback:()=>"power"},
        transform:{label:"Transformation",callback:()=>"transform"},
        cancel:{label:"Cancelar",callback:()=>null}
      },
      close:()=>null
    }) : "transform";
    if (!choice || !holdingState(actor.system)[key]) return;
    if (key === "explosiveRelease" && (actor.system.transformations || []).some(row=>row.active && row.catalogKey===holdingForms.explosive)) {
      const leave = await Dialog.confirm({title:followUp.name,content:"<p>Sair de Explosive Power para transformar fora de sequência?</p>"});
      if (!leave || !await transformation({actor, revertCatalogKey:holdingForms.explosive})) return;
    }
    const context = {actor,holdingFollowUp:key,effectiveType:"out-of-sequence",__dbuaActionValidated:true,
      requiredCatalogKey:followUp.form};
    const result = choice === "power" ? await powerUp(context) : await transformation(context);
    if (!result || (choice === "power" && !result.gain)) return;
    await actor.update({
      [holdingPath+"."+key]:false,
      ...(followUp.used ? {[holdingPath+"."+followUp.used]:true} : {})
    });
  } finally {
    resolving.delete(actor);
  }
}

export async function useRevealedIgnore(actor) {
  const state = holdingState(actor.system);
  const id = activeCombatForActor(actor)?.combat;
  const key = id && `${id.id}:${id.round}`;
  if (!key || !state.revealedOffer || state.revealedRound === key || !state.revealed) return;
  return actor.update({[holdingPath+".revealedOffer"]:false,[holdingPath+".revealedRound"]:key,
    [holdingPath+".revealedIgnore"]:true});
}

export async function releaseEnthusiast(actor) {
  const canRelease = () => {
    const system = actor.system;
    return hasHoldingForm(system,"enthusiast") && isOwnTurn093(actor) && holdingCountForRules(system)>0
      && holdingState(system).enthusiastOffer && !holdingState(system).enthusiastUsed;
  };
  if (!canRelease()) return;
  const confirmed = await Dialog.confirm({title:"Combat Enthusiast",
    content:"<p>Remover todos os stacks de Holding Back para obter 10 no dado de Stress Test até o fim do próximo turno?</p>"});
  if (!confirmed || !canRelease()) return;
  await actor.update({...holdingTransition(actor.system,0),"system.tracking.holdingBackStacks":0,
    [holdingPath+".enthusiastOffer"]:false,[holdingPath+".enthusiastUsed"]:true,[holdingPath+".enthusiastTurns"]:2});
}
