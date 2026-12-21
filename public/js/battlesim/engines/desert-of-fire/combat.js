// Combat rules and resolution; UI and persistence callbacks are injected.
export function createCombat(getContext) {
// BEGIN EXTRACTED RULES
function _pick() {
 return 1 + Math.floor(Math.random() * 12); }

function _enemyName(d) {
 const { t } = getContext();
 return d.enemy.name.trim() || t('battlesim114.ui.enemy'); }

function _enemyNameSafe(d) {
  const { _enemyName, escapeHtml } = getContext();
 return escapeHtml(_enemyName(d)); }

function _runRound() {
  const { WOUND_DMG, _appendLog, _checkBattleEnd, _data, _enemyNameSafe, _pick, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d || !d.rolled || d.life <= 0 || d.enemy.life <= 0 || d.combatOutcome) return;
  if (d.group) {
    _runGroupRound(d);
    saveState();
    _renderAll();
    return;
  }
  d.roundsThisBattle++;

  let yourPick;
  if (d.fastBoots) {
    const a = _pick(), b = _pick();
    yourPick = Math.max(a, b);
    _appendLog(d, t('battlesim114.log.boots_pick', { a, b, yourPick }));
  } else {
    yourPick = _pick();
  }
  const enemyPick = _pick();
  const modifiers = d.modifiers || {};
  const strength = d.strength + (modifiers.gauntlet ? 1 : 0) + (modifiers.elixir ? 2 : 0);
  const yourTotal = yourPick + strength;
  const yourDamage = modifiers.unarmed ? 1 : WOUND_DMG;
  const enemyDamage = modifiers.unarmed || modifiers['gold-mail'] ? 1 : WOUND_DMG;
  const enemyTotal = enemyPick + d.enemy.strength;
  _appendLog(d, t('battlesim114.log.round', { round: d.roundsThisBattle, yourPick, strength, yourTotal, enemy: _enemyNameSafe(d), enemyPick, enemyStrength: d.enemy.strength, enemyTotal }));

  if (yourTotal > enemyTotal) {
    d.enemy.life = Math.max(0, d.enemy.life - yourDamage);
    if (modifiers.unarmed) {
      d.combatDamage ||= { player: 0, enemy: 0 };
      d.combatDamage.enemy += yourDamage;
    }
    _appendLog(d, t('battlesim114.log.you_hit', { enemy: _enemyNameSafe(d), n: yourDamage, life: d.enemy.life, lifeMax: d.enemy.lifeMax }));
  } else if (enemyTotal > yourTotal) {
    d.life = Math.max(0, d.life - enemyDamage);
    if (modifiers.unarmed) {
      d.combatDamage ||= { player: 0, enemy: 0 };
      d.combatDamage.player += enemyDamage;
    }
    if (modifiers['first-hit']) d.combatOutcome = 'loss';
    _appendLog(d, t('battlesim114.log.enemy_hits', { n: enemyDamage, life: d.life, lifeMax: d.lifeInitial }));
  } else {
    _appendLog(d, t('battlesim114.log.tie'));
  }

  _checkBattleEnd(d);
  saveState();
  _renderAll();
}

// Each living robber attacks in turn; the player may wound just the selected
// robber. The reader resumes once two of the three have been brought down.
function _runGroupRound(d) {
  const { WOUND_DMG, _appendLog, _recordOutcome, _pick, escapeHtml, t } = getContext();
  const group = d.group;
  const target = group.members[group.target];
  if (!target || target.life <= 0) return;
  d.roundsThisBattle++;
  const modifiers = d.modifiers || {};
  const strength = d.strength + (modifiers.gauntlet ? 1 : 0) + (modifiers.elixir ? 2 : 0);
  const enemyDamage = modifiers['gold-mail'] ? 1 : WOUND_DMG;
  let counterattack = false;
  for (const opponent of group.members) {
    if (opponent.life <= 0) continue;
    const yourPick = d.fastBoots ? Math.max(_pick(), _pick()) : _pick();
    const enemyPick = _pick();
    const yourTotal = yourPick + strength;
    const enemyTotal = enemyPick + opponent.strength;
    const enemy = escapeHtml(opponent.name);
    _appendLog(d, t('battlesim114.log.round', { round: d.roundsThisBattle, yourPick, strength, yourTotal, enemy, enemyPick, enemyStrength: opponent.strength, enemyTotal }));
    if (enemyTotal > yourTotal) {
      d.life = Math.max(0, d.life - enemyDamage);
      _appendLog(d, t('battlesim114.log.enemy_hits', { n: enemyDamage, life: d.life, lifeMax: d.lifeInitial }));
      if (d.life <= 0) break;
    } else if (opponent === target && yourTotal > enemyTotal) {
      counterattack = true;
    }
  }
  if (d.life > 0 && counterattack) {
    target.life = Math.max(0, target.life - WOUND_DMG);
    _appendLog(d, t('battlesim114.log.you_hit', { enemy: escapeHtml(target.name), n: WOUND_DMG, life: target.life, lifeMax: target.lifeMax }));
  }
  d.enemy.life = group.members.reduce((sum, member) => sum + member.life, 0);
  if (d.life <= 0 || group.members.filter(member => member.life <= 0).length >= group.victoryCount) {
    d.combatOutcome = d.life <= 0 ? 'loss' : 'win';
    _recordOutcome(d, d.combatOutcome);
    _appendLog(d, t(d.combatOutcome === 'win' ? 'battlesim114.log.defeated' : 'battlesim114.log.fallen',
       { enemy: escapeHtml(d.enemy.name), trophy: getContext().SVG_TROPHY, skull: getContext().SVG_SKULL }));
  } else if (target.life <= 0) {
    group.target = group.members.findIndex(member => member.life > 0);
  }
}

function _checkBattleEnd(d) {
  const { SVG_SKULL, SVG_TROPHY, _appendLog, _enemyNameSafe, _recordOutcome, t } = getContext();

  if (d.enemy.life <= 0 || d.combatDamage?.enemy >= 3) {
    if (d.enemy.life > 0) d.combatOutcome = 'win';
    _appendLog(d, t('battlesim114.log.defeated', { trophy: SVG_TROPHY, enemy: _enemyNameSafe(d) }));
    _recordOutcome(d, 'win');
  } else if (d.life <= 0 || d.combatOutcome === 'loss' || d.combatDamage?.player >= 3) {
    if (d.life > 0) d.combatOutcome = 'loss';
    _appendLog(d, t(d.life > 0 ? 'battlesim114.log.encounter_lost' : 'battlesim114.log.fallen', { skull: SVG_SKULL }));
    _recordOutcome(d, 'loss');
  }
}

function _resetBattle() {
  const { _appendLog, _data, _enemyNameSafe, _renderAll, saveState, t } = getContext();

  const d = _data();
  if (!d) return;
  d.roundsThisBattle = 0;
  delete d.combatOutcome;
  delete d.combatDamage;
  if (d.group) {
    for (const member of d.group.members) member.life = member.lifeMax;
    d.group.target = 0;
  }
  d.enemy.life = d.enemy.lifeMax;
  d.life = d.lifeInitial;
  if (d.log.length) _appendLog(d, t('battlesim114.log.reset_sep'));
  _appendLog(d, t('battlesim114.log.reset', { enemy: _enemyNameSafe(d) }));
  saveState();
  _renderAll();
}

// END EXTRACTED RULES
  return { _pick, _enemyName, _enemyNameSafe, _runRound, _checkBattleEnd, _resetBattle };
}
