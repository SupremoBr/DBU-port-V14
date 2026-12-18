import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { sendRequest } from "../core/authorized-request.js";
import { allowedStandardUpdates, isPrimaryGM, primaryGM, userOwnsActor } from "./authority.js";
import { applyLinked } from "./commands.js";
import {
  MODULE_ID, STATE_FLAG, capacity, esc, gridDistanceSquares, meleeSquares, num,
  resolveParticipantActor, resolveParticipantToken, roundUses, state
} from "./core.js";
import { validateActionUse } from "./economy.js";
import { empowerRoundState, empowerRules, isAllyToken } from "./empower.js";
import { completeSyntheticClashAsAuthority } from "./grapple.js";

export async function standardSocketHandler(data, sender) {
  if (!data) return;
  if (data.type === "dbuaStandardResponse" && data.requesterId === game.user.id) {
    if (!sender?.isGM || sender.id !== primaryGM()?.id) return;
    const pending = state.pendingRequests.get(data.requestId);
    if (!pending) return;
    clearTimeout(pending.timeout);
    state.pendingRequests.delete(data.requestId);
    pending.resolve({ ok: !!data.ok, error: data.error || null, result: data.result });
    return;
  }
  if (!isPrimaryGM() || !String(data.type || "").endsWith("Request")) return;

  const respond = (ok, error = null, result = null) => sendRequest("standard", {
    type: "dbuaStandardResponse",
    requestId: data.requestId,
    requesterId: sender.id,
    ok,
    error,
    result
  }, sender.id);

  try {
    const requester = sender;
    if (!requester?.active) throw new Error("Solicitante inválido ou desconectado.");
    if (data.type === "dbuaLinkedRequest") {
      await applyLinked(data,requester);
      return respond(true);
    }
    if (data.type === "dbuaStandardResolveSyntheticClashRequest") {
      const responder = resolveParticipantActor(data.responderRef || {});
      if (!responder || !userOwnsActor(requester, responder)) throw new Error("O solicitante não controla o respondente do Grapple Check.");
      await completeSyntheticClashAsAuthority(responder, String(data.pendingId || ""), String(data.choice || "strike"), data.responseRoll || {});
      respond(true);
      return;
    }
    if (data.type === "dbuaStandardEmpowerRequest") {
      const source = resolveParticipantActor(data.sourceRef || {});
      const target = resolveParticipantActor(data.targetRef || {});
      if (!source || !target) throw new Error("Actor de origem ou alvo do Empower não foi encontrado.");
      if (!userOwnsActor(requester, source)) throw new Error("O solicitante não controla a origem do Empower.");
      const amount = Math.max(0, Math.trunc(num(data.amount, 0)));
      const rules = empowerRules(source);
      const capacityCost = Math.ceil(amount * rules.capacityMultiplier);
      const actions = Math.max(1, Math.trunc(num(data.actions, 1)));
      const sourceToken = resolveParticipantToken(data.sourceRef);
      const targetToken = resolveParticipantToken(data.targetRef);
      if (!sourceToken || !targetToken || source.uuid === target.uuid || target.type !== "character"
          || data.sourceRef.sceneId !== data.targetRef.sceneId || !isAllyToken(sourceToken, targetToken))
        throw new Error("Empower requer dois aliados na mesma cena.");
      const miracle = data.miracle === true;
      const fatigue = source.system.conditions?.find(condition => condition.id === "fatigued");
      if (miracle && !rules.miracleFatigueFree && fatigue?.active && fatigue.stacks >= (fatigue.maxStacks || 2))
        throw new Error("Miracle Empowerment indisponível.");
      const inMelee = miracle || gridDistanceSquares(sourceToken, targetToken) <= meleeSquares(source) + 0.001;
      const limit = 2 * num(source.system.status?.might, 0) * actions * (inMelee ? 2 : 1);
      if ((rules.maxActions != null && actions > rules.maxActions) || amount > limit)
        throw new Error("A transferência excede o limite do Empower.");
      const sourceKi = Math.max(0, num(source.system?.kiPool?.value, 0));
      const sourceCapacity = Math.max(0, num(source.system?.status?.capacitySpent, 0));
      const targetKi = Math.max(0, num(target.system?.kiPool?.value, 0));
      const targetMax = Math.max(0, num(target.system?.kiPool?.max, targetKi));
      const capState = capacity(source);
      if (roundUses(source, "empower") > 0) throw new Error("Empower já foi usado neste Round.");
      const actionCheck = validateActionUse(source, { label: "Empower", actionCost: actions, notify: false });
      if (!actionCheck.ok) throw new Error(actionCheck.message);
      if (amount < 1 || sourceKi !== num(data.sourceKiBefore, -1) || sourceCapacity !== num(data.sourceCapacityBefore, -1) || targetKi !== num(data.targetKiBefore, -1)) {
        throw new Error("Os recursos mudaram antes da confirmação; reabra o Empower.");
      }
      if (sourceKi < amount || capState.left < capacityCost || targetKi + amount > targetMax) {
        throw new Error("Recursos insuficientes ou Ki do alvo excederia o máximo.");
      }
      await target.update({ "system.kiPool.value": targetKi + amount });
      try {
        await source.update({
          "system.kiPool.value": sourceKi - amount,
          "system.status.capacitySpent": sourceCapacity + capacityCost,
          "system.combatTabState": empowerRoundState(source, target, amount, actions, miracle)
        });
      } catch (error) {
        await target.update({ "system.kiPool.value": targetKi }).catch(() => {});
        throw error;
      }
      respond(true);
      return;
    }
    const actor = resolveParticipantActor(data.actorRef || {});
    const authority = resolveParticipantActor(data.authorityRef || {});
    if (!actor) throw new Error("Actor de destino não encontrado pelo GM.");
    if (!userOwnsActor(requester, actor) && !userOwnsActor(requester, authority)) {
      throw new Error("O solicitante não controla o Actor que autorizou a operação.");
    }

    if (!userOwnsActor(requester, actor)) {
      const details = JSON.stringify(data.updates || { [data.path]: data.value }, null, 2);
      const accepted = await Dialog.confirm({
        title: "Autorizar alteração de combate",
        content: `<p>${esc(requester.name)} · ${esc(authority.name)} → ${esc(actor.name)}</p><pre>${esc(details)}</pre>`,
        defaultYes: false
      });
      if (Date.now() >= data.expiresAt) throw new Error("A solicitação expirou.");
      if (!accepted) throw new Error("Alteração recusada pelo mestre.");
    }

    if (data.type === "dbuaStandardActorUpdateRequest") {
      if (!allowedStandardUpdates(data.updates)) throw new Error("Campos de atualização não permitidos.");
      await actor.update(data.updates);
    } else if (data.type === "dbuaStandardSetFlagRequest") {
      const path = String(data.path || "");
      if (!(path === STATE_FLAG || path.startsWith(`${STATE_FLAG}.`))) throw new Error("Flag fora do namespace Standard.");
      await actor.setFlag(MODULE_ID, path, data.value);
    } else {
      throw new Error("Operação Standard desconhecida.");
    }
    respond(true);
  } catch (error) {
    console.error("DBU Standard | socket transaction", error);
    respond(false, error?.message || "Falha na atualização validada pelo GM.");
  }
}
