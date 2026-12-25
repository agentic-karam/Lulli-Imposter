/** Shapes sent to phones. Nothing about a live round's secrets belongs in here. */
export type PlayerView = { id: string; name: string; isHost: boolean; total: number; seatMoves: number };

export type RoundResult = {
  id: string;
  seq: number;
  number: number;
  outcome: "caught" | "escaped";
  imposterId: string;
  word: string;
  category: string;
  eliminated: { playerId: string; subRound: number }[];
  payouts: { playerId: string; amount: number }[];
};

export type HistoryEntry = { status: "finished"; result: RoundResult } | { status: "void"; id: string; number: number };

export type GameState = {
  game: { id: string; code: string; status: "lobby" | "active" | "finished"; totalRounds: number; nextCode: string | null };
  isHost: boolean;
  me: { id: string; name: string } | null;
  players: PlayerView[];
  live: { id: string; number: number; subRound: number; eliminatedIds: string[] } | null;
  /** Number of round attempts so far. Sent back with "start round" so retries apply once. */
  lastSeq: number;
  finishedRounds: number;
  history: HistoryEntry[];
};

/** Only ever returned to the player who holds it. */
export type CardView =
  | { roundId: string; locked: false; role: "player" | "imposter"; content: string }
  /** The seat moved to a new browser during this round. The card is back next round. */
  | { roundId: string; locked: true };

/** What someone without a seat gets. */
export type GuestView = { code: string; status: "lobby" | "active" | "finished"; seats: { id: string; name: string }[] };
