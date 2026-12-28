import assert from "node:assert/strict";
import test from "node:test";
import { registerHudAttacks, requestHudAttack } from "../module/automation/scripts/combat/attack/gm-request.js";
import { waitForCombatRoll } from "../module/automation/scripts/core/combat-roll-wait.js";

function setup(t) {
  t.mock.timers.enable({apis:["setTimeout"]});
  const listeners = new Map();
  const gm = {id:"gm",active:true,isGM:true};
  const player = {id:"player",active:true,isGM:false};
  const users = [gm,player];
  users.get = id => users.find(user=>user.id===id);
  globalThis.game = {user:player, users};
  globalThis.Hooks = {
    on(event,listener) {
      const group = listeners.get(event) || new Set();
      group.add(listener);
      listeners.set(event,group);
      return listener;
    },
    off(event,listener) { listeners.get(event)?.delete(listener); }
  };
  const emit = (event, message, sender) => Array.from(listeners.get(event) || [],
    listener => listener(message,{},sender));
  const lucky = (decision, requestId, sender = gm.id) => emit("createChatMessage", {
    whisper:[player.id],
    getFlag:(scope, key) => scope === "DBU-MRR-OLD" && key === "combatRequest" ? {
      channel:"lucky-choice", target:player.id, packet:{id:decision,combatRequestId:requestId}
    } : undefined
  },sender);
  return { emit, lucky, listeners, gm };
}

test("two Lucky prompts let a delegated attack receive its card after the original timeout", async t => {
  const { emit, lucky, listeners, gm } = setup(t);
  globalThis.canvas = {scene:{id:"scene"}};
  globalThis.foundry = {utils:{randomID:()=>"abcdefghijklmnop"}};
  globalThis.ui = {notifications:{warn:message=>assert.fail(message)}};
  globalThis.ChatMessage = {create:async data=>data};
  registerHudAttacks(() => assert.fail("The player does not roll a delegated attack"));
  const initialHooks = listeners.get("createChatMessage").size;
  const actor = {};
  const selection = { strikeExtra:"", woundExtra:"", calledShot:false, chargingAssault:false,
    drainingAttack:false, blueprintAggressor:false, useHoming:false, wager:0, adaptStrike:0, adaptWound:0,
    strikeCTMod:0, woundCTMod:0, strikeBotch:1, woundBotch:1, dimStacks:0, areaPosition:"map",
    damageCategory:"Standard", calledLocation:"" };
  const attack = requestHudAttack(actor,{id:"attacker"},{
    selection, source:{key:"ref_0"}, selected:{}, blueprintRound:"scene:1", expectedAttackNum:1, chargeReleaseActive:false
  },{areaEnabled:false,chosenShape:"circle",chosenMagnitude:1,targetTokens:[{id:"target"}]},{});
  t.mock.timers.tick(40000);
  lucky("strike","abcdefghijklmnop");
  t.mock.timers.tick(17000);
  lucky("wound","abcdefghijklmnop");
  t.mock.timers.tick(17000);
  const card = {strikeTotal:13,woundTotal:18};
  emit("createChatMessage",{getFlag:(scope,key)=> key === "dbuAttackRequestId" ? "abcdefghijklmnop" : card},gm.id);
  assert.equal(await attack,card);
  assert.equal(listeners.get("createChatMessage").size, initialHooks);
});

test("Lucky only renews the corresponding request once per decision and ordinary expiry still works", async t=>{
  const { lucky, listeners, gm } = setup(t);
  const wait = waitForCombatRoll("attack-1",gm.id);
  t.mock.timers.tick(40000);
  lucky("wrong-attack","attack-2");
  lucky("wrong-owner","attack-1","another-user");
  t.mock.timers.tick(5000);
  assert.equal(await wait.response,null);
  wait.close();

  const next = waitForCombatRoll("attack-2",gm.id);
  t.mock.timers.tick(30000);
  lucky("strike","attack-2");
  t.mock.timers.tick(40000);
  lucky("strike","attack-2"); // repeat delivery cannot reopen or prolong the same decision
  t.mock.timers.tick(5000);
  assert.equal(await next.response,null);
  next.close();
  assert.equal(listeners.get("createChatMessage").size,0);
});

test("a remote Lucky dialog closes when the GM retires the choice", async t=>{
  const { emit, listeners, gm } = setup(t);
  const { registerLuckyRolls } = await import("../module/automation/scripts/core/lucky-roll.js");
  const answers = [];
  const request = {channel:"lucky-choice",target:"player",packet:{id:"strike",title:"Strike",faces:[2]}};
  const message = {id:"prompt",whisper:["player"],getFlag:()=>request};
  let opened = 0;
  let closed = 0;
  globalThis.Dialog = class {
    constructor(config){this.config=config;}
    render(){opened++;}
    async close(){ closed++; this.config.close(); }
  };
  globalThis.ChatMessage = {create:async data=>answers.push(data.flags["DBU-MRR-OLD"].combatRequest)};
  registerLuckyRolls();
  const running = emit("createChatMessage",message,gm.id);
  assert.equal(opened,1);
  emit("deleteChatMessage",message,"other");
  assert.equal(closed,0);
  emit("deleteChatMessage",message,gm.id);
  await Promise.all(running);
  assert.equal(closed,1);
  assert.equal(listeners.get("deleteChatMessage").size,0);
  assert.deepEqual(answers,[{channel:"lucky-answer",target:gm.id,packet:{id:"strike",choice:null}}]);
});
