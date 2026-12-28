import { activeCombatForActor, currentRoundData, validateActionUse } from "./action-economy.js";
import { sceneCombat, tokenSceneId } from "./core/token-identity.js";
import { luckyRoll } from "./core/lucky-roll.js";
import { isOwnTurn093 } from "../../rules/actions-v093.mjs";
import { monsterOptions } from "../../rules/character-options-v093.mjs";
import { racialPassiveBonuses093 } from "../../rules/racial-passives-v093.mjs";
import { createLocalRollCard } from "../../helpers/roll-origin.mjs";
import { rollBreakdownHTML } from "../../helpers/roll-breakdown.mjs";

const usageKey = "surge:maneuver";
const pending = new WeakMap();

export function surgeUses(actor) {
  return Number(actor.system.combatTabState?.resourceUsage?.encounter?.[usageKey]) || 0;
}

export function surgeNeedsExtra(actor) {
  return surgeUses(actor) >= 1 + (racialPassiveBonuses093(actor.system, 1, 1).extraSurge || 0);
}

export function surgeSnapshot(actor, token) {
  const sceneId = tokenSceneId(token) || actor.token?.parent?.id;
  const combat = activeCombatForActor(actor, sceneCombat(sceneId) ?? null)?.combat;
  return {used:surgeUses(actor), combatId:combat?.id ?? null, round:combat?.round ?? null, turn:combat?.turn ?? null};
}

export async function resolveSurge(actor, choice, token) {
  const previous = pending.get(actor) || Promise.resolve();
  const task = previous.catch(() => {}).then(() => applySurge(actor, choice, token));
  pending.set(actor, task);
  try {
    return await task;
  } finally {
    if (pending.get(actor) === task) pending.delete(actor);
  }
}

async function applySurge(actor, choice, token) {
  const {type, mode, used, unrelenting, combatId, round, turn} = choice;
  if (!["healing","power"].includes(type) || !["encounter","granted","standard"].includes(mode)
      || typeof unrelenting !== "boolean") return;
  const paid = mode === "standard" && !unrelenting;
  const getCombat = () => {
    if (combatId) return game.combats?.get?.(combatId) ?? (game.combat?.id === combatId ? game.combat : null);
    const sceneId = tokenSceneId(token) || actor.token?.parent?.id;
    return sceneCombat(sceneId);
  };
  function validate() {
    const system = actor.system;
    const combat = activeCombatForActor(actor, getCombat() ?? null)?.combat;
    if (combatId !== (combat?.id ?? null))
      return "O encontro mudou. Abra o Surge novamente.";
    if (unrelenting) {
      if (type !== "healing" || !monsterOptions(system).unrelenting || !(system.lifePoints?.value <= 0) ||
          system.combatTabState?.resourceUsage?.encounter?.triggeredDefeated)
        return "O gatilho de Unrelenting já foi resolvido ou ficou indisponível.";
    } else {
      if (used !== surgeUses(actor)) return "Outro Surge já foi usado. Abra o Surge novamente para ver o saldo atualizado.";
      if (mode === "encounter" && surgeNeedsExtra(actor))
        return "Escolha como usar o Surge extra na janela do Surge.";
    }
    if (paid) {
      const action = combat && validateActionUse(actor, {label:"Surge", notify:false, combat});
      if (!combat || combat.round !== round || (combat.turn ?? null) !== turn || !isOwnTurn093(actor, combat)
          || !action.ok || action.overBudget)
        return "Surge exige 1 Ação Padrão disponível no seu turno.";
    }
    return "";
  }

  const issue = validate();
  if (issue) return globalThis.ui?.notifications?.warn?.(issue);
  let roll;
  let formula;
  if (type === "healing") {
    formula = actor.system.status.healingSurge || `${2 * (actor.system.tier || 1)}d10`;
    roll = new Roll(formula);
    await roll.evaluate();
    await luckyRoll(actor, roll, "Healing Surge", getCombat(), {canReroll: () => !validate()});
  }
  const changed = validate();
  if (changed) return globalThis.ui?.notifications?.warn?.(changed);

  const system = actor.system;
  const updates = unrelenting ? {"system.combatTabState.resourceUsage.encounter.triggeredDefeated":1}
    : {[`system.combatTabState.resourceUsage.encounter.${usageKey}`]: used + 1};
  const name = roll ? "Healing Surge" : "Power Surge";
  let summary;
  if (roll) {
    const {max, value = max} = system.lifePoints;
    const before = value ?? max;
    const after = Math.min(max, before + Math.max(0, roll.total));
    updates["system.lifePoints.value"] = after;
    summary = `<div class="dbu-roll-row">
      <span class="dbu-roll-label">Life</span>
      <span class="dbu-roll-main"><code class="dbu-roll-formula">${formula}</code>${rollBreakdownHTML([roll], roll.total)}</span>
      <span class="dbu-roll-total">+${roll.total}</span>
    </div><div class="dbu-attack-buffs">LP ${before} → <b>${after}</b> / ${max}</div>`;
  } else {
    const kpGain = system.status.powerSurgeKi || Math.floor(system.kiPool.max / 4);
    const capGain = system.status.powerSurgeCapacity || Math.floor(system.capacity.max / 4);
    const kpBefore = system.kiPool.value ?? system.kiPool.max;
    const kpAfter = Math.min(system.kiPool.max, kpBefore + kpGain);
    const spent = system.status.capacitySpent || 0;
    const after = Math.max(0, spent - capGain);
    updates["system.kiPool.value"] = kpAfter;
    updates["system.status.capacitySpent"] = after;
    summary = `<div class="dbu-attack-buffs">KP ${kpBefore} → <b>${kpAfter}</b> / ${system.kiPool.max}
      · Capacity regained <b>${spent - after}</b> (spent ${spent} → ${after})</div>`;
  }
  if (paid) {
    const {cts, round: actionRound} = currentRoundData(actor);
    actionRound.actions.push({type:"surge", actionCost:1, description:name});
    updates["system.combatTabState.rounds"] = cts.rounds;
    updates["system.combatTabState.currentRound"] = cts.currentRound;
  }
  const updated = await actor.update(updates);
  if (updated === null || updated === false) return;
  if (roll && game.dice3d) game.dice3d.showForRoll(roll, game.user, true);
  const cost = unrelenting ? "Out-of-Sequence" : paid ? "1 Ação Padrão" : "Sem gastar ação";
  const use = unrelenting ? "Unrelenting" : used > 0 ? "Surge Maneuver (extra)" : "Surge Maneuver 1/Enc";
  const icon = roll ? "fa-heart" : "fa-bolt";
  const escapedName = String(actor.name).replace(/[&<>]/g, char=>({"&":"&amp;", "<":"&lt;", ">":"&gt;"})[char]);
  return createLocalRollCard(roll, {
    content:`<div class="dbu-attack-roll"><div class="dbu-attack-title"><i class="fas ${icon}"></i> ${escapedName} — ${name}</div>
      <div class="dbu-attack-meta"><span class="dbu-meta-chip">${use}</span><span class="dbu-meta-chip">${cost}</span></div>
      ${summary}</div>`,
    speaker:ChatMessage.getSpeaker({actor,token:token?.document ?? token})
  });
}
