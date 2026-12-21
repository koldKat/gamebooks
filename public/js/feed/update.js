const snapshots = new WeakMap();
const headerStructure = html => html.replace(/aria-pressed="(?:true|false)"/g, '');

function parseBlock(html) {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content.firstElementChild;
}

function updateDayRows(content, previous, rows, changedRoots) {
  const oldRows = new Map();
  for (const [index, node] of Array.from(content.children).entries()) {
    const html = previous[index];
    if (!oldRows.has(html)) oldRows.set(html, []);
    oldRows.get(html).push(node);
  }
  const next = rows.map(html => {
    const existing = oldRows.get(html)?.shift();
    if (existing) return existing;
    const node = parseBlock(html);
    changedRoots.push(node);
    return node;
  });
  for (const remaining of oldRows.values()) for (const node of remaining) node.remove();
  let cursor = content.firstElementChild;
  for (const node of next) {
    if (node !== cursor) content.insertBefore(node, cursor);
    else cursor = cursor.nextElementSibling;
  }
}

function anchorContent(element) {
  if (!element) return undefined;
  const content = element.querySelector('.feed-entry-content, .feed-ann-body')?.innerHTML ?? element.innerHTML;
  const timestamp = element.querySelector('.feed-entry-time')?.dateTime ?? '';
  return timestamp + '\0' + content;
}

function captureScroll(root) {
  const scroller = document.getElementById('landing-wrapper');
  if (!scroller) return () => {};
  if (scroller.scrollTop <= 0) return () => { scroller.scrollTop = 0; };
  const top = scroller.getBoundingClientRect().top;
  const anchor = [...root.querySelectorAll('.feed-entry, .feed-day-header')]
    .find(el => el.getBoundingClientRect().bottom > top && el.getClientRects().length);
  const html = anchorContent(anchor);
  const day = anchor?.closest('.feed-day-card');
  const offset = anchor?.getBoundingClientRect().top;
  const scrollTop = scroller.scrollTop;
  return () => {
    const searchRoot = day?.isConnected ? day : root;
    const replacement = anchor?.isConnected ? anchor : [...searchRoot.querySelectorAll('.feed-entry, .feed-day-header')]
      .find(el => anchorContent(el) === html && el.getClientRects().length);
    scroller.scrollTop = replacement
      ? scroller.scrollTop + replacement.getBoundingClientRect().top - offset
      : scrollTop;
  };
}

// Preserve day-card shells and cover stacks; only changed content needs new bindings.
export function updateFeedContents(root, blocks, reset = false) {
  let previous = snapshots.get(root) || new Map();
  if (reset || [...previous.values()].some(record => record.node.parentNode !== root)) previous = new Map();
  const restoreScroll = captureScroll(root);
  const next = new Map(), changedRoots = [];
  let structureChanged = reset;
  if (!previous.size) root.replaceChildren();
  let cursor = root.firstElementChild;
  for (const block of blocks) {
    const old = previous.get(block.key);
    const coversChanged = JSON.stringify(old?.covers) !== JSON.stringify(block.covers);
    const sameFilterControls = old && block.key === 'header'
      && headerStructure(old.html) === headerStructure(block.html);
    let node = old?.node;
    if (!old || (old.html !== block.html && !sameFilterControls) || coversChanged) {
      if (node && block.rows) {
        if (node.className !== block.cardCls) node.className = block.cardCls;
        if (block.dayIndex === null) node.removeAttribute('data-day-index');
        else if (node.dataset.dayIndex !== String(block.dayIndex)) node.dataset.dayIndex = block.dayIndex;
        const stack = node.querySelector('.feed-day-cover-stack');
        if (block.dayIndex === null) stack?.remove();
        else if (!stack) node.prepend(parseBlock('<div class="feed-day-cover-stack"></div>'));
        else if (old.covers.some(url => !block.covers.includes(url))) stack.replaceChildren();
        if (old.rows.length !== block.rows.length || old.rows.some((row, i) => row !== block.rows[i])) {
          updateDayRows(node.querySelector('.feed-day-content'), old.rows, block.rows, changedRoots);
        }
        structureChanged = true;
      } else {
        if (node === cursor) cursor = node.nextElementSibling;
        node?.remove();
        node = parseBlock(block.html);
        changedRoots.push(node);
      }
    }
    if (node !== cursor) { root.insertBefore(node, cursor); structureChanged = true; }
    else cursor = cursor.nextElementSibling;
    next.set(block.key, { ...block, node });
  }
  for (const [key, record] of previous) if (!next.has(key)) { record.node.remove(); structureChanged = true; }
  snapshots.set(root, next);
  return { changedRoots, changed: structureChanged || changedRoots.length > 0, restoreScroll };
}
