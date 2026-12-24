import { createRosterLoader } from '../../roster-data.js';

export const definition = Object.freeze({
  id: 4718, title: "The Golden Galleon vs the Jolly Roger",
  language: 'en', diagramExtension: 'jpg',
  family: 'golden-galleon', stateKey: 'sim4718', i18nPrefix: 'battlesim4718',
});

export { RULE_VERSION, SHIPS, ARCS, TACTICS, SHOT_LIMITS } from '../../engines/golden-galleon/rules.js';

export let PIRATES = Object.freeze({});
export const loadRoster = createRosterLoader(definition.id, 'PIRATES', entries => {
  PIRATES = Object.freeze(Object.fromEntries(entries.map(({key, profile}) => [key, profile])));
});
export const DIAGRAMS = Object.freeze({
  56: '0343788e8b9fec0ac50df53e8932d503d63ba94c1b040fe19bef333040931351',
  57: '98922f05a424680004e23a16f871c8c00df748558d77a3f1a7b7d374ea80513d',
  66: 'ec8a3fde226fad4d770b1a37b2e6b9d1ed2a5a6321270d420be92934db05b40f',
  67: '6dc41ebfd15c6340f18d6f565bb78799b9239b41cbef42db62a409d5a2dc6fb8',
  76: '43c1dd39a831dbd3525c610aa775c24a6f2466c8fa9e1459fb4a387eb7a1c0c4',
  77: 'e1754e6ac60ad269c14ec3eaafba4cb2e5a7c8012fd70e4c2c6835dac099507a',
  86: 'cdf0cbbe0e1a278c0002622fdd5a66068f673918b281bae9e2d0cab0325989c9',
  87: '64d9ef10c3931466903e19dafb9cafab78acabb016e71bda2343ee8dcec4aa6b',
  95: 'c9342829a488521b62f78e7ef62f096fb3b81ba32f2da964f6be86aad1ec1bbe',
  96: '0315d920e2701b2f89048602daf681b51b075a7dfcd2fcfebed9724f04ba0c14',
  97: '0428822cf951e41970a0f7b728d1a41c6529002fb64787708536e9756c93b6ab',
});
