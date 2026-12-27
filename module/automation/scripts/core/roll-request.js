import { sendRequest, listenRequests } from "./authorized-request.js";
import { tokenDocument } from "./token-identity.js";

export function rollGM() {
  if (globalThis.game?.user?.isGM) return game.user;
  return Array.from(globalThis.game?.users?.values?.() ?? []).filter(u => u.active && u.isGM)
    .sort((a,b) => a.id.localeCompare(b.id))[0];
}

// Return null only for local execution. Never reroll after a request was sent.
export function requestRoll(actor, kind, choices, token) {
  const gm = rollGM();
  if (!gm || game.user?.isGM) return null;
  const doc = tokenDocument(actor) || tokenDocument(token);
  return sendRequest("sheet-roll", {
    kind, actorId: actor.id, tokenId: doc?.id, sceneId: doc?.parent?.id, choices
  }, gm.id);
}

export function registerRollRequests(handlers) {
  const pending = new WeakMap();
  listenRequests("sheet-roll", async (data, sender) => {
    if (!game.user.isGM || !sender?.active || sender.isGM || typeof data.actorId !== "string" ||
        typeof data.kind !== "string" || !Object.hasOwn(handlers, data.kind) ||
        !data.choices || typeof data.choices !== "object") return;
    const token = data.tokenId && game.scenes?.get(data.sceneId)?.tokens?.get(data.tokenId);
    const actor = data.tokenId ? token?.actor : game.actors?.get(data.actorId);
    if (actor?.id !== data.actorId || actor.type !== "character" || !actor.testUserPermission(sender,"OWNER")) return;
    // Requests may arrive together. Recheck the live resources after earlier rolls finish.
    const task = (pending.get(actor) || Promise.resolve()).catch(() => {}).then(() => {
      if (actor.testUserPermission(sender,"OWNER")) return handlers[data.kind](actor, data.choices, token);
    });
    pending.set(actor,task);
    try { await task; }
    finally { if (pending.get(actor) === task) pending.delete(actor); }
  });
}
