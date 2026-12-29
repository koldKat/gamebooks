// util.js - Shared pure utility functions

import { apiFetch } from './state.js';
import { t } from '../i18n.js';

export function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

// Highlight the shortcut letter; this assumes the current English label starts with that key.
export function shortcutLabel(text) {
  const s = String(text ?? '');
  if (!s) return '';
  return `<span class="shortcut-hint-letter">${escapeHtml(s.charAt(0))}</span>${escapeHtml(s.slice(1))}`;
}

export async function fetchPublic(url, options) {
  const res = await fetch(url, options);
  if (res.status === 503) { window.dispatchEvent(new Event('maintenance-mode')); throw new Error('Maintenance'); }
  return res;
}

// Shared overlay IDs let panel shortcuts close every other panel.
export const ALL_PANEL_OVERLAY_IDS = ['inv-overlay', 'eq-overlay', 'charsheet-modal-overlay', 'sim286-overlay', 'bsim-overlay', 's8-overlay', 'sim198-overlay', 'sim199-overlay', 'sim200-overlay', 'sim186-overlay', 'sim201-overlay', 'sim202-overlay', 'sim203-overlay', 'sim83-overlay', 'sim86-overlay', 'sim114-overlay', 'sim115-overlay', 'sim123-overlay', 'sim130-overlay', 'sim92-overlay', 'sim108-overlay', 'sim216-overlay', 'sim193-overlay', 'sim217-overlay', 'sim526-overlay', 'sim527-overlay', 'sim528-overlay', 'sim529-overlay', 'sim530-overlay', 'sim531-overlay', 'sim532-overlay', 'sim533-overlay', 'sim322-overlay', 'sim323-overlay', 'sim324-overlay', 'sim325-overlay', 'sim326-overlay', 'sim327-overlay', 'sim328-overlay', 'sim329-overlay', 'sim330-overlay', 'sim331-overlay', 'sim332-overlay', 'sim333-overlay', 'sim334-overlay', 'sim335-overlay', 'sim336-overlay', 'sim337-overlay', 'sim338-overlay', 'sim339-overlay', 'sim340-overlay', 'sim341-overlay', 'sim342-overlay', 'sim343-overlay', 'sim344-overlay', 'sim345-overlay', 'sim346-overlay', 'sim347-overlay', 'sim348-overlay', 'sim349-overlay', 'sim122-overlay', 'sim80-overlay', 'sim4366-overlay', 'sim4367-overlay', 'sim4368-overlay', 'sim4369-overlay', 'sim4370-overlay', 'sim4371-overlay', 'sim4372-overlay', 'sim4396-overlay', 'sim4397-overlay', 'sim4398-overlay', 'sim4399-overlay', 'sim4400-overlay', 'sim4401-overlay', 'sim4402-overlay', 'sim4403-overlay', 'sim4404-overlay', 'sim4406-overlay', 'sim4407-overlay', 'sim4408-overlay', 'sim4409-overlay', 'sim4410-overlay', 'sim4411-overlay', 'sim4412-overlay', 'sim4413-overlay', 'sim4414-overlay', 'sim4415-overlay', 'sim4416-overlay', 'sim4417-overlay', 'sim1415-overlay', 'sim4425-overlay', 'sim4405-overlay', 'sim4418-overlay', 'sim4419-overlay', 'sim4420-overlay', 'sim4421-overlay', 'sim4426-overlay', 'sim4422-overlay', 'sim4427-overlay', 'sim4428-overlay', 'sim4429-overlay', 'sim1348-overlay', 'sim4423-overlay', 'sim4424-overlay', 'sim4430-overlay', 'sim4431-overlay', 'sim82-overlay', 'sim4373-overlay', 'sim4374-overlay', 'sim118-overlay', 'sim218-overlay', 'sim430-overlay', 'sim204-overlay', 'sim205-overlay', 'sim206-overlay', 'sim207-overlay', 'sim208-overlay', 'sim209-overlay', 'sim210-overlay', 'sim211-overlay', 'sim212-overlay', 'sim213-overlay', 'sim214-overlay', 'sim215-overlay', 'sim219-overlay', 'sim220-overlay', 'sim221-overlay', 'sim222-overlay', 'sim224-overlay', 'sim370-overlay', 'sim375-overlay', 'sim376-overlay', 'sim377-overlay', 'sim378-overlay', 'sim78-overlay', 'sim107-overlay', 'sim135-overlay', 'sim223-overlay', 'sim317-overlay', 'sim318-overlay', 'sim319-overlay', 'sim320-overlay', 'sim397-overlay', 'sim321-overlay', 'sim398-overlay', 'sim399-overlay', 'sim414-overlay', 'sim415-overlay', 'sim416-overlay', 'sim225-overlay', 'sim431-overlay', 'sim432-overlay', 'sim226-overlay', 'sim227-overlay', 'sim228-overlay', 'sim229-overlay', 'sim230-overlay', 'sim231-overlay', 'sim232-overlay', 'sim233-overlay','sim434-overlay', 'sim435-overlay', 'sim436-overlay', 'sim437-overlay', 'sim438-overlay', 'sim439-overlay', 'sim440-overlay', 'sim441-overlay', 'sim462-overlay', 'sim463-overlay', 'sim464-overlay', 'sim465-overlay', 'sim468-overlay', 'sim234-overlay', 'sim235-overlay', 'sim714-overlay', 'sim4708-overlay', 'sim715-overlay', 'sim4709-overlay', 'sim716-overlay', 'sim4710-overlay', 'sim734-overlay', 'sim739-overlay', 'sim4727-overlay', 'sim4728-overlay', 'sim740-overlay', 'sim753-overlay', 'sim4740-overlay', 'sim760-overlay', 'sim4745-overlay', 'sim772-overlay', 'sim4754-overlay', 'sim781-overlay', 'sim4762-overlay', 'sim869-overlay', 'sim4829-overlay', 'sim871-overlay', 'sim4830-overlay', 'sim161-overlay', 'sim877-overlay', 'sim4834-overlay', 'sim881-overlay', 'sim4837-overlay', 'sim882-overlay', 'sim4838-overlay', 'sim236-overlay', 'sim237-overlay', 'sim238-overlay', 'sim239-overlay', 'sim240-overlay', 'sim241-overlay', 'sim242-overlay', 'sim243-overlay', 'sim244-overlay', 'sim245-overlay', 'sim247-overlay', 'sim248-overlay', 'sim249-overlay', 'sim250-overlay', 'sim251-overlay', 'sim252-overlay', 'sim259-overlay', 'sim260-overlay', 'sim273-overlay', 'sim433-overlay', 'sim541-overlay', 'sim661-overlay', 'sim4676-overlay', 'sim696-overlay', 'sim4685-overlay', 'sim4689-overlay', 'sim705-overlay', 'sim4697-overlay', 'sim263-overlay', 'sim264-overlay', 'sim253-overlay', 'sim267-overlay', 'sim256-overlay', 'sim257-overlay', 'sim258-overlay', 'sim255-overlay', 'sim254-overlay', 'sim272-overlay', 'sim274-overlay', 'sim275-overlay', 'sim276-overlay', 'sim278-overlay', 'sim279-overlay', 'sim280-overlay', 'sim400-overlay', 'sim401-overlay', 'sim402-overlay', 'sim412-overlay', 'sim481-overlay', 'sim491-overlay', 'sim486-overlay', 'sim521-overlay', 'sim522-overlay', 'sim523-overlay', 'sim524-overlay', 'sim534-overlay', 'sim535-overlay', 'sim536-overlay', 'sim537-overlay', 'sim539-overlay', 'sim550-overlay', 'sim551-overlay', 'sim548-overlay', 'sim555-overlay', 'sim557-overlay', 'sim567-overlay', 'sim570-overlay', 'sim581-overlay', 'sim269-overlay', 'sim636-overlay', 'sim644-overlay', 'sim648-overlay', 'sim654-overlay', 'sim658-overlay', 'sim2672-overlay', 'sim663-overlay', 'sim1285-overlay', 'sim1286-overlay', 'sim1287-overlay', 'sim1288-overlay', 'sim1290-overlay', 'sim1291-overlay', 'sim1292-overlay', 'sim1293-overlay', 'sim1294-overlay', 'sim1295-overlay', 'sim1296-overlay', 'sim1297-overlay', 'sim1298-overlay', 'sim1299-overlay', 'sim1300-overlay', 'sim1301-overlay', 'sim1302-overlay', 'sim1303-overlay', 'sim1362-overlay', 'sim1436-overlay', 'sim1437-overlay', 'sim1438-overlay', 'sim1439-overlay', 'sim1440-overlay', 'sim1441-overlay', 'sim1442-overlay'];

ALL_PANEL_OVERLAY_IDS.push('sim4600-overlay', 'sim4601-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4613-overlay', 'sim4618-overlay', 'sim4622-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim558-overlay', 'sim4653-overlay', 'sim4662-overlay', 'sim4664-overlay', 'sim4668-overlay', 'sim4674-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim665-overlay', 'sim671-overlay', 'sim672-overlay', 'sim674-overlay', 'sim675-overlay', 'sim676-overlay', 'sim677-overlay', 'sim678-overlay', 'sim679-overlay', 'sim680-overlay', 'sim689-overlay', 'sim690-overlay', 'sim700-overlay', 'sim706-overlay', 'sim4698-overlay', 'sim710-overlay', 'sim718-overlay', 'sim722-overlay', 'sim723-overlay', 'sim724-overlay', 'sim728-overlay', 'sim4718-overlay', 'sim735-overlay', 'sim757-overlay', 'sim4744-overlay', 'sim768-overlay', 'sim4752-overlay', 'sim769-overlay', 'sim773-overlay', 'sim783-overlay', 'sim4764-overlay', 'sim797-overlay', 'sim4774-overlay', 'sim807-overlay', 'sim808-overlay', 'sim809-overlay', 'sim4781-overlay', 'sim810-overlay', 'sim4782-overlay', 'sim812-overlay', 'sim4784-overlay', 'sim817-overlay', 'sim4788-overlay', 'sim4795-overlay', 'sim832-overlay');

ALL_PANEL_OVERLAY_IDS.push('sim4568-overlay', 'sim4566-overlay', 'sim4564-overlay', 'sim4563-overlay', 'sim4561-overlay', 'sim4557-overlay', 'sim4575-overlay', 'sim4573-overlay', 'sim4570-overlay', 'sim4567-overlay', 'sim4565-overlay', 'sim4562-overlay', 'sim4560-overlay', 'sim4558-overlay', 'sim4556-overlay', 'sim4554-overlay', 'sim84-overlay', 'sim4436-overlay', 'sim4496-overlay', 'sim4498-overlay', 'sim4499-overlay', 'sim4502-overlay', 'sim4503-overlay', 'sim4505-overlay', 'sim4507-overlay', 'sim4508-overlay', 'sim4510-overlay', 'sim4513-overlay', 'sim4515-overlay', 'sim4516-overlay', 'sim4519-overlay', 'sim4521-overlay', 'sim4522-overlay', 'sim4524-overlay', 'sim4527-overlay', 'sim4533-overlay', 'sim4545-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4461-overlay', 'sim4432-overlay', 'sim4437-overlay', 'sim4439-overlay', 'sim4440-overlay', 'sim4442-overlay', 'sim4444-overlay', 'sim4446-overlay', 'sim4448-overlay', 'sim4449-overlay', 'sim4450-overlay', 'sim4452-overlay', 'sim4454-overlay', 'sim4457-overlay', 'sim4459-overlay', 'sim4462-overlay', 'sim4465-overlay', 'sim4467-overlay', 'sim4494-overlay', 'sim4472-overlay', 'sim4470-overlay', 'sim4469-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim265-overlay', 'sim266-overlay', 'sim413-overlay', 'sim1309-overlay', 'sim1414-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1526-overlay', 'sim3558-overlay', 'sim2309-overlay', 'sim2310-overlay', 'sim2311-overlay', 'sim2312-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim833-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim838-overlay', 'sim4802-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim856-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim857-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim860-overlay', 'sim4818-overlay', 'sim4821-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim891-overlay', 'sim4839-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim873-overlay', 'sim2675-overlay', 'sim895-overlay', 'sim4842-overlay', 'sim896-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim903-overlay', 'sim2747-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim904-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim32-overlay', 'sim906-overlay', 'sim3196-overlay', 'sim71-overlay', 'sim592-overlay', 'sim601-overlay', 'sim602-overlay', 'sim603-overlay', 'sim4721-overlay', 'sim731-overlay', 'sim4722-overlay', 'sim732-overlay', 'sim1307-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1808-overlay', 'sim1885-overlay', 'sim1886-overlay', 'sim1926-overlay', 'sim1927-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1444-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1445-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1474-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1476-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1477-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1483-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1525-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1527-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1533-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1534-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1535-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1536-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1537-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1539-overlay', 'sim1540-overlay', 'sim1541-overlay', 'sim1542-overlay', 'sim1543-overlay', 'sim1544-overlay', 'sim1555-overlay', 'sim1566-overlay', 'sim1575-overlay', 'sim1576-overlay', 'sim1577-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1473-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1621-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1751-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1915-overlay', 'sim1982-overlay', 'sim2109-overlay', 'sim2112-overlay', 'sim2120-overlay', 'sim2162-overlay', 'sim611-overlay', 'sim612-overlay', 'sim613-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1622-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim388-overlay', 'sim390-overlay', 'sim391-overlay', 'sim409-overlay', 'sim410-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1649-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1650-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1651-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1652-overlay', 'sim1655-overlay', 'sim1686-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1578-overlay', 'sim1587-overlay', 'sim1589-overlay', 'sim1591-overlay', 'sim1592-overlay', 'sim1596-overlay', 'sim1597-overlay', 'sim1598-overlay', 'sim1607-overlay', 'sim1608-overlay', 'sim1609-overlay', 'sim1610-overlay', 'sim1620-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim1449-overlay', 'sim3909-overlay', 'sim3910-overlay', 'sim1453-overlay', 'sim1454-overlay', 'sim1455-overlay', 'sim1456-overlay', 'sim1457-overlay', 'sim1467-overlay', 'sim1468-overlay', 'sim1469-overlay', 'sim1470-overlay', 'sim1471-overlay', 'sim1472-overlay');
ALL_PANEL_OVERLAY_IDS.push('party-modal-overlay', 'guide-modal-overlay', 'notebook-modal-overlay');

// Use physical key codes across keyboard layouts.
// Capture before the graph canvas can stop propagation.
ALL_PANEL_OVERLAY_IDS.push('sim261-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim262-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim281-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim282-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim283-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim284-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim310-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim3993-overlay', 'sim3994-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4205-overlay', 'sim4206-overlay', 'sim4207-overlay', 'sim4208-overlay', 'sim4209-overlay', 'sim4210-overlay', 'sim4211-overlay', 'sim4213-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4214-overlay', 'sim4215-overlay', 'sim4216-overlay', 'sim4217-overlay', 'sim4218-overlay', 'sim4219-overlay', 'sim4220-overlay', 'sim4221-overlay', 'sim4222-overlay', 'sim4223-overlay', 'sim4224-overlay', 'sim4225-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4226-overlay', 'sim4231-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim154-overlay', 'sim4188-overlay', 'sim4189-overlay', 'sim4190-overlay', 'sim4191-overlay', 'sim4192-overlay', 'sim4193-overlay', 'sim4194-overlay', 'sim4196-overlay', 'sim4197-overlay', 'sim4198-overlay', 'sim4199-overlay', 'sim4200-overlay', 'sim4201-overlay', 'sim4202-overlay', 'sim4203-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4233-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4235-overlay', 'sim4236-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim526-source-overlay', 'sim4276-overlay', 'sim4277-overlay', 'sim4278-overlay', 'sim4279-overlay', 'sim4280-overlay', 'sim4281-overlay', 'sim4282-overlay', 'sim4283-overlay', 'sim4284-overlay', 'sim4285-overlay', 'sim4286-overlay', 'sim4287-overlay', 'sim4288-overlay', 'sim4289-overlay', 'sim4290-overlay');

export function registerPanelShortcut(keyCode, { getButton, getOverlay, otherOverlayIds, open, close, extraGuard, capture = false }) {
  document.addEventListener('keydown', e => {
    const tag = e.target.tagName;
    const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target.isContentEditable;
    if (e.code !== keyCode || typing || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (extraGuard && !extraGuard()) return;
    const btn = getButton();
    // Reject both hidden and disabled triggers because shortcuts call open() directly.
    if (!btn || btn.style.display === 'none' || btn.disabled) return;
    e.preventDefault();
    const overlay = getOverlay();
    if (overlay?.classList.contains('active')) { close(); return; }
    (otherOverlayIds || []).forEach(id => document.getElementById(id)?.classList.remove('active'));
    open();
  }, capture);
}

// Best-effort compression: resize, then lower JPEG quality; return the smallest blob at the floor.
export function compressToBlob(canvas, maxBytes) {
  return new Promise(resolve => {
    const tryQ = q => {
      canvas.toBlob(blob => {
        if (!blob) { resolve(null); return; }
        if (blob.size <= maxBytes || q <= 0.1) resolve(blob);
        else tryQ(+(q - 0.1).toFixed(1));
      }, 'image/jpeg', q);
    };
    tryQ(0.92);
  });
}

export function compressImage(file, maxBytes = 512 * 1024, maxDim = 1200) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        URL.revokeObjectURL(url);
        const canvas = document.createElement('canvas');
        let w = img.naturalWidth, h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const r = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * r); h = Math.round(h * r);
        }
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) { resolve(null); return; }
        ctx.drawImage(img, 0, 0, w, h);
        compressToBlob(canvas, maxBytes).then(resolve).catch(reject);
      } catch (e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Failed to load image')); };
    img.src = url;
  });
}

// Revoke the previous blob URL before replacing a preview to release its memory.
export function setPreviewImgBlob(img, blob) {
  if (img.src && img.src.startsWith('blob:')) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(blob);
}

// Shared authenticated attachment upload retains session-expiry and maintenance handling.

const _ATTACHMENT_IMG_EXTS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif']);

export function isImageFilename(name) {
  const s = String(name || '');
  return _ATTACHMENT_IMG_EXTS.has(s.slice(s.lastIndexOf('.')).toLowerCase());
}

export async function uploadAttachment(file, maxBytes = 512 * 1024) {
  let body;
  if (isImageFilename(file.name) && file.size > maxBytes) {
    const blob = await compressImage(file, maxBytes);
    body = blob || file;
  } else {
    body = file;
  }
  const res = await apiFetch('/api/attachments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) },
    body,
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Upload failed');
  return res.json();
}

export function addAttachmentItem(container, name) {
  const item = document.createElement('div');
  item.className = 'att-item att-uploading';
  item.innerHTML = `<span class="att-item-name">${escapeHtml(name)}</span><button class="att-item-rm" data-tooltip="${escapeHtml(t('util.remove_title'))}">✕</button>`;
  container.appendChild(item);
  return item;
}

// In-app full-size image viewer; click the backdrop or press Esc to close.
export function openImageLightbox(src, alt = '') {
  let overlay = document.getElementById('img-lightbox');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'img-lightbox';
    overlay.className = 'img-lightbox';
    overlay.innerHTML = '<img class="img-lightbox-img" alt="">';
    overlay.addEventListener('click', () => overlay.classList.remove('active'));
    document.addEventListener('keydown', e => { if (e.key === 'Escape') overlay.classList.remove('active'); });
    document.body.appendChild(overlay);
  }
  const img = overlay.querySelector('.img-lightbox-img');
  img.src = src;
  img.alt = alt;
  overlay.classList.add('active');
}

ALL_PANEL_OVERLAY_IDS.push('sim4239-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim144-overlay', 'sim445-overlay', 'sim4244-overlay', 'sim4248-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4249-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim3932-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4271-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4296-overlay', 'sim4299-overlay', 'sim4300-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4301-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4302-overlay', 'sim4303-overlay', 'sim4304-overlay');
ALL_PANEL_OVERLAY_IDS.push('sim4305-overlay', 'sim4306-overlay', 'sim4307-overlay', 'sim4308-overlay', 'sim4309-overlay');
