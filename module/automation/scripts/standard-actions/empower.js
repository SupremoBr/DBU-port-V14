import { Dialog } from "../../../helpers/foundry-compat.mjs";
import { areAllies as areTeamAllies } from "../combat-teams.js";
import { gmOrOwnerUpdate, primaryGM, requestGM } from "./authority.js";
import { appendGeneratedBuff, removeGeneratedBuffByMarker, timedEffects } from "./buffs.js";
import {
  MIRACLE_BUFF_PREFIX, MODULE_ID, STATE_FLAG, actorFromContext, allText, canControl, capacity,
  collectModifiers, esc, getCurrentRoundData, gridDistanceSquares, meleeSquares, num,
  participantRef, roundTrackingMeta, roundUses, tokenFromContext
} from "./core.js";
import { standardActionBudget } from "./economy.js";

export function isAllyToken(sourceToken, otherToken) {
  if (!sourceToken || !otherToken) return true;
  return areTeamAllies(sourceToken, otherToken, game.combat);
}

function candidateAllies(actor, sourceToken = null) {
  const sceneActors = new Map();
  for (const token of (canvas?.tokens?.placeables || [])) {
    if (!token?.actor || token.actor.id === actor.id) continue;
    if (token.actor.type !== "character") continue;
    if (!isAllyToken(sourceToken, token)) continue;
    sceneActors.set(token.actor.id, { actor: token.actor, token });
  }
  return [...sceneActors.values()];
}

export function empowerRules(actor) {
  const activeTransformations = (actor?.system?.transformations || []).filter(t => t?.active);
  const text = allText(activeTransformations).join("\n");
  const ext = collectModifiers(actor, "empower");
  return {
    miracleFatigueFree: !!ext.miracleFatigueFree || /Miracle Empowerment without gaining (?:a stack of )?(?:the )?Fatigued/i.test(text),
    capacityMultiplier: Math.max(0, num(ext.capacityMultiplier, 1)),
    maxActions: Number.isFinite(Number(ext.maxActions)) ? Math.max(1, Math.trunc(Number(ext.maxActions))) : null,
    actionLimitBonus: num(ext.actionLimitBonus, 0)
  };
}

async function applyMiracleEmpowerment(source, target, { fatigueFree = false } = {}) {
  let fatigue = null;
  if (!fatigueFree) fatigue = await addConditionStacks(source, "fatigued", 1);
  const effectId = foundry.utils.randomID(12);
  const marker = `${MIRACLE_BUFF_PREFIX}${effectId}`;
  const buffs = appendGeneratedBuff(target.system?.customBuffs, marker, {
    effect: "ToP Extra Dice Cat.",
    flat: 1,
    name: `Miracle Empowerment — ${source.name}`
  });
  const timers = timedEffects(target);
  timers.push({
    id: `miracle:${effectId}`,
    kind: "miracleEmpowerment",
    marker,
    sourceActorId: source.id,
    awaitingNextTurn: true,
    activeTurn: false,
    createdAt: Date.now()
  });
  await gmOrOwnerUpdate(target, {
    "system.customBuffs": buffs,
    [`flags.${MODULE_ID}.${STATE_FLAG}.timedEffects`]: timers
  }, { authorityActor: source });
  return { marker, fatigue };
}

async function addConditionStacks(actor, id, amount = 1) {
  const conditions = foundry.utils.deepClone(actor?.system?.conditions || []);
  let row = conditions.find(c => c.id === id);
  const base = (CONFIG.DBU?.conditions || []).find(c => c.id === id) || { id, name: id, maxStacks: 1, effect: "" };
  if (!row) {
    row = { ...base, active: false, stacks: 0, roundApplied: null };
    conditions.push(row);
  }
  const maxStacks = Math.max(1, Math.trunc(num(row.maxStacks ?? base.maxStacks, 1)));
  const before = row.active ? Math.max(0, Math.trunc(num(row.stacks, 0))) : 0;
  const after = Math.min(maxStacks, before + Math.max(0, Math.trunc(num(amount, 0))));
  row.active = after > 0;
  row.stacks = after;
  await gmOrOwnerUpdate(actor, { "system.conditions": conditions });
  return { before, after, gained: after - before, maxStacks };
}

export function empowerRoundState(actor, target, amount, actions, miracle) {
  const { cts, round } = getCurrentRoundData(actor);
  round.actions.push({ type: "empower", dbuStandardKey: "empower", ...roundTrackingMeta(actor), actionCost: actions, kiCost: 0, description: `Empower → ${target.name}: ${amount} Ki${miracle ? " · Miracle" : ""}`, dbuEmpowerTargetId: target.id, dbuEmpowerAmount: amount, dbuMiracleEmpowerment: !!miracle });
  return cts;
}

async function applyEmpowerTransaction(source, target, {
  amount,
  capacityCost,
  actions,
  sourceKiBefore,
  sourceCapacityBefore,
  targetKiBefore,
  combatTabState, miracle, sourceToken, targetToken
}) {
  const payload = {
    sourceRef: participantRef(source, sourceToken),
    targetRef: participantRef(target, targetToken),
    miracle,
    amount,
    capacityCost,
    actions,
    sourceKiBefore,
    sourceCapacityBefore,
    targetKiBefore
  };
  if (!game.user.isGM && !target.isOwner) {
    const response = await requestGM("dbuaStandardEmpowerRequest", payload);
    if (!response?.ok) throw new Error(response?.error || "O GM não confirmou o Empower.");
    return true;
  }

  const targetAfter = targetKiBefore + amount;
  await target.update({ "system.kiPool.value": targetAfter });
  try {
    await source.update({
      "system.kiPool.value": sourceKiBefore - amount,
      "system.status.capacitySpent": sourceCapacityBefore + capacityCost,
      "system.combatTabState": combatTabState
    });
  } catch (error) {
    await target.update({ "system.kiPool.value": targetKiBefore }).catch(() => {});
    throw error;
  }
  return true;
}

export async function empower(context = {}) {
  const actor = actorFromContext(context);
  if (!actor || !canControl(actor)) return ui.notifications.warn("DBU Empower: selecione seu personagem.");
  if (roundUses(actor, "empower") > 0) return ui.notifications.warn(`${actor.name}: Empower já usado neste Round.`);
  const sourceToken = tokenFromContext(context, actor);
  const rules = empowerRules(actor);
  const budget = standardActionBudget(actor, { limitBonus: rules.actionLimitBonus });
  const explicitMaxActions = Number.isFinite(Number(rules.maxActions)) ? Math.max(1, Math.trunc(Number(rules.maxActions))) : null;
  const targets = Array.from(game.user?.targets || []).filter(t => t.actor && t.actor.id !== actor.id && t.actor.type === "character" && isAllyToken(sourceToken, t));
  const allies = candidateAllies(actor, sourceToken);
  const choices = targets.length ? targets.map(t => ({ actor: t.actor, token: t })) : allies;
  if (!choices.length) return ui.notifications.warn("DBU Empower: marque um aliado como Target ou tenha outro aliado na cena.");

  const options = choices.map(({ actor: a, token }) => `<option value="${esc(a.id)}">${esc(a.name)}${token ? ` · ${gridDistanceSquares(sourceToken, token).toFixed(1)} sq` : ""}</option>`).join("");
  const might = Math.max(0, num(actor.system?.status?.might, 0));
  const fatigued = (actor.system?.conditions || []).find(c => c?.id === "fatigued");
  const fatiguedStacks = fatigued?.active ? Math.max(0, Math.trunc(num(fatigued.stacks, 0))) : 0;
  const fatiguedMax = Math.max(1, Math.trunc(num(fatigued?.maxStacks, 2)));
  const miracleCanPay = rules.miracleFatigueFree || fatiguedStacks < fatiguedMax;
  const empowerActionLimitAttr = explicitMaxActions != null ? `max="${explicitMaxActions}"` : "";
  const result = await Dialog.wait({
    title: `${actor.name} — Empower`,
    content: `<div class="dbua-system-dialog-content"><div class="combat-panel combat-conditions-panel"><div class="section-header"><span><i class="fas fa-hands-helping"></i> Empower</span><span>1/Round</span></div><div class="combat-panel-body">
      <div class="form-group"><label>Aliado</label><select id="dbua-empower-target">${options}</select></div>
      <div class="form-group"><label>Actions gastas</label><input id="dbua-empower-actions" type="number" min="1" ${empowerActionLimitAttr} step="1" value="1"></div>
      <p class="notes">Economia permissiva: Actions base registradas ${budget.spent}/${budget.limit}. O módulo não bloqueia usos extras concedidos por outros efeitos.</p>
      <div class="form-group"><label>Ki a transferir</label><input id="dbua-empower-ki" type="number" min="0" step="1" value="0"></div>
      <p class="notes">Por Action: até <b>2× Might</b> Ki; dentro do Melee Range, o limite dobra. Transferir Ki consome a mesma quantidade de Capacity.</p>
      <label class="dbua-standard-check ${miracleCanPay ? "" : "disabled"}"><input id="dbua-empower-miracle" type="checkbox" ${miracleCanPay ? "" : "disabled"}> <b>Miracle Empowerment</b> — o alvo aumenta ToP Extra Dice em +1 Dice Category até o fim do próximo turno e é tratado como estando em Melee para este Empower.${rules.miracleFatigueFree ? " <b>Seu efeito atual remove o custo de Fatigued.</b>" : " Você sofre +1 stack de Fatigued."}</label>
      ${!miracleCanPay ? `<p class="notes"><b>Miracle indisponível:</b> você já está no máximo de stacks de Fatigued.</p>` : ""}
    </div></div></div>`,
    buttons: {
      use: { icon: '<i class="fas fa-hands-helping"></i>', label: "Empower", callback: html => {
        let actions = Math.max(1, Math.trunc(num(html.find("#dbua-empower-actions").val(), 1)));
        if (explicitMaxActions != null) actions = Math.min(actions, explicitMaxActions);
        return { targetId: String(html.find("#dbua-empower-target").val() || ""), actions, amount: Math.max(0, Math.trunc(num(html.find("#dbua-empower-ki").val(), 0))), miracle: !!html.find("#dbua-empower-miracle").prop("checked") };
      } },
      cancel: { label: "Cancelar", callback: () => null }
    }, default: "use", close: () => null
  }, { width: 560, classes: ["dbu-old", "sheet", "dbua-system-dialog"] });
  if (!result) return null;
  if (result.miracle && !miracleCanPay) return ui.notifications.warn("Miracle Empowerment: não é possível sofrer outra stack de Fatigued.");

  const target = game.actors?.get?.(result.targetId);
  if (!target) return ui.notifications.warn("Aliado do Empower não encontrado.");
  if (!game.user.isGM && !target.isOwner && !primaryGM()) return ui.notifications.warn(`Empower em ${target.name}: é necessário um GM ativo para sincronizar a ficha de outro jogador.`);
  const targetToken = (canvas?.tokens?.placeables || []).find(t => t.actor?.id === target.id) || null;
  if (!isAllyToken(sourceToken, targetToken)) return ui.notifications.warn(`${target.name} não está identificado como Ally na cena.`);
  const dist = gridDistanceSquares(sourceToken, targetToken);
  const naturallyInMelee = dist <= meleeSquares(actor) + 0.001;
  const inMelee = naturallyInMelee || !!result.miracle;
  const perAction = 2 * might * (inMelee ? 2 : 1);
  const ruleMax = perAction * result.actions;
  const srcKi = Math.max(0, num(actor.system?.kiPool?.value, 0));
  const cap = capacity(actor);
  const capacityBudget = rules.capacityMultiplier > 0 ? Math.floor(cap.left / rules.capacityMultiplier) : Number.POSITIVE_INFINITY;
  const targetKi = Math.max(0, num(target.system?.kiPool?.value, 0));
  const targetMax = Math.max(0, num(target.system?.kiPool?.max, targetKi));
  const room = Math.max(0, targetMax - targetKi);
  const maxTransfer = Math.max(0, Math.min(ruleMax, srcKi, capacityBudget, room));
  const amount = Math.min(result.amount, maxTransfer);
  if (amount <= 0) return ui.notifications.warn(`Empower sem transferência. Máximo atual: ${maxTransfer} Ki.`);

  const capacityCost = Math.max(0, Math.ceil(amount * rules.capacityMultiplier));
  const cts = empowerRoundState(actor, target, amount, result.actions, result.miracle);
  await applyEmpowerTransaction(actor, target, {
    amount,
    capacityCost,
    actions: result.actions,
    sourceKiBefore: srcKi,
    sourceCapacityBefore: cap.spent,
    targetKiBefore: targetKi,
    miracle: result.miracle, sourceToken, targetToken,
    combatTabState: cts
  });
  let miracleResult = null;
  if (result.miracle) miracleResult = await applyMiracleEmpowerment(actor, target, { fatigueFree: rules.miracleFatigueFree });

  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-hands-helping"></i> ${esc(actor.name)} — Empower</span></h3><div class="dbu-card-body"><div class="dbu-attack-meta"><span class="dbu-meta-chip">Standard · ${result.actions} Action${result.actions === 1 ? "" : "s"}</span><span class="dbu-meta-chip">${result.miracle ? "Miracle · tratado como Melee" : naturallyInMelee ? "Melee Range ×2" : `Distância ${Number.isFinite(dist) ? dist.toFixed(1) : "?"} sq`}</span></div><div class="dbu-defend-guide"><b>${esc(target.name)}</b> recebe <b>${amount} Ki</b>.<br>${esc(actor.name)}: −${amount} Ki · +${capacityCost} Capacity spent.<br>Limite deste uso: ${ruleMax} Ki; limite real antes da transferência: ${maxTransfer}.${result.miracle ? `<br><b>Miracle Empowerment:</b> ${esc(target.name)} recebe +1 Dice Category em ToP Extra Dice até o fim do próximo turno.${rules.miracleFatigueFree ? " Sem Fatigued por efeito atual." : ` ${esc(actor.name)} sofre +1 stack de Fatigued.`}` : ""}</div></div></div>`
  });
  return { target, amount, actions: result.actions, inMelee, miracle: !!result.miracle, miracleResult };
}

export async function expireMiracleEmpowerment(actor, timer) {
  const marker = String(timer?.marker || "");
  if (!marker) return { expired: true };
  const buffs = removeGeneratedBuffByMarker(actor.system?.customBuffs, marker);
  await gmOrOwnerUpdate(actor, { "system.customBuffs": buffs });
  return { expired: true };
}
