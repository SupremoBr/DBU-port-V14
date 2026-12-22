import { effectiveCondition } from './attack-conditions-v093.mjs';
import { uses093 } from './v093.mjs';
import { setSurgency093 } from './adventure-v093.mjs';

export const REGION_RULES_SCOPE = 'DBU-MRR-OLD';
export const weatherSource = 'https://dbu-rpg.com/battle-weather/';
export const weatherNames = {
  hot: 'Calor', cold: 'Frio', tornado: 'Tornado / Furacão',
  storm: 'Tempestade', earthquake: 'Terremoto', vile: 'Clima tóxico'
};
const weatherEffects = {
  hot: (wt, bt) => [
    `−${wt} nos Steadfast Checks.`,
    'Soak reduzido à metade.',
    `Perca ${10 * bt} LP no início de cada rodada.`
  ],
  cold: (wt, bt) => [
    `−${wt} nos Saving Throws.`,
    'Surgency reduzida à metade.',
    `Perca ${10 * bt} KP no início de cada rodada.`
  ],
  tornado: wt => [
    `−${2 * wt} em Normal Speed, Boosted Speed e Defense Value.`,
    'Haste reduzido à metade.',
    'No início de cada rodada, mova-se 3 quadrados em direção ao epicentro. A mesa resolve o deslocamento e as colisões.'
  ],
  storm: wt => [
    `No início de cada rodada, role 1d10. Com ${wt} ou menos, um raio faz você perder ${6 * wt} LP.`,
    'Awareness reduzida à metade.',
    'Se o raio atingir você, fica com Impediment até o fim da rodada.'
  ],
  earthquake: wt => [
    `Fora de um High Environment, −${wt} em Might.`,
    'Fora de um High Environment, Defense Value reduzido à metade.',
    'No início de cada rodada, fique Prone se estiver fora de um High Environment.'
  ],
  vile: (wt, bt) => [
    `Resultado natural de ${2 * wt} ou menos é Botch nas rolagens de combate.`,
    `−${wt} nos Stress Tests.`,
    `−${bt} nas rolagens de combate.`
  ]
};

export function battleWeatherEffects(weather, tier, baseTier) {
  return Object.hasOwn(weatherEffects, weather) ? weatherEffects[weather](tier, baseTier).slice(0, tier) : [];
}

export const environmentNames = {
  standard: 'Padrão', soft: 'Solo macio', bog: 'Pântano', lava: 'Lava',
  underwater: 'Submerso', magma: 'Magma', lowSky: 'Céu baixo',
  highSky: 'Céu alto', localSpace: 'Espaço local', deepSpace: 'Espaço profundo'
};
const highRanks = { lowSky: 1, highSky: 2, localSpace: 3, deepSpace: 4 };
const fixedHardness = { soft: 0, lava: 3, underwater: 0, magma: 4 };

export function regionRules(region) {
  return region.getFlag?.(REGION_RULES_SCOPE, 'battleRegion');
}

export function highRegions(token) {
  return Array.from(token.parent?.regions || []).filter(region => highRanks[regionRules(region)?.environment]
    && (token.testInsideRegion?.(region) ?? token.regions?.has(region))).map(region => region.id);
}

export function regionContext(token, system, items) {
  if (!token) return {};
  // testInsideRegion uses core containment, elevation and Scene Levels in v13/v14.
  const regions = token.parent?.regions ?? token.regions ?? [];
  const rows = [];
  for (const region of regions) {
    const rules = regionRules(region);
    if (!rules || !(token.testInsideRegion?.(region) ?? token.regions?.has(region))) continue;
    rows.push({ id: region.id, regionName: region.name, ...rules });
  }
  rows.sort((a, b) => (b.changedAt || 0) - (a.changedAt || 0) || String(a.id).localeCompare(b.id));
  const grounded = token.getFlag?.(REGION_RULES_SCOPE, 'gravityGround');
  const environmentRow = rows.find(row => Object.hasOwn(environmentNames, row.environment)
    && !(highRanks[row.environment] && grounded?.includes(row.id)));
  const environment = environmentRow?.environment;
  const highRank = highRanks[environment] || 0;
  const weatherRow = highRank < 2 ? rows.filter(row =>
    Object.hasOwn(weatherNames, row.weather) && [1, 2, 3].includes(row.tier))
    .sort((a, b) => b.tier - a.tier || (b.weatherChangedAt ?? b.changedAt ?? 0) - (a.weatherChangedAt ?? a.changedAt ?? 0))[0] : null;
  const weather = weatherRow?.weather;
  const weatherTier = weatherRow?.tier || 0;
  const effectiveTier = Math.max(0, weatherTier - weatherResistance(items, system, weather));
  const hardness = environment === 'bog' ? Math.max(0, Math.min(1, environmentRow.hardness || 0))
    : environment === 'standard' ? Math.max(1, Math.min(5, environmentRow.hardness || 1))
    : fixedHardness[environment];
  return { environment, highRank, hardness, weather, weatherTier, effectiveTier, regionName: weatherRow?.regionName };
}

function weatherResistance(items, system, weather) {
  if (weather && uses093(system)) {
    const options = system.racialOptionSelections?.monsterConfig;
    if (system._activeBestialTraits?.some(t => t.id === 'bestial_weather_resilient' && t.option === weather)) return 3;
    if (options?.environment === 'Battle Weather' && options.weather === weather &&
      system._weatherEnvironment093) return 3;
  }
  if (!weather || (system?.skills?.survival?.rank || 0) < 2) return 0;
  const names = { hot: 'hot', thermal: 'hot', cold: 'cold', tornado: 'tornado', storm: 'storm', earthquake: 'earthquake', vile: 'vile', toxic: 'vile' };
  let best = 0;
  for (const id of new Set(Object.values(system.wornApparelSlots || {}))) {
    const item = items?.get?.(id);
    if (item?.system.equipmentType !== 'apparel' || item.system.breakValueCurrent === 0) continue;
    for (const quality of item.system.qualities || []) {
      const name = String(quality.config?.weatherType || '').trim().toLowerCase().replace(/ weather$/, '');
      if (quality.qualityKey === 'weather_resistant' && names[name] === weather) {
        best = Math.max(best, Math.min(3, Number(quality.slotsUsed) || 1));
      }
    }
  }
  return best;
}

export function actorRegionContext(actor, system) {
  if (!uses093(system)) return {};
  if (actor.token) return regionContext(actor.token, system, actor.items);
  const scene = globalThis.canvas?.scene ?? globalThis.game?.combat?.scene;
  const tokens = Array.from(scene?.tokens || []).filter(token => token.actorLink && token.actorId === actor.id);
  // A world Actor has one set of derived stats, even with several linked tokens.
  if (tokens.length !== 1) return {};
  return regionContext(tokens[0], system, actor.items);
}

export function hasImpediment093(system, context = system._battleRegion) {
  return !!(context?.lightningImpediment || effectiveCondition(system, 'impediment')?.active);
}

export function applyRegionCombatStats(system, context) {
  const { weather, effectiveTier: wt = 0, environment, highRank } = context;
  const { status, aptitudes } = system;
  const baseTier = system.baseTier || 1;
  const gravity = system._gravity;
  if (gravity?.effective) {
    status.normalSpeed = Math.max(0, status.normalSpeed - gravity.penalty);
    status.boostedSpeed = Math.max(0, status.boostedSpeed - gravity.penalty);
    aptitudes.stressBonus = (aptitudes.stressBonus || 0) - gravity.effective;
  }
  const combatPenalty = (gravity?.penalty || 0) + (environment === 'bog' ? baseTier : 0)
    + (weather === 'vile' && wt === 3 ? baseTier : 0);
  for (const roll of ['strike', 'dodge', 'wound']) {
    const key = roll + 'BuffTotal';
    const categories = system.dicePools?.topCatBonus;
    const hasTierDice = (system.tier || 1) + (categories?.global || 0) + (categories?.[roll] || 0) > 1;
    const impedimentPenalty = hasImpediment093(system, context) && !system.combatStates?.superior && !hasTierDice ? 2 * baseTier : 0;
    const penalty = combatPenalty + impedimentPenalty;
    if (penalty) aptitudes[key] = (aptitudes[key] || 0) - penalty;
  }
  if (environment === 'bog' || environment === 'underwater') status.normalSpeed = Math.floor(status.normalSpeed / 2);
  if (environment === 'bog') status.boostedSpeed = Math.floor(status.boostedSpeed / 2);
  if (wt <= 0) return;
  switch (weather) {
    case 'hot':
      if (wt >= 2) status.soak = Math.floor(status.soak / 2);
      break;
    case 'cold':
      for (const save of Object.values(system.savingThrows || {})) save.bonus -= wt;
      if (wt >= 2) setSurgency093(system, Math.floor(status.surgency / 2));
      break;
    case 'tornado':
      status.normalSpeed = Math.max(0, status.normalSpeed - 2 * wt);
      status.boostedSpeed = Math.max(0, status.boostedSpeed - 2 * wt);
      aptitudes.defenseValue = Math.max(0, aptitudes.defenseValue - 2 * wt);
      if (wt >= 2) aptitudes.haste = Math.floor(aptitudes.haste / 2);
      break;
    case 'storm':
      if (wt >= 2) aptitudes.awareness = Math.floor(aptitudes.awareness / 2);
      break;
    case 'earthquake':
      if (highRank) break;
      status.might = Math.max(0, status.might - wt);
      status.mightForClashes = Math.max(0, status.mightForClashes - wt);
      if (wt >= 2) aptitudes.defenseValue = Math.floor(aptitudes.defenseValue / 2);
      break;
    case 'vile':
      if (wt >= 2) aptitudes.stressBonus = (aptitudes.stressBonus || 0) - wt;
      break;
  }
}

export function weatherBotchThreshold(system, normal = 1) {
  const context = system._battleRegion;
  return context?.weather === 'vile' ? Math.max(normal, 2 * context.effectiveTier) : normal;
}

export function weatherSteadfastPenalty(system) {
  const context = system._battleRegion;
  return context?.weather === 'hot' ? context.effectiveTier || 0 : 0;
}

export function superiorDiceAvailable(system) {
  return system.combatStates?.superior && !hasImpediment093(system);
}
