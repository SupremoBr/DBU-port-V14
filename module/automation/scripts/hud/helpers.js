export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function number(value, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function safeCall(fn, fallback, label = "HUD") {
  try {
    return fn();
  } catch (error) {
    console.warn(`DBU HUD | ${label}:`, error);
    return fallback;
  }
}

export function percent(value, max) {
  return max > 0 ? Math.max(0, Math.min(100, Math.round(value / max * 100))) : 0;
}
