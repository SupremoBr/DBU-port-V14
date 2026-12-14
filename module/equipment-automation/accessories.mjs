export const accessorySlots = ["accessory1", "accessory2"];

function normalizedName(item) {
  return item?.name?.trim().toLowerCase() || "";
}

export function accessoryCatalogEntry(item, catalog = globalThis.CONFIG?.DBU?.accessoryData || {}) {
  if (item.system.accessoryKey) return catalog[item.system.accessoryKey];
  const name = normalizedName(item);
  return Object.values(catalog).find(entry => entry.name.toLowerCase() === name);
}

export function accessoryIdentity(item) {
  return accessoryCatalogEntry(item)?.id || item.system.accessoryKey || normalizedName(item) || item.id;
}

export function equippedAccessories(items, slots = {}) {
  const accessories = Array.from(items || []).filter(item => item.system?.equipmentType === "accessory");
  // Explicit slot assignments take precedence over the older Equipped checkbox.
  const ordered = [
    ...accessorySlots.map(slot => slots[slot] && accessories.find(item => item.id === slots[slot])),
    ...accessories.filter(item => item.system.worn)
  ];
  const equipped = new Map();
  for (const item of ordered) {
    if (!item) continue;
    const key = accessoryIdentity(item);
    if (!equipped.has(key)) equipped.set(key, item);
    if (equipped.size === accessorySlots.length) break;
  }
  return [...equipped.values()];
}

export function accessoryPassiveBonuses(items, slots, baseTier) {
  const keys = new Set(equippedAccessories(items, slots).map(accessoryIdentity));
  const has = key => Number(keys.has(key));

  return {
    damageReduction: (has("armored_gloves") + has("helmet")) * baseTier,
    normalSpeed: has("bunny_ears") * baseTier,
    boostedSpeed: has("bunny_ears") * 2 * baseTier,
    moraleSave: has("champion_belt") * baseTier,
    impulsiveSave: has("sash") * baseTier,
    skillAttributes: { pe: has("champion_belt") * 2 },
    skillChecks: {
      bluff: (has("helmet") + has("mask")) * 2,
      performance: has("flowing_fashion") * 2,
      piloting: has("trucker_hat") * 2
    }
  };
}
