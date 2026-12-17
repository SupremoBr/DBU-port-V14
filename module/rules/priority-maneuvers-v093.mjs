// Actions & Maneuvers 0.9.3 — pure calculations shared by players and GM.
export function drain093(source, target, actions) {
  if (![1,2,3].includes(actions)) throw new Error("Power Drain exige de 1 a 3 ações.");
  const amount = Math.ceil(Math.max(0, source.status.might) / 2) * actions;
  const life = Math.min(amount, target.lifePoints.value);
  const ki = Math.min(amount, target.kiPool.value);
  return { life, ki, gain: Math.max(0, Math.min(ki, source.kiPool.max - source.kiPool.value)) };
}

export function suddenStop093(might, distance, reduction, collisionDamage) {
  if (![distance, reduction, collisionDamage].every(n => Number.isInteger(n) && n >= 0)
      || !distance || reduction > Math.min(distance, Math.floor(might / 2))) return null;
  return { distance: distance - reduction, damage: Math.floor(collisionDamage / 2) };
}

export function recoverable093(row) {
  return !!(row.active || row.attackSources?.length) && !['suffocating','transfigured','pinned'].includes(row.id.toLowerCase());
}

export function clearConditions093(conditions, dot, picks, actions) {
  const rows = structuredClone(conditions);
  const removed = [];
  for (const id of picks.slice(0, actions)) {
    if (id === '@dot' && dot > 0) {
      removed.push({ id, amount: dot });
      dot = 0;
      continue;
    }
    const row = rows.find(c => c.id === id && recoverable093(c));
    if (!row) continue;
    if (!row.active) {
      const source = row.attackSources.at(-1);
      removed.push({id, amount:1, source:{...source,stacks:1}});
      if (--source.stacks <= 0) row.attackSources.pop();
      continue;
    }
    removed.push({ id, amount: 1 });
    row.stacks = Math.max(0, (row.stacks || 1) - 1);
    row.active = row.stacks > 0;
  }
  return { rows, dot, removed };
}

export function undoRecovery093(system, removed) {
  const rows = structuredClone(system.conditions);
  let dot = system.combatTabState.dotStacks || 0;
  for (const {id, amount, source} of removed) {
    if (id === '@dot') { dot += amount; continue; }
    const row = rows.find(c => c.id === id);
    if (source) {
      const previous = row?.attackSources?.find(s=>s.id===source.id);
      if (previous) previous.stacks++;
      else if (row) (row.attackSources ??= []).push(source);
      else rows.push({id,active:false,stacks:0,attackSources:[source]});
    }
    else if (!row) rows.push({id, active:true, stacks:amount});
    else {
      row.stacks = (row.active ? row.stacks || 1 : 0) + amount;
      row.active = true;
    }
  }
  return { 'system.conditions': rows, 'system.combatTabState.dotStacks': dot };
}

export function movementBlocked093(actor, combat = globalThis.game?.combat) {
  return !!combat?.round && actor.system.rules093State?.blockedMovement === turnId093(combat);
}
export function turnId093(combat = globalThis.game?.combat) {
  return combat?.round ? [combat.id,combat.round,combat.turn].join(':') : '';
}
export function rapidMovement093(system,combat=globalThis.game?.combat) {
  return !!combat?.round && system.combatTabState?.rounds?.at(-1)?.actions?.some(a=>a.rapid && a.moveTurn===turnId093(combat));
}
export function supportBonus093(actor,combat=globalThis.game?.combat) {
  if (!combat?.round) return 0;
  let total=0;
  for (const source of combat.combatants || []) {
    const s=source.actor?.system;
    if (s?.rules093State?.spectator!==combat.id || !s?.rules093State?.supportTarget) continue;
    if (combat.combatants.get?.(s.rules093State.supportTarget)?.actor?.uuid===actor.uuid) total+=s.baseTier || 1;
  }
  return total;
}

export function minionAct093(system, combat = globalThis.game?.combat) {
  if (!system.minion?.enabled || !combat?.round || system.rulesVersion !== '0.9.3') return true;
  if (system.minion.traits?.some(id=>/autonomous/i.test(id))) return true;
  return system.combatTabState?.rounds?.at(-1)?.rules093?.command === combat.id + ':' + combat.round;
}
