import { MODULE_ID } from "./module-id.js";

const hudKey = "combatHudPlayerPreferences";
export const racialMacroDefaultsKey = "racialPassiveMacroDefaults";
export const confirmTargetsKey = "confirmSelectedAttackTargets";
let saveQueue = Promise.resolve();

function playerScope() {
  const generation = Number(game.release?.generation ?? String(game.version).split(".")[0]);
  return generation >= 13 ? "user" : "client";
}

export function readPlayerSetting(key, fallback) {
  try { return game.settings.get(MODULE_ID, key) ?? fallback; }
  catch { return fallback; }
}

export function registerPlayerPreferences() {
  const settings = game.settings;
  if (!settings.settings.has(`${MODULE_ID}.${hudKey}`)) settings.register(MODULE_ID, hudKey, {
    name: "DBU: preferências individuais do HUD",
    scope: playerScope(), config: false, type: Object, default: {}
  });
  if (!settings.settings.has(`${MODULE_ID}.${racialMacroDefaultsKey}`)) settings.register(MODULE_ID, racialMacroDefaultsKey, {
    name: "DBU: macros raciais definidos pelo mestre",
    scope: "world", config: false, type: Object, default: {}
  });
  if (!settings.settings.has(`${MODULE_ID}.${confirmTargetsKey}`)) settings.register(MODULE_ID, confirmTargetsKey, {
    name: "DBU: confirmar alvos já selecionados",
    hint: "Ao desmarcar, o ataque usa os alvos válidos que você já selecionou. Sem alvos, o seletor ainda abre.",
    scope: playerScope(), config: true, type: Boolean, default: true
  });
}

export function hudPreferences() {
  return readPlayerSetting(hudKey, {});
}

export function hudPreference(key, fallback) {
  const saved = hudPreferences();
  return Object.hasOwn(saved, key) ? saved[key] : readPlayerSetting(key, fallback);
}

export function saveHudPreferences(updates) {
  const save = saveQueue.catch(() => {}).then(() => game.settings.set(MODULE_ID, hudKey, {
    ...readPlayerSetting(hudKey, {}), ...updates
  }));
  saveQueue = save;
  return save;
}

export async function migrateHudPreferences() {
  const saved = readPlayerSetting(hudKey, {});
  if (Object.keys(saved).length) return;
  const prefix = `${MODULE_ID}.combatHud`;
  const legacy = Object.fromEntries(Array.from(game.settings.settings)
    .filter(([key, config]) => key.startsWith(prefix) && key !== `${MODULE_ID}.${hudKey}` && config.scope === "client")
    .map(([key]) => key.slice(MODULE_ID.length + 1))
    .map(key => [key, readPlayerSetting(key, undefined)])
    .filter(([, value]) => value !== undefined));
  if (Object.keys(legacy).length) await saveHudPreferences(legacy);
}

export function confirmSelectedAttackTargets() {
  return readPlayerSetting(confirmTargetsKey, true);
}
