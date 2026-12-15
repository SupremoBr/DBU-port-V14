import { MODULE_ID } from "./module-id.js";
import { tokenForActor } from "./token-identity.js";
import { hudPreference, hudPreferences, racialMacroDefaultsKey, readPlayerSetting, saveHudPreferences } from "./player-preferences.js";
import { resolutionOwner } from "../../../rules/racial-resources-v093.mjs";
import { uses093 } from "../../../rules/v093.mjs";

const chaosDieEvents = Array.from({ length: 6 }, (_, index) => [
  `chaosDie:${index + 1}`, `Chaos Die · Face ${index + 1}`
]);
const eventsByRace = {
  majin: chaosDieEvents,
  saiyan: [["battleBorn", "Battle Born · Stack ganho"]],
  arcosian: [["overwhelm", "Overwhelm · Stack ganho"]],
  demon: [
    ["demonicPower", "Demonic Power · Stack ganho"],
    ["demonicFatigue", "Demonic Fatigue · Stack ganho"],
    ["resilienceSuccesses", "Demonic Resilience · Sucesso na defesa"]
  ]
};

export function racialPassiveMacroEvents(actor) {
  if (!uses093(actor.system) || !Object.hasOwn(eventsByRace, actor.system.race)) return [];
  return eventsByRace[actor.system.race];
}

const legacyPrefix = () => `racialPassiveMacros:${game.user.id}:`;
const actorKey = actor => actor.token?.actorId ? `Actor.${actor.token.actorId}` : actor.uuid;
const savedDefaults = () => readPlayerSetting(racialMacroDefaultsKey, {});
const preferenceKey = actor => legacyPrefix() + actorKey(actor);

export function racialPassiveMacroDefaults(actor) {
  const defaults = savedDefaults();
  return defaults[actorKey(actor)] ?? defaults[actor.uuid] ?? {};
}

export function racialPassiveMacroPreferences(actor) {
  const defaults = racialPassiveMacroDefaults(actor);
  if (game.user.isGM) return defaults;
  return { ...defaults, ...hudPreference(preferenceKey(actor), hudPreference(legacyPrefix() + actor.uuid, {})) };
}

let defaultsQueue = Promise.resolve();
function updateDefaults(transform) {
  const result = defaultsQueue.catch(() => {}).then(async () => {
    const current = savedDefaults();
    const next = transform(current);
    if (next !== current) await game.settings.set(MODULE_ID, racialMacroDefaultsKey, next);
  });
  defaultsQueue = result;
  return result;
}

export async function migrateRacialPassiveMacroDefaults() {
  if (!game.user.isGM) return;
  const prefix = legacyPrefix();
  const legacy = Object.entries(hudPreferences()).filter(([key, values]) =>
    key.startsWith(prefix) && Object.keys(values || {}).length);
  if (!legacy.length) return;
  return updateDefaults(current => {
    const missing = Object.fromEntries(legacy.flatMap(([key, values]) => {
      const uuid = key.slice(prefix.length);
      let actor;
      try { actor = globalThis.fromUuidSync?.(uuid); } catch { /* Preserve the saved UUID. */ }
      const target = actor ? actorKey(actor) : uuid;
      return Object.hasOwn(current, target) || Object.hasOwn(current, uuid) ? [] : [[target, values]];
    }));
    return Object.keys(missing).length ? { ...current, ...missing } : current;
  });
}

export async function saveRacialPassiveMacroPreferences(actor, values) {
  if (!game.user.isGM && !actor.isOwner) return;
  const defaults = racialPassiveMacroDefaults(actor);
  const entries = racialPassiveMacroEvents(actor).flatMap(([event]) => {
    if (!Object.hasOwn(values, event)) return [];
    const value = values[event];
    if (game.user.isGM ? !value : value === (defaults[event] ?? "")) return [];
    return [[event, value]];
  });
  const choices = Object.fromEntries(entries);
  if (game.user.isGM) return updateDefaults(current => ({ ...current, [actorKey(actor)]: choices }));
  return saveHudPreferences({ [preferenceKey(actor)]: choices });
}

export function canRunRacialPassiveMacro(macro) {
  return typeof macro?.execute === "function" && macro.canExecute === true;
}

export async function runRacialPassiveMacros(actor, events, userId) {
  if (!Array.isArray(events) || !events.length || !game.user?.active) return;
  if (resolutionOwner(actor)?.id !== game.user.id) return;

  const sender = game.users.get(userId);
  if (!sender || (!sender.isGM && !actor.testUserPermission(sender, "OWNER"))) return;

  const preferences = racialPassiveMacroPreferences(actor);
  const allowed = new Set(racialPassiveMacroEvents(actor).map(([event]) => event));
  for (const event of events) {
    if (!event || !allowed.has(event.id)) continue;
    const macroId = preferences[event.id];
    const macro = macroId && game.macros?.get(macroId);
    if (!canRunRacialPassiveMacro(macro)) continue;

    const token = tokenForActor(actor);
    const passive = event.id.split(":")[0];
    const { before, total, ...data } = event;
    const gained = passive === "chaosDie" ? 1 : total - before;
    // A rules update can grant multiple stacks at once. Give each one its own execution.
    if (!Number.isInteger(gained) || gained <= 0 || gained > 4) continue;
    for (let i = 1; i <= gained; i++) {
      const stackData = passive === "chaosDie" ? {} : { gained, stack: before + i, total };
      try {
        await macro.execute({ ...data, ...stackData, actor, token, passive, passiveEvent: event.id });
      } catch (error) {
        console.error(`DBU | Macro racial ${macro.name}`, error);
        ui.notifications.warn(`O macro racial ${macro.name} falhou.`);
      }
    }
  }
}

function eventCommitted(changes, event) {
  if (typeof event?.id !== "string") return false;
  let path;
  let expected;
  if (event.id.startsWith("chaosDie:")) {
    path = "system.rules093State.chaosDie.rollNumber";
    expected = event.rollNumber;
  } else {
    path = event.id === "battleBorn" ? `system.battleBorn.${event.stackType}` : `system.rules093State.racialResources.${event.id}`;
    expected = event.total;
  }
  const changed = foundry.utils.getProperty(changes, path);
  return Number.isInteger(expected) && changed === expected;
}

let initialized = false;
export function initializeRacialPassiveMacros() {
  if (initialized) return;
  initialized = true;
  void migrateRacialPassiveMacroDefaults().catch(error => console.error("DBU | Migração de macros raciais", error));
  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if (!Array.isArray(options?.dbuRacialPassives)) return;
    const expanded = foundry.utils.expandObject(changes);
    const events = options.dbuRacialPassives.filter(event => eventCommitted(expanded, event));
    void runRacialPassiveMacros(actor, events, userId).catch(error => console.error("DBU | Macros raciais", error));
  });
}
