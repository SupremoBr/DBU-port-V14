import { movementBlocked093, turnId093 } from "../../../rules/priority-maneuvers-v093.mjs";
import { actorFromContext, esc, postRuleCard, roundUses, tokenFromContext } from "./core.js";
import { recordStandardAction, validateActionUse } from "./economy.js";
import { validateGrappleMovement } from "./grapple-state.js";
import { costUpdate } from "./priority.js";
import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { uses093, kiCostTier } from "../../../rules/v093.mjs";

function count(value) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(0, Math.floor(number)) : 0;
}

export function calculateMovement(system, { squares, rapid = false, discount = 0 } = {}) {
  const normal = count(system?.status?.normalSpeed ?? system?.speed?.normal);
  const boosted = Math.max(normal, count(system?.status?.boostedSpeed ?? system?.speed?.boosted));
  const tier = kiCostTier(system);
  const distance = Number(squares);
  const valid = Number.isInteger(distance) && distance > 0 && distance <= boosted;
  const currentRules = uses093(system);
  const boostedMovement = distance > normal;
  const speedCost = boostedMovement ? (currentRules ? 3 * tier : 3 * (distance - normal)) : 0;
  const rapidCost = currentRules && rapid ? 2 * tier : 0;
  const cost = valid ? Math.max(0, speedCost + rapidCost - count(discount) - count(system?.aptitudes?.slowStarterKiReduction)) : null;
  return { normal, boosted, distance, valid, boostedMovement, rapidCost, cost };
}

export function openMovementCalculator(actor, title, grappleWarning = "", outOfSequence = false) {
  const { normal, boosted } = calculateMovement(actor.system);
  const read = html => calculateMovement(actor.system, {
    squares: html.find("#dbua-move-squares").val(),
    rapid: html.find("#dbua-move-rapid").prop("checked"),
    discount: html.find("#dbua-move-discount").val()
  });
  return Dialog.wait({
    title,
    content: `<div class="dbua-sheet-content">
      <p>Normal Speed <b>${normal}</b> · Boosted Speed <b>${boosted}</b> quadrados</p>
      <div class="form-group dbua-dialog-field">
        <label for="dbua-move-squares">Distância em quadrados</label>
        <input type="number" id="dbua-move-squares" min="1" max="${boosted}" step="1" value="${normal || (boosted > 0 ? 1 : 0)}">
      </div>
      ${uses093(actor.system) ? `<div class="form-group">
        <label><input type="checkbox" id="dbua-move-rapid"> Rapid Movement (+2(T) Ki)</label>
      </div>` : ""}
      <div class="form-group dbua-dialog-field">
        <label for="dbua-move-discount">Desconto de Ki aplicável</label>
        <input type="number" id="dbua-move-discount" min="0" step="1" value="0">
      </div>
      <p id="dbua-move-cost" role="status"></p>
      ${grappleWarning ? `<p class="notes">${grappleWarning}</p>` : ""}
      <p class="notes">${uses093(actor.system) ? "Ki debitado ao confirmar. Aguarde Blockade antes de mover o token." : "Movimento do token e pagamento de Ki manuais."}</p>
    </div>`,
    buttons: {
      record: { label: "Registrar movimento", callback: read },
      close: { label: "Fechar", callback: () => null }
    },
    default: "record",
    close: () => null,
    render: html => {
      const refresh = () => {
        const result = read(html);
        html.find("#dbua-move-cost").text(result.valid
          ? `${result.boostedMovement ? "Boosted Speed" : "Normal Speed"} · ${result.cost} Ki · ${outOfSequence ? "fora de sequência" : "1 ação"}`
          : result.boosted ? `Informe de 1 a ${result.boosted} quadrados.` : "O personagem está sem deslocamento.");
        html.find('button[data-button="record"]').prop("disabled", !result.valid);
      };
      html.find("input").on("input change", refresh);
      refresh();
    }
  }, { width: 430 });
}

// Resolve only a live declaration owned by the mover. Blockade removes the row.
export async function finishMovement(token, id, turn, pick, onLeave) {
  const actor = token?.actor;
  if (!actor?.isOwner) return;
  const row = () => actor.system.combatTabState?.rounds?.at(-1)?.actions?.findLast(a=>a.dbuStandardKey==='movement');
  const valid = () => row()?.moveId === id && !row().finished && row().moveTurn === turn()
    && row().tokenUuid === token.document.uuid && row().originX === token.document.x && row().originY === token.document.y;
  if (!valid()) return ui.notifications.warn('Movimento encerrado, bloqueado ou token já deslocado.');
  const point = await pick({prompt:'Clique na casa de destino do Movement.'});
  if (!point || !valid()) return;
  const grid = canvas.grid.size;
  const x = Math.round((point.x - token.w/2)/grid)*grid;
  const y = Math.round((point.y - token.h/2)/grid)*grid;
  const center = {x:x+token.w/2,y:y+token.h/2};
  const distance = Math.max(Math.abs(x-token.document.x),Math.abs(y-token.document.y))/grid;
  if (!distance || distance > row().distance || !canvas.dimensions.rect.contains(center.x,center.y)
      || token.checkCollision(center,{type:'move',mode:'any'})) return ui.notifications.warn('Destino bloqueado ou fora do deslocamento declarado. Escolha outra casa.');
  const rounds = foundry.utils.deepClone(actor.system.combatTabState.rounds);
  const action = rounds.at(-1).actions.find(a=>a.moveId===id);
  action.finished = true;
  const origin = {x:token.center.x,y:token.center.y};
  if (!await token.document.update({x,y})) return;
  await actor.update({'system.combatTabState.rounds':rounds});
  await onLeave(token,origin,center,action);
}

export async function movement(context = {}) {
  const actor = actorFromContext(context);
  if (!actor) return ui.notifications.warn("DBU Movement: selecione seu personagem.");
  const current = uses093(actor.system);
  const blocked = () => movementBlocked093(actor) || roundUses(actor,"movement") >= 2;
  if (current && blocked()) return ui.notifications.warn("Movement bloqueado neste turno ou já usado duas vezes na rodada.");
  if (!validateActionUse(actor,{label:"Movement",movement:true,timingOverride:context.suddenStop}).ok) return;
  const grappleGate = validateGrappleMovement({ actor, token: tokenFromContext(context, actor), kind: "movement" });
  if (!grappleGate.ok && !grappleGate.requiresClash) return ui.notifications.warn(grappleGate.message);
  const result = await openMovementCalculator(actor, `${esc(actor.name)} — Movement`, grappleGate.requiresClash ? esc(grappleGate.message) : "", context.suddenStop);
  if (!result?.valid) return null;
  const rapid = result.rapidCost > 0;
  if (current) {
    if (blocked()) return ui.notifications.warn("Movement indisponível.");
    const cost = context.suddenStop ? 0 : 1;
    const label = `Movement · ${result.distance} quadrados · ${result.cost} Ki${rapid ? " · Rapid" : ""}`;
    const token = tokenFromContext(context,actor);
    const doc = token?.document || token;
    const moveId = foundry.utils.randomID();
    const update = costUpdate(actor,"movement",label,cost,result.cost,cost ? "standard" : "out-of-sequence",
      {moveId, moveTurn:turnId093(),rapid,distance:result.distance,tokenUuid:doc?.uuid,originX:doc?.x,originY:doc?.y});
    if (!await actor.update(update)) return;
    const move = grappleGate.requiresClash ? "<br>Resolva o Might Clash do Grapple antes de mover os tokens manualmente." : doc?.id && turnId093() ? `<button type="button" data-dbu-finish-move="${moveId}" data-token-id="${doc.id}">Escolher destino</button>` : "";
    return postRuleCard(actor,"Movement",`${label} · ${cost} ação. Aguarde Blockade antes de mover o token. Para interceptar, marque ${esc(actor.name)} e use Blockade.${rapid ? " +1(T) em Strike neste turno e Dodge contra Exploit deste movimento." : ""}${move}`);
  }
  const description = `Movement · ${result.distance} quadrado(s) · ${result.cost} Ki (pagamento manual)${rapid ? " · Rapid Movement" : ""}`;
  await recordStandardAction(actor, { type: "movement", dbuStandardKey: "movement", actionCost: 1, kiCost: 0, description });
  return postRuleCard(actor, "Movement Maneuver", `1 ação · <b>${result.distance} quadrado(s)</b> · <b>${result.cost} Ki</b>
    ${rapid ? "<br>Rapid Movement · +1(T) em Strike até o fim do turno e em Dodge contra Exploit provocado por este movimento." : ""}
    <br>Ao sair do alcance corpo a corpo de um oponente, verifique Exploit.
    ${grappleGate.requiresClash ? `<br>${esc(grappleGate.message)}` : ""}`);
}
