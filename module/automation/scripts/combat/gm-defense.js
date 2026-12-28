import { waitForCombatRoll } from "../core/combat-roll-wait.js";
import { playerHost, hostUnavailable } from "../core/combat-coordinator.js";
import { sendRequest } from "../core/authorized-request.js";
import { attackTargetKeys, resolveParticipant } from "../core/token-identity.js";

const inFlight = new WeakSet();
const proofs = new WeakMap();

export function defenseNeedsGM(message) {
  const attack = message.getFlag("world", "dbuAttackData");
  if (playerHost(message)) return !!hostUnavailable(message);
  return !!attack?.sealedRoll && !Array.from(game.users).some(user => user.active && user.isGM);
}

export function rememberDefense(message, key, outcome, roll) {
  if (!message || !key || !roll || !game.user.isGM) return;
  const map = proofs.get(message) || new Map();
  map.set(key, { roll, total: outcome.total, type: outcome.defenseType, dice: JSON.stringify(outcome.rollData) });
  proofs.set(message, map);
}

export function defenseProof(message, key, outcome) {
  const record = proofs.get(message)?.get(key);
  if (record && record.total === outcome.total && record.type === outcome.defenseType &&
      record.dice === JSON.stringify(outcome.rollData)) return record.roll;
}

// The defender already acquired the normal per-target lock before the dialog.
export async function requestDefense(message, key, defenseType, adjustments) {
  const gm = game.users.filter(u => u.active && u.isGM).sort((a,b) => a.id.localeCompare(b.id))[0];
  if (!gm || !key) return { cancelled: true };
  const packet = { type: "rollDefense", id: foundry.utils.randomID(), messageId: message.id, defenderId: key, defenseType, adjustments };
  const wait = waitForCombatRoll(packet.id, gm.id);
  const hook = Hooks.on("deleteChatMessage", (doc, options, senderId) => {
    const request = doc.getFlag("DBU-MRR-OLD", "combatRequest");
    if (senderId === gm.id && request?.channel === "defense" && request.packet?.id === packet.id) wait.resolve();
  });
  try {
    if (await sendRequest("defense", packet, gm.id)) await wait.response;
    if (message.getFlag("world", "dbuDefenseStates")?.[key]?.resolved) return { delegated: true };
    ui.notifications.warn("Defesa sem confirmação do mestre. Confira o card antes de repetir.");
    return { cancelled: true };
  } finally {
    wait.close();
    Hooks.off("deleteChatMessage", hook);
  }
}

export async function resolveDefenseRequest(packet, sender, { getState, resolve, publish }) {
  const { messageId, defenderId, defenseType, adjustments } = packet;
  const message = game.messages.get(messageId);
  if (!game.user.isGM || !message?.author?.isGM || !message.getFlag("world", "dbuGMDefense") ||
      !["dodge", "parry", "powerFlare", "directHit", "guard", "crossCounter", "block"].includes(defenseType) ||
      !adjustments || typeof adjustments !== "object" || message.getFlag("world", "dbuCombatRevealed")) return;
  const attack = message.getFlag("world", "dbuAttackData");
  if (!attack?.sealedRoll || !attackTargetKeys(attack).includes(defenderId) ||
      message.getFlag("world", "dbuDefenseStates")?.[defenderId]?.resolved) return;
  const actor = resolveParticipant(defenderId, attack);
  if (!actor?.testUserPermission(sender, "OWNER") || inFlight.has(actor)) return;
  const state = getState(actor, messageId);
  if (!state?.pending || state.lockedBy !== sender.id || state.defenseType !== defenseType || state.resolved) return;
  inFlight.add(actor);
  try {
    const result = await resolve(actor, attack, defenseType, {
      message, deferReveal: true, targetKey: defenderId, submitted: adjustments,
      luckyRequest: { id: packet.id, ownerId: sender.id }
    });
    if (!result?.hiddenOutcome || result.cancelled) return;
    await publish(message, actor, result.status, result.text, { ...result, targetKey: defenderId,
      selectedDefenseType: defenseType, selectedDefenseName: result.hiddenOutcome.name });
  } finally {
    inFlight.delete(actor);
  }
}
