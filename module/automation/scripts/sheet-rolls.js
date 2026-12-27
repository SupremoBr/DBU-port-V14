import { registerRollRequests } from "./core/roll-request.js";
import { resolveHudClash, checkedSkill } from "./hud-clash.js";
import { monsterOptions } from "../../rules/character-options-v093.mjs";
import { rollPhantomSteadfast093 } from "../../rules/racial-resources-v093.mjs";

export function registerSheetRolls() {
  registerRollRequests({
    clash: resolveHudClash,
    phantom: actor => rollPhantomSteadfast093(actor),
    skill(actor, choice) {
      const skill = checkedSkill(actor, choice);
      if (!skill) return;
      return actor.sheet._onRollSkill({preventDefault() {}, currentTarget:{dataset:{skill:skill.key, specialty:skill.specialty}}});
    },
    healing(actor, choice) {
      const used = actor.system.combatTabState?.resourceUsage?.encounter?.["surge:maneuver"] || 0;
      if (choice.used !== used || typeof choice.unrelenting !== "boolean" ||
          !["encounter", "granted", "standard"].includes(choice.mode) ||
          (choice.unrelenting && !monsterOptions(actor.system).unrelenting)) return;
      return actor.sheet._onUseSurge({preventDefault() {}, currentTarget:{dataset:{surgeType:"healing"}}},
        {unrelenting:choice.unrelenting, mode:choice.mode});
    }
  });
}
