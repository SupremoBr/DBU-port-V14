import { bindRuleSharing } from "../../../helpers/rule-share.mjs";
import { dispatchHudAction } from "./actions.js";
import { bindHudNavigation } from "./navigation.js";
import { attachHudDrag } from "./placement.js";
import { boundHudControls } from "./state.js";

const pendingHudActions = new Set();

function hudActionKey(root, button) {
  const { dbuHudAction, hudId, hudTab, standardKey } = button.dataset;
  return JSON.stringify([root.dataset?.dbuHudSubject, dbuHudAction, hudId, hudTab, standardKey]);
}

export function bindHudControls(root, actor, token, controls) {
  if (!boundHudControls.has(root)) {
    bindRuleSharing(root, actor);
    bindHudNavigation(root, controls.renderCombatHud);
    boundHudControls.add(root);
  }
  for (const button of root.querySelectorAll("[data-dbu-hud-action]")) {
    const key = hudActionKey(root, button);
    if (pendingHudActions.has(key)) button.setAttribute?.("aria-busy", "true");
    if (boundHudControls.has(button)) continue;
    boundHudControls.add(button);
    button.addEventListener("click", async event => {
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled || pendingHudActions.has(key)) return;
      pendingHudActions.add(key);
      button.setAttribute?.("aria-busy", "true");
      try {
        await dispatchHudAction(button, actor, token, controls);
      } catch (error) {
        console.error("DBU HUD | Ação", error);
        ui.notifications.error(error?.message || "Erro executando ação do HUD.");
      } finally {
        pendingHudActions.delete(key);
        for (const control of root.querySelectorAll('[aria-busy="true"]')) {
          if (hudActionKey(root, control) === key) control.removeAttribute?.("aria-busy");
        }
      }
    });
  }

  attachHudDrag(root, ".dbu-hud-player-card", "combatHudVitals", controls.scheduleHudRender);
  attachHudDrag(root, ".dbu-hud-allies-panel", "combatHudAllies", controls.scheduleHudRender);
}
