import { localRollStore } from "./combat-coordinator.js";

// Match the small JournalEntryPage API used by sealRoll, openRoll and
// the Homing/Combination retry path. No secrets in public message flags.
const memory = new Map();
export function playerRollStore() {
  const prefix = [localRollStore, game.world?.id, game.user.id, ""].join(":");
  function get(id) {
    const key = prefix + id;
    let content = memory.get(key);
    try { content ??= globalThis.localStorage?.getItem(key); } catch { /* private browsing */ }
    if (!content) return null;
    return {
      id, text: { content },
      async update(changes) { write(id, changes["text.content"]); },
      async delete() {
        memory.delete(key);
        try { globalThis.localStorage?.removeItem(key); } catch { /* memory only */ }
      }
    };
  }
  function write(id, content) {
    memory.set(prefix + id, content);
    try { globalThis.localStorage?.setItem(prefix + id, content); } catch { /* memory only */ }
  }
  return {
    id: localRollStore,
    getFlag: () => game.user.id,
    pages: { get },
    async createEmbeddedDocuments(type, [page]) {
      write(page._id, page.text.content);
      return [get(page._id)];
    }
  };
}
