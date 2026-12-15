import { tokenForActor } from "./token-identity.js";
import { hudPreference, saveHudPreferences } from "./player-preferences.js";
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

// Keep macro choices in each user’s settings, including when a GM records the gain.
const preferenceKey = actor => `racialPassiveMacros:${game.user.id}:${actor.uuid}`;

export function racialPassiveMacroPreferences(actor) {
  return hudPreference(preferenceKey(actor), {});
}

export async function saveRacialPassiveMacroPreferences(actor, values) {
  const entries = racialPassiveMacroEvents(actor).flatMap(([event]) => values[event] ? [[event, values[event]]] : []);
  return saveHudPreferences({ [preferenceKey(actor)]: Object.fromEntries(entries) });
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
  Hooks.on("updateActor", (actor, changes, options, userId) => {
    if (!Array.isArray(options?.dbuRacialPassives)) return;
    const expanded = foundry.utils.expandObject(changes);
    const events = options.dbuRacialPassives.filter(event => eventCommitted(expanded, event));
    void runRacialPassiveMacros(actor, events, userId).catch(error => console.error("DBU | Macros raciais", error));
  });
}
