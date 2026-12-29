// Lazy battle simulator loader. Keep battle sim modules out of the landing
// bundle; load only the simulator for the book currently opened in play view.

import {prepareBattleSimLayout, simulatorOverlay} from './layout.js';

const SUPPORTED_BATTLE_SIM_BOOKS = new Set([
  714, 4708, 715, 4709,
  705, 4697,
  558, 4653, 4662, 4664, 4668, 4674, 4676,
  4600, 4601, 4613, 4618, 4622,
  4545,
  4533,
  4568, 4566, 4564, 4563, 4561, 4557, 4575, 4573, 4570, 4567, 4565, 4562, 4560, 4558, 4556, 4554, 4527,
  4524,
  4522,
  4521,
  4519,
  4518,
  4516,
  4515,
  4513,
  4510,
  4509,
  4508,
  4507,
  4506,
  4505,
  4503,
  4502,
  4499,
  4498,
  4496,
  4494,
  4472,
  4471,
  4470,
  4469, 4467,
  4465,
  4462,
  4461,
  4459,
  4457,
  4454,
  4452,
  4450,
  4449,
  4448,
  4446,
  4444,
  4442,
  4440, 4439,
  4437, 84, 4436, 4435, 4434, 4433,
  4432, 4225, 4226, 4227, 4228, 4229, 4230, 4231, 4232, 4233, 4234, 4235, 4236, 4239, 4240, 4241, 4242, 4243, 4244, 4245, 4246, 4247, 4248, 4249, 4250, 4251, 4252, 4253, 4254, 4255, 4256, 4257, 4258, 4259, 4260, 4261, 4262, 4263, 4264, 4265, 4267, 4268, 4269, 4270, 4271, 4272, 4273, 4274, 4275, 4276, 4277, 4278, 4279, 4280, 4281, 4282, 4283, 4284, 4285, 4286, 4287, 4288, 4289, 4290, 4291, 4292, 4294, 4295, 4296, 4299, 4300, 4301, 4302, 446, 144, 445,
  70,
  2309,
  2310,
  2311,
  2312,
  3932, 3993, 3994, 4002, 4003, 4004,
  8, 32, 78, 80, 4366, 4367, 4368, 4369, 4370, 4371, 4372, 4396, 4397, 4398, 4399, 4400, 4401, 4402, 4403, 4404, 4406, 4407, 82, 4373, 4374, 4375, 4376, 4377, 4378, 4408, 4409, 4410, 4411, 4412, 4413, 4414, 4415, 4416, 4417, 1415, 4425, 4405, 4418, 4419, 4420, 4421, 4426, 4422, 4427, 4428, 4429, 1348, 4423, 4424, 4430, 4431, 83, 86, 92, 107, 108, 114, 115, 118, 122, 123, 130, 135, 154, 161, 4188, 905, 4190, 4191, 4192, 142, 4194, 4195, 4196, 4197, 4198, 4199, 4200, 4201, 4202, 4203, 4204, 4205, 4206, 4207, 4208, 4209, 4210, 4211, 4212, 4213, 4214, 4215, 4216, 4217, 4218, 4219, 4220, 4221, 4222, 4223, 4224,
  186, 193, 198, 199, 200, 201, 202, 203, 204, 205, 206, 207, 208, 209, 210,
  211, 212, 213, 214, 215, 216, 217, 218, 219, 220, 221, 222, 223, 224, 225,
  226, 227, 228, 229, 230, 231, 232, 233, 234, 235, 236, 237, 238, 239, 240,
  241, 242, 243, 244, 245, 246, 247, 248, 249, 250, 251, 252, 253, 254, 255,
  256, 257, 258, 259, 260, 261, 262, 263, 264, 265, 266, 267, 272, 273, 274, 275, 276, 278, 279,
  280, 281, 282, 283, 284, 286, 310, 311, 312, 313, 314, 315, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 370, 375, 376, 377,
  378, 388, 390, 391, 397, 398, 399, 409, 410, 412, 413, 414, 415, 416, 430, 431, 432, 433, 434, 435, 436, 437,
  438, 439, 440, 441, 442, 462, 463, 464, 465, 468, 526, 541, 661, 696, 4685, 4689, 716, 4710, 734, 739, 4727, 4728,
  740, 753, 4740, 760, 4745, 772, 4754, 781, 4762, 829, 869, 4829, 871, 4830, 877, 4834, 881, 4837, 882, 4838, 400, 401, 402, 481,
491, 486, 521, 522, 523, 524, 527, 528, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 548, 550, 551, 555, 557, 567, 570, 581, 269, 636, 644, 648, 654, 658, 2672, 663, 665, 671, 672, 674, 4303, 4304, 4305, 4306, 4307, 4308, 4309,
  675, 676, 677, 678, 679, 680, 689, 4315, 690, 4316, 700, 706, 4698, 710, 718, 722, 723, 724, 728, 4718, 735, 757, 4744, 768, 4752, 769, 773, 783, 4764, 797, 4774, 807, 808, 809, 4781, 810, 4782, 812, 4784, 817, 4788, 4795, 832, 833, 838, 4802, 856, 857, 4818, 860, 4821, 873, 2675, 891, 4839, 895, 4842, 896, 903, 2747, 904,
  906, 1285, 1286, 1287, 1288, 1290, 1291, 1292, 1293, 1294, 1295, 1296, 1297, 1298, 1299, 1300, 1301, 1302, 1303, 1362, 1436, 1437, 1438, 1439, 1440, 1441, 1442, 1444, 1445, 1449, 1453, 1454, 1455, 1456, 1457, 1467, 1468, 1469, 1470, 1471, 1472,
  1473, 1474, 1475, 1476, 1477, 1483, 1525, 1526, 1527, 1533, 1534, 1535, 1536, 1537, 1539, 1540, 1541, 1542, 1543, 1544, 1555, 1566, 1575, 1576, 1577, 1578, 1587, 1589, 1591, 1592, 1596, 1597, 1598, 1607, 1608, 1609, 1610, 1620,
  71, 592, 601, 602, 603, 731, 4721, 732, 4722, 1307, 1309, 1414, 5141, 1621, 1622, 1649, 1650, 1651, 1652, 1655, 1686, 1751, 1808, 1885, 1886, 1915, 1926, 1927, 1982, 2107, 2108, 2109, 2110, 2111, 2112, 2120, 2121, 2162, 3196, 3558, 3909, 3910, 611, 612, 613,
]);

const _loaded = new Map();
const _loading = new Map();
let _active = null;
let _showSeq = 0;
let _characterTransferHook = null;

export const supportsBattleSim = bookId => SUPPORTED_BATTLE_SIM_BOOKS.has(Number(bookId));
export function setBattleSimCharacterTransferHook(hook) { _characterTransferHook = hook; }

function renderSimulator(sim) {
  prepareBattleSimLayout(simulatorOverlay(document, sim.id));
  sim.render();
  if (_characterTransferHook?.(sim.id)) sim.render();
  prepareBattleSimLayout(simulatorOverlay(document, sim.id));
}

// Legacy panels initialize saved state only when opened. Refresh after their
// click/shortcut handlers have run, before the browser paints the character.
let _characterRefreshQueued = false;
function refreshOpenedCharacter(event) {
  const sim = _active;
  if (!sim || !_characterTransferHook || _characterRefreshQueued) return;
  if (event.type === 'click') {
    const button = document.getElementById(sim.id === 829 ? 'battlesim-btn' : `sim${sim.id}-btn`);
    if (!button?.contains(event.target)) return;
  } else if (event.code !== 'KeyS') return;
  _characterRefreshQueued = true;
  queueMicrotask(() => {
    _characterRefreshQueued = false;
    if (_active === sim) renderSimulator(sim);
  });
}
document.addEventListener?.('click', refreshOpenedCharacter, true);
document.addEventListener?.('keydown', refreshOpenedCharacter, true);

function _hideActiveBattleSimOnly() {
  _active?.setVisible(false);
  _active = null;
}

async function _loadBattleSim(id) {
  const numericId = Number(id);
  if (!SUPPORTED_BATTLE_SIM_BOOKS.has(numericId)) return null;
  if (_loaded.has(numericId)) return _loaded.get(numericId);
  if (_loading.has(numericId)) return _loading.get(numericId);

  // Concurrent requests must share initialization, not just the module import.
  const pending = (async () => {
    if ([558, 4653, 4662, 4664, 4668, 4674, 4561, 4557, 186, 200, 201, 205, 206, 207, 208, 210, 213, 214, 234, 236, 4214, 240, 4218, 267, 286, 4533, 326, 327, 328, 329, 330, 331, 332, 333, 334, 335, 336, 337, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 348, 349, 388, 390, 391, 397, 398, 399, 400, 401, 402, 409, 410, 412, 430, 431, 432, 433, 434, 435, 436, 437, 438, 439, 440, 441, 462, 464, 468, 521, 522, 523, 524, 527, 4277, 528, 4278, 4279, 4280, 4281, 4282, 4283, 4284, 4285, 4286, 4287, 4288, 529, 530, 531, 532, 533, 534, 535, 536, 537, 539, 548, 4290, 4291, 550, 551, 4292, 4294, 4295, 4296, 4299, 4300, 555, 557, 567, 570, 581, 269, 636, 644, 648, 654, 658, 2672, 663, 665, 671, 672, 674, 4303, 4304, 4305, 4306, 4307, 4308, 4309, 675, 676, 677, 678, 679, 680, 689, 4315, 690, 4316, 696, 4685, 4689, 700, 706, 4698, 710, 716, 4710, 718, 722, 723, 724, 728, 4718, 735, 753, 4740, 757, 4744, 760, 4745, 768, 4752, 769, 772, 4754, 773, 783, 4764, 797, 4774, 807, 808, 809, 4781, 810, 4782, 812, 4784, 817, 4788, 829, 4795, 832, 833, 838, 4802, 856, 857, 4818, 860, 4821, 869, 4829, 871, 4830, 873, 2675, 877, 4834, 881, 4837, 882, 4838, 891, 4839, 895, 4842, 896, 903, 2747, 904, 906, 71, 592, 601, 602, 603, 731, 4721, 732, 4722, 3196].includes(numericId)) {
      const { prepareRosterData } = await import('./roster-data.js');
      await prepareRosterData(numericId);
    }
    const { loadBattleSimTranslations } = await import('../i18n/battlesim.js');
    await loadBattleSimTranslations(numericId);
    const mod = await import(`./battlesim${numericId}.js`);
    await mod.loadData?.();
    const sim = { init: mod.init, render: mod.render, setVisible: mod.setVisible };
    if (typeof sim.init !== 'function' ||
        typeof sim.render !== 'function' ||
        typeof sim.setVisible !== 'function') {
      throw new Error(`Battle sim ${numericId} has an invalid export shape`);
    }
    sim.init();
    prepareBattleSimLayout(simulatorOverlay(document, numericId));
    _loaded.set(numericId, sim);
    return sim;
  })();
  _loading.set(numericId, pending);
  try {
    return await pending;
  } finally {
    _loading.delete(numericId);
  }
}

export function hideActiveBattleSim() {
  _showSeq++;
  _hideActiveBattleSimOnly();
}

export async function showBattleSimForBook(bookId) {
  const seq = ++_showSeq;
  const numericId = Number(bookId);
  if (_active?.id !== numericId) _hideActiveBattleSimOnly();
  let sim = null;
  try {
    sim = await _loadBattleSim(numericId);
  } catch (err) {
    console.warn(`Battle sim ${numericId} failed to load`, err);
    return;
  }
  if (seq !== _showSeq) return;
  if (!sim) return;
  sim.id = numericId;
  _active = sim;
  sim.setVisible(true);
  renderSimulator(sim);
}

export function renderActiveBattleSim() {
  if (_active) renderSimulator(_active);
}
