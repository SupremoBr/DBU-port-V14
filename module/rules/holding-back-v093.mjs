import { talentActive } from "./character-options-v093.mjs";
import { holdingCount, hasHoldingForm, holdingForms, formGrade, holdingTransition } from "./holding-back-effects-v093.mjs";
import { Dialog } from "../helpers/foundry-compat.mjs";
import { inCombat093 } from "./actions-v093.mjs";
import { roundKey } from "./racial-resources-v093.mjs";
import { uses093 } from "./v093.mjs";

export const holdingBackCap = system => Math.max(1, Number(system.baseTier) || 1);
export const holdingBackStacks = holdingCount;

export function holdingBackAvailable(actor) {
  return uses093(actor.system) && (!inCombat093(actor)
    || actor.system.rules093State?.holdingBackRound !== roundKey(actor, game.combat));
}

export function slowStarterOpening(actor) {
  const combat = game.combat;
  return !!combat && combat.round === 1 && combat.turn === 0 && inCombat093(actor,combat)
    && talentActive(actor.system,"slow_starter",3)
    && actor.system.rules093State?.holdingEffects?.openingCombat !== combat.id;
}

export async function promptHoldingBack(actor, {opening = false, revealed = false} = {}) {
  const allowed = () => revealed
    ? !!inCombat093(actor) && actor.system.rules093State?.holdingEffects?.revealedFreeRound === roundKey(actor, game.combat)
    : opening ? slowStarterOpening(actor) : holdingBackAvailable(actor);
  if (!(actor.isOwner || game.user.isGM) || !allowed()) return;
  const round = inCombat093(actor) ? roundKey(actor, game.combat) : "";
  const before = holdingBackStacks(actor.system);
  const canIncrease = !hasHoldingForm(actor.system,"allOut") &&
    !(hasHoldingForm(actor.system,"connoisseur") && actor.system.rules093State?.holdingEffects?.revealed > 0);
  const cap = canIncrease ? holdingBackCap(actor.system) : before;
  const selected = await Dialog.wait({
    title:opening ? "Slow Starter · Se contendo fora de sequência" : "Se contendo · Holding Back",
    content:`<div class="dbua-system-dialog-content"><label>Stacks a manter
      <select id="dbu-holding-back">${Array.from({length:cap+1}, (_, n) => `<option value="${n}" ${n === before ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <p>Cada stack reduz o Tier atual em 1. No máximo de stacks, o Tier fica em 1 e os Combat Rolls sofrem −1(bT).</p></div>`,
    buttons:{
      apply:{label:"Aplicar",callback:html=>Number(html.find("#dbu-holding-back").val())},
      cancel:{label:"Cancelar",callback:()=>null}
    },
    default:"apply",
    close:()=>null
  });
  if (!Number.isInteger(selected) || selected === before || selected < 0 || selected > cap ||
      holdingBackStacks(actor.system) !== before || !allowed() ||
      round !== (inCombat093(actor) ? roundKey(actor, game.combat) : "")) return;
  const current = actor.system.transformations || [];
  const suppressed = current.find(row => row.active && row.catalogKey === holdingForms.suppressed);
  let rows = current;
  if (suppressed && formGrade(suppressed) > selected) {
    const grade = selected ? await Dialog.wait({
      title:"Suppressed Evolution · Escolher Grade",
      content:`<label>Grade <select id="dbu-suppressed-grade">${Array.from({length:selected},(_,i)=>`<option>${i+1}</option>`).join("")}</select></label>`,
      buttons:{accept:{label:"Aplicar",callback:html=>Number(html.find("#dbu-suppressed-grade").val())},
        cancel:{label:"Cancelar",callback:()=>null}},
      close:()=>null
    }) : 0;
    if (!Number.isInteger(grade) || grade > selected || (selected && grade < 1)
      || holdingBackStacks(actor.system) !== before || !allowed()
      || round !== (inCombat093(actor) ? roundKey(actor, game.combat) : "")) return;
    rows = (actor.system.transformations || []).map(row=>row.id === suppressed.id
      ? {...row, active:grade > 0, gradeOrStacks:grade ? String(grade) : row.gradeOrStacks} : row);
  }
  return actor.update({
    ...(rows !== current ? {"system.transformations":rows} : {}),
    ...holdingTransition(actor.system, selected, rows, true),
    "system.tracking.holdingBackStacks":selected,
    ...(revealed ? {"system.rules093State.holdingEffects.revealedFreeRound": ""} : opening ? {"system.rules093State.holdingEffects.openingCombat":game.combat.id} : round ? {"system.rules093State.holdingBackRound":round} : {})
  });
}
