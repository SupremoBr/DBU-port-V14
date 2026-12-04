import { PROFILES_093, profileAdvantages093 } from './profiles-v093.mjs';

export const attackConditionNames = {
  broken: 'Broken', slowed: 'Slowed', impediment: 'Impediment', poisoned: 'Poisoned',
  prone: 'Prone', staggered: 'Staggered', guardDown: 'Guard Down', drained: 'Drained', shaken: 'Shaken'
};
const stackLimits = { broken: 3, slowed: 3 };
const selectable = { 'guard down': 'guardDown', drained: 'drained', shaken: 'shaken', poisoned: 'poisoned' };

export function effectiveCondition(system, id) {
  const row = system.conditions?.find(condition => condition.id === id);
  if (!row?.attackSources?.length) return row;
  const stacks = row.attackSources.reduce((total, source) => total + source.stacks, row.active ? row.stacks || 1 : 0);
  return { ...row, active: true, stacks: Math.min(stackLimits[id] || 1, stacks) };
}

export function attackConditionUpdate(system, id, source, stacks = 1) {
  const rows = structuredClone(system.conditions || []);
  let row = rows.find(condition => condition.id === id);
  if (!row) {
    row = { id, active: false, stacks: 0 };
    rows.push(row);
  }
  if (!source) {
    row.active = true;
    return rows;
  }
  const sources = row.attackSources ??= [];
  if (sources.some(entry => entry.id === source.id)) return null;
  const current = effectiveCondition(system, id);
  const existing = current?.active ? current.stacks || 1 : 0;
  const requested = stackLimits[id] ? Math.min(stacks, stackLimits[id] - existing) : 1;
  if (requested <= 0) return null;
  sources.push({ ...source, stacks: requested });
  return rows;
}

export function conditionTurnExpiry(combat, combatantId, phase, includeCurrent = false) {
  const turn = combat?.turns?.findIndex(entry => entry.id === combatantId) ?? -1;
  if (!combat?.round || turn < 0) return {};
  const pendingThisRound = turn > combat.turn || (includeCurrent && turn === combat.turn);
  return { combatId: combat.id, combatantId, round: combat.round + Number(!pendingThisRound), phase };
}

export function expireAttackConditions(rows, combatId, previous, current, ended) {
  let changed = false;
  const updated = rows.map(row => {
    if (!row.attackSources?.length) return row;
    const attackSources = row.attackSources.filter(source => {
      if (source.combatId !== combatId) return true;
      if (ended) return false;
      const turn = source.phase === 'start' ? current : previous;
      return source.combatantId !== turn?.combatantId || source.round > turn.round;
    });
    if (attackSources.length === row.attackSources.length) return row;
    changed = true;
    return { ...row, attackSources };
  });
  return changed ? updated : null;
}

export function attackConditionSelection(attack) {
  if (PROFILES_093[attack.profile]?.thresholdCondition) return null;
  const choice = String(attack.followUpAdvantages?.find(row => row.name === 'Condition')?.notes || '').trim().toLowerCase();
  return Object.hasOwn(selectable, choice) ? selectable[choice] : null;
}

export function attackFollowUps(attack, { hit, damaged, crossed, alreadyConditioned }) {
  if (!attack.profileRules093 || !hit) return [];
  const profile = PROFILES_093[attack.profile];
  const advantages = profileAdvantages093(attack, attack.followUpAdvantages || []);
  const rank = (name, max = 1) => Math.min(max, Math.max(0, Math.trunc(Number(advantages.find(row => row.name === name)?.ranks) || 0)));
  const effects = [];
  if (crossed && profile?.thresholdCondition) {
    const condition = profile.thresholdCondition;
    effects.push({ id: 'elemental', condition, duration: condition === 'prone' ? null : 'attackerEnd' });
  }
  if (crossed && (profile?.weaponQualities?.includes('Staggering') || attack.staggeringWeapon)) {
    effects.push({ id: 'weapon', condition: 'prone', clash: true });
  }
  if (rank('Penetration', 3)) {
    effects.push({ id: 'penetration', condition: 'broken', stacks: rank('Penetration', 3), duration: 'attackerStart' });
  }
  if (rank('Pinpoint Precision') && attack.calledShot && (attack.targetRefs?.length || attack.targetActorIds?.length) === 1) {
    effects.push({ id: 'precision', condition: 'broken', duration: 'attackerStart' });
  }
  if (damaged && rank('Staggering Attack')) {
    effects.push({ id: 'stagger', condition: 'staggered', clash: true, duration: 'defenderEndCurrent', bonus: rank('Hefty Stagger', 2) });
  }
  const selected = attackConditionSelection(attack);
  if (damaged && selected && !alreadyConditioned) {
    const duration = ['poisoned', 'shaken'].includes(selected) ? 'defenderEnd' : 'attackerStart';
    effects.push({ id: 'condition', condition: selected, duration });
  }
  if (damaged && rank('Knockback')) {
    effects.push({ id: 'knockback', clash: true, optional: true, bonus: rank('Forceful Launch', 3),
      criticalDistance: !!(rank('Precise Strike') && attack.strikeCritical), collisionMultiplier: profile?.collisionMultiplier || 1 });
  }
  return effects;
}
