import { waitForCombatRoll } from "../../core/combat-roll-wait.js";
import { sendRequest, listenRequests } from "../../core/authorized-request.js";
import { roundKey } from "../../../../rules/racial-resources-v093.mjs";
import { attackSources } from "./sources.js";
import { attackChoice } from "./dialog.js";
import { resolveAttackTargets } from "./targets.js";
import { validateActionUse } from "../../action-economy.js";
import { attackSourceIssue } from "./validation.js";
import { dbuRunVisual } from "./visuals.js";

import { resolveSceneToken, sceneCombat } from "../../core/token-identity.js";
import { requestContext } from "./request-context.js";

const channel = "hud-attack";
const busy = new WeakSet();
const pending = new Map();
export const primary = () => game.users.filter(u => u.active && u.isGM).sort((a,b) => a.id.localeCompare(b.id))[0];

function validBonus(value) {
  if (typeof value !== "string" || value.length > 80) return false;
  const formula = value.replace(/\s/g, "");
  if (!formula) return true;
  // Only the additive notation advertised in the attack dialog, never a
  // player-supplied Foundry expression evaluated with GM privileges.
  const terms = formula.split(/(?=[+-])/);
  return terms.length <= 6 && terms.every(term => /^[+-]?(?:\d{1,4}|\d{0,2}d[1-9]\d{0,2})(?:\(b?t\))?$/i.test(term));
}

function attackInputs(input) {
  if (!input || !validBonus(input.strikeExtra) || !validBonus(input.woundExtra)) return null;
  const clean = { strikeExtra: input.strikeExtra, woundExtra: input.woundExtra };
  for (const key of ["enhanced", "combination", "lastResort", "technicianIgnore", "amplifier", "explosiveCharge"]) clean[key] = input[key] === true;
  const grants = input.temporary ?? [];
  if (!Array.isArray(grants) || grants.length > 256 || grants.some(name => typeof name !== "string" || name.length > 100)) return null;
  clean.temporary = grants;
  clean.longRange = input.longRange === true;
  clean.linkWound = input.linkWound === true;
  if (input.revealed != null && (!Number.isSafeInteger(input.revealed) || input.revealed < 0)) return null;
  clean.revealed = input.revealed || 0;
  clean.quickMaster = typeof input.quickMaster === "string" ? input.quickMaster.slice(0, 100) : "";
  for (const key of ["calledShot", "chargingAssault", "drainingAttack", "blueprintAggressor", "useHoming", "hasArea"]) {
    if (typeof input[key] !== "boolean") return null;
    clean[key] = input[key];
  }
  for (const [key, max] of Object.entries({ wager: 1000000, adaptStrike: 100, adaptWound: 100,
    strikeCTMod: 100, woundCTMod: 100, strikeBotch: 10, woundBotch: 10, dimStacks: 1000, areaMagnitude: 5 })) {
    const min = key.endsWith("CTMod") ? -max : 0;
    if (!Number.isSafeInteger(input[key]) || input[key] < min || input[key] > max) return null;
    clean[key] = input[key];
  }
  for (const [key, values] of Object.entries({ damageCategory: ["Standard","Direct","Lethal"],
    areaShape: ["circle","ray","cone"], areaPosition: ["attacker","map"] })) {
    if (!values.includes(input[key])) return null;
    clean[key] = input[key];
  }
  if (typeof input.calledLocation !== "string" || input.calledLocation.length > 100 || /[<>]/.test(input.calledLocation)) return null;
  clean.calledLocation = input.calledLocation;
  clean.areaUseTargets = true;
  return clean;
}

export async function requestHudAttack(actor, attackerToken, choice, targets, context) {
  const gm = primary();
  if (!gm) {
    ui.notifications.warn("O mestre desconectou. Confira o chat antes de repetir.");
    return;
  }
  const selection = attackInputs({ ...choice.selection, hasArea: targets.areaEnabled,
    areaShape: targets.chosenShape, areaMagnitude: targets.chosenMagnitude });
  if (!selection) return ui.notifications.warn("Confira os ajustes. Use bônus como +2, +1d6(T) ou -1d4 e valores inteiros.");
  const id = foundry.utils.randomID();
  const packet = { id, scene: canvas.scene.id, token: attackerToken.id, source: choice.source.key,
    targets: targets.targetTokens.map(t => t.id), selection, round: choice.blueprintRound,
    number: choice.expectedAttackNum, release: choice.chargeReleaseActive,
    origin: targets.areaResolution?.areaData?.origin,
    mode: context.attackMode || "", pendingId: context.exploitPendingId || "" };
  const wait = waitForCombatRoll(id, gm.id);
  pending.set(id, { gm: gm.id, resolve: wait.resolve });
  try {
    if (!await sendRequest(channel, packet, gm.id)) return;
    const data = await wait.response;
    if (!data) {
      ui.notifications.warn("Ataque sem confirmação do mestre. Confira o chat e a ficha antes de repetir.");
      return;
    }
    // Run the player's own visual on their client, with only the public card data.
    await dbuRunVisual(actor, attackerToken, targets.targetTokens, choice.source, data, choice.selected.visual);
    return data;
  } finally {
    wait.close();
    pending.delete(id);
  }
}

async function resolveHudAttack(packet, sender, execute) {
  if (!game.user.isGM || primary()?.id !== game.user.id || !sender?.active || sender.isGM ||
      !packet || typeof packet.id !== "string" || !/^[a-zA-Z0-9]{16}$/.test(packet.id) ||
      typeof packet.scene !== "string" || packet.scene !== (sender.viewedScene || game.scenes?.active?.id || canvas.scene?.id)) return;
  if (typeof packet.token !== "string" || typeof packet.release !== "boolean") return;
  const scene = game.scenes?.get(packet.scene);
  if (!scene && packet.scene !== canvas.scene?.id) return;
  const token = id => {
    const value = resolveSceneToken(packet.scene, id);
    if (!value || value.document) return value;
    // Off-canvas TokenDocuments have no rendered object. Keep the original
    // document for synthetic actors, speaker identity and target references.
    return { id: value.id, name: value.name, actor: value.actor, document: value };
  };
  const attackerToken = token(packet.token);
  const actor = attackerToken?.actor;
  if (!actor?.testUserPermission(sender, "OWNER") || busy.has(actor) || !Array.isArray(packet.targets) ||
      !packet.targets.length || packet.targets.length > (scene?.tokens.size ?? canvas.tokens.placeables.length) ||
      packet.targets.some(id => typeof id !== "string") || new Set(packet.targets).size !== packet.targets.length) return;
  const initialTargets = packet.targets.map(token);
  if (initialTargets.some(t => !t?.actor || t.document.hidden || t.id === attackerToken.id)) return;
  const selection = attackInputs(packet.selection);
  if (!selection || typeof packet.source !== "string") return;

  busy.add(actor);
  try {
    const sheet = actor.sheet;
    await sheet.getData();
    const context = requestContext(packet, actor, initialTargets, selection);
    if (!context) return;
    context.combat = sceneCombat(packet.scene);
    context.luckyRequest = { id: packet.id, ownerId: sender.id };
    const options = attackSources(actor, sheet, context);
    const selected = options?.sources?.find(entry => entry.source.key === packet.source);
    if (!selected) return;
    options.chargeReleaseActive = !!options.chargeState && packet.release === true;
    const choice = attackChoice(actor, options, selection, selected, context.combat);
    if (attackSourceIssue(actor, context, choice.source)) return;
    const targets = await resolveAttackTargets({ actor, attackerToken, context, choice, initialTargets, hasExplicitTargets: true });
    if (!targets?.targetTokens || packet.round !== roundKey(actor, context.combat) ||
        packet.number !== Number(actor.system.combatTabState?.roundAttackCount || 0) + 1 ||
        !validateActionUse(actor, { label: "Ataque", attacking: true, effectiveType: context.effectiveType, timingOverride: context.timingOverride }).ok) return;
    if (selected.source.profile === "Elemental (Fire)" && targets.areaEnabled && packet.origin) {
      const { x, y, direction } = packet.origin;
      if (![x,y,direction].every(Number.isFinite)) return;
      targets.fireOrigin = { x, y, direction, elevation: attackerToken.document.elevation || 0 };
    }
    return await execute(actor, attackerToken, sheet, context, choice, targets, packet.id);
  } finally {
    busy.delete(actor);
  }
}

export function registerHudAttacks(execute) {
  listenRequests(channel, async (packet, sender) => {
    try {
      await resolveHudAttack(packet, sender, execute);
    } catch (error) {
      console.error("DBU | Erro ao processar ataque do HUD", error);
      ui.notifications.error("Falha ao processar o ataque. Confira o tracker antes de repetir.");
    }
  });
  // Only the selected GM's actual document operations can complete a request.
  Hooks.on("createChatMessage", (message, options, userId) => {
    if (!pending.size) return;
    const entry = pending.get(message.getFlag("world", "dbuAttackRequestId"));
    if (entry && entry.gm === userId) entry.resolve(message.getFlag("world", "dbuAttackData"));
  });
  Hooks.on("deleteChatMessage", (message, options, userId) => {
    if (!pending.size) return;
    const request = message.getFlag("DBU-MRR-OLD", "combatRequest");
    if (request?.channel !== channel) return;
    const entry = pending.get(request.packet?.id);
    if (entry && entry.gm === userId) entry.resolve(null);
  });
}
