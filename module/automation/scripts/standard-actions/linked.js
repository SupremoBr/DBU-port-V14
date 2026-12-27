import { drain093, turnId093 } from '../../../rules/priority-maneuvers-v093.mjs';
import { uses093, kiCostTier } from '../../../rules/v093.mjs';
import { standardActionBudget, actorInActiveCombat, currentRoundData } from '../action-economy.js';
import { currentGrapple, grappleActor, roundUses, esc, capacity } from './core.js';
import { costUpdate, ask } from './priority.js';

function minions(actor) {
  const seen = new Set();
  return (canvas.tokens?.placeables || []).filter(t => {
    const a = t.actor;
    if (!a || a.uuid === actor.uuid || seen.has(a.uuid) || !actorInActiveCombat(a) ||
        !a.system.minion?.enabled || a.system.minion.masterName !== actor.name) return false;
    seen.add(a.uuid);
    return true;
  });
}

export async function commandTargets(actor) {
  const targets = minions(actor);
  if (!targets.length) return ui.notifications.warn("Nenhum Minion em combate com este personagem como mestre.");
  return ask('Command · Instant', '<p>Cada Minion escolhido consome uma ação padrão do mestre e ganha Act Phase e 1 Counter.</p>' +
    targets.map(t => `<p><label><input class="command-target" type="checkbox" value="${esc(t.id)}"> ${esc(t.actor.name)}</label></p>`).join(''),
    h => Array.from(h.find('.command-target:checked'), el=>el.value));
}

async function command(actor, ids) {
  const targets = minions(actor).filter(t => ids.includes(t.id)).map(t => t.actor);
  if (!Array.isArray(ids) || !targets.length || targets.length !== ids.length || targets.length > standardActionBudget(actor).remaining)
    throw Error("Confira os Minions e o saldo de ações do mestre.");
  const key = game.combat.id + ':' + game.combat.round;
  if (targets.some(a => a.system.combatTabState?.rounds?.at(-1)?.rules093?.command === key))
    throw Error("Um dos Minions já recebeu Command nesta rodada.");
  // Command is Instant. Its controller loses one Standard Action per target.
  const payment = costUpdate(actor, 'command', 'Command · Instant', targets.length, 0, 'instant', { commandLoss:targets.length });
  if (!await actor.update(payment)) return;
  for (const target of targets) {
    const { cts, round } = currentRoundData(target);
    round.rules093 ??= {};
    round.rules093.command = key;
    round.rules093.counterBonus = (round.rules093.counterBonus || 0) + 1;
    await target.update({'system.combatTabState':cts});
  }
  return targets.map(a=>esc(a.name)).join(', ') + ' · Act Phase liberada e +1 Counter nesta rodada.';
}

async function powerDrain(actor, actions) {
  const gr = currentGrapple(actor);
  const target = gr?.role === 'grappler' && grappleActor(gr,'grappled');
  if (!target || target.uuid === actor.uuid || roundUses(actor,'powerDrain')) throw Error('Power Drain exige Grapple como agarrador e 1 uso por rodada.');
  const other = currentGrapple(target);
  if (!gr.grappleId || other?.role !== 'grappled' || other.grappleId !== gr.grappleId ||
      grappleActor(other,'grappler')?.uuid !== actor.uuid || !actorInActiveCombat(target))
    throw Error('O vínculo de Grapple não confere nas duas fichas.');
  const loss = drain093(actor.system, target.system, actions);
  const payment = costUpdate(actor,'powerDrain','Power Drain',actions);
  payment['system.kiPool.value'] = actor.system.kiPool.value + loss.gain;
  const original = { 'system.lifePoints.value':target.system.lifePoints.value, 'system.kiPool.value':target.system.kiPool.value };
  if (!await target.update({'system.lifePoints.value':target.system.lifePoints.value - loss.life,
    'system.kiPool.value':target.system.kiPool.value - loss.ki})) return;
  try {
    if (!await actor.update(payment)) throw Error('Gasto de Power Drain recusado.');
  } catch (error) {
    await target.update(original);
    throw error;
  }
  return `${esc(target.name)} · −${loss.life} LP · −${loss.ki} Ki. Recuperação: +${loss.gain} Ki.`;
}

async function blockade(token, targetToken, movementId, { gridDistanceSquares, registerExploitPending }) {
  const actor = token.actor, target = targetToken?.actor;
  if (!target || target.uuid === actor.uuid || !actorInActiveCombat(target)) throw Error('Marque quem declarou Movement.');
  const {cts, round} = currentRoundData(target);
  const index = round.actions.findLastIndex(r => r.dbuStandardKey === 'movement');
  const row = round.actions[index];
  if (!row || row.finished || row.tokenUuid !== targetToken.document.uuid || row.originX !== targetToken.document.x || row.originY !== targetToken.document.y || !movementId || row.moveId !== movementId || row.moveTurn !== turnId093() || row.blockers?.includes(actor.uuid))
    throw Error('Movimento indisponível ou já contestado por este personagem.');
  if (gridDistanceSquares(token,targetToken) > actor.system.status.normalSpeed) throw Error('Alvo fora da velocidade normal.');
  const cost = costUpdate(actor,'blockade','Blockade',1,2 * kiCostTier(actor.system),'counter');
  const roll = a => new Roll('1d10 + @impulsive',{impulsive:a.system.savingThrows.impulsive.bonus}).evaluate();
  const [mine,theirs] = await Promise.all([roll(actor),roll(target)]);
  if (!await actor.update(cost)) return;
  const summary = `Impulsive · ${mine.total} × ${theirs.total} (${esc(target.name)}). `;
  if (mine.total <= theirs.total) {
    row.blockers = [...(row.blockers || []),actor.uuid];
    await target.update({'system.combatTabState':cts});
    await registerExploitPending(target, {sourceActor:actor,sourceToken:token,recipientToken:targetToken,reason:'Blockade'});
    return summary + 'Movimento permitido. Exploit disponível para o alvo.';
  }
  round.actions.splice(index,1);
  const ki = row.kiCost || 0;
  await target.update({'system.combatTabState':cts,'system.rules093State.blockedMovement':row.moveTurn,
    'system.kiPool.value':Math.min(target.system.kiPool.max,target.system.kiPool.value+ki),
    'system.status.capacitySpent':Math.max(0,capacity(target).spent-ki)});
  return summary + `Movement cancelado até o fim do turno. Ações e ${ki} Ki devolvidos. Pode se mover até uma casa adjacente ao alvo dentro da velocidade normal.`;
}

let queue = Promise.resolve();
export function executeLinked(packet, user, deps) {
  // Re-read both actors on the authority after earlier contests have finished.
  const job = queue.then(async () => {
    const token = canvas.tokens?.get(packet.tokenId);
    const actor = token?.actor;
    if (!actor || !uses093(actor.system) || !actorInActiveCombat(actor) || packet.scene !== canvas.scene.id
        || !packet.turn || packet.turn !== turnId093() || !deps.userOwnsActor(user,actor))
      throw Error('Ação inválida, cena diferente ou turno encerrado.');
    let result;
    if (packet.key === 'command') result = await command(actor,packet.ids);
    else if (packet.key === 'powerDrain') result = await powerDrain(actor,packet.actions);
    else if (packet.key === 'blockade') result = await blockade(token,canvas.tokens.get(packet.targetId),packet.moveId,deps);
    else throw Error('Manobra inválida.');
    if (result) await deps.postRuleCard(actor, {command:'Command',powerDrain:'Power Drain',blockade:'Blockade'}[packet.key], result);
  });
  queue = job.catch(()=>{});
  return job;
}
