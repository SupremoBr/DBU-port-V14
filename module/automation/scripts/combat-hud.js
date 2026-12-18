import { isRelevantCombatMessage } from "./combat-panel.js";
import { listenRequests } from "./core/authorized-request.js";
import { migrateHudPreferences, hudPreference as setting } from "./core/player-preferences.js";
import { actorIdentity, tokenIdentity, tokenSceneId } from "./core/token-identity.js";
import { advanceTurn } from "./hud/actions.js";
import { registerSettingsNow } from "./hud/preferences.js";
import {
  addTokenHudButton, applyUiState, closeCombatHud, ensureLauncher, openCombatHud,
  openCombatHudPreferences, renderCombatHud, scheduleHudRender, syncEnabledState, toggleCombatHud
} from "./hud/render.js";
import { state } from "./hud/state.js";
import { canControl } from "./hud/subject.js";

const VERSION = "1.9.18 DEV";

export { payHudKi } from "./hud/shortcuts.js";
export {
  attachHudListeners, closeCombatHud, openCombatHud, openCombatHudPreferences,
  renderCombatHud, scheduleHudRender, toggleCombatHud
} from "./hud/render.js";

export function registerCombatHudSettings() {
  registerSettingsNow({ applyUiState, syncEnabledState, openCombatHudPreferences });
}

function isHudRelevantActorId(actorId) {
  if (!actorId) return false;
  return actorId === state.actorId || state.relevantActorIds?.has?.(actorId);
}

function refreshAdventureEquipment(item) {
  if (state.hudTab !== "adventure" || !item.parent) return;
  const actor = item.parent;
  if (tokenIdentity(actor) ? state.relevantActorKeys.has(actorIdentity(actor)) : actor.id === state.actorId) scheduleHudRender(80);
}

function removeOldHooks() {
  const old = globalThis.DBU_COMBAT_HUD_AUTOMATION;
  for (const [hook, id] of Object.entries(old?.hooks || {})) {
    try { Hooks.off(hook === "createChatMessageTurn" ? "createChatMessage" : hook, id); } catch { /* An old HUD hook may already be gone. */ }
  }
}

export function initializeCombatHudAutomation() {
  registerCombatHudSettings();
  void migrateHudPreferences().catch(error => console.warn("DBU HUD | Preferências", error));
  removeOldHooks();

  state.hooks = {
    createChatMessageTurn: listenRequests("advance-turn", advanceTurn),
    renderTokenHUD: Hooks.on("renderTokenHUD", addTokenHudButton),
    controlToken: Hooks.on("controlToken", (token, controlled) => {
      if (!controlled || !canControl(token?.actor)) return;
      if (state.open || setting("combatHudAutoOpen", false)) {
        state.open = true;
        state.actorId = token.actor.id;
        state.tokenId = token.id;
        state.sceneId = tokenSceneId(token) || canvas?.scene?.id;
        scheduleHudRender(30);
      }
    }),
    dbuBattleRegionChanged: Hooks.on("dbuBattleRegionChanged", () => scheduleHudRender()),
    updateActor: Hooks.on("updateActor", actor => {
      if (tokenIdentity(actor)) {
        if (state.relevantActorKeys.has(actorIdentity(actor))) scheduleHudRender(80);
      } else if (isHudRelevantActorId(actor?.id)) {
        // Base Actor updates can affect linked Tokens, but not other unlinked
        // Synthetic Actors that happen to share its ID.
        scheduleHudRender(80);
      }
    }),
    updateToken: Hooks.on("updateToken", tokenDocument => {
      if (state.relevantTokenKeys.has(tokenIdentity(tokenDocument))) scheduleHudRender(80);
    }),
    createItem: Hooks.on("createItem", refreshAdventureEquipment),
    updateItem: Hooks.on("updateItem", refreshAdventureEquipment),
    deleteItem: Hooks.on("deleteItem", refreshAdventureEquipment),
    deleteToken: Hooks.on("deleteToken", tokenDocument => {
      if (state.tokenId && tokenIdentity(tokenDocument) === `Scene.${state.sceneId}.Token.${state.tokenId}`) {
        closeCombatHud();
      } else if (state.relevantTokenKeys.has(tokenIdentity(tokenDocument))) {
        scheduleHudRender(80);
      }
    }),
    updateCombat: Hooks.on("updateCombat", () => scheduleHudRender(60)),
    updateCombatant: Hooks.on("updateCombatant", () => scheduleHudRender(60)),
    deleteCombat: Hooks.on("deleteCombat", () => scheduleHudRender(60)),
    targetToken: Hooks.on("targetToken", user => {
      if (user?.id === game.user?.id) scheduleHudRender(30);
    }),
    createChatMessage: Hooks.on("createChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    updateChatMessage: Hooks.on("updateChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    deleteChatMessage: Hooks.on("deleteChatMessage", message => {
      if (isRelevantCombatMessage(message)) scheduleHudRender(90);
    }),
    canvasReady: Hooks.on("canvasReady", () => {
      ensureLauncher();
      scheduleHudRender(100);
    }),
    deleteActor: Hooks.on("deleteActor", actor => {
      if (actor?.id === state.actorId) closeCombatHud();
    })
  };

  ensureLauncher();
  globalThis.DBU_COMBAT_HUD_AUTOMATION = {
    version: VERSION,
    initialized: true,
    state,
    hooks: state.hooks,
    open: openCombatHud,
    close: closeCombatHud,
    toggle: toggleCombatHud,
    render: renderCombatHud,
    preferences: openCombatHudPreferences
  };
  console.log(`DBU Automation ${VERSION} | HUD de Combate pronto`);
  return globalThis.DBU_COMBAT_HUD_AUTOMATION;
}
