import test from "node:test";
import assert from "node:assert/strict";
import { createLocalRollCard, sendLocalRoll, renderRollOrigin, refreshRollOrigin, updateAttackProgress } from "../module/helpers/roll-origin.mjs";
import { createDefenseCore } from "../module/automation/scripts/combat/defense-core.js";

const roll = { total: 8, dice: [{ faces: 10, results: [{ result: 8 }] }] };
function setup() {
  globalThis.game = { user: { id: "gm", isGM: true }, messages: new Map() };
  globalThis.ChatMessage = {
    getSpeaker: () => ({}),
    create(data) {
      const id = String(game.messages.size + 1);
      const message = { id, author: game.user, isContentVisible: true, ...data };
      game.messages.set(id, message);
      return message;
    }
  };
}

// Minimal DOM for the header hook. Exercise real HTML separately in a browser.
function view({ markup = true, header = true } = {}) {
  const root = {
    buttons: [],
    ownerDocument: { createElement: () => ({
      classList: { toggle() {} },
      addEventListener(type, callback) { this[type] = callback; },
      remove() { root.buttons = root.buttons.filter(b => b !== this); }
    }) },
    querySelectorAll: () => root.buttons,
    querySelector: selector => selector === ":scope > .message-header"
      ? header && { after: button => root.buttons.push(button) } : markup
  };
  return root;
}

function label(message) {
  const root = view();
  renderRollOrigin(message, root);
  return root.buttons[0]?.textContent;
}

test("only the local GM sees confirmation, including chat and popout rendered before creation resolves", async () => {
  setup();
  const chat = view(), popout = view();
  let sent;
  const message = await sendLocalRoll({ ...roll, toMessage(data) {
    sent = data;
    const doc = ChatMessage.create(data);
    renderRollOrigin(doc, chat);
    renderRollOrigin(doc, [popout]);
    assert.match(chat.buttons[0].textContent, /Sem validação/);
    return doc;
  } }, { content: "8" });
  assert.deepEqual(sent, { content: "8" });
  for (const root of [chat, popout]) assert.match(root.buttons[0].textContent, /Rolado neste GM/);
  renderRollOrigin(message, chat);
  assert.equal(chat.buttons.length, 1);
  let notice;
  globalThis.ui = { notifications: { info: text => { notice = text; } } };
  chat.buttons[0].click({ stopPropagation() {} });
  assert.match(notice, /neste cliente/);
  assert.equal(game.messages.size, 1);
  game.user = { id: "player", isGM: false };
  renderRollOrigin(message, chat);
  assert.equal(chat.buttons.length, 0);
  assert.equal(label(message), undefined);
});

test("HTML, flags, author, copied ids and serialized rolls cannot grant local confirmation", async () => {
  setup();
  const data = { content: "8", flags: { dbu: { verified: true } }, rolls: [roll] };
  const original = await createLocalRollCard(roll, data);
  assert.match(label(original), /Rolado neste GM/);
  const copy = structuredClone(original);
  game.messages.set(copy.id, copy);
  assert.match(label(copy), /Sem validação/);
  const root = view();
  let stripped = false;
  root.buttons.push({ remove() { stripped = true; root.buttons = []; } });
  renderRollOrigin(copy, root);
  assert.equal(stripped, true);
  assert.match(root.buttons[0].textContent, /Sem validação/);
  const player = { id: "player", isGM: false };
  const remote = await createLocalRollCard(roll, { ...data, author: player });
  assert.match(label(remote), /Sem validação/);
  game.user = player;
  const playerDoc = await createLocalRollCard(roll, data);
  game.user = original.author;
  assert.match(label(playerDoc), /Sem validação/);
});

test("changed content, speaker, flags or dice revoke confirmation in all views", async () => {
  setup();
  for (const edit of [{ content: "10" }, { speaker: { alias: "GM" } }, { flags: { verified: true } }, { rolls: [{ total: 10 }] }]) {
    const doc = await createLocalRollCard(roll, { content: "8" });
    const root = view();
    renderRollOrigin(doc, root);
    Object.assign(doc, edit);
    refreshRollOrigin(doc);
    assert.match(root.buttons[0].textContent, /Sem validação/);
    assert.match(label(doc), /Sem validação/);
  }
});

test("manual results and defenses reconstructed by the GM from another client's data remain unconfirmed", async () => {
  setup();
  const manual = { total: 8, dice: [{ ...roll.dice[0], method: "manual" }] };
  assert.match(label(await createLocalRollCard(manual, {})), /Sem validação/);
  const { dbuDefenseResult } = createDefenseCore({
    dbuEsc: String, dbuGetDefenseGif: () => "", dbuDefenseGifHTML: () => "", dbuRunDefenseVisual() {}
  });
  await dbuDefenseResult({ name: "Majin" }, "dodge", "Dodge", 8, "Strike", 7, true, "", [roll]);
  assert.match(label(game.messages.get("2")), /Sem validação/);
});

test("ordinary text, hidden messages and nested headers receive no indicator", () => {
  setup();
  for (const root of [view({ markup: false }), view({ header: false })]) {
    renderRollOrigin(ChatMessage.create({ content: "oi" }), root);
    assert.equal(root.buttons.length, 0);
  }
  assert.equal(label(ChatMessage.create({ rolls: [roll], isContentVisible: false })), undefined);
});

test("a fresh client has no proof even when displaying the same GM's history", async () => {
  setup();
  const doc = await createLocalRollCard(roll, { content: "8" });
  assert.match(label(doc), /Rolado neste GM/);
  const { renderRollOrigin: afterReload } = await import("../module/helpers/roll-origin.mjs?fresh-client");
  const root = view();
  afterReload(doc, root);
  assert.match(root.buttons[0].textContent, /Sem validação/);
});

test("automatic defense and reveal keep local proof without certifying copies or previous edits", async () => {
  setup();
  const data = { content: "hidden", update(changes) {
    Object.assign(this, changes);
    refreshRollOrigin(this);
    return this;
  } };
  const doc = await createLocalRollCard(roll, data);
  const chat = view();
  renderRollOrigin(doc, chat);
  await updateAttackProgress(doc, { content: "defended" });
  await updateAttackProgress(doc, { content: "revealed" });
  assert.match(chat.buttons[0].textContent, /Rolado neste GM/);
  const copy = ChatMessage.create(data);
  await updateAttackProgress(copy, { content: "revealed" });
  assert.match(label(copy), /Sem validação/);
  doc.content = "edited";
  await updateAttackProgress(doc, { content: "resolved" });
  assert.match(label(doc), /Sem validação/);
});

test("GM attacking as Azrath keeps proof through Foundry HTML cleanup and damage resolution", async () => {
  setup();
  const chat = view();
  const doc = await createLocalRollCard(roll, {
    _source: { author: "gm", speaker: { actor: "playerCharacter", alias: "Azrath" }, content: "hidden", flags: {} },
    async update(changes, options) {
      if (changes.content) this._source.content = changes.content.trim();
      Object.assign(this._source.flags, changes.flags);
      renderRollOrigin(this, chat);
      refreshRollOrigin(this, changes, options, "gm");
      return this;
    }
  });
  await updateAttackProgress(doc, { flags: { defending: true } });
  await updateAttackProgress(doc, { content: "\n  <div>Corte Armado • Strike 9 • Wound 15</div>\n" });
  await updateAttackProgress(doc, { flags: { damageResolved: true } });
  assert.match(chat.buttons[0].textContent, /Rolado neste GM/);
  await doc.update({ content: "Wound 30" });
  assert.match(chat.buttons[0].textContent, /Sem validação/);
});

test("intervening edits and changes to the speaker or dice cannot inherit an attack seal", async () => {
  setup();
  for (const edit of [{ speaker: { alias: "other" } }, { rolls: [roll] }, { content: "other edit" }]) {
    const doc = await createLocalRollCard(roll, { content: "hidden", update(changes, options) {
      Object.assign(this, changes, edit);
      if (edit.content) refreshRollOrigin(this, edit, {}, "player");
      refreshRollOrigin(this, changes, options, "gm");
      return this;
    } });
    await updateAttackProgress(doc, { content: "revealed" });
    assert.match(label(doc), /Sem validação/);
  }
});
