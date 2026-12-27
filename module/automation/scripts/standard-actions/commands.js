import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { turnId093 } from "../../../rules/priority-maneuvers-v093.mjs";
import { uses093, kiCostTier } from "../../../rules/v093.mjs";
import { requestGM, userOwnsActor } from "./authority.js";
import {
  actorFromContext, esc, gridDistanceSquares, num, postRuleCard, roundUses, targetOne,
  tokenFromContext
} from "./core.js";
import { actorInActiveCombat, recordStandardAction, standardActionBudget } from "./economy.js";
import { registerExploitPending } from "./exploit.js";
import { commandTargets, executeLinked } from "./linked.js";
import { ask } from "./priority.js";

export function applyLinked(data,user) {
  return executeLinked(data,user,{gridDistanceSquares,registerExploitPending,postRuleCard,userOwnsActor});
}

export async function linked(context,key) {
  const actor = context.actor;
  const packet = {key,tokenId:tokenFromContext(context,actor)?.id,scene:canvas.scene.id,turn:turnId093()};
  if (!packet.tokenId || !actorInActiveCombat(actor)) return ui.notifications.warn("Selecione o token em combate.");
  if (key === "command") {
    packet.ids = await commandTargets(actor);
    if (!packet.ids?.length) return;
  } else if (key === "powerDrain") {
    if (roundUses(actor,key)) return ui.notifications.warn("Power Drain já usado nesta rodada.");
    packet.actions = await ask("Power Drain",`<p>Confirme que possui acesso à manobra. Por ação, drene ${Math.ceil(actor.system.status.might/2)} LP e Ki do alvo agarrado.</p><label>Ações<select id="amount"><option>1</option><option>2</option><option>3</option></select></label>`,h=>Number(h.find("#amount").val()));
    if (!packet.actions) return;
  } else {
    const target = targetOne(context,"Blockade");
    if (!target) return;
    packet.targetId = target.id;
    packet.moveId = target.actor.system.combatTabState?.rounds?.at(-1)?.actions?.findLast(r=>r.dbuStandardKey==="movement")?.moveId;
    if (!packet.moveId || !await ask("Blockade",`<p>Contestar o movimento de ${esc(target.actor.name)}? 1 Counter e ${2 * kiCostTier(actor.system)} Ki.</p>`,()=>true)) return ui.notifications.info("Blockade não iniciado. Marque um alvo que declarou Movement.");
  }
  if (game.user.isGM) return applyLinked(packet,game.user);
  const response = await requestGM("dbuaLinkedRequest",packet);
  if (!response.ok) ui.notifications.warn(response.error);
}

export async function command(context = {}) {
  if (uses093(context.actor.system)) return linked(context,"command");
  const actor = actorFromContext(context);
  if (!actor) return ui.notifications.warn("DBU Command: selecione seu personagem.");
  if (roundUses(actor, "command") > 0) return ui.notifications.warn(`${actor.name}: Command já usado neste Round.`);
  const commandBudget = standardActionBudget(actor);
  const actions = await Dialog.wait({
    title: `${actor.name} — Command`,
    content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span>Command Maneuver</span><span>1/Round</span></div><div class="combat-panel-body"><div class="form-group"><label>Actions gastas</label><input id="dbua-command-actions" type="number" min="1" step="1" value="1"></div><p class="notes">A atribuição das Actions aos Minions permanece assistida. Economia permissiva: contador base ${commandBudget.spent}/${commandBudget.limit}; o módulo não bloqueia Actions extras.</p></div></div></div>`,
    buttons: { use: { label: "Declarar", callback: html => Math.max(1, Math.trunc(num(html.find("#dbua-command-actions").val(), 1))) }, cancel: { label: "Cancelar", callback: () => null } },
    default: "use", close: () => null
  }, { width: 500, classes: ["dbu-old", "sheet", "dbua-system-dialog"] });
  if (!actions) return null;
  await recordStandardAction(actor, { type: "command", dbuStandardKey: "command", actionCost: actions, kiCost: 0, description: `Command — ${actions} Actions (assistido)` });
  return postRuleCard(actor, "Command Maneuver", `Standard · 1/Round · <b>${actions} Action${actions === 1 ? "" : "s"}</b>. Para cada Action gasta, escolha 1 de seus Minions: ele recebe 2 Actions para o próximo turno. Um Minion não pode possuir mais de 2 Actions e não pode ser alvo de Command novamente até o início do seu próximo turno. <br><br><b>v1.8.1:</b> gasto registrado; a atribuição aos Minions permanece assistida.`);
}
