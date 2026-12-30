'use strict';

// Mandatory seasonal XP bonuses, determined by the server's Sofia calendar.
const { liveSeasons } = require('./season-selection');
const { seasonalContributionEligible } = require('./db/seasonal-contributions');
const { isPartyXpContext } = require('./seasonal-party-context');

function seasonalXpSeasons(event, date = new Date(), context = null) {
  // Job progress counts actions. Wildcards and party boosts apply to earned XP only.
  if (event === 'job_xp') return [];
  if (context && !seasonalContributionEligible(context.db, event, context.ref)) return [];
  return liveSeasons(date)
    .filter(season => season.xpMultiplier > 1 && (season.xpEvents.includes('*')
      || season.xpEvents.includes(event) || (season.partyXpEvents && isPartyXpContext(context))));
}

function seasonalXpMultiplier(event, date = new Date(), context = null) {
  // Preview preferences never reach this path. Overlapping bonuses do not multiply.
  return Math.max(1, ...seasonalXpSeasons(event, date, context).map(season => Math.max(
    season.xpMultipliers?.[event] ?? season.xpMultiplier,
    season.partyXpEvents && isPartyXpContext(context) ? season.partyXpMultiplier ?? season.xpMultiplier : 1
  )));
}

module.exports = { seasonalXpMultiplier, seasonalXpSeasons };
