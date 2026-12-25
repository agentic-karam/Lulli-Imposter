/** Shared by the server and the screens. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 40;
export const MAX_ROUNDS = 8;
export const IMPOSTER_WINS_AT = 4;

/** One round per player, up to 8. */
export const maxRounds = (playerCount: number) => Math.min(MAX_ROUNDS, playerCount);

/**
 * Two players go per vote. With 2 to 4 players the round already starts at the "imposter
 * wins" size, so it is a single vote for one person: catch them, or they win.
 */
export const votedOutPerVote = (playerCount: number) => (playerCount <= IMPOSTER_WINS_AT ? 1 : 2);
