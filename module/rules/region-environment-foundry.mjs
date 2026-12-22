import { effectiveCondition } from './attack-conditions-v093.mjs';
import { burningSquare } from './elemental-fire-v093.mjs';
import { uses093 } from './v093.mjs';
import { gravityDamage, gravityEffects, gravitySource, sceneGravity } from './gravity-v093.mjs';
import { registerGravity } from './gravity-foundry.mjs';
import { highRegions, environmentNames, regionContext, regionRules, REGION_RULES_SCOPE as scope, weatherNames, weatherSource } from './region-environment-v093.mjs';

const environmentSource = 'https://dbu-rpg.com/battle-environments/';
const busyCombats = new WeakMap();

function combatKey(combat) {
  return String(combat.getFlag?.(scope, 'battleRegionEncounter') || combat.id);
}

export function currentRegionEffects(actor) {
  const round = actor.getFlag?.(scope, 'battleRegionRound');
  const turn = actor.getFlag?.(scope, 'battleRegionTurn');
  const activeCombat = record => {
    if (!record) return null;
    const combat = globalThis.game?.combats?.get?.(record.combatId) ?? globalThis.game?.combat;
    return combat?.id === record.combatId && combat.round > 0 && combatKey(combat) === record.encounter ? combat : null;
  };
  return {
    lightningImpediment: !!(round?.lightning && activeCombat(round)?.round === round.round),
    temporaryBroken: activeCombat(turn) ? turn.broken || 0 : 0
  };
}

function canProcess(combatant) {
  const { actor, token } = combatant || {};
  return actor?.type === 'character' && token && uses093(actor.system);
}

function duplicateLinkedToken(combat, combatant) {
  return combatant.token.actorLink && Array.from(combat.combatants).some(other =>
    other.id !== combatant.id && other.token?.actorLink && other.token.actorId === combatant.token.actorId);
}

function setProne(actor, updates) {
  const conditions = foundry.utils.deepClone(actor._source?.system?.conditions || actor.system.conditions || []);
  const prone = conditions.find(row => row.id === 'prone');
  if (prone) Object.assign(prone, { active: true, stacks: Math.max(1, prone.stacks || 0) });
  else conditions.push({ id: 'prone', active: true, stacks: 1 });
  updates['system.conditions'] = conditions;
}

async function announce(actor, token, title, lines, source) {
  if (!lines.length) return;
  const esc = foundry.utils.escapeHTML;
  await ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor, token }),
    whisper: token.hidden ? ChatMessage.getWhisperRecipients('GM').map(user => user.id) : [],
    content: `<article class="dbu-rule-chat"><h3 class="dbu-attack-title">${esc(title)}</h3>
      <div class="dbu-rule-chat-text">${lines.map(line => `<p>${esc(line)}</p>`).join('')}
      <a href="${source}" target="_blank" rel="noopener noreferrer">Regra oficial</a></div></article>`
  });
}

export async function applyRegionRound(combat, combatant, round = combat.round) {
  if (!canProcess(combatant) || duplicateLinkedToken(combat, combatant)) return;
  const { actor, token } = combatant;
  const { weather, effectiveTier: wt, highRank } = regionContext(token, actor.system, actor.items);
  if (!wt) return;
  const encounter = combatKey(combat);
  const last = actor.getFlag?.(scope, 'battleRegionRound');
  if (last?.encounter === encounter && last.round === round) return;
  const report = [];
  const updates = {};
  const baseTier = actor.system.baseTier || 1;
  let lightning = false;
  let lp = 0;
  let kp = 0;
  if (weather === 'storm') {
    const roll = await new Roll('1d10').evaluate();
    lp = roll.total <= wt ? 6 * wt : 0;
    lightning = lp > 0 && wt === 3;
    report.push(`Raio: ${roll.total} no d10 (atinge com ${wt} ou menos).${lightning ? ' Impediment até o fim da rodada.' : ''}`);
  } else if (wt === 3 && weather === 'hot') lp = 10 * baseTier;
  else if (wt === 3 && weather === 'cold') kp = 10 * baseTier;
  else if (wt === 3 && weather === 'earthquake' && !highRank) {
    setProne(actor, updates);
    report.push('O terremoto deixa o personagem Prone.');
    if (gravityEffects(actor.system, sceneGravity(token.parent)).damage) {
      lp = gravityDamage(actor.system);
      report.push('Gravidade · perda de ¼ dos LP máximos pela queda.');
    }
  } else if (wt === 3 && weather === 'tornado') {
    report.push('Mova o token 3 quadrados em direção ao epicentro indicado pelo mestre. Resolva possíveis colisões pelo caminho.');
  }
  if (lp) {
    updates['system.lifePoints.value'] = Math.max(0, actor.system.lifePoints.value - lp);
    report.push(`LP: ${actor.system.lifePoints.value} → ${updates['system.lifePoints.value']}.`);
  }
  if (kp) {
    updates['system.kiPool.value'] = Math.max(0, actor.system.kiPool.value - kp);
    report.push(`KP: ${actor.system.kiPool.value} → ${updates['system.kiPool.value']}.`);
  }
  if (!report.length) return;
  updates[`flags.${scope}.battleRegionRound`] = { encounter, combatId: combat.id, round, lightning };
  if (await actor.update(updates, { dbuGravityResolved: weather === 'earthquake' })) await announce(actor, token, `${weatherNames[weather]} · Tier ${wt}`, report, weatherSource);
}

export async function applyRegionTurn(combat, combatant, phase, position) {
  if (!canProcess(combatant) || duplicateLinkedToken(combat, combatant) || !position?.round) return;
  const { actor, token } = combatant;
  const context = regionContext(token, actor.system, actor.items);
  const terrainFire = context.environment === 'lava' || context.environment === 'magma';
  const aflame = await burningSquare(combat, token, phase) || terrainFire;
  const previous = actor.getFlag?.(scope, 'battleRegionTurn');
  const encounter = combatKey(combat);
  const key = `${encounter}:${position.round}:${position.turn}:${phase}`;
  const gravity = gravityEffects(actor.system, sceneGravity(token.parent));
  const ground = phase === 'end' && gravity.noSoar && context.highRank > 0;
  const knockdown = phase === 'end' && gravity.prone;
  if (previous?.key === key || (!aflame && !previous?.broken && !ground && !knockdown)) return;

  let broken = previous?.encounter === encounter ? previous.broken || 0 : 0;
  if (phase === 'start') broken = 0;
  const updates = {};
  const report = [];
  if (aflame) {
    const condition = effectiveCondition(actor.system, 'broken');
    const existingBroken = condition?.active ? condition.stacks || 1 : 0;
    const lp = (2 + Math.min(3, existingBroken + broken)) * (actor.system.baseTier || 1);
    updates['system.lifePoints.value'] = Math.max(0, actor.system.lifePoints.value - lp);
    report.push(`Aflame (${phase === 'start' ? 'início' : 'fim'} do turno) · LP: ${actor.system.lifePoints.value} → ${updates['system.lifePoints.value']}.`);
    if (terrainFire && phase === 'end') {
      broken = context.environment === 'magma' ? 2 : 1;
      report.push(`+${broken} Broken até o início do próximo turno.`);
    }
  }
  if (knockdown) {
    setProne(actor, updates);
    report.push('GI efetiva ' + gravity.effective + ' · Prone no fim do turno.');
    if (gravity.damage) {
      const before = updates['system.lifePoints.value'] ?? actor.system.lifePoints.value;
      const after = Math.max(0, before - gravityDamage(actor.system));
      updates['system.lifePoints.value'] = after;
      report.push('Gravidade · LP ' + before + ' → ' + after + '.');
    }
  }
  if (ground) {
    // A High Environment can be a flat 2D region. Suppress it until the token leaves.
    await token.update({ ['flags.' + scope + '.gravityGround']: highRegions(token),
      ...(token.elevation > 0 ? { elevation: 0 } : {}) });
    report.push('Retorno ao solo · GI efetiva ' + gravity.effective + '.');
  }
  updates[`flags.${scope}.battleRegionTurn`] = { key, encounter, combatId: combat.id, broken };
  if (await actor.update(updates, { dbuGravityResolved: knockdown })) {
    await announce(actor, token, ground || knockdown ? 'Gravidade' : aflame && !terrainFire ? 'Aflame' : environmentNames[context.environment],
      report, ground || knockdown ? gravitySource : environmentSource);
  }
}

function configureRegion(app, html) {
  if (!game.user?.isGM) return;
  const region = app.document ?? app.object;
  const root = html?.[0] ?? html;
  const form = app.form ?? (root?.matches?.('form') ? root : root?.querySelector?.('form'));
  if (!form || region?.documentName !== 'Region' || !region.id || form.querySelector('[data-dbu-battle-region]')) return;
  const rules = regionRules(region) || {};
  const panel = document.createElement('fieldset');
  panel.dataset.dbuBattleRegion = '';
  const options = (names, selected) => '<option value="">—</option>' + Object.entries(names)
    .map(([key, label]) => `<option value="${key}"${selected === key ? ' selected' : ''}>${label}</option>`).join('');
  panel.innerHTML = `<legend>DBU · Campo de batalha</legend>
    <div class="form-group"><label>Battle Weather</label><select aria-label="Battle Weather" data-weather>${options(weatherNames, rules.weather)}</select></div>
    <div class="form-group"><label>Weather Tier</label><select aria-label="Weather Tier" data-tier>${options({ 1: '1 · Natural', 2: '2 · Unnatural', 3: '3 · Cataclysmic' }, String(rules.tier || 1)).replace('<option value="">—</option>', '')}</select></div>
    <div class="form-group"><label>Battle Environment</label><select aria-label="Battle Environment" data-environment>${options(environmentNames, rules.environment)}</select></div>
    <div class="form-group" data-hardness-row><label>Hardness Rank</label><input aria-label="Hardness Rank" type="number" min="0" max="5" step="1" value="${Number(rules.hardness) || 0}" data-hardness></div>
    <p class="hint">Para Tornado / Furacão Tier 3, indique o epicentro no mapa. Use os limites de elevação da região para separar chão, água e céu.</p>
    <button type="button" data-save><i class="fas fa-cloud" aria-hidden="true"></i> Salvar clima e ambiente</button>`;
  const environment = panel.querySelector('[data-environment]');
  const hardness = panel.querySelector('[data-hardness]');
  const renderHardness = () => {
    panel.querySelector('[data-hardness-row]').hidden = !['standard', 'bog'].includes(environment.value);
    hardness.min = environment.value === 'standard' ? '1' : '0';
    hardness.max = environment.value === 'bog' ? '1' : '5';
  };
  environment.addEventListener('change', renderHardness);
  renderHardness();
  panel.querySelector('[data-save]').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const weather = panel.querySelector('[data-weather]').value;
      const tier = Number(panel.querySelector('[data-tier]').value);
      if (weather || environment.value) {
        const before = regionRules(region);
        await region.setFlag(scope, 'battleRegion', {
          weather, tier, environment: environment.value,
          hardness: Math.trunc(Math.min(Number(hardness.max), Math.max(Number(hardness.min), Number(hardness.value) || 0))),
          changedAt: Date.now(),
          weatherChangedAt: before?.weather === weather && before.tier === tier
            ? before.weatherChangedAt || before.changedAt || 0 : Date.now()
        });
      } else await region.unsetFlag(scope, 'battleRegion');
      ui.notifications.info('Clima e ambiente da região atualizados.');
    } catch (error) {
      console.error('DBU | Battle Region', error);
      ui.notifications.error('Não foi possível salvar o clima e o ambiente da região.');
    } finally {
      button.disabled = false;
    }
  });
  form.prepend(panel);
}

export function registerBattleRegions() {
  Hooks.on('renderRegionConfig', configureRegion);

  const previousSceneActors = new Set();

  function refreshScene(scene, docs = scene?.tokens, includePrevious = false) {
    if (!scene || globalThis.canvas?.scene?.id !== scene.id) return;
    const actors = new Set(includePrevious ? previousSceneActors : []);
    if (includePrevious) previousSceneActors.clear();
    for (const doc of docs || []) {
      const actor = doc.actor;
      if (actor?.type === 'character' && uses093(actor.system)) actors.add(actor);
    }
    let changed = false;
    for (const actor of actors) {
      const before = actor.system._battleRegion;
      const beforeGI = actor.system._gravity?.gi;
      actor.reset();
      const after = actor.system._battleRegion;
      if (!actor.token && (after?.weather || after?.environment || actor.system._gravity?.gi)) previousSceneActors.add(actor);
      if (beforeGI === actor.system._gravity?.gi && JSON.stringify(before) === JSON.stringify(after)) continue;
      if (actor.sheet?.rendered) actor.sheet.render(false);
      changed = true;
    }
    if (changed) Hooks.callAll('dbuBattleRegionChanged');
  }

  registerGravity(scene => refreshScene(scene, scene.tokens, true));
  for (const event of ['createRegion', 'deleteRegion']) {
    Hooks.on(event, region => {
      if (regionRules(region)) refreshScene(region.parent);
    });
  }
  Hooks.on('updateRegion', (region, changes) => {
    if (regionRules(region) || changes.flags?.[scope] || Object.keys(changes).some(key => key.startsWith(`flags.${scope}.`))) refreshScene(region.parent);
  });
  for (const event of ['createToken', 'deleteToken']) {
    Hooks.on(event, token => {
      if (sceneGravity(token.parent)) refreshScene(token.parent, token.parent.tokens, true);
      else if (token.parent?.regions?.some?.(regionRules)) refreshScene(token.parent);
    });
  }
  Hooks.on('updateToken', (token, changes) => {
    if ('actorId' in changes || 'actorLink' in changes) refreshScene(token.parent, token.parent.tokens, true);
    if (changes.flags?.[scope]) refreshScene(token.parent, [token]);
    if (token.parent?.regions?.some?.(regionRules)
      && ['x', 'y', 'elevation', 'width', 'height', 'level', 'levels', 'movement'].some(field => field in changes)) {
      const grounded = token.getFlag?.(scope, 'gravityGround');
      if (grounded?.length && game.user.isGM && game.users.activeGM?.id === game.user.id) {
        const inside = highRegions(token);
        const remaining = grounded.filter(id => inside.includes(id));
        if (remaining.length !== grounded.length) void token.setFlag(scope, 'gravityGround', remaining);
      }
      refreshScene(token.parent, [token]);
    }
  });
  Hooks.on('canvasReady', canvas => {
    const docs = sceneGravity(canvas.scene) || canvas.scene?.regions?.some?.(regionRules) ? canvas.scene.tokens : [];
    refreshScene(canvas.scene, docs, true);
  });
  Hooks.on('updateCombat', (combat, changes) => {
    if (!Object.hasOwn(changes, 'round')) return;
    const tokens = Array.from(combat.combatants)
      .filter(({ actor }) => actor?.system?._battleRegion?.lightningImpediment || actor?.system?._battleRegion?.temporaryBroken)
      .map(({ token }) => token).filter(Boolean);
    if (tokens.length) refreshScene(tokens[0].parent, tokens);
  });
}

export function applyBattleRegionCombat(combat, changes) {
  if (!('round' in changes || 'turn' in changes)) return;
  const previous = { ...combat.previous };
  const current = { round: combat.round, turn: combat.turn };
  const combatant = combat.combatant;
  if (!combat.getFlag?.(scope, 'elementalFire')?.length && !Array.from(combat.combatants).some(entry => {
    const token = entry.token;
    return sceneGravity(token?.parent) || token?.parent?.regions?.some?.(regionRules) || entry.actor?.getFlag?.(scope, 'battleRegionTurn')
      || entry.actor?.getFlag?.(scope, 'battleRegionRound');
  })) return;

  const process = async () => {
    if (!current.round) {
      if (combat.getFlag?.(scope, 'elementalFire')?.length) await combat.setFlag(scope, 'elementalFire', []);
      await combat.setFlag(scope, 'battleRegionEncounter', foundry.utils.randomID());
      return;
    }
      if (current.round < previous.round || (current.round === previous.round && current.turn <= previous.turn)) return;
    const old = combat.combatants.get?.(previous.combatantId)
      ?? combat.turns?.find(entry => previous.tokenId && entry.tokenId === previous.tokenId);
    if (old && (previous.round !== current.round || previous.turn !== current.turn)) await applyRegionTurn(combat, old, 'end', previous);
    if (current.round !== previous.round) {
      for (const entry of combat.combatants) await applyRegionRound(combat, entry, current.round);
      for (const { actor } of combat.combatants) {
        if (actor?.getFlag?.(scope, 'battleRegionRound')?.lightning) {
          actor.reset();
          if (actor.sheet?.rendered) actor.sheet.render(false);
        }
      }
    }
    await applyRegionTurn(combat, combatant, 'start', current);
  };
  const queue = (busyCombats.get(combat) ?? Promise.resolve()).then(process).catch(error => {
    console.error('DBU | Efeitos de região', error);
    ui.notifications.error('Falha ao aplicar os efeitos de região no combate.');
  });
  busyCombats.set(combat, queue);
  return queue;
}
