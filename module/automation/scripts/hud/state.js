export const HUD_TABS_SETTING = "combatHudHiddenTabs";
export const HUD_SPECIAL_SETTING = "combatHudHiddenSpecialManeuvers";
export const HUD_ID = "dbu-combat-hud";
export const LAUNCHER_ID = "dbu-combat-hud-launcher";

export const state = {
  open: false,
  collapsed: false,
  hudTab: null,
  hudSelected: null,
  hudDetail: false,
  query: "",
  type: "",
  actorId: null,
  tokenId: null,
  sceneId: null,
  relevantTokenKeys: new Set(),
  relevantActorKeys: new Set(),
  rendering: false,
  renderAgain: false,
  renderTimer: null,
  relevantActorIds: new Set(),
  hooks: {}
};

export const boundHudControls = new WeakSet();
