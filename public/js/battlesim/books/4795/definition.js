import { definition as original, createQuailRoster } from '../829/definition.js';

export const definition = Object.freeze({
  ...original,
  id: 4795,
  title: "The Way of the Quail",
  language: 'en',
  controlPrefix: 'sim4795',
  buttonId: 'sim4795-btn',
  stateKey: 'sim4795',
  i18nPrefix: 'battlesim4795',
  attackPattern: /\bA\s*:\s*(-?\d+)/i,
  defencePattern: /\bD\s*:\s*(-?\d+)/i,
  accuracyPattern: /\bAcc\s*:\s*(-?\d+)/i,
});

const edition = createQuailRoster(definition.id);
export const { quailEnemyRules } = edition;
export let NPC_NAME_RULES = [];
export async function loadRoster(fetcher) {
  await edition.loadRoster(fetcher);
  NPC_NAME_RULES = edition.rules;
}
