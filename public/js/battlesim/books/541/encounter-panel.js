import { beginTerrorsEncounter, resolveTerrorsExchange, terrorsActionCapacity, terrorsActiveTargets } from './encounters.js';

export function terrorsEncounterControls(stateKey, text) {
  function select(name, label) {
    return `<label class="inv-edit-row" id="${stateKey}-${name}-row">
      <span class="inv-edit-label bsim-stat-label">${text(label)}</span>
      <select id="${stateKey}-${name}" class="inv-edit-input"></select>
    </label>`;
  }
  function count(name, label, max) {
    return `<label class="inv-edit-row" id="${stateKey}-${name}-row">
      <span class="inv-edit-label bsim-stat-label">${text(label)}</span>
      <input id="${stateKey}-${name}" class="inv-edit-input" type="number" min="0" max="${max}" step="1" value="0">
    </label>`;
  }
  return `<div id="${stateKey}-printed-choice" hidden>${select('encounter', 'printed.encounter')}</div>
    <div id="${stateKey}-printed" hidden>
      <div id="${stateKey}-printed-supplies">
        ${count('bullets', 'printed.bullets', 9)}
        ${count('dust', 'printed.dust', 3)}
        ${count('group-health', 'printed.group_health', 24)}
      </div>
      <p id="${stateKey}-printed-opponents"></p>
      ${select('printed-target', 'printed.target')}
      ${select('printed-action', 'printed.action')}
      ${count('volley', 'printed.volley', 3)}
      <p id="${stateKey}-printed-result" role="status"></p>
      <div class="inv-modal-ftr">
        <button id="${stateKey}-printed-start" class="inv-add-btn bsim-action-primary">${text('printed.start')}</button>
        <button id="${stateKey}-printed-strike" class="inv-add-btn bsim-action-primary">${text('printed.resolve')}</button>
        <button id="${stateKey}-printed-leave" class="inv-add-btn">${text('printed.leave')}</button>
      </div>
    </div>`;
}

export function bindTerrorsEncounters({ stateKey, text, data, load, appendLog, escapeHtml, save, refresh, alert }) {
  const el = key => document.getElementById(`${stateKey}-${key}`);
  const select = el('encounter');
  const strike = el('printed-strike');
  const start = el('printed-start');
  const leave = el('printed-leave');
  const target = el('printed-target');
  const action = el('printed-action');
  const volley = el('volley');
  const bullets = el('bullets');
  const dust = el('dust');
  const health = el('group-health');
  const status = el('printed-result');
  let encounters = new Map(), pending, lastRun;

  function setOptions(control, entries, value = control.value) {
    const current = [...control.options].map(option => [option.value, option.textContent]);
    if (JSON.stringify(entries) !== JSON.stringify(current)) {
      control.replaceChildren(...entries.map(([key, label]) => new Option(label, key)));
    }
    if (entries.some(([key]) => key === value)) control.value = value;
  }

  const label = spec => text('printed.label', { enemy: spec.name, section: spec.id });
  const selected = () => encounters.get(select.value);
  const battle = d => d?.printedFight?.spec.id === Number(select.value) ? d.printedFight : null;
  const pool = (enemy,key) => enemy[key] === undefined ? '' : text(`printed.${key}_value`, { value: enemy[key] });

  function render(d) {
    // Restore the last fight when returning to a run. Simply rendering never
    // starts one, or creates new saved fields in a legacy run.
    if (d !== lastRun) {
      lastRun = d;
      if (d?.printedFight && encounters.has(String(d.printedFight.spec.id))) select.value = String(d.printedFight.spec.id);
      else select.value = '';
      bullets.value = d?.printedFight?.bullets ?? 0;
      dust.value = d?.printedFight?.dust ?? 0;
      health.value = 0;
    }
    const spec = selected();
    const fight = battle(d);
    const active = fight?.status === 'fighting';
    el('printed-choice').hidden = encounters.size === 0;
    el('printed').hidden = !spec;
    el('custom-enemy').hidden = Boolean(spec);
    el('custom-actions').hidden = Boolean(spec);
    el('status').hidden = Boolean(spec);
    el('custom-weapon').hidden = Boolean(spec);
    select.disabled = active;
    start.hidden = active;
    strike.hidden = !active;
    leave.hidden = !active;
    if (!spec) return;

    const figures = fight?.enemies ?? spec.enemies;
    const uses = resource => spec.actions.some(move => move.resource === resource);
    el('bullets-row').hidden = !uses('bullets');
    el('dust-row').hidden = !uses('dust');
    const remainingLimit = spec.sharedHealthDice ? spec.sharedHealthDice * 6
      : spec.enemies.length === 1 ? spec.enemies[0].stamina : 0;
    el('group-health-row').hidden = !remainingLimit || active;
    health.max = remainingLimit || 24;
    el('group-health-row').querySelector('.bsim-stat-label').textContent =
      text(spec.sharedHealthDice ? 'printed.group_health' : 'printed.enemy_health');
    bullets.disabled = active;
    dust.disabled = active;
    if (active) {
      bullets.value = fight.bullets;
      dust.value = fight.dust;
    }
    el('printed-opponents').textContent = figures.map(enemy =>
      [enemy.name, pool(enemy,'stamina'), pool(enemy,'endurance')].filter(Boolean).join(' · ')
    ).join(' / ');
    el('printed-target-row').hidden = !active || figures.length < 2;
    el('printed-action-row').hidden = !active || spec.actions.length < 2;
    const destination = fight?.destination ? text('printed.destination', { section: fight.destination }) : '';
    status.textContent = fight ? [text(`printed.status_${fight.status}`), destination].filter(Boolean).join(' ') : '';
    status.classList.toggle('bsim-log-success', fight?.status === 'win');
    status.classList.toggle('bsim-log-danger', fight?.status === 'loss');

    setOptions(action, spec.actions.map(move => [move.id, text(`printed.move_${move.id}`)]));
    if (!active) {
      el('volley-row').hidden = true;
      return;
    }
    const availableTargets = terrorsActiveTargets(fight);
    setOptions(target, availableTargets.map(({ enemy,index }) =>
      [String(index), text('printed.target_label', { name: enemy.name, n: index + 1 })]));
    const actions = spec.actions.filter(move => terrorsActionCapacity(fight, move.id));
    if (actions.length && !actions.some(move => move.id === action.value)) action.value = actions[0].id;
    for (const option of action.options) option.disabled = !actions.some(move => move.id === option.value);
    const capacity = terrorsActionCapacity(fight, action.value);
    const move = spec.actions.find(candidate => candidate.id === action.value);
    el('volley-row').hidden = move?.resource !== 'bullets' || capacity < 2;
    volley.min = 1;
    volley.max = Math.max(1,capacity);
    volley.value = Math.max(1,Math.min(capacity,Number(volley.value) || 1));
    strike.disabled = !capacity;
  }

  async function loadChoices() {
    if (pending) return pending;
    pending = load().then(rows => {
      encounters = new Map(rows.map(spec => [String(spec.id),spec]));
      setOptions(select,[['',text('printed.custom')], ...rows.map(spec => [String(spec.id),label(spec)])]);
      lastRun = undefined;
      refresh();
      return true;
    }).catch(() => {
      pending = undefined;
      return false;
    });
    return pending;
  }

  select.addEventListener('change', () => { health.value = 0; refresh(); });
  action.addEventListener('change', refresh);
  start.addEventListener('click', () => {
    const d = data();
    const spec = selected();
    if (!d || !spec || d.printedFight?.status === 'fighting') return;
    const fight = beginTerrorsEncounter(spec,d.player,{
      bullets: Number(bullets.value), dust: Number(dust.value), health: Number(health.value) || undefined,
    });
    if (!fight) { alert(text('printed.invalid')); return; }
    d.printedFight = fight;
    appendLog(d,text('printed.started',{ encounter: label(spec) }));
    if (fight.initialHealthDice.length) appendLog(d,text('printed.rolled_health',{
      dice: fight.initialHealthDice.join(' + '), total: fight.enemies[0].stamina,
    }));
    save();
    refresh();
  });
  strike.addEventListener('click', () => {
    const d = data();
    const fight = battle(d);
    if (!fight) return;
    const move = fight.spec.actions.find(candidate => candidate.id === action.value);
    const count = move?.resource === 'bullets' ? Number(volley.value) : 1;
    const report = resolveTerrorsExchange(fight,action.value,Number(target.value),count);
    if (!report) return;
    Object.assign(d.player,fight.player);
    for (const event of report) {
      const cls = event.type === 'attack'
        ? event.success || event.damage ? 'bsim-log-success' : ''
        : event.success ? 'bsim-log-danger' : '';
      const message = text(event.target === null ? 'printed.automatic'
        : event.type === 'attack' ? 'printed.attack_result' : 'printed.reply_result', {
        enemy: fight.enemies[event.index].name, dice: event.dice.join(' + '), target: event.target,
        result: text(event.success ? 'printed.hit' : 'printed.miss'), damage: event.damage,
      });
      appendLog(d,`<span class="${cls}">${escapeHtml(message)}</span>`);
    }
    if (fight.status === 'win' || fight.status === 'loss') {
      d.history.push({
        enemy: label(fight.spec), outcome: fight.status,
        playerStamina: d.player.stamina, playerStaminaMax: d.player.staminaInitial,
        playerEndurance: d.player.endurance, playerEnduranceMax: d.player.enduranceInitial,
        ts: Math.max(Date.now(), (d.history.at(-1)?.ts ?? 0) + 1),
      });
    }
    save();
    refresh();
  });
  leave.addEventListener('click', () => {
    const d = data();
    const fight = battle(d);
    if (!fight || fight.status !== 'fighting') return;
    fight.status = 'continue';
    save();
    refresh();
  });
  return { loadChoices, render, inProgress: d => Boolean(battle(d)?.status === 'fighting') };
}
