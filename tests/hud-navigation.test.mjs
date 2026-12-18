import test from 'node:test';
import assert from 'node:assert/strict';
import { attachHudListeners } from '../module/automation/scripts/combat-hud.js';
import { selectHudTab, showHudDetail } from '../module/automation/scripts/hud/navigation.js';
import { attachHudDrag } from '../module/automation/scripts/hud/placement.js';
import { state } from '../module/automation/scripts/hud/state.js';

function setup(t, preferences = {}) {
  const saved = { ...state };
  const writes = [];
  globalThis.game = {
    user: { id: 'player', isGM: false },
    settings: {
      get: (_, key) => key === 'combatHudPlayerPreferences' ? preferences : undefined,
      set: async (_, key, data) => writes.push({ key, data })
    }
  };
  t.after(() => {
    Object.assign(state, saved);
    delete globalThis.game;
  });
  return writes;
}

test('the HUD ignores hidden and GM-only tabs and clears the previous selection on a valid switch', t => {
  setup(t, { combatHudHiddenTabs: { unique: true } });
  const actor = { system: { rulesVersion: '0.9.3' } };
  Object.assign(state, { hudTab: 'actions', hudSelected: 'attack', hudDetail: true, query: 'ataque', type: 'standard' });
  let renders = 0;
  const choose = hudTab => selectHudTab({ dataset: { dbuHudAction: 'hud-tab', hudTab } }, actor, () => renders++);
  choose('unique');
  choose('gm-panel');
  assert.equal(renders, 0);
  assert.equal(state.hudSelected, 'attack');
  choose('resources');
  assert.equal(state.hudTab, 'resources');
  assert.equal(state.hudSelected, null);
  assert.equal(state.hudDetail, false);
  assert.equal(state.query, '');
  assert.equal(state.type, '');
  choose('resources');
  assert.equal(state.hudTab, null);
  assert.equal(renders, 2);
});

test('keyboard shortcuts bind once and Escape backs out of details before closing a tab', async t => {
  setup(t);
  const keys = [];
  const clicks = [];
  const focus = [];
  const root = {
    addEventListener(name, callback) { if (name === 'keydown') keys.push(callback); },
    querySelectorAll(selector) {
      return selector === '[data-hud-tab]' ? [{ click: () => clicks.push('tab') }] : [];
    },
    querySelector(selector) {
      if (!selector.startsWith("[data-dbu-hud-action")) return null;
      const id = selector.includes('hud-back') ? 'back' : selector.includes('hud-tab-close') ? 'close' : 'list';
      return { click: () => clicks.push(id), getClientRects: () => [{}], focus: () => focus.push(id) };
    }
  };
  const actor = { system: {} };
  attachHudListeners(root, actor, null);
  attachHudListeners(root, actor, null);
  assert.equal(keys.length, 1);
  const press = (key, typing = false) => keys[0]({ key, target: { matches: () => typing }, preventDefault() {}, stopPropagation() {} });
  press('1', true);
  press('1');
  state.hudTab = 'actions';
  await showHudDetail({ dataset: { dbuHudAction: 'hud-select', hudId: 'attack' } }, async () => root);
  press('Escape');
  await showHudDetail({ dataset: { dbuHudAction: 'hud-back' } }, async () => root);
  press('Escape');
  assert.deepEqual(focus, ['back', 'list']);
  assert.deepEqual(clicks, ['tab', 'back', 'close']);
});

test('dragging allies saves offsets from the nearest corner and preserves vitals preferences', async t => {
  const writes = setup(t, { combatHudVitalsX: 42 });
  globalThis.window = { innerWidth: 1000, innerHeight: 800 };
  t.after(() => { delete globalThis.window; });
  const handlers = new Map();
  const handle = {
    addEventListener: (type, fn) => handlers.set(type, fn),
    removeEventListener: type => handlers.delete(type)
  };
  const rect = { left: 20, top: 20, width: 120, height: 100 };
  const panel = {
    querySelector: () => handle, getBoundingClientRect: () => rect,
    classList: { add() {}, remove() {} }, style: { setProperty() {} }, setAttribute() {}
  };
  let renders = 0;
  attachHudDrag({ querySelector: () => panel }, '.dbu-hud-allies-panel', 'combatHudAllies', () => renders++);
  handlers.get('pointerdown')({ pointerId: 1, button: 0, preventDefault() {}, stopPropagation() {} });
  Object.assign(rect, { left: 850, top: 675, right: 970, bottom: 775 });
  await handlers.get('pointerup')({ pointerId: 2 });
  assert.equal(writes.length, 0);
  await handlers.get('pointerup')({ pointerId: 1 });
  assert.equal(renders, 1);
  assert.deepEqual(writes, [{
    key: 'combatHudPlayerPreferences',
    data: { combatHudVitalsX: 42, combatHudAlliesAnchor: 'bottom-right', combatHudAlliesX: 30, combatHudAlliesY: 25 }
  }]);
});
