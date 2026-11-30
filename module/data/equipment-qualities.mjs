const aliases = {
  apparel: { unbreakable: "unbreakable_apparel", segmented_weights: "segmented_weight" },
  weapon: { durable: "durable_weapon", unbreakable: "unbreakable_weapon" }
};

const configFields = {
  beautiful_attire: [{ key: "skillId", type: "skill", label: "Personality Skill", attribute: "pe" }],
  controller_weapon: [{ key: "device", type: "text", label: "Attuned item or type" }]
};

export function mergeQualityCatalog(definitions, legacy, apparel) {
  const current = { ...definitions };
  const legacyAliases = aliases[apparel ? "apparel" : "weapon"];
  const merged = legacy.map(quality => {
    const id = legacyAliases[quality.id] ?? quality.id;
    const rule = current[id];
    delete current[id];
    return [quality.id, { ...quality, rule, slots: rule?.slots, effect: rule?.effect }];
  });
  for (const rule of Object.values(current)) {
    merged.push([rule.id, { id: rule.id, name: rule.name, rule, slots: rule.slots, effect: rule.effect, config: configFields[rule.id], currentOnly: true }]);
  }
  return Object.fromEntries(merged);
}

export function qualitySlots(quality) {
  const slots = quality?.slots;
  return Array.isArray(slots) ? slots : [slots ?? 1];
}

export function qualitySpecial(quality, currentRules) {
  return currentRules ? quality.rule?.special ?? quality.isSpecial : quality.isSpecial;
}

export function qualityFits(quality, item, currentRules) {
  const apparel = item.system.equipmentType === "apparel";
  const type = apparel ? item.system.apparelCategory : item.system.weaponType;
  const equipped = item.system.qualities ?? [];
  if (equipped.some(row => row.qualityKey === quality.id)) return false;

  if (!currentRules) {
    return !quality.currentOnly && (quality.isSpecial && !apparel
      || quality.compatibility?.includes("any") || quality.compatibility?.includes(type));
  }

  const types = apparel ? quality.rule?.categories : quality.rule?.types;
  if (!types?.includes(type)) return false;
  const has = key => equipped.some(row => row.qualityKey === key);
  switch (quality.id) {
    case "barrage_weapon": return has("throwing_weapon");
    case "boomerang": return has("throwing_weapon") && !has("multi_storage");
    case "multi_storage": return has("throwing_weapon") && !has("boomerang");
    case "elongation": return has("extending");
    case "lightweight": return !has("durable");
    case "durable": return !apparel || !has("lightweight");
    case "unbreakable": return !apparel || has("durable");
    default: return true;
  }
}
