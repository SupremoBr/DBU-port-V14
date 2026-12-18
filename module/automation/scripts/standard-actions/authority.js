import { sendRequest } from "../core/authorized-request.js";
import { MODULE_ID, STATE_FLAG, participantRef, state } from "./core.js";

export function primaryGM() {
  return (game.users?.contents || []).filter(u => u.active && u.isGM).sort((a, b) => String(a.id).localeCompare(String(b.id)))[0] || null;
}

export function isPrimaryGM() {
  const gm = primaryGM();
  return !!gm && gm.id === game.user.id;
}

export function userOwnsActor(user, actor) {
  if (!user || !actor) return false;
  if (user.isGM) return true;
  try { return actor.testUserPermission?.(user, "OWNER") ?? false; } catch { return false; }
}

export function allowedStandardUpdates(updates = {}) {
  const allowed = [
    "system.conditions",
    "system.customBuffs",
    "system.combatTabState",
    "system.kiPool.value",
    "system.status.capacitySpent",
    "system.tracking.powerStacks",
    `flags.${MODULE_ID}.${STATE_FLAG}`
  ];
  const keys = Object.keys(updates || {});
  return keys.length > 0 && keys.every(key => allowed.some(prefix => key === prefix || key.startsWith(`${prefix}.`)));
}

export function requestGM(type, payload = {}) {
  const gm = primaryGM();
  if (!gm) return Promise.reject(new Error("Nenhum GM ativo para validar esta atualização."));
  const requestId = foundry.utils.randomID(16);
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      state.pendingRequests.delete(requestId);
      reject(new Error("O GM não confirmou a atualização dentro do tempo limite."));
    }, 60000);
    state.pendingRequests.set(requestId, { resolve, reject, timeout });
    sendRequest("standard", { type, requestId, ...payload, expiresAt: Date.now() + 60000 }, gm.id).catch(error => {
      clearTimeout(timeout);
      state.pendingRequests.delete(requestId);
      reject(error);
    });
  });
}

export async function gmOrOwnerUpdate(actor, updates, { authorityActor = null } = {}) {
  if (!actor) return false;
  if (game.user.isGM || actor.isOwner) {
    await actor.update(updates);
    return true;
  }
  const result = await requestGM("dbuaStandardActorUpdateRequest", {
    actorRef: participantRef(actor),
    authorityRef: authorityActor ? participantRef(authorityActor) : null,
    updates
  });
  if (!result?.ok) throw new Error(result?.error || `O GM recusou a atualização de ${actor.name}.`);
  return true;
}

export async function gmOrOwnerSetFlag(actor, path, value, { authorityActor = null } = {}) {
  if (!actor) return false;
  if (game.user.isGM || actor.isOwner) {
    await actor.setFlag(MODULE_ID, path, value);
    return true;
  }
  const result = await requestGM("dbuaStandardSetFlagRequest", {
    actorRef: participantRef(actor),
    authorityRef: authorityActor ? participantRef(authorityActor) : null,
    path,
    value
  });
  if (!result?.ok) throw new Error(result?.error || `O GM recusou a sincronização de ${actor.name}.`);
  return true;
}
