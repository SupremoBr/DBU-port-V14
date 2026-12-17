export function planetGravity(planet) {
  const base = planet.size === 6 ? 2 : Number(planet.size >= 4);
  return base + (planet.abnormalGravity || 0);
}
