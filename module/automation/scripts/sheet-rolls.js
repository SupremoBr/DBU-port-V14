import { registerRollRequests } from "./core/roll-request.js";
import { resolveHudClash, checkedSkill } from "./hud-clash.js";
import { resolveSurge } from "./surge-resolution.js";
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
    surge: resolveSurge
  });
}
