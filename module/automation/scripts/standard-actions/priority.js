import { currentRoundData, actorInActiveCombat, standardActionBudget } from '../action-economy.js';
import { roundUses, capacity, esc } from './core.js';
import { Dialog } from '../../../helpers/foundry-compat.mjs';
import { weatherSteadfastPenalty } from '../../../rules/region-environment-v093.mjs';
import { clearConditions093, recoverable093, suddenStop093, turnId093 } from '../../../rules/priority-maneuvers-v093.mjs';

export function costUpdate(actor, key, label, cost = 1, ki = 0, type = 'standard', extra = {}) {
  if (key !== "movement") ki = Math.max(0, ki - (actor.system.aptitudes?.slowStarterKiReduction || 0));
  const budget = standardActionBudget(actor);
  if (budget.inCombat && type === 'counter' && !(budget.counter?.remaining > 0)) throw Error('Sem Counter disponível.');
  if (ki && (ki > actor.system.kiPool.value || ki > capacity(actor).left)) throw Error('Ki ou Capacity insuficiente.');
  const { cts, round } = currentRoundData(actor);
  round.actions.push({ type, effectiveType: type, dbuStandardKey: key, description: label,
    actionCost: cost, kiCost: ki, dbuOutsideCombat: !budget.inCombat, ...extra });
  if (type === 'counter' && budget.inCombat) cts.roundCounterCount = budget.counter.spent + 1;
  const update = { 'system.combatTabState': cts };
  if (ki) {
    update['system.kiPool.value'] = actor.system.kiPool.value - ki;
    update['system.status.capacitySpent'] = capacity(actor).spent + ki;
  }
  return update;
}

export function ask(title, content, read, label = 'Confirmar') {
  return Dialog.wait({ title, content: '<div class="dbua-sheet-content">' + content + '</div>',
    buttons: { ok: { label, callback: read }, cancel: { label: 'Cancelar', callback: () => null } },
    default: 'ok', close: () => null }, { width: 460, classes: ['dbu-old','sheet','dbua-system-dialog'] });
}

export async function suddenStop(actor, movement) {
  const might = actor.system.status.might || 0;
  const max = Math.floor(might / 2);
  const result = await ask('Sudden Stop · 1 Counter', `
    <p>Use apenas ao ser deslocado por outro personagem. Pode ignorar qualidades da colisão.</p>
    <label>Deslocamento imposto <input id="distance" type="number" min="1" value="${Math.max(1,max)}"></label>
    <label>Redução (até ${max}) <input id="reduction" type="number" min="0" max="${max}" value="${max}"></label>
    <label><input type="checkbox" id="collision"> Termina em colisão</label>
    <label>Dano de colisão antes da redução <input id="damage" type="number" min="0" value="0"></label>`,
    h => ({ distance: Number(h.find('#distance').val()), reduction: Number(h.find('#reduction').val()),
      damage: Number(h.find('#damage').val()), collision: h.find('#collision').prop('checked') }));
  if (!result) return;
  const final = suddenStop093(might, result.distance, result.reduction, result.collision ? result.damage : 0);
  if (!final) return ui.notifications.warn('Revise a distância e a redução de Sudden Stop.');
  const update = costUpdate(actor, 'suddenStop', 'Sudden Stop', 1, 0, 'counter');
  if (final.damage) update['system.lifePoints.value'] = Math.max(0, actor.system.lifePoints.value - final.damage);
  if (!await actor.update(update)) return;
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content:
    `<div class="dbu-attack-roll"><h3 class="dbu-attack-title">Sudden Stop</h3>Desloque o token ${final.distance} quadrados. Dano aplicado: ${final.damage} LP.</div>` });
  if (!result.collision && await Dialog.confirm({title:'Sudden Stop',content:'<p>Usar Movement fora de sequência?</p>'})) {
    return movement({actor, suddenStop:true});
  }
}

export async function conditionRecovery(actor, actions) {
  const s = actor.system;
  const bonus = (s.aptitudes.steadfastBonus || 0) + (s.talentBonuses?.totals?.steadfast || 0)
    + (s.legendaryTraitBonuses?.totals?.steadfast || 0) - weatherSteadfastPenalty(s);
  const roll = await new Roll('1d10 + @bonus', { bonus }).evaluate();
  const passed = roll.total >= 6;
  const rows = actor._source.system.conditions || [];
  const dot = s.combatTabState.dotStacks || 0;
  let picks = [];
  if (passed && (dot || rows.some(recoverable093))) {
    const options = '<option value="">Nenhuma</option>' + (dot ? '<option value="@dot">Remover DOT</option>' : '')
      + rows.filter(recoverable093).map(c => `<option value="${esc(c.id)}">${esc(c.id)} ×${c.stacks || 1}</option>`).join('');
    picks = await ask('Steadfast ' + roll.total + ' · Sucesso',
      '<p>Remova uma condição ou stack por ação. Pode repetir uma escolha.</p>' +
      Array.from({length:actions},(_,i)=>`<label>Ação ${i+1}<select class="recover">${options}</select></label>`).join(''),
      h => Array.from(h.find('.recover'), el=>el.value)) || [];
  }
  return { ...clearConditions093(rows, dot, picks, actions), total: roll.total, passed };
}

export async function cancelCounter(actor, context, cancel) {
  if (roundUses(actor, 'energyCancel')) return ui.notifications.warn('Energy Cancel já usado nesta rodada.');
  if (!actorInActiveCombat(actor)) return ui.notifications.warn('Energy Cancel exige combate.');
  const moment = turnId093();
  const own = game.combat.combatant?.actor?.uuid === actor.uuid;
  if (!context.attackTarget && !own) return ui.notifications.warn('Use pela defesa ao ser alvo ou no início do próprio turno.');
  const label = own ? 'Energy Cancel · confirme o início do turno' : 'Energy Cancel · alvo de ataque';
  if (!await ask(label, '<p>Gastar 1 Counter e perder as cargas sem reembolso de Ki?</p>',()=>true)) return;
  if (moment !== turnId093() || roundUses(actor, 'energyCancel') || !actor.getFlag('world','dbuEnergyChargeState')?.active) return;
  if (!standardActionBudget(actor).counter?.remaining) return ui.notifications.warn('Sem Counter disponível.');
  const update = costUpdate(actor, 'energyCancel', 'Energy Cancel', 1, 0, 'counter');
  if (await actor.update(update)) await cancel();
}
