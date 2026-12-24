export const RULE_VERSION = 1;
export const SHIPS = Object.freeze({
  large: { speed: 10, manoeuvre: 10, durability: 100, cargo: 200 },
  medium: { speed: 12, manoeuvre: 10, durability: 80, cargo: 160 },
  small: { speed: 16, manoeuvre: 16, durability: 60, cargo: 120 },
});
export const ARCS = Object.freeze({
  bow: { power: [6, 4, 2], range: [6, 4, 2], cost: 1 },
  fore: { power: [12, 8, 6], range: [8, 6, 6], cost: 1 },
  broadside: { power: [24, 16, 12], range: [8, 6, 6], cost: 2 },
  aft: { power: [18, 12, 8], range: [8, 6, 6], cost: 1 },
  stern: { power: [8, 6, 4], range: [6, 4, 4], cost: 1 },
});
export const TACTICS = Object.freeze([95, 56, 66, 76, 86, 67, 77, 57, 96, 97]);
export const SHOT_LIMITS = Object.freeze({ 95: 2, 56: null, 66: 2, 76: 2, 86: 2, 67: 2, 77: 1, 57: 1, 96: 2, 97: 1 });
