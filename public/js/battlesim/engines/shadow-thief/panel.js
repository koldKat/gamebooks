import {createOpponentEditor} from '../../opponents.js';
import {decorateOutcome, renderHistory} from '../../outcome.js';
import {createD20Forms} from '../d20/forms.js';
import {resolveRound, startFight} from './core.js';
import {createElementalSetup} from './elemental-setup.js';

const defaultPlayer = {skill: 9, endurance: 12, fitness: null};
const roll = sides => Math.floor(Math.random() * sides) + 1;
const outcomeKey = fight => fight?.outcome === 'won' ? 'win' : fight?.outcome === 'lost' ? 'loss' : null;
const isFighting = fight => Boolean(fight && !fight.outcome);
const toOpponent = ([name, skill, endurance]) => ({displayName:name, skill, endurance:endurance ?? ''});
const heroLabels = new Set([
  'rules', 'playerMountAggression', 'playerMountEndurance', 'enemyMountAggression',
  'enemyMountEndurance', 'lance', 'noLance', 'ironLance', 'bronzeLance',
  'mountStats', 'mountName', 'yourHorse', 'dismounted', 'reinforcement', 'noReinforcement',
  'remainingBoss', 'allySkill', 'allyEndurance', 'guardsAlreadyFought',
  'equipment', 'huntersSpear', 'devilsbane', 'sagnorShield', 'fightingPotion', 'noPotion',
  'potionOne', 'potionTwo', 'arrows', 'archeryDie', 'archeryD6', 'archeryD4', 'ambushAgility',
  'ambushBonus', 'surpriseHit', 'enemyFall', 'agilityAmbush', 'arrowRider', 'arrowMount',
  'arrowMiss', 'noOpeningShots', 'ebonyArrow', 'huntersSpearRoll',
  'elementalSetup', 'summonedElemental', 'useCommunion', 'vostedeFights', 'baelVariant',
  'survivingElementals', 'twoReleasedElementals', 'oneReleasedElemental', 'releasedPower',
  'noElemental', 'wrongElemental', 'fire', 'air', 'water', 'earth', 'space', 'power', 'noPower',
  'ringWeakening', 'elementalAttack',
  ...['fire', 'air', 'water', 'earth', 'space'].flatMap(type => [type + 'Skill', type + 'Endurance']),
  'charmer', 'snakeTurns', 'snakeLoyalty', 'pursuitFall', 'fallNone', 'fallLight', 'fallHeavy', 'fallFreeHit', 'fallFreeHitRoll',
  'vostedeAbilities', 'vostedeRole', 'noVostede', 'vostedeAsPlayer', 'vostedeAsAlly', 'vostedeFortune',
  'strategy', 'noStrategy', 'strategyOne', 'strategyMatch', 'strategyMatchCost', 'strategyRoll',
  'heroicHit', 'useHeroicHit', 'heroicHitRoll',
]);

export function createShadowThiefPanel({document, definition, t, getEncounters, getRun, getBookId,
  isReadOnly, saveState, getButtonRow, showAlert, showConfirm, registerShortcut}) {
  const key = definition.stateKey;
  const extended = definition.extendedRules;
  const mountedCombat = definition.mountedCombat;
  const ui = createD20Forms(document, key, name => t(
    (name === 'title' || (mountedCombat && heroLabels.has(name))
      ? definition.i18nPrefix : (definition.classicI18nPrefix ?? 'battlesim611')) + '.' + name));
  const label = (name, values = {}) => Object.entries(values).reduce(
    (line, [field, value]) => line.replace('{' + field + '}', () => String(value)), ui.tr(name));
  const run = () => Number(getBookId()) === definition.id ? getRun() : null;
  const editable = () => Boolean(run()) && !isReadOnly();
  let overlay, launch, fields, editor, note, start, cancel, combat, report, encounters, guardGroup, elementals;
  const priorGuards = new Map();
  let mountedRun, mountedState;

  const close = () => overlay?.classList.remove('active');
  const preset = () => encounters.find(entry => String(entry.section) === fields.encounter.value);
  const mountName = (name, yours) => yours ? ui.tr('yourHorse') : label('mountName', {name});

  function setMountFields(entry, saved) {
    const playerMount = saved?.player?.mount ?? entry?.playerMount;
    const enemyMount = saved?.opponents?.[0]?.mount ?? entry?.enemyMount;
    for (const [side, mount] of [['player', playerMount], ['enemy', enemyMount]]) {
      for (const stat of ['Aggression', 'Endurance']) {
        const field = fields[side + 'Mount' + stat];
        field.closest('label').hidden = !mount;
        field.value = mount?.[stat.toLowerCase()] ?? '';
      }
    }
    fields.lance.closest('label').hidden = Boolean(playerMount) || !enemyMount;
    fields.lance.value = saved?.lanceBonus ?? 0;
  }

  function setGroupFields(entry, saved) {
    const bosses = entry?.mode === 'one-boss' ? entry.enemies : [];
    fields.boss.replaceChildren(...bosses.map(([name], index) => {
      const option = document.createElement('option');
      option.textContent = name;
      option.value = index;
      return option;
    }));
    fields.boss.closest('label').hidden = bosses.length === 0;
    fields.boss.value = bosses.length ? saved?.boss ?? 0 : '';
    fields.allySkill.closest('label').hidden = !entry?.ally;
    fields.allyEndurance.closest('label').hidden = !entry?.ally;
    fields.allySkill.value = saved?.ally?.skill ?? entry?.ally?.[1] ?? '';
    fields.allyEndurance.value = saved?.ally?.endurance ?? entry?.ally?.[2] ?? '';
    guardGroup.hidden = !entry?.reinforcementAfter;
    for (const [section, input] of priorGuards) {
      input.closest('label').hidden = section === entry?.section;
      input.checked = Boolean(saved?.guardsAlreadyFought?.includes(section));
    }
    return bosses.length ? [bosses[Number(fields.boss.value)]] : entry?.enemies;
  }

  function chooseEncounter(saved) {
    const entry = preset();
    const enemies = mountedCombat ? setGroupFields(entry, saved) : entry?.enemies;
    editor.set(saved?.opponents ?? enemies?.map(toOpponent));
    editor.fixCount(Boolean(entry));
    fields.count.value = saved?.count ?? '';
    fields.count.closest('label').hidden = !entry?.countDie;
    fields.formation.value = saved?.formation ?? 'group';
    fields.formation.closest('label').hidden = entry?.mode !== 'formation-choice';
    note.textContent = entry?.openingEnduranceCost ? label('openingCost', {amount:entry.openingEnduranceCost}) : '';
    if (extended) {
      for (const [field, shown] of [
        ['fortune', entry?.fortuneOpening || entry?.surpriseOpening],
        ['doubleSurprise', entry?.surpriseOpening], ['oneKnife', entry?.optionalKnifePenalty],
        ['roundLimit', entry?.optionalRoundLimit],
      ]) fields[field].closest('label').hidden = !shown;
      fields.oneKnife.checked = Boolean(saved?.oneKnife);
      fields.doubleSurprise.checked = Boolean(saved?.doubleSurprise);
      fields.roundLimit.value = saved?.roundLimit ?? '';
      if (entry?.variableEnemyEndurance) note.textContent = ui.tr('currentEnemyEndurance');
    }
    if (mountedCombat) setMountFields(entry, saved);
    if (mountedCombat) {
      fields.fortune.closest('label').hidden = !(entry?.supernatural || entry?.mode === 'bael');
      for (const [key, shown] of Object.entries({
        arrows:entry?.archery, archeryDie:entry?.archery, ambushAgility:entry?.optionalAgilityAmbush,
        ambushBonus:entry?.optionalAgilityAmbush, surpriseHit:entry?.optionalSurprise,
        sagnorShield:entry?.supernatural,
        charmer:entry?.darksnakes, pursuitFall:entry?.fallSetup,
      })) {
        fields[key].closest('label').hidden = !shown;
      }
      const gear = saved?.gear;
      for (const key of ['huntersSpear', 'devilsbane', 'sagnorShield', 'ambushBonus', 'surpriseHit', 'charmer', 'heroicHit']) {
        fields[key].checked = Boolean(gear?.[key]);
      }
      fields.fightingPotion.value = gear?.fightingPotion ?? 0;
      fields.arrows.value = gear?.arrows ?? '';
      fields.archeryDie.value = gear?.archeryDie ?? 6;
      fields.ambushAgility.value = gear?.ambushAgility ?? '';
      fields.pursuitFall.value = gear?.pursuitFall ?? '0';
      fields.vostedeRole.options[2].disabled = !entry?.ally;
      fields.vostedeRole.value = gear?.vostedeRole ?? '';
      fields.vostedeFortune.value = gear?.vostedeFortune ?? 8;
      fields.strategy.value = gear?.strategy ?? '';
      elementals.set(entry, saved?.elementals);
    }
    note.hidden = !note.textContent;
  }

  function showRoundNote(log, event) {
    const key = event.kind === 'eelDouble' ? 'eelDouble' + event.face : event.kind;
    const note = ui.text(log, label(key, {
      dice:event.dice?.join(' + '), face:event.face, amount:event.damage,
      name:event.kind === 'elementalAttack' ? ui.tr(event.name) : event.name,
      defense:event.defense?.join(' + '),
      result:ui.tr(event.passed ? 'passed' : 'failed'),
    }));
    note.className = event.damage && ['surprise','huntersSpearRoll','arrowRider','arrowMount','agilityAmbush','elementalAttack'].includes(event.kind)
      ? 'bsim-log-success' : 'bsim-log-muted';
  }

  function showReport(state) {
    report.replaceChildren();
    const fight = state?.fight;
    if (!fight) ui.text(report, ui.tr(editable() ? 'ready' : 'readOnly'));
    if (fight) {
      const status = decorateOutcome(ui.text(report, ui.tr(outcomeKey(fight) ?? fight.outcome ?? 'fighting'), 'h3'), outcomeKey(fight));
      status.setAttribute('role', 'status');
      const actors = [{...fight.player, name:ui.tr('player'), yours:true}, fight.ally, fight.elemental,
        ...(fight.snakes ?? []), ...fight.opponents].filter(Boolean);
      for (const actor of actors) {
        ui.text(report, label('stats', actor));
        if (actor.mount) ui.text(report, label('mountStats', {name:mountName(actor.name, actor.yours), ...actor.mount}));
      }
      if (fight.player.fitness != null) ui.text(report, label('fitnessLeft', {amount:fight.player.fitness}));
      if (fight.player.fortune != null) ui.text(report, label('fortuneLeft', {amount:fight.player.fortune}));
      if (fight.ambiguous) ui.text(report, ui.tr('ambiguousTiming'));
      if (fight.routes.length) ui.text(report, label('continueAt', {
        sections:fight.routes.map(route => route === 'previous' ? ui.tr('previousPassage') : route).join(' / '),
      }));
      const log = document.createElement('div');
      log.className = 'bsim-log';
      log.setAttribute('role', 'log');
      report.append(log);
      for (const event of (state.log ?? []).slice().reverse()) {
        if (event.kind) { showRoundNote(log, event); continue; }
        const fighterName = event.fighterName ?? (event.fighter === 'player' ? ui.tr('player') : fight[event.fighter].name);
        const enemyName = event.enemyName ?? fight.opponents[event.opponent].name;
        const loser = event.loserName ?? (event.result > 0 ? enemyName : fighterName);
        const hits = [];
        const riderDamage = event.riderDamage ?? event.damage;
        if (riderDamage) hits.push(label('damage', {name:loser, amount:riderDamage}));
        if (event.mountDamage) hits.push(label('damage', {
          name:mountName(loser, event.result < 0 && event.fighter === 'player'), amount:event.mountDamage,
        }));
        const result = event.missed ? ui.tr('evaded') : hits.join(' · ') || ui.tr('noDamage');
        const body = label('exchange', {
          name:fighterName, enemy:enemyName,
          heroScore:event.playerRoll.total, enemyScore:event.enemyRoll.total, result,
        });
        ui.text(log, body).className = event.damage
          ? event.result > 0 ? 'bsim-log-success' : 'bsim-log-danger' : 'bsim-log-muted';
      }
    }
    if (state?.history?.length) {
      const history = ui.group(report, 'history');
      const rows = document.createElement('div');
      rows.className = 'bsim-history-list';
      history.append(rows);
      renderHistory(rows, state.history.slice(-50).reverse(), entry => entry.enemy + ' · ' + ui.tr(entry.outcome));
    }
  }

  function change(current, original, update) {
    if (!editable() || run() !== current || current[key] !== original) return;
    try {
      const state = update(original ?? {setup:null, fight:null, history:[], log:[]});
      if (!state) return;
      const {fight} = state;
      const outcome = outcomeKey(fight);
      if (outcome && !fight.recorded) {
        state.fight = {...fight, recorded:true};
        const entry = encounters.find(row => row.section === state.setup.section);
        state.history = [...state.history.slice(-199), {
          enemy:entry?.name ?? fight.opponents.map(row => row.name).join(', '),
          section:String(entry?.section ?? 'custom'), outcome, rounds:Math.max(1, fight.round),
          hp:fight.player.endurance, ts:Math.max(Date.now(), (state.history.at(-1)?.ts ?? 0) + 1),
        }];
      }
      current[key] = state;
      saveState();
      render();
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      showAlert(ui.tr('invalid'));
    }
  }

  function render() {
    if (!overlay) return;
    const current = run();
    const state = current?.[key];
    const fight = state?.fight;
    if (current !== mountedRun || state !== mountedState) {
      mountedRun = current;
      mountedState = state;
      const setup = state?.setup;
      fields.encounter.value = setup?.section ?? '';
      chooseEncounter(setup);
      const player = fight?.player ?? setup?.player ?? defaultPlayer;
      fields.skill.value = player.skill;
      fields.endurance.value = player.endurance;
      fields.fitness.value = player.fitness ?? '';
      if (extended) fields.fortune.value = player.fortune ?? '';
    }
    const locked = isFighting(fight);
    for (const field of Object.values(fields)) field.disabled = locked || !editable();
    for (const field of priorGuards.values()) field.disabled = locked || !editable();
    elementals?.lock(locked || !editable());
    editor.lock(locked || !editable());
    start.disabled = locked || !editable();
    cancel.hidden = !locked;
    cancel.disabled = !editable();
    combat.replaceChildren();
    if (locked && editable()) {
      const targets = fight.opponents.flatMap((enemy, index) => enemy.endurance > 0 ? [[index, enemy.name]] : []);
      const canChooseTarget = targets.length > 1 && fight.rules.mode !== 'sequential'
        && !(fight.rules.mode === 'paired' && fight.ally?.endurance > 0)
        && fight.rules.mode !== 'hero-paired' && !fight.rules.reinforcements;
      const target = canChooseTarget ? ui.field(combat, 'target', {entries:targets}) : null;
      const powers = Object.entries(fight.powers ?? {}).filter(([, power]) => power.special && !power.used);
      const power = powers.length ? ui.field(combat, 'power', {entries:[
        ['', ui.tr('noPower')], ...powers.map(([type]) => [type, ui.tr(type)]),
      ]}) : null;
      const heroicHit = fight.rules.heroicHit && !fight.heroicHitUsed && fight[fight.rules.vostedeRole]?.endurance > 0
        ? ui.checkbox(combat, 'useHeroicHit') : null;
      ui.button(combat, 'roll', () => change(current, state, saved => {
        const result = resolveRound(saved.fight, target ? Number(target.value) : null, roll, {
          power:power?.value, heroicHit:heroicHit?.checked,
        });
        const events = result.roundNote ? [...result.exchanges, result.roundNote] : result.exchanges;
        return {...saved, fight:result, log:[...saved.log, ...events].slice(-100)};
      }));
    }
    showReport(state);
  }

  function begin(state) {
    if (isFighting(state.fight)) return null;
    const entry = preset();
    const player = {
      skill:ui.number(fields.skill), endurance:ui.number(fields.endurance),
      fitness:ui.number(fields.fitness, true) ?? null,
    };
    const opponents = editor.read();
    const chosenCount = entry?.countDie ? ui.number(fields.count, true) : undefined;
    const count = entry?.countDie ? chosenCount ?? roll(entry.countDie) : entry?.count;
    const formation = fields.formation.value;
    const rules = entry ? {...entry, mode:entry.mode === 'formation-choice' ? formation : entry.mode} : {mode:'group'};
    let oneKnife, doubleSurprise, roundLimit;
    if (extended && entry) {
      if (entry.optionalKnifePenalty && fields.oneKnife.checked) { rules.skill = -1; oneKnife = true; }
      if (entry.surpriseOpening && fields.doubleSurprise.checked) { rules.doubleSurprise = true; doubleSurprise = true; }
      if (rules.fortuneOpening || rules.doubleSurprise) player.fortune = ui.number(fields.fortune);
      if (entry.optionalRoundLimit) {
        roundLimit = ui.number(fields.roundLimit, true);
        rules.roundLimit = roundLimit;
        rules.timeoutCountsAsLoss = !entry.returnToPrevious;
      }
    }
    if (entry?.ally) rules.ally = mountedCombat
      ? {name:entry.ally[0], skill:ui.number(fields.allySkill), endurance:ui.number(fields.allyEndurance)}
      : {...toOpponent(entry.ally), name:entry.ally[0]};
    let gear, elementalSetup;
    if (mountedCombat) {
      player.name = ui.tr('player');
      gear = {
        huntersSpear:fields.huntersSpear.checked,
        devilsbane:fields.devilsbane.checked,
        sagnorShield:Boolean(entry?.supernatural && fields.sagnorShield.checked),
        fightingPotion:Number(fields.fightingPotion.value),
        arrows:entry?.archery ? ui.number(fields.arrows, true) : undefined,
        archeryDie:Number(fields.archeryDie.value),
        ambushAgility:entry?.optionalAgilityAmbush ? ui.number(fields.ambushAgility, true) : undefined,
        ambushBonus:entry?.optionalAgilityAmbush && fields.ambushBonus.checked ? 2 : 0,
        surpriseHit:Boolean(entry?.optionalSurprise && fields.surpriseHit.checked),
        charmer:Boolean(entry?.darksnakes && fields.charmer.checked),
        pursuitFall:entry?.fallSetup ? fields.pursuitFall.value : '0',
        vostedeRole:fields.vostedeRole.value, strategy:fields.strategy.value,
        heroicHit:fields.heroicHit.checked,
        vostedeFortune:ui.number(fields.vostedeFortune, true),
      };
      Object.assign(rules, gear);
      if (gear.surpriseHit) rules.openingEnemyDamage = entry.optionalSurprise;
      if (gear.pursuitFall === 'free') rules.fallFreeHit = true;
      else if (entry?.fallSetup) rules.openingEnduranceCost = Number(gear.pursuitFall);
      if (gear.sagnorShield) player.fortune = ui.number(fields.fortune);
      elementalSetup = elementals.read(rules);
      if (rules.baelElementals?.some(ally => ally.special && ally.endurance > 0)) player.fortune = ui.number(fields.fortune);
      const vostede = gear.vostedeRole === 'ally' ? rules.ally : gear.vostedeRole === 'player' ? player : null;
      if (vostede && (gear.strategy || gear.heroicHit)) vostede.fortune = ui.number(fields.vostedeFortune);
      else { rules.strategy = ''; rules.heroicHit = false; }
    }
    if (entry?.reinforcementAfter) {
      rules.reinforcements = Object.fromEntries(encounters.filter(row => row.reinforcementRoll).map(row => {
        const [name, skill, endurance] = row.enemies[0];
        return [row.reinforcementRoll, {section:row.section, name, skill, endurance,
          damage:row.enemyFixedDamage ?? 2, attackRolls:row.enemyAttackRolls ?? 1,
          openingRounds:0, openingSkill:0}];
      }));
      rules.guardsAlreadyFought = [...priorGuards].filter(([, field]) => field.checked).map(([section]) => section);
    }
    const enemy = row => ({name:row.displayName || ui.tr('opponent'), skill:row.skill, endurance:row.endurance,
      ...(row.mount ? {mount:row.mount} : {})});
    if (mountedCombat && entry) {
      const readMount = side => ({
        aggression:ui.number(fields[side + 'MountAggression']),
        endurance:ui.number(fields[side + 'MountEndurance']),
      });
      if (entry.playerMount) player.mount = readMount('player');
      if (entry.enemyMount) opponents[0].mount = readMount('enemy');
      if (!entry.playerMount && entry.enemyMount) rules.lanceBonus = Number(fields.lance.value);
    }
    const lineup = count ? Array.from({length:count}, (_, index) => ({
      ...enemy(opponents[0]), name:opponents[0].displayName + ' ' + (index + 1),
    })) : opponents.map(enemy);
    const fight = startFight(player, lineup, rules, roll);
    return {...state, fight, setup:{section:entry?.section, player, opponents, count:chosenCount, formation,
      oneKnife, doubleSurprise, roundLimit, ...(mountedCombat ? {
        lanceBonus:rules.lanceBonus, ally:rules.ally,
        boss:entry?.mode === 'one-boss' ? Number(fields.boss.value) : undefined,
        guardsAlreadyFought:rules.guardsAlreadyFought, gear, elementals:elementalSetup,
      } : {})}, log:[...(fight.openingNotes ?? []), ...(fight.roundNote ? [fight.roundNote] : [])]};
  }

  function init() {
    if (overlay) return;
    encounters = getEncounters();
    overlay = document.createElement('div');
    overlay.id = key + '-overlay';
    overlay.className = 'inv-overlay';
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"><div class="bsim-report"></div></div></div></div>';
    overlay.querySelector('.inv-modal-title').textContent = ui.tr('title');
    const closer = overlay.querySelector('.inv-close-btn');
    closer.setAttribute('aria-label', t('btn.close'));
    closer.addEventListener('click', close);
    const left = overlay.querySelector('.bsim-col-left');
    report = overlay.querySelector('.bsim-report');
    ui.text(left, ui.tr('rules'));
    fields = {
      encounter:ui.field(left, 'encounter', {entries:[['', ui.tr('custom')],
        ...encounters.map(entry => [entry.section, entry.section + ' · ' + entry.name])]}),
      skill:ui.field(left, 'skill', {type:'number', min:0, max:100}),
      endurance:ui.field(left, 'endurance', {type:'number', min:1, max:300}),
      fitness:ui.field(left, 'fitness', {type:'number', min:0, max:300, optional:true}),
      count:ui.field(left, 'count', {type:'number', min:1, max:6, optional:true}),
      formation:ui.field(left, 'formation', {entries:[['group', ui.tr('group')], ['sequential', ui.tr('sequential')]]}),
    };
    if (extended) {
      fields.fortune = ui.field(left, 'fortune', {type:'number', min:0, max:100, optional:true});
      fields.doubleSurprise = ui.checkbox(left, 'doubleSurprise');
      fields.oneKnife = ui.checkbox(left, 'oneKnife');
      fields.roundLimit = ui.field(left, 'roundLimit', {type:'number', min:1, max:100, optional:true});
    }
    if (mountedCombat) {
      fields.fitness.closest('label').hidden = true;
      for (const name of ['playerMountAggression', 'playerMountEndurance', 'enemyMountAggression', 'enemyMountEndurance']) {
        fields[name] = ui.field(left, name, {type:'number', min:0, max:100});
      }
      fields.lance = ui.field(left, 'lance', {entries:[[0, ui.tr('noLance')], [1, ui.tr('ironLance')], [2, ui.tr('bronzeLance')]]});
      fields.boss = ui.field(left, 'remainingBoss', {entries:[]});
      fields.boss.addEventListener('change', () => {
        if (editable()) editor.set([toOpponent(preset().enemies[Number(fields.boss.value)])]);
      });
      fields.allySkill = ui.field(left, 'allySkill', {type:'number', min:0, max:100});
      fields.allyEndurance = ui.field(left, 'allyEndurance', {type:'number', min:1, max:300});
      const equipment = ui.group(left, 'equipment');
      for (const field of ['huntersSpear', 'devilsbane', 'sagnorShield', 'ambushBonus', 'surpriseHit']) {
        fields[field] = ui.checkbox(equipment, field);
      }
      fields.fightingPotion = ui.field(equipment, 'fightingPotion', {entries:[
        [0, ui.tr('noPotion')], [1, ui.tr('potionOne')], [2, ui.tr('potionTwo')],
      ]});
      fields.arrows = ui.field(equipment, 'arrows', {type:'number', min:0, max:100, optional:true});
      fields.archeryDie = ui.field(equipment, 'archeryDie', {entries:[[6, ui.tr('archeryD6')], [4, ui.tr('archeryD4')]]});
      fields.ambushAgility = ui.field(equipment, 'ambushAgility', {type:'number', min:0, max:100, optional:true});
      fields.charmer = ui.checkbox(equipment, 'charmer');
      fields.pursuitFall = ui.field(equipment, 'pursuitFall', {entries:[
        [0, ui.tr('fallNone')], [2, ui.tr('fallLight')], [4, ui.tr('fallHeavy')], ['free', ui.tr('fallFreeHit')],
      ]});
      elementals = createElementalSetup(ui, left);
      const techniques = ui.group(left, 'vostedeAbilities');
      fields.vostedeRole = ui.field(techniques, 'vostedeRole', {entries:[
        ['', ui.tr('noVostede')], ['player', ui.tr('vostedeAsPlayer')], ['ally', ui.tr('vostedeAsAlly')],
      ]});
      fields.vostedeFortune = ui.field(techniques, 'vostedeFortune', {type:'number', min:0, max:100, optional:true});
      fields.strategy = ui.field(techniques, 'strategy', {entries:[
        ['', ui.tr('noStrategy')], ['one', ui.tr('strategyOne')],
        ['match', ui.tr('strategyMatch')], ['match-cost', ui.tr('strategyMatchCost')],
      ]});
      fields.heroicHit = ui.checkbox(techniques, 'heroicHit');
      guardGroup = ui.group(left, 'guardsAlreadyFought');
      for (const row of encounters.filter(row => row.reinforcementRoll)) {
        const caption = document.createElement('label');
        caption.className = 'inv-edit-row';
        const input = document.createElement('input');
        input.type = 'checkbox';
        caption.append(input, row.name);
        guardGroup.append(caption);
        priorGuards.set(row.section, input);
      }
    }
    note = ui.text(left, '');
    editor = createOpponentEditor({document, id:key, t,
      presets:encounters.flatMap(entry => entry.enemies.map(toOpponent)),
      fields:[
        {key:'skill', label:ui.tr('skill'), min:0, max:100, defaultValue:8},
        {key:'endurance', label:ui.tr('endurance'), min:1, max:300, defaultValue:6},
      ],
      isStatOptional:(stat, row) => stat === 'endurance' && row.endurance === '',
    });
    fields.encounter.addEventListener('change', () => { if (editable()) chooseEncounter(); });
    left.append(editor.element);
    start = ui.button(left, 'start', () => change(run(), run()?.[key], begin));
    cancel = ui.button(left, 'cancel', () => {
      const current = run();
      const state = current?.[key];
      if (editable() && isFighting(state?.fight)) showConfirm(ui.tr('cancelConfirm'), () =>
        change(current, state, saved => ({...saved, fight:{...saved.fight, outcome:'cancelled'}})));
    });
    combat = document.createElement('div');
    left.append(combat);
    const open = () => { render(); overlay.classList.add('active'); };
    launch = document.createElement('button');
    launch.id = key + '-btn';
    launch.type = 'button';
    launch.style.display = 'none';
    launch.addEventListener('click', open);
    getButtonRow().append(launch);
    document.body.append(overlay);
    let backdrop = false;
    overlay.addEventListener('pointerdown', event => { backdrop = event.target === overlay; });
    overlay.addEventListener('click', event => { if (backdrop && event.target === overlay) close(); });
    registerShortcut({button:launch, overlay, open, close});
    mountedRun = undefined;
    render();
  }

  return {init, render, setVisible(value) {
    if (launch) launch.style.display = value ? '' : 'none';
    if (!value) close();
  }};
}
