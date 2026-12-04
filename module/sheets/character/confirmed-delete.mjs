const pendingDeletes = new WeakMap();

export async function deleteConfirmedRow(sheet, field, matches, kind, label, {
  readRows = () => sheet.actor.system[field] || [],
  extraUpdates = () => ({})
} = {}) {
  if (!(await sheet._confirmDelete(kind, label))) return;
  const actor = sheet.actor;
  const previous = pendingDeletes.get(actor) ?? Promise.resolve();
  const operation = previous.catch(() => {}).then(async () => {
    // Read after confirmation and after any earlier deletion on this client.
    const rows = readRows();
    const index = rows.findIndex(matches);
    if (index < 0) return;
    const remaining = rows.slice();
    remaining.splice(index, 1);
    await actor.update({ [`system.${field}`]: remaining, ...extraUpdates() });
  });
  pendingDeletes.set(actor, operation);
  try {
    await operation;
  } finally {
    if (pendingDeletes.get(actor) === operation) pendingDeletes.delete(actor);
  }
}
