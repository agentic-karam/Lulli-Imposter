import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/lib/db";
import { eliminations, games, payouts, players, roundCards, rounds, schedule, words } from "@/lib/db/schema";
import {
  computePayouts,
  drawImposters,
  resolveOutcome,
  shuffle,
} from "./rules";
import { MAX_PLAYERS, MAX_ROUNDS, maxRounds, MIN_PLAYERS, votedOutPerVote } from "./limits";
import type { CardView, GameState, HistoryEntry } from "./types";

export class GameError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Game = typeof games.$inferSelect;
export type Player = typeof players.$inferSelect;
/** applied = false means a retry of something that already happened. */
export type Applied = { applied: boolean };

const CODE_LETTERS = "BCDFGHJKLMNPQRSTVWXZ";
const newCode = () => Array.from({ length: 5 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");

export async function findGame(db: Db | Tx, code: string): Promise<Game> {
  const [game] = await db.select().from(games).where(eq(games.code, code.toUpperCase()));
  if (!game) throw new GameError(404, "We can't find that game. Check the code.");
  return game;
}

export const CHANNEL = "lulli_game";
/** Tells every server instance that a game changed. Sent on commit, and carries only the game id. */
const announce = (tx: Tx, gameId: string) => tx.execute(sql`select pg_notify(${CHANNEL}, ${gameId})`);

/** Every write takes this lock first, so concurrent calls for one game run one at a time. */
async function lockGame(tx: Tx, code: string): Promise<Game> {
  const [game] = await tx.select().from(games).where(eq(games.code, code.toUpperCase())).for("update");
  if (!game) throw new GameError(404, "We can't find that game. Check the code.");
  return game;
}

async function liveRound(tx: Tx, gameId: string) {
  const [round] = await tx.select().from(rounds).where(and(eq(rounds.gameId, gameId), eq(rounds.status, "live")));
  return round;
}

export async function createGame(db: Db, input: { requestId: string; previousCode?: string }) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(724001)`);
    const [existing] = await tx.select().from(games).where(eq(games.requestId, input.requestId));
    if (existing) return { code: existing.code };

    const previous = input.previousCode ? await lockGame(tx, input.previousCode) : null;
    if (previous?.nextGameId) {
      const [next] = await tx.select().from(games).where(eq(games.id, previous.nextGameId));
      return { code: next.code };
    }

    let code = newCode();
    while ((await tx.select({ id: games.id }).from(games).where(eq(games.code, code))).length) code = newCode();
    const [game] = await tx.insert(games).values({ code, requestId: input.requestId, totalRounds: MAX_ROUNDS }).returning();

    if (previous) {
      const live = await liveRound(tx, previous.id);
      if (live) await tx.update(rounds).set({ status: "void", endedAt: new Date() }).where(eq(rounds.id, live.id));
      await tx.update(games).set({ status: "finished", nextGameId: game.id }).where(eq(games.id, previous.id));
      await announce(tx, previous.id);
    }
    return { code: game.code };
  });
}

export async function joinGame(db: Db, code: string, input: { name: string; tokenHash: string; isHost: boolean }) {
  const name = input.name.normalize("NFKC").replace(/\s+/g, " ").trim();
  const nameKey = name.toLowerCase();
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    if (game.status !== "lobby") throw new GameError(409, "This game has already started, so the lobby is locked.");
    const roster = await tx.select({ key: players.nameKey }).from(players).where(eq(players.gameId, game.id));
    if (roster.some((p) => p.key === nameKey)) throw new GameError(409, "That name is taken. Try another one.");
    if (roster.length >= MAX_PLAYERS) throw new GameError(409, "This game is full.");
    const [player] = await tx
      .insert(players)
      .values({ gameId: game.id, name, nameKey, tokenHash: input.tokenHash, isHost: input.isHost })
      .returning({ id: players.id, name: players.name });
    await announce(tx, game.id);
    return player;
  });
}

/**
 * Takes a seat back from a browser that lost its cookie, at any point in the game.
 * The old browser is signed out, everyone is told, and the live round's card stays
 * locked: otherwise claiming someone's name would be a way to read their card.
 */
export async function reclaimSeat(db: Db, code: string, input: { playerId: string; tokenHash: string }) {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    const [player] = await tx
      .update(players)
      .set({ tokenHash: input.tokenHash, seatMoves: sql`${players.seatMoves} + 1` })
      .where(and(eq(players.gameId, game.id), eq(players.id, input.playerId)))
      .returning({ id: players.id, name: players.name });
    if (!player) throw new GameError(404, "That player isn't in this game.");
    const live = await liveRound(tx, game.id);
    if (live)
      await tx
        .update(roundCards)
        .set({ locked: true })
        .where(and(eq(roundCards.roundId, live.id), eq(roundCards.playerId, player.id)));
    await announce(tx, game.id);
    return player;
  });
}

/** Names only, for the "that's me" list on the join screen. */
export const listSeats = (db: Db, gameId: string) =>
  db
    .select({ id: players.id, name: players.name })
    .from(players)
    .where(eq(players.gameId, gameId))
    .orderBy(asc(players.createdAt), asc(players.id));

export async function removePlayer(db: Db, code: string, playerId: string): Promise<Applied> {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    if (game.status !== "lobby") throw new GameError(409, "Players can't be removed once the game has started.");
    const gone = await tx
      .delete(players)
      .where(and(eq(players.gameId, game.id), eq(players.id, playerId)))
      .returning({ id: players.id });
    await announce(tx, game.id);
    return { applied: gone.length > 0 };
  });
}

async function drawWords(tx: Tx, gameId: string, count: number): Promise<number[]> {
  const used = tx.select({ id: schedule.wordId }).from(schedule).where(eq(schedule.gameId, gameId));
  const pool = await tx.select({ id: words.id }).from(words).where(notInArray(words.id, used));
  if (pool.length < count) throw new GameError(409, "There aren't enough unused words left.");
  return shuffle(pool.map((w) => w.id)).slice(0, count);
}

/** Locks the lobby, draws the secret schedule and deals round 1. */
export async function startGame(db: Db, code: string, totalRounds: number): Promise<Applied> {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    if (game.status !== "lobby") return { applied: false };
    const roster = await tx.select({ id: players.id }).from(players).where(eq(players.gameId, game.id));
    if (roster.length < MIN_PLAYERS) throw new GameError(400, `You need at least ${MIN_PLAYERS} players to start.`);
    const max = maxRounds(roster.length);
    if (totalRounds > max) throw new GameError(400, `With ${roster.length} players you can play up to ${max} rounds.`);

    const imposters = drawImposters(roster.map((p) => p.id), totalRounds);
    const wordIds = await drawWords(tx, game.id, totalRounds);
    await tx.insert(schedule).values(
      imposters.map((imposterId, i) => ({ gameId: game.id, position: i + 1, imposterId, wordId: wordIds[i] })),
    );
    await tx.update(games).set({ status: "active", totalRounds }).where(eq(games.id, game.id));
    await dealRound(tx, game.id, 1, 1);
    return { applied: true };
  });
}

async function dealRound(tx: Tx, gameId: string, seq: number, number: number) {
  const [slot] = await tx
    .select({ id: schedule.id, imposterId: schedule.imposterId, word: words.word, category: words.category })
    .from(schedule)
    .innerJoin(words, eq(words.id, schedule.wordId))
    .where(and(eq(schedule.gameId, gameId), eq(schedule.status, "pending")))
    .orderBy(asc(schedule.position))
    .limit(1);
  if (!slot) throw new GameError(409, "All the rounds have been played.");
  await tx.update(schedule).set({ status: "used" }).where(eq(schedule.id, slot.id));
  await announce(tx, gameId);
  const [round] = await tx.insert(rounds).values({ gameId, seq, number, slotId: slot.id }).returning({ id: rounds.id });
  const roster = await tx.select({ id: players.id }).from(players).where(eq(players.gameId, gameId));
  await tx.insert(roundCards).values(
    roster.map((p) =>
      p.id === slot.imposterId
        ? { roundId: round.id, playerId: p.id, role: "imposter" as const, content: slot.category }
        : { roundId: round.id, playerId: p.id, role: "player" as const, content: slot.word },
    ),
  );
}

export async function startRound(db: Db, code: string, afterSeq: number): Promise<Applied> {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    const all = await tx.select({ seq: rounds.seq, status: rounds.status }).from(rounds).where(eq(rounds.gameId, game.id));
    const lastSeq = Math.max(0, ...all.map((r) => r.seq));
    if (afterSeq < lastSeq) return { applied: false };
    if (game.status !== "active" || afterSeq > lastSeq) throw new GameError(409, "This game isn't ready for a new round.");
    if (all.some((r) => r.status === "live")) throw new GameError(409, "Finish or void the current round first.");
    await dealRound(tx, game.id, lastSeq + 1, all.filter((r) => r.status === "finished").length + 1);
    return { applied: true };
  });
}

export async function confirmElimination(
  db: Db,
  code: string,
  input: { roundId: string; subRound: number; playerIds: string[] },
): Promise<Applied> {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    const [round] = await tx
      .select({ id: rounds.id, status: rounds.status, subRound: rounds.subRound, imposterId: schedule.imposterId })
      .from(rounds)
      .innerJoin(schedule, eq(schedule.id, rounds.slotId))
      .where(and(eq(rounds.id, input.roundId), eq(rounds.gameId, game.id)));
    if (!round) throw new GameError(404, "That round doesn't exist.");

    const out = await tx.select().from(eliminations).where(eq(eliminations.roundId, round.id));
    if (out.some((e) => e.subRound === input.subRound)) return { applied: false };
    if (round.status !== "live" || input.subRound !== round.subRound) throw new GameError(409, "That vote is already over.");

    const roster = (await tx.select({ id: players.id }).from(players).where(eq(players.gameId, game.id))).map((p) => p.id);
    const gone = new Set(out.map((e) => e.playerId));
    const picked = [...new Set(input.playerIds)];
    const needed = votedOutPerVote(roster.length);
    if (picked.length !== needed || picked.some((id) => !roster.includes(id) || gone.has(id)))
      throw new GameError(400, `Pick ${needed} ${needed === 1 ? "player" : "players"} still in the round.`);

    await tx.insert(eliminations).values(picked.map((playerId) => ({ roundId: round.id, playerId, subRound: round.subRound })));
    await announce(tx, game.id);
    const eliminatedIds = [...gone, ...picked];
    const outcome = resolveOutcome(picked.includes(round.imposterId), roster.length - eliminatedIds.length);
    if (!outcome) {
      await tx.update(rounds).set({ subRound: round.subRound + 1 }).where(eq(rounds.id, round.id));
      return { applied: true };
    }

    const money = computePayouts({ playerIds: roster, eliminatedIds, imposterId: round.imposterId, outcome });
    await tx.insert(payouts).values([...money].map(([playerId, amount]) => ({ roundId: round.id, playerId, amount })));
    await tx.update(rounds).set({ status: "finished", outcome, endedAt: new Date() }).where(eq(rounds.id, round.id));
    const pending = await tx
      .select({ id: schedule.id })
      .from(schedule)
      .where(and(eq(schedule.gameId, game.id), eq(schedule.status, "pending")));
    if (!pending.length) await tx.update(games).set({ status: "finished" }).where(eq(games.id, game.id));
    return { applied: true };
  });
}

/**
 * Cancels the live round. The rest of the schedule stays exactly as it was drawn at the
 * start; one replacement slot is added at the end. It goes to someone who was never drawn,
 * and the voided imposter only comes back when nobody else is left.
 */
export async function voidRound(db: Db, code: string, roundId: string): Promise<Applied> {
  return db.transaction(async (tx) => {
    const game = await lockGame(tx, code);
    const [round] = await tx.select().from(rounds).where(and(eq(rounds.id, roundId), eq(rounds.gameId, game.id)));
    if (!round) throw new GameError(404, "That round doesn't exist.");
    if (round.status === "void") return { applied: false };
    if (round.status !== "live") throw new GameError(409, "That round has already finished.");

    await tx.update(rounds).set({ status: "void", endedAt: new Date() }).where(eq(rounds.id, round.id));
    await tx.update(schedule).set({ status: "void" }).where(eq(schedule.id, round.slotId));

    const slots = await tx.select().from(schedule).where(eq(schedule.gameId, game.id));
    const roster = (await tx.select({ id: players.id }).from(players).where(eq(players.gameId, game.id))).map((p) => p.id);
    const drawn = new Set(slots.map((s) => s.imposterId));
    const taken = new Set(slots.filter((s) => s.status !== "void").map((s) => s.imposterId));
    const fresh = roster.filter((id) => !drawn.has(id));
    const [imposterId] = shuffle(fresh.length ? fresh : roster.filter((id) => !taken.has(id)));
    const [wordId] = await drawWords(tx, game.id, 1);
    const position = Math.max(...slots.map((s) => s.position)) + 1;
    await tx.insert(schedule).values({ gameId: game.id, position, imposterId, wordId });
    await announce(tx, game.id);
    return { applied: true };
  });
}

/** The caller's own card, and nobody else's. */
export async function getCard(db: Db, gameId: string, playerId: string): Promise<CardView | null> {
  const [card] = await db
    .select({ roundId: roundCards.roundId, role: roundCards.role, content: roundCards.content, locked: roundCards.locked })
    .from(roundCards)
    .innerJoin(rounds, eq(rounds.id, roundCards.roundId))
    .where(and(eq(rounds.gameId, gameId), eq(rounds.status, "live"), eq(roundCards.playerId, playerId)));
  if (!card) return null;
  return card.locked
    ? { roundId: card.roundId, locked: true }
    : { roundId: card.roundId, locked: false, role: card.role, content: card.content };
}

/**
 * What phones poll. The secret columns are only read through a query that filters on
 * finished rounds, so a live round's imposter and word never leave the database here.
 */
export async function getState(db: Db, game: Game, viewer: { me: Player | null; isHost: boolean }): Promise<GameState> {
  const [roster, meta, next] = await Promise.all([
    db
      .select({ id: players.id, name: players.name, isHost: players.isHost, seatMoves: players.seatMoves })
      .from(players)
      .where(eq(players.gameId, game.id))
      .orderBy(asc(players.createdAt), asc(players.id)),
    db
      .select({ id: rounds.id, seq: rounds.seq, number: rounds.number, status: rounds.status, subRound: rounds.subRound })
      .from(rounds)
      .where(eq(rounds.gameId, game.id))
      .orderBy(desc(rounds.seq)),
    game.nextGameId ? db.select({ code: games.code }).from(games).where(eq(games.id, game.nextGameId)) : [],
  ]);

  const ids = meta.filter((r) => r.status !== "void").map((r) => r.id);
  const finishedIds = meta.filter((r) => r.status === "finished").map((r) => r.id);
  const [outs, paid, revealed] = ids.length
    ? await Promise.all([
        db.select().from(eliminations).where(inArray(eliminations.roundId, ids)).orderBy(asc(eliminations.subRound)),
        finishedIds.length ? db.select().from(payouts).where(inArray(payouts.roundId, finishedIds)) : [],
        finishedIds.length
          ? db
              .select({
                id: rounds.id,
                outcome: rounds.outcome,
                imposterId: schedule.imposterId,
                word: words.word,
                category: words.category,
              })
              .from(rounds)
              .innerJoin(schedule, eq(schedule.id, rounds.slotId))
              .innerJoin(words, eq(words.id, schedule.wordId))
              .where(and(inArray(rounds.id, finishedIds), eq(rounds.status, "finished")))
          : [],
      ])
    : [[], [], []];

  const totals = new Map<string, number>();
  for (const p of paid) totals.set(p.playerId, (totals.get(p.playerId) ?? 0) + p.amount);

  const history: HistoryEntry[] = [];
  for (const r of meta) {
    if (r.status === "void") history.push({ status: "void", id: r.id, number: r.number });
    const secret = revealed.find((x) => x.id === r.id);
    if (r.status !== "finished" || !secret) continue;
    history.push({
      status: "finished",
      result: {
        id: r.id,
        seq: r.seq,
        number: r.number,
        outcome: secret.outcome!,
        imposterId: secret.imposterId,
        word: secret.word,
        category: secret.category,
        eliminated: outs.filter((e) => e.roundId === r.id).map((e) => ({ playerId: e.playerId, subRound: e.subRound })),
        payouts: paid.filter((p) => p.roundId === r.id).map((p) => ({ playerId: p.playerId, amount: p.amount })),
      },
    });
  }

  const live = meta.find((r) => r.status === "live");
  return {
    game: { id: game.id, code: game.code, status: game.status, totalRounds: game.totalRounds, nextCode: next[0]?.code ?? null },
    isHost: viewer.isHost,
    me: viewer.me && { id: viewer.me.id, name: viewer.me.name },
    players: roster.map((p) => ({ ...p, total: totals.get(p.id) ?? 0 })),
    live: live
      ? {
          id: live.id,
          number: live.number,
          subRound: live.subRound,
          eliminatedIds: outs.filter((e) => e.roundId === live.id).map((e) => e.playerId),
        }
      : null,
    lastSeq: meta[0]?.seq ?? 0,
    finishedRounds: finishedIds.length,
    history,
  };
}

export async function listGames(db: Db) {
  return db
    .select({
      code: games.code,
      status: games.status,
      createdAt: games.createdAt,
      players: sql<number>`(select count(*)::int from ${players} where ${players.gameId} = ${games.id})`,
    })
    .from(games)
    .orderBy(desc(games.createdAt))
    .limit(20);
}
