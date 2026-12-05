import { CATALOGS_093 } from "../../rules/catalogs-v093.mjs";
import { battleBornCaps093 } from "../../rules/runtime-v093.mjs";
import { chaosDieView093, rollChaosDie093, promptChaosDieExtra093 } from "../../rules/chaos-die-v093.mjs";
import { racialResourceView093, promptPressureCheck093, adjustRacialResource093, rollPhantomSteadfast093, useMakyanPower093 } from "../../rules/racial-resources-v093.mjs";

export function hudRacialResources(actor) {
  const system = actor.system;
  const view = racialResourceView093(actor);
  const rows = [];
  function add(group, id, label, enabled, run) {
    rows.push({ group, id, label, enabled, run });
  }
  function tracker(key, name, count, max = Infinity) {
    add(name, key + "-remove", "Remover", count > 0, () => adjustRacialResource093(actor, key, -1));
    add(name, key + "-add", "Adicionar", count < max, () => adjustRacialResource093(actor, key, 1));
  }
  if (view.hasAttackCheck) add("Demonic Pressure", "pressure-attack", `Ataque ${view.attackChecks}/3`, view.canAttack, () => promptPressureCheck093(actor, "attack"));
  if (view.hasDefenseCheck) add("Demonic Pressure", "pressure-defense", `Defesa ${view.defenseChecks}/2`, view.canDefend, () => promptPressureCheck093(actor, "defense"));
  if (view.hasSteadfastCheck) add("Demonic Resilience", "pressure-steadfast", "Após falhar Steadfast", view.canSteadfast, () => promptPressureCheck093(actor, "steadfast"));
  if (view.hasPhantomSteadfast) add("Fallen Idol", "phantom", "Rolar Steadfast", true, () => rollPhantomSteadfast093(actor));
  if (view.makyanPower) add("Makyan Power", "makyan", "Após Power Up", view.canUseMakyanPower, () => useMakyanPower093(actor));
  if (view.pressure) {
    tracker("demonicPower", `Demonic Power · ${view.power}`, view.power);
    tracker("demonicFatigue", `Demonic Fatigue · ${view.fatigue}`, view.fatigue);
  }
  if (view.arcosian) tracker("overwhelm", `Overwhelm · ${view.overwhelm}/4`, view.overwhelm, 4);
  const born = CATALOGS_093.racialTraits.saiyan.find(trait => trait.name === "Born for Battle");
  if (system.race === "saiyan" && system.racialTraits?.includes(born.id)) {
    const caps = Object.entries(battleBornCaps093(system));
    const counts = caps.map(([roll, cap]) => `${roll} ${system.battleBorn?.[roll] || 0}/${cap}`).join(" · ");
    add("Battle Born · " + counts, "battle-born", "Distribuir stack", caps.some(([roll, cap]) => (system.battleBorn?.[roll] || 0) < cap),
      () => actor.sheet._battleBornGrantStack("HUD"));
  }
  const chaos = chaosDieView093(actor);
  if (chaos) {
    add("Chaos Die", "chaos", "Rolar", chaos.canRoll, () => rollChaosDie093(actor));
    if (chaos.canReroll) add("Chaos Die", "reroll", "Rerrolar", true, () => rollChaosDie093(actor, game.combat, "reroll"));
    if (chaos.extras.length) add("Chaos Die", "extra", "Rolagem extra", true, () => promptChaosDieExtra093(actor));
  }
  return rows;
}
