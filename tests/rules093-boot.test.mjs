import test from 'node:test';
import assert from 'node:assert/strict';

test('the real system init installs the current catalogs, schema, sheet adapter and migration before ready',async t=>{
  const hooks=new Map(), events=[], callbacks=new Map();
  globalThis.Hooks={once(name,fn){hooks.set(name,fn);return name;},on(name,fn){events.push(name);callbacks.set(name,fn);return name;}};
  globalThis.Actor=class { async _preCreate() {} async _preUpdate() {} }; globalThis.Item=class{}; globalThis.Combat=class{};
  globalThis.ActorSheet=class{ activateListeners() {} }; globalThis.ItemSheet=class{};
  let selectedAbility;
  globalThis.Dialog=class{ static async prompt() { return selectedAbility; } };
  const actorSheets = [];
  globalThis.Actors={unregisterSheet(){},registerSheet(_, sheet, options){actorSheets.push({ sheet, options });}};
  globalThis.Items={unregisterSheet(){},registerSheet(){}};
  globalThis.Handlebars={registerHelper(){}};
  class TestField { constructor(definition) { this.definition = definition; } }
  globalThis.foundry={abstract:{TypeDataModel:class{}},data:{fields:new Proxy({},{get:()=>TestField})},utils:{deepClone:structuredClone},applications:{handlebars:{loadTemplates:async paths=>{events.push(['templates',paths.length]);}}}};
  globalThis.CONFIG={Actor:{},Item:{},Combat:{}};
  const settings=new Map();
  globalThis.game={release:{generation:13},settings:{settings,register(ns,key,definition){settings.set(ns+'.'+key,definition);},get(ns,key){return settings.get(ns+'.'+key)?.default;}},user:{isGM:true}};
  await import('../dbu-old.mjs');
  await hooks.get('init')();
  assert.equal(CONFIG.DBU.rulesVersion,'0.9.3');
  assert.deepEqual(CONFIG.DBU.weaponQualities.durable.slots, [1, 2]);
  assert.deepEqual(CONFIG.DBU.apparelQualities.jacket.slots, [1, 2, 3]);
  assert.equal(Object.values(CONFIG.DBU.weaponQualities).filter(q => q.rule).length, 34);
  assert.equal(Object.values(CONFIG.DBU.apparelQualities).filter(q => q.rule).length, 32);
  assert.deepEqual(CONFIG.DBU.apparelQualities.segmented_weights.slots, [1, 2]);
  assert.equal(CONFIG.DBU.apparelQualities.segmented_weights.rule.name, 'Segmented Weight');
  assert.ok(CONFIG.DBU.apparelQualities.unbreakable.effect);
  assert.ok(CONFIG.DBU.weaponQualities.unbreakable.effect);
  assert.equal(CONFIG.DBU.talentsCatalog.length,275);
  const { talentCategories, talentsCatalog } = CONFIG.DBU;
  assert.equal(Object.keys(talentCategories).length, 33);
  assert.deepEqual(
    Object.values(talentCategories).flat().sort(),
    talentsCatalog.map(talent => talent.id).sort(),
  );
  for (const [name, category] of [
    ['Artful Strike', 'Attacking'],
    ['Wild Counter', 'Counter'],
    ['Angry Warrior', 'Raging'],
  ]) {
    const talent = talentsCatalog.find(entry => entry.name === name);
    assert.equal(talent.category, category);
    assert.ok(talentCategories[category].includes(talent.id));
  }
  assert.equal(Object.keys(CONFIG.DBU.transformationsCatalog).length,472);
  assert.equal(CONFIG.DBU.profileKpCosts.Beam,8);
  assert.equal(CONFIG.DBU.racialSkillRanks.yardrat,3);
  assert.equal(CONFIG.Actor.documentClass.name,'DBUActor');
  await t.test('Training Support removes only the Weights penalty while requirements hold', () => {
    const weights = { system: { apparelCategory: 'weights', qualities: [{ qualityKey: 'training_support' }] } };
    const system = { rulesVersion: '0.9.3', wornApparelSlots: { topLayer: 'weights' },
      skills: { concealment: { rank: 2 } }, tracking: { holdingBackStacks: 1 } };
    const actor = Object.assign(new CONFIG.Actor.documentClass(), {
      system, items: new Map([['weights', weights]]), _calcApparelBonus: () => 3, _calcLayerPenalty: () => 1
    });
    assert.equal(actor._getEquipmentCombatPenalty(), 1);
    system.tracking.holdingBackStacks = 0;
    assert.equal(actor._getEquipmentCombatPenalty(), 4);
    system.tracking.holdingBackStacks = 1;
    system.skills.concealment.rank = 1;
    assert.equal(actor._getEquipmentCombatPenalty(), 4);
  });
  assert.equal(typeof CONFIG.Actor.dataModels.character.defineSchema,'function');
  const planetSheet = actorSheets.find(({ options }) => options.types.includes('planet'));
  assert.equal(planetSheet?.options.makeDefault, true);
  assert.equal(planetSheet?.sheet.name, 'DBUPlanetSheet');
  assert.equal(CONFIG.Actor.dataModels.planet.defineSchema().size.definition.min, 1);
  assert.equal(typeof game.dbu.exportRulesBackup,'function');
  assert.ok(settings.has('DBU-MRR-OLD.rules093Migration'));
  assert.ok(hooks.has('ready'));
  const updates=[];
  const actor = Object.assign(new CONFIG.Actor.documentClass(), { type: 'character', updateSource: changes => updates.push(changes) });
  game.user = { isGM: false };
  await actor._preCreate({ type: 'character', name: 'Nova ficha' }, {}, game.user);
  assert.equal(updates[0].system.rulesVersion,'0.9.3');
  assert.equal(CONFIG.DBU.racialTraitsCatalog.angel[0].name, 'Discarded Divinity');
  await actor._preCreate({ type: 'character', name: 'Imported', system: { race: 'saiyan', racialTraits: ['908d85ede236e3ce'] } }, {}, game.user);
  assert.equal(updates[1].system.rulesVersion,'0.9.3');
  assert.equal(updates[1].flags['DBU-MRR-OLD'].rules093ImportedOriginal.system.racialTraits[0],'908d85ede236e3ce');
  game.user = { isGM: true };
  assert.ok(CONFIG.Actor.dataModels.character.defineSchema().rules093State);
  assert.ok(CONFIG.Item.dataModels.technique.defineSchema().superProfile);
  assert.ok(events.some(e=>Array.isArray(e)&&e[0]==='templates'&&e[1]>=24));

  const CharacterModel = CONFIG.Actor.dataModels.character;
  const initial = schema => Object.fromEntries(Object.entries(schema).map(([key, {definition}]) => {
    if (definition instanceof TestField) return [key, []];
    if (!definition) return [key, undefined];
    if (Object.hasOwn(definition, 'initial')) return [key, structuredClone(definition.initial)];
    if (Object.values(definition).every(field => field instanceof TestField)) return [key, initial(definition)];
    return [key, undefined];
  }));

  await t.test('Minion No More adds two distinct scores and free skill ranks only while eligible', () => {
    const key = 'r093_minion_no_more_more_than_a_minion';
    const opts = {attribute1:'ag',attribute2:'te',skill1:'perception',skill2:'investigation'};
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race:'customSpecies',level:1,rulesVersion:'0.9.3',racialTraits:[key],racialOptionSelections:{[key]:opts}
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(),{system,items:[]});
    const stats = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.attributes.ag.score,system.attributes.te.score,system.skills.perception?.rank || 0,system.skills.investigation?.rank || 0];
    };
    assert.deepEqual(stats(),[2,2,1,1]);
    assert.deepEqual(stats(),[2,2,1,1]);
    system.racialTraits=[];
    assert.deepEqual(stats(),[1,1,0,0]);
  });

  await t.test('Breakthrough changes combat Tier only and shares the +2 limit with buffs', async () => {
    const { calculateMovement } = await import('../module/automation/scripts/standard-actions/movement.js');
    const { checkAttackCosts } = await import('../module/automation/scripts/combat/attack/costs.js');
    const { defendKiCost093 } = await import('../module/rules/defenses-v093.mjs');
    const { kiCostTier } = await import('../module/rules/v093.mjs');
    const encounter = {};
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race:'earthling', level:5, rulesVersion:'0.9.3', combatTabState:{resourceUsage:{encounter}}
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), {system, items:[]});
    const prepare = current => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      assert.deepEqual([system.level,system.baseTier,system.tier,kiCostTier(system)], [5,2,current,2]);
      const movement = calculateMovement({...system, status:{normalSpeed:2,boostedSpeed:4}}, {squares:3,rapid:true});
      assert.equal(movement.cost,10);
      assert.equal(defendKiCost093({...system,aspectEffects:{powerHighLevel:1}},'guard',1),20);
      system.kiPool.value = system.status.maxCapacity = 50;
      const attack = checkAttackCosts(actor, {tier:current,selection:{calledShot:true},source:{kiCost:6}}, {wager:0,draining:true});
      assert.equal(attack.attackKiCost,14);
    };
    prepare(2);
    encounter.breakthrough = '1';
    prepare(3);
    prepare(3);
    encounter.breakthrough = 2;
    prepare(4);
    system.customBuffs = [
      {active:true, effect:'ToP (Breakthrough)', flat:1},
      {active:true, effect:'Ki Point Cost Attacks', T:1}
    ];
    prepare(4);
    assert.equal(system.aptitudes.kiCostAttacks,2);
    delete encounter.breakthrough;
    prepare(3);
    system.customBuffs = [];
    prepare(2);
    assert.equal(kiCostTier({tier:4,baseTier:2}),4);
  });

  await t.test('Balanced Warrior caps its bonus on equal scores, stacking with Technician once', () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race:'earthling', level:1, rulesVersion:'0.9.3', racialTraits:['r093_mutation_technician'], talents:[]
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), {system, items:[]});
    const stats = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.attributes.fo.modifier,system.attributes.ma.modifier];
    };
    system.attributes.fo.racial = system.attributes.ma.racial = 5;
    const original = stats();
    assert.equal(system.aptitudes.energyChargeDiceCategory,1);
    assert.equal(system.attributes.fo.score,6);
    system.talents.push('r093_balanced_warrior');
    assert.deepEqual(stats(),original.map(v=>v+2));
    assert.deepEqual(stats(),original.map(v=>v+2));
    system.attributes.fo.racial = 4;
    assert.deepEqual(stats(),original);
  });

  await t.test('Earthling and monster bonuses recalculate from current LP and do not accumulate', () => {
    const factor = 'r093_monster_custom_monstrosity';
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race: 'earthling', level: 6, rulesVersion: '0.9.3', racialTraits:[factor], racialOptionSelections:{}
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), {system, items:[]});
    const stats = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.status.surgency, system.status.rawSoak, system.aptitudes.strikeBuffTotal, system.aptitudes.woundBuffTotal];
    };
    stats();
    system.lifePoints.value = Math.floor(system.lifePoints.max / 4);
    const base = stats();
    assert.equal(system.thresholds.crossedCount,2);
    system.racialTraits.push('r093_earthlings_earthling_resolve');
    system.racialOptionSelections[factor] = {combat:'strike', monster:'Unrelenting'};
    const expected = base.map((v,i)=>v + system.tier * (i === 2 ? 3 : 2));
    assert.deepEqual(stats(),expected);
    assert.deepEqual(stats(),expected);
    system.racialTraits = [factor];
    system.racialOptionSelections = {};
    assert.deepEqual(stats(),base);
  });

  await t.test('Bio-Android genes grant distinct saves and Shinjin ranks without spending progression', async () => {
    const { geneticSaves093 } = await import('../module/rules/bio-android-v093.mjs');
    const { racialSaves093 } = await import('../module/rules/runtime-v093.mjs');
    const genes = CONFIG.DBU.racialTraitsCatalog.bioAndroid.filter(t => t.id.startsWith('r093_genetic_splicing_'));
    const saiyan = 'r093_genetic_splicing_saiyan_genes_any_you_decide';
    const arcosian = 'r093_genetic_splicing_arcosian_genes_any_you_decide';
    const shinjin = 'r093_genetic_splicing_shinjin_genes_cognitive';
    const focus = 'r093_bio_focus_genetic_focus_shinjin';
    const warrior = 'r093_bio_android_artificial_warrior';
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race: 'bioAndroid', rulesVersion: '0.9.3', level: 1,
      racialTraits: genes.map(t => t.id), racialOptionSelections: {},
      progressionRows: [{ level: 1, skill0: 'Perception' }]
    });
    const rows = geneticSaves093(system);
    assert.equal(rows.length, 18);
    assert.deepEqual(rows.filter(row => Object.keys(row.options).length === 4).map(row => row.name),
      ['Arcosian Genes', 'Glass Genes', 'Heran Genes', 'Namekian Genes', 'Other Genes', 'Saiyan Genes']);
    assert.deepEqual(Object.keys(rows.find(row => row.name === 'Neko Majin Genes').options), ['cognitive', 'morale']);
    assert.deepEqual(Object.keys(rows.find(row => row.name === 'Yardrat Genes').options), ['impulsive', 'cognitive']);
    assert.equal(rows.filter(row => row.fixed && row.selected).length, 10);
    system.racialTraits = [saiyan, arcosian, shinjin, warrior];
    system.racialOptionSelections = { [saiyan]: { savingThrow: 'invalid' } };
    assert.deepEqual(racialSaves093(system), ['corporeal', 'cognitive']);
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const prepare = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
    };
    prepare();
    const { bonus, ct } = system.savingThrows.morale;
    const strike = system.aptitudes.strikeBuffTotal;
    const wound = system.aptitudes.woundBuffTotal;
    const progression = structuredClone(system.progressionRows);
    system.racialOptionSelections = {
      [saiyan]: { savingThrow: 'morale' }, [arcosian]: { savingThrow: 'morale' },
      [warrior]: { 4: 'Genetic Aggressor' }
    };
    system.racialTraits.push(focus, focus);
    prepare();
    prepare();
    assert.equal(system.savingThrows.morale.bonus, bonus + system.tier);
    assert.equal(system.savingThrows.morale.ct, ct - 1);
    assert.equal(system.aptitudes.strikeBuffTotal, strike + system.tier);
    assert.equal(system.aptitudes.woundBuffTotal, wound + system.tier);
    for (const key of ['clairvoyance','creature_handling','investigation','use_magic']) assert.equal(system.skills[key].rank, 1);
    assert.equal(system.skills.perception.rank, 2);
    assert.deepEqual(system.progressionRows, progression);
    system.racialOptionSelections[arcosian].savingThrow = 'impulsive';
    system.racialTraits = [arcosian, shinjin, warrior];
    prepare();
    assert.equal(system.savingThrows.morale.proficient, false);
    assert.equal(system.savingThrows.impulsive.proficient, true);
    assert.equal(system.skills.perception.rank, 1);
    assert.equal(system.skills.use_magic, undefined);
  });

  await t.test('Pure Form saves maneuver entry through the schema and doubles only maximum Ki', async () => {
    const form = CONFIG.DBU.transformationsCatalog.r093_pure_form_pure_form;
    const schema = CharacterModel.defineSchema();
    const system = Object.assign(new CharacterModel(), initial(schema), {
      race:'majin', level:5, rulesVersion:'0.9.3', transformations:[{
        id:34, name:form.name, active:false, catalogKey:form.id, transformationType:form.category,
        tierRequirement:form.tierRequirement, stressTest:form.stressTest, attrBonuses:form.attrBonuses, aspects:form.aspects
      }]
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), {system, items:[]});
    const Sheet = actorSheets.find(entry => entry.options.types.includes('character')).sheet;
    const sheet = Object.assign(new Sheet(), {actor, isEditable:true});
    actor.update = async fields => {
      if (fields['system.transformations']) system.transformations = fields['system.transformations'];
      const saved = fields['system.transformationMeta.enteredViaManeuver093'];
      if (saved && Object.hasOwn(schema.transformationMeta.definition,'enteredViaManeuver093')) {
        system.transformationMeta.enteredViaManeuver093 = structuredClone(saved);
      }
      return actor;
    };
    const prepare = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.kiPool.max, system.capacity.max];
    };
    system.kiPool.value = 23;
    prepare();
    // The active form may have its own stat modifiers. Compare with the same
    // form toggled on manually, which doesn't qualify for Ki Multiplier.
    const toggle = checked => sheet._onTransformationCheckChange({currentTarget:{dataset:{transIndex:'0',field:'active'},checked}});
    await toggle(true);
    const [ki, capacity] = prepare();
    assert.equal(system.transformationRules.kiMultiplierActive,false);
    const multiplier = checked => sheet._onTransformationCheckChange({currentTarget:{
      dataset:{transIndex:'0',field:'kiMultiplierSetting093'},checked
    }});
    await multiplier(true);
    assert.deepEqual(prepare(),[ki*2, Math.floor(capacity*1.5)]);
    assert.deepEqual(system.transformationMeta.enteredViaManeuver093,[]);
    await multiplier(false);
    assert.deepEqual(prepare(),[ki, capacity]);
    await toggle(false);
    assert.ok(await sheet._activateTransformationAtIndex(0));
    assert.deepEqual(system.transformationMeta.enteredViaManeuver093,[34]);
    assert.deepEqual(prepare(),[ki*2, Math.floor(capacity*1.5)]);
    assert.equal(system.kiPool.value,23);
    assert.deepEqual(prepare(),[ki*2, Math.floor(capacity*1.5)]);
    await toggle(false);
    assert.deepEqual(system.transformationMeta.enteredViaManeuver093,[]);
    prepare();
    assert.equal(system.transformationRules.kiMultiplierActive,false);

    const legendary = CONFIG.DBU.transformationsCatalog.r093_lovely_formation_lovely_formation;
    system.transformations = [{
      id:35, name:legendary.name, catalogKey:legendary.id, transformationType:legendary.category,
      tierRequirement:legendary.tierRequirement, stressTest:12, attrBonuses:legendary.attrBonuses, aspects:legendary.aspects
    }];
    await toggle(true);
    const [baseKi, baseCapacity] = prepare();
    await toggle(false);
    assert.ok(await sheet._activateTransformationAtIndex(0));
    assert.deepEqual(prepare(), [baseKi*2, Math.floor(baseCapacity*1.5)]);
  });

  await t.test('Internalized Chaos boosts Tenacity without a Ki Multiplier or ongoing Stress', () => {
    const { id, category, tierRequirement, stressTest, attrBonuses, aspects } =
      CONFIG.DBU.transformationsCatalog.r093_chaotic_majin_internalized_chaos;
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race: 'majin', rulesVersion: '0.9.3', level: 1,
      racialTraits: ['r093_chaotic_majin_absolute_chaos']
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const prepare = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.attributes.te.totalScore, system.kiPool.max, system.capacity.max];
    };
    const [tenacity, ki, capacity] = prepare();
    system.transformations = [{ id: 27, active: true, catalogKey: id, transformationType: category, tierRequirement, stressTest, attrBonuses, aspects }];
    system.transformationMeta.enteredViaManeuver093 = [27];
    assert.deepEqual(prepare(), [tenacity + 1, ki, capacity]);
    assert.equal(system.transformationRules.combinedStressTest, 0);
  });

  await t.test('Majin Regeneration can use Magic Modifier for both surges', async () => {
    const trait = 'r093_majins_majin_regeneration';
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 1, race: 'majin', rulesVersion: '0.9.3', racialTraits: [trait]
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const { canChooseSurgencyAttribute093 } = await import('../module/rules/runtime-v093.mjs');
    system.attributes.ma.racial = 2;
    system.transformations = [{ active: true, attrBonuses: { ma: '+1(T)' } }];
    const prepare = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return [system.status.surgency, system.status.healingSurge, system.status.powerSurgeKi];
    };
    assert.equal(system.surgencyAttribute, 'fo');
    assert.equal(canChooseSurgencyAttribute093(system), true);
    const force = prepare();
    const bonus = system.attributes.ma.totalScore - system.attributes.fo.totalScore;
    assert.equal(bonus, 3);

    system.surgencyAttribute = 'ma';
    assert.deepEqual(prepare(), [force[0] + bonus, `2d10+${force[0] + bonus}`, force[2] + bonus]);
    system.effectTracking = { enabledPassives: { racial_primary_majin_regeneration_1: false } };
    assert.equal(canChooseSurgencyAttribute093(system), false);
    assert.deepEqual(prepare(), force);

    system.effectTracking.enabledPassives = {};
    system.racialTraits = [];
    assert.equal(canChooseSurgencyAttribute093(system), false);
    assert.deepEqual(prepare(), force);
  });
  await t.test('catalog aspects enter and leave the normal actor calculation', async () => {
    const { defendKiCost093 } = await import('../module/rules/defenses-v093.mjs');
    const { attackReferenceKiCost093 } = await import('../module/rules/techniques-v093.mjs');
    const ssj = CONFIG.DBU.transformationsCatalog.r093_super_saiyan_super_saiyan_1;
    const form = { id: 1, active: false, catalogKey: ssj.id, attrBonuses: ssj.attrBonuses,
      aspects: ['Light Dependent'], tierRequirement: ssj.tierRequirement };
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 1, race: 'saiyan', rulesVersion: '0.9.3', transformations: [form]
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const prepare = () => {
      system.status.currentSize = 'medium';
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return {
        ki: system.kiPool.max, cap: system.capacity.max, dice: system.dicePools.topApplyCount.global,
        save: system.savingThrows.impulsive.bonus, ct: system.savingThrows.impulsive.ct,
        dodge: system.aptitudes.dodgeBuffTotal, wound: system.aptitudes.woundBuffTotal,
        guard: defendKiCost093(system, 'guard'), speed: system.status.normalSpeed,
        shot: attackReferenceKiCost093({ foundation: 'Energy', profile: 'Beam' }, system)
      };
    };
    const baseline = prepare();
    form.active = true;
    const transformed = prepare();
    assert.equal(transformed.ki, baseline.ki + Math.floor(baseline.ki / 4));
    assert.equal(transformed.cap, baseline.cap + Math.floor(baseline.cap / 4));
    assert.equal(transformed.dice, baseline.dice + 1);
    assert.equal(transformed.save, baseline.save + 1);
    assert.equal(transformed.ct, baseline.ct);
    assert.equal(transformed.guard, baseline.guard + 1);
    form.mastered = true;
    assert.equal(prepare().guard, baseline.guard);
    form.active = false;
    assert.deepEqual(prepare(), baseline);
    assert.deepEqual(form.aspects, ['Light Dependent']);

    const custom = { active: true, id: 2, attrBonuses: { ag: '+3(T)' },
      aspects: ['High Speed', 'Perfect Ki Control', 'Growth (LV2)', 'God Ki', 'Bulky', 'Armored', 'Mindful', 'Raging'] };
    system.transformations = [custom];
    system.combatStates = { mindful: true, raging: true };
    const active = prepare();
    assert.equal(system.aspectEffects.highSpeedBonus, 3);
    assert.equal(active.shot, baseline.shot - 1);
    assert.equal(system.status.currentSize, 'enormous');
    assert.equal(system.godKi.active, true);
    assert.equal(system.divineKiPoints.max, Math.floor(system.kiPool.max / 2));
    assert.equal(system.aspectEffects.bulkyCount, 1);
    assert.equal(system.aspectEffects.armoredActive, true);
    assert.equal(system.aspectEffects.mindfulParryBonus, 1);
    assert.equal(system.aptitudes.ragingExtraDiceCatBonus, 0);
    assert.equal(system.aptitudes.criticalExtraDiceCatBonus, 0);
    custom.aspects = custom.aspects.filter(aspect => !['Mindful', 'Raging'].includes(aspect));
    const withoutStateAspects = prepare();
    assert.equal(active.dodge, withoutStateAspects.dodge + 1);
    assert.equal(active.wound, withoutStateAspects.wound + 2);
    system.combatStates = {};
    custom.mastered = true;
    custom.ignoreBulky = true;
    prepare();
    assert.equal(system.status.superStacks, 0);
    custom.active = false;
    assert.deepEqual(prepare(), baseline);
  });
  await t.test('a prepared token actor gains and loses Tornado penalties without persisting them', () => {
    const region = { id: 'storm', getFlag: () => ({ weather: 'tornado', tier: 2 }) };
    let inside = false;
    const token = { parent: { regions: [region] }, testInsideRegion: () => inside };
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 1, race: 'earthling', rulesVersion: '0.9.3'
    });
    system.attributes.ag.progression = 12;
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, token, items: [] });
    const snapshot = () => {
      system.prepareDerivedData();
      system.attributes.ag.score = 12;
      actor._prepareCharacterData(system);
      return [system.status.normalSpeed, system.status.boostedSpeed, system.aptitudes.defenseValue, system.aptitudes.haste];
    };
    const original = snapshot();
    inside = true;
    const affected = snapshot();
    assert.deepEqual(affected, [...original.slice(0, 3).map(value => value - 4), Math.floor(original[3] / 2)]);
    assert.deepEqual(snapshot(), affected);
    inside = false;
    assert.deepEqual(snapshot(), original);
  });
  await t.test('adversary bonuses reach the maxima before calculating health thresholds', () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 5, race: 'earthling', rulesVersion: '0.9.3'
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const prepare = () => {
      system.prepareDerivedData();
      system.attributes.ag.score = 20;
      actor._prepareCharacterData(system);
    };
    prepare();
    assert.ok(system.attributes.ag.score < 20);
    const life = system.lifePoints.max;
    const ki = system.kiPool.max;
    Object.assign(system.adversary, { enabled: true, category: 'elite', partySize: 3 });
    prepare();
    assert.equal(system.lifePoints.max, life + 15);
    assert.equal(system.kiPool.max, ki + 30);
    assert.equal(system.thresholds.bruised.value, Math.floor((life + 15) / 2));
    assert.equal(system.attributes.ag.score, 20);
    assert.equal(system.adversary.traitSlots, 1);
    prepare();
    assert.equal(system.lifePoints.max, life + 15);
    assert.equal(system.kiPool.max, ki + 30);
  });

  await t.test('selected racial bonuses reach derived attributes, rolls, resources and defenses and clear on removal', () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 5, race: 'bioAndroid', rulesVersion: '0.9.3',
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    system.attributes.te.racial = 3;
    system.lifePoints.value = 110;
    system.damageCalc.woundRoll = 30;
    const stats = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return {
        insight: system.attributes.in.totalScore, insightScore: system.attributes.in.score,
        cognitive: system.savingThrows.cognitive.bonus, awareness: system.aptitudes.awareness,
        life: system.lifePoints.max, soak: system.status.soak, dr: system.status.damageReduction,
        damage: system.damageCalc.healthReduction,
        surgency: system.status.surgency, healing: system.status.healingSurge, ki: system.status.powerSurgeKi,
        normalSpeed: system.status.normalSpeed, boostedSpeed: system.status.boostedSpeed,
        dodge: system.aptitudes.dodgeBuffTotal,
      };
    };
    const baseline = stats();
    const psychic = 'r093_mutation_psychic';
    const design = 'r093_bio_android_defensive_design';
    const armor = 'r093_cybernetic_enhancement_armor_plating';
    const life = 'r093_cybernetic_enhancement_life_support';
    const warrior = 'r093_bio_android_artificial_warrior';
    system.racialTraits = [psychic, design, armor, life, warrior, psychic];
    system.racialOptionSelections = { [warrior]: { 4: 'Genetic Agility' } };
    const withPassives = stats();
    assert.deepEqual(withPassives, {
      insight: baseline.insight + 2, insightScore: baseline.insightScore,
      cognitive: baseline.cognitive + 2, awareness: baseline.awareness + 2,
      life: baseline.life + 2 * 5, soak: baseline.soak + 2, dr: baseline.dr + 4, damage: baseline.damage - 6,
      surgency: baseline.surgency, healing: `4d10+${baseline.surgency}`, ki: baseline.ki,
      normalSpeed: baseline.normalSpeed + 2, boostedSpeed: baseline.boostedSpeed + 2,
      dodge: baseline.dodge + 2,
    });
    assert.deepEqual(stats(), withPassives);
    system.racialOptionSelections[warrior][4] = 'Genetic Survivor';
    system.effectTracking = { enabledPassives: { 'racial_secondary_defensive_design_2': false } };
    const survivor = stats();
    assert.equal(survivor.life, withPassives.life + 10);
    assert.equal(survivor.soak, withPassives.soak + 2);
    assert.equal(survivor.dr, withPassives.dr - 2);
    assert.equal(survivor.normalSpeed, baseline.normalSpeed);
    assert.equal(survivor.boostedSpeed, baseline.boostedSpeed);
    assert.equal(survivor.dodge, baseline.dodge);
    system.racialTraits = [];
    assert.deepEqual(stats(), baseline);
  });

  await t.test('Versatile Demon unlocks one distinct Denizen choice and supports its Favored Element', async () => {
    const { prepareCharacterTraits } = await import('../module/sheets/character-data.mjs');
    const { traitsTalentsMethods } = await import('../module/sheets/character/traits-talents.mjs');
    const traitId = 'r093_demons_denizen_of_the_demon_realm';
    const system = {
      race: 'demon', subrace: 'demonPerson', racialTraits: [traitId], talents: [],
      racialOptionSelections: { [traitId]: { 3: 'Demon Mage' } }
    };
    const effect = () => prepareCharacterTraits(system)[0].effects.find(entry => entry.level === 3);
    const selections = system.racialOptionSelections[traitId];
    const updates = [];
    const sheet = { isEditable: true, actor: { system, update: async patch => updates.push(patch) } };
    const select = (value, dataset = {}) => traitsTalentsMethods._onTraitOptionSelect.call(sheet, {
      currentTarget: { value, dataset: { traitId, effectLevel: '3', ...dataset } }
    });
    assert.equal(effect().versatileOptions, undefined);
    await select('Elemental Demon', { versatileDemon: 'true' });
    assert.equal(updates.length, 0);
    system.talents = ['r093_versatile_demon'];
    assert.ok(effect().versatileOptions.find(option => option.name === 'Demon Mage').disabled);
    await select('Demon Mage', { versatileDemon: 'true' });
    assert.equal(updates.length, 0);
    await select('Elemental Demon', { versatileDemon: 'true' });
    const path = `system.racialOptionSelections.${traitId}`;
    assert.deepEqual(updates.pop(), { [`${path}.versatileDemon`]: 'Elemental Demon' });
    selections.versatileDemon = 'Elemental Demon';
    const prepared = effect();
    const elemental = prepared.options.find(option => option.name === 'Elemental Demon');
    assert.equal(elemental.selected, true);
    assert.equal(prepared.options.find(option => option.name === 'Demon Mage').primarySelected, true);
    const profile = elemental.elementalProfiles[0].name;
    await select(profile, { elementalProfile: 'true' });
    assert.deepEqual(updates.pop(), { [`${path}.elementalProfiles.3`]: profile });
    selections.elementalProfiles = { 3: profile };
    await select('Demon Face');
    assert.deepEqual(updates.pop(), { [`${path}.3`]: 'Demon Face' });
    await select('Elemental Demon');
    assert.equal(updates.length, 0);
    await select('', { versatileDemon: 'true' });
    assert.deepEqual(updates.pop(), { [`${path}.versatileDemon`]: '', [`${path}.elementalProfiles.-=3`]: null });
    system.subrace = 'makyan';
    assert.equal(effect().versatileOptions, undefined);
    system.subrace = 'demonPerson';
    system.talents = [];
    assert.deepEqual(effect().options.filter(option => option.selected).map(option => option.name), ['Demon Mage']);
  });

  await t.test('Unique Ability combat passives reach derived stats without changing Agility', () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 5, rulesVersion: '0.9.3'
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    const stats = () => {
      system.prepareDerivedData();
      actor._prepareCharacterData(system);
      return {
        agility: system.attributes.ag.score,
        boostedSpeed: system.status.boostedSpeed,
        initiative: system.aptitudes.initiative
      };
    };
    const baseline = stats();
    system.uniqueAbilities = [{ abilityKey: 'dragon_dash' }, { abilityKey: 'precognition' }];
    const withPassives = {
      agility: baseline.agility,
      boostedSpeed: baseline.boostedSpeed + system.tier,
      initiative: baseline.initiative + system.tier
    };
    assert.deepEqual(stats(), withPassives);
    assert.deepEqual(stats(), withPassives);
    system.uniqueAbilities = [];
    assert.deepEqual(stats(), baseline);
  });

  await t.test('Demon Actor prepares one set of modifiers, with final LP, Prone, Soak and Broken', () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      level: 5, race: 'demon', subrace: 'phantom', rulesVersion: '0.9.3',
      racialTraits: ['r093_demons_demonic_pressure', 'r093_demons_demonic_resilience', 'r093_demons_fallen_idol'],
      rules093State: { racialResources: {} },
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: [] });
    system.attributes.ag.racial = 9;
    system.attributes.te.racial = 5;
    system.damageCalc.woundRoll = 30;
    system.lifePoints.value = 100;
    system.adversary.enabled = true;
    system.adversary.category = 'villain';
    const stats = () => { system.prepareDerivedData(); actor._prepareCharacterData(system); };
    stats();
    const { damageReduction: dr, soak, might } = system.status;
    const { defenseValue: defense, woundBuffTotal: wound } = system.aptitudes;
    const score = system.attributes.fo.score, save = system.savingThrows.cognitive.bonus;
    const baselinePenalty = system.thresholds.penalties;
    system.lifePoints.value = Math.floor(system.lifePoints.max / 4);
    Object.assign(system.rules093State.racialResources, { demonicPower: 2, demonicFatigue: 1, resilienceActive: true });
    system.conditions = [{ id: 'prone', active: true, stacks: 1 }];
    stats();
    assert.equal(system.savingThrows.cognitive.bonus, save + 2);
    assert.equal(system.status.damageReduction, dr + 4);
    assert.equal(system.status.soak, soak + 2);
    assert.equal(system.status.might, might + 2);
    assert.equal(system.attributes.fo.score, score);
    assert.equal(system.aptitudes.defenseValue, Math.floor((defense - 2) / 2));
    assert.equal(system.aptitudes.woundBuffTotal, wound + 8 - (system.thresholds.penalties - baselinePenalty));
    system.lifePoints.value++;
    system.rules093State.racialResources.demonicFatigue = 40;
    system.conditions = [{ id: 'broken', active: true, stacks: 3 }];
    stats();
    assert.equal(system.savingThrows.cognitive.bonus, save);
    assert.equal(system.status.soak, 2);
    assert.equal(system.status.brokenOverflow093, 10);
    assert.equal(system.damageCalc.healthReduction, 30 - 2 - system.status.damageReduction + 10);
    system.rules093State.racialResources.resilienceSuccesses = 2;
    stats();
    assert.equal(system.status.damageReduction, dr + 8);
    assert.equal(system.damageCalc.healthReduction, 30 - 2 - (dr + 8) + 10);
    assert.equal(system.status.brokenOverflow093, 10);
    stats();
    assert.equal(system.status.damageReduction, dr + 8);
    system.rules093State.racialResources = {};
    system.conditions = [];
    stats();
    assert.equal(system.status.soak, soak);
    assert.equal(system.status.damageReduction, dr);
    assert.equal(system.damageCalc.healthReduction, 30 - soak - dr);
    const baseLife = system.lifePoints.max;
    const baseSurgency = system.status.surgency;
    const factorCases = [
      ['r093_megath_colossal_demon', 4 * system.level, 0, 0],
      ['r093_monster_custom_monstrosity', 2 * system.level, 0, 0],
      ['r093_monster_genie', 0, Math.floor(system.attributes.in.totalScore / 2), 0],
      ['r093_monster_mummy', 0, 2 * system.baseTier, 2 * system.baseTier],
    ];
    for (const [id, lifeGain, extraDR, recovery] of factorCases) {
      system.racialTraits = [id];
      stats();
      assert.equal(system.lifePoints.max, baseLife + lifeGain, id);
      assert.equal(system.status.damageReduction, dr + extraDR, id);
      assert.equal(system.status.surgency, baseSurgency + recovery, id);
    }
  });

  await t.test('accessory passives reach derived stats and both skill paths only while equipped', async () => {
    const { progressionSkillsMethods } = await import('../module/sheets/character/progression-skills.mjs');
    const { computeSkillBonus } = await import('../module/helpers/duel.mjs');
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race: 'earthling', level: 6, rulesVersion: '0.9.3'
    });
    system.damageCalc.woundRoll = 60;
    const items = Object.fromEntries(['armored_gloves', 'helmet', 'bunny_ears', 'sash', 'champion_belt',
      'mask', 'flowing_fashion', 'trucker_hat'].map(key => [key, {
      id: key, type: 'equipment', name: CONFIG.DBU.accessoryData[key].name,
      system: { equipmentType: 'accessory', accessoryKey: key, worn: false }
    }]));
    delete items.mask.system.accessoryKey;
    items.mask.name = '  MASK  ';
    items.helmet.name = 'Helmet renovado';
    const inventory = Object.values(items);
    inventory.get = id => inventory.find(item => item.id === id);
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, items: inventory });
    const stats = () => {
      system.prepareDerivedData();
      system.tier += 1;
      actor._prepareCharacterData(system);
      const skill = (key, attribute) => progressionSkillsMethods._calcSkillBreakdown.call({ actor }, key, '', attribute).equip;
      return {
        dr: system.status.damageReduction, damage: system.damageCalc.healthReduction,
        normal: system.status.normalSpeed, boosted: system.status.boostedSpeed,
        impulsive: system.savingThrows.impulsive.bonus, morale: system.savingThrows.morale.bonus,
        bluff: skill('bluff'), performance: skill('performance'), pilot: skill('piloting'),
        forceBluff: skill('bluff', 'fo'), personalityPilot: skill('piloting', 'pe'),
        bluffClash: computeSkillBonus(actor, 'bluff')
      };
    };
    const baseline = stats();
    const baseTier = system.baseTier;
    assert.ok(baseTier > 1 && system.tier > baseTier);

    system.wornApparelSlots.accessory1 = 'helmet';
    items.helmet.system.worn = true;
    items.armored_gloves.system.worn = true;
    const armored = stats();
    assert.equal(armored.dr, baseline.dr + 2 * baseTier);
    assert.equal(armored.damage, baseline.damage - 2 * baseTier);
    assert.equal(armored.bluff, baseline.bluff + 2);
    assert.equal(armored.bluffClash, baseline.bluffClash + 2);
    assert.deepEqual(stats(), armored);

    items.helmet.system.worn = items.armored_gloves.system.worn = false;
    inventory.push({ ...items.helmet, id: 'duplicate', name: 'Outro elmo', system: { ...items.helmet.system, worn: true } });
    const oneHelmet = stats();
    assert.equal(oneHelmet.dr, baseline.dr + baseTier);
    assert.equal(oneHelmet.bluff, baseline.bluff + 2);

    system.wornApparelSlots.accessory1 = 'bunny_ears';
    system.wornApparelSlots.accessory2 = 'sash';
    const travel = stats();
    assert.equal(travel.normal, baseline.normal + baseTier);
    assert.equal(travel.boosted, baseline.boosted + 2 * baseTier);
    assert.equal(travel.impulsive, baseline.impulsive + baseTier);
    assert.equal(travel.dr, baseline.dr);
    inventory.pop();

    system.wornApparelSlots.accessory1 = 'champion_belt';
    system.wornApparelSlots.accessory2 = 'mask';
    const champion = stats();
    assert.equal(champion.morale, baseline.morale + baseTier);
    assert.equal(champion.bluff, baseline.bluff + 4);
    assert.equal(champion.bluffClash, baseline.bluffClash + 4);
    assert.equal(champion.forceBluff, baseline.forceBluff + 2);
    assert.equal(champion.pilot, baseline.pilot);
    assert.equal(champion.personalityPilot, baseline.personalityPilot + 2);

    system.wornApparelSlots.accessory1 = 'flowing_fashion';
    system.wornApparelSlots.accessory2 = 'trucker_hat';
    const performance = stats();
    assert.equal(performance.performance, baseline.performance + 2);
    assert.equal(performance.pilot, baseline.pilot + 2);

    system.wornApparelSlots.accessory1 = system.wornApparelSlots.accessory2 = '';
    assert.deepEqual(stats(), baseline);

    const { equipmentMethods } = await import('../module/sheets/character/equipment.mjs');
    actor.update = async changes => {
      for (const [path, value] of Object.entries(changes)) {
        system.wornApparelSlots[path.split('.').at(-1)] = value;
      }
    };
    items.bunny_ears.update = async changes => { items.bunny_ears.system.worn = changes['system.worn']; };
    const toggle = checked => equipmentMethods._onEquipmentWornToggle.call({ actor }, {
      currentTarget: { dataset: { itemId: 'bunny_ears' }, checked }
    });
    const assign = (layer, value) => equipmentMethods._onAssignLayer.call({ actor }, {
      preventDefault() {}, currentTarget: { dataset: { layer }, value }
    });
    await toggle(true);
    assert.equal(system.wornApparelSlots.accessory1, 'bunny_ears');
    assert.equal(stats().normal, travel.normal);
    items.bunny_ears.system.worn = true;
    await toggle(false);
    assert.equal(items.bunny_ears.system.worn, false);
    assert.deepEqual(stats(), baseline);

    await assign('accessory2', 'bunny_ears');
    items.bunny_ears.system.worn = true;
    assert.equal(stats().boosted, travel.boosted);
    await assign('accessory2', '');
    assert.equal(items.bunny_ears.system.worn, false);
    assert.deepEqual(stats(), baseline);
  });

  await t.test('HP updates persist one current Steadfast and clear old results on recovery', async () => {
    const system = Object.assign(new CharacterModel(), initial(CharacterModel.defineSchema()), {
      race: 'demon', rulesVersion: '0.9.3',
    });
    const actor = Object.assign(new CONFIG.Actor.documentClass(), { system, type: 'character', items: [] });
    let counter = 0;
    foundry.utils.randomID = () => 'hit' + ++counter;
    foundry.utils.setProperty = (object, path, value) => {
      const keys = path.split('.');
      const last = keys.pop();
      const container = keys.reduce((data, key) => data[key] ??= {}, object);
      container[last] = value;
    };
    const prepare = () => { system.prepareDerivedData(); actor._prepareCharacterData(system); };
    system.lifePoints.value = 100;
    prepare();
    const update = async (value, damage) => {
      const changes = { system: { lifePoints: { value }, combatTabState: { damageLog: [{}] } } };
      await actor._preUpdate(changes, { dbuHealthDamage: damage });
      system.lifePoints.value = value;
      for (const [key, fields] of Object.entries(changes.system.thresholds || {})) Object.assign(system.thresholds[key], fields);
      prepare();
      return changes.system.combatTabState.damageLog[0];
    };

    const injured = system.thresholds.injured.value;
    const injury = await update(injured, 'attack');
    assert.equal(system.thresholds.bruised.steadfast, 'automatic');
    assert.equal(system.thresholds.injured.steadfast, 'massive:hit1');
    assert.equal(system.thresholds.injured.pending, true);
    assert.equal(system.thresholds.penalties, system.baseTier);
    assert.deepEqual(injury.steadfastResults, [{ threshold: 'bruised', passed: false, autoFail: true }]);
    assert.equal(await actor._preUpdate({}, { dbuSteadfast: { key: 'injured', pending: 'old' } }), false);

    system.thresholds.injured.checked = true;
    system.thresholds.injured.steadfast = '';
    await update(injured + 1);
    assert.equal(system.thresholds.injured.checked, false);
    assert.equal(system.thresholds.bruised.steadfast, 'automatic');
    await update(injured);
    assert.equal(system.thresholds.injured.steadfast, 'pending:hit3');
    await update(100);
    await update(0, 'attack');
    assert.equal(system.thresholds.injured.steadfast, 'automatic');
    assert.equal(system.thresholds.critical.pending, false);
  });

  await t.test('Flight and Cooking reach progression and Pilot uses Insight with the existing ranks', async () => {
    const { progressionSkillsMethods } = await import('../module/sheets/character/progression-skills.mjs');
    const system = { rulesVersion: '0.9.3', skills: { piloting: { rank: 2 } }, attributes: {
      in: { score: 8 }, ag: { score: 2 }, pe: { score: 4 }
    } };
    const sheet = { actor: { system, _getBuffTotal: () => 0 }, ...progressionSkillsMethods };
    for (const [id, name, attribute, rank] of [
      ['flight', 'Flight', 'ag', 0], ['cooking', 'Cooking', 'pe', 0], ['piloting', 'Pilot', 'in', 2]
    ]) {
      assert.ok(CONFIG.DBU.availableSkills.includes(name));
      const skill = sheet._calcSkillBreakdown(id);
      assert.equal(skill.attrKey, attribute);
      assert.equal(skill.rankNum, rank);
    }
    let warning;
    globalThis.ui = { notifications: { warn(message) { warning = message; } } };
    await sheet._onRollSkill({ preventDefault() {}, currentTarget: { dataset: { skill: 'flight', skillKey: 'flight' } } });
    assert.match(warning, /Flight.*rank/);
  });

  await t.test('unique abilities can be added without a type and a dual type can be changed or cleared', async () => {
    const schema = CONFIG.Actor.dataModels.character.defineSchema();
    const abilityType = schema.uniqueAbilities.definition.definition.abilityType.definition;
    const character = {
      system: { rulesVersion: '0.9.3', uniqueAbilities: [] },
      async update(changes) {
        this.system.uniqueAbilities = changes['system.uniqueAbilities'].map(row => {
          const value = row.abilityType ?? abilityType.initial;
          assert.ok(value !== '' || abilityType.blank, 'the default type must allow an empty string');
          assert.ok(abilityType.choices.includes(value));
          return { ...row, abilityType: value };
        });
      },
    };
    const { DBUCharacterSheet } = await import('../module/sheets/character-sheet.mjs');
    const sheet = Object.assign(new DBUCharacterSheet(), {
      actor: character, isEditable: true, _populateTrackerSources() {},
    });
    const handlers = new Map();
    sheet.activateListeners({ on: (_event, selector, callback) => handlers.set(selector, callback) });
    const add = handlers.get("[data-action='add-unique']");
    for (const key of ['barrier', 'shapeshift']) {
      selectedAbility = key;
      await add({ preventDefault() {} });
    }
    assert.deepEqual(character.system.uniqueAbilities.map(row => [row.abilityKey, row.abilityType]), [
      ['barrier', ''], ['shapeshift', ''],
    ]);
    const change = handlers.get('[data-dbu-unique-type]');
    for (const value of ['Technical', 'Magical', '']) {
      await change({ currentTarget: { value, dataset: { dbuUniqueType: '0' } } });
      assert.equal(character.system.uniqueAbilities[0].abilityType, value);
    }
    for (const ability of Object.values(CONFIG.DBU.uniqueAbilitiesCatalog).filter(row => !row.legacy)) {
      selectedAbility = ability.id;
      await add({ preventDefault() {} });
      assert.ok(character.system.uniqueAbilities.some(row => row.abilityKey === ability.id), ability.name);
    }
    assert.equal(character.system.uniqueAbilities.length, 66);
    assert.ok(character.system.uniqueAbilities.some(row => row.abilityKey === 'position_change'));
  });
});
