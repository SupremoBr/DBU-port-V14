import { readAutomationFlag } from "../../package.mjs";
// DBU Automation — Standard Actions context/helpers
import {
  actorInActiveCombat,
  activeCombatForActor,
  currentRoundData,
  standardActionCostOf,
  economyActionsSpent
} from "./economy.js";
import { STATE_FLAG } from "./state.js";
import { combatantForIdentity, resolveSceneToken, tokenForActor as findActorToken } from "../core/token-identity.js";

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
export function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}
export function clampInt(value, min, max) {
  return Math.max(min, Math.min(max, Math.trunc(num(value, min))));
}
export function canControl(actor) {
  return !!actor && !!(game.user?.isGM || actor.isOwner);
}
export function actorFromContext(context = {}) {
  const tok = tokenFromContext(context);
  if (tok?.actor) return tok.actor;
  const direct = context?.actor;
  if (direct?.documentName === "Actor") return direct;
  if (direct?.actor?.documentName === "Actor") return direct.actor;
  if (context?.actorId) return game.actors?.get?.(context.actorId) || null;
  const controlled = (canvas?.tokens?.controlled || []).find(t => canControl(t?.actor));
  return controlled?.actor || game.user?.character || null;
}
export function tokenFromContext(context = {}, actor = null) {
  const direct = context?.token?.object ?? context?.token ?? null;
  if (direct?.actor) return direct;
  if (context?.tokenId) {
    const byId = resolveSceneToken(context?.sceneId, context.tokenId);
    if (byId?.actor) return byId;
  }
  const subject = actor || context?.actor || (context?.actorId && game.actors?.get?.(context.actorId));
  return findActorToken(subject) || null;
}
export function combatantForActor(actor, combat = game.combat) {
  return combatantForIdentity(actor, null, combat);
}
export function inActiveCombat(actor) {
  return actorInActiveCombat(actor);
}
export function roundTrackingMeta(actor) {
  return inActiveCombat(actor) ? {} : { dbuOutsideCombat: true };
}
export function isActorsTurn(actor) {
  const active = activeCombatForActor(actor);
  if (!active) return true;
  return active.combat?.combatant?.id === active.combatant?.id;
}
export function getCurrentRoundData(actor) {
  return currentRoundData(actor);
}
export function roundUses(actor, key) {
  if (!inActiveCombat(actor)) return 0;
  const { round } = getCurrentRoundData(actor);
  return round.actions.filter(a => !a?.dbuOutsideCombat && (a?.dbuStandardKey === key || a?.type === key)).length;
}
export function powerUpUseCount(actor) {
  if (!inActiveCombat(actor)) return 0;
  const { round } = getCurrentRoundData(actor);
  return (round.actions || []).filter(a => !a?.dbuOutsideCombat && (a?.dbuPowerUpUse === true || (a?.type === "power-up" && !a?.dbuExtraPowerStack))).length;
}
export function actionCostOf(row) {
  return standardActionCostOf(row);
}
export function standardActionsSpent(actor) {
  return economyActionsSpent(actor);
}
export function baseTier(actor) {
  return Math.max(1, num(actor?.system?.baseTier, Math.ceil(num(actor?.system?.tier, 1) / 2)));
}
export function tier(actor) {
  return Math.max(1, num(actor?.system?.tier, 1));
}
export function capacity(actor) {
  const max = Math.max(0, num(actor?.system?.status?.maxCapacity ?? actor?.system?.capacity?.max, 0));
  const spent = Math.max(0, num(actor?.system?.status?.capacitySpent, 0));
  return { max, spent, left: Math.max(0, max - spent) };
}
export function currentGrapple(actor) {
  const st = readAutomationFlag(actor, STATE_FLAG) || {};
  return st?.grapple?.active ? st.grapple : null;
}
export function tokenDocumentOf(token) {
  return token?.document ?? token ?? null;
}
export function participantRef(actor, token = null) {
  const document = tokenDocumentOf(token || actor?.token);
  const sceneId = document?.parent?.id || document?.scene?.id || canvas?.scene?.id || null;
  return {
    actorId: actor?.id || null,
    actorUuid: actor?.uuid || document?.actor?.uuid || null,
    tokenId: document?.id || null,
    sceneId
  };
}
export function participantFromGrapple(grapple, role) {
  const stored = grapple?.[role] || {};
  return {
    actorId: stored.actorId || grapple?.[`${role}Id`] || null,
    actorUuid: stored.actorUuid || null,
    tokenId: stored.tokenId || grapple?.[`${role}TokenId`] || null,
    sceneId: stored.sceneId || grapple?.sceneId || null
  };
}
export function resolveParticipantToken(ref = {}) {
  if (ref.tokenId && canvas?.scene?.id === ref.sceneId) {
    const placeable = canvas?.tokens?.get?.(ref.tokenId);
    if (placeable) return placeable;
  }
  const scene = ref.sceneId ? game.scenes?.get?.(ref.sceneId) : canvas?.scene;
  return scene?.tokens?.get?.(ref.tokenId) || null;
}
export function resolveParticipantActor(ref = {}) {
  const token = resolveParticipantToken(ref);
  if (token?.actor) return token.actor;
  if (ref.actorUuid && typeof globalThis.fromUuidSync === "function") {
    const document = globalThis.fromUuidSync(ref.actorUuid);
    if (document?.documentName === "Actor") return document;
    if (document?.actor) return document.actor;
  }
  return ref.actorId ? game.actors?.get?.(ref.actorId) || null : null;
}
export function grappleActor(grapple, role) {
  return resolveParticipantActor(participantFromGrapple(grapple, role));
}
export function allText(value, out = []) {
  if (value == null) return out;
  if (typeof value === "string") {
    if (value.trim()) out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const v of value) allText(v, out);
    return out;
  }
  if (typeof value === "object") {
    for (const v of Object.values(value)) allText(v, out);
  }
  return out;
}

export function gridDistanceSquares(a, b) {
  if (!a || !b) return Infinity;
  const grid = canvas?.grid?.size || canvas?.dimensions?.size || 100;
  const ac = a.center || { x: a.x + a.w / 2, y: a.y + a.h / 2 };
  const bc = b.center || { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  return Math.max(Math.abs(ac.x - bc.x), Math.abs(ac.y - bc.y)) / grid;
}

export function meleeSquares(actor) {
  const raw = actor?.system?.status?.meleeReach ?? actor?.system?.status?.meleeRange ?? 1;
  if (Number.isFinite(Number(raw))) return Math.max(1, Number(raw));
  const m = String(raw).match(/1\s*\+\s*(\d+)/);
  if (m) return 1 + Number(m[1]);
  const first = String(raw).match(/\d+/);
  return Math.max(1, Number(first?.[0] || 1));
}

export function targetOne(context, label) {
  const list = Array.from(game.user?.targets || []).filter(t => t?.actor);
  if (list.length !== 1) {
    ui.notifications.warn(`${label}: marque exatamente 1 alvo.`);
    return null;
  }
  return list[0];
}

export async function postRuleCard(actor, title, html) {
  if (!actor) return ui.notifications.warn(`DBU ${title}: selecione seu personagem.`);
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor }),
    content: `<div class="dbu-attack-roll"><h3 class="dbu-attack-title"><span class="dbu-card-title-text"><i class="fas fa-book-open"></i> ${esc(actor.name)} — ${esc(title)}</span></h3><div class="dbu-card-body"><div class="dbu-defend-guide">${html}</div></div></div>`
  });
}
