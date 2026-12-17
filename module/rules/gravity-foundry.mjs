import { gravityRanges, gravityScope as scope, gravitySource, rank } from './gravity-v093.mjs';
import { planetGravity } from './planet-gravity.mjs';

export function configureGravity(app, html) {
  if (!game.user?.isGM) return;
  const scene = app.document ?? app.object;
  const root = html?.[0] ?? html;
  const form = app.form ?? (root?.matches?.('form') ? root : root?.querySelector?.('form'));
  if (!form || scene?.documentName !== 'Scene' || form.querySelector('[data-dbu-gravity]')) return;
  const config = scene.getFlag(scope, 'gravity') || {};
  const field = document.createElement('fieldset');
  field.dataset.dbuGravity = '';
  const prefix = 'flags.' + scope + '.gravity.';
  field.innerHTML = `<legend>DBU · Gravidade</legend>
    <div class="form-group"><label>Planeta</label><div class="form-fields"><select name="${prefix}planetId" aria-label="Planeta"></select></div></div>
    <div class="form-group"><label>Intensidade (GI)</label><div class="form-fields"><select name="${prefix}manual" data-dtype="Number" aria-label="Gravidade manual"></select></div></div>
    <input type="hidden" name="${prefix}cached" data-dtype="Number">
    <p class="hint"><strong></strong> · A aclimatação de cada personagem reduz a intensidade.
    <a href="${gravitySource}" target="_blank" rel="noopener">Regra oficial</a></p>`;
  const [planet, manual] = field.querySelectorAll('select');
  const cached = field.querySelector('input');
  planet.add(new Option('Manual', ''));
  for (const actor of game.actors.filter(a => a.type === 'planet').sort((a,b) => a.name.localeCompare(b.name))) {
    planet.add(new Option(actor.name + ' · GI ' + planetGravity(actor.system), actor.id));
  }
  if (config.planetId && !game.actors.get(config.planetId)) planet.add(new Option('Planeta indisponível · último GI', config.planetId));
  planet.value = config.planetId || '';
  gravityRanges.forEach((range, i) => manual.add(new Option(i + ' · ' + range, String(i))));
  manual.value = String(rank(config.manual));
  function preview() {
    const linked = game.actors.get(planet.value);
    const gi = linked ? planetGravity(linked.system) : rank(planet.value ? config.cached : manual.value);
    cached.value = String(gi);
    manual.closest('.form-group').style.display = planet.value ? 'none' : '';
    field.querySelector('strong').textContent = 'GI ' + gi + ' (' + gravityRanges[gi] + ')';
  }
  field.addEventListener('change', preview);
  preview();
  const tab = form.querySelector('.tab[data-tab="basics"], .tab[data-tab="basic"], .tab[data-tab="details"]') ?? form.querySelector('.tab');
  if (tab) tab.append(field);
  else form.insertBefore(field, form.querySelector(':scope > footer'));
}

export function registerGravity(refresh) {
  Hooks.on('renderSceneConfig', configureGravity);
  Hooks.on('updateScene', (scene, changes) => {
    if (changes.flags?.[scope] || Object.keys(changes).some(k => k.startsWith('flags.' + scope + '.gravity'))) refresh(scene);
  });
  async function syncPlanet(actor, deleted) {
    if (actor.type !== 'planet') return;
    for (const scene of game.scenes) {
      const config = scene.getFlag(scope, 'gravity');
      if (config?.planetId !== actor.id) continue;
      refresh(scene);
      if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) continue;
      const cached = deleted ? rank(config.cached) : planetGravity(actor.system);
      if (deleted) await scene.setFlag(scope, 'gravity', { planetId: '', manual: cached, cached });
      else if (cached !== config.cached) await scene.setFlag(scope, 'gravity.cached', cached);
    }
  }
  Hooks.on('updateActor', actor => syncPlanet(actor, false));
  Hooks.on('deleteActor', actor => syncPlanet(actor, true));
}
