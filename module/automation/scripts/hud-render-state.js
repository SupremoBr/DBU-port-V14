const rendered = new WeakMap();
const scrollable = ".dbua-v2-list, .dbua-v2-detail-content, .dbua-resource-list, .dbua-v2-rules-body, .dbu-hud-allies-list";
const controls = "button, summary, a[href]";
const regionKey = element => element.dataset.dbuHudRegion;

function controlKey(element) {
  const { dbuHudAction, hudTab, hudId, dbuHudDrag, dbuShareRule } = element.dataset;
  const rule = element.closest("details[data-hud-rule], [data-hud-rule]")?.dataset.hudRule;
  return JSON.stringify([element.tagName, dbuHudAction, hudTab, hudId, dbuHudDrag, dbuShareRule, rule, element.getAttribute("href")]);
}

function preserveRegion(oldRegion, newRegion) {
  if (oldRegion.dataset.dbuHudView !== newRegion.dataset.dbuHudView) return;
  const details = new Map(Array.from(oldRegion.querySelectorAll("details[data-hud-rule]"),
    node => [node.dataset.hudRule, node.open]));
  for (const node of newRegion.querySelectorAll("details[data-hud-rule]")) {
    if (details.has(node.dataset.hudRule)) node.open = details.get(node.dataset.hudRule);
  }

  const scroll = Array.from(oldRegion.querySelectorAll(scrollable), node =>
    ({ top: node.scrollTop, left: node.scrollLeft, item: node.dataset.hudScrollItem }));
  return () => newRegion.querySelectorAll(scrollable).forEach((node, index) => {
    const previous = scroll[index];
    if (!previous || previous.item !== node.dataset.hudScrollItem) return;
    node.scrollTop = previous.top;
    node.scrollLeft = previous.left;
  });
}

export function invalidateHudRegion(region) {
  rendered.delete(region);
}

export function rememberHudRegions(root) {
  for (const region of root.querySelectorAll("[data-dbu-hud-region]")) rendered.set(region, region.outerHTML);
}

function syncRegions(current, next) {
  const oldRegions = new Map(Array.from(current.children, node => [regionKey(node), node]));
  const incoming = Array.from(next.children);
  const keys = new Set(incoming.map(regionKey));
  for (const [key, region] of oldRegions) {
    if (!keys.has(key)) region.remove();
  }
  let previous = null;
  for (const region of incoming) {
    const key = regionKey(region);
    const old = oldRegions.get(key);
    if (old && key === "dock") {
      old.className = region.className;
      syncRegions(old, region);
      previous = old;
      continue;
    }
    const markup = region.outerHTML;
    if (old && (rendered.get(old) === markup || old.classList.contains("dragging"))) {
      previous = old;
      continue;
    }
    const restoreScroll = old && preserveRegion(old, region);
    rendered.set(region, markup);
    if (old) old.replaceWith(region);
    else current.insertBefore(region, previous ? previous.nextElementSibling : current.firstElementChild);
    restoreScroll?.();
    previous = region;
  }
}

export function refreshHudRegions(current, next) {
  const focused = current.ownerDocument.activeElement;
  const region = current.contains(focused) && focused.closest("[data-dbu-hud-region]");
  const key = region && controlKey(focused);
  syncRegions(current, next);
  if (!region || current.contains(focused)) return;

  const nextRegion = Array.from(current.querySelectorAll("[data-dbu-hud-region]"))
    .find(node => regionKey(node) === regionKey(region) && node.dataset.dbuHudView === region.dataset.dbuHudView);
  const equivalent = nextRegion && Array.from(nextRegion.querySelectorAll(controls))
    .find(node => !node.disabled && controlKey(node) === key);
  const tab = Array.from(current.querySelectorAll("[data-hud-tab]"))
    .find(node => node.dataset.hudTab === region.dataset.dbuHudView);
  const fallback = current.querySelector('[data-dbu-hud-action="panel"]');
  (equivalent || tab || fallback)?.focus({ preventScroll: true });
}
