import test from 'node:test';
import assert from 'node:assert/strict';
import { hudTabsForActor, hudV2Panel, hudV2Tabs } from '../module/automation/scripts/hud-v2-menu.js';

test('the HUD rules tab shares only the current actor’s entries, edits and choices', () => {
  globalThis.CONFIG = { DBU: {
    racialTraitsCatalog: { shinjin: [{
      id: 'divine', name: 'Divine Magic', description: 'Resumo original', rulesVersion: '0.9.3',
      source: 'https://dbu-rpg.com/shinjin/', effects: [{ level: 3, activationType: 'option', keyword: 'Option',
        summary: 'Escolha um domínio.', options: [{ name: 'Peace', summary: 'Domínio escolhido.' }, { name: 'War', summary: 'Opção ausente.' }] }]
    }] },
    talentsCatalog: [{ id: 'alert', name: 'Alert', description: 'Bônus de iniciativa.' },
      { id: 'extra', name: 'Talento que não está na ficha', description: 'Este não aparece.' }]
  } };
  globalThis.foundry = { utils: { deepClone: structuredClone, escapeHTML: value => String(value) } };
  const system = { rulesVersion: '0.9.3', race: 'shinjin', racialTraits: ['divine'], talents: ['alert'],
    racialOptionSelections: { divine: { 3: 'Peace' } } };
  const actor = { name: 'Keiko', system, getFlag: (_, key) => key === 'catalogDescriptions'
    ? { traits: { divine: 'Descrição editada na ficha.' } } : undefined };

  assert.match(hudV2Tabs('rules', 0, hudTabsForActor(system)), /data-hud-tab="rules" aria-expanded="true"/);
  const panel = hudV2Panel({ tab: 'rules', actor });
  assert.match(panel, /Keiko/);
  assert.match(panel, /data-dbu-share-rule="Divine Magic"/);
  assert.match(panel, /data-dbu-share-rule="Alert"/);
  assert.match(panel, /Descrição editada na ficha\./);
  assert.match(panel, /Peace · Domínio escolhido\./);
  assert.match(panel, /data-dbu-share-source="https:\/\/dbu-rpg\.com\/shinjin\//);
  assert.doesNotMatch(panel, /Resumo original|Opção ausente|Talento que não está na ficha|data-dbu-hud-action="hud-run"/);
  assert.match(hudV2Panel({ tab: 'rules', actor: { name: 'Outro', system: {} } }), /Nenhuma entrada na ficha/);
});

test('clicking skip turn from the HUD advances exactly once while a click is pending', async () => {
  const { attachHudListeners } = await import('../module/automation/scripts/combat-hud.js');
  const gm = { id: 'gm', isGM: true, active: true };
  const actor = { id: 'a' };
  const current = { id: 'c', actor };
  let advances = 0, finish;
  globalThis.game = { user: gm, users: [gm], combat: {
    id: 'fight', round: 1, turn: 0, started: true, combatant: current, combatants: [current],
    nextTurn() { advances++; return new Promise(resolve => { finish = resolve; }); }
  } };
  let click;
  const button = { dataset: { dbuHudAction: 'skip-turn' }, isConnected: true,
    addEventListener(event, fn) { click = fn; } };
  attachHudListeners({ querySelectorAll: () => [button], querySelector: () => null }, actor, null);
  const event = { preventDefault() {}, stopPropagation() {} };
  const pending = click(event);
  await click(event);
  assert.equal(advances, 1);
  finish();
  await pending;
  assert.equal(button.disabled, false);
});

test('clicking the weather badge shows the character’s effective weather tier', async t => {
  const { attachHudListeners } = await import('../module/automation/scripts/combat-hud.js');
  const previousDialog = globalThis.Dialog;
  t.after(() => { globalThis.Dialog = previousDialog; });
  const dialogs = [];
  globalThis.Dialog = { wait: async data => { dialogs.push(data); } };
  const actor = { system: { baseTier: 2, _battleRegion: { weather: 'tornado', weatherTier: 3, effectiveTier: 3 } } };
  let click;
  const button = {
    dataset: { dbuHudAction: 'weather-details' },
    isConnected: true,
    addEventListener(_event, handler) { click = handler; }
  };
  attachHudListeners({ querySelectorAll: () => [button], querySelector: () => null }, actor, null);
  const event = { preventDefault() {}, stopPropagation() {} };

  await click(event);
  assert.equal(dialogs[0].title, 'Tornado / Furacão · Tier 3');
  assert.match(dialogs[0].content, /−6 em Normal Speed, Boosted Speed e Defense Value/);
  assert.match(dialogs[0].content, /Haste reduzido à metade/);
  assert.match(dialogs[0].content, /3 quadrados em direção ao epicentro/);
  assert.match(dialogs[0].content, /https:\/\/dbu-rpg\.com\/battle-weather\//);
  actor.system._battleRegion.effectiveTier = 1;
  await click(event);
  assert.match(dialogs[1].content, /reduziu o clima do Tier 3 para o Tier 1/);
  assert.match(dialogs[1].content, /−2 em Normal Speed/);
  assert.doesNotMatch(dialogs[1].content, /Haste|epicentro/);

  actor.system._battleRegion.effectiveTier = 0;
  await click(event);
  assert.match(dialogs[2].content, /O clima não afeta este personagem/);
  assert.doesNotMatch(dialogs[2].content, /<li>/);
  assert.equal(button.disabled, false);
});

test('Clash rápido usa os bônus da ficha e encaminha especialidades à rolagem de perícia', async () => {
  const { rollHudClash } = await import('../module/automation/scripts/hud-clash.js');
  const rolls = [], cards = [], skills = [];
  const actor = { name: 'Keiko', system: {
    status: { might: 7, mightForClashes: 9 }, savingThrows: { morale: { bonus: 6, ct: 8 } },
    skillSpecialties: { crafting: [{ name: 'Weapons' }] }
  }, sheet: { _critExtraFormula: () => '1d6', _onRollSkill: event => skills.push(event) } };
  globalThis.CONFIG = { DBU: { skillsData: [{ id: 'crafting', name: 'Craft' }] } };
  globalThis.foundry = { utils: { escapeHTML: String } };
  const fields = { kind: 'might', bonus: '2', save: 'morale', skill: '0' };
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /Craft: Weapons/);
    return dialog.buttons.roll.callback({ find: selector => ({ val: () => fields[selector.replace('#dbua-clash-', '')] }) });
  } };
  globalThis.Roll = class {
    constructor(formula, data) {
      rolls.push([formula, data?.bonus]);
      this.dice = [{ results: [{ result: 8 }] }];
      this.total = data ? 8 + data.bonus : 3;
    }
    async evaluate() { return this; }
  };
  globalThis.ChatMessage = { create: async data => cards.push(data), getSpeaker: () => ({}) };
  await rollHudClash(actor);
  assert.deepEqual(rolls[0], ['1d10 + @bonus', 11]);
  fields.kind = 'save';
  await rollHudClash(actor);
  assert.deepEqual(rolls.slice(1), [['1d10 + @bonus', 8], ['1d6', undefined]]);
  assert.match(cards[1].flavor, /Clash de Morale.*\n.*Resultado 19/);
  fields.kind = 'skill';
  await rollHudClash(actor);
  assert.deepEqual(skills[0].currentTarget.dataset, { skill: 'crafting', specialty: 'Weapons' });
  assert.equal(skills[0].clashExtra, 2);
});


test('HUD preferences save visible tabs per client and restore the defaults', async t => {
  const { openCombatHudPreferences, registerCombatHudSettings } = await import('../module/automation/scripts/combat-hud.js');
  const settings = new Map();
  const values = new Map();
  const previous = { game: globalThis.game, document: globalThis.document, Dialog: globalThis.Dialog };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.game = {
    settings: {
      settings,
      register(scope, key, config) { settings.set(`${scope}.${key}`, config); },
      get(scope, key) { return values.get(`${scope}.${key}`) ?? settings.get(`${scope}.${key}`)?.default; },
      async set(scope, key, value) { values.set(`${scope}.${key}`, value); }
    }
  };
  const launcher = { classList: { toggle() {} }, hidden: false };
  globalThis.document = {
    body: { classList: { toggle() {} } },
    getElementById: id => id === 'dbu-combat-hud-launcher' ? launcher : null
  };

  registerCombatHudSettings();
  const key = [...settings.keys()].find(key => key.endsWith('.combatHudHiddenTabs'));
  assert.equal(settings.get(key).scope, 'client');
  assert.deepEqual(settings.get(key).default, { special: true });

  const system = { rulesVersion: '0.9.3', adversary: { enabled: true, category: 'standard' } };
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /dbu-hud-pref-tab-standard" type="checkbox" checked/);
    assert.doesNotMatch(dialog.content, /dbu-hud-pref-tab-special" type="checkbox" checked/);
    return dialog.buttons.save.callback({ find: selector => ({
      prop: () => ['#dbu-hud-pref-enabled', '#dbu-hud-pref-tab-special'].includes(selector),
      val: () => undefined
    }) });
  } };
  await openCombatHudPreferences();
  assert.deepEqual(hudTabsForActor(system, values.get(key)).map(tab => tab.id), ['special']);
  assert.deepEqual(hudTabsForActor({ rulesVersion: '0.9.2' }, values.get(key)), []);
  assert.deepEqual(hudTabsForActor(system, { ...values.get(key), special: true }), []);

  globalThis.Dialog.wait = async dialog => {
    assert.match(dialog.content, /dbu-hud-pref-tab-special" type="checkbox" checked/);
    return dialog.buttons.reset.callback();
  };
  await openCombatHudPreferences();
  assert.deepEqual(values.get(key), { special: true });
  assert.deepEqual(hudTabsForActor(system, values.get(key)).map(tab => tab.id),
    ['standard', 'counter', 'instant', 'favorites', 'rules', 'villain']);
});
