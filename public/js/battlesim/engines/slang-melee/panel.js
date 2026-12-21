import {createQuestState} from "../super-endless-quest/state.js";
import {createD20Forms} from "../d20/forms.js";
import {createOpponentEditor} from "../../opponents.js";
import {decorateOutcome, renderHistory} from "../../outcome.js";
import {skills, adjectives, items, defaults, resolveStoryCheck, randomOpponent, startMelee, availableActions, resolveMeleeAction, validateFight} from "./combat.js";

export function createSlangMeleePanel(getContext, definition, encounters) {
  const context = () => getContext(), id = definition.stateKey;
  const ui = createD20Forms(document, id, key => context().t(`${definition.i18nPrefix}.${key}`));
  const store = createQuestState(() => ({...context(), definition}), {validateFight});
  const fields = {}, owned = {}, applicable = {};
  const checkItems = definition.checkItems ?? items;
  let overlay, launcher, setup, checkSetup, meleeSetup, customModifiers, note, editor, actions, start, reset, resolve, report, token, mountedRun, mountedOriginal;
  const close = () => overlay?.classList.remove("active");
  const caption = entry => `${entry.section == null ? "" : `§${entry.section} · `}${entry.name}`;
  const selected = () => encounters.find(entry => entry.key === fields.preset.value);
  const options = keys => keys.map(key => [key, ui.tr(key)]);
  const customEnemy = () => ({displayName: "", hp: 3, strength: 1, agility: 1, carriedKnife: "no", armed: "yes"});
  const toEditor = enemy => ({...enemy, displayName: enemy.name, carriedKnife: enemy.carriedKnife ? "yes" : "no", armed: enemy.armed ? "yes" : "no"});
  function replaceOptions(input, values, desired = input.value) {
    if (JSON.stringify([...input.options].map(option => [option.value, option.textContent])) !== JSON.stringify(values)) {
      input.replaceChildren(...values.map(([value, label]) => {const option = document.createElement("option"); option.value = value; option.textContent = label; return option;}));
    }
    if (values.some(([value]) => value === desired)) input.value = desired;
    input.dispatchEvent(new Event("change", {bubbles: true}));
  }
  function showSetup() {
    const mode = fields.mode.value, preset = selected();
    checkSetup.hidden = mode !== "check"; meleeSetup.hidden = mode !== "melee";
    customModifiers.hidden = Boolean(preset) || mode !== "check";
    for (const key of ["name", "skill", "difficulty"]) fields[key].closest("label").hidden = Boolean(preset);
    note.textContent = preset && mode === "check" ? `${ui.tr("skill")}: ${ui.tr(preset.skill)} · ${ui.tr("difficulty")}: ${preset.difficultyMin}${preset.difficultyMin === preset.difficultyMax ? "" : ` – ${preset.difficultyMax}`} · ${ui.tr("modifiers")}: ${preset.modifiers.map(ui.tr).join(", ") || ui.tr("none")}` : "";
  }
  function choosePreset() {
    const preset = selected();
    if (fields.mode.value === "melee") editor.set([preset ? toEditor(randomOpponent(preset)) : customEnemy()]);
    showSetup();
  }
  function chooseMode(value = "") {
    const mode = fields.mode.value;
    replaceOptions(fields.preset, [["", ui.tr("custom")], ...encounters.filter(entry => entry.mode === mode).map(entry => [entry.key, caption(entry)])], value);
    showSetup();
  }
  const readPlayer = () => ({...Object.fromEntries([...skills, "wounds", "actionPoints"].map(key => [key, ui.number(fields[key])])),
    adjectives: adjectives.filter(key => owned[key].checked), items: checkItems.filter(key => owned[key].checked)});
  function display(state) {
    report.replaceChildren(); const fight = state.fight;
    const title = ui.text(report, ui.tr(fight ? `status.${fight.status}` : "ready"), "h4"); title.className = "bsim-side-title"; decorateOutcome(title, fight?.status);
    if (fight) {
      ui.text(report, fight.opponent.name);
      ui.text(report, `${ui.tr("wounds")}: ${fight.player.wounds}/6 · ${ui.tr("actionPoints")}: ${fight.player.actionPoints}`);
      const log = document.createElement("div"); log.className = "bsim-log"; report.append(log);
      const formula = result => `${result.dice[0]} − ${result.dice[1]} + ${fight.player[result.skill]} (${ui.tr(result.skill)}) + (${result.difficulty}) + ${2 * result.matched.length} + ${2 * result.spend} = ${result.total}`;
      if (fight.mode === "check") {
        ui.text(log, formula(fight.result)).className = `bsim-log-${fight.status === "win" ? "success" : "danger"}`;
        if (fight.opponent.resultBasis === "raw") ui.text(log, `${ui.tr("rawResult")}: ${fight.result.dice[0] - fight.result.dice[1]}`);
        if (fight.destination != null) ui.text(report, `${ui.tr("continue")} ${fight.destination}`).className = "bsim-log-accent";
      } else {
        ui.text(report, `${ui.tr("enemyHp")}: ${fight.enemyHp}/${fight.opponent.hp} · ${ui.tr("round")}: ${fight.round}`);
        ui.text(report, `${ui.tr("grip")}: ${ui.tr(`grip.${fight.grip}`)} · ${ui.tr("turnDie")}: ${fight.turnDie} · ${ui.tr(fight.drawn ? "knifeDrawn" : "unarmed")}`);
        for (const line of fight.log.slice(-60).reverse()) {
          const detail = line.result ? ` · ${formula(line.result)}` : "";
          const damage = line.damage ? ` · ${ui.tr("damage")}: ${line.damage}` : "";
          const favourable = line.result?.success ?? (line.actor === "player");
          ui.text(log, `${ui.tr(line.actor)}: ${ui.tr(line.action)}${detail}${damage}`).className = `bsim-log-${favourable ? "success" : "danger"}`;
        }
      }
    }
    if (state.history.length) {
      ui.text(report, ui.tr("history"), "h4").className = "bsim-side-title";
      const list = document.createElement("div"); report.append(list);
      renderHistory(list, state.history.slice(-30).reverse(), row => `${row.enemy} · ${ui.tr(`status.${row.outcome}`)}`);
    }
  }
  function render() {
    if (!overlay) return;
    const snapshot = store.snapshot();
    if (!snapshot) {token = mountedRun = mountedOriginal = null; report.replaceChildren(); close(); return;}
    const state = snapshot.state, active = state.fight?.status === "fighting";
    if (snapshot.run !== mountedRun || snapshot.original !== mountedOriginal) {
      const player = state.player ?? defaults, saved = state.setup;
      for (const key of [...skills, "wounds", "actionPoints"]) fields[key].value = player[key] ?? defaults[key];
      for (const key of [...adjectives, ...checkItems]) owned[key].checked = player.adjectives.includes(key) || player.items.includes(key);
      fields.mode.value = saved?.mode ?? "check"; chooseMode(saved?.key ?? "");
      if (saved?.enemy) editor.set([saved.enemy]);
      fields.name.value = saved?.name ?? ""; fields.skill.value = saved?.skill ?? "combat"; fields.difficulty.value = saved?.difficulty ?? -2;
      for (const key of [...adjectives, ...checkItems]) applicable[key].checked = (saved?.modifiers ?? []).includes(key);
      fields.useAction.checked = false; showSetup(); mountedRun = snapshot.run; mountedOriginal = snapshot.original;
    }
    token = snapshot; const readOnly = context().isReadOnly();
    for (const input of setup.querySelectorAll("input,select,button")) input.disabled = readOnly || active;
    editor.lock(readOnly || active); fields.useAction.disabled = readOnly || active || Number(fields.actionPoints.value) === 0;
    start.disabled = readOnly || active; reset.disabled = readOnly || !state.fight; actions.hidden = !active;
    if (active) replaceOptions(fields.action, options(availableActions(state.fight)));
    fields.action.disabled = resolve.disabled = readOnly || !active; display(state);
  }
  function change(operation) {
    if (!token || context().isReadOnly()) return;
    try {if (store.update(operation, token)) render();} catch {context().showAlert(ui.tr("invalid"));}
  }
  function begin() {
    change(state => {
      const player = readPlayer(), preset = selected(), mode = fields.mode.value;
      state.setup = {mode, key: preset?.key ?? ""};
      if (mode === "check") {
        const modifiers = Object.keys(applicable).filter(key => applicable[key].checked);
        const difficulty = ui.number(fields.difficulty), name = fields.name.value.trim() || ui.tr("custom"), skill = fields.skill.value;
        const encounter = preset ?? {name, skill, mode, difficultyMin: difficulty, difficultyMax: difficulty, modifiers};
        const dice = fields.first.value || fields.second.value ? [ui.number(fields.first), ui.number(fields.second)] : undefined;
        state.fight = resolveStoryCheck(player, encounter, fields.useAction.checked, undefined, dice);
        Object.assign(state.setup, {name, skill, difficulty, modifiers});
      } else {
        const row = editor.read()[0];
        const enemy = {name: row.displayName || ui.tr("opponent"), hp: row.hp, strength: row.strength, agility: row.agility, carriedKnife: row.carriedKnife === "yes", armed: row.armed === "yes"};
        state.fight = startMelee(player, enemy, preset?.section); state.setup.enemy = row;
      }
      state.history = state.history.slice(-199); fields.first.value = fields.second.value = ""; return state;
    });
  }
  function init() {
    if (overlay) return;
    overlay = document.createElement("div"); overlay.id = `${id}-overlay`; overlay.className = "inv-overlay";
    overlay.innerHTML = '<div class="inv-modal bsim-modal bsim-compact-form"><div class="inv-modal-hdr"><span class="inv-modal-title"></span><button type="button" class="inv-close-btn">&times;</button></div><div class="bsim-body"><div class="bsim-col bsim-col-left"></div><div class="bsim-col bsim-col-right"></div></div></div>';
    overlay.querySelector(".inv-modal-title").textContent = ui.tr("title");
    const closer = overlay.querySelector(".inv-close-btn"); closer.setAttribute("aria-label", context().t("btn.close")); closer.addEventListener("click", close);
    const left = overlay.querySelector(".bsim-col-left"); report = overlay.querySelector(".bsim-col-right");
    ui.text(left, ui.tr("rules")); setup = ui.group(left, "setup", true);
    for (const key of [...skills, "wounds", "actionPoints"]) fields[key] = ui.field(setup, key, {type: "number", value: defaults[key], min: 0, max: key === "wounds" ? 6 : key === "actionPoints" ? 999 : 7});
    const traits = ui.group(setup, "adjectives"); for (const key of adjectives) owned[key] = ui.checkbox(traits, key);
    const equipment = ui.group(setup, "equipment"); for (const key of checkItems) owned[key] = ui.checkbox(equipment, key);
    fields.mode = ui.field(setup, "mode", {entries: options(definition.checkOnly ? ["check"] : ["check", "melee"])});
    if (definition.checkOnly) fields.mode.closest("label").hidden = true;
    fields.preset = ui.field(setup, "encounter", {entries: [["", ui.tr("custom")]]});
    fields.mode.addEventListener("change", () => chooseMode()); fields.preset.addEventListener("change", choosePreset);
    checkSetup = ui.group(setup, "check", true);
    fields.name = ui.field(checkSetup, "name"); fields.skill = ui.field(checkSetup, "skill", {entries: options(skills)});
    fields.difficulty = ui.field(checkSetup, "difficulty", {type: "number", min: -20, max: 20, value: -2});
    note = ui.text(checkSetup, ""); customModifiers = ui.group(checkSetup, "modifiers");
    for (const key of [...adjectives, ...checkItems]) applicable[key] = ui.checkbox(customModifiers, key);
    fields.useAction = ui.checkbox(checkSetup, "useAction");
    fields.actionPoints.addEventListener("input", () => {fields.useAction.disabled = context().isReadOnly() || Number(fields.actionPoints.value) === 0; if (fields.useAction.disabled) fields.useAction.checked = false;});
    const manual = ui.group(checkSetup, "manualDice");
    fields.first = ui.field(manual, "positiveDie", {type: "number", min: 1, max: 6, optional: true}); fields.second = ui.field(manual, "negativeDie", {type: "number", min: 1, max: 6, optional: true});
    meleeSetup = ui.group(setup, "melee", true);
    const yesNo = options(["yes", "no"]).map(([value, label]) => ({value, label}));
    editor = createOpponentEditor({document, id, t: key => ui.tr(key.split(".").at(-1)), fields: [
      {key: "hp", label: ui.tr("enemyHp"), min: 1, max: 99}, {key: "strength", label: ui.tr("strength"), min: 1, max: 99},
      {key: "agility", label: ui.tr("agility"), min: 1, max: 99}, {key: "carriedKnife", label: ui.tr("carriedKnife"), options: yesNo},
      {key: "armed", label: ui.tr("armed"), options: yesNo}], presets: encounters.filter(entry => entry.mode === "melee").map(entry => ({...customEnemy(), displayName: caption(entry), hp: entry.hpMin, carriedKnife: entry.unarmed ? "no" : "yes"}))});
    editor.set([customEnemy()]); editor.fixCount(true); meleeSetup.append(editor.element); ui.button(meleeSetup, "random", () => editor.set([toEditor(randomOpponent(selected() ?? {name: ui.tr("opponent"), mode: "melee"}))]));
    chooseMode(); start = ui.button(left, "start", begin);
    actions = ui.group(left, "actions", true); fields.action = ui.field(actions, "action", {entries: options(["basic"])});
    resolve = ui.button(actions, "roll", () => change(state => {state.fight = resolveMeleeAction(state.fight, fields.action.value); return state;}));
    reset = ui.button(left, "reset", () => change(state => {state.fight = null; return state;}));
    document.body.append(overlay); launcher = document.createElement("button"); launcher.id = `${id}-btn`; launcher.style.display = "none";
    launcher.innerHTML = context().shortcutLabel(context().t("battlesim.title")); context().getPlayBtnRow().append(launcher);
    launcher.addEventListener("click", () => {render(); if (token) overlay.classList.add("active");});
    context().registerPanelShortcut("KeyS", {getButton: () => launcher, getOverlay: () => overlay, otherOverlayIds: context().ALL_PANEL_OVERLAY_IDS.filter(key => key !== overlay.id), open: () => launcher.click(), close});
    let backdrop = false;
    overlay.addEventListener("mousedown", event => {backdrop = event.target === overlay;});
    overlay.addEventListener("click", event => {if (backdrop && event.target === overlay) close();});
    overlay.addEventListener("keydown", event => {if (event.key === "Escape") {event.stopPropagation(); close();}});
  }
  return {init, render, setVisible(value) {if (launcher) launcher.style.display = value ? "" : "none"; if (!value) close();}};
}
