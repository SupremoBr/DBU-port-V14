import test from 'node:test';
import assert from 'node:assert/strict';
import { hudTabsForActor, hudV2Panel, hudV2Tabs, hudV2Action } from '../module/automation/scripts/hud-v2-menu.js';

test('current adversaries get nine read-only maneuver cards in the combat HUD', () => {
  const standard = { rulesVersion: '0.9.3', adversary: { enabled: true, category: 'standard' } };
  assert.match(hudV2Tabs('villain', 0, hudTabsForActor(standard)), /data-hud-tab="villain" aria-expanded="true"/);
  assert.doesNotMatch(hudV2Tabs(null, 0, hudTabsForActor({ ...standard, adversary: { enabled: false } })), /data-hud-tab="villain"/);
  assert.doesNotMatch(hudV2Tabs(null, 0, hudTabsForActor({ ...standard, adversary: { enabled: true, category: 'mook' } })), /data-hud-tab="villain"/);
  assert.equal(hudV2Panel({ tab: 'villain' }), '');
  globalThis.foundry = { utils: { escapeHTML: String } };
  const render = hudV2Panel({ tab: 'villain', selected: 'act-again', showVillain: true });
  assert.equal((render.match(/data-dbu-hud-action="hud-select"/g) || []).length, 9);
  assert.match(render, /data-dbu-share-scope/);
  assert.match(render, /data-dbu-share-rule="Act Again"/);
  assert.match(render, /<span data-dbu-share-text hidden>Out-of-Sequence · 1\/rodada/);
  assert.match(render, /<p data-dbu-share-text>Quando outro personagem termina o turno/);
  assert.match(render, /data-dbu-share-source href="https:\/\/dbu-rpg\.com\/adversaries\/"/);
  assert.doesNotMatch(render, /data-dbu-hud-action="hud-run"/);
  assert.equal(hudV2Action('act-again'), null);
});


test('special maneuvers offer all 32 official entries as chat references', () => {
  const actor = { system: { rulesVersion: '0.9.3' } };
  assert.doesNotMatch(hudV2Tabs(null, 0, hudTabsForActor(actor.system)), /data-hud-tab="special"/);
  assert.match(hudV2Tabs('special', 0, hudTabsForActor(actor.system, { special: false })), /data-hud-tab="special" aria-expanded="true"/);
  assert.doesNotMatch(hudV2Tabs(null, 0, hudTabsForActor({ rulesVersion: '0.9.2' }, { special: false })), /data-hud-tab="special"/);
  assert.equal(hudV2Panel({ tab: 'special' }), '');

  globalThis.foundry = { utils: { escapeHTML: String } };
  const render = hudV2Panel({ tab: 'special', actor, selected: 'internal-attack' });
  assert.equal((render.match(/data-dbu-hud-action="hud-select"/g) || []).length, 32);
  assert.match(render, /data-hud-id="internal-attack" aria-pressed="true"/);
  assert.match(render, /data-dbu-share-rule="Internal Attack"/);
  assert.match(render, /<span data-dbu-share-text hidden>Standard · 2 ações · 6\(T\) KP · 1\/rodada/);
  assert.match(render, /<dt>Ações<\/dt><dd>2 ações<\/dd>/);
  assert.match(render, /<dt>Ki<\/dt><dd>6\(T\) KP<\/dd>/);
  assert.match(render, /<dt>Limite<\/dt><dd>1\/rodada<\/dd>/);
  assert.match(render, /<p data-dbu-share-text>Contra um oponente em alcance corpo a corpo/);
  assert.match(render, /data-dbu-share-source href="https:\/\/dbu-rpg\.com\/special-maneuvers\/"/);
  assert.doesNotMatch(render, /data-dbu-hud-action="hud-run"/);
  assert.equal(hudV2Action('internal-attack'), null);
  const filtered = hudV2Panel({ tab: 'special', actor, query: 'absorç', type: 'Out-of-Sequence' });
  assert.doesNotMatch(filtered, /data-hud-id="analysis"/);
  const pinned = hudV2Panel({ tab: 'favorites', actor, favorites: ['special:absorb'] });
  assert.match(pinned, /Enviar ao chat/);
  assert.doesNotMatch(pinned, /data-dbu-hud-action="hud-run"/);
  assert.match(hudV2Panel({ tab: 'special', actor, selected: 'unify' }), /data-dbu-share-rule="Unify"/);
});
