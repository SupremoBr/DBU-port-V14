import { rollBreakdown } from "../../../helpers/roll-breakdown.mjs";
import { weaponBroken } from "../../../helpers/weapon-state.mjs";
import { sizeLead } from "../../../rules/size-v093.mjs";
import { readAutomationFlag } from "../../package.mjs";
import { gmOrOwnerSetFlag, isPrimaryGM, primaryGM } from "./authority.js";
import {
  MODULE_ID, STATE_FLAG, SYS_ID, actorFromContext, baseTier, canControl, currentGrapple, esc,
  getCurrentRoundData, grappleActor, gridDistanceSquares, meleeSquares, num, participantRef,
  postRuleCard, roundTrackingMeta, roundUses, targetOne, tier, tokenFromContext
} from "./core.js";
import { recordStandardAction } from "./economy.js";
import { registerExploitPending } from "./exploit.js";
import {
  endGrapple, establishGrapple, grappleConditionSource, setCondition, setConditionSource
} from "./grapple-state.js";
import { ask } from "./priority.js";

async function loadNativeClash() {
  try {
    return await import(`/systems/${game.system.id}/module/helpers/duel.mjs`);
  } catch (error) {
    console.error("DBU Standard | Não foi possível importar initiateClash nativo.", error);
    return null;
  }
}

export async function preparedStrike(actor) {
  const sheet = actor?.sheet;
  if (!sheet) return { formula: "1d10", ct: 10 };
  try { await sheet.getData(); } catch { /* Use the cached or fallback formula. */ }
  return {
    formula: sheet._trackerDefend?.strikeFormula || "1d10",
    ct: sheet._calcCombatCTs?.(actor.system)?.strikeCT || 10
  };
}

export async function preparedDodge(actor) {
  const sheet = actor?.sheet;
  if (!sheet) {
    const fallback = num(actor?.system?.aptitudes?.defenseValue, 0) + num(actor?.system?.aptitudes?.dodgeBuffTotal, 0);
    return { formula: `1d10${fallback >= 0 ? "+" : ""}${fallback}`, ct: 10 };
  }
  try { await sheet.getData(); } catch { /* Use the cached or fallback formula. */ }
  const fallback = num(actor?.system?.aptitudes?.defenseValue, 0) + num(actor?.system?.aptitudes?.dodgeBuffTotal, 0);
  return {
    formula: sheet._trackerDodge?.formula || `1d10${fallback >= 0 ? "+" : ""}${fallback}`,
    ct: sheet._trackerDodge?.ct || sheet._calcCombatCTs?.(actor.system)?.dodgeCT || 10
  };
}

export async function evaluateGrappleCheck(actor, prepared, opponent = null) {
  const bonus = Math.min(3, Math.max(0, sizeLead(actor, opponent))) * tier(actor);
  if (bonus) prepared = { ...prepared, formula: `(${prepared.formula})+${bonus}` };
  const roll = await (new Roll(prepared.formula || "1d10")).evaluate();
  const natural = num(roll.dice?.[0]?.results?.[0]?.result, 0);
  const ct = num(prepared.ct, 10);
  const critical = natural >= ct;
  const botch = natural === 1;
  let criticalRoll = null;
  if (critical) {
    const formula = actor?.sheet?._critExtraFormula?.(tier(actor));
    if (formula) criticalRoll = await (new Roll(formula)).evaluate();
  }
  const total = num(roll.total, 0) + num(criticalRoll?.total, 0) - (botch ? 2 * baseTier(actor) : 0);
  try {
    if (game.dice3d) await game.dice3d.showForRoll(roll, game.user, true);
    if (criticalRoll && game.dice3d) await game.dice3d.showForRoll(criticalRoll, game.user, true);
  } catch { /* Optional Dice So Nice animation. */ }
  return { formula: prepared.formula, natural, ct, critical, botch, criticalTotal: num(criticalRoll?.total, 0), total, breakdown: rollBreakdown([roll, criticalRoll].filter(Boolean), total) };
}

export async function startNativeClash(actor, targetActor, opts, pendingMeta) {
  if (["grapple-init","launch"].includes(pendingMeta.kind) && sizeLead(actor, targetActor) > 0) {
    opts = { ...opts, formula: `(${opts.formula})+${Math.min(3, sizeLead(actor, targetActor)) * tier(actor)}` };
  }
  if (pendingMeta.kind === "disarm" || actor?.isToken || targetActor?.isToken || (sizeLead(targetActor, actor) > 0 && opts.responderKind === "strike-or-dodge")) {
    const clashId = foundry.utils.randomID(12);
    const initiatorRoll = await evaluateGrappleCheck(actor, { formula: opts.formula, ct: opts.ct });
    const all = foundry.utils.deepClone(readAutomationFlag(targetActor, `${STATE_FLAG}.pendingActions`) || {});
    all[clashId] = {
      id: clashId,
      type: "grappleClash",
      status: "pending",
      label: opts.label,
      note: opts.note,
      responderKind: opts.responderKind || "strike-or-dodge",
      initiator: pendingMeta?.initiator || participantRef(actor),
      responder: pendingMeta?.target || participantRef(targetActor),
      initiatorRoll,
      meta: pendingMeta,
      createdAt: Date.now()
    };
    await gmOrOwnerSetFlag(targetActor, `${STATE_FLAG}.pendingActions`, all, { authorityActor: actor });
    const buttons = opts.responderKind === "might"
      ? `<button type="button" data-dbua-grapple-clash="${clashId}" data-dbua-choice="might"><i class="fas fa-dumbbell"></i> Might</button>`
      : `<button type="button" data-dbua-grapple-clash="${clashId}" data-dbua-choice="strike"><i class="fas fa-fist-raised"></i> Strike</button><button type="button" data-dbua-grapple-clash="${clashId}" data-dbua-choice="dodge"><i class="fas fa-running"></i> Dodge</button>`;
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor }),
      content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text">${esc(opts.label)}</span></h3><div class="dbu-card-body"><div class="dbu-defend-guide">${esc(actor.name)}: <b>${initiatorRoll.total}</b> ${esc(initiatorRoll.breakdown || "")}<br>${esc(opts.note || "")}</div><div class="dbu-card-buttons">${buttons}</div></div></div>`
    });
    return clashId;
  }
  const native = await loadNativeClash();
  if (typeof native?.initiateClash !== "function") return ui.notifications.error("DBU: initiateClash nativo não encontrado.");
  const before = new Set(Object.keys(actor.getFlag(SYS_ID, "clashes") || {}));
  await native.initiateClash(actor, opts);
  const after = actor.getFlag(SYS_ID, "clashes") || {};
  const clashId = Object.keys(after).find(id => !before.has(id));
  if (!clashId) return null;
  const root = foundry.utils.deepClone(readAutomationFlag(actor, `${STATE_FLAG}.pendingClashes`) || {});
  root[clashId] = {
    ...pendingMeta,
    clashId,
    targetActorId: targetActor?.id || null,
    initiator: pendingMeta?.initiator || participantRef(actor),
    target: pendingMeta?.target || participantRef(targetActor),
    createdAt: Date.now(),
    resolved: false
  };
  await actor.setFlag(MODULE_ID, `${STATE_FLAG}.pendingClashes`, root);
  return clashId;
}

export async function resolvePendingClash(initiator, responder, clashId, initSt, respSt, pending) {
  if (!pending || pending.resolved) return;
  if (pending.targetActorId && responder.id !== pending.targetActorId) {
    await ChatMessage.create({ content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>DBU Automation:</b> ${esc(responder.name)} respondeu ao Clash, mas o alvo esperado era ${esc(game.actors.get(pending.targetActorId)?.name || pending.targetActorId)}. Nenhum estado automático foi aplicado.</div></div></div>` });
    pending.resolved = true;
  } else {
    const win = num(initSt.total) > num(respSt.total); // ties defender wins
    if (pending.kind === "disarm") {
      const item = responder.items.get(pending.weapon);
      if (win && item?.system?.equipmentType === "weapon" && item.system.worn) {
        await item.update({"system.worn":false});
        await postRuleCard(initiator,"Disarm",`${initSt.total} × ${respSt.total} · ${esc(item.name)} desequipada. Escolha uma casa adjacente ao alvo para a arma cair.`);
      } else if (!win) {
        await registerExploitPending(responder,{sourceActor:initiator,reason:"Disarm"});
        await postRuleCard(initiator,"Disarm",`${initSt.total} × ${respSt.total} · falha. Exploit disponível para ${esc(responder.name)}.`);
      }
      return;
    }
    if (pending.kind === "grapple-init") {
      if (win) await establishGrapple(initiator, responder, pending);
      else await registerExploitPending(responder, {
        sourceActor: initiator,
        reason: "Falha ao iniciar Grapple"
      });
    } else if (pending.kind === "launch") {
      const gr = currentGrapple(initiator);
      if (win) {
        const sizeAdjustment = Math.max(-3, Math.min(3, sizeLead(initiator, responder))) * baseTier(responder);
        const maxSquares = Math.max(0, num(initiator.system?.status?.might, 0) + sizeAdjustment);
        await gmOrOwnerSetFlag(initiator, `${STATE_FLAG}.launchReady`, { active: true, grappleId: gr?.id, targetId: responder.id, maxSquares, createdAt: Date.now() });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: initiator }), content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Launch venceu.</b> ${esc(initiator.name)} pode encerrar o Grapple e lançar ${esc(responder.name)} até <b>${maxSquares} Squares</b>. A posição final continua manual nesta etapa Standard para respeitar Walls/Collision.</div></div></div>` });
      } else if (gr) await endGrapple(gr);
    } else if (pending.kind === "pin") {
      const gr = currentGrapple(initiator);
      if (win) {
        const responderGr = currentGrapple(responder) || gr;
        const source = responderGr?.conditionSources?.pinned || grappleConditionSource(gr?.grappleId || gr?.id, "pinned");
        await setConditionSource(responder, "pinned", source, true, { authorityActor: initiator });
        if (gr) {
          const conditionSources = { ...(gr.conditionSources || {}), pinned: source };
          const patchA = { ...gr, pinned: true, conditionSources };
          await gmOrOwnerSetFlag(initiator, `${STATE_FLAG}.grapple`, patchA, { authorityActor: initiator });
          await gmOrOwnerSetFlag(responder, `${STATE_FLAG}.grapple`, { ...responderGr, pinned: true, conditionSources }, { authorityActor: initiator });
        }
      } else if (gr) await endGrapple(gr);
    } else if (pending.kind === "escape-pin") {
      const gr = currentGrapple(initiator);
      if (win && gr?.active) {
        const grappler = grappleActor(gr, "grappler");
        const grapplerGr = grappler ? currentGrapple(grappler) : null;
        const source = gr.conditionSources?.pinned;
        if (source) await setConditionSource(initiator, "pinned", source, false, { authorityActor: initiator });
        else if (!gr.pinnedPreexisting) await setCondition(initiator, "pinned", false, { authorityActor: initiator });
        await gmOrOwnerSetFlag(initiator, `${STATE_FLAG}.grapple`, { ...gr, pinned: false }, { authorityActor: initiator });
        if (grappler && grapplerGr) await gmOrOwnerSetFlag(grappler, `${STATE_FLAG}.grapple`, { ...grapplerGr, pinned: false }, { authorityActor: initiator });
        await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor: initiator }), content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Escape Pinned:</b> ${esc(initiator.name)} venceu o Might Clash e remove o <b>Pinned</b>. O Grapple continua.</div></div></div>` });
      }
    }
    pending.resolved = true;
  }
  const all = foundry.utils.deepClone(readAutomationFlag(initiator, `${STATE_FLAG}.pendingClashes`) || {});
  if (all[clashId]) all[clashId].resolved = true;
  await gmOrOwnerSetFlag(initiator, `${STATE_FLAG}.pendingClashes`, all);
  globalThis.DBUAutomation?.renderCombatHud?.();
}

export async function inspectResolvedClashes(changedActor) {
  if (!isPrimaryGM() && primaryGM()) return;
  const responderClashes = changedActor?.getFlag?.(SYS_ID, "clashes") || {};
  for (const [clashId, respSt] of Object.entries(responderClashes)) {
    if (respSt?.role !== "responder") continue;
    const candidates = [
      ...(game.actors?.contents || []),
      ...(canvas?.tokens?.placeables || []).map(token => token.actor).filter(Boolean)
    ];
    const initiator = candidates.find(a => {
      const p = readAutomationFlag(a, `${STATE_FLAG}.pendingClashes.${clashId}`);
      return !!p;
    });
    if (!initiator) continue;
    const pending = readAutomationFlag(initiator, `${STATE_FLAG}.pendingClashes.${clashId}`);
    if (!pending || pending.resolved) continue;
    const initSt = initiator.getFlag(SYS_ID, `clashes.${clashId}`);
    if (!initSt) continue;
    await resolvePendingClash(initiator, changedActor, clashId, initSt, respSt, pending);
  }
}

export async function thrust(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Thrust: selecione seu personagem.");
  if (roundUses(actor, "thrust") > 0) return ui.notifications.warn(`${actor.name}: Thrust já usado neste Round.`);
  const targetToken = targetOne(context, "Thrust");
  if (!targetToken) return null;
  const actorToken = tokenFromContext(context, actor);
  if (gridDistanceSquares(actorToken, targetToken) > meleeSquares(actor) + 0.001) return ui.notifications.warn(`${targetToken.actor.name} está fora do Melee Range.`);
  const strike = await preparedStrike(actor);
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "thrust", dbuStandardKey: "thrust", ...roundTrackingMeta(actor), actionCost: 1, kiCost: 0, description: `Thrust → ${targetToken.actor.name}` });
  await actor.update({ "system.combatTabState": cts });
  const native = await loadNativeClash();
  if (typeof native?.initiateClash !== "function") return ui.notifications.error("DBU: initiateClash nativo não encontrado.");
  return native.initiateClash(actor, {
    type: "thrust", option: "thrust", label: `Thrust → ${targetToken.actor.name}`, formula: strike.formula, ct: strike.ct, responderKind: "strike-or-dodge",
    note: "[1/Round] Win: escolha Push Back (½ Might, Collision ×2) ou Knock Prone (Might Clash)."
  });
}

export async function disarm(context) {
  const { actor } = context;
  if (roundUses(actor,"disarm")) return ui.notifications.warn("Disarm já usado nesta rodada.");
  const target = targetOne(context,"Disarm");
  if (!target) return;
  const source = tokenFromContext(context,actor);
  if (target.actor.uuid === actor.uuid || gridDistanceSquares(source,target) > meleeSquares(actor)) return ui.notifications.warn("Escolha outro personagem em alcance corpo a corpo.");
  const weapons = Array.from(target.actor.items).filter(i=>i.system.equipmentType === "weapon" && i.system.worn && !weaponBroken(target.actor.system,i.system));
  if (!weapons.length) return ui.notifications.warn("O alvo não empunha arma utilizável.");
  const weapon = await ask("Disarm · 1 ação",'<label>Arma<select id="weapon">'+weapons.map(i=>`<option value="${esc(i.id)}">${esc(i.name)}</option>`).join("")+'</select></label>',h=>h.find("#weapon").val());
  if (!weapon || roundUses(actor,"disarm")) return;
  const strike = await preparedStrike(actor);
  await startNativeClash(actor,target.actor,{label:"Disarm",formula:strike.formula,ct:strike.ct,responderKind:"strike-or-dodge",
    note:"O alvo responde com Strike ou Dodge. Falha concede Exploit."},
    {kind:"disarm",weapon,initiator:participantRef(actor,source),target:participantRef(target.actor,target)});
  await recordStandardAction(actor,{type:"standard",actionCost:1,dbuStandardKey:"disarm",description:"Disarm",kiCost:0});
}
