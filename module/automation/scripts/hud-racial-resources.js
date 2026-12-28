import { roundKey } from "../../rules/racial-resources-v093.mjs";
import { hasHoldingForm, holdingState, holdingCountForRules } from "../../rules/holding-back-effects-v093.mjs";
import { useHoldingFollowUp, useRevealedIgnore, useSlowStarterLegend, useStoredPatience, useWarmUp, releaseEnthusiast } from "./holding-back-actions.js";
import { holdingBackAvailable, holdingBackStacks, holdingBackCap, promptHoldingBack, slowStarterOpening } from "../../rules/holding-back-v093.mjs";
import { talentActive } from "../../rules/character-options-v093.mjs";
import { adaptationView093, adjustAdaptation093, hasUncannyMonster093 } from "../../rules/bio-android-v093.mjs";
import { CATALOGS_093 } from "../../rules/catalogs-v093.mjs";
import { battleBornCaps093 } from "../../rules/runtime-v093.mjs";
import { chaosDieView093, rollChaosDie093, promptChaosDieExtra093, spendChanneledChaos093, useChanneledChaos093 } from "../../rules/chaos-die-v093.mjs";
import { PURE_FORM_093 } from "../../rules/majin-transformations-v093.mjs";
import { racialResourceView093, promptPressureCheck093, adjustRacialResource093, rollPhantomSteadfast093, useMakyanPower093 } from "../../rules/racial-resources-v093.mjs";

const born = CATALOGS_093.racialTraits.saiyan.find(trait => trait.name === "Born for Battle");
const demonSource = "https://dbu-rpg.com/demons/";

export function hudRacialResources(actor) {
  const { system } = actor;
  const view = racialResourceView093(actor);
  const groups = [];

  function group(id, name, counters, rule, source, spendUses = [], rollHistory = [], adjustHint = "") {
    const controls = [];
    groups.push({ id, name, counters, rule, source, controls, spendUses, rollHistory, adjustHint });
    return (key, label, enabled, run, rollId, title) => controls.push({ id: key, label, enabled, run, rollId, title });
  }

  function tracker(add, key, label, count, max = Infinity) {
    add(key + "-remove", "−1 " + label, count > 0, () => adjustRacialResource093(actor, key, -1));
    add(key + "-add", "+1 " + label, count < max, () => adjustRacialResource093(actor, key, 1));
  }

  const holding = holdingState(system);
  const reserved = talentActive(system,"r093_reserved_combatant");
  if (talentActive(system,"slow_starter") || holdingBackStacks(system) > 0 || reserved ||
      holding.restrainedPending || holding.explosivePending || holding.relaxedPending || holding.explosiveRelease
      || hasHoldingForm(system,"explosive") || hasHoldingForm(system,"connoisseur")) {
    const counters = [`${holdingBackStacks(system)}/${holdingBackCap(system)} stacks`];
    if (reserved) counters.push(`Patience ${system.tracking?.patienceStacks || 0}`);
    if (hasHoldingForm(system,"connoisseur")) counters.push(`Revealed ${holding.revealed || 0}`);
    if (hasHoldingForm(system,"explosive")) counters.push(`Power Explosion ${holding.explosion || 0}`);
    const add = group("holding-back", "Se contendo", counters,
      "Holding Back · Instant · 1/rodada. Escolha quantos stacks manter.", "https://dbu-rpg.com/special-maneuvers/");
    add("holding-back", "Se contendo", holdingBackAvailable(actor), () => promptHoldingBack(actor));
    if (slowStarterOpening(actor)) add("slow-starter-opening", "Slow Starter · Se contendo fora de sequência", true, () => promptHoldingBack(actor, {opening:true}));
    if (talentActive(system,"r093_warm_up")) add("warm-up", "Warm Up · 1 Ação", !holding.warmUsed && holdingCountForRules(system)>0, () => useWarmUp(actor));
    if (holding.patiencePending) add("patience", "Converter Patience em Ki", true, () => useStoredPatience(actor));
    if (holding.legendPending) add("slow-legend", "Legend Realized", !holdingBackStacks(system), () => useSlowStarterLegend(actor));
    if (holding.enthusiastOffer) add("enthusiast-release", "Combat Enthusiast · Soltar stacks", true, () => releaseEnthusiast(actor));
    if (holding.revealedFreeRound && holding.revealedFreeRound === roundKey(actor, game.combat)) add("revealed-holding", "Revealed · Se contendo fora de sequência", true, () => promptHoldingBack(actor,{revealed:true}));
    if (holding.revealedOffer) add("revealed-ignore", "Revealed · Ignorar Holding Back", true, () => useRevealedIgnore(actor));
    for (const [key,label] of Object.entries({warmPending:"Warm Up", restrainedPending:"Unleash Your Power",
      relaxedPending:"Relaxed Warrior", explosivePending:"Explosive Power", explosiveRelease:"Explosive Power · Liberar poder"})) {
      if (holding[key]) add(key, label+" · Fora de sequência", true, () => useHoldingFollowUp(actor,key));
    }
  }
  if (view.hasAttackCheck || view.pressure) {
    const counters = [];
    if (view.pressure) counters.push(`Power ${view.power}`, `Fatigue ${view.fatigue}`);
    if (view.hasAttackCheck) counters.push(`Ataque ${view.attackChecks}/3`);
    const add = group("demonic-pressure", "Demonic Pressure", counters,
      "Ao atacar no seu turno, faça um Pressure Check. Sucesso dá Power e falha dá Fatigue. Os usos voltam a cada rodada. Os stacks expiram no início do seu próximo turno.", demonSource);
    if (view.hasAttackCheck) add("pressure-attack", "Rolar ataque", view.canAttack, () => promptPressureCheck093(actor, "attack"));
    if (view.pressure) {
      tracker(add, "demonicPower", "Power", view.power);
      tracker(add, "demonicFatigue", "Fatigue", view.fatigue);
    }
  }
  if (view.hasDefenseCheck || view.hasSteadfastCheck) {
    const add = group("demonic-resilience", "Demonic Resilience", view.hasDefenseCheck ? [`Defesa ${view.defenseChecks}/2`] : [],
      "Use a opção de Pressure Check correspondente ao gatilho. Um sucesso pode aumentar sua Damage Reduction ou transformar uma falha de Steadfast em sucesso.", demonSource);
    if (view.hasDefenseCheck) add("pressure-defense", "Rolar defesa", view.canDefend, () => promptPressureCheck093(actor, "defense"));
    if (view.hasSteadfastCheck) add("pressure-steadfast", "Após falhar Steadfast", view.canSteadfast, () => promptPressureCheck093(actor, "steadfast"));
  }
  if (view.hasPhantomSteadfast) {
    const add = group("fallen-idol", "Fallen Idol", [`Steadfast +${view.steadfast}`],
      "Cada stack de Demonic Power concede +1(T) em Soak e +1 no resultado de Steadfast.", demonSource);
    add("phantom", "Rolar Steadfast", true, () => rollPhantomSteadfast093(actor));
  }
  if (view.makyanPower) {
    const add = group("makyan-power", "Makyan Power", [],
      "Use após Power Up para ganhar um stack de Demonic Power, conforme o último efeito de Demons of the Makyo Star.", demonSource);
    add("makyan", "Após Power Up", view.canUseMakyanPower, () => useMakyanPower093(actor));
  }
  if (view.arcosian) {
    const add = group("overwhelm", "Overwhelm", [`${view.overwhelm}/4`],
      "Ganhe Overwhelm ao acertar um ataque. Cada stack dá +1(T) em Wound. Os stacks zeram ao fim do seu turno.", "https://dbu-rpg.com/arcosians/");
    tracker(add, "overwhelm", "stack", view.overwhelm, 4);
  }
  if (system.race === "saiyan" && system.racialTraits?.includes(born.id)) {
    const caps = Object.entries(battleBornCaps093(system));
    const counters = caps.map(([roll, cap]) => `${roll[0].toUpperCase() + roll.slice(1)} ${system.battleBorn?.[roll] || 0}/${cap}`);
    const add = group("battle-born", "Battle Born", counters,
      "Distribua cada stack recebido entre Strike, Dodge e Wound. Cada stack concede +1(T) à rolagem escolhida.", born.source);
    add("battle-born", "Distribuir stack", caps.some(([roll, cap]) => (system.battleBorn?.[roll] || 0) < cap),
      () => actor.sheet._battleBornGrantStack("HUD"));
  }
  const adaptation = adaptationView093(system);
  if (adaptation) {
    const add = group("adaptation", "Adaptation Points", [`${adaptation.points}/${adaptation.max}`],
      "Power Up concede 1 ponto. Use os pontos na janela de ataque ou defesa para somar +1(T) por ponto à rolagem ou à redução de dano.",
      "https://dbu-rpg.com/bio-android/");
    add("adaptation-spend", "Registrar −1", adaptation.points > 0, () => adjustAdaptation093(actor, -1));
    add("adaptation-add", "Registrar +1", adaptation.points < adaptation.max, () => adjustAdaptation093(actor, 1));
    if (system.racialTraits?.includes("r093_bio_android_combat_blueprint")) {
      const blueprintRule = {
        "Genetic Survivor": "Ao gastar 2+ pontos em DR, pode reduzir em uma categoria o dano recebido. Uma vez por rodada.",
        "Genetic Aggressor": "Ao gastar 2+ pontos em Strike, pode adicionar uma Energy Charge ao ataque. Uma vez por rodada.",
        "Genetic Agility": "Ao gastar 2+ pontos em Dodge, pode ignorar Diminishing Defense nessa manobra. Uma vez por rodada.",
        "Pursuit of Perfection": "Ganhe 1 Adaptation Point no início de cada rodada, até o seu limite."
      }[adaptation.option];
      if (blueprintRule) group("combat-blueprint", "Combat Blueprint", [adaptation.option], blueprintRule, "https://dbu-rpg.com/bio-android/");
    }
  }
  if (hasUncannyMonster093(system)) {
    const add = group("draining-attack", "Draining Attack", [], "1/rodada · 1 ação adicional · 2(T) Ki. Use com um Basic Attack Physical desarmado, sem área nem Ki Wager, ou com uma técnica Physical com Drain Life.", "https://dbu-rpg.com/actions-maneuvers/");
    add("draining-attack", "Abrir ataque", true, async () => {
      const { attack } = await import("./attack.js");
      return attack({ actor, drainingAttack: true });
    });
  }
  const chaos = chaosDieView093(actor);
  if (chaos) {
    const internalized = chaos.dieActive && !system.transformations?.some(form => form.active && form.catalogKey === PURE_FORM_093);
    const source = CATALOGS_093.transformations[internalized ? "r093_chaotic_majin_internalized_chaos" : PURE_FORM_093]?.source;
    const counters = [`Channeled Chaos ${chaos.channeledChaos}`];
    if (chaos.dieActive) counters.unshift(chaos.result ? `D6 · ${chaos.result}` : "Sem resultado");
    const rule = [chaos.effect, chaos.rollStatus, chaos.dieActive ? "O efeito dura até o fim da rodada." : ""].filter(Boolean).join(" · ");
    const add = group("chaos-die", chaos.dieActive ? "Chaos Die" : "Channeled Chaos", counters, rule, source, chaos.spendUses, chaos.rollHistory, chaos.adjustHint);
    if (chaos.dieActive) add("chaos", "Rolar Chaos Die", chaos.canRollOpening, () => rollChaosDie093(actor));
    if (chaos.extras.length) add("extra", "Rolagem extra", chaos.canControl, () => promptChaosDieExtra093(actor));
    for (const use of chaos.spendUses) {
      for (const action of use.actions || []) {
        add("chaos-use-" + action.id, use.name + " · " + use.cost, action.enabled,
          () => useChanneledChaos093(actor, action.id));
      }
    }
    for (const roll of chaos.rollHistory) {
      for (const action of roll.actions) {
        add(`chaos-roll-${roll.id}-${action.id}`, action.label, action.enabled,
          () => useChanneledChaos093(actor, action.id, undefined, roll.id), roll.id, `${action.title} no dado ${roll.number}`);
      }
    }
    add("spend-chaos", "Registrar gasto manual · 1 stack", chaos.canControl && chaos.channeledChaos > 0, () => spendChanneledChaos093(actor));
  }
  return groups;
}
