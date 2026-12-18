import { onAutomationChatRender } from "../package.mjs";
import { listenRequests } from "./core/authorized-request.js";
import {
  getManeuverAction, getManeuverFavorites, getStandardFavorites, listManeuverActions,
  registerManeuverAction, resolveManeuverAction, runManeuverAction, setManeuverFavorites,
  setStandardFavorites, toggleManeuverFavorite, toggleStandardFavorite
} from "./standard-actions/catalog.js";
import { bindManeuverChat } from "./standard-actions/chat.js";
import { inspectResolvedClashes } from "./standard-actions/clash.js";
import {
  FAVORITES_SETTING, MODULE_ID, SYS_ID, currentGrapple, registerStandardActionProvider,
  standardActionsSpent, state
} from "./standard-actions/core.js";
import {
  getStandardPendingActions, respondExploitPending, terrainExploit
} from "./standard-actions/exploit.js";
import { ensureGrappleConditions, validateGrappleMovement } from "./standard-actions/grapple-state.js";
import {
  beginTurnGrappleEscape, respondGrappleEscape, respondSyntheticGrappleClash
} from "./standard-actions/grapple.js";
import { openManeuverCategoryPreview, openStandardMenu } from "./standard-actions/menu.js";
import { ensurePowerBuff, powerUpRules } from "./standard-actions/power-up.js";
import { expireRecoveryAtTurnStart } from "./standard-actions/recovery.js";
import { standardSocketHandler } from "./standard-actions/socket-handler.js";
import { collisionDamage } from "./standard-actions/throw.js";
import {
  cleanupStandardActor, combatActorById, combatCursor, processTimedEffectsAtTurnChange
} from "./standard-actions/timers.js";

export {
  validateGrappleMovement, getStandardPendingActions, respondExploitPending, respondGrappleEscape,
  respondSyntheticGrappleClash, terrainExploit, registerManeuverAction, getManeuverAction,
  resolveManeuverAction, listManeuverActions, getStandardFavorites, setStandardFavorites,
  toggleStandardFavorite, getManeuverFavorites, setManeuverFavorites, toggleManeuverFavorite,
  runManeuverAction, openStandardMenu, openManeuverCategoryPreview, cleanupStandardActor,
  standardActionsSpent, registerStandardActionProvider
};

let standardSettingsPrepared = false;
function registerStandardSettingsNow() {
  if (!globalThis.game?.settings) return;
  const key = `${MODULE_ID}.${FAVORITES_SETTING}`;
  if (game.settings?.settings?.has?.(key)) return;
  game.settings.register(MODULE_ID, FAVORITES_SETTING, {
    name: "DBU HUD — Standard favoritos",
    scope: "client",
    config: false,
    type: String,
    default: '["attack","transform"]'
  });
}

export function registerStandardActionSettings() {
  if (standardSettingsPrepared) return;
  standardSettingsPrepared = true;
  registerStandardSettingsNow();
}

export function initializeStandardActionsAutomation() {
  if (state.initialized) return state;
  state.initialized = true;
  Hooks.on("updateActor",(actor,changes)=>{
    const changed = changes.system?.rules093State;
    if (!changed || !("spectator" in changed || "supportTarget" in changed)) return;
    for (const c of game.combat?.combatants || []) {
      if (c.actor && c.actor.uuid !== actor.uuid) {
        c.actor.reset();
        if (c.actor.sheet?.rendered) c.actor.sheet.render(false);
      }
    }
  });
  Hooks.on("updateCombat",(combat,changes)=>{
    if (!("turn" in changes || "round" in changes)) return;
    for (const {actor} of combat.combatants) if (actor?.system.aptitudes?.rapidMovementBonus) actor.reset();
  });
  if (state.socketHandler) try { Hooks.off("createChatMessage", state.socketHandler); } catch { /* A previous hook may already be gone. */ }
  state.socketHandler = listenRequests("standard", standardSocketHandler);
  state.hooks.updateActor = Hooks.on("updateActor", (actor, changes) => {
    const keys = Object.keys(changes || {}).join(" ");
    if (foundry.utils.hasProperty(changes || {}, "system.tracking.powerStacks")) {
      setTimeout(() => ensurePowerBuff(actor).catch(error => console.error("DBU Standard | power sync", error)), 30);
    }
    if (foundry.utils.hasProperty(changes || {}, "system.conditions")) {
      setTimeout(() => ensureGrappleConditions(actor).catch(error => console.error("DBU Standard | grapple condition lock", error)), 35);
    }
    if (keys.includes("clashes") || foundry.utils.hasProperty(changes || {}, `flags.${SYS_ID}.clashes`)) {
      setTimeout(() => inspectResolvedClashes(actor).catch(error => console.error("DBU Standard | clash resolve", error)), 40);
    }
  });
  state.hooks.updateCombat = Hooks.on("updateCombat", (combat, changes) => {
    const turnChanged = foundry.utils.hasProperty(changes || {}, "round") || foundry.utils.hasProperty(changes || {}, "turn");
    const previousActorId = state.lastCombatCursor?.actorId || null;
    const nextActorId = combat?.combatant?.actor?.id || null;
    processTimedEffectsAtTurnChange(combat, changes).catch(error => console.error("DBU Standard | timed effects", error));
    expireRecoveryAtTurnStart(combat, changes).catch(error => console.error("DBU Standard | recovery expiry", error));
    beginTurnGrappleEscape(combat, changes).catch(error => console.error("DBU Standard | grapple escape", error));
    if (turnChanged) {
      // v1.8.12: updateActor já mantém Power Buff sincronizado. Na troca de turno
      // revisamos apenas os dois Actors afetados, em vez de todos os Actors do mundo.
      const ids = new Set([previousActorId, nextActorId].filter(Boolean));
      setTimeout(() => {
        for (const actorId of ids) {
          const actor = combatActorById(combat, actorId);
          if (actor && (game.user?.isGM || actor.isOwner)) ensurePowerBuff(actor).catch(() => {});
        }
      }, 120);
    }
  });
  state.hooks.renderChatMessage = onAutomationChatRender(bindManeuverChat);
  state.lastCombatCursor = game.combat ? combatCursor(game.combat) : null;
  setTimeout(() => {
    for (const actor of (game.actors?.contents || [])) {
      if (game.user?.isGM || actor.isOwner) ensurePowerBuff(actor).catch(() => {});
    }
  }, 250);
  return state;
}

export const StandardActions = {
  registerManeuverAction,
  registerStandardActionProvider,
  listManeuverActions,
  getManeuverAction,
  open: openStandardMenu,
  openCategoryPreview: openManeuverCategoryPreview,
  run: runManeuverAction,
  favorites: getStandardFavorites,
  getManeuverFavorites,
  setFavorites: setStandardFavorites,
  setManeuverFavorites,
  toggleFavorite: toggleStandardFavorite,
  toggleManeuverFavorite,
  getGrappleState: currentGrapple,
  validateGrappleMovement,
  getPendingActions: getStandardPendingActions,
  respondExploitPending,
  respondGrappleEscape,
  respondSyntheticGrappleClash,
  powerUpRules,
  collisionDamage,
  cleanupActor: cleanupStandardActor
};
