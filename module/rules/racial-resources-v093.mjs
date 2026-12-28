import { areEnemies } from "../automation/scripts/combat-teams.js";
import { luckyRoll } from "../automation/scripts/core/lucky-roll.js";
import { rollGM, requestRoll } from "../automation/scripts/core/roll-request.js";
import { sendLocalRoll } from "../helpers/roll-origin.mjs";
import { adaptationPath093 } from './bio-android-v093.mjs';
import { rollBreakdownHTML } from "../helpers/roll-breakdown.mjs";
import { weatherSteadfastPenalty } from "./region-environment-v093.mjs";
import { sendRequest } from "../automation/scripts/core/authorized-request.js";
import { inCombat093, isOwnTurn093 } from './actions-v093.mjs';
import { racialEffectEnabled093 } from './runtime-v093.mjs';
import { uses093 } from './v093.mjs';
import { Dialog } from '../helpers/foundry-compat.mjs';

const resourcePath = 'system.rules093State.racialResources';
const maxResilienceSuccesses = 2;
const pending = new WeakSet();
const count = value => Math.max(0, Math.trunc(Number(value) || 0));
const has = (system, name, level = 1) => uses093(system) && racialEffectEnabled093(system, name, level);
const pressure = system => has(system, 'Demonic Pressure', 2);
const resilience = system => has(system, 'Demonic Resilience', 2);
const overwhelmEnabled = system => has(system, 'Overwhelming Fighter');

export function resolutionOwner(actor) {
  const users = globalThis.game?.users;
  if (!users || !actor.testUserPermission) return null;
  return Array.from(users).filter(user => user.active && (user.isGM || actor.testUserPermission(user, "OWNER")))
    .sort((a,b) => Number(a.isGM) - Number(b.isGM) || a.id.localeCompare(b.id))[0];
}

function resources(system) { return system.rules093State?.racialResources || {}; }
function resilienceSuccesses(state) {
  // Older actors recorded one active bonus as a boolean.
  return Math.min(maxResilienceSuccesses, count(state.resilienceSuccesses ?? state.resilienceActive));
}
function updateFields(values) {
  return Object.fromEntries(Object.entries(values).map(([key, value]) => [`${resourcePath}.${key}`, value]));
}
export function roundKey(actor, combat) {
  if (inCombat093(actor, combat)) return `${combat.id}:${combat.round}`;
  return `sheet:${actor.system.combatTabState?.currentRound || 1}`;
}

export function pressureTiming093(actor, combat) {
  return { combatId: combat?.id ?? null, round: roundKey(actor, combat),
    turn: combat?.turn ?? null, combatantId: combat?.combatant?.id ?? null };
}

export function pressureTimingMatches093(actor, combat, timing) {
  const current = pressureTiming093(actor, combat);
  return current.combatId === timing.combatId && current.round === timing.round
    && current.turn === timing.turn && current.combatantId === timing.combatantId;
}

export function racialResourceBonuses093(system, tier) {
  const state = resources(system);
  const power = pressure(system) ? count(state.demonicPower) : 0;
  const fatigue = pressure(system) ? count(state.demonicFatigue) : 0;
  const overwhelm = overwhelmEnabled(system) ? Math.min(4, count(state.overwhelm)) : 0;
  const fatiguePenalty = has(system, 'Demonic Pressure', 5) ? fatigue * tier : 0;
  const phantom = has(system, 'Fallen Idol', 3);
  return {
    power, fatigue, overwhelm,
    demonicWound: has(system, 'Demonic Pressure', 4) ? 2 * power * tier : 0,
    defensePenalty: fatiguePenalty,
    soak: (phantom ? power * tier : 0) - fatiguePenalty,
    steadfast: phantom ? power : 0,
    might: power >= 2 && has(system, 'Demonic Pressure', 6) ? tier : 0,
    combatRolls: power >= 2 && has(system, 'Demons of the Makyo Star') ? tier : 0,
    dr: resilience(system) ? 2 * tier * resilienceSuccesses(state) : 0
  };
}

export function applyRacialResources093(system, tier, b = racialResourceBonuses093(system, tier)) {
  if (!uses093(system) || !['demon', 'arcosian'].includes(system.race)) return;
  const { aptitudes, status } = system;
  aptitudes.woundBuffTotal = (aptitudes.woundBuffTotal || 0) + b.demonicWound + b.combatRolls + b.overwhelm * tier;
  aptitudes.strikeBuffTotal = (aptitudes.strikeBuffTotal || 0) + b.combatRolls;
  aptitudes.dodgeBuffTotal = (aptitudes.dodgeBuffTotal || 0) + b.combatRolls;
  status.might = (status.might || 0) + b.might;
  status.mightForClashes = (status.mightForClashes || 0) + b.might;
  if (b.steadfast) aptitudes.steadfastBonus = (aptitudes.steadfastBonus || 0) + b.steadfast;
}

export function applyResilienceSave093(system, tier) {
  const lp = system.lifePoints;
  if (has(system, 'Demonic Resilience') && lp?.max > 0 && lp.value <= Math.floor(lp.max / 4) && system.savingThrows?.cognitive) {
    system.savingThrows.cognitive.bonus += tier;
  }
}

export function racialResourceView093(actor, combat = globalThis.game?.combat) {
  const { system } = actor;
  const b = racialResourceBonuses093(system, system.tier || 1);
  const state = resources(system);
  const key = roundKey(actor, combat);
  const round = state.pressureRound === key ? state : {};
  const hasAttackCheck = has(system, 'Demonic Pressure');
  const hasPhantomSteadfast = has(system, 'Fallen Idol', 3);
  const demon = hasPhantomSteadfast || hasAttackCheck || pressure(system) || resilience(system) || has(system, 'Demonic Resilience', 4);
  const inCombat = inCombat093(actor, combat);
  return {
    show: demon || overwhelmEnabled(system), demon, pressure: pressure(system),
    arcosian: overwhelmEnabled(system), inCombat,
    hasAttackCheck, hasPhantomSteadfast,
    hasDefenseCheck: resilience(system), hasSteadfastCheck: has(system, 'Demonic Resilience', 4),
    canAttack: hasAttackCheck && (!inCombat || isOwnTurn093(actor, combat)) && count(round.attackChecks) < 3,
    canDefend: count(round.defenseChecks) < maxResilienceSuccesses,
    canSteadfast: !state.steadfastCheckUsed,
    canUseCreativity: has(system, 'Demonic Creativity', 4) && state.creativeRound !== key && count(state.creativeUses) < 3,
    makyanPower: pressure(system) && has(system, 'Demons of the Makyo Star', 5),
    canUseMakyanPower: state.makyanPowerRound !== key && count(state.makyanPowerUses) < 3,
    attackChecks: count(round.attackChecks),
    defenseChecks: count(round.defenseChecks),
    overwhelmMaxed: b.overwhelm >= 4,
    overwhelmPips: Array.from({ length: 4 }, (_, index) => index < b.overwhelm),
    overwhelmWound: b.overwhelm * (system.tier || 1),
    ...b
  };
}

export function pressureResult093(roll, { denizen = false, makyan = false, creative = false } = {}) {
  const score = Math.max(0, roll + Number(denizen) - 2 * Number(makyan));
  const success = score >= 4;
  return {
    score, success,
    power: success ? 1 + Number(makyan) : 0,
    fatigue: success ? 0 : 1 + Number(creative)
  };
}

export function pressureAvailable(actor, source, combat) {
  const view = racialResourceView093(actor, combat);
  if (source === 'attack') return has(actor.system, 'Demonic Pressure') && view.canAttack;
  if (source === 'defense') return view.hasDefenseCheck && view.canDefend;
  return source === 'steadfast' && view.hasSteadfastCheck && view.canSteadfast;
}

const healthThresholds = ['bruised', 'injured', 'critical'];
export function failedPressureThreshold093(system, key) {
  const threshold = system.thresholds?.[key];
  return healthThresholds.includes(key) && threshold?.crossed && !threshold.checked && !threshold.steadfast;
}

export function denizenPressureBonus093(actor,combat) {
  if (!actor.uuid || !has(actor.system, "Denizen of the Demon Realm")) return false;
  const combatants = Array.from(combat?.combatants || []);
  const own = combatants.find(row=>row.actor?.uuid === actor.uuid);
  if (!own) return false;
  return combatants.some(row => row.actor && row.actor.uuid !== actor.uuid
    && areEnemies(own.token,row.token,combat) && row.actor.system.conditions?.some(condition =>
      condition.attackSources?.some(source => source.attackerUuid === actor.uuid && source.combatId === combat.id)));
}

export function pressureChoices093(actor,combat) {
  const { system } = actor;
  const view = racialResourceView093(actor, combat);
  return [
    [has(system, 'Denizen of the Demon Realm') && !denizenPressureBonus093(actor,combat), 'denizen', 'Denizen · +1 por condição aplicada fora da automação'],
    [view.canUseCreativity, 'creative', 'Demonic Creativity · 2d10, use o maior'],
    [has(system, 'Demons of the Makyo Star', 4), 'makyan', 'Makyan · −2 no teste, +1 Power se passar']
  ].filter(([enabled]) => enabled);
}

export async function promptPressureCheck093(actor, source, combat = globalThis.game?.combat, triggered = {}) {
  if (!actor?.isOwner && !globalThis.game?.user?.isGM) return;
  const timing = triggered.timing ?? pressureTiming093(actor, combat);
  const isCurrent = () => pressureTimingMatches093(actor, combat, timing);
  if (!isCurrent()) return ui.notifications.info("O gatilho de Pressure Check expirou.");
  const triggers = [
    ['attack', 'Após atacar no próprio turno'],
    ['defense', 'Ao ser alvo de um ataque'],
    ['steadfast', 'Após falhar Steadfast']
  ].filter(([key]) => (!source || key === source) && pressureAvailable(actor, key, combat));
  if (!triggers.length) {
    ui.notifications.warn('Pressure Check indisponível neste turno ou rodada.');
    return;
  }
  const {system} = actor;
  const modifiers = pressureChoices093(actor,combat);
  const thresholds = source === 'steadfast' && !triggered.threshold ? healthThresholds.filter(key => failedPressureThreshold093(system, key)) : [];
  const chooseTrigger = !source;
  const selection = chooseTrigger || modifiers.length || source === 'steadfast' ? await Dialog.wait({
    title: 'Pressure Check',
    content: `<div class="dbua-system-dialog-content dbu-pressure-options">${[
      ...(chooseTrigger ? [`<label>Gatilho <select name="trigger">${triggers.map(([key, label]) =>
        `<option value="${key}">${label}</option>`).join('')}</select></label>`] : []),
      ...(thresholds.length ? [`<label>Steadfast <select name="threshold"><option value="">Outro teste</option>${thresholds.map(key =>
        `<option value="${key}">${key}</option>`).join('')}</select></label>`] : []),
      ...modifiers.map(([, name, label]) => `<div><label><input type="checkbox" name="${name}"> ${label}</label></div>`)
    ].join('')}</div>`,
    buttons: {
      roll: { label: 'Rolar', callback: root => ({
        trigger: source || root.find('[name="trigger"]').val(),
        options: { threshold: triggered.threshold || root.find('[name="threshold"]').val(),
          ...Object.fromEntries(modifiers.map(([, name]) => [name, !!root.find(`[name="${name}"]`).prop('checked')])) }
      }) },
      cancel: { label: 'Cancelar', callback: () => null }
    },
    default: 'roll',
    close: () => null
  }, { classes: ['dbua-system-dialog'], width: 420 }) : { trigger: source, options: {} };
  if (!selection) return;
  if (!isCurrent()) return ui.notifications.info("O turno mudou. O gatilho de Pressure Check expirou.");
  if (triggered.trigger) selection.options.trigger = triggered.trigger;
  const owner = rollGM() || resolutionOwner(actor);
  if (owner && owner.id !== game.user.id) {
    return sendRequest("racial-resolution", { kind: "pressure", actorUuid: actor.uuid,
      source: selection.trigger, options: selection.options, ...timing }, owner.id);
  }
  const result = await rollPressure093(actor, selection.trigger, selection.options, combat, timing);
  if (!result) ui.notifications.warn('Pressure Check indisponível neste turno ou rodada.');
  return result;
}

function makyanRegen(system, before, gained) {
  if (!gained || !has(system, 'Demons of the Makyo Star', 3)) return {};
  const tier = system.tier || 1;
  const gainsMight = before < 2 && before + gained >= 2 && has(system, 'Demonic Pressure', 6);
  const might = (system.status?.might || 0) + (gainsMight ? tier : 0);
  const current = system.kiPool?.value || 0;
  const max = system.kiPool?.max ?? current;
  return { 'system.kiPool.value': Math.min(max, current + gained * Math.ceil(might / 4)) };
}

function resourceMacroEvents(current, next, source) {
  const events = ['overwhelm', 'demonicPower', 'demonicFatigue', 'resilienceSuccesses'];
  return events.flatMap(id => {
    const before = id === 'resilienceSuccesses' ? resilienceSuccesses(current) : count(current[id]);
    const total = next[id];
    return total > before ? [{ id, before, total, source }] : [];
  });
}

export async function rollPressure093(actor, source, options = {}, combat = globalThis.game?.combat,
  timing = pressureTiming093(actor, combat)) {
  const isCurrent = () => pressureTimingMatches093(actor, combat, timing) && pressureAvailable(actor, source, combat)
    && (!options.threshold || failedPressureThreshold093(actor.system, options.threshold));
  if (pending.has(actor) || !isCurrent()) return null;
  pending.add(actor);
  try {
    const key = timing.round;
    const state = resources(actor.system);
    const trigger = typeof options.trigger === "string" && /^[A-Za-z0-9:_-]{1,120}$/.test(options.trigger) ? options.trigger : "";
    const triggerUsed = live => trigger && live.pressureRound === key && (live.pressureTriggers || []).includes(trigger);
    if (triggerUsed(state)) return null;
    const creative = !!options.creative && has(actor.system, 'Demonic Creativity', 4)
      && state.creativeRound !== key && count(state.creativeUses) < 3;
    const denizen = denizenPressureBonus093(actor,combat) || (!!options.denizen && has(actor.system, 'Denizen of the Demon Realm'));
    const makyan = !!options.makyan && has(actor.system, 'Demons of the Makyo Star', 4);
    const roll = await new Roll(creative ? '2d10kh' : '1d10').evaluate();
    if (!isCurrent()) return null;
    await luckyRoll(actor, roll, 'Pressure Check', combat, {canReroll: isCurrent});
    if (!isCurrent()) return null;

    const live = resources(actor.system);
    if (triggerUsed(live)) return null;
    const result = pressureResult093(roll.total, { denizen, makyan, creative });
    const resetRound = live.pressureRound !== key;
    const values = resetRound ? { pressureRound: key, attackChecks: 0, defenseChecks: 0, pressureTriggers: [] } : {};
    if (trigger) values.pressureTriggers = [...(resetRound ? [] : live.pressureTriggers || []),trigger];
    if (source === 'attack') values.attackChecks = (resetRound ? 0 : count(live.attackChecks)) + 1;
    if (source === 'defense') {
      values.defenseChecks = (resetRound ? 0 : count(live.defenseChecks)) + 1;
      if (result.success) {
        values.resilienceSuccesses = Math.min(maxResilienceSuccesses, resilienceSuccesses(live) + 1);
      }
    }
    if (source === 'steadfast') values.steadfastCheckUsed = true;
    if (creative) {
      values.creativeRound = key;
      values.creativeUses = count(live.creativeUses) + 1;
    }

    let regen = {};
    if (pressure(actor.system)) {
      const before = count(live.demonicPower);
      if (result.power) values.demonicPower = before + result.power;
      if (result.fatigue) values.demonicFatigue = count(live.demonicFatigue) + result.fatigue;
      regen = makyanRegen(actor.system, before, result.power);
    }
    const changes = { ...updateFields(values), ...regen };
    if (source === 'steadfast' && result.success && failedPressureThreshold093(actor.system, options.threshold)) {
      changes[`system.thresholds.${options.threshold}.checked`] = true;
      Object.assign(changes, steadfastDemonicRecovery093(actor.system, changes['system.kiPool.value']));
    }
    await actor.update(changes, { dbuRacialPassives: resourceMacroEvents(live, values, source) });

    const outcome = result.success ? 'Sucesso' : 'Falha';
    const gain = pressure(actor.system) ? (result.success ? ` · +${result.power} Demonic Power` : ` · +${result.fatigue} Demonic Fatigue`) : '';
    const replacement = source === 'steadfast' && result.success ? ' · trate o Steadfast Check como sucesso' : '';
    await sendLocalRoll(roll, {
      speaker: ChatMessage.getSpeaker({ actor }),
      flavor: `Pressure Check · ${result.score} · ${outcome}${gain}${denizen ? ' · Denizen (+1)' : ''}${makyan ? ' · Makyan (−2)' : ''}${replacement}${rollBreakdownHTML([roll], result.score)}`
    });
    return result;
  } finally {
    pending.delete(actor);
  }
}

export function steadfastDemonicRecovery093(system, existingKi) {
  if (!has(system, "Demonic Resilience", 3) || !system.lifePoints || !system.kiPool) return {};
  const regain = 2 * Math.max(0, Number(system.status?.might) || 0);
  return {
    "system.lifePoints.value": Math.min(system.lifePoints.max, system.lifePoints.value + regain),
    "system.kiPool.value": Math.min(system.kiPool.max, (existingKi ?? system.kiPool.value) + regain)
  };
}

export async function rollPhantomSteadfast093(actor) {
  const system = actor.system;
  if (!has(system, 'Fallen Idol', 3)) return;
  const request = requestRoll(actor, 'phantom', {});
  if (request) return request;
  const { steadfast } = racialResourceBonuses093(system, system.tier || 1);
  const bonus = (system.aptitudes?.steadfastBonus ?? steadfast)
    + (system.talentBonuses?.totals?.steadfast || 0) + (system.legendaryTraitBonuses?.totals?.steadfast || 0) - weatherSteadfastPenalty(system);
  const roll = await new Roll('1d10 + @bonus', { bonus }).evaluate();
  await luckyRoll(actor, roll, 'Steadfast');
  return sendLocalRoll(roll, { speaker: ChatMessage.getSpeaker({ actor }),
    flavor: `Steadfast · Fallen Idol +${steadfast} · alvo 6+` });
}

export async function adjustRacialResource093(actor, key, delta) {
  if (![-1, 1].includes(delta)) return;
  const state = resources(actor.system);
  if (key === 'overwhelm' && overwhelmEnabled(actor.system)) {
    const next = { overwhelm: Math.max(0, Math.min(4, count(state.overwhelm) + delta)) };
    if (next.overwhelm === count(state.overwhelm)) return;
    await actor.update(updateFields(next), { dbuRacialPassives: resourceMacroEvents(state, next, 'tracker') });
  } else if (['demonicPower', 'demonicFatigue'].includes(key) && pressure(actor.system)) {
    const before = count(state[key]);
    const next = { [key]: Math.max(0, before + delta) };
    await actor.update({
      ...updateFields(next),
      ...(key === 'demonicPower' && delta > 0 ? makyanRegen(actor.system, before, delta) : {})
    }, { dbuRacialPassives: resourceMacroEvents(state, next, 'tracker') });
  }
}

export async function useMakyanPower093(actor, combat = globalThis.game?.combat) {
  const view = racialResourceView093(actor, combat);
  if (!view.makyanPower || !view.canUseMakyanPower) return false;
  const state = resources(actor.system);
  const power = count(state.demonicPower);
  await actor.update({
    ...updateFields({ demonicPower: power + 1, makyanPowerRound: roundKey(actor, combat),
      makyanPowerUses: count(state.makyanPowerUses) + 1 }),
    ...makyanRegen(actor.system, power, 1)
  }, { dbuRacialPassives: resourceMacroEvents(state, { demonicPower: power + 1 }, 'makyan') });
  return true;
}

export function racialTurnReset093(system, phase) {
  if (!uses093(system)) return {};
  const state = resources(system);
  const changes = {};
  if (phase === 'start') {
    if (has(system, 'Demonic Pressure', 3)) {
      if (state.demonicPower) changes.demonicPower = 0;
      if (state.demonicFatigue) changes.demonicFatigue = 0;
    }
    if (state.resilienceSuccesses) changes.resilienceSuccesses = 0;
    if (state.resilienceActive) changes.resilienceActive = false;
  } else if (phase === 'end' && state.overwhelm) {
    changes.overwhelm = 0;
  }
  return updateFields(changes);
}

export function racialEncounterReset093(system) {
  if (!uses093(system)) return {};
  const updates = Object.keys(resources(system)).length ? updateFields({
    demonicPower: 0, demonicFatigue: 0, overwhelm: 0, resilienceActive: false, resilienceSuccesses: 0,
    pressureRound: '', attackChecks: 0, defenseChecks: 0, pressureTriggers: [], steadfastCheckUsed: false,
    creativeRound: '', creativeUses: 0, makyanPowerRound: '', makyanPowerUses: 0
  }) : {};
  for (const key of ["holdingBackRound", "luckyRound"]) {
    if (system.rules093State?.[key]) updates[`system.rules093State.${key}`] = "";
  }
  if (system.rules093State?.holdingEffects) updates['system.rules093State.holdingEffects'] = null;
  if (system.rules093State?.adaptation) updates[adaptationPath093] = null;
  if (system.rules093State?.fighter) updates['system.rules093State.fighter'] = null;
  if (system.rules093State?.attackUses) updates['system.rules093State.attackUses'] = null;
  if (system.rules093State?.drainingAttackRound) updates['system.rules093State.drainingAttackRound'] = '';
  return updates;
}

export async function updateRacialTurn093(actor, phase) {
  if (!actor) return;
  const updates = racialTurnReset093(actor.system, phase);
  if (Object.keys(updates).length) await actor.update(updates);
}

export async function clearCombatRacialResources093(combat) {
  for (const actor of new Set(Array.from(combat.combatants || [], c => c.actor))) {
    if (!actor) continue;
    const updates = racialEncounterReset093(actor.system);
    if (Object.keys(updates).length) await actor.update(updates);
  }
}
