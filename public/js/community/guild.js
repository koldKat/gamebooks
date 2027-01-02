import { getToken, apiFetch } from '../core/state.js';
import { escapeHtml } from '../core/util.js';
import { t } from '../i18n.js';

const format = new Intl.NumberFormat('en-US');
const button = (action, label, id = '') =>
  `<button type="button" data-action="${action}" data-id="${id}">${t(label)}</button>`;

function memberRow(member) {
  const name = escapeHtml(member.username);
  const leader = member.leader ? '<span class="guild-crown" aria-label="' + t('guild.leader') + '" data-tooltip="' + t('guild.leader') + '">♛</span> ' : '';
  const remaining = format.format(member.next - member.xp);
  const label = t('guild.remaining', { xp: remaining, level: member.level + 1 });
  return `<li class="guild-member">
    <strong>${leader}${name} ${member.you ? t('party.you') : ''}</strong>
    <span>LV ${member.level} · ${format.format(member.xp)} XP</span>
    <progress max="${member.next - member.floor}" value="${member.xp - member.floor}"
      aria-label="${name} XP" aria-valuetext="${label}" data-tooltip="${label}"></progress>
    <small>${t('guild.totals', { sent: format.format(member.contributed), received: format.format(member.received) })}</small>
  </li>`;
}

function inviteList(rows, incoming) {
  if (!rows.length) return '';
  const items = rows.map(row => {
    const name = escapeHtml(row.username);
    const text = incoming ? t('guild.from', { name, guild: escapeHtml(row.name) }) : name;
    const actions = incoming
      ? button('accept', 'party.accept', row.id) + button('decline', 'party.decline', row.id)
      : button('cancel', 'party.cancel_invite', row.id);
    return `<li><span>${text}</span><div>${actions}</div></li>`;
  });
  return `<h3>${t(incoming ? 'guild.invites' : 'guild.pending')}</h3><ul>${items.join('')}</ul>`;
}

function guildForm(action, label, value = '') {
  const invite = action === 'invite';
  const hint = t(invite ? 'party.invite_by_username' : 'guild.name');
  return `<form data-action="${action}">
    <input required maxlength="${invite ? 100 : 60}" name="${invite ? 'username' : 'name'}" aria-label="${hint}"
      placeholder="${hint}" value="${escapeHtml(value)}" autocomplete="off">
    <button>${t(label)}</button>${action === 'rename' ? button('back', 'btn.cancel') : ''}
  </form>`;
}

export function initGuild() {
  const trigger = document.getElementById('guild-btn');
  if (!trigger) return;
  const dialog = document.getElementById('guild-dialog');
  const body = document.getElementById('guild-body');
  const status = document.getElementById('guild-status');
  let session, guild, timer, request = 0, saving = false;

  function render(data) {
    const count = data.incoming.length;
    trigger.classList.toggle('has-invites', count > 0);
    trigger.setAttribute('aria-label', count ? t('guild.waiting', { count }) : t('guild.title'));
    guild = data.guild;
    if (!dialog.open) return;
    if (!guild) {
      body.innerHTML = inviteList(data.incoming, true) + guildForm('create', 'guild.create');
      return;
    }
    const header = `<div class="guild-name"><span>${t('guild.name')}: <b>${escapeHtml(guild.name)}</b></span>
      ${guild.canRename ? button('edit', 'guild.edit') : ''}</div>`;
    body.innerHTML = header + '<ul>' + guild.members.map(memberRow).join('') + '</ul>'
      + guildForm('invite', 'party.invite_send') + inviteList(guild.outgoing, false)
      + `<div class="guild-leave">${button('confirm', 'guild.leave')}</div>`;
  }

  async function load(action = '', input = {}, rosterOnly = false) {
    if (!session || saving) return;
    const serial = ++request;
    saving = !!action;
    if (saving) body.inert = true;
    if (!rosterOnly) status.textContent = '';
    try {
      const response = await apiFetch('/api/guild' + (action ? '/' + action : ''),
        action ? { method: 'POST', body: JSON.stringify(input) } : {});
      const data = await response.json();
      if (serial !== request || session !== getToken()) return;
      if (!response.ok) {
        const key = 'guild.error.' + data.error;
        status.textContent = t(key) === key ? t('guild.failed') : t(key);
        return;
      }
      // Background updates should not replace a form while someone is typing.
      const list = body.querySelector('ul');
      if (rosterOnly && list && guild && guild.id === data.guild?.id) {
        guild = data.guild;
        list.innerHTML = guild.members.map(memberRow).join('');
      } else render(data);
    } catch {
      if (!rosterOnly && serial === request) status.textContent = t('guild.failed');
    } finally {
      if (serial === request) { saving = false; body.inert = false; }
    }
  }

  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!dialog.open || saving) return;
      void load('', {}, true);
    }, 250);
  }

  function syncSession() {
    const token = getToken();
    if (session === token) return;
    clearTimeout(timer);
    request++;
    session = token;
    saving = false;
    guild = null;
    trigger.hidden = !token || document.getElementById('login-screen')?.style.display === 'flex';
    trigger.classList.remove('has-invites');
    trigger.setAttribute('aria-label', t('guild.title'));
    dialog.close();
    body.replaceChildren();
    body.inert = false;
    if (token) void load();
  }
  trigger.addEventListener('click', () => {
    body.replaceChildren();
    dialog.showModal();
    void load();
  });
  dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  body.addEventListener('submit', e => {
    e.preventDefault();
    void load(e.target.dataset.action, Object.fromEntries(new FormData(e.target)));
  });
  body.addEventListener('click', e => {
    const control = e.target.closest('button[type="button"]');
    if (!control || saving) return;
    const { action, id } = control.dataset;
    if (action === 'edit') {
      const row = body.querySelector('.guild-name');
      row.innerHTML = guildForm('rename', 'btn.save', guild.name);
      row.querySelector('input').select();
    } else if (action === 'confirm') {
      control.parentElement.innerHTML = `<span>${t('guild.confirm')}</span>` + button('leave', 'guild.leave') + button('back', 'btn.cancel');
    } else if (action === 'back') void load();
    else void load(action, id ? { inviteId: Number(id) } : {});
  });
  window.addEventListener('auth-token-change', syncSession);
  window.addEventListener('storage', syncSession);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session) void load('', {}, true);
  });
  window.addEventListener('guild-changed', () => { if (!saving) void load(); });
  window.addEventListener('guild-xp', refresh);
  syncSession();
}
