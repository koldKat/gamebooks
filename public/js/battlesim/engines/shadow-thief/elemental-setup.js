export function createElementalSetup(ui, parent) {
  const labels = ui.group(parent, 'elementalSetup');
  const elemental = ui.field(labels, 'summonedElemental', {entries:[]});
  const communion = ui.checkbox(labels, 'useCommunion');
  const vostede = ui.checkbox(labels, 'vostedeFights');
  const baelMode = ui.field(labels, 'baelVariant', {entries:[
    ['surviving', ui.tr('survivingElementals')],
    ['two', ui.tr('twoReleasedElementals')],
    ['one', ui.tr('oneReleasedElemental')],
  ]});
  const release = ui.field(labels, 'releasedPower', {entries:[]});
  const powers = ui.document.createElement('div');
  labels.append(powers);
  let allyFields = [];
  let encounter;
  let renderedPowerTypes = '';

  function setChoices(select, choices) {
    select.replaceChildren(...choices.map(([value, caption]) => {
      const option = ui.document.createElement('option');
      option.value = value;
      option.textContent = caption;
      return option;
    }));
  }

  const show = (control, visible) => { control.closest('label').hidden = !visible; };
  baelMode.addEventListener('change', () => show(release, baelMode.value === 'one'));
  function set(entry, saved) {
    encounter = entry;
    const bael = entry?.mode === 'bael';
    const elementals = entry?.elementals;
    labels.hidden = !bael && !elementals;
    for (const control of [elemental, communion, vostede]) show(control, Boolean(elementals));
    show(baelMode, bael);
    powers.hidden = !bael;
    if (elementals) setChoices(elemental, [
      ['', ui.tr('noElemental')],
      ...elementals.map(([name], index) => [index, name]),
      ['other', ui.tr('wrongElemental')],
    ]);
    elemental.value = saved?.summon ?? '';
    communion.checked = Boolean(saved?.communion);
    vostede.checked = Boolean(saved?.vostede);
    if (!bael) { show(release, false); return; }
    const types = entry.baelAllies.map(ally => ally.type).join(',');
    if (types !== renderedPowerTypes) {
      renderedPowerTypes = types;
      powers.replaceChildren();
      setChoices(release, [['', ui.tr('noElemental')], ...entry.baelAllies.map(({type}) => [type, ui.tr(type)])]);
      allyFields = entry.baelAllies.map(ally => ({
        ally,
        skill:ui.field(powers, ally.type + 'Skill', {type:'number', min:0, max:100}),
        endurance:ui.field(powers, ally.type + 'Endurance', {type:'number', min:0, max:100}),
      }));
    }
    baelMode.value = saved?.variant ?? 'surviving';
    release.value = saved?.released ?? '';
    show(release, baelMode.value === 'one');
    for (const {ally, skill, endurance} of allyFields) {
      const stored = saved?.elementals?.find(value => value.type === ally.type);
      skill.value = stored?.skill ?? ally.skill;
      endurance.value = stored?.endurance ?? 0;
    }
  }

  function read(rules) {
    if (encounter?.elementals) {
      const summon = elemental.value;
      const selected = encounter.elementals[Number(summon)];
      if (summon) {
        const [name, skill, endurance, effect] = summon === 'other'
          ? [ui.tr('wrongElemental'), 10, 10] : selected;
        rules.elemental = {name, skill, endurance, effect};
      }
      rules.weakenWithCommunion = !summon && communion.checked;
      if (vostede.checked) rules.mode = 'minion-party';
      else delete rules.ally;
      return {summon, communion:rules.weakenWithCommunion, vostede:vostede.checked};
    }
    if (encounter?.mode !== 'bael') return undefined;
    const variant = baelMode.value;
    const released = release.value;
    const elementals = allyFields.map(({ally, skill, endurance}) => ({
      type:ally.type, skill:ui.number(skill), endurance:ui.number(endurance),
      special:variant === 'surviving' ? ally.survivingDamage
        : variant === 'two' || released === ally.type ? ally.releasedDamage : 0,
    }));
    rules.baelElementals = elementals;
    rules.elementalFortuneCost = variant !== 'surviving';
    return {variant, released, elementals};
  }

  function lock(disabled) {
    for (const input of labels.querySelectorAll('input,select')) input.disabled = disabled;
  }

  return {set, read, lock};
}
