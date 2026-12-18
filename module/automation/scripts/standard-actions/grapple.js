import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { sizeLead } from "../../../rules/size-v093.mjs";
import { readAutomationFlag } from "../../package.mjs";
import { ACTION_WINDOW_DIALOG_OPTIONS, renderActionWindow } from "../ui/action-windows.js";
import { gmOrOwnerSetFlag, isPrimaryGM, primaryGM, requestGM } from "./authority.js";
import {
  evaluateGrappleCheck, preparedDodge, preparedStrike, resolvePendingClash, startNativeClash
} from "./clash.js";
import {
  STATE_FLAG, actorFromContext, canControl, currentGrapple, esc, getCurrentRoundData, grappleActor,
  gridDistanceSquares, meleeSquares, num, participantFromGrapple, participantRef, postRuleCard,
  resolveParticipantActor, roundTrackingMeta, roundUses, targetOne, tier, tokenFromContext
} from "./core.js";
import { economyConditionActive as conditionActive } from "./economy.js";
import { endGrapple } from "./grapple-state.js";

function tailEligible(actor) {
  const text = JSON.stringify(actor?.system || {}).toLowerCase();
  return /tail attack|tail_attack/.test(text) || (/saiyan/.test(text) && /tail/.test(text));
}

export async function grapple(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Grapple: selecione seu personagem.");
  if (currentGrapple(actor)) return ui.notifications.warn(`${actor.name} já está em um Grapple.`);
  if (roundUses(actor, "grapple") > 0) return ui.notifications.warn(`${actor.name}: Grapple já usado neste Round.`);
  const targetToken = targetOne(context, "Grapple");
  if (!targetToken) return null;
  const target = targetToken.actor;
  if (sizeLead(target, actor) >= 3) return ui.notifications.warn("Gigantic Grip: alvo grande demais para Grapple.");
  const actorToken = tokenFromContext(context, actor);
  if (gridDistanceSquares(actorToken, targetToken) > meleeSquares(actor) + 0.001) return ui.notifications.warn(`${target.name} está fora do Melee Range.`);
  if (currentGrapple(target)) {
    await postRuleCard(actor, "Grappling a Grapple", "O alvo já está em um Grapple. Pela 0.9.2, primeiro é necessário um Might Clash contra o Grappler atual. A cadeia completa será habilitada quando o módulo de movimento/Instant estiver integrado; esta tentativa não foi executada.");
    return null;
  }

  const strike = await preparedStrike(actor);
  const canTail = tailEligible(target);
  const choice = await Dialog.wait({
    title: `${actor.name} — Grapple`,
    content: renderActionWindow({
      actorName: actor.name, actionName: "GRAPPLE", type: "STANDARD MANEUVER",
      icon: "fas fa-hand-rock", portrait: actor.img,
      description: "Inicie o Grapple contra o alvo selecionado. O Clash e a resposta do defensor usam o fluxo existente.",
      status: "ALVO VÁLIDO", cost: "1 Action · 0 Ki", usage: "1/Round",
      conditions: "Melee Range",
      current: [
        { label: "Alvo", value: target.name, icon: "fas fa-crosshairs" },
        { label: "Distância", value: `${gridDistanceSquares(actorToken, targetToken)} Squares`, icon: "fas fa-ruler" },
        { label: "Alcance corpo a corpo", value: `${meleeSquares(actor)} Squares`, icon: "fas fa-hand-rock" }
      ],
      effectTitle: "GRAPPLE CHECK",
      effects: [
        { label: "Disputa", value: "Strike vs Strike / Dodge", icon: "fas fa-dice" },
        { label: "Fórmula preparada", value: strike.formula || "1d10", icon: "fas fa-dice-d20" },
        { label: "Critical Target", value: strike.ct ?? 10, icon: "fas fa-bullseye" }
      ],
      preview: [
        { label: "Custo de Ki", value: "0 KP" },
        { label: "Penalidade opcional", valueHTML: '<span data-dbua-grapple-penalty>Não aplicada</span>' }
      ],
      notes: [
        "Vencer pode estabelecer o Grapple; perder concede Exploit ao defensor.",
        "Tail Restraint, quando disponível, impõe −2(T) no check e bloqueia Tail Attack durante o Grapple."
      ],
      extra: canTail ? '<section class="dbua-aw-grapple-options"><label class="dbua-aw-checkbox"><input id="dbua-tail" type="checkbox"> Aplicar Tail Restraint (−2(T))</label></section>' : "",
      help: "Cancelar não inicia o Clash e não registra Action."
    }),
    render: html => {
      html.find("#dbua-tail").on("change", () => {
        const checked = !!html.find("#dbua-tail").prop("checked");
        html.find("[data-dbua-grapple-penalty]").text(checked ? `−${2 * tier(actor)} no Strike` : "Não aplicada");
        html.find("[data-dbua-aw-status]").text(checked ? "TAIL RESTRAINT" : "ALVO VÁLIDO");
      });
    },
    buttons: { use: { label: "Grapple", callback: html => ({ tail: !!html.find("#dbua-tail").prop("checked") }) }, cancel: { label: "Cancelar", callback: () => null } }, default: "use", close: () => null
  }, ACTION_WINDOW_DIALOG_OPTIONS);
  if (!choice) return null;

  const penalty = choice.tail ? 2 * tier(actor) : 0;
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "grapple", dbuStandardKey: "grapple", ...roundTrackingMeta(actor), actionCost: 1, kiCost: 0, description: `Grapple → ${target.name}${choice.tail ? " · Tail Restraint" : ""}` });
  await actor.update({ "system.combatTabState": cts });
  return startNativeClash(actor, target, {
    type: "grapple",
    option: choice.tail ? "tail" : "init",
    label: `${choice.tail ? "Grapple — Tail Restraint" : "Grapple Check"} → ${target.name}`,
    formula: penalty ? `${strike.formula}-${penalty}` : strike.formula,
    ct: strike.ct,
    responderKind: "strike-or-dodge",
    note: `${target.name} deve responder. ${choice.tail ? `Tail Restraint: −${penalty} no Strike do Grappler.` : "Win: Grapple estabelecido; lose: Exploit para o alvo."}`
  }, { kind: "grapple-init", tail: !!choice.tail, initiator: participantRef(actor, actorToken), target: participantRef(target, targetToken) });
}

export async function launch(context = {}) {
  const actor = actorFromContext(context);
  const gr = currentGrapple(actor);
  if (!actor || !gr || gr.role !== "grappler") return ui.notifications.warn("Launch só pode ser usado pelo Grappler.");
  if (roundUses(actor, "launch") > 0) return ui.notifications.warn(`${actor.name}: Launch já usado neste Round.`);
  const target = grappleActor(gr, "grappled");
  if (!target) return ui.notifications.warn("Grappled não encontrado.");
  const strike = await preparedStrike(actor);
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "launch", dbuStandardKey: "launch", ...roundTrackingMeta(actor), actionCost: 1, kiCost: 0, description: `Launch → ${target.name}` });
  await actor.update({ "system.combatTabState": cts });
  return startNativeClash(actor, target, {
    type: "grapple", option: "launch", label: `Launch → ${target.name}`, formula: strike.formula, ct: strike.ct, responderKind: "strike-or-dodge",
    note: `Win: você PODE encerrar o Grapple para lançar ${target.name} até ${Math.max(0, num(actor.system?.status?.might, 0))} Squares. Lose: ${target.name} escapa.`
  }, { kind: "launch", initiator: participantFromGrapple(gr, "grappler"), target: participantFromGrapple(gr, "grappled") });
}

export async function pin(context = {}) {
  const actor = actorFromContext(context);
  const gr = currentGrapple(actor);
  if (!actor || !gr || gr.role !== "grappler") return ui.notifications.warn("Pin só pode ser usado pelo Grappler.");
  if (roundUses(actor, "pin") > 0) return ui.notifications.warn(`${actor.name}: Pin já usado neste Round.`);
  const target = grappleActor(gr, "grappled");
  if (sizeLead(target, actor) >= 3) return ui.notifications.warn("Gigantic Grip: alvo grande demais para Pin.");
  if (!target) return ui.notifications.warn("Grappled não encontrado.");
  const might = Math.max(0, num(actor.system?.status?.mightForClashes ?? actor.system?.status?.might, 0));
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "pin", dbuStandardKey: "pin", ...roundTrackingMeta(actor), actionCost: 1, kiCost: 0, description: `Pin → ${target.name}` });
  await actor.update({ "system.combatTabState": cts });
  return startNativeClash(actor, target, {
    type: "grapple", option: "pin-dbua", label: `Pin → ${target.name}`, formula: `1d10+${might}`, ct: 10, responderKind: "might",
    note: "Might Clash. Win: Pinned enquanto durar este Grapple. Lose: o Grappled escapa."
  }, { kind: "pin", initiator: participantFromGrapple(gr, "grappler"), target: participantFromGrapple(gr, "grappled") });
}

export async function completeLaunch(context = {}) {
  const actor = actorFromContext(context);
  const ready = readAutomationFlag(actor, `${STATE_FLAG}.launchReady`);
  const gr = currentGrapple(actor);
  if (!actor || !ready?.active || !gr?.active || gr.role !== "grappler") return ui.notifications.warn("Nenhum Launch aguardando conclusão.");
  const target = grappleActor(gr, "grappled") || game.actors?.get?.(ready.targetId);
  const choice = await Dialog.wait({
    title: `${actor.name} — Concluir Launch`,
    content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-rocket"></i> Launch venceu</span><span>continuação</span></div><div class="combat-panel-body"><p>Você venceu o Grapple Check contra <b>${esc(target?.name || "Grappled")}</b>.</p><p>Pela 0.9.2, você <b>pode</b> encerrar o Grapple para lançar o alvo até <b>${Math.max(0, num(ready.maxSquares, 0))} Squares</b>, ou manter o Grapple.</p></div></div></div>`,
    buttons: {
      throw: { icon: '<i class="fas fa-rocket"></i>', label: "Lançar e encerrar Grapple", callback: () => "throw" },
      keep: { icon: '<i class="fas fa-hand-rock"></i>', label: "Manter Grapple", callback: () => "keep" }
    },
    default: "throw", close: () => null
  }, { width: 520, classes: ["dbu-old", "sheet", "dbua-system-dialog"] });
  if (!choice) return null;
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.launchReady`, null);
  if (choice === "keep") {
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Launch:</b> ${esc(actor.name)} venceu o Check, mas escolheu <b>manter o Grapple</b>.</div></div></div>` });
    return { launched: false, kept: true };
  }
  await endGrapple(gr);
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Launch:</b> ${esc(actor.name)} encerra o Grapple e lança ${esc(target?.name || "o alvo")} até <b>${Math.max(0, num(ready.maxSquares, 0))} Squares</b> em uma direção escolhida. <b>Posicione o token manualmente</b>; Walls e Collision continuam sob controle do mapa/ARC nesta versão de teste.</div></div></div>`
  });
  return { launched: true, maxSquares: Math.max(0, num(ready.maxSquares, 0)), target };
}

export async function escapePin(context = {}) {
  const actor = actorFromContext(context);
  const gr = currentGrapple(actor);
  if (!actor || !gr?.active || gr.role !== "grappled" || !gr.pinned || !conditionActive(actor, "pinned")) return ui.notifications.warn("Escape Pinned só aparece enquanto você estiver Pinned neste Grapple.");
  const grappler = grappleActor(gr, "grappler");
  if (!grappler) return ui.notifications.warn("Grappler não encontrado.");
  if (roundUses(actor, "escapePin") > 0) return ui.notifications.warn(`${actor.name}: sua Action deste Round para escapar de Pinned já foi usada.`);
  const might = Math.max(0, num(actor.system?.status?.mightForClashes ?? actor.system?.status?.might, 0));
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "escape-pin", dbuStandardKey: "escapePin", ...roundTrackingMeta(actor), actionCost: 1, kiCost: 0, description: `Escape Pinned → ${grappler.name}` });
  await actor.update({ "system.combatTabState": cts });
  return startNativeClash(actor, grappler, {
    type: "grapple", option: "escape-pin-dbua", label: `Escape Pinned → ${grappler.name}`, formula: `1d10+${might}`, ct: 10, responderKind: "might",
    note: "Pinned: gaste 1 Action e vença o Might Clash para remover Pinned. O Grapple continua."
  }, { kind: "escape-pin", initiator: participantFromGrapple(gr, "grappled"), target: participantFromGrapple(gr, "grappler") });
}

export async function beginTurnGrappleEscape(combat, changes = {}) {
  if (!foundry.utils.hasProperty(changes, "turn") && !foundry.utils.hasProperty(changes, "round")) return null;
  const authority = primaryGM();
  const active = combat?.combatant;
  const grappled = active?.actor;
  if (!grappled || (authority ? !isPrimaryGM() : !grappled.isOwner)) return null;
  const grapple = currentGrapple(grappled);
  if (!grapple?.active || grapple.role !== "grappled") return null;
  const cursor = `${combat.id}:${num(combat.round, 0)}:${num(combat.turn, 0)}`;
  if (grapple.escapeAttemptCursor === cursor) return null;
  const grappler = grappleActor(grapple, "grappler");
  if (!grappler) {
    console.error("DBU Standard | Grappler não encontrado no escape automático", grapple);
    return null;
  }

  const challengerRoll = await evaluateGrappleCheck(grappled, await preparedStrike(grappled), grappler);
  const pendingId = foundry.utils.randomID(14);
  const all = foundry.utils.deepClone(readAutomationFlag(grappler, `${STATE_FLAG}.pendingActions`) || {});
  all[pendingId] = {
    id: pendingId,
    type: "grappleEscape",
    status: "pending",
    grappleId: grapple.grappleId || grapple.id,
    challenger: participantFromGrapple(grapple, "grappled"),
    responder: participantFromGrapple(grapple, "grappler"),
    challengerRoll,
    combatId: combat.id,
    round: num(combat.round, 0),
    turn: num(combat.turn, 0),
    createdAt: Date.now()
  };
  const updated = { ...grapple, escapeAttemptCursor: cursor };
  const grapplerState = currentGrapple(grappler);
  await gmOrOwnerSetFlag(grappled, `${STATE_FLAG}.grapple`, updated, { authorityActor: grappled });
  if (grapplerState) await gmOrOwnerSetFlag(grappler, `${STATE_FLAG}.grapple`, { ...grapplerState, escapeAttemptCursor: cursor }, { authorityActor: grappled });
  await gmOrOwnerSetFlag(grappler, `${STATE_FLAG}.pendingActions`, all, { authorityActor: grappled });
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: grappled }),
    content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-unlink"></i> ${esc(grappled.name)} — Escape do Grapple</span></h3><div class="dbu-card-body"><div class="dbu-defend-guide">No início do turno, ${esc(grappled.name)} fez o Grapple Check: <b>${challengerRoll.total}</b>. ${esc(challengerRoll.breakdown)}<br>${esc(grappler.name)} deve responder com Strike ou Dodge. Empates favorecem o Grappler.</div><div class="dbu-card-buttons"><button type="button" data-dbua-grapple-escape="${pendingId}" data-dbua-choice="strike"><i class="fas fa-fist-raised"></i> Strike</button><button type="button" data-dbua-grapple-escape="${pendingId}" data-dbua-choice="dodge"><i class="fas fa-running"></i> Dodge</button></div></div></div>`
  });
  globalThis.DBUAutomation?.renderCombatHud?.();
  return all[pendingId];
}

export async function respondGrappleEscape(actor, pendingId, choice) {
  if (!actor || !canControl(actor)) return ui.notifications.warn("A resposta do Grapple exige controle do Grappler.");
  const all = foundry.utils.deepClone(readAutomationFlag(actor, `${STATE_FLAG}.pendingActions`) || {});
  const pending = all[pendingId];
  if (!pending || pending.type !== "grappleEscape" || pending.status !== "pending") return ui.notifications.warn("Esta tentativa de escape não está mais pendente.");
  const grapple = currentGrapple(actor);
  if (!grapple?.active || (grapple.grappleId || grapple.id) !== pending.grappleId) return ui.notifications.warn("O Grapple desta pendência não está mais ativo.");
  const prepared = choice === "dodge" ? await preparedDodge(actor) : await preparedStrike(actor);
  const responseRoll = await evaluateGrappleCheck(actor, prepared, grappleActor(grapple, "grappled"));
  const escaped = num(pending.challengerRoll?.total, 0) > responseRoll.total;
  pending.status = "resolved";
  pending.choice = choice === "dodge" ? "dodge" : "strike";
  pending.responseRoll = responseRoll;
  pending.escaped = escaped;
  pending.resolvedAt = Date.now();
  await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.pendingActions`, all, { authorityActor: actor });
  if (escaped) await endGrapple(grapple);
  const grappled = resolveParticipantActor(pending.challenger || {});
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Escape do Grapple:</b> ${esc(grappled?.name || "Grappled")} ${num(pending.challengerRoll?.total, 0)} vs ${esc(actor.name)} ${responseRoll.total} (${esc(pending.choice)}). ${esc(responseRoll.breakdown)} <b>${escaped ? "O Grappled escapou." : "O Grapple continua."}</b></div></div></div>`
  });
  globalThis.DBUAutomation?.renderCombatHud?.();
  return { escaped, challengerRoll: pending.challengerRoll, responseRoll };
}

export async function completeSyntheticClashAsAuthority(responder, pendingId, choice, responseRoll) {
  const all = foundry.utils.deepClone(readAutomationFlag(responder, `${STATE_FLAG}.pendingActions`) || {});
  const pending = all[pendingId];
  if (!pending || pending.type !== "grappleClash" || pending.status !== "pending") throw new Error("Este Grapple Check não está mais pendente.");
  const initiator = resolveParticipantActor(pending.initiator || {});
  if (!initiator) throw new Error("Iniciador do Grapple Check não encontrado.");
  await resolvePendingClash(initiator, responder, pendingId, pending.initiatorRoll, responseRoll, {
    ...(pending.meta || {}),
    targetActorId: responder.id,
    target: pending.responder,
    initiator: pending.initiator
  });
  pending.status = "resolved";
  pending.choice = choice;
  pending.responseRoll = responseRoll;
  pending.resolvedAt = Date.now();
  // A failed clash may have created a new Exploit on this same actor.
  const latest = readAutomationFlag(responder, `${STATE_FLAG}.pendingActions`) || {};
  await gmOrOwnerSetFlag(responder, `${STATE_FLAG}.pendingActions`, {...latest,[pendingId]:pending}, { authorityActor: responder });
  return { initiator, responder, initiatorRoll: pending.initiatorRoll, responseRoll };
}

export async function respondSyntheticGrappleClash(actor, pendingId, choice) {
  if (!actor || !canControl(actor)) return ui.notifications.warn("A resposta exige controle do personagem.");
  const pending = readAutomationFlag(actor, `${STATE_FLAG}.pendingActions.${pendingId}`);
  if (!pending || pending.type !== "grappleClash" || pending.status !== "pending") return ui.notifications.warn("Este Grapple Check não está mais pendente.");
  let prepared;
  if (pending.responderKind === "might") {
    const might = Math.max(0, num(actor.system?.status?.mightForClashes ?? actor.system?.status?.might, 0));
    prepared = { formula: `1d10+${might}`, ct: 10 };
    choice = "might";
  } else {
    prepared = choice === "dodge" ? await preparedDodge(actor) : await preparedStrike(actor);
    choice = choice === "dodge" ? "dodge" : "strike";
  }
  const responseRoll = await evaluateGrappleCheck(actor, prepared, pending.responderKind === "might" || pending.meta?.kind === "disarm" ? null : resolveParticipantActor(pending.initiator));
  if (!game.user.isGM && primaryGM()) {
    const response = await requestGM("dbuaStandardResolveSyntheticClashRequest", {
      responderRef: participantRef(actor),
      pendingId,
      choice,
      responseRoll
    });
    if (!response?.ok) throw new Error(response?.error || "O GM não confirmou o Grapple Check.");
  } else {
    await completeSyntheticClashAsAuthority(actor, pendingId, choice, responseRoll);
  }
  return { responseRoll };
}
