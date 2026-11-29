// Display the active Battle Boxes, rolls, and saved outcomes.
import {decorateOutcome, renderHistory} from '../../outcome.js';

export function renderReport(parent, ui, {fight, history}) {
  const historyOpen = parent.querySelector('.bsim-history')?.open;
  parent.replaceChildren();
  const title = ui.text(parent, ui.tr(fight?.status ?? 'ready'), 'h4');
  title.className = 'bsim-side-title';
  title.setAttribute('role', 'status');
  decorateOutcome(title, fight?.status);
  if (fight) {
    ui.text(parent, ui.tr('playerTotals', fight.player));
    for (const [index, opponent] of fight.opponents.entries()) {
      const current = fight.status === 'fighting' && index === fight.active;
      const box = ui.text(parent, ui.tr(current ? 'activeBox' : 'box', opponent), current ? 'strong' : 'p');
      if (!current) box.className = 'bsim-log-muted';
      const spent = opponent.sequence.slice(0, opponent.spentThrough + 1).slice(-8).join(' ');
      const live = opponent.sequence.slice(opponent.spentThrough + 1).slice(-12).join(' ');
      const sequence = spent ? `${spent} │ ${live}` : live;
      if (sequence) ui.text(parent, ui.tr(opponent.charging ? 'chargedMomentum' : 'momentum', {sequence, dice: opponent.streak}));
    }
    const log = ui.text(parent, '', 'div');
    log.className = 'bsim-log';
    for (const event of fight.log.slice(-40).reverse()) {
      const opponent = fight.opponents[event.opponent];
      const name = event.side === 'player' ? ui.tr('player') : opponent.name;
      let kind = event.kind;
      if (kind === 'strike' && !event.damage) kind = 'block';
      if (kind === 'heavy' && !event.struck) kind = 'heavyGlance';
      if (kind === 'assistance' && !event.health) kind = 'unanswered';
      if (kind === 'opening' && event.roll) kind = 'openingRoll';
      const row = ui.text(log, ui.tr('log.' + kind, {...event, name, opponent: opponent.name}));
      const isHit = kind === 'strike' || kind === 'heavy' || kind === 'heavyGlance';
      const success = (isHit && event.side === 'player') || ['win', 'objective', 'assistance'].includes(kind);
      const danger = (isHit && event.side === 'enemy') || ['opening', 'loss', 'chargeLost'].includes(kind);
      row.className = success ? 'bsim-log-success' : danger ? 'bsim-log-danger' : 'bsim-log-muted';
    }
  }
  if (!history.length) return;
  const details = ui.group(parent, 'history', historyOpen);
  details.className = 'bsim-history';
  const list = ui.text(details, '', 'div');
  list.className = 'bsim-history-list';
  renderHistory(list, history.toReversed(), row => ui.tr('historyRow', {...row, result: ui.tr(row.outcome)}));
}
