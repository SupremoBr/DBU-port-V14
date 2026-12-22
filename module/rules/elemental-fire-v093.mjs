// Store a fixed footprint, never a reference to a moving victim. Overlapping
// effects count as a single Aflame environment.
const scope = 'DBU-MRR-OLD';
const areas = combat => combat?.getFlag?.(scope, 'elementalFire') || [];

export function fireContains(zone, token) {
  const grid = token.parent?.grid?.size;
  if (!grid || zone.scene !== token.parent.id || zone.elevation !== (token.elevation ?? 0)) return false;
  for (let col = 0; col < Math.max(1, token.width || 1); col++) {
    for (let row = 0; row < Math.max(1, token.height || 1); row++) {
      const dx = (token.x - zone.x) / grid + col + 0.5;
      const dy = (token.y - zone.y) / grid + row + 0.5;
      if (zone.shape === 'battlefield') return true;
      if (zone.shape === 'token') {
        if (dx >= 0 && dy >= 0 && dx < zone.width && dy < zone.height) return true;
        continue;
      }
      const angle = zone.direction * Math.PI / 180;
      const along = dx * Math.cos(angle) + dy * Math.sin(angle);
      const across = Math.abs(dy * Math.cos(angle) - dx * Math.sin(angle));
      if (zone.shape === 'ray') {
        if (along >= 0 && (!zone.length || along <= zone.length) && across <= zone.width / 2) return true;
      } else if (Math.hypot(dx, dy) <= zone.radius && (zone.shape === 'circle' || along >= across)) return true;
    }
  }
  return false;
}

export async function ignite(attack, target) {
  if (attack.profile !== 'Elemental (Fire)' || !attack.profileRules093 || !globalThis.game?.user?.isGM) return;
  const combat = game.combats?.get?.(attack.combatId) ?? game.combat;
  if (!combat?.round || combat.id !== attack.combatId || !combat.setFlag) return;
  const area = attack.areaAttack;
  const origin = area?.origin ?? (area?.cataclysmic ? { x:0, y:0, direction:0, elevation:0 } : null);
  if (!origin && !target) return;
  const attacker = attack.attackerRef?.tokenId;
  if (!attacker) return;
  const key = attack.originalAttackMessageId + ':' + (origin ? 'area' : target.id);
  const existing = areas(combat);
  if (existing.some(zone => zone.key === key)) return;
  const magnitude = area?.cataclysmic ? 5 : Math.max(0, Math.min(5, area?.magnitude || 0));
  const zone = { key, attacker, scene: attack.attackerRef.sceneId, elevation: origin?.elevation ?? target?.elevation ?? 0,
    ...(origin ? { shape: magnitude === 5 ? "battlefield" : area.shape, length: area.radiusOrReachSquares, x: origin.x, y: origin.y, direction: origin.direction,
      radius: [1,3,4,5,6][magnitude] ?? 0, width: [1,1,3,5,7,9][magnitude] }
      : { shape: 'token', x: target.x, y: target.y, width: Math.max(1,target.width), height: Math.max(1,target.height) }) };
  await combat.setFlag(scope, 'elementalFire', [...existing, zone]);
}

export async function burningSquare(combat, token, phase) {
  const existing = areas(combat);
  const active = phase === 'start' ? existing.filter(z => z.attacker !== token.id) : existing;
  if (active.length !== existing.length) await combat.setFlag(scope, 'elementalFire', active);
  return active.some(zone => fireContains(zone, token));
}
