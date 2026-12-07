// Tunables copied from the Unity scene's Inspector values (not the C# defaults).

// The round count and the debate timer are menu settings now (store.ts DEFAULT_SETTINGS); the game
// no longer ends early at 500 points (Unity: 3 rounds or 500, whichever came first).
export const CONFIG = {
  minPlayers: 3,
  maxPlayers: 8,
  maxNameLength: 12,
  startingShuffles: 3,
  seriousness: 2,

  // VotingController
  finalPlacePoints: [100, 75, 50],
  localVotePoints: [3, 2, 1],
  metricPoints: 35,

  // AccusationController
  incorrectPenalty: 20,
} as const
