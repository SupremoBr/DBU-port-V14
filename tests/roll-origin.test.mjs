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

test("Player Healing Surge, Cognitive Clash and Pressure roll only on the GM and preserve ownership and usage checks", async () => {
  setup();
  const { registerSheetRolls } = await import("../module/automation/scripts/sheet-rolls.js");
  const { registerRacialRequests } = await import("../module/rules/sheet-v093.mjs");
  const { rollHudClash } = await import("../module/automation/scripts/hud-clash.js");
  const { combatResourcesMethods } = await import("../module/sheets/character/combat-resources.mjs");
  const { promptPressureCheck093 } = await import("../module/rules/racial-resources-v093.mjs");
  const { CATALOGS_093 } = await import("../module/rules/catalogs-v093.mjs");
  const hooks = [];
  globalThis.Hooks = {on(name,cb){ if(name==="createChatMessage") hooks.push(cb); }};
  registerSheetRolls();
  registerRacialRequests();
  const gm = {...game.user,active:true}, player = {id:"player",active:true}, other={id:"other",active:true};
  game.users = new Map([gm,player,other].map(user=>[user.id,user]));
  const actor = {id:"a",uuid:"Actor.a",name:"Azrath",documentName:"Actor",type:"character",isOwner:true,
    testUserPermission:user=>user===player,
    system:{rulesVersion:"0.9.3",tier:1,race:"demon",status:{healingSurge:"2d10+4"},
      lifePoints:{value:43,max:68},kiPool:{value:10,max:32},capacity:{max:20},savingThrows:{cognitive:{bonus:9}},
      racialTraits:[CATALOGS_093.racialTraits.demon.find(row=>row.name==="Demonic Pressure").id]},
    async update(fields) {
      for(const [path,value] of Object.entries(fields)) {
        const parts=path.split("."), field=parts.pop();
        parts.reduce((obj,k)=>obj[k]??={},this)[field]=value;
      }
      return this;
    }};
  actor.sheet={actor,...combatResourcesMethods};
  game.actors=new Map([[actor.id,actor]]);
  globalThis.fromUuid=async id=>id===actor.uuid?actor:null;
  globalThis.foundry={utils:{escapeHTML:String}};
  globalThis.CONFIG={DBU:{skillsData:[]}};
  globalThis.Dialog={wait:async()=>({kind:"save",save:"cognitive",extra:0})};
  const dice=[];
  const healingStarted = Promise.withResolvers();
  const healingReady = Promise.withResolvers();
  globalThis.Roll=class {
    constructor(formula,data) {
      dice.push([game.user.id,formula,data?.bonus]);
      this.formula=formula;
      this.dice=roll.dice;
      this.total=8+(data?.bonus||0);
    }
    async evaluate() {
      if (this.formula === actor.system.status.healingSurge) {
        healingStarted.resolve();
        await healingReady.promise;
      }
      return this;
    }
    toMessage(data){return ChatMessage.create({...data,rolls:[this]});}
  };
  game.user=player;
  const healingEvent = {preventDefault(){},currentTarget:{dataset:{surgeType:"healing"}}};
  const powerEvent = {preventDefault(){},currentTarget:{dataset:{surgeType:"power"}}};
  const heal=await actor.sheet._onUseSurge(healingEvent);
  const power=await actor.sheet._onUseSurge(powerEvent);
  const clash=await rollHudClash(actor);
  const pressure=await promptPressureCheck093(actor,"attack");
  assert.deepEqual(dice,[]);
  game.user=gm;
  async function deliver(message,sender=player) {
    message.getFlag=(scope,key)=>message.flags[scope][key];
    message.delete=async()=>{};
    for(const hook of hooks) await hook(message,{},sender.id);
  }
  await deliver(heal,other);
  await deliver(clash,other);
  await deliver(pressure,other);
  assert.deepEqual(dice,[]);
  const healing = deliver(heal);
  await healingStarted.promise;
  const concurrentPower = deliver(power);
  actor.system.lifePoints.value = 39;
  healingReady.resolve();
  await Promise.all([healing, concurrentPower]);
  await deliver(heal);
  assert.equal(actor.system.lifePoints.value,47);
  assert.equal(actor.system.kiPool.value,10);
  assert.equal(actor.system.combatTabState.resourceUsage.encounter["surge:maneuver"],1);
  await deliver(clash);
  await deliver(pressure);
  assert.deepEqual(dice,[[gm.id,"2d10+4",undefined],[gm.id,"1d10 + @bonus",9],[gm.id,"1d10",undefined]]);
  assert.equal(actor.system.rules093State.racialResources.demonicPower,1);
  for(const message of [...game.messages.values()].slice(-3)) assert.equal(label(message),"✓ Rolado neste GM");

  // A request can also be in transit when the GM advances initiative.
  const combatant = {id:"demon",actor};
  game.combat = {id:"fight",round:1,turn:0,combatant,combatants:[combatant]};
  game.combats = new Map([[game.combat.id,game.combat]]);
  globalThis.ui = {notifications:{info(){}}};
  globalThis.foundry.utils.deepClone = structuredClone;
  actor.system.status.capacitySpent = 8;
  game.user = player;
  const paidPower = await actor.sheet._onUseSurge(powerEvent, {mode:"standard"});
  game.user = gm;
  const playerCombat = game.combat;
  game.combat = {id:"gm-fight",round:4,turn:0};
  await deliver(paidPower);
  assert.equal(actor.system.kiPool.value,18);
  assert.equal(actor.system.status.capacitySpent,3);
  assert.equal(actor.system.combatTabState.resourceUsage.encounter["surge:maneuver"],2);
  assert.equal(actor.system.combatTabState.rounds[0].actions[0].actionCost,1);
  game.combat = playerCombat;
  game.user = player;
  const lateSurge = await actor.sheet._onUseSurge(powerEvent, {mode:"standard"});
  const beforeEnd = await promptPressureCheck093(actor,"attack");
  game.combat.turn = 1;
  game.combat.combatant = {id:"enemy",actor:{uuid:"Actor.enemy"}};
  game.user = gm;
  await deliver(lateSurge);
  await deliver(beforeEnd);
  assert.equal(actor.system.kiPool.value,18);
  assert.equal(actor.system.combatTabState.resourceUsage.encounter["surge:maneuver"],2);
  assert.equal(dice.length,3);
  assert.equal(actor.system.rules093State.racialResources.demonicPower,1);
  game.user=player;
  gm.active=false;
  const local=await rollHudClash(actor);
  assert.equal(dice.at(-1)[0],player.id);
  game.user=gm;
  assert.equal(label(local),"◇ Sem validação local");
});
