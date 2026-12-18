import { sizeLead } from "../../../rules/size-v093.mjs";
import { gmOrOwnerSetFlag, gmOrOwnerUpdate } from "./authority.js";
import {
  STATE_FLAG, currentGrapple, esc, grappleActor, num, participantFromGrapple, participantRef,
  resolveParticipantActor, resolveParticipantToken, tokenDocumentOf
} from "./core.js";
import { economyConditionActive as conditionActive } from "./economy.js";

/**
 * Reusable gate for rules-driven movement. A participant in a Grapple must
 * resolve the DBU 0.9.2 Might Clash before Movement, Thrust/Knockback or a
 * future forced-movement handler changes token coordinates.
 */
export function validateGrappleMovement({ actor, token = null, kind = "movement", clashResolved = false } = {}) {
  const grapple = currentGrapple(actor);
  if (!grapple?.active) return { ok: true, requiresClash: false, kind };
  const ownRef = participantFromGrapple(grapple, grapple.role);
  const otherRole = grapple.role === "grappler" ? "grappled" : "grappler";
  const opponentRef = participantFromGrapple(grapple, otherRole);
  const actorToken = tokenDocumentOf(token || resolveParticipantToken(ownRef));
  const sceneId = actorToken?.parent?.id || actorToken?.scene?.id || canvas?.scene?.id || null;
  if (grapple.sceneId && sceneId && grapple.sceneId !== sceneId) {
    return { ok: false, requiresClash: false, kind, grapple, message: "O Grapple pertence a outra Scene; sincronize os tokens antes de mover." };
  }
  if (!clashResolved && sizeLead(actor, resolveParticipantActor(opponentRef)) < 3) {
    return {
      ok: false,
      requiresClash: true,
      kind,
      grapple,
      opponentActor: resolveParticipantActor(opponentRef),
      opponentToken: resolveParticipantToken(opponentRef),
      message: "Movement durante Grapple exige o Might Clash definido em DBU 0.9.2 antes de alterar a posição."
    };
  }
  return { ok: true, requiresClash: false, kind, grapple, linkedMovement: true };
}

function saiyanTailWeaknessApplies(actor) {
  if (String(actor?.system?.race || "").toLowerCase() !== "saiyan") return false;
  const heritageId = "41c68475bc754d8d";
  if (!(actor.system?.racialTraits || []).includes(heritageId)) return false;
  const sel = actor.system?.racialOptionSelections?.[heritageId];
  const tailed = String(sel?.["1"] ?? sel?.[1] ?? "").toLowerCase() === "tailed";
  if (!tailed) return false;
  const resistant = (actor.system?.talents || []).includes("saiyan_tail_resistance");
  return !resistant;
}

export async function setCondition(actor, id, active, { authorityActor = null } = {}) {
  const conditions = foundry.utils.deepClone(actor.system?.conditions || []);
  let row = conditions.find(c => c.id === id);
  if (!row) {
    const base = (CONFIG.DBU?.conditions || []).find(c => c.id === id) || { id, name: id, maxStacks: 1, effect: "" };
    row = { ...base, active: false, stacks: 0, roundApplied: null };
    conditions.push(row);
  }
  row.active = !!active;
  row.stacks = active ? Math.max(1, num(row.stacks, 0)) : 0;
  await gmOrOwnerUpdate(actor, { "system.conditions": conditions }, { authorityActor });
}

export function grappleConditionSource(grappleId, id) {
  return `grapple:${grappleId}:${id}`;
}

export async function setConditionSource(actor, id, sourceKey, active, { authorityActor = null } = {}) {
  const conditions = foundry.utils.deepClone(actor?.system?.conditions || []);
  let row = conditions.find(condition => condition?.id === id);
  const base = (CONFIG.DBU?.conditions || []).find(condition => condition.id === id) || { id, name: id, maxStacks: 1, effect: "" };
  if (!row) {
    row = { ...base, active: false, stacks: 0, roundApplied: null };
    conditions.push(row);
  }
  const sources = { ...(row.dbuAutomationSources || {}) };
  if (active) {
    if (!Object.keys(sources).length && row.dbuAutomationExternalActive == null) {
      row.dbuAutomationExternalActive = !!row.active;
    }
    sources[sourceKey] = { active: true, appliedAt: Date.now() };
    row.active = true;
    row.stacks = Math.max(1, num(row.stacks, 0));
  } else {
    delete sources[sourceKey];
    if (!Object.keys(sources).length) {
      const external = !!row.dbuAutomationExternalActive;
      row.active = external;
      row.stacks = external ? Math.max(1, num(row.stacks, 0)) : 0;
      delete row.dbuAutomationExternalActive;
    }
  }
  if (Object.keys(sources).length) row.dbuAutomationSources = sources;
  else delete row.dbuAutomationSources;
  await gmOrOwnerUpdate(actor, { "system.conditions": conditions }, { authorityActor });
  return row;
}

export async function establishGrapple(grappler, grappled, pending) {
  const id = foundry.utils.randomID(12);
  const tailProneApplied = !!pending.tail && saiyanTailWeaknessApplies(grappled);
  const grapplerRef = pending?.initiator || participantRef(grappler);
  const grappledRef = pending?.target || participantRef(grappled);
  const sceneId = grapplerRef.sceneId || grappledRef.sceneId || canvas?.scene?.id || null;
  const conditionSources = {
    grapplerGuardDown: sizeLead(grappler, grappled) >= 3 ? null : grappleConditionSource(id, "grappler-guardDown"),
    grappledGuardDown: grappleConditionSource(id, "grappled-guardDown"),
    pinned: grappleConditionSource(id, "pinned"),
    prone: grappleConditionSource(id, "prone")
  };
  const common = {
    active: true,
    id,
    grappleId: id,
    sceneId,
    grappler: grapplerRef,
    grappled: grappledRef,
    grapplerId: grappler.id,
    grappledId: grappled.id,
    grapplerTokenId: grapplerRef.tokenId,
    grappledTokenId: grappledRef.tokenId,
    tailRestrained: !!pending.tail,
    pinned: false,
    tailProneApplied,
    conditionSources,
    createdAt: Date.now()
  };
  await gmOrOwnerSetFlag(grappler, `${STATE_FLAG}.grapple`, { ...common, role: "grappler" }, { authorityActor: grappler });
  await gmOrOwnerSetFlag(grappled, `${STATE_FLAG}.grapple`, { ...common, role: "grappled" }, { authorityActor: grappler });
  if (conditionSources.grapplerGuardDown) await setConditionSource(grappler, "guardDown", conditionSources.grapplerGuardDown, true, { authorityActor: grappler });
  await setConditionSource(grappled, "guardDown", conditionSources.grappledGuardDown, true, { authorityActor: grappler });
  if (tailProneApplied) await setConditionSource(grappled, "prone", conditionSources.prone, true, { authorityActor: grappler });
  if (pending.tail) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: grappler }),
      content: `<div class="dbu-attack-roll"><div class="dbu-card-body"><div class="dbu-defend-guide"><b>Tail Restraint:</b> ${esc(grappled.name)} não pode usar Tail Attack enquanto este Grapple durar.${tailProneApplied ? ` Pela Saiyan Heritage, ${esc(grappled.name)} também fica <b>Prone</b> até escapar do Grapple.` : ""}</div></div></div>`
    });
  }
}

export async function endGrapple(grapple) {
  if (!grapple?.active) return;
  const grappler = grappleActor(grapple, "grappler");
  const grappled = grappleActor(grapple, "grappled");
  const grappledState = grappled ? currentGrapple(grappled) : null;
  const stateForSources = grappledState || grapple;
  const sources = stateForSources?.conditionSources || {};
  const authorityActor = [grappler, grappled].find(actor => actor?.isOwner) || grappler || grappled;
  for (const actor of [grappler, grappled].filter(Boolean)) {
    const own = currentGrapple(actor);
    await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.grapple`, null, { authorityActor });
    await gmOrOwnerSetFlag(actor, `${STATE_FLAG}.launchReady`, null, { authorityActor }).catch(() => {});
    const guardSource = own?.role === "grappler" ? sources.grapplerGuardDown : sources.grappledGuardDown;
    if (guardSource) await setConditionSource(actor, "guardDown", guardSource, false, { authorityActor });
    else if (!own?.conditionSources && !own?.guardDownPreexisting) await setCondition(actor, "guardDown", false, { authorityActor });
  }
  if (grappled && sources.pinned) await setConditionSource(grappled, "pinned", sources.pinned, false, { authorityActor });
  else if (grappled && grappledState?.pinned && !grappledState?.pinnedPreexisting) await setCondition(grappled, "pinned", false, { authorityActor });
  if (grappled && sources.prone) await setConditionSource(grappled, "prone", sources.prone, false, { authorityActor });
  else if (grappled && grappledState?.tailProneApplied && !grappledState?.pronePreexisting) await setCondition(grappled, "prone", false, { authorityActor });
}

export async function ensureGrappleConditions(actor) {
  const gr = currentGrapple(actor);
  if (!gr?.active) return false;
  const missingGuard = !conditionActive(actor, "guardDown");
  const missingPinned = gr.role === "grappled" && gr.pinned && !conditionActive(actor, "pinned");
  const missingProne = gr.role === "grappled" && gr.tailProneApplied && !conditionActive(actor, "prone");
  if (!missingGuard && !missingPinned && !missingProne) return false;
  const sources = gr.conditionSources || {};
  const guardSource = gr.role === "grappler" ? sources.grapplerGuardDown : sources.grappledGuardDown;
  if (missingGuard && guardSource) await setConditionSource(actor, "guardDown", guardSource, true, { authorityActor: actor });
  if (missingPinned && sources.pinned) await setConditionSource(actor, "pinned", sources.pinned, true, { authorityActor: actor });
  if (missingProne && sources.prone) await setConditionSource(actor, "prone", sources.prone, true, { authorityActor: actor });
  return true;
}
