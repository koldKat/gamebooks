import {decorateOutcome, renderHistory} from '../../outcome.js';

export function opponentName(fight, index) {
  const name = fight.opponents[index].name;
  return fight.opponents.length === 1 ? name : `${index + 1}. ${name}`;
}

export function renderEternalReport(parent, ui, state) {
  const {fight, history} = state;
  const historyOpen = parent.querySelector('.bsim-history')?.open;
  parent.replaceChildren();
  const status = ui.text(parent, ui.tr(fight ? fight.status : 'ready'), 'h4');
  status.className = 'bsim-side-title';
  status.setAttribute('role', 'status');
  decorateOutcome(status, fight?.status);
  if (fight) {
    const {player} = fight;
    ui.text(parent, fight.name);
    ui.text(parent, ui.tr('playerTotals', player));
    fight.opponents.forEach((enemy, index) => {
      ui.text(parent, ui.tr('opponentLife', {...enemy, name: opponentName(fight, index)}));
    });
    if (fight.status === 'win' && fight.winSections.length) {
      ui.text(parent, ui.tr('returnToReader', {sections: fight.winSections.join(' / ')}));
    }
    const log = ui.text(parent, '', 'div');
    log.className = 'bsim-log';
    for (const event of fight.events.toReversed()) {
      if (event.kind === 'assist') {
        ui.text(log, ui.tr('assistLog', event)).className = 'bsim-log-success';
        continue;
      }
      if (event.kind !== 'attack') {
        ui.text(log, ui.tr('healLog', {...event, name: ui.tr(event.kind)})).className = 'bsim-log-success';
        continue;
      }
      const byPlayer = event.target !== undefined;
      const name = byPlayer ? ui.tr('player') : opponentName(fight, event.opponent);
      const target = byPlayer ? opponentName(fight, event.target) : ui.tr('player');
      const roll = event.bonus ? `${event.die} + ${event.bonus}` : String(event.die);
      const row = ui.text(log, ui.tr(event.hit ? 'hitLog' : 'missLog', {...event, name, target, roll}));
      row.className = event.hit ? (byPlayer ? 'bsim-log-success' : 'bsim-log-danger') : 'bsim-log-muted';
    }
  }
  if (!history.length) return;
  const details = ui.group(parent, 'history', historyOpen);
  details.className = 'bsim-history';
  const list = ui.text(details, '', 'div');
  list.className = 'bsim-history-list';
  renderHistory(list, history.toReversed(), row => ui.tr('historyRow', {...row, result: ui.tr(row.outcome)}));
}
