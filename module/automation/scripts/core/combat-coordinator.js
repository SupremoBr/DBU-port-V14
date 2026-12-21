// Only the author can coordinate a player-hosted card. Never let flags
// designate some other client or grant the author GM privileges.
export const localRollStore = "dbu-player-rolls";

export function playerHost(message) {
  const data = message?.getFlag?.("world", "dbuAttackData");
  if (data?.rollJournalId !== localRollStore) return null;
  return message.author?.id ?? message._source?.author ?? null;
}

export function coordinatesCard(message) {
  const host = playerHost(message);
  return host ? host === game.user.id && !game.user.isGM : !!game.user.isGM;
}

export function hostUnavailable(message) {
  const host = playerHost(message);
  return host && host !== game.user.id && !game.users.get(host)?.active;
}
