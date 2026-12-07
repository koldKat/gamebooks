import { resolveSkirmishRound, validCasualtyTable } from './skirmish.js';

export function createSkirmishPanel({ field, t, numField, getData, loadRoster, renderAll, appendLog, save }) {
  const label = (key, vars) => t('battlesim232.skirmish.' + key, vars);
  const el = key => document.getElementById(field('skirmish-' + key));
  const empty = { presetId: '', allies: 0, enemies: 0, rounds: 0, name: '' };
  let presets = [];
  let table = null;
  const selectedPreset = id => presets.find(row => String(row.stats.section) === id);

  function markup() {
    return `
      <details id="${field('skirmish-section')}">
        <summary class="bsim-side-title">${label('title')}</summary>
        <div class="inv-edit-row">
          <label for="${field('skirmish-preset')}" class="inv-edit-label bsim-stat-label">${label('encounter')}</label>
          <select id="${field('skirmish-preset')}" class="inv-edit-input bsim-select">
            <option value="">${label('custom')}</option>
          </select>
        </div>
        ${numField(label('allies'), field('skirmish-allies'))}
        ${numField(label('enemies'), field('skirmish-enemies'))}
        <p id="${field('skirmish-status')}" role="status"></p>
        <div class="inv-modal-ftr">
          <button type="button" class="inv-add-btn bsim-action-primary" id="${field('skirmish-round')}">${label('round')}</button>
          <button type="button" class="inv-add-btn" id="${field('skirmish-reset')}">${label('reset')}</button>
        </div>
      </details>`;
  }

  function render() {
    const data = getData();
    if (!data || !el('section')) return;
    const battle = data.skirmish || empty;
    el('preset').value = battle.presetId;
    el('preset').disabled = !table || battle.rounds > 0;
    for (const side of ['allies', 'enemies']) {
      const input = el(side);
      input.value = battle[side];
      input.disabled = battle.rounds > 0 || !table || selectedPreset(battle.presetId)?.stats[side] != null;
      input.closest('.inv-qty-wrap').querySelectorAll('button').forEach(button => {
        button.disabled = input.disabled;
      });
    }
    el('round').disabled = !table || !battle.allies || !battle.enemies;
    el('reset').disabled = battle.rounds === 0;
    let status = '';
    if (!table) status = label('unavailable');
    else if (battle.rounds > 0 && !battle.allies) status = label('loss');
    else if (battle.rounds > 0 && !battle.enemies) status = label('win');
    el('status').textContent = status;
  }

  function setCount(side, value) {
    const data = getData();
    if (!data || !table || data.skirmish?.rounds || selectedPreset(data.skirmish?.presetId)?.stats[side] != null) return;
    const count = Number(value);
    if (!Number.isSafeInteger(count) || count < 0) return;
    data.skirmish = { ...empty, ...data.skirmish, [side]: count };
    save();
    render();
  }

  async function loadPresets() {
    if (table) return;
    const roster = await loadRoster();
    const casualtyTable = roster.find(row => row.stats?.kind === 'skirmish-rules')?.stats.casualties;
    if (!validCasualtyTable(casualtyTable)) return;
    table = casualtyTable;
    presets = roster.filter(row => row.stats?.kind === 'skirmish').sort((a, b) => a.stats.section - b.stats.section);
    el('preset').options.length = 1;
    for (const row of presets) el('preset').add(new Option(row.name, row.stats.section));
    render();
  }

  function init() {
    el('section').addEventListener('toggle', () => {
      if (el('section').open) void loadPresets();
    });
    el('preset').addEventListener('change', () => {
      const data = getData();
      if (!data || data.skirmish?.rounds) return;
      const presetId = el('preset').value;
      const preset = selectedPreset(presetId);
      data.skirmish = {
        ...empty, presetId, name: preset?.name || '',
        allies: preset?.stats.allies ?? 0, enemies: preset?.stats.enemies ?? 0,
      };
      save();
      render();
    });
    for (const side of ['allies', 'enemies']) {
      const input = el(side);
      input.addEventListener('input', () => setCount(side, input.value.replace(/\D/g, '')));
      input.closest('.inv-qty-wrap').querySelectorAll('button').forEach(button => {
        button.addEventListener('click', () => setCount(side, Math.max(0, Number(input.value) + Number(button.dataset.delta))));
      });
    }
    el('round').addEventListener('click', () => {
      const data = getData();
      const battle = data?.skirmish;
      if (!battle || el('round').disabled) return;
      const die = 1 + Math.floor(Math.random() * 6);
      const result = resolveSkirmishRound(battle.allies, battle.enemies, die, table);
      if (!result) return;
      if (!battle.rounds) {
        battle.alliesInitial = battle.allies;
        battle.enemiesInitial = battle.enemies;
      }
      battle.rounds++;
      battle.allies = result.allies;
      battle.enemies = result.enemies;
      appendLog(data, label(result.alliedLosses ? 'allied_losses' : 'enemy_losses', {
        die, count: result.alliedLosses || result.enemyLosses, allies: battle.allies, enemies: battle.enemies,
      }));
      if (result.outcome) {
        appendLog(data, label(result.outcome));
        data.history.push({
          enemy: battle.name || label('custom'), outcome: result.outcome, ts: Date.now(),
          allies: battle.allies, alliesInitial: battle.alliesInitial,
        });
      }
      save();
      renderAll();
    });
    el('reset').addEventListener('click', () => {
      const data = getData();
      const battle = data?.skirmish;
      if (!battle?.rounds) return;
      data.skirmish = {
        ...empty, name: battle.name, presetId: battle.presetId,
        allies: battle.alliesInitial, enemies: battle.enemiesInitial,
      };
      save();
      render();
    });
  }

  return { markup, init, render };
}
