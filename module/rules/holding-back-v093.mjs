import { Dialog } from "../helpers/foundry-compat.mjs";
import { inCombat093 } from "./actions-v093.mjs";
import { roundKey } from "./racial-resources-v093.mjs";
import { uses093 } from "./v093.mjs";

export const holdingBackCap = system => Math.max(1, Number(system.baseTier) || 1);
export const holdingBackStacks = system => Math.min(holdingBackCap(system), Math.max(0, Math.trunc(Number(system.tracking?.holdingBackStacks) || 0)));

export function holdingBackAvailable(actor) {
  return uses093(actor.system) && (!inCombat093(actor)
    || actor.system.rules093State?.holdingBackRound !== roundKey(actor, game.combat));
}

export async function promptHoldingBack(actor) {
  if (!(actor.isOwner || game.user.isGM) || !holdingBackAvailable(actor)) return;
  const round = inCombat093(actor) ? roundKey(actor, game.combat) : "";
  const before = holdingBackStacks(actor.system);
  const cap = holdingBackCap(actor.system);
  const selected = await Dialog.wait({
    title:"Se contendo · Holding Back",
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
      holdingBackStacks(actor.system) !== before || !holdingBackAvailable(actor) ||
      round !== (inCombat093(actor) ? roundKey(actor, game.combat) : "")) return;
  return actor.update({
    "system.tracking.holdingBackStacks":selected,
    ...(round ? {"system.rules093State.holdingBackRound":round} : {})
  });
}
