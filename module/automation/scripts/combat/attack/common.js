export const DBU_ATTACK_VERSION = "11.12";

export function dbuEsc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function dbuSigned(value) {
  const n = Number(value) || 0;
  return n >= 0 ? `+${n}` : String(n);
}

export function dbuClampInt(value, min, max) {
  const n = Math.trunc(Number(value) || 0);
  return Math.max(min, Math.min(max, n));
}

export function dbuNormalizeDamageCategory(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized.includes("lethal")) return "Lethal";
  if (normalized.includes("direct")) return "Direct";
  return "Standard";
}
