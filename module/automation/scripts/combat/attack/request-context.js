import { readAutomationFlag } from "../../../package.mjs";
import { STATE_FLAG } from "../../standard-actions/state.js";
import { baseTier, roundUses } from "../../standard-actions/context.js";
import { collisionDamage } from "../../standard-actions/throw.js";
import { getTerrainLiftState } from "../../maneuvers.js";

// Rebuild special maneuver context from the live sheet, never from client damage values.
export function requestContext(packet, actor, targets, selection) {
  const context = { skipAreaTemplate: true };
  if (!packet.mode) return context;
  if (packet.mode === "multipleArms") return { ...context, attackMode: "multipleArms", basicOnly: true, effectiveType: "instant" };
  if (targets.length !== 1) return null;
  const target = targets[0];
  if (packet.mode === "throw") {
    const terrain = getTerrainLiftState(actor);
    const ref = actor.system.attackRefs?.[Number(packet.source.match(/^ref_(\d+)$/)?.[1])];
    if (!terrain || roundUses(actor, "throw") || !/^DBUA_THROW_\w+$/.test(ref?.description || "") ||
        ref.foundation !== "Physical" || ref.profile !== "Simple" ||
        selection.wager > Math.ceil(Number(actor.system.kiPool?.value || 0) / 4)) return null;
    const h = Math.min(4, Math.max(1, Math.trunc(Number(terrain.hardness) || 1)));
    return { ...context, attackMode: "throw", standardActionKey: "throw", throwHardness: h,
      throwFeatureLabel: terrain.label || "Feature", flatDamageLabel: "Collision H" + h,
      flatDamageBonus: collisionDamage(h, baseTier(actor)) };
  }
  if (packet.mode !== "exploit" || typeof packet.pendingId !== "string") return null;
  const all = readAutomationFlag(actor, STATE_FLAG + ".pendingActions") || {};
  const pending = all[packet.pendingId];
  if (pending?.type !== "exploit" || pending.status !== "resolving" ||
      pending.source?.actorId !== target.actor.id || (pending.source.tokenId && pending.source.tokenId !== target.id) ||
      (pending.source.sceneId && pending.source.sceneId !== packet.scene) ||
      (pending.recipient?.tokenId && pending.recipient.tokenId !== packet.token)) return null;
  return { ...context, attackMode: "exploit", basicOnly: true, effectiveType: "out-of-sequence",
    timingOverride: true, exploitPendingId: packet.pendingId, exploitSource: String(pending.reason || "Exploit"),
    exploitRecoveryActorId: target.actor.id };
}
