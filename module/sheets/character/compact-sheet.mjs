const expanded = new WeakMap();
const bound = new WeakSet();

export function bindCompactSheet(root, actor) {
  if (!root || bound.has(root)) return;
  bound.add(root);
  const secondary = Array.from(root.querySelectorAll?.(".sheet-tabs [data-dbu-secondary-tab]") || []);
  const more = root.querySelector?.("[data-dbu-more-tabs]");
  if (more && secondary.length) {
    for (const button of secondary) {
      const option = more.ownerDocument.createElement("option");
      option.textContent = button.textContent.trim();
      option.value = button.dataset.tab;
      more.append(option);
    }
    more.parentElement.hidden = false;
    more.addEventListener("change", event => {
      event.stopPropagation();
      const tab = secondary.find(button => button.dataset.tab === more.value);
      more.value = "";
      if (!tab) return;
      tab.click();
      tab.focus({ preventScroll: true });
    });
  }

  const states = expanded.get(actor) ?? new Set();
  expanded.set(actor, states);
  for (const section of root.querySelectorAll?.("[data-dbu-compact-table]") || []) {
    const key = section.dataset.dbuCompactTable;
    const button = section.querySelector("[data-dbu-compact-toggle]");
    const sync = () => {
      const open = states.has(key);
      section.toggleAttribute("data-dbu-compact-expanded", open);
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "Recolher detalhes" : button.dataset.dbuCompactToggle;
    };
    button.addEventListener("click", () => {
      if (states.has(key)) states.delete(key);
      else states.add(key);
      sync();
    });
    sync();
  }
}
