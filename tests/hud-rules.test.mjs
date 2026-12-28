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
  assert.match(panel, /class="dbua-rule-choice" data-dbu-share-text><strong>Peace<\/strong> · Domínio escolhido\./);
  assert.match(panel, /class="dbua-rule-effect-label"><strong>Efeito 3<\/strong> <span>\[Option\]<\/span>/);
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
  let button;
  const createButton = () => ({
    dataset: { dbuHudAction: 'skip-turn' }, disabled: false,
    addEventListener(_event, fn) { this.click = fn; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; }
  });
  const root = { querySelectorAll: () => [button], querySelector: () => null };
  button = createButton();
  attachHudListeners(root, actor, null);
  const event = { preventDefault() {}, stopPropagation() {} };
  const pending = button.click(event);
  assert.equal(button['aria-busy'], 'true');
  button = createButton();
  attachHudListeners(root, actor, null);
  await button.click(event);
  assert.equal(button['aria-busy'], 'true');
  assert.equal(advances, 1);
  finish();
  await pending;
  assert.equal(button['aria-busy'], undefined);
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
    disabled: false,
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


test('HUD preferences migrate client settings and save visible tabs per user', async t => {
  const { openCombatHudPreferences, registerCombatHudSettings } = await import('../module/automation/scripts/combat-hud.js');
  const { hudPreference, migrateHudPreferences } = await import('../module/automation/scripts/core/player-preferences.js');
  const settings = new Map();
  const values = new Map();
  const userValues = new Map();
  const store = key => settings.get(key)?.scope === "user" ? userValues.get(game.user.id) : values;
  const previous = { game: globalThis.game, document: globalThis.document, Dialog: globalThis.Dialog };
  t.after(() => Object.assign(globalThis, previous));
  globalThis.game = {
    release: { generation: 14 },
    user: { id: "first" },
    settings: {
      settings,
      register(scope, key, config) { settings.set(`${scope}.${key}`, config); },
      get(scope, key) { const id = `${scope}.${key}`; return store(id)?.get(id) ?? settings.get(id)?.default; },
      async set(scope, key, value) {
        if (!userValues.has(game.user.id)) userValues.set(game.user.id, new Map());
        const id = `${scope}.${key}`;
        store(id).set(id, value);
      }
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
  const prefsKey = [...settings.keys()].find(key => key.endsWith('.combatHudPlayerPreferences'));
  assert.equal(settings.get(prefsKey).scope, 'user');
  const confirmKey = [...settings.keys()].find(key => key.endsWith('.confirmSelectedAttackTargets'));
  assert.equal(settings.get(confirmKey).scope, 'user');
  values.set(key, { special: true, unique: true });
  await migrateHudPreferences();
  assert.deepEqual(store(prefsKey).get(prefsKey).combatHudHiddenTabs, { special: true, unique: true });
  values.delete(key);
  assert.equal(hudPreference('combatHudHiddenTabs').unique, true);
  const hiddenTabs = () => store(prefsKey).get(prefsKey).combatHudHiddenTabs;

  const system = { rulesVersion: '0.9.3', adversary: { enabled: true, category: 'standard' } };
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /dbu-hud-pref-tab-actions" type="checkbox" checked/);
    assert.doesNotMatch(dialog.content, /dbu-hud-pref-tab-special" type="checkbox" checked/);
    return dialog.buttons.save.callback({ find: selector => ({
      prop: () => ['#dbu-hud-pref-enabled', '#dbu-hud-pref-tab-special', '#dbu-hud-pref-special-absorb'].includes(selector),
      val: () => undefined
    }) });
  } };
  await openCombatHudPreferences();
  assert.deepEqual(hudTabsForActor(system, hiddenTabs()).map(tab => tab.id), ['special']);
  const specialFilter = store(prefsKey).get(prefsKey).combatHudHiddenSpecialManeuvers;
  const specialPanel = hudV2Panel({ tab: 'special', actor: { system }, hiddenSpecial: specialFilter });
  assert.match(specialPanel, /data-hud-id="absorb"/);
  assert.doesNotMatch(specialPanel, /data-hud-id="analysis"/);
  game.user.id = 'second';
  assert.notEqual(hudPreference('combatHudHiddenTabs').unique, true);
  game.user.id = 'first';
  assert.deepEqual(hudTabsForActor({ rulesVersion: '0.9.2' }, hiddenTabs()), []);
  assert.deepEqual(hudTabsForActor(system, { ...hiddenTabs(), special: true }), []);

  globalThis.Dialog.wait = async dialog => {
    assert.match(dialog.content, /dbu-hud-pref-tab-special" type="checkbox" checked/);
    return dialog.buttons.reset.callback();
  };
  await openCombatHudPreferences();
  assert.deepEqual(hiddenTabs(), { special: true });
  assert.deepEqual(hudTabsForActor(system, hiddenTabs()).map(tab => tab.id),
    ['actions', 'favorites', 'rules', 'unique', 'resources', 'adventure', 'villain']);
});

test('Adventure lists universal maneuvers and checks individual specialties and effective abilities', () => {
  globalThis.game = {};
  globalThis.foundry = { utils: { escapeHTML: String } };
  globalThis.CONFIG = { DBU: { skillsData: [{ id: 'crafting', name: 'Craft' }, { id: 'science', name: 'Knowledge' }] } };
  const system = { rulesVersion: '0.9.3', skills: { acrobatics: { rank: 1 }, cooking: { rank: 2 } }, skillSpecialties: {
    crafting: [{ name: 'Weapons', rank: 2 }, { name: 'Vehicles', rank: 1 }],
    science: [{ name: 'History', rank: 1 }, { name: 'Science', rank: 1 }]
  } };
  const actor = { uuid: 'Actor.adventurer', system, sheet: {
    _prepareUniqueData(context) { context.characterUniques = [{ abilityKey: 'precognition' }]; }
  } };
  const panel = () => hudV2Panel({ tab: 'adventure', actor });
  const initial = panel();
  assert.match(initial, /Take a Breather.*data-dbu-share-text/s);
  assert.match(initial, /data-dbu-share-rule="Rest"/);
  assert.match(initial, /data-hud-id="cook" aria-label="Abrir Cozinhar"/);
  assert.match(initial, /data-hud-id="craft" aria-label="Abrir Fabricar"/);
  assert.match(initial, /data-hud-id="train" aria-label="Abrir Treinar"/);
  assert.match(initial, /Foresight/);
  assert.match(initial, /Full Repair/);
  assert.doesNotMatch(initial, /Stretch|Tune Up|Recall|Research|Magical Sight|Star Consume/);
  system.skillSpecialties.crafting[1].rank = 2;
  system.skillSpecialties.science[0].rank = 2;
  assert.match(panel(), /Tune Up/);
  assert.match(panel(), /Research/);

  assert.ok(!hudTabsForActor(system, { adventure: true }).some(tab => tab.id === 'adventure'));
  assert.ok(!hudTabsForActor({ rulesVersion: '0.9.2' }).some(tab => tab.id === 'adventure'));
  game.combat = { started: true, combatants: [{ actor: { uuid: 'Actor.other' } }] };
  assert.match(panel(), /Take a Breather/);
  game.combat.combatants.push({ actor });
  assert.match(panel(), /fora de combate/);
  assert.doesNotMatch(panel(), /Take a Breather|adventure-use/);
});

test('Adventure shows Craft through Magical Materialization and actions granted by a possessed Awakening', () => {
  const actor = { system: { rulesVersion: '0.9.3', uniqueAbilities: [{ abilityKey: 'magical_materialization' }],
    transformations: [{ catalogKey: 'r093_big_gete_star_integration_big_gete_star_integration' }] } };
  const panel = hudV2Panel({ tab: 'adventure', actor });
  assert.match(panel, /data-hud-id="craft"/);
  assert.match(panel, /Star Consume/);
  assert.match(panel, /Replicate Self/);
  assert.match(panel, /Robot Factory/);
  assert.doesNotMatch(panel, /data-hud-id="cook"|Full Repair/);
});

test('Adventure equipment grants respect the catalog and equipped slots', () => {
  const scouter = { id: 'scanner', name: 'Scouter', system: { equipmentType: 'accessory' } };
  const actor = { system: { rulesVersion: '0.9.3' }, items: { contents: [scouter,
    { name: 'Radar', system: { equipmentType: 'basicItem', basicItemKey: 'dragon_radar' } },
    { name: 'Rice Cooker', system: { equipmentType: 'basicItem', basicItemKey: 'rice_cooker' } }
  ] } };
  const panel = () => hudV2Panel({ tab: 'adventure', actor });
  assert.match(panel(), /data-hud-rule="adventure:item-search"/);
  assert.match(panel(), /data-hud-rule="adventure:cook-rice"/);
  assert.doesNotMatch(panel(), /data-hud-rule="adventure:scan"/);
  actor.system.wornApparelSlots = { accessory1: scouter.id };
  assert.match(panel(), /Scouter equipado/);
});

test('an Adventure HUD click opens the sheet dialog and rechecks prerequisites', async () => {
  const { attachHudListeners } = await import('../module/automation/scripts/combat-hud.js');
  globalThis.game = { user: { isGM: false } };
  globalThis.foundry = { utils: { escapeHTML: String } };
  const warnings = [], titles = [];
  globalThis.ui = { notifications: { warn: message => warnings.push(message), error: message => assert.fail(message) } };
  globalThis.Dialog = class {
    constructor(data) { this.data = data; }
    render() { titles.push(this.data.title); this.data.close(); }
  };
  const actor = { isOwner: true, system: { rulesVersion: '0.9.3', skills: { cooking: { rank: 2 } } } };
  actor.sheet = { actor, isEditable: true };
  const button = { dataset: { dbuHudAction: 'adventure-use', hudId: 'cook' }, addEventListener(_, listener) { this.click = listener; } };
  const root = { querySelectorAll: selector => selector === '[data-dbu-hud-action]' ? [button] : [], querySelector: () => null };
  attachHudListeners(root, actor);
  const event = { preventDefault() {}, stopPropagation() {} };
  await button.click(event);
  actor.system.skills.cooking.rank = 1;
  await button.click(event);
  assert.deepEqual(titles, ['Cozinhar']);
  assert.equal(warnings.length, 1);
});

test('the new Unique Abilities tab shows the actor’s abilities and shares their details', () => {
  globalThis.CONFIG = { DBU: { uniqueAbilitiesCatalog: {
    ability: { name: 'Telekinesis', effect: 'Move a target.', kpCost: '6(T)' },
    unused: { name: 'Unused ability', effect: 'Never shown' }
  } } };
  const actor = { name: 'Player', system: { uniqueAbilities: [{ abilityKey: 'ability' }] } };
  const panel = hudV2Panel({ tab: 'unique', actor });
  assert.match(panel, /Habilidades Únicas/);
  assert.match(panel, /data-dbu-share-rule="Telekinesis"/);
  assert.match(panel, /6\(T\) · Move a target/);
  assert.doesNotMatch(panel, /Unused ability/);
  assert.ok(!hudTabsForActor(actor.system, { unique: true }).some(tab => tab.id === 'unique'));
});

test('HUD manual Ki payment validates the amount, the actor and available Capacity', async () => {
  const { payHudKi } = await import('../module/automation/scripts/combat-hud.js');
  const updates = [];
  globalThis.game = { user: { isGM: false } };
  globalThis.ui = { notifications: { info() {}, warn() {} } };
  const actor = { isOwner: true, system: { kiPool: { value: 20 }, status: { maxCapacity: 9, capacitySpent: 2 } },
    update: async data => updates.push(data) };
  assert.equal(await payHudKi(actor, 3.5), false);
  assert.equal(await payHudKi(actor, 8), false);
  assert.equal(await payHudKi({ ...actor, isOwner: false }, 3), false);
  assert.equal(await payHudKi(actor, 3), true);
  assert.deepEqual(updates, [{ 'system.kiPool.value': 17, 'system.status.capacitySpent': 5 }]);
});

test('the resources panel opens the native Saiyan allocation only for Born for Battle', async () => {
  const { CATALOGS_093 } = await import('../module/rules/catalogs-v093.mjs');
  const { hudRacialResources } = await import('../module/automation/scripts/hud-racial-resources.js');
  const trait = CATALOGS_093.racialTraits.saiyan.find(entry => entry.name === 'Born for Battle');
  const actor = { system: { race: 'saiyan', rulesVersion: '0.9.3', racialTraits: [] },
    sheet: { _battleBornGrantStack: source => source } };
  assert.equal(hudRacialResources(actor).some(row => row.id === 'battle-born'), false);
  actor.system.racialTraits.push(trait.id);
  const [resource] = hudRacialResources(actor);
  assert.equal(resource.id, 'battle-born');
  const [row] = resource.controls;
  assert.equal(row.enabled, true);
  assert.equal(row.run(), 'HUD');
  actor.system.battleBorn = { strike: 2, dodge: 2, wound: 2 };
  const panel = hudV2Panel({ tab: 'resources', actor });
  assert.match(panel, /<details[^>]*data-hud-rule="resource:battle-born"/);
  assert.match(panel, /Strike 2\/2/);
  assert.match(panel, /Dodge 2\/2/);
  assert.match(panel, /data-hud-id="battle-born"\s+disabled/);
  assert.match(panel, /https:\/\/dbu-rpg\.com\/saiyans\//);
  assert.doesNotMatch(panel, /Demonic Pressure|Chaos Die/);
});

test('the Actions tab combines categories and supports type filtering and accentless searches', () => {
  const render = options => hudV2Panel({ tab: 'actions', ...options });
  for (const [type, id] of [['Padrão','attack'], ['Counter','defend'], ['Instant','holdingBack']]) {
    assert.match(render({ type }), new RegExp('data-hud-id="' + id + '"'));
    assert.match(render({ query: type.normalize('NFD').replace(/\p{M}/gu, '') }), new RegExp('data-hud-id="' + id + '"'));
  }
  assert.doesNotMatch(render({ type: 'Counter' }), /data-hud-id="attack"/);
  assert.doesNotMatch(render({ type: 'Instant' }), /data-hud-id="surge"/);
  assert.match(hudV2Tabs('actions', 2), /AÇÕES<\/span><b>2<\/b>/);
  assert.match(hudV2Tabs('unique'), /HABILIDADES<br>ÚNICAS/);
  const blocked = render({ selected: 'defend', detailOpen: true,
    unavailableReason: entry => entry.id === 'defend' ? 'Nenhuma defesa pendente.' : '' });
  assert.match(blocked, /data-hud-detail="true"/);
  assert.match(blocked, /data-dbu-hud-action="hud-back"/);
  assert.match(blocked, /Nenhuma defesa pendente\./);
  assert.match(blocked, /data-hud-id="defend"\s+disabled aria-describedby="dbua-hud-action-issue"/);
  assert.match(render({ selected: 'energy' }), /<dt>Ki<\/dt><dd>2\(bT\) Ki<\/dd>/);
  assert.equal(hudTabsForActor({}, {standard:true, counter:true, instant:true}).some(tab => tab.id === 'actions'), false);
});

test('only the GM sees the direct link to the GM panel', () => {
  globalThis.game = { user: { isGM: false } };
  const tabs = () => hudTabsForActor({ rulesVersion: '0.9.3' });
  assert.doesNotMatch(hudV2Tabs(null, 0, tabs()), /gm-panel/);
  game.user.isGM = true;
  assert.match(hudV2Tabs(null, 0, tabs()), /data-hud-tab="gm-panel" aria-haspopup="dialog"/);
});

test('the HUD condition button applies an inactive sheet condition to its own actor', async () => {
  const { attachHudListeners } = await import('../module/automation/scripts/combat-hud.js');
  const applied = [];
  globalThis.game = { user: { isGM: false } };
  globalThis.Dialog = { wait: async dialog => {
    assert.match(dialog.content, /<option value="shaken">Shaken<\/option>/);
    assert.doesNotMatch(dialog.content, /Slowed/);
    return dialog.buttons.apply.callback({ find: () => ({ val: () => 'shaken' }) });
  } };
  const actor = { name: 'Keiko', system: {}, isOwner: true, sheet: {
    _getCombatConditions: () => [{ id: 'shaken', name: 'Shaken' }, { id: 'slowed', name: 'Slowed', active: true }],
    _addSelfConditions: ids => applied.push(ids)
  } };
  const button = { dataset: { dbuHudAction: 'add-condition' },
    addEventListener(_, listener) { this.click = listener; } };
  const root = { querySelectorAll: selector => selector === '[data-dbu-hud-action]' ? [button] : [], querySelector: () => null };
  attachHudListeners(root, actor);
  const event = { preventDefault() {}, stopPropagation() {} };
  await button.click(event);
  actor.isOwner = false;
  await button.click(event);
  assert.deepEqual(applied, [['shaken']]);
});

test('legacy maneuver favorites merge once and can be removed from the HUD', async () => {
  const { favoriteIdForManeuver, hudFavorites, toggleHudFavorite } = await import('../module/automation/scripts/hud-favorites.js');
  let preferences = { combatHudV2Favorites: { 'Actor.one': ['special:absorb', 'energy'] } };
  globalThis.game = { settings: {
    get: () => preferences,
    set: async (_, __, value) => { preferences = value; }
  } };
  const actor = { id: 'one' };
  const legacy = ['energyCharge', 'command'];
  const command = favoriteIdForManeuver('command');
  assert.deepEqual(hudFavorites(actor, null, legacy), ['special:absorb', 'energy', command]);
  const panel = hudV2Panel({ tab: 'favorites', actor, favorites: [command], resolveFavorite: id => ({
    id, label: 'Command', tab: 'standard', mode: 'integrada', cost: '1 Action'
  }) });
  assert.match(panel, /data-dbu-hud-action="hud-run" data-hud-id="maneuver:command"/);
  await toggleHudFavorite(actor, null, command, legacy);
  assert.deepEqual(hudFavorites(actor, null, legacy), ['special:absorb', 'energy']);
});

test('Lucky replaces one d10 before resolution and shares its use between rolls', async () => {
  const { luckyRoll } = await import('../module/automation/scripts/core/lucky-roll.js');
  const { promptHoldingBack } = await import('../module/rules/holding-back-v093.mjs');
  globalThis.game = {user:{id:'p',isGM:false},combat:null};
  const system = {rulesVersion:'0.9.3',baseTier:3,talents:['r093_lucky','slow_starter'],rules093State:{},
    combatTabState:{currentRound:1},tracking:{holdingBackStacks:0}};
  const actor = {system,isOwner:true,async update(fields) {
    for (const [path,value] of Object.entries(fields)) {
      const keys=path.split('.'), name=keys.pop();
      keys.reduce((parent,key)=>parent[key],this)[name]=value;
    }
  }};
  let choice = 0, prompts = 0;
  globalThis.Dialog = {wait: async () => { prompts++; return choice; }};
  globalThis.Roll = class { async evaluate(){return {total:7};} };
  const makeRoll = (faces, values) => ({
    dice:[{faces,results:values.map(result=>({result,active:true}))}],
    _evaluateTotal(){return this.dice[0].results.reduce((n,r)=>n+r.result, 2);}
  });
  const first = await luckyRoll(actor,makeRoll(10,[3,8]),'Strike');
  assert.deepEqual(first.dice[0].results.map(r=>r.result),[7,8]);
  assert.equal(first._total,17);
  await luckyRoll(actor,makeRoll(10,[2]),'Stress Test');
  system.combatTabState.currentRound++;
  await luckyRoll(actor,makeRoll(6,[2]),'Chaos Die');
  assert.equal(prompts,1);
  await luckyRoll(actor,makeRoll(10,[2]),'Stress Test');
  assert.equal(prompts,2);
  choice=2;
  await promptHoldingBack(actor);
  assert.equal(system.tracking.holdingBackStacks,2);
});

test('Holding Back reactions use actual stack transitions, Patience caps and Form restrictions', async () => {
  const {holdingForms, holdingEntryIssue, holdingFormEntryUpdates, holdingRoundUpdates,
    holdingTransition, holdingTurnUpdates, effectiveHoldingCount} = await import('../module/rules/holding-back-effects-v093.mjs');
  const sys = {rulesVersion:'0.9.3',baseTier:2,tier:1,talents:['slow_starter','r093_reserved_combatant','r093_warm_up'],
    tracking:{holdingBackStacks:2,patienceStacks:9},kiPool:{value:5,max:60},
    transformations:[{id:1,active:true,catalogKey:holdingForms.restrained}],
    rules093State:{holdingEffects:{warmTurns:2}}};
  assert.equal(effectiveHoldingCount(sys),0);
  assert.equal(holdingTurnUpdates(sys,'end')['system.rules093State.holdingEffects.warmTurns'],1);
  assert.equal(holdingRoundUpdates(sys,'c:1')['system.tracking.patienceStacks'],10);
  assert.equal(holdingTurnUpdates(sys,'start')['system.kiPool.value'],13);
  assert.match(holdingEntryIssue(sys,{catalogKey:holdingForms.relaxed}),/zero stacks/);
  assert.match(holdingEntryIssue(sys,{catalogKey:holdingForms.suppressed,gradeOrStacks:'3/5'}),/Grade/);
  assert.equal(holdingTransition(sys,1,sys.transformations,true)['system.kiPool.value'],undefined);
  const lost = holdingTransition(sys,0);
  assert.equal(lost['system.transformations'][0].active,false);
  assert.equal(lost['system.kiPool.value'],41);
  assert.equal(lost['system.rules093State.holdingEffects.legendPending'],true);
  assert.equal(lost['system.rules093State.holdingEffects.restrainedPending'],true);
  assert.equal(holdingFormEntryUpdates(sys,[{id:2,active:true,catalogKey:holdingForms.allOut}])['system.tracking.holdingBackStacks'],0);
  sys.talents.push('conserving_strength');
  assert.equal(holdingRoundUpdates(sys,'c:2')['system.tracking.patienceStacks'],10);
  assert.equal(holdingTransition(sys,0)['system.rules093State.holdingEffects.patiencePending'],true);
});

test('Warm Up suppresses stack effects and Revealed also suspends possession checks', async () => {
  const {effectiveHoldingCount, holdingCount, holdingCountForRules, holdingEntryIssue, holdingForms,
    holdingRoundUpdates, holdingTurnUpdates} = await import('../module/rules/holding-back-effects-v093.mjs');
  const {larvaModifier093} = await import('../module/rules/bio-android-v093.mjs');
  const larva = {catalogKey:holdingForms.larva,active:true};
  const holdingEffects = {};
  const system = {rulesVersion:'0.9.3', baseTier:2, tracking:{holdingBackStacks:2,patienceStacks:1},
    talents:['r093_reserved_combatant'], transformations:[larva],
    rules093State:{holdingEffects}};
  assert.equal(larvaModifier093(system, larva, 'fo'), -2);
  holdingEffects.warmTurns = 1;
  assert.equal(effectiveHoldingCount(system), 0);
  assert.equal(larvaModifier093(system, larva, 'fo'), 0);
  assert.equal(holdingCountForRules(system), 2);
  assert.match(holdingEntryIssue(system, {catalogKey:holdingForms.relaxed}), /zero stacks/);
  assert.equal(holdingRoundUpdates(system,'fight:2')['system.tracking.patienceStacks'], 2);
  holdingEffects.revealedIgnore = true;
  assert.equal(holdingCountForRules(system), 0);
  assert.equal(holdingEntryIssue(system, {catalogKey:holdingForms.relaxed}), '');
  assert.deepEqual(holdingRoundUpdates(system,'fight:2'), {});
  assert.equal(holdingTurnUpdates(system,'start')['system.rules093State.holdingEffects.revealedIgnore'], false);
  assert.equal(holdingCount(system), 2);
  assert.equal(system.tracking.holdingBackStacks, 2);
});
