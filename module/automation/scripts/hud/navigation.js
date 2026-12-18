import { hudPreference as setting } from "../core/player-preferences.js";
import { openGmPanel } from "../gm-panel.js";
import { hudTabsForActor } from "../hud-v2-menu.js";
import { HUD_TABS_SETTING, state } from "./state.js";

export function selectHudTab(button, actor, renderCombatHud) {
  let tab = null;
  if (button.dataset.dbuHudAction === "hud-tab") {
    const id = String(button.dataset.hudTab || "");
    if (!hudTabsForActor(actor.system, setting(HUD_TABS_SETTING)).some(entry => entry.id === id)) return;
    if (id === "gm-panel") return openGmPanel({ toggle: false });
    if (state.hudTab !== id) tab = id;
  }
  state.hudTab = tab;
  state.hudSelected = null;
  state.hudDetail = false;
  state.query = state.type = "";
  return renderCombatHud();
}

export async function showHudDetail(button, renderCombatHud) {
  const action = button.dataset.dbuHudAction;
  state.hudDetail = action === "hud-select";
  if (state.hudDetail) state.hudSelected = button.dataset.hudId;
  const root = await renderCombatHud();
  const back = root?.querySelector('[data-dbu-hud-action="hud-back"]');
  if (state.hudDetail && back?.getClientRects().length) back.focus({ preventScroll: true });
  if (!state.hudDetail) {
    root?.querySelector('[data-dbu-hud-action="hud-select"][aria-pressed="true"]')?.focus({ preventScroll: true });
  }
  return root;
}

export function bindHudNavigation(root, renderCombatHud) {
  root.addEventListener?.("input", event => {
    const input = event.target;
    if (!input.matches("[data-hud-search], [data-hud-type]") || event.isComposing) return;
    const search = input.hasAttribute("data-hud-search");
    state[search ? "query" : "type"] = input.value;
    const cursor = search ? input.selectionStart : null;
    void renderCombatHud().then(() => {
      const next = root.querySelector(search ? "[data-hud-search]" : "[data-hud-type]");
      next?.focus({ preventScroll: true });
      if (cursor != null) next?.setSelectionRange(cursor, cursor);
    });
  });
  root.addEventListener?.("keydown", event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.key === "Escape" && state.hudTab) {
      event.preventDefault(); event.stopPropagation();
      const back = root.querySelector('[data-dbu-hud-action="hud-back"]');
      if (state.hudDetail && back?.getClientRects().length) back.click();
      else root.querySelector('[data-dbu-hud-action="hud-tab-close"]')?.click();
    } else if (event.key === "/" && !event.target.matches("input,select,textarea")) {
      const search = root.querySelector("[data-hud-search]");
      if (search) {
        event.preventDefault();
        if (search.getClientRects().length) search.focus();
        else {
          state.hudDetail = false;
          void renderCombatHud().then(menu => menu?.querySelector("[data-hud-search]")?.focus());
        }
      }
    } else if (!event.target.matches("input,select,textarea") && /^[1-9]$/.test(event.key)) {
      const tab = root.querySelectorAll("[data-hud-tab]")[Number(event.key) - 1];
      if (tab) { event.preventDefault(); tab.click(); }
    }
  });
}
