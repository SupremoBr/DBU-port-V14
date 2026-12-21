import { playerHost } from "../core/combat-coordinator.js";
import { resolveParticipant } from "../core/token-identity.js";
import { attackForResolvedTarget } from "./combination.js";

// Only a local click can authorize writes to an owned actor. The author of
// the attack coordinates the card but never gains access to another sheet.
const choices = new WeakMap();
const processing = new Set();

export function authorizeImpact(message, key, option, actorKey) {
  if (!playerHost(message)) return;
  const decisions = choices.get(message) ?? new Map();
  decisions.set(JSON.stringify([key, actorKey]), { key, option, actorKey });
  choices.set(message, decisions);
}

export function impactPlan(states, key) {
  const state = states[key];
  if (!state?.damagePending || state.damageResolved || !state.hiddenOutcome?.damageDefense) return;
  if (Object.values(states).some(s => s.damagePending && !s.damageResolved &&
      (!s.intervention || s.intervention.status === "pending"))) return;
  const { status, intervenerId, spill } = state.intervention;
  if (status === "wall" || status === "deflectFailed") return { kind: status, recipient: intervenerId };
  if (status === "spill") return { kind: status, recipient: key, spill };
  if (status === "declined" || status === "distantDeflectFailed") return { kind: "normal", recipient: key };
}

export async function confirmImpact(message, packet, sender, onHit) {
  const states = foundry.utils.deepClone(message.getFlag("world", "dbuDefenseStates"));
  const plan = impactPlan(states, packet.targetId);
  if (!plan || plan.kind !== packet.kind) return;
  const attack = message.getFlag("world", "dbuAttackData");
  const recipient = resolveParticipant(plan.recipient, attack);
  if (!recipient?.testUserPermission(sender, "OWNER")) return;
  const state = states[packet.targetId];
  const spill = Math.max(0, Math.trunc(Number(packet.spill) || 0));
  if (plan.kind === "wall" && spill && Number.isSafeInteger(spill)) {
    state.intervention = { ...state.intervention, status: "spill", spill };
  } else {
    Object.assign(state, { damagePending: false, damageResolved: true, damageResolvedAt: Date.now() });
    state.intervention.finalized = true;
  }
  await message.update({
    "flags.world.dbuDefenseStates": states,
    "flags.world.dbuIntervenePhaseComplete": !Object.values(states).some(s => s.damagePending && !s.damageResolved)
  });
  if (plan.kind === "normal" && Number.isSafeInteger(packet.inflicted) && packet.inflicted > 0) {
    await onHit(attack, recipient, packet.inflicted);
  }
}

export function renderImpact(panel, message, key, states, handlers) {
  const plan = impactPlan(states, key);
  if (!plan) return;
  const attack = message.getFlag("world", "dbuAttackData");
  const actor = resolveParticipant(plan.recipient, attack);
  if (!actor) return;
  panel.textContent = "Dano pendente · " + actor.name;
  if (!actor.isOwner) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = "dbu-pay-btn";
  button.textContent = plan.kind === "spill" ? "Aplicar excesso da Defense Wall" : "Aplicar dano";
  panel.append(button);
  button.addEventListener("click", () => applyImpact(message, key, plan, handlers, button));
}

// Resolve on the document event even when the chat is closed. Only the
// original defender can take spill damage or a failed Distant Deflect.
export async function resolveAuthorizedImpacts(message, senderId, handlers) {
  const decisions = choices.get(message);
  if (!decisions || playerHost(message) !== senderId || !message.getFlag("world", "dbuCombatRevealed")) return;
  const states = message.getFlag("world", "dbuDefenseStates") || {};
  for (const [id, { key, option, actorKey }] of decisions) {
    const plan = impactPlan(states, key);
    if (!plan || plan.recipient !== actorKey) continue;
    const status = states[key].intervention.status;
    const allowed = option === "defense" ? ["spill", "distantDeflectFailed"].includes(status)
      : ({ decline: "declined", wall: "wall", deflect: "deflectFailed" })[option] === status;
    if (!allowed) continue;
    decisions.delete(id);
    await applyImpact(message, key, plan, handlers);
  }
}

async function applyImpact(message, key, plan, handlers, button) {
  const attack = message.getFlag("world", "dbuAttackData");
  const actor = resolveParticipant(plan.recipient, attack);
  if (!actor?.isOwner) return;
  const receipt = [message.id, key, plan.kind].join("_");

  if (processing.has(receipt)) return;
  const current = message.getFlag("world", "dbuDefenseStates");
  const live = impactPlan(current, key);
  if (live?.kind !== plan.kind || live.recipient !== plan.recipient || !actor.isOwner) return;
  processing.add(receipt);
  if (button) button.disabled = true;
  try {
    // Retrying an acknowledgement must not charge LP a second time.
    let result = actor.getFlag("world", "dbuImpactReceipts")?.[receipt];
    if (!result) {
      const resolved = { ...attackForResolvedTarget(attack, key), damageTargetKey: plan.recipient };
      const outcome = current[key].hiddenOutcome;
      const before = Number(actor.system.lifePoints.value);
      let spill = 0;
      if (plan.kind === "wall") {
        ({ spill } = await handlers.wall(actor, null, resolved, outcome.incomingDamage, plan.recipient));
      } else if (plan.kind === "spill") {
        await handlers.prepared(actor, { ...resolved, woundTotal: plan.spill, baseWoundTotal: plan.spill },
          { incomingDamage: outcome.incomingDamage });
      } else if (plan.kind === "deflectFailed") {
        await handlers.prepared(actor, resolved, { categoryOverride: handlers.upgrade(resolved.damageCategory || resolved.damageCat) });
      } else {
        await globalThis.DBU.applyDamage(actor, resolved, outcome.damageDefense, outcome.incomingDamage);
      }
      result = { spill, inflicted: Math.max(0, before - Number(actor.system.lifePoints.value)) };
      const previous = Object.entries(actor.getFlag("world", "dbuImpactReceipts") || {}).slice(-49);
      await actor.setFlag("world", "dbuImpactReceipts", { ...Object.fromEntries(previous), [receipt]: result });
    }
    await handlers.send({ type: "dbuImpactApplied", messageId: message.id, targetId: key, kind: plan.kind, ...result });
    if (button) button.textContent = "Dano aplicado";
  } catch (error) {
    if (button) button.disabled = false;
    console.error("DBU | Dano local", error);
    ui.notifications.error("Confira a ficha e o card antes de tentar novamente.");
  } finally {
    processing.delete(receipt);
  }
}
