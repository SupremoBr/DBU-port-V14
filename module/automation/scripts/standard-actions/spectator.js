import { sendRequest, listenRequests } from '../core/authorized-request.js';
import { ownerFor } from '../core/transformation-decision.js';
import { energyCharge } from '../energy-charge.js';
import { uses093 } from '../../../rules/v093.mjs';
import { ask, costUpdate } from './priority.js';
import { standardActionBudget } from '../action-economy.js';
import { areAllies } from '../combat-teams.js';
import { esc } from './context.js';
import { turnId093 } from '../../../rules/priority-maneuvers-v093.mjs';

function alliedCombatants(actor,combat) {
  const source = combat.combatants.find(c=>c.actor?.uuid === actor.uuid);
  return combat.combatants.filter(c=>c.actor && c.actor.uuid !== actor.uuid && areAllies(source?.token,c.token,combat));
}

async function chooseSupport(actor) {
  const combat = game.combat;
  if (!combat?.round) return;
  const allies = alliedCombatants(actor,combat);
  const target = allies.length && await ask('Spectator · apoiar aliado',
    '<p>+1(bT) em Strike, Dodge e Wound até seu próximo turno.</p><select id="ally">' +
    allies.map(c=>`<option value="${c.id}">${esc(c.actor.name)}</option>`).join('')+'</select>',h=>h.find('#ally').val());
  return target || '';
}

export async function spectatorSupport(actor) {
  const key = turnId093();
  const target = await chooseSupport(actor);
  if (key && turnId093() === key) await actor.update({'system.rules093State.supportTarget':target});
}

async function chooseState(actor) {
  const stay = await ask('Spectator · ' + actor.name,
    '<p>Permanecer recupera LP e Ki, consome as ações padrão e encerra o turno. Cancele para sair do estado.</p>',()=>true,'Permanecer');
  return {stay:!!stay,target:stay ? await chooseSupport(actor) : ''};
}

const decisions = new Map();
export function registerTurnChoices() {
  listenRequests('priority-turn', async (packet,sender) => {
    const combat = game.combat;
    const actor = combat?.combatant?.actor;
    if (!actor || actor.uuid !== packet.uuid || packet.key !== turnId093(combat)) return;
    if (packet.kind === 'choice') {
      const pending = decisions.get(packet.id);
      if (pending?.user === sender.id) pending.resolve(packet);
      return;
    }
    if (!sender.isGM || !actor.isOwner || ownerFor(actor)?.id !== game.user.id) return;
    if (packet.kind === 'energy') return energyCharge({actor,token:combat.combatant.token?.object,energyCancel:true});
    if (packet.kind === 'spectator' && actor.system.rules093State?.spectator === combat.id) {
      const choice = await chooseState(actor);
      await sendRequest('priority-turn',{...packet,kind:'choice',...choice},sender.id);
    }
  });
}

export async function spectatorTurn(combat,actor) {
  if (!actor || !uses093(actor.system)) return false;
  const key = turnId093(combat);
  const owner = ownerFor(actor);
  const remote = owner && owner.id !== game.user.id;
  const packet = {uuid:actor.uuid,key,id:foundry.utils.randomID()};
  if (actor.system.rules093State?.spectator !== combat.id) {
    if (actor.getFlag('world','dbuEnergyChargeState')?.active && standardActionBudget(actor).counter?.remaining) {
      if (remote) await sendRequest('priority-turn',{...packet,kind:'energy'},owner.id);
      else await energyCharge({actor,token:combat.combatant.token?.object,energyCancel:true});
    }
    return false;
  }
  let decision;
  if (remote) {
    let timer;
    try {
      const choice = new Promise(resolve=>{
        decisions.set(packet.id,{resolve,user:owner.id});
        timer=setTimeout(()=>resolve(null),60000);
      });
      await sendRequest('priority-turn',{...packet,kind:'spectator'},owner.id);
      decision = await choice;
    } finally {
      clearTimeout(timer);
      decisions.delete(packet.id);
    }
  }
  if (!decision && key === turnId093(combat)) decision = await chooseState(actor);
  if (!decision || key !== turnId093(combat)) return true;
  if (!decision.stay) {
    await actor.update({'system.rules093State.spectator':'','system.rules093State.supportTarget':''});
    return false;
  }
  const ally = alliedCombatants(actor,combat).find(c=>c.id === decision.target);
  await actor.update({'system.rules093State.supportTarget':ally?.id || ''});
  if (key !== turnId093(combat)) return false;
  const update = costUpdate(actor,'spectate','Spectator',standardActionBudget(actor).remaining);
  const gains = [];
  for (const pool of ['lifePoints','kiPool']) {
    const {value,max} = actor.system[pool];
    const roll = await new Roll(2 * (actor.system.baseTier || 1) + 'd10').evaluate();
    const gain = Math.min(max-value,roll.total);
    update['system.'+pool+'.value'] = value+gain;
    gains.push(gain);
  }
  if (!await actor.update(update)) return false;
  await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor}),content:`<div class="dbu-attack-roll"><h3 class="dbu-attack-title">Spectator</h3>+${gains[0]} LP · +${gains[1]} Ki</div>`});
  if (turnId093(combat)===key && combat.turns.length > 1 && !combat.turns.every(c=>c.actor?.system.rules093State?.spectator===combat.id)) await combat.nextTurn();
  return true;
}
