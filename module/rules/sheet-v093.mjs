import { offerDemonTrigger093, registerDemonTriggerCards } from "./demon-triggers-v093.mjs";
import { pressureTimingMatches093, steadfastDemonicRecovery093 } from "./racial-resources-v093.mjs";
import { holdingEntryIssue, holdingFormEntryUpdates } from "./holding-back-effects-v093.mjs";
import { luckyRoll } from "../automation/scripts/core/lucky-roll.js";
import { rollGM } from "../automation/scripts/core/roll-request.js";
import { formFields093, savior, sword, superGenetic, geneticForm } from './additions-v093.mjs';
import { monsterOptions } from './character-options-v093.mjs';
import { sendLocalRoll } from "../helpers/roll-origin.mjs";
import { awakeningAbilities093, updateAwakeningAbility093 } from './awakening-abilities-v093.mjs';
import { addChanneledChaos093, chaosDieView093, promptChaosDieExtra093, rollChaosDie093, useChanneledChaos093 } from "./chaos-die-v093.mjs";
import { monstrousNames, geneticSaves093, shinjinFocus093, bioAndroidFormIssue093, adaptationView093, combatBlueprintRound093, adjustAdaptation093, editUncannyTraits093, uncannyTraitsView093 } from "./bio-android-v093.mjs";
import { hasChaoticMajin093, isInternalizedChaos093, isNullStage093, majinTransformationTraitGrant093, saveMajinTransformationTrait093 } from "./majin-transformations-v093.mjs";
import { weatherSteadfastPenalty } from "./region-environment-v093.mjs";
import { masteryLevel093, masteryLimit093, transformationAspects } from "./transformation-aspects-v093.mjs";
import { bindRuleSharing, ruleShareButton } from "../helpers/rule-share.mjs";
import { adversaryRound093, isAdversary093 } from "./adversaries-v093.mjs";
import { sendRequest, listenRequests } from "../automation/scripts/core/authorized-request.js";
import { attackWeapon093 } from '../helpers/weapon-state.mjs';
import { applyCatalogDescriptions, editCatalogDescription } from './catalog-descriptions.mjs';
import { SUPER_PROFILES_093 } from "./super-profiles-v093.mjs";
import { defendKiCost093 } from "./defenses-v093.mjs";
import { applyLegendRealized093, kiMultiplierEligible093, newLevelOfPower093, requiresTransformationReview093 } from "./transformations-v093.mjs";
import { Dialog } from '../helpers/foundry-compat.mjs';
import { CATALOGS_093 } from './catalogs-v093.mjs';
import { uses093, awakeningLimits, validateTransformationStack, fullAwakeningRecovery, stackedStressRequirement } from './v093.mjs';
import { roundPools093, convertStandardToCounter093, isOwnTurn093, inCombat093, rowActionType093 } from './actions-v093.mjs';
import { tokenForActor } from "../automation/scripts/core/token-identity.js";
import { withFavorite093, validateTechnique093, validateTechniqueUsage093, signatureUseIssue093, maximumWager093, mandatoryChargeReleaseUses093 } from './techniques-v093.mjs';
import { roundKey, resolutionOwner, rollPressure093, adjustRacialResource093, racialEncounterReset093, racialResourceView093, racialTurnReset093, promptPressureCheck093, rollPhantomSteadfast093, useMakyanPower093 } from './racial-resources-v093.mjs';
import { editAttackGrant093 } from './attack-grants-v093.mjs';
import { pendingSteadfast093 } from './health-thresholds-v093.mjs';
import { racialTrackerTraits093 } from './racial-tracker-v093.mjs';
import { battleBornCaps093 } from './runtime-v093.mjs';
const installed = new WeakSet();
const resolvingSteadfast = new WeakSet();
const warn = message => { ui.notifications.warn(message); return false; };
const escape = text => String(text ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

async function resolveSteadfast(actor, key, pending, choice) {
  const system = actor.system;
  const bonus = Number(!!monsterOptions(system).unrelenting) + (system.aptitudes?.steadfastBonus || 0)
    + (system.talentBonuses?.totals?.steadfast || 0) + (system.legendaryTraitBonuses?.totals?.steadfast || 0) - weatherSteadfastPenalty(system);
  const roll = choice === 'roll' ? await new Roll('1d10 + @bonus', { bonus }).evaluate() : null;
  if (roll) await luckyRoll(actor, roll, 'Steadfast');
  const passed = roll ? roll.total >= 6 : choice === 'success';
  const updates = {
    [`system.thresholds.${key}.checked`]: passed,
    [`system.thresholds.${key}.steadfast`]: ''
  };
  if (passed) Object.assign(updates, steadfastDemonicRecovery093(system));
  const log = actor.system.combatTabState?.damageLog || [];
  const eventId = pending.split(':')[1];
  const index = log.findIndex(entry => entry?.steadfastEvent === eventId);
  if (index >= 0) {
    const entries = structuredClone(log);
    entries[index].steadfastResults.push({ threshold: key, passed, roll: roll?.total ?? 'manual' });
    updates['system.combatTabState.damageLog'] = entries;
  }
  const updated = await actor.update(updates, { dbuSteadfast: { key, pending } });
  if (!updated || actor.system.thresholds[key].steadfast === pending) return;
  if (roll) await sendLocalRoll(roll, { speaker: ChatMessage.getSpeaker({ actor }), flavor: `Steadfast · ${key} · ${passed ? 'Sucesso' : 'Falha'}` });
  if (!passed) {
    const combat = game.combat?.combatants?.find(row=>row.actor?.uuid === actor.uuid) ? game.combat
      : game.combats?.find?.(fight=>fight.started && fight.combatants?.find(row=>row.actor?.uuid === actor.uuid));
    await offerDemonTrigger093(actor,"steadfast",combat,"steadfast:"+key+":"+eventId,key);
  }
  if ((pending.startsWith('massive:') || !passed) && actor.system.transformationRules?.combinedStressTest > 0) {
    ui.notifications.info('Se estiver em Form ou Enhancement, confira o Stress Test na aba Transformations.');
  }
}

export async function promptSteadfast(actor, key) {
  if (!actor || (!game.user?.isGM && !actor.isOwner)) return;
  if (!['bruised', 'injured', 'critical'].includes(key) || resolvingSteadfast.has(actor)) return;
  const threshold = actor.system.thresholds?.[key];
  if (!threshold?.crossed || !pendingSteadfast093(threshold)) return;
  const pending = threshold.steadfast;
  const review = pending.startsWith('review:');
  resolvingSteadfast.add(actor);
  try {
    const choice = await Dialog.wait({
      title: `Steadfast · ${key}`,
      content: review
        ? '<p>Confirme a causa da perda de LP e registre o resultado resolvido na mesa.</p>'
        : '<p>Role 1d10 contra 6+. Registre o resultado manualmente se houver um modificador ou efeito especial.</p>'
          + (monsterOptions(actor.system).unrelenting ? '<p>Unrelenting · +1 no teste</p>' : ''),
      buttons: {
        ...(!review ? { roll: { label: 'Rolar', callback: () => 'roll' } } : {}),
        success: { label: 'Registrar sucesso', callback: () => 'success' },
        failure: { label: 'Registrar falha', callback: () => 'failure' },
        cancel: { label: 'Cancelar', callback: () => null }
      },
      close: () => null
    }, { classes: ['dbu-old', 'sheet', 'dbua-system-dialog'], width: 420 });
    if (!choice || actor.system.thresholds[key].steadfast !== pending) return;
    const owner = (choice === "roll" && rollGM()) || resolutionOwner(actor);
    if (owner && owner.id !== game.user.id) {
      await sendRequest("racial-resolution", { kind: "steadfast", actorUuid: actor.uuid, key, pending, choice }, owner.id);
    } else await resolveSteadfast(actor, key, pending, choice);
  } finally {
    resolvingSteadfast.delete(actor);
  }
}

export function registerRacialRequests() {
  registerDemonTriggerCards();
  const queues = new WeakMap();
  const prompted = new WeakMap();
  Hooks.on("updateActor", (actor, changes, options) => {
    if (!options?.dbuHealthDamage || !uses093(actor.system) || resolutionOwner(actor)?.id !== game.user.id) return;
    const markers = prompted.get(actor) || {};
    prompted.set(actor, markers);
    const pending = ["bruised", "injured", "critical"].map(key => [key,
      changes.system?.thresholds?.[key]?.steadfast ?? changes[`system.thresholds.${key}.steadfast`]
    ]).filter(([key, marker]) => typeof marker === "string" && marker.includes(":") && markers[key] !== marker);
    for (const [key, marker] of pending) markers[key] = marker;
    const surge = options.dbuUnrelenting && monsterOptions(actor.system).unrelenting;
    if (!pending.length && !surge) return;
    const next = (queues.get(actor) || Promise.resolve()).then(async () => {
      if (surge && actor.system.lifePoints.value <= 0 && !actor.system.combatTabState?.resourceUsage?.encounter?.triggeredDefeated) {
        const use = await Dialog.confirm({ title: "Unrelenting · Healing Surge",
          content: "<p>Usar Healing Surge fora de sequência antes da derrota? Apenas um efeito Triggered/Defeated por encontro.</p>" });
        if (use) await actor.sheet._onUseSurge({ preventDefault() {}, currentTarget: { dataset: { surgeType: "healing" } } }, { unrelenting: true });
      }
      for (const [key, marker] of pending) {
        if (actor.system.thresholds[key].steadfast === marker) await promptSteadfast(actor, key);
      }
    }).catch(error => ui.notifications.error(error.message));
    queues.set(actor, next);
  });
  listenRequests("racial-resolution", async (data, sender) => {
    if (typeof data.actorUuid !== "string") return;
    const actor = await fromUuid(data.actorUuid);
    if (actor?.documentName !== "Actor" || !sender?.active || (!sender.isGM && !actor.testUserPermission(sender, "OWNER"))) return;
    const roller = ((data.kind === "pressure" || data.choice === "roll") && rollGM()) || resolutionOwner(actor);
    if (roller?.id !== game.user.id) return;
    if (data.kind === "pressure") {
      const combat = data.combatId
        ? (game.combats?.get?.(data.combatId) ?? (game.combat?.id === data.combatId ? game.combat : null))
        : null;
      if (data.combatId && !combat) return;
      if (!pressureTimingMatches093(actor, combat, data)) {
        // Report a late request on the GM, where this validation runs.
        ui.notifications.info("O mestre recebeu um Pressure Check após o fim do turno de origem.");
        return;
      }
      await rollPressure093(actor, data.source, data.options || {}, combat, data);
      return;
    }
    if (data.kind !== "steadfast" || !["bruised","injured","critical"].includes(data.key) ||
        !["roll","success","failure"].includes(data.choice) || resolvingSteadfast.has(actor)) return;
    const threshold = actor.system.thresholds[data.key];
    if (!threshold.crossed || !pendingSteadfast093(threshold) || threshold.steadfast !== data.pending) return;
    resolvingSteadfast.add(actor);
    try { await resolveSteadfast(actor, data.key, data.pending, data.choice); }
    finally { resolvingSteadfast.delete(actor); }
  });
}

export function transformationCanActivate093(actor, rows) {
  if (rows.some(t => t.active && isInternalizedChaos093(t)) && !hasChaoticMajin093(actor.system)) {
    return { ok: false, reason: 'Internalized Chaos exige o Racial Factor Chaotic Majin.' };
  }
  if (rows.some(t => t.active && requiresTransformationReview093(t))) return { ok: false, reason: 'AMB variável: preencha os valores da tabela oficial antes de ativar.' };
  for (const row of rows.filter(t => t.active)) {
    if (row.catalogKey === savior && (actor.system.race !== 'saiyan' || (row.masteryLevel >= 3 && actor.system.baseTier < 4)))
      return {ok:false,reason:'Savior from Heaven exige Saiyan e Tier base 4+ para a terceira maestria.'};
    const wasActive = actor.system.transformations?.some(old=>old.id === row.id && old.active);
    const reason = (!wasActive && holdingEntryIssue(actor.system, row)) || bioAndroidFormIssue093(actor.system, row);
    if (reason) return { ok: false, reason };
  }
  const stacking = validateTransformationStack(rows);
  if (!stacking.ok) return { ok: false, reason: '0.9.3: limite de uma Form e um Enhancement. Enhancement Transcendente ocupa a vaga de Form.' };
  if (isAdversary093(actor.system)) return { ok: true };
  const limits = awakeningLimits(actor.system.baseTier || 1);
  for (const [kind, maximum] of Object.entries(limits)) {
    if (rows.filter(t => t.active && t.transformationType === 'manifested_power' && String(t.awakeningType).toLowerCase() === kind).length > maximum) return { ok: false, reason: `0.9.3: limite ${maximum} de Awakenings ${kind}.` };
  }
  return { ok: true };
}
export async function fullAwakening093(actor, transformationIndex) {
  const rows = structuredClone(actor.system.transformations || []);
  const row = rows[transformationIndex], entry = CATALOGS_093.transformations[row?.catalogKey];
  if (!row || String(row.awakeningType).toLowerCase() !== 'super' || !entry?.traitGroups.some(g => g.kind === 'grandAwakening')) return warn('Selecione uma Super Awakening com Grand Awakening.');
  if (actor.system.rules093State?.fullAwakeningUsed) return warn('Full Awakening já usada neste encontro.');
  const combat = game.combat;
  const participating = inCombat093(actor, combat);
  if (participating && !isOwnTurn093(actor, combat)) return warn('Full Awakening exige seu turno.');
  // The Grand Trigger is a prerequisite selected by the player/GM, never guessed.
  const confirmed = await Dialog.confirm({ title: 'Full Awakening', content: `<p>O Grand Trigger de <b>${escape(row.name)}</b> foi satisfeito? O uso consome 1 Standard Action e recupera ¼ dos máximos de LP e Ki.</p>` });
  if (!confirmed) return false;
  const recovery = fullAwakeningRecovery(actor.system.lifePoints.max, actor.system.kiPool.max);
  const cts = structuredClone(actor.system.combatTabState || {});
  cts.rounds ??= [{ roundNumber: 1, actions: [] }]; if (!cts.rounds.length) cts.rounds.push({ roundNumber: 1, actions: [] });
  cts.rounds.at(-1).actions.push({ type: 'standard', actionCost: 1, description: 'Full Awakening: ' + row.name, dbuOutsideCombat: !participating });
  await actor.update({
    'system.rules093State.fullAwakeningUsed': true,
    'system.rules093State.grandAwakening': participating ? { combatId: combat.id, catalogKey: row.catalogKey } : null,
    'system.combatTabState': cts,
    'system.lifePoints.value': Math.min(actor.system.lifePoints.max, actor.system.lifePoints.value + recovery.life),
    'system.kiPool.value': Math.min(actor.system.kiPool.max, actor.system.kiPool.value + recovery.ki)
  });
  ui.notifications.info('Full Awakening: recuperação aplicada. Resolva o efeito Grand Awakening na fonte oficial.');
  return true;
}

export function installRulesSheet093(Sheet) {
  if (installed.has(Sheet)) return;
  installed.add(Sheet);
  const wrap = (name, fn) => {
    const original = Sheet.prototype[name];
    if (typeof original !== 'function') throw new Error('Método de ficha ausente: ' + name);
    Object.defineProperty(Sheet.prototype, name, { configurable: true, writable: true, value: function(...args) {
      return uses093(this.actor.system) ? fn.call(this, original.bind(this), ...args) : original.apply(this, args);
    } });
  };
  wrap('_getCharacterTraits', function(original, system) {
    return applyCatalogDescriptions(this.actor, 'traits', original(system));
  });
  wrap('_getCharacterTalents', function(original, system) {
    return applyCatalogDescriptions(this.actor, 'talents', original(system));
  });
  wrap('activateListeners', function(original, html) {
    original(html); if (!this.isEditable) return;
    // Both tabs share one boolean. Named duplicates would submit an array.
    html.on('change', '[data-favored-force]', async event => {
      const checked = event.currentTarget.checked;
      const inputs = html.find('[data-favored-force]');
      inputs.prop('checked', checked).prop('disabled', true);
      try {
        await this.actor.update({ 'system.talentSelections.favoredForce': checked });
      } finally {
        inputs.prop('checked', !!this.actor.system.talentSelections?.favoredForce).prop('disabled', false);
      }
    });
    html.on('click', '[data-adversary-instant]', async event => {
      const button = event.currentTarget;
      if (button.disabled) return;
      button.disabled = true;
      try {
        const actor = this.actor;
        const pool = adversaryRound093(actor);
        if (!pool?.actions || (roundPools093(actor).adversary?.remaining || 0) < 2) {
          return warn('São necessárias 2 Adversary Actions nesta rodada.');
        }
        const confirmed = await Dialog.confirm({
          title: 'One-Man Army',
          content: '<p>Gastar 2 Adversary Actions para resolver uma Standard Maneuver de 1 Action como Instant? Resolva a manobra na mesa sem cobrar outra Action.</p>',
          defaultYes: false
        }, { classes: ['dbua-system-dialog'] });
        if (!confirmed) return;
        const current = adversaryRound093(actor);
        if (current?.key !== pool.key || (roundPools093(actor).adversary?.remaining || 0) < 2) {
          return warn('A rodada ou o saldo de Adversary Actions mudou.');
        }
        const previous = actor.system.rules093State?.adversaryInstant;
        const spent = (previous?.key === current.key ? Number(previous.spent) || 0 : 0) + 2;
        await actor.update({ 'system.rules093State.adversaryInstant': { key: current.key, spent } });
      } finally { button.disabled = false; }
    });
    html.on('click', '[data-rules093-steadfast]', async event => {
      const actor = this.actor;
      const key = event.currentTarget.dataset.rules093Steadfast;
      await promptSteadfast(actor, key);
    });
    html.on('click', '[data-rules093-attack-grant]', async event => {
      const { rules093AttackGrant, grantName } = event.currentTarget.dataset;
      await editAttackGrant093(this.actor, Number(rules093AttackGrant), grantName);
    });
    html.on('click', '[data-rules093-resource]', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        if (button.dataset.rules093Resource === 'turn') {
          if (inCombat093(this.actor)) return;
          const { system } = this.actor;
          const changes = { ...racialTurnReset093(system, 'start'), ...racialTurnReset093(system, 'end') };
          if (Object.keys(changes).length) await this.actor.update(changes);
        } else if (button.dataset.rules093Resource === 'steadfast') {
          await rollPhantomSteadfast093(this.actor);
        } else if (button.dataset.rules093Resource === 'makyanPower') {
          if (!(await useMakyanPower093(this.actor))) warn('Power Up Makyan indisponível nesta rodada ou encontro.');
        } else {
          await adjustRacialResource093(this.actor, button.dataset.rules093Resource, Number(button.dataset.delta));
        }
      } finally { button.disabled = false; }
    });
    html.on('click', '[data-dbu-adaptation]', event => adjustAdaptation093(this.actor, Number(event.currentTarget.dataset.dbuAdaptation)));
    html.on('click', '[data-dbu-uncanny]', () => editUncannyTraits093(this.actor));
    html.on('click', '[data-dbu-chaos-tracker]', async event => {
      event.preventDefault();
      const button = event.currentTarget;
      if (button.disabled) return;
      const action = button.dataset.dbuChaosTracker;
      button.disabled = true;
      try {
        if (action === 'roll') {
          await rollChaosDie093(this.actor);
          return;
        }
        if (action === 'extra') {
          await promptChaosDieExtra093(this.actor);
          return;
        }
        if (!await addChanneledChaos093(this.actor)) warn('O ganho manual de Channeled Chaos está indisponível.');
      } finally {
        const view = chaosDieView093(this.actor);
        if (action === 'roll') button.disabled = !view?.canRollOpening;
        else if (action === 'extra') button.disabled = !(view?.canControl && view.extras.length);
        else button.disabled = !view?.canAdjustStacks;
      }
    });
    html.on('click', '[data-dbu-chaos-use]', async event => {
      event.preventDefault();
      const button = event.currentTarget;
      if (button.disabled) return;
      const action = button.dataset.dbuChaosUse;
      const rollId = button.dataset.dbuChaosRoll == null ? undefined : Number(button.dataset.dbuChaosRoll);
      button.disabled = true;
      try {
        if (!await useChanneledChaos093(this.actor, action, undefined, rollId)) warn('Este uso de Channeled Chaos está indisponível.');
      } finally {
        const view = chaosDieView093(this.actor);
        const buttons = rollId == null ? view?.spendUses.flatMap(use => use.actions || [])
          : view?.rollHistory.find(row => row.id === rollId)?.actions;
        button.disabled = !buttons?.some(entry => entry.id === action && entry.enabled);
      }
    });
    html.on('click', '[data-rules093-pressure]', async event => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        await promptPressureCheck093(this.actor, button.dataset.rules093Pressure);
      } finally { button.disabled = false; }
    });
    html.on('change', '[data-awakening-id]', event => updateAwakeningAbility093(this.actor, event.currentTarget));
    html.on('change', '[data-dbu-unique-type]', async event => {
      const { value, dataset } = event.currentTarget;
      const rows = structuredClone(this.actor.system.uniqueAbilities || []);
      const row = rows[Number(dataset.dbuUniqueType)];
      const data = awakeningAbilities093(this.actor.system).catalog[row?.abilityKey] ?? CONFIG.DBU?.uniqueAbilitiesCatalog?.[row?.abilityKey];
      if (data?.abilityType !== 'Technical/Magical' || data.legacy) return;
      if (!['', 'Technical', 'Magical'].includes(value)) return;
      row.abilityType = value;
      await this.actor.update({ 'system.uniqueAbilities': rows });
    });
    html.on('change', '[data-unique-tp-adjustment]', async event => {
      const input = event.currentTarget;
      const rows = structuredClone(this.actor.system.uniqueAbilities || []);
      const row = rows.find(ability => String(ability.id) === input.dataset.uniqueTpAdjustment);
      if (!row || row.free) return;
      const adjustment = Number(input.value);
      if (!Number.isSafeInteger(adjustment) || input.validity?.badInput) {
        input.value = row.tpAdjustment ?? 0;
        return warn('O ajuste de TP deve ser um número inteiro.');
      }
      row.tpAdjustment = adjustment;
      await this.actor.update({ 'system.uniqueAbilities': rows });
    });
    html.on('click', '[data-dbu-edit-attack-visual]', async event => {
      event.preventDefault();
      await game.dbu?.automation?.editAttackVisual?.(this.actor, event.currentTarget.dataset.dbuEditAttackVisual);
    });
    html.on('click', '[data-dbu-edit-transformation-token]', async event => {
      event.preventDefault();
      const index = Number(event.currentTarget.dataset.dbuEditTransformationToken);
      await game.dbu?.automation?.editTransformationToken?.(this.actor, index);
    });
    html.on('click', '[data-dbu-edit-description]', async event => {
      event.preventDefault();
      const { dbuEditDescription, entryId } = event.currentTarget.dataset;
      await editCatalogDescription(this, dbuEditDescription, entryId);
    });
    html.on('click', '[data-rules093-convert]', async event => { event.preventDefault(); const result = await convertStandardToCounter093(this.actor); if (!result.ok) warn(result.reason); });
    html.on('click', '[data-rules093-backup]', event => { event.preventDefault(); game.dbu.exportRulesBackup(); });
    html.on('click', '[data-rules093-born-max]', async event => {
      event.preventDefault();
      if (this.actor.system.rules093State?.bornMaxUsed) return warn('Born for Battle 3 já foi usado neste encontro.');
      const current = this.actor.system.battleBorn || {};
      const updates = {
        'system.rules093State.bornMaxUsed': true,
        'system.rules093State.bornLimitOverride': true
      };
      const events = [];
      for (const stackType of ['strike', 'dodge', 'wound']) {
        const before = current[stackType] || 0;
        updates[`system.battleBorn.${stackType}`] = Math.max(3, before);
        if (before < 3) events.push({ id: 'battleBorn', stackType, before, total: 3, source: 'Born for Battle 3' });
      }
      await this.actor.update(updates, { dbuRacialPassives: events });
    });
    html.on('click', '[data-rules093-adjust]', async event => {
      event.preventDefault();
      const cts = structuredClone(this.actor.system.combatTabState || {});
      cts.rounds ??= []; if (!cts.rounds.length) cts.rounds.push({ roundNumber: 1, actions: [] });
      const round = cts.rounds.at(-1), state = round.rules093 || {};
      const result = await Dialog.wait({ title: 'Actions — efeitos adicionais', content: `<p>Informe os bônus concedidos pelas regras da ficha para esta rodada.</p><label>Standard extras <input id="sa" type="number" min="0" value="${Number(state.standardBonus) || 0}"></label><label>Counter extras <input id="ca" type="number" min="0" max="5" value="${Number(state.counterBonus) || 0}"></label><label><input id="bm" type="checkbox" ${state.bonusMomentum ? 'checked' : ''}>Bonus Momentum nesta rodada</label><label><input id="rm" type="checkbox" ${state.reducedMomentumNext ? 'checked' : ''}>Reduced Momentum na próxima rodada</label>`, buttons: { apply: { label: 'Aplicar', callback: html => ({ standardBonus: Math.max(0,Number(html.find('#sa').val()) || 0), counterBonus: Math.min(5,Math.max(0,Number(html.find('#ca').val()) || 0)), bonusMomentum: !!html.find('#bm').prop('checked'), reducedMomentumNext: !!html.find('#rm').prop('checked') }) }, cancel: { label: 'Cancelar', callback: () => null } } });
      if (!result) return;
      round.rules093 = { ...state, ...result };
      await this.actor.update({ 'system.combatTabState': cts });
    });
    html.on('click', '[data-rules093-full-awakening]', async event => {
      event.preventDefault();
      const candidates = (this.actor.system.transformations || []).map((t,index) => ({ t,index })).filter(({t}) => t.awakeningType === 'Super');
      if (!candidates.length) return warn('Adicione sua Super Awakening primeiro.');
      await fullAwakening093(this.actor, candidates[0].index);
    });
  });
  wrap('getData', async function(original, ...args) {
    const context = await original(...args);
    context.racialResources093 = racialResourceView093(this.actor);
    const kiMultiplierIndex = (this.actor.system.transformations || [])
      .findIndex(form => kiMultiplierEligible093(this.actor.system, form));
    if (kiMultiplierIndex >= 0) context.kiMultiplierControl093 = {index: kiMultiplierIndex};
    context.spiritChoices093 = awakeningAbilities093(this.actor.system).slots;
    context.geneticSaves093 = geneticSaves093(this.actor.system);
    context.shinjinFocus093 = shinjinFocus093(this.actor.system);
    context.adaptation093 = adaptationView093(this.actor.system);
    if (context.adaptation093) {
      const { points, max } = context.adaptation093;
      context.adaptationPips093 = Array.from({ length: max }, (_, index) => index < points);
    }
    context.uncanny093 = uncannyTraitsView093(this.actor.system);
    context.chaosDie093 = chaosDieView093(this.actor);
    context.racialTrackerTraits = racialTrackerTraits093(this.actor.system, context.characterTraits);
    context.canEditAttackVisual = context.editable && !!game.dbu?.automation?.editAttackVisual;
    context.canEditTransformationToken = context.editable && !!game.dbu?.automation?.editTransformationToken;
    context.rules093Pools = roundPools093(this.actor);
    context.canExportRulesBackup = !!game.user.isGM;
    context.battleBornTraitId = CATALOGS_093.racialTraits.saiyan.find(t => t.name === 'Born for Battle').id;
    context.rules093Born = (this.actor.system.racialTraits || []).includes(context.battleBornTraitId);
    return context;
  });
  wrap('_prepareTechniquesData', function(original, ...args) {
    original(...args);
    args[0].superProfileOptions093 = Object.keys(SUPER_PROFILES_093);
    args[0].techniqueTypeOptions = { signature: 'Super', super: 'Super', ultimate: 'Ultimate', dramatic_finisher: 'Dramatic Finisher' };
  });
  wrap('_prepareCombatData', function(original, context, system) {
    original(context, system);
    const desc = { parry: 'Strike físico em vez de Dodge; penalidade de 1(bT) por EC/Power Shot do ataque.', directHit: 'Soak +½. Se sofrer 0 dano contra 2+ EC ou Wager ≥¼ Max Capacity do atacante, ele recebe Shaken.', powerFlare: 'Wound contra Wound: apenas um resultado maior que o do atacante evita o dano. Base KP 0; Ki Wager normal.', crossCounter: 'Defense Value pela metade; depois do Clash, faça um Basic Attack OoS contra o atacante.', guard: 'Wound recebido pela metade, Damage Category −1; custo (8 + até 4 EC)(bT).' };
    this._defendCatalog = (this._defendCatalog || []).map(d => ({ ...d, costT: ['powerFlare','crossCounter'].includes(d.key) ? 0 : d.costT, desc: desc[d.key] || d.desc }));
    context.defendOptions = this._defendCatalog.map(d => ({ ...d, costLabel: d.key === 'guard' ? '8(bT) + EC' : '0 KP' }));
    this._trackerDefend.maxFlareWager = maximumWager093(this.actor, null, 0);
  });
  wrap('_calcGuardKiCost', function(original, system) { return defendKiCost093(system, 'guard', system.damageCalc?.incomingEC); });
  wrap('_onTrackerAddAction', async function(original, event) {
    const type = event.currentTarget?.dataset?.defaultType || 'standard';
    const pool = roundPools093(this.actor)[type === 'defend' || type === 'counter' ? 'counter' : 'standard'];
    if (!['instant','out-of-sequence'].includes(type) && pool.remaining < 1) return warn('Sem Actions disponíveis. Remova uma ação planejada, aplique o bônus permitido pela regra ou converta Standard → Counter.');
    return original(event);
  });
  for (const name of ['_onRollTrackerAttack','_onRollTrackerTransform','_onUseTrackerGrapple','_onUseTrackerThrust','_onUseTrackerTerrify','_onUseTrackerFeint','_onUseTrackerDirtyTrick','_onInitiateDuel','_onRollTrackerDefend']) {
    wrap(name, async function(original, event, ...args) {
      const index = Number(event.currentTarget?.dataset?.actionIndex);
      const rounds = this.actor.system.combatTabState?.rounds || [];
      const round = rounds.find(r => r.roundNumber === Number(event.currentTarget?.dataset?.round));
      const row = round?.actions?.[index];
      if (!row) return original(event, ...args);
      if (round !== rounds.at(-1)) return warn('0.9.3: Actions de rodadas anteriores expiraram.');
      if (row.source?.startsWith('tech_')) {
        const tech = this.actor.system.signatureTechniques?.find(t => 'tech_'+t.id === row.source);
        if (tech) {
          if (this.actor.system.minion?.enabled && /ultimate|dramatic[ _-]*finisher/i.test(tech.type || '')) return warn('Minions não podem usar Ultimates ou Dramatic Finishers.');
          const result = validateTechnique093(withFavorite093(tech, this.actor.system), this.actor.system); if (!result.ok) return warn(result.issues.join('; '));
          const chargeUses = name === '_onRollTrackerAttack' && args[0]?.prepareOnly
            ? mandatoryChargeReleaseUses093(this.actor, row.source) : 0;
          const ignored = args[0]?.prepareOnly && args[0]?.sourceOverride?.ignoreDisadvantages;
          const restriction = signatureUseIssue093(this.actor, ignored ? { ...tech, disadvantages: [] } : tech, { chargeUses });
          // The HUD checks again after the player chooses Technician.
          const choosing = name === '_onRollTrackerAttack' && !args[0]?.prepareOnly
            && this.actor.system.racialTraits?.includes('r093_mutation_technician')
            && globalThis.canvas?.ready && tokenForActor(this.actor);
          if (restriction && !choosing) return warn(restriction);
          if (inCombat093(this.actor)) { const usage = validateTechniqueUsage093(this.actor, tech, { excludeIndex: index }); if (!usage.ok) return warn(usage.reason); }
        }
      }
      if (name === '_onRollTrackerAttack') {
        if (row.source?.startsWith('ref_')) {
          const ref = this.actor.system.attackRefs?.[Number(row.source.slice(4))];
          const issue = ref && attackWeapon093(this.actor, ref).issue;
          if (issue) return warn(issue);
        }
        const technique = this.actor.system.signatureTechniques?.find(t => 'tech_'+t.id === row.source);
        if ((Number(row.kiWager) || 0) > maximumWager093(this.actor, technique || (this._trackerSourceGroups || []).flatMap(g => g.sources).find(s => s.key === row.source), Number(row.kiCost) || 0)) return warn('Ki Wager acima do limite atual de Capacity/Ki. Full Wager usa a Capacity restante.');
        if (row.rules093Executed) return warn('Esta ação já foi executada. Use um novo registro para outra manobra.');
      }
      const type = rowActionType093(row);
      if (!args[0]?.prepareOnly && inCombat093(this.actor) && type === 'standard' && !isOwnTurn093(this.actor)) {
        ui.notifications.info('Manobra fora do turno. Confirme a concessão do talento, traço ou efeito na mesa.');
      }
      const attacksBefore = this.actor.system.combatTabState?.roundAttackCount || 0;
      const result = await original(event, ...args);
      if (name === '_onRollTrackerAttack' && (this.actor.system.combatTabState?.roundAttackCount || 0) > attacksBefore) {
        const cts = structuredClone(this.actor.system.combatTabState || {});
        cts.rounds.at(-1).actions[index].rules093Executed = true;
        await this.actor.update({ 'system.combatTabState': cts });
      }
      return result;
    });
  }
  wrap('_addTransformationFromCatalog', async function(original, key) {
    const entry = CATALOGS_093.transformations[key];
    if (!entry) return;
    if (isInternalizedChaos093({ catalogKey: key }) && !hasChaoticMajin093(this.actor.system)) return warn("Internalized Chaos exige o Racial Factor Chaotic Majin.");
    const originals = this.actor.system.transformations || [];
    let origin;
    if (key === sword) {
      const eligible = originals.filter(t=>transformationAspects(this.actor.system,t).includes('Super Saiyan Form') && t.transformationType?.startsWith('form'));
      if (!eligible.length) return warn('Super Saiyan Sword exige uma forma com o aspecto Super Saiyan Form.');
      const choice = eligible.length === 1 ? eligible[0].id : await Dialog.wait({
        title:'Super Saiyan Sword', content:'<label>Forma original<select id="sword-base">'+eligible.map(t=>`<option value="${t.id}">${escape(t.name)}</option>`).join('')+'</select></label>',
        buttons:{ok:{label:'Escolher',callback:html=>Number(html.find('#sword-base').val())}},close:()=>null
      });
      origin = eligible.find(t=>t.id === choice);
      if (!origin) return;
    }
    const proposed = [...(this.actor.system.transformations || []), { ...entry, transformationType: entry.category, active: entry.category === 'manifested_power' && !entry.requiresReview }];
    const validation = transformationCanActivate093(this.actor, proposed);
    if (!validation.ok) return warn(validation.reason);
    await original(key);
    const rows = structuredClone(this.actor.system.transformations || []);
    const row = rows.at(-1);
    Object.assign(row, { awakeningType: entry.awakeningType, transcended: entry.transcended, transformationType: entry.category === 'enhancement_power' ? (entry.transcended ? 'enhancement_transcendent' : 'enhancement_standard') : entry.category, active: entry.category === 'manifested_power' && !entry.requiresReview, gradeOrStacks: entry.maxStacks ? `1/${entry.maxStacks}` : '' });
    if (key === superGenetic) row.stressTest = (Number(originals.find(t=>t.catalogKey === geneticForm)?.stressTest) || 12) + 9;
    if (origin) Object.assign(row, {transformationType:origin.transformationType, tierRequirement:origin.tierRequirement,
      stressTest:Number(origin.stressTest || 0)+2, isLegendary:origin.isLegendary, formChoices093:{baseId:origin.id}});
    await this.actor.update({ 'system.transformations': rows });
  });
  wrap('_onViewTransformationTraits', function(original, event) {
    event.preventDefault();
    const trans = this.actor.system.transformations?.[Number(event.currentTarget.dataset.transIndex)];
    const entry = CATALOGS_093.transformations[trans?.catalogKey];
    if (!entry) return original(event);
    const traitGrant = majinTransformationTraitGrant093(this.actor.system, trans);
    const masteryLimit = masteryLimit093(trans);
    const masteryLevel = masteryLevel093(trans);
    const automated = transformationAspects(this.actor.system, trans).filter(aspect => entry.referenceAspects.includes(aspect));
    const fields = formFields093(this.actor.system,trans,masteryLevel,monstrousNames,CATALOGS_093.racialTraits.bioAndroid);
    const groups = entry.traitGroups.map(group => {
      const needed = group.kind === 'mastery' ? Number(/\((\d+)\)$/.exec(group.name)?.[1] || 1) : 0;
      const masteryStatus = masteryLimit > 1 && needed ? ` · ${needed <= masteryLevel ? 'Liberada' : `Requer maestria ${needed}`}` : '';
      return `
      <section class="tf-trait-group-detail" data-dbu-share-scope data-dbu-share-source="${escape(entry.source)}">
        <h3 class="tf-trait-group-header">${escape(group.name)}${escape(masteryStatus)} ${ruleShareButton(entry.name + " · " + group.name)}</h3>
        ${group.effects.map(effect => `
          <div class="tf-trait-effect-row">
            <div class="tf-reference-label" data-dbu-share-text>
              <strong>${effect.keyword === 'Referência' ? 'Resumo' : 'Efeito '+escape(effect.level)}</strong>
              <span class="tf-trait-keyword-badge ${escape(effect.activationType)}">[${escape(effect.keyword)}]</span>
            </div>
            <div class="tf-trait-effect-text" data-dbu-share-text>${escape(effect.summary)}</div>
            ${effect.referenceOptions?.length ? `
              <dl class="tf-reference-options">
                ${effect.referenceOptions.map(option => `
                  <dt data-dbu-share-text>${escape(option.name)} <span>[${escape(option.keyword)}]</span></dt>
                  <dd data-dbu-share-text>${escape(option.summary)}</dd>
                `).join('')}
              </dl>` : ''}
          </div>`).join('')}
      </section>`;
    }).join('');
    const content = `
      <div class="tf-traits-detail">
        <div class="tf-detail-header-info">
          <a href="${escape(entry.source)}" target="_blank" rel="noopener noreferrer">Regra completa no site</a>
        </div>
        ${automated.length ? `<div class="tf-detail-aspects"><strong>Aspectos automáticos</strong> ${escape(automated.join(', '))}</div>` : ''}
        <div class="tf-detail-aspects"><strong>Aspectos de referência</strong> ${escape(entry.referenceAspects.filter(aspect => !automated.includes(aspect)).join(', ') || 'Nenhum listado')}</div>
        <div class="tf-detail-prereqs"><strong>Pré-requisitos</strong> ${escape(entry.prerequisites || 'Nenhum listado')}</div>
        ${fields.length ? '<div class="dbu-form-choices">' : ''}
        ${fields.map(field=>`<label class="tf-detail-aspects">${escape(field.label)}
          <select data-form-choice="${field.id}" ${this.isEditable ? '' : 'disabled'}>
            <option value="">${field.options.length ? "Selecione" : "Confira os genes e pré-requisitos da forma anterior"}</option>
            ${field.options.map(o=>`<option value="${escape(o.value)}" ${trans.formChoices093?.[field.id] === o.value ? 'selected' : ''}>${escape(o.label)}</option>`).join('')}
          </select></label>`).join('')}
        ${fields.length ? '</div>' : ''}
        ${traitGrant ? `
          <label class="tf-detail-aspects">${escape(traitGrant.label)} · Traço secundário
            <select data-majin-transform-trait ${this.isEditable ? "" : "disabled"}>
              <option value="">Escolha um traço</option>
              ${traitGrant.options.map(trait => `<option value="${escape(trait.id)}" ${trait.id === traitGrant.selected?.id ? "selected" : ""}>${escape(trait.name)}</option>`).join("")}
            </select>
          </label>` : ''}
        ${groups}
      </div>`;
    new Dialog({
      title: entry.name+' — 0.9.3', content, buttons: { close: { label: 'Fechar' } },
      render: html => {
        const root = html[0] || html;
        bindRuleSharing(root, this.actor);
        if (!this.isEditable) return;
        for (const input of root.querySelectorAll?.('[data-form-choice]') || []) {
          input.addEventListener('change', async () => {
            const rows = structuredClone(this.actor.system.transformations || []);
            const row = rows.find(t=>t.id === trans.id && t.catalogKey === trans.catalogKey);
            if (!row) return;
            const field = input.dataset.formChoice;
            const config = row.formChoices093 ??= {};
            if (field.startsWith('save') && input.value && config[field === 'save1' ? 'save2' : 'save1'] === input.value) {
              input.value = config[field] || '';
              return warn('Escolha dois Saving Throws diferentes.');
            }
            config[field] = input.value;
            const controls = root.querySelectorAll('[data-form-choice]');
            for (const control of controls) control.disabled = true;
            try {
              await this.actor.update({'system.transformations':rows});
            } finally {
              for (const control of controls) control.disabled = false;
            }
          });
        }
        const select = root.querySelector('[data-majin-transform-trait]');
        select?.addEventListener('change', async () => {
          await saveMajinTransformationTrait093(this.actor, trans, select.value);
        });
      }
    }, { width: 650, classes: ['dbu-old', 'tf-traits-window', 'dbu-transformation-reference'] }).render(true);
  });
  wrap('_onTransformationCheckChange', async function(original, event) {
    const index = Number(event.currentTarget?.dataset?.transIndex), field = event.currentTarget?.dataset?.field;
    const rows = structuredClone(this.actor.system.transformations || []);
    if (field === 'kiMultiplierSetting093') {
      if (!this.isEditable || !kiMultiplierEligible093(this.actor.system, rows[index])) return;
      rows[index].kiMultiplierSetting093 = event.currentTarget.checked ? 'on' : 'off';
      return this.actor.update({'system.transformations': rows});
    }
    if (rows[index] && field === 'active') {
      if (rows[index].active !== event.currentTarget.checked) rows[index].kiMultiplierSetting093 = '';
      if (rows[index].transformationType === 'manifested_power' && !event.currentTarget.checked) return warn('Awakenings são permanentes e ficam ativas enquanto possuídas.');
      rows[index].active = event.currentTarget.checked;
      const validation = transformationCanActivate093(this.actor, rows);
      if (!validation.ok) return warn(validation.reason);
      // A current Form cannot enter through the legacy conjunction dialog.
      await this.actor.update({ 'system.transformations': rows, ...holdingFormEntryUpdates(this.actor.system, rows), 'system.transformationMeta.enteredViaManeuver093': (this.actor.system.transformationMeta?.enteredViaManeuver093 || []).filter(id => id !== rows[index].id) });
      return;
    }
    return original(event);
  });
  wrap('_activateTransformationAtIndex', async function(original, index, deactivate = [], aspects) {
    const rows = structuredClone(this.actor.system.transformations || []);
    for (const i of deactivate) if (rows[i]) rows[i].active = false;
    if (!rows[index]) return;
    if (rows[index].active) return;
    rows[index].active = true;
    rows[index].kiMultiplierSetting093 = '';
    if (aspects) {
      rows[index].preludeActive = aspects.preludeActive;
      rows[index].higherScales = aspects.higherScales;
    }
    const validation = transformationCanActivate093(this.actor, rows);
    if (!validation.ok) return warn(validation.reason);
    const activeIds = new Set(rows.filter(row => row.active).map(row => row.id));
    const prior = this.actor.system.transformationMeta?.enteredViaManeuver093 || [];
    const entered = [...new Set([...prior.filter(id => activeIds.has(id)), rows[index].id])];
    await this.actor.update({ 'system.transformations': rows, ...holdingFormEntryUpdates(this.actor.system, rows), 'system.transformationMeta.enteredViaManeuver093': entered });
    return true;
  });
  wrap('_computeTransformManeuver', function(original, index, action = {}) {
    const result = original(index, action);
    const selected = this.actor.system.transformations?.[index];
    if (result && selected) {
      const active = (this.actor.system.transformations || []).filter((t,i) => t.active && i !== index && t.transformationType !== 'manifested_power' && !isNullStage093(t));
      result.required = stackedStressRequirement([selected.stressTest, ...active.filter(t => !result.replacedIndices?.includes(this.actor.system.transformations.indexOf(t))).map(t => t.stressTest)]);
    }
    return result;
  });
  wrap('_battleBornGrantStack', async function(original, source) {
    const trait = (CATALOGS_093.racialTraits[this.actor.system.race] || []).find(t => t.name === 'Born for Battle');
    if (!trait || !this.actor.system.racialTraits?.includes(trait.id)) return;
    const system = this.actor.system;
    const bb = system.battleBorn || {};
    const options = Object.fromEntries(Object.entries(battleBornCaps093(system))
      .filter(([roll, cap]) => (bb[roll] || 0) < cap)
      .map(([roll, cap]) => [roll, { label: `${roll} (${bb[roll] || 0}/${roll === 'wound' && bb.unstable ? '∞' : cap})`, callback: () => roll }]));
    if (!Object.keys(options).length) return 'maxed';
    const selected = await Dialog.wait({ title: 'Born for Battle — '+source, content: '<p>Escolha onde aplicar o stack (+1(T)).</p>', buttons: options });
    if (!Object.hasOwn(options, selected)) return;
    const current = this.actor.system;
    const stacks = current.battleBorn?.[selected] || 0;
    if (current.race !== 'saiyan' || !current.racialTraits?.includes(trait.id) || stacks >= battleBornCaps093(current)[selected]) return;
    await this.actor.update({ [`system.battleBorn.${selected}`]: stacks + 1 }, {
      dbuRacialPassives: [{ id: 'battleBorn', stackType: selected, before: stacks, total: stacks + 1, source }]
    });
    return selected;
  });
  wrap('_onTfNewLevelOfPower', async function(original, event) {
    event.preventDefault();
    const eligible = (this.actor.system.transformations || []).filter(t => t.active && !this.actor.system.transformationMeta?.newLevelOfPowerUsed?.includes(t.name));
    if (!eligible.length) return warn('Nenhuma transformação ativa elegível.');
    const selected = await Dialog.wait({ title: 'New Level of Power', content: '<p>Primeiro acesso a esta transformação durante o encontro: escolha a transformação.</p>', buttons: Object.fromEntries(eligible.map((t,i) => ['t'+i, { label: t.name, callback: () => i }])) });
    if (!Number.isInteger(selected) || !eligible[selected]) return;
    const result = await newLevelOfPower093(this.actor, eligible[selected]);
    if (!result.ok) warn(result.reason);
  });
  wrap('_onTfLegendRealized', async function(original, event) {
    event.preventDefault();
    const eligible = (this.actor.system.transformations || []).filter(t => t.active && ['form_alternate','form_legendary'].includes(t.transformationType));
    if (!eligible.length) return warn('Nenhuma Form ativa.');
    const selected = await Dialog.wait({ title: 'Legend Realized', content: '<p>Uma vez por tipo de Form e requisito de Tier no encontro.</p>', buttons: Object.fromEntries(eligible.map((t,i) => ['t'+i, { label: t.name, callback: () => i }])) });
    if (!Number.isInteger(selected) || !eligible[selected]) return;
    if (!(await applyLegendRealized093(this.actor, eligible[selected]))) warn('Benefício indisponível: exige entrada por Transformation Maneuver e grupo ainda não usado.');
  });
  wrap('_onTfBurstLimit', async function(original, event) {
    const meta = this.actor.system.transformationMeta || {};
    const extra = meta.burstLimitUsed && (meta.nlopActiveEncounter || []).some(name => this.actor.system.transformations?.some(t => t.active && t.name === name && t.transformationType?.startsWith('enhancement')));
    if (extra && this.actor.system.rules093State?.burstLimitExtraUsed) return warn('O Burst Limit adicional do New Level of Power já foi usado.');
    await original(event);
    if (extra && this.actor.system.transformationMeta?.burstLimitUsed) await this.actor.update({ 'system.rules093State.burstLimitExtraUsed': true });
  });
  wrap('_onCombatNewRound', async function(original, event) {
    const previous = this.actor.system.combatTabState?.rounds?.at(-1)?.rules093;
    const priorRound = this.actor.system.combatTabState?.currentRound;
    await original(event);
    if (!inCombat093(this.actor) && priorRound !== this.actor.system.combatTabState?.currentRound) {
      await combatBlueprintRound093(this.actor, roundKey(this.actor, game.combat));
    }
    if (previous?.reducedMomentumNext) {
      const cts = structuredClone(this.actor.system.combatTabState || {});
      cts.rounds.at(-1).rules093 = { reducedMomentum: true };
      await this.actor.update({ 'system.combatTabState': cts });
    }
  });
  wrap('_onCombatNewEncounter', async function(original, event) {
    await original(event);
    await this.actor.update({ 'system.rules093State': {}, ...racialEncounterReset093(this.actor.system) });
  });
}
