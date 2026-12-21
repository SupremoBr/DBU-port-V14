import { createLocalRollCard } from "../../../helpers/roll-origin.mjs";
import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { rollBreakdownHTML } from "../../../helpers/roll-breakdown.mjs";
import { shinjinFocus093 } from "../../../rules/bio-android-v093.mjs";
import { uses093 } from "../../../rules/v093.mjs";
import { readAutomationFlag } from "../../package.mjs";
import { areEnemies as areTeamEnemies } from "../combat-teams.js";
import { ACTION_WINDOW_DIALOG_OPTIONS, renderActionWindow } from "../ui/action-windows.js";
import { gmOrOwnerSetFlag, gmOrOwnerUpdate } from "./authority.js";
import { syncGeneratedBuff } from "./buffs.js";
import {
  MODULE_ID, RECOVERY_BUFF_MARKER, STATE_FLAG, actorFromContext, baseTier, canControl,
  collectModifiers, combatantForActor, esc, getCurrentRoundData, gridDistanceSquares, num,
  roundTrackingMeta, roundUses, tokenFromContext
} from "./core.js";
import { actorInActiveCombat, standardActionBudget } from "./economy.js";
import { registerExploitPending } from "./exploit.js";
import { conditionRecovery } from "./priority.js";
import { spectatorSupport } from "./spectator.js";

export function recoveryState(actor) {
  return readAutomationFlag(actor, STATE_FLAG)?.combatRecovery || null;
}

export async function combatRecovery(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Combat Recovery: selecione seu personagem.");
  if (!actorInActiveCombat(actor)) return ui.notifications.warn(`${actor.name}: Combat Recovery só pode ser usado durante um Encounter ativo.`);
  if (roundUses(actor, "combatRecovery") > 0) return ui.notifications.warn(`${actor.name}: Combat Recovery já usado neste Round.`);

  const bt = baseTier(actor);
  const modifiers = collectModifiers(actor, "combatRecovery");
  const minimum = shinjinFocus093(actor.system)?.recovery ? 1 : 2;
  const minActions = Math.max(minimum, Math.trunc(num(modifiers.minActions, minimum)));
  const budget = standardActionBudget(actor, { limitBonus: num(modifiers.actionLimitBonus, 0) });
  const configuredMaximum = Number.isFinite(Number(modifiers.maxActions))
    ? Math.max(minActions, Math.trunc(Number(modifiers.maxActions)))
    : uses093(actor.system) ? 3 : null;
  const actionLimitAttr = configuredMaximum != null ? `max="${configuredMaximum}"` : "";

  const windowContent = renderActionWindow({
    actorName:actor.name,actionName:"COMBAT RECOVERY",icon:"fas fa-heart-pulse",
    portrait:actor.img,type:"STANDARD MANEUVER",
    description:"Dedique Actions à recuperação de LP e Ki; ao fazê-lo, sua defesa fica reduzida até o próximo turno.",
    status:"Disponível durante Encounter",statusTone:"green",cost:`Mínimo ${minActions} Actions`,
    usage:"1 vez por Round",conditions:"Encounter ativo",
    current:[
      {label:"Vida atual",value:`${Math.max(0,num(actor.system?.lifePoints?.value,0))}/${Math.max(0,num(actor.system?.lifePoints?.max,0))}`,icon:"fas fa-heart"},
      {label:"Ki atual",value:`${Math.max(0,num(actor.system?.kiPool?.value,0))}/${Math.max(0,num(actor.system?.kiPool?.max,0))}`,icon:"fas fa-bolt"},
      {label:"Actions registradas",value:`${budget.spent}/${budget.limit}`,icon:"fas fa-running"}
    ],
    effects:[
      {label:"Por Action",value:`1d10 × bT (${bt}d10) LP e Ki`,icon:"fas fa-dice"},
      {label:"Defesa temporária",value:"−1(T) por Action",tone:"orange",icon:"fas fa-shield-alt"},
      {label:"Exploit",value:"Oponentes a até 8 Squares",icon:"fas fa-exclamation-triangle"}
    ],
    preview:[
      {label:"Actions deste uso",valueHTML:`<strong data-dbua-recovery-actions>${minActions}</strong>`,icon:"fas fa-hourglass-half"},
      {label:"Dados para LP e Ki",valueHTML:`<strong data-dbua-recovery-dice>${minActions*bt}d10</strong>`,tone:"orange",icon:"fas fa-dice-d20"},
      {label:"Penalidade Defense",valueHTML:`<strong data-dbua-recovery-defense>−${minActions}(T)</strong>`,icon:"fas fa-shield-alt"}
    ],
    extra:`<div class="dbua-aw-formrow"><label for="dbua-recovery-actions">Actions gastas</label>
      <input id="dbua-recovery-actions" type="number" min="${minActions}" ${actionLimitAttr} step="1" value="${minActions}"></div>
      <label class="dbua-aw-checkbox"><input id="dbua-recovery-condition" type="checkbox">
      Condition Recovery (não recuperar LP)</label>
      ${uses093(actor.system) ? '<label class="dbua-aw-checkbox"><input id="dbua-spectate" type="checkbox"> Spectate · gastar ações restantes após a recuperação</label>' : ''}`,
    notes:[
      "1d10(bT) LP e Ki por Action; a pool aumenta conforme as Actions gastas.",
      "Defense −1(T) por Action até o início do próximo turno.",
      "O uso provoca Exploit para oponentes a até 8 Squares.",
      "Condition Recovery · Steadfast 6+ para remover uma condição ou stack por ação.",
      "O módulo registra Actions, mas efeitos especiais podem modificar o custo permitido."
    ],
    help:"O resultado da recuperação depende da rolagem; a prévia mostra os dados, não promete um valor fixo de LP ou Ki."
  });
  const result = await Dialog.wait({
    title: `${actor.name} — Combat Recovery`,
    content:windowContent,
    render:html=>{
      const input=html.find("#dbua-recovery-actions");
      const update=()=>{
        let count=Math.max(minActions,Math.trunc(num(input.val(),minActions)));
        if(configuredMaximum!=null)count=Math.min(count,configuredMaximum);
        html.find("[data-dbua-recovery-actions]").text(count);
        html.find("[data-dbua-recovery-dice]").text(`${count*bt}d10`);
        html.find("[data-dbua-recovery-defense]").text(`−${count}(T)`);
      };
      input.on("input change",update);
      update();
    },
    buttons: {
      use: { icon: '<i class="fas fa-heart-pulse"></i>', label: "Recuperar", callback: html => {
        let actions = Math.max(minActions, Math.trunc(num(html.find("#dbua-recovery-actions").val(), minActions)));
        if (configuredMaximum != null) actions = Math.min(actions, configuredMaximum);
        return { actions, spectate: !!html.find("#dbua-spectate").prop("checked"), condition: !!html.find("#dbua-recovery-condition").prop("checked") };
      } },
      cancel: { label: "Cancelar", callback: () => null }
    },
    default: "use", close: () => null
  }, ACTION_WINDOW_DIALOG_OPTIONS);
  if (!result) return null;

  const actions = result.actions;
  if (!Number.isInteger(actions) || actions < minActions || (configuredMaximum && actions > configuredMaximum)) return ui.notifications.warn("Número de ações inválido.");
  const remaining = standardActionBudget(actor).remaining - actions;
  if (result.spectate && remaining < 1) return ui.notifications.warn("Spectate exige pelo menos uma ação restante.");
  const recovered = result.condition && uses093(actor.system) ? await conditionRecovery(actor, actions) : null;
  // DBU 0.9.2: 1d10(bT) usa o dado uma vez por Base Tier.
  // Para N Actions, portanto, a pool é N × bT dados d10.
  if (roundUses(actor,"combatRecovery")) return;
  const recoveryFormula = `${actions * bt}d10`;
  const lpRoll = result.condition ? null : await (new Roll(recoveryFormula)).evaluate();
  const kiRoll = await (new Roll(recoveryFormula)).evaluate();
  const lpBefore = Math.max(0, num(actor.system?.lifePoints?.value, 0));
  const lpMax = Math.max(0, num(actor.system?.lifePoints?.max, lpBefore));
  const kiBefore = Math.max(0, num(actor.system?.kiPool?.value, 0));
  const kiMax = Math.max(0, num(actor.system?.kiPool?.max, kiBefore));
  const lpGain = lpRoll ? Math.max(0, num(lpRoll.total, 0)) : 0;
  const kiGain = Math.max(0, num(kiRoll.total, 0));
  const lpAfter = Math.min(lpMax, lpBefore + lpGain);
  const kiAfter = Math.min(kiMax, kiBefore + kiGain);
  const actualLp = lpAfter - lpBefore;
  const actualKi = kiAfter - kiBefore;
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({
    type: "combat-recovery",
    dbuStandardKey: "combatRecovery",
    ...roundTrackingMeta(actor),
    actionCost: actions,
    kiCost: 0,
    description: `Combat Recovery — ${actions} Actions${result.condition ? " · Condition Recovery" : ""}`,
    dbuRecoveredLp: actualLp,
    dbuRecoveredKi: actualKi,
    dbuConditionRecovery: !!result.condition
  });

  const buffs = syncGeneratedBuff(actor.system?.customBuffs, RECOVERY_BUFF_MARKER, {
    effect: "Defense Value",
    T: -actions,
    name: "Combat Recovery (DBU Automation)"
  });
  const combat = game.combat;
  const combatant = combatantForActor(actor, combat);
  const sourceToken = tokenFromContext(context, actor);
  const exploitOpponents = [];
  const exploitSeen = new Set();
  for (const token of (canvas?.tokens?.placeables || [])) {
    if (!token?.actor || token.actor.id === actor.id) continue;
    if (!areTeamEnemies(sourceToken, token, combat)) continue;
    if (gridDistanceSquares(sourceToken, token) > 8.001) continue;
    if (exploitSeen.has(token.actor.id)) continue;
    exploitSeen.add(token.actor.id);
    exploitOpponents.push({
      actorId: token.actor.id,
      actorName: String(token.actor.name || token.name || "Oponente"),
      tokenId: token.id || token.document?.id || null
    });
  }
  const exploitOpponentIds = exploitOpponents.map(entry => entry.actorId);
  const exploitOpponentNames = exploitOpponents.map(entry => entry.actorName);
  const flag = {
    active: true,
    actions,
    recoveredLp: actualLp,
    recoveredKi: actualKi,
    conditionRecovery: !!result.condition, removed: recovered?.removed || [],
    exploitPending: true,
    exploitOpponentIds,
    exploitOpponentNames,
    usedRound: num(combat?.round, 0),
    combatantId: combatant?.id || null,
    createdAt: Date.now()
  };

  if (result.spectate) round.actions.push({type:"standard",dbuStandardKey:"spectate",actionCost:remaining,description:"Spectate",kiCost:0});
  if (recovered) cts.dotStacks = recovered.dot;
  await actor.update({
    ...(result.spectate ? {"system.rules093State.spectator":game.combat.id} : {}),
    ...(recovered?.removed.length ? {"system.conditions":recovered.rows} : {}),
    "system.lifePoints.value": lpAfter,
    "system.kiPool.value": kiAfter,
    "system.customBuffs": buffs,
    "system.combatTabState": cts,
    [`flags.${MODULE_ID}.${STATE_FLAG}.combatRecovery`]: flag
  });
  for (const opponentId of exploitOpponentIds) {
    const opponentToken = (canvas?.tokens?.placeables || []).find(token => token?.actor?.id === opponentId) || null;
    if (!opponentToken?.actor) continue;
    await registerExploitPending(opponentToken.actor, {
      sourceActor: actor,
      sourceToken,
      recipientToken: opponentToken,
      reason: "Combat Recovery em até 8 Squares"
    });
  }

  try {
    if (lpRoll && game.dice3d) await game.dice3d.showForRoll(lpRoll, game.user, true);
    if (game.dice3d) await game.dice3d.showForRoll(kiRoll, game.user, true);
  } catch { /* Optional Dice So Nice animation. */ }

  await createLocalRollCard(kiRoll, {
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-heart-pulse"></i> ${esc(actor.name)} — Combat Recovery</span></h3><div class="dbu-card-body"><div class="dbu-attack-meta"><span class="dbu-meta-chip">Standard · ${actions} Actions</span><span class="dbu-meta-chip">1/Round</span><span class="dbu-meta-chip">Defense −${actions}(T)</span></div><div class="dbu-defend-guide">${result.condition ? `<b>Condition Recovery declarado.</b> LP não foi recuperado. ${recovered ? "Steadfast " + recovered.total + (recovered.passed ? " · sucesso · removidos: " + (recovered.removed.map(r=>esc(r.id)).join(", ") || "nenhum") : " · falha") : "Resolva Steadfast."}` : `LP <b>${lpBefore} → ${lpAfter}</b> (+${actualLp})${rollBreakdownHTML([lpRoll], lpRoll.total)}`}<br>Ki <b>${kiBefore} → ${kiAfter}</b> (+${actualKi})${rollBreakdownHTML([kiRoll], kiRoll.total)}<br><b>Exploit:</b> ${exploitOpponentIds.length ? `${exploitOpponentIds.length} oponente(s) em até 8 Squares foram registrados como elegíveis.<br><b>Quem pode usar Exploit:</b> ${exploitOpponentNames.map(name => esc(name)).join(", ")}` : `nenhum oponente elegível foi detectado em até 8 Squares`}. A resposta será automatizada na camada Counter.</div></div></div>`
  });
  if (result.spectate) await spectatorSupport(actor);
  return flag;
}

export async function expireRecoveryAtTurnStart(combat, changes) {
  if (!foundry.utils.hasProperty(changes || {}, "turn") && !foundry.utils.hasProperty(changes || {}, "round")) return;
  const active = combat?.combatant;
  const actor = active?.actor;
  if (!actor) return;
  const rec = recoveryState(actor);
  if (!rec?.active) return;
  const nowRound = num(combat.round, 0);
  if (nowRound <= num(rec.usedRound, 0)) return;
  const buffs = syncGeneratedBuff(actor.system?.customBuffs, RECOVERY_BUFF_MARKER, { effect: "Defense Value", T: 0, name: "Combat Recovery (DBU Automation)" });
  await gmOrOwnerUpdate(actor, { "system.customBuffs": buffs });
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.combatRecovery`, { ...rec, active: false, expiredAt: Date.now() });
}
