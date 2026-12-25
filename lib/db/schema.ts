import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const gameStatus = pgEnum("game_status", ["lobby", "active", "finished"]);
export const roundStatus = pgEnum("round_status", ["live", "finished", "void"]);
export const roundOutcome = pgEnum("round_outcome", ["caught", "escaped"]);
export const slotStatus = pgEnum("slot_status", ["pending", "used", "void"]);
export const cardRole = pgEnum("card_role", ["player", "imposter"]);

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const games = pgTable("games", {
  id: uuid("id").primaryKey().defaultRandom(),
  code: text("code").notNull().unique(),
  /** Client-generated key: retrying "new game" returns the same game. */
  requestId: uuid("request_id").notNull().unique(),
  status: gameStatus("status").notNull().default("lobby"),
  totalRounds: integer("total_rounds").notNull().default(8),
  nextGameId: uuid("next_game_id").references((): AnyPgColumn => games.id),
  createdAt: createdAt(),
});

export const players = pgTable(
  "players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    nameKey: text("name_key").notNull(),
    /** SHA-256 of the cookie token. The raw token is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    isHost: boolean("is_host").notNull().default(false),
    /** Goes up each time the seat moves to another browser, so everyone gets told. */
    seatMoves: integer("seat_moves").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [unique("players_game_name").on(t.gameId, t.nameKey)],
);

export const words = pgTable("words", {
  id: serial("id").primaryKey(),
  word: text("word").notNull().unique(),
  category: text("category").notNull(),
});

/** SECRET. The imposter draw. Never select this for a response. */
export const schedule = pgTable(
  "schedule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    position: integer("position").notNull(),
    imposterId: uuid("imposter_id").notNull().references(() => players.id),
    wordId: integer("word_id").notNull().references(() => words.id),
    status: slotStatus("status").notNull().default("pending"),
  },
  (t) => [
    unique("schedule_game_position").on(t.gameId, t.position),
    unique("schedule_game_word").on(t.gameId, t.wordId),
    // A voided imposter may come back, but nobody holds two counting slots.
    uniqueIndex("schedule_game_imposter").on(t.gameId, t.imposterId).where(sql`${t.status} <> 'void'`),
  ],
);

export const rounds = pgTable(
  "rounds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id").notNull().references(() => games.id, { onDelete: "cascade" }),
    /** Every round attempt, voided ones included. */
    seq: integer("seq").notNull(),
    /** Round number people see. A voided round is replayed under the same number. */
    number: integer("number").notNull(),
    status: roundStatus("status").notNull().default("live"),
    subRound: integer("sub_round").notNull().default(1),
    outcome: roundOutcome("outcome"),
    /** SECRET until status = finished. */
    slotId: uuid("slot_id").notNull().unique().references(() => schedule.id),
    createdAt: createdAt(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    unique("rounds_game_seq").on(t.gameId, t.seq),
    uniqueIndex("rounds_one_live").on(t.gameId).where(sql`${t.status} = 'live'`),
  ],
);

/** SECRET. What each phone shows. Only ever read for the requesting player. */
export const roundCards = pgTable(
  "round_cards",
  {
    roundId: uuid("round_id").notNull().references(() => rounds.id, { onDelete: "cascade" }),
    playerId: uuid("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    role: cardRole("role").notNull(),
    /** The word for players, the category for the imposter. */
    content: text("content").notNull(),
    /** Set when the seat is claimed from a new browser mid-round, so nobody can peek by claiming. */
    locked: boolean("locked").notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.roundId, t.playerId] }),
    uniqueIndex("cards_one_imposter").on(t.roundId).where(sql`${t.role} = 'imposter'`),
  ],
);

export const eliminations = pgTable(
  "eliminations",
  {
    roundId: uuid("round_id").notNull().references(() => rounds.id, { onDelete: "cascade" }),
    playerId: uuid("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    subRound: integer("sub_round").notNull(),
  },
  (t) => [primaryKey({ columns: [t.roundId, t.playerId] })],
);

export const payouts = pgTable(
  "payouts",
  {
    roundId: uuid("round_id").notNull().references(() => rounds.id, { onDelete: "cascade" }),
    playerId: uuid("player_id").notNull().references(() => players.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.roundId, t.playerId] }),
    index("payouts_player").on(t.playerId),
    check("payouts_range", sql`${t.amount} between 0 and 24`),
  ],
);
