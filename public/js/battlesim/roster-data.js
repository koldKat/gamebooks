export async function loadRosterDataset(bookId, dataset, fetcher, legacyDecoder) {
  if (!Number.isSafeInteger(bookId) || bookId < 1 || typeof dataset !== 'string' || typeof fetcher !== 'function') throw new TypeError('Invalid roster request');
  const response = await fetcher(`/api/books/${bookId}/enemies`);
  if (!response.ok) throw new Error('Could not load the book roster');
  const rows = await response.json();
  if (!Array.isArray(rows)) throw new TypeError('Invalid enemy response');
  const entries = new Map();
  for (const row of rows) {
    const stats = row.stats;
    if (stats?.schemaVersion !== 1 || stats.dataset !== dataset) continue;
    if (!Number.isSafeInteger(stats.entryIndex) || stats.entryIndex < 0 || !stats.entry ||
        !Number.isSafeInteger(stats.slot) || stats.slot < 0 || !Number.isSafeInteger(stats.partCount) || stats.slot >= stats.partCount) throw new TypeError('Invalid roster metadata');
    const signature = JSON.stringify(stats.entry);
    if (!entries.has(stats.entryIndex)) entries.set(stats.entryIndex, { entry: stats.entry, signature, count: stats.partCount, slots: new Set() });
    const group = entries.get(stats.entryIndex);
    if (group.signature !== signature || group.count !== stats.partCount || group.slots.has(stats.slot)) throw new TypeError('Conflicting roster metadata');
    group.slots.add(stats.slot);
  }
  if (entries.size) {
    for (const entry of entries.values()) if (entry.slots.size !== entry.count) throw new TypeError('Incomplete roster metadata');
    return [...entries].sort(([a],[b])=>a-b).map(([,group])=>structuredClone(group.entry));
  }
  // Compatibility for a running server that still returns the original enemy
  // fields. The caller supplies identity mapping, never fallback combat stats.
  const legacy = legacyDecoder ? rows.map(legacyDecoder).filter(Boolean) : [];
  if (!legacy.length) {
    const error = new Error('The book roster has not been installed');
    error.code = 'ROSTER_NOT_INSTALLED';
    throw error;
  }
  return legacy;
}

export function createRosterLoader(bookId, dataset, install) {
  let ready = false, pending;
  return function load(fetcher) {
    if (ready) return Promise.resolve();
    if (!pending) pending = loadRosterDataset(bookId, dataset, fetcher).then(rows => {
      install(rows);
      ready = true;
    }).finally(() => { pending = null; });
    return pending;
  };
}

export async function prepareRosterData(bookId) {
  if (![558, 4653, 4662, 4664, 4668, 4674, 4561, 4557, 186, 200, 201, 205, 206, 207, 208, 210, 213, 214, 234, 236, 4214, 240, 4218, 267, 286, 4533, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 388, 390, 391, 397, 398, 399, 400, 401, 402, 409, 410, 412, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 462, 464, 468, 521, 522, 523, 524, 527, 4277, 528, 4278, 4279, 4280, 4281, 4282, 4283, 4284, 4285, 4286, 4287, 4288, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 548, 4290, 4291, 550, 551, 4292, 4294, 4295, 4296, 4299, 4300, 555, 557, 567, 570, 581, 269, 636, 644, 648, 654, 658, 2672, 663, 665, 671, 672, 674, 4303, 4304, 4305, 4306, 4307, 4308, 4309, 675, 676, 677, 678, 679, 680, 689, 4315, 690, 4316, 696, 4685, 4689, 700, 706, 4698, 710, 716, 4710, 718, 722, 723, 724, 728, 4718, 735, 753, 4740, 757, 4744, 760, 4745, 768, 4752, 769, 772, 4754, 773, 783, 4764, 797, 4774, 807, 808, 809, 4781, 810, 4782, 812, 4784, 817, 4788, 829, 4795, 832, 833, 838, 4802, 856, 857, 4818, 860, 4821, 869, 4829, 871, 4830, 873, 2675, 877, 4834, 881, 4837, 882, 4838, 891, 4839, 895, 4842, 896, 903, 2747, 904, 906, 71, 592, 601, 602, 603, 731, 4721, 732, 4722, 3196].includes(bookId)) return;
  const [{ apiFetch }, { loadRoster }] = await Promise.all([
    import('../core/state.js'), import(`./books/${bookId}/definition.js`),
  ]);
  await loadRoster(apiFetch);
}
