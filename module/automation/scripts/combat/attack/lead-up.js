import { uses093 } from '../../../../rules/v093.mjs';
import { participantReference } from '../../core/token-identity.js';

export function leadUpIssue(actor, choice, targets) {
  const lead = choice.source.disadvantages?.find(row => row.name === 'Lead Up');
  if (!lead || !uses093(actor.system)) return '';
  if (!lead.notes) return 'Lead Up exige selecionar o Profile anterior na técnica.';
  const rows = actor.system.combatTabState?.rounds?.flatMap(r => r.actions || []) || [];
  const pending = choice.trackerAttack;
  const current = actor.system.combatTabState?.rounds?.at(-1);
  const position = pending ? rows.indexOf(current?.actions?.[pending.actionIndex]) : rows.length;
  const last = rows[position - 1];
  const message = last?.dbuMessageId && game.messages.get(last.dbuMessageId);
  const attack = message?.getFlag('world', 'dbuAttackData');
  if (!attack || attack.attackerId !== actor.id || attack.profile !== lead.notes || !message.getFlag('world', 'dbuCombatRevealed')) {
    return 'Lead Up exige que a manobra anterior seja um ataque resolvido de ' + lead.notes + '.';
  }
  const states = message.getFlag('world', 'dbuDefenseStates') || {};
  return targets.some(t => states[participantReference(t.actor, t).key]?.hiddenOutcome?.damageDefense)
    ? '' : 'Lead Up exige um oponente atingido pelo ataque anterior entre os alvos.';
}
