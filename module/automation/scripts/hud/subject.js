import { resolveSceneToken, tokenForActor } from "../core/token-identity.js";
import { state } from "./state.js";

export function canControl(actor) {
  return !!actor && !!(game.user?.isGM || actor.isOwner);
}

function tokenFromContext(context = {}) {
  const direct = context?.token?.object ?? context?.token ?? null;
  if (direct?.actor) return direct;
  const tokenId = context?.tokenId || null;
  if (tokenId) {
    const byId = canvas?.tokens?.get?.(tokenId);
    if (byId?.actor) return byId;
  }
  return null;
}

function actorFromContext(context = {}) {
  const direct = context?.actor;
  if (direct?.documentName === "Actor") return direct;
  if (direct?.actor?.documentName === "Actor") return direct.actor;
  const token = tokenFromContext(context);
  if (token?.actor) return token.actor;
  if (context?.actorId) {
    const byId = game.actors?.get?.(context.actorId);
    if (byId) return byId;
  }
  return null;
}

function selectedToken() {
  return (canvas?.tokens?.controlled || []).find(token => canControl(token?.actor)) || null;
}

export function resolveHudSubject(context = {}, { keepCurrent = false } = {}) {
  // A bound scene Token is authoritative, even if its Synthetic Actor shares
  // actor.id with several other creatures. Never silently revert to the base.
  if (keepCurrent && state.tokenId) {
    const token = resolveSceneToken(state.sceneId, state.tokenId);
    if (!token?.actor || (state.sceneId && canvas?.scene?.id !== state.sceneId)) {
      return { actor: null, token: null, missingToken: true };
    }
    return { actor: token.actor, token };
  }

  const explicitToken = tokenFromContext(context);
  if (explicitToken?.actor) return { actor: explicitToken.actor, token: explicitToken };

  if (keepCurrent && state.actorId) {
    const actor = game.actors?.get?.(state.actorId) || null;
    return { actor, token: null };
  }

  const actor = actorFromContext(context);
  if (actor) return { actor, token: tokenForActor(actor) };

  const controlled = selectedToken();
  if (controlled?.actor) return { actor: controlled.actor, token: controlled };

  const character = game.user?.character || null;
  return { actor: character, token: tokenForActor(character) };
}
