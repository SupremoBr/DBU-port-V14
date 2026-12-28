// Each fresh Lucky prompt from the selected GM renews the reply window.
// With no progress, the original timeout still releases the request.
export function waitForCombatRoll(id, gmId) {
  const decisionIds = new Set();
  let timer;
  let settled = false;
  let finish;
  const response = new Promise(resolve => { finish = resolve; });
  const resolve = value => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    finish(value);
  };
  const renew = () => {
    clearTimeout(timer);
    timer = setTimeout(() => resolve(null), 45000);
  };
  const hook = Hooks.on("createChatMessage", (message, options, senderId) => {
    if (settled || senderId !== gmId) return;
    const request = message.getFlag?.("DBU-MRR-OLD", "combatRequest");
    if (request?.channel !== "lucky-choice" || request.target !== game.user.id ||
        !message.whisper?.includes(game.user.id)) return;
    const packet = request.packet;
    if (packet?.combatRequestId !== id || typeof packet.id !== "string" || decisionIds.has(packet.id)) return;
    decisionIds.add(packet.id);
    renew();
  });
  renew();
  return {
    response, resolve,
    close() {
      resolve(null);
      Hooks.off("createChatMessage", hook);
    }
  };
}
