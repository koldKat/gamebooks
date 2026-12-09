import { registerTranslations } from './runtime.js';

const pending = new Map();
const failures = new Map();
const BULGARIAN_BOOKS = new Set([8, 32, 481, 486, 491, 570, 644, 648, 654, 658, 661, 663, 665, 671, 672, 700, 706, 710, 718, 722, 723, 724, 728, 731, 732, 734, 735, 757, 768, 769, 773, 783, 797, 807, 808, 809, 810, 812, 817, 832, 833, 838, 856, 857, 860, 873, 891, 895, 896, 903, 904, 906, 3196]);

BULGARIAN_BOOKS.add(413);
BULGARIAN_BOOKS.add(1307);
BULGARIAN_BOOKS.add(1309);
BULGARIAN_BOOKS.add(1414);
BULGARIAN_BOOKS.add(3558);
BULGARIAN_BOOKS.add(3909);
BULGARIAN_BOOKS.add(3910);
BULGARIAN_BOOKS.add(3993);
BULGARIAN_BOOKS.add(3994);
BULGARIAN_BOOKS.add(4002);
BULGARIAN_BOOKS.add(4003);
BULGARIAN_BOOKS.add(4004);
BULGARIAN_BOOKS.add(4188);
BULGARIAN_BOOKS.add(905);
BULGARIAN_BOOKS.add(4190);
BULGARIAN_BOOKS.add(4191);
BULGARIAN_BOOKS.add(4192);
BULGARIAN_BOOKS.add(142);
BULGARIAN_BOOKS.add(4194);
BULGARIAN_BOOKS.add(4195);
BULGARIAN_BOOKS.add(4196);
BULGARIAN_BOOKS.add(4197);
BULGARIAN_BOOKS.add(4198);
BULGARIAN_BOOKS.add(4199);
BULGARIAN_BOOKS.add(4200);
BULGARIAN_BOOKS.add(4201);
BULGARIAN_BOOKS.add(4202);
BULGARIAN_BOOKS.add(4203);
BULGARIAN_BOOKS.add(4204);
BULGARIAN_BOOKS.add(4205);
BULGARIAN_BOOKS.add(4206);
BULGARIAN_BOOKS.add(4207);
BULGARIAN_BOOKS.add(4208);
BULGARIAN_BOOKS.add(4209);
BULGARIAN_BOOKS.add(4210);
BULGARIAN_BOOKS.add(4211);
BULGARIAN_BOOKS.add(4212);
BULGARIAN_BOOKS.add(4213);
BULGARIAN_BOOKS.add(4214);
BULGARIAN_BOOKS.add(4215);
BULGARIAN_BOOKS.add(4216);
BULGARIAN_BOOKS.add(4217);
BULGARIAN_BOOKS.add(4218);
BULGARIAN_BOOKS.add(4219);
BULGARIAN_BOOKS.add(4220);
BULGARIAN_BOOKS.add(4221);
BULGARIAN_BOOKS.add(4222);
BULGARIAN_BOOKS.add(4223);
BULGARIAN_BOOKS.add(4224);
BULGARIAN_BOOKS.add(4225);
BULGARIAN_BOOKS.add(4226);
BULGARIAN_BOOKS.add(4227);
BULGARIAN_BOOKS.add(4228);
BULGARIAN_BOOKS.add(4229);
BULGARIAN_BOOKS.add(4230);
BULGARIAN_BOOKS.add(4231);
BULGARIAN_BOOKS.add(4232);
BULGARIAN_BOOKS.add(4233);
BULGARIAN_BOOKS.add(4234);
BULGARIAN_BOOKS.add(4235);

export function loadBattleSimTranslations(bookId) {
  const id = Number(bookId);
  if (!Number.isSafeInteger(id) || id <= 0) return Promise.reject(new Error('Invalid simulator ID'));
  if (pending.has(id)) return pending.get(id);
  // Browsers cache failed module URLs; a retry needs a fresh URL.
  const attempt = failures.get(id) || 0;
  const suffix = attempt ? `?retry=${attempt}` : '';
  const language = BULGARIAN_BOOKS.has(id) ? 'bg' : 'en';
  const loading = import(`./${language}/battlesim/battlesim${id}.js${suffix}`).then(module => {
    registerTranslations(module.default);
    failures.delete(id);
  }).catch(error => {
    pending.delete(id);
    failures.set(id, attempt + 1);
    throw error;
  });
  pending.set(id, loading);
  return loading;
}
