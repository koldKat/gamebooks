// Mobile battle-sim dispatcher. Mirrors desktop's lazy loading: no battle sim
// module is imported until the reader opens the simulator for the current book.

import {prepareBattleSimLayout, simulatorOverlay} from '../../js/battlesim/layout.js';

const SUPPORTED_BATTLE_SIM_BOOKS = new Set([
  4225, 4226, 4227, 4228, 4229, 4230, 4231, 4232, 4233, 4234, 4235, 4236, 4239, 4240, 4241, 4242, 4243, 4244, 4245, 4246, 4247, 4248, 4249, 4250, 4251, 4252, 4253, 4254, 4255, 4256, 4257, 4258, 4259, 4260, 4261, 4262, 4263, 4264, 4265, 4267, 4268, 4269, 4270, 4271, 446, 144, 445,
  70,
  2309,
  2310,
  2311,
  2312,
  3932, 3993, 3994, 4002, 4003, 4004,
  8, 32, 78, 80, 82, 83, 86, 92, 107, 108, 114, 115, 118, 122, 123, 130, 135, 154, 161, 4188, 905, 4190, 4191, 4192, 142, 4194, 4195, 4196, 4197, 4198, 4199, 4200, 4201, 4202, 4203, 4204, 4205, 4206, 4207, 4208, 4209, 4210, 4211, 4212, 4213, 4214, 4215, 4216, 4217, 4218, 4219, 4220, 4221, 4222, 4223, 4224,
  186, 193, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210,
  211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225,
  226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240,
  241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255,
  256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 272, 273, 274, 275, 276, 278, 279,
  280, 281, 282, 283, 284, 286, 310, 311, 312, 313, 314, 315, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 370, 375, 376, 377,
  378, 388, 390, 391, 397, 398, 399, 409, 410, 412, 413, 414, 415, 416, 430, 431, 432, 433, 434, 435, 436, 437,
  438, 439, 440, 441, 442, 462, 463, 464, 465, 468, 526, 541, 661, 696, 716, 734, 739,
  740, 753, 760, 772, 781, 829, 869, 871, 877, 881, 882, 400, 401, 402, 481,
491, 486, 521, 522, 523, 524, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 548, 550, 551, 555, 557, 567, 570, 581, 636, 644, 648, 654, 658, 663, 665, 671, 672, 674,
  675, 676, 677, 678, 679, 680, 689, 690, 700, 706, 710, 718, 722, 723, 724, 728, 735, 757, 768, 769, 773, 783, 797, 807, 808, 809, 810, 812, 817, 832, 833, 838, 856, 857, 860, 873, 891, 895, 896, 903, 904,
  906, 1285, 1286, 1287, 1288, 1290, 1291, 1292, 1293, 1294, 1295, 1296, 1297, 1298, 1299, 1300, 1301, 1302, 1303, 1362, 1436, 1437, 1438, 1439, 1440, 1441, 1442, 1444, 1445, 1449, 1453, 1454, 1455, 1456, 1457, 1467, 1468, 1469, 1470, 1471, 1472,
  1473, 1474, 1475, 1476, 1477, 1483, 1525, 1526, 1527, 1533, 1534, 1535, 1536, 1537, 1539, 1540, 1541, 1542, 1543, 1544, 1555, 1566, 1575, 1576, 1577, 1578, 1587, 1589, 1591, 1592, 1596, 1597, 1598, 1607, 1608, 1609, 1610, 1620,
  592, 601, 602, 603, 731, 732, 1307, 1309, 1414, 1621, 1622, 1649, 1650, 1651, 1652, 1655, 1686, 1751, 1808, 1885, 1886, 1915, 1926, 1927, 1982, 2107, 2108, 2109, 2110, 2111, 2112, 2120, 2121, 2162, 3196, 3558, 3909, 3910, 611, 612, 613,
]);

const _initialized = new Set();

function _triggerButtonId(bookId) {
  if (bookId === 829) return 'battlesim-btn';
  if (bookId === 8) return 'sim8-btn';
  return `sim${bookId}-btn`;
}

export function hasSim(bookId) {
  return SUPPORTED_BATTLE_SIM_BOOKS.has(Number(bookId));
}

export async function openSimForBook(bookId) {
  const id = Number(bookId);
  if (!SUPPORTED_BATTLE_SIM_BOOKS.has(id)) return;

  if ([186, 200, 201, 205, 206, 207, 208, 210, 213, 214, 234, 236, 4214, 240, 4218, 267, 286, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 388, 390, 391, 397, 398, 399, 400, 401, 402, 409, 410, 412, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 462, 464, 468, 521, 522, 523, 524, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 548, 550, 551, 555, 557, 567, 570, 581, 636, 644, 648, 654, 658, 663, 665, 671, 672, 674, 675, 676, 677, 678, 679, 680, 689, 690, 696, 700, 706, 710, 716, 718, 722, 723, 724, 728, 735, 753, 757, 760, 768, 769, 772, 773, 783, 797, 807, 808, 809, 810, 812, 817, 829, 832, 833, 838, 856, 857, 860, 869, 871, 873, 877, 881, 882, 891, 895, 896, 903, 904, 906, 592, 601, 602, 603, 731, 732, 3196].includes(id)) {
    const { prepareRosterData } = await import('../../js/battlesim/roster-data.js');
    await prepareRosterData(id);
  }
  const { loadBattleSimTranslations } = await import('../../js/i18n/battlesim.js');
  await loadBattleSimTranslations(id);
  const mod = await import(`../../js/battlesim/battlesim${id}.js`);
  await mod.loadData?.();
  if (!_initialized.has(id)) {
    const init = mod.init;
    if (typeof init !== 'function') throw new Error(`Battle sim ${id} has no mobile init export`);
    init();
    prepareBattleSimLayout(simulatorOverlay(document, id));
    _initialized.add(id);
  }
  prepareBattleSimLayout(simulatorOverlay(document, id));
  document.getElementById(_triggerButtonId(id))?.click();
  // A journey may have arrived on desktop before this panel was ever opened.
  const core = await import('../../js/core/state.js');
  const run = core.currentPlaythrough();
  if (run?.openWorldPendingCharacter?.bookId === id) {
    const { applyPendingSimulatorCharacter } = await import('../../js/battlesim/travel-character.js');
    if (core.currentBookId === id && core.currentPlaythrough() === run && applyPendingSimulatorCharacter(run, id)) {
      mod.render?.();
      await core.saveState();
    }
  }
}
