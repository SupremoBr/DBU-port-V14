import test from 'node:test';
import assert from 'node:assert/strict';
import {
  StandardActions, getManeuverAction, listManeuverActions, registerManeuverAction,
  resolveManeuverAction, runManeuverAction
} from '../module/automation/scripts/standard-actions.js';
import { bindManeuverChat } from '../module/automation/scripts/standard-actions/chat.js';
import { standardSocketHandler } from '../module/automation/scripts/standard-actions/socket-handler.js';
import { state } from '../module/automation/scripts/standard-actions/state.js';

test('the HUD and named exports share one maneuver registry and dispatcher', () => {
  assert.equal(StandardActions.run, runManeuverAction);
  assert.equal(StandardActions.registerManeuverAction, registerManeuverAction);
  assert.equal(StandardActions.getManeuverAction, getManeuverAction);
  for (const type of ['standard', 'instant', 'counter']) {
    const actions = listManeuverActions(type);
    assert.ok(actions.length);
    for (const action of actions) {
      assert.equal(typeof action.run, 'function', action.key);
      assert.equal(StandardActions.getManeuverAction(action.key).run, action.run);
      assert.equal(resolveManeuverAction(action.key).effectiveType, type);
    }
  }
});

test('only the active primary GM can resolve a pending standard request, once', async t => {
  const gm = { id: 'gm', active: true, isGM: true };
  const other = { ...gm, id: 'second' };
  globalThis.game = { user: { id: 'player' }, users: { contents: [other, gm] } };
  const replies = [];
  state.pendingRequests.set('pending', { resolve: reply => replies.push(reply) });
  t.after(() => { state.pendingRequests.delete('pending'); delete globalThis.game; });
  const response = { type: 'dbuaStandardResponse', requesterId: 'player', requestId: 'pending', ok: true };
  await standardSocketHandler(response, other);
  await standardSocketHandler(response, game.user);
  assert.equal(replies.length, 0);
  await standardSocketHandler(response, gm);
  await standardSocketHandler(response, gm);
  assert.equal(replies.length, 1);
  assert.equal(replies[0].ok, true);
  assert.equal(state.pendingRequests.has('pending'), false);
});

test('chat handles both Grapple responses on a token actor and hides movement from non-owners', async t => {
  const warnings = [];
  globalThis.HTMLElement = class {};
  globalThis.ui = { notifications: { warn: text => warnings.push(text), error: assert.fail } };
  globalThis.game = { user: { isGM: false }, actors: { contents: [] } };
  const actor = { isOwner: true, flags: { 'DBU-MRR-OLD': { standardManeuverState: {
    pendingActions: { escape: { type: 'grappleEscape', status: 'resolved' }, clash: { type: 'grappleClash', status: 'resolved' } }
  } } } };
  globalThis.canvas = { tokens: { placeables: [{ actor }], get: () => ({ actor: { isOwner: false } }) } };
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  t.after(() => {
    for (const name of ['HTMLElement', 'ui', 'game', 'canvas', 'foundry']) delete globalThis[name];
  });

  const button = dataset => ({ dataset, addEventListener(type, fn) { this[type] = fn; } });
  const escape = button({ dbuaGrappleEscape: 'escape' });
  const clash = button({ dbuaGrappleClash: 'clash' });
  const move = { dataset: { tokenId: 'other' }, remove() { this.removed = true; } };
  const root = new HTMLElement();
  root.querySelectorAll = selector => ({
    '[data-dbua-grapple-escape]': [escape], '[data-dbua-grapple-clash]': [clash],
    '[data-dbu-finish-move]': [move]
  })[selector] || [];
  bindManeuverChat(null, [root]);
  assert.ok(move.removed);
  for (const action of [escape, clash]) {
    await action.click({ preventDefault() {} });
    assert.equal(action.disabled, false);
  }
  assert.match(warnings[0], /tentativa de escape não está mais pendente/);
  assert.match(warnings[1], /Grapple Check não está mais pendente/);
});
