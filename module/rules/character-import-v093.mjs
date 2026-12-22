import { CATALOGS_093 } from './catalogs-v093.mjs';
import { modifierPointCost } from './v093.mjs';

const key = text => String(text || '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
const traits = Object.values(CATALOGS_093.racialTraits).flat();
function asList(value, field) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.entries(value).map(([name, row]) =>
    row && typeof row === 'object' ? { name, ...row } : { name, ranks: row });
  throw new Error('JSON inválido em ' + field);
}

function selectionId(row, field) {
  const value = typeof row === 'string' ? row : row?.id || row?.name;
  if (!value || typeof value !== 'string') throw new Error('Identificação ausente em ' + field);
  const catalog = field === 'talents' ? CATALOGS_093.talents : traits;
  const exact = catalog.find(entry => entry.id === value);
  if (exact) return exact.id;
  const candidates = catalog.filter(entry => key(entry.name) === key(row?.name || value));
  if (candidates.length === 1) return candidates[0].id;
  if (candidates.length > 1) throw new Error('Mais de um registro para ' + value + '. Informe o ID do catálogo.');
  // Keep unknown string ids available to legacy migration and module extensions.
  return value;
}

function modifier(input, field) {
  const row = typeof input === 'string' ? { name: input } : input;
  if (typeof row?.name !== 'string') throw new Error('Modificador sem nome em ' + field);
  const catalog = CATALOGS_093[field];
  const name = Object.keys(catalog).find(n => key(n) === key(row.name)) ?? row.name;
  const ranks = Number(row.ranks ?? row.rank ?? 1);
  if (!Number.isSafeInteger(ranks) || ranks < 1) throw new Error('Ranks inválidos em ' + name);
  const tpCost = modifierPointCost(catalog[name], ranks) ?? row.tpCost ?? 0;
  return { ...row, name, ranks, tpCost };
}

// Normalize before Foundry converts object selections into "[object Object]".
// Duplicate traits may be intentional. Never infer free ranks from a zero price.
export function normalizeCharacterImport(data) {
  const system = data?.system;
  if (!system || (data.type && data.type !== 'character')) return data;
  for (const field of ['racialTraits', 'talents']) {
    if (system[field] == null) continue;
    system[field] = asList(system[field], field).map(row => selectionId(row, field));
  }
  for (const technique of system.signatureTechniques || []) {
    for (const field of ['advantages', 'disadvantages']) {
      if (technique[field] == null) continue;
      technique[field] = asList(technique[field], field).map(row => modifier(row, field));
    }
  }
  return data;
}
