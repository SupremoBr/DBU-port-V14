export function skillAttribute(system, skillKey, defaultAttribute) {
  const selected = system.skillAttributes?.[skillKey];
  return typeof selected === "string" && Object.hasOwn(globalThis.CONFIG?.DBU?.attributes || {}, selected)
    ? selected : defaultAttribute;
}

export function equipmentSkillBonus(system, skillKey, attribute) {
  const qualities = Number(system.equipmentFlags?.skillBonuses?.[skillKey]) || 0;
  const accessories = system._accessoryBonuses093;
  return qualities + (accessories?.skillChecks[skillKey] || 0) + (accessories?.skillAttributes[attribute] || 0);
}
