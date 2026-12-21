// Client memory only. A message id, author, HTML, flags or saved Roll can never
// establish provenance. Only DBU code publishing freshly rolled dice registers it.
const local = new WeakMap();
const pending = new WeakMap();
const views = new WeakMap();
const selector = ".dbu-gm-roll-origin";
const rollMarkup = ".dice-roll, .inline-roll, .dbu-roll-row, .dbu-roll-total, .dbu-roll-breakdown, .dbu-attack-unrevealed, [data-dbu-secret-attack-results]";

function fingerprint(message) {
  const data = message._source ?? message;
  return JSON.stringify([data.content, data.flavor, data.rolls, data.speaker, data.flags, data.blind, data.whisper]);
}

function isOwnMessage(message) {
  const user = globalThis.game?.user;
  return user?.isGM && user.id && message?.id && game.messages?.get(message.id) === message
    && (message.author?.id ?? message._source?.author) === user.id;
}

function paint(button, message) {
  const original = local.get(message);
  const confirmed = original !== undefined && isOwnMessage(message) && original === fingerprint(message);
  if (original !== undefined && !confirmed && !pending.has(message)) local.delete(message);
  button.classList.toggle("is-local", confirmed);
  button.textContent = confirmed ? "✓ Rolado neste GM" : "◇ Sem validação local";
  button.title = confirmed
    ? "O DBU rolou os dados neste cliente do mestre. Os modificadores da ficha e os ajustes manuais não foram auditados."
    : "Este cliente não confirmou os dados. Isso inclui rolagens de jogadores, cards editados e histórico após recarregar. Não indica fraude.";
}

function recordLocalRoll(message, roll) {
  if (!isOwnMessage(message) || !Number.isFinite(roll?.total) || roll.dice?.some(die => die.method === "manual") ||
      !roll.dice?.some(die => die.results?.some(r => Number.isFinite(r.result)))) return message;
  local.set(message, fingerprint(message));
  refreshRollOrigin(message);
  return message;
}

// Foundry can render both chat views before create() resolves. Refresh them
// together on creation and on updates without retaining detached DOM nodes.
export function refreshRollOrigin(message, changes, options, senderId) {
  // Foundry can rerender before update() resolves. Bind the persisted HTML to
  // this specific local operation, never to a flag supplied on the card.
  const progress = pending.get(message);
  if (progress && changes) {
    if (senderId === game.user.id && options?.dbuProgress === progress.id && !progress.saved) {
      progress.saved = fingerprint(message);
    } else if (senderId !== game.user.id || options?.dbuProgress != null || progress.saved) {
      progress.interrupted = true;
    }
  }
  const refs = views.get(message);
  if (!refs) return;
  for (const ref of refs) {
    const button = ref.deref();
    if (!button) refs.delete(ref);
    else if (!game.user.isGM || message.isContentVisible === false) button.remove();
    else paint(button, message);
  }
}

// Only DBU's defense/reveal flow can carry an existing proof across the
// expected change of a locally published attack. Never adopt a remote card.
export async function updateAttackProgress(message, changes) {
  const original = local.get(message);
  if (!original || !isOwnMessage(message) || original !== fingerprint(message)) return message.update(changes);
  const stableFields = () => {
    const data = message._source ?? message;
    return JSON.stringify([data.flavor, data.rolls, data.speaker, data.blind, data.whisper]);
  };
  const before = stableFields();
  const expected = changes.content ?? (message._source ?? message).content;
  const progress = { id: globalThis.foundry?.utils?.randomID?.() ?? crypto.randomUUID() };
  pending.set(message, progress);
  try {
    const updated = await message.update(changes, { dbuProgress: progress.id });
    const current = fingerprint(message);
    const content = (message._source ?? message).content;
    // Older clients may omit the operation options. Allow only outer whitespace changes then.
    const matches = progress.saved ? progress.saved === current : content?.trim() === expected?.trim();
    if (updated && !progress.interrupted && matches && before === stableFields() &&
        isOwnMessage(message) && local.get(message) === original) {
      local.set(message, current);
    }
    return updated;
  } finally {
    pending.delete(message);
    if (local.get(message) !== fingerprint(message)) local.delete(message);
    refreshRollOrigin(message);
  }
}

export async function createLocalRollCard(roll, data, options) {
  return recordLocalRoll(await ChatMessage.create(data, options), roll);
}

export async function sendLocalRoll(roll, data) {
  return recordLocalRoll(await roll.toMessage(data), roll);
}

export function renderRollOrigin(message, html) {
  const root = html?.[0] ?? html;
  if (!root?.querySelectorAll) return;
  // Strip imitations even on player clients. Never use a header inside user content.
  for (const copy of root.querySelectorAll(selector)) copy.remove();
  if (!globalThis.game?.user?.isGM || message.isContentVisible === false) return;
  const header = root.querySelector(":scope > .message-header");
  if (!header || !(message.rolls?.length || local.has(message) || root.querySelector(rollMarkup))) return;

  const button = root.ownerDocument.createElement("button");
  button.type = "button";
  button.className = selector.slice(1);
  paint(button, message);
  button.addEventListener("click", event => {
    event.stopPropagation();
    if (!game.user.isGM || message.isContentVisible === false) return;
    paint(button, message);
    ui.notifications.info(button.title);
  });
  header.after(button);
  if ((message.author?.id ?? message._source?.author) === game.user.id) {
    const refs = views.get(message) ?? new Set();
    for (const ref of refs) if (!ref.deref()) refs.delete(ref);
    refs.add(new WeakRef(button));
    views.set(message, refs);
  }
}
