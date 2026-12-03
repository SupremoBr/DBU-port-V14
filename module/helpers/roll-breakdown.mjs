export function rollBreakdown(rolls, total) {
  if (!Number.isFinite(total)) return "";
  const parts = [];
  let accounted = 0;
  const addModifier = modifier => {
    if (modifier) parts.push(`${modifier < 0 ? "−" : "+"} ${Math.abs(modifier)}`);
  };
  for (const roll of rolls) {
    if (!Number.isFinite(roll.total)) return "";
    let diceTotal = 0;
    for (const die of roll.dice || []) {
      for (const result of die.results || []) {
        if (result.active === false || result.discarded) continue;
        const value = result.count ?? result.result;
        if (!Number.isFinite(result.result) || !Number.isFinite(value) || !Number.isInteger(die.faces)) continue;
        parts.push(`${parts.length ? "+ " : ""}D${die.faces} = ${result.result}${value !== result.result ? ` (conta ${value})` : ""}`);
        diceTotal += value;
      }
    }
    addModifier(roll.total - diceTotal);
    accounted += roll.total;
  }
  if (!parts.length) return "";
  addModifier(total - accounted);
  return `${parts.join(" ")} → ${total}`;
}

export function rollBreakdownHTML(rolls, total) {
  const breakdown = rollBreakdown(rolls.filter(Boolean), total);
  return breakdown ? `<span class="dbu-roll-breakdown">${breakdown}</span>` : "";
}

export function storedRollBreakdownHTML(data, total) {
  try {
    const rolls = data.filter(Boolean).map(row => Roll.fromData(typeof row === "string" ? JSON.parse(row) : row));
    return rollBreakdownHTML(rolls, total);
  } catch {
    return "";
  }
}
