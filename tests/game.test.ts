import { asc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createHostToken, isHostToken } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { eliminations, payouts, roundCards, rounds, schedule } from "@/lib/db/schema";
import { type Action, Phone, playRound, table, truth } from "./phone";

const db = getDb();
const drawn = (gameId: string) => db.select().from(schedule).where(eq(schedule.gameId, gameId)).orderBy(asc(schedule.position));

describe("a full 8-round game", () => {
  it("uses unique imposters and words, one imposter per round, a fixed schedule and exact payouts", async () => {
    const { host, phones, code } = await table(12, 8);
    const gameId = (await host.state(code)).game.id;
    const plan = await drawn(gameId);
    expect(new Set(plan.map((s) => s.imposterId)).size).toBe(8);
    expect(new Set(plan.map((s) => s.wordId)).size).toBe(8);

    for (let round = 1; round <= 8; round++) {
      const roundId = (await host.state(code)).live!.id;
      const answer = await truth(roundId);
      expect(answer.imposterId).toBe(plan[round - 1].imposterId);

      const cards = await Promise.all(phones.map((p) => p.card(code)));
      const imposters = cards.filter((c) => c.body.card.role === "imposter");
      expect(imposters).toHaveLength(1);
      expect(imposters[0].body.card.content).toBe(answer.category);
      expect(imposters[0].text).not.toContain(answer.word);
      expect(cards.filter((c) => c.body.card.content === answer.word)).toHaveLength(11);

      const catchAt = round % 5; // sub-rounds 1 to 4, plus one escape
      const { state, imposterId } = await playRound(host, code, catchAt);
      const last = state.history[0];
      if (last.status !== "finished") throw new Error("round did not finish");
      expect(last.result.outcome).toBe(catchAt ? "caught" : "escaped");
      expect(last.result.payouts.reduce((sum, p) => sum + p.amount, 0)).toBe(24);
      const out = new Set(last.result.eliminated.map((e) => e.playerId));
      for (const p of last.result.payouts) {
        if (out.has(p.playerId)) expect(p.amount).toBe(0);
        else if (catchAt) expect(p.amount).toBeGreaterThan(0);
        else expect(p.amount).toBe(p.playerId === imposterId ? 24 : 0);
      }
      if (round < 8) expect((await host.act(code, "rounds", { afterSeq: state.lastSeq })).body.applied).toBe(true);
    }

    const end = await host.state(code);
    expect(end.game.status).toBe("finished");
    expect(end.players.reduce((sum, p) => sum + p.total, 0)).toBe(8 * 24);
    expect((await drawn(gameId)).map((s) => [s.imposterId, s.wordId])).toEqual(plan.map((s) => [s.imposterId, s.wordId]));
    expect((await host.act(code, "rounds", { afterSeq: end.lastSeq })).status).toBe(409);
  });
});

describe("small games", () => {
  it.each([2, 3, 4, 5])("%i players: one round each, one deciding vote, exact payouts", async (size) => {
    const { host, phones, code } = await table(size);
    expect((await host.act(code, "start", { totalRounds: size + 1 })).status).toBe(400);
    expect((await host.act(code, "start", { totalRounds: size })).body.applied).toBe(true);
    const seen = new Set<string>();
    for (let round = 1; round <= size; round++) {
      const { state, imposterId } = await playRound(host, code, round % 2);
      const last = state.history[0];
      if (last.status !== "finished") throw new Error("round did not finish");
      expect(last.result.outcome).toBe(round % 2 ? "caught" : "escaped");
      expect(last.result.eliminated).toHaveLength(size <= 4 ? 1 : 2);
      expect(last.result.payouts.reduce((sum, p) => sum + p.amount, 0)).toBe(24);
      for (const e of last.result.eliminated) expect(last.result.payouts.find((p) => p.playerId === e.playerId)!.amount).toBe(0);
      seen.add(imposterId);
      if (round < size) await host.act(code, "rounds", { afterSeq: state.lastSeq });
    }
    expect(seen.size).toBe(phones.length);
    expect((await host.state(code)).game.status).toBe("finished");
  });
});

describe("secrecy", () => {
  it("leaks nothing to the host, players or guests while a round is live", async () => {
    const { host, phones, code } = await table(12, 8);
    const roundId = (await host.state(code)).live!.id;
    const { word, category, imposterId, imposter } = await truth(roundId);
    const innocent = phones.filter((p) => p.id !== imposterId);

    const partial = await host.act(code, "eliminate", { roundId, subRound: 1, playerIds: [innocent[1].id, innocent[2].id] });
    const replies = [partial, await host.games(), await new Phone().view(code)];
    for (const p of phones) replies.push(await p.view(code));
    replies.push(await host.act(code, "start", { totalRounds: 8 }));
    replies.push(await host.act(code, "rounds", { afterSeq: 1 }));
    replies.push(await host.act(code, "eliminate", { roundId, subRound: 2, playerIds: [innocent[1].id, imposterId] }));
    for (const r of replies) {
      expect(r.text).not.toContain(word);
      expect(r.text).not.toContain(category);
      expect(r.text).not.toMatch(/imposter|schedule|slotId|tokenHash/i);
    }

    // Every phone gets the same shared state apart from who is asking, so nothing singles anyone out.
    const shared = (await Promise.all(phones.map((p) => p.state(code)))).map((s) => ({ ...s, me: null, isHost: false }));
    for (const s of shared) expect(s).toEqual(shared[0]);
    expect(shared[0].players.some((p) => p.name === imposter)).toBe(true);
    expect(shared[0].history).toEqual([]);
  });

  it("won't deal a card to someone without a seat, even the host", async () => {
    const { code } = await table(5, 5);
    const watcher = new Phone();
    expect((await watcher.card(code)).status).toBe(401);
    await watcher.login();
    expect((await watcher.view(code)).status).toBe(200);
    expect((await watcher.card(code)).status).toBe(401);
  });

  it("keeps a voided round's word and imposter hidden", async () => {
    const { host, code } = await table(6, 5);
    const roundId = (await host.state(code)).live!.id;
    const { word } = await truth(roundId);
    await host.act(code, "void", { roundId });
    const view = await host.view(code);
    expect(view.text).not.toContain(word);
    expect(view.text).not.toMatch(/imposter/i);
  });
});

describe("host actions", () => {
  it("are refused for players, guests and forged cookies", async () => {
    const { host, phones, code } = await table(6, 5);
    const roundId = (await host.state(code)).live!.id;
    const forged = new Phone();
    forged.cookies.set("lulli_host", `${createHostToken().split(".")[0]}.${"x".repeat(43)}`);
    const attempts: [Action, unknown][] = [
      ["start", { totalRounds: 5 }],
      ["rounds", { afterSeq: 1 }],
      ["eliminate", { roundId, subRound: 1, playerIds: [phones[1].id, phones[2].id] }],
      ["void", { roundId }],
      ["remove", { playerId: phones[1].id }],
    ];
    for (const phone of [phones[1], new Phone(), forged]) {
      for (const [action, body] of attempts) expect((await phone.act(code, action, body)).status).toBe(401);
      expect((await phone.games()).status).toBe(401);
      expect((await phone.games({ requestId: crypto.randomUUID() })).status).toBe(401);
    }
    const after = await host.state(code);
    expect(after.live).toMatchObject({ id: roundId, eliminatedIds: [] });
  });

  it("need the right login, and sessions expire", async () => {
    const phone = new Phone();
    expect((await phone.login("admin123", "wrong")).status).toBe(401);
    expect((await phone.login("someone", "admin123")).status).toBe(401);
    expect(phone.cookies.size).toBe(0);
    const token = createHostToken();
    expect(isHostToken(token)).toBe(true);
    expect(isHostToken(token, Date.now() + 3 * 24 * 3600 * 1000)).toBe(false);
  });

  it("validate rounds, player counts and picks", async () => {
    const alone = await table(1);
    expect((await alone.host.act(alone.code, "start", { totalRounds: 1 })).status).toBe(400);
    const full = await table(12);
    expect((await full.host.act(full.code, "start", { totalRounds: 9 })).status).toBe(400);
    const { host, phones, code } = await table(6);
    expect((await host.act(code, "start", { totalRounds: 7 })).status).toBe(400);
    expect((await host.act(code, "start", { totalRounds: 6 })).body.applied).toBe(true);
    const roundId = (await host.state(code)).live!.id;
    const pick = (playerIds: string[]) => host.act(code, "eliminate", { roundId, subRound: 1, playerIds });
    expect((await pick([phones[1].id])).status).toBe(400);
    expect((await pick([phones[1].id, phones[1].id])).status).toBe(400);
    expect((await pick([phones[1].id, crypto.randomUUID()])).status).toBe(400);
  });
});

describe("double taps and retries", () => {
  it("apply start game, start round, elimination and void once", async () => {
    const { host, code } = await table(12);
    const five = <T,>(fn: () => Promise<T>) => Promise.all(Array.from({ length: 5 }, fn));
    const once = (rs: { status: number; body: { applied: boolean } }[]) => {
      expect(rs.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
      expect(rs.filter((r) => r.body.applied)).toHaveLength(1);
    };

    once(await five(() => host.act(code, "start", { totalRounds: 8 })));
    const live = (await host.state(code)).live!;
    const gameId = (await host.state(code)).game.id;
    expect(await drawn(gameId)).toHaveLength(8);

    const { imposterId } = await truth(live.id);
    const other = (await host.state(code)).players.find((p) => p.id !== imposterId)!.id;
    once(await five(() => host.act(code, "eliminate", { roundId: live.id, subRound: 1, playerIds: [imposterId, other] })));
    expect(await db.select().from(eliminations).where(eq(eliminations.roundId, live.id))).toHaveLength(2);
    expect(await db.select().from(payouts).where(eq(payouts.roundId, live.id))).toHaveLength(12);

    once(await five(() => host.act(code, "rounds", { afterSeq: 1 })));
    expect(await db.select().from(rounds).where(eq(rounds.gameId, gameId))).toHaveLength(2);

    const second = (await host.state(code)).live!;
    expect(await db.select().from(roundCards).where(eq(roundCards.roundId, second.id))).toHaveLength(12);
    once(await five(() => host.act(code, "void", { roundId: second.id })));
    expect(await drawn(gameId)).toHaveLength(9);
  });

  it("create one game per request", async () => {
    const host = new Phone();
    await host.login();
    const requestId = crypto.randomUUID();
    const made = await Promise.all(Array.from({ length: 4 }, () => host.games({ requestId })));
    expect(new Set(made.map((m) => m.body.code)).size).toBe(1);
  });

  it("let only one of two people take a name, and lock the lobby at the start", async () => {
    const { host, code } = await table(5);
    const [a, b] = await Promise.all([new Phone().join(code, "Raj"), new Phone().join(code, " raj ")]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    await host.act(code, "start", { totalRounds: 5 });
    expect((await new Phone().join(code, "Latecomer")).status).toBe(409);
  });
});

describe("voiding", () => {
  it("pays nobody, keeps the rest of the schedule, and brings in someone new", async () => {
    const { host, code } = await table(12, 8);
    const { game, live } = await host.state(code);
    const before = await drawn(game.id);
    await host.act(code, "void", { roundId: live!.id });
    const after = await drawn(game.id);
    expect(after.slice(1, 8)).toEqual(before.slice(1));
    expect(after).toHaveLength(9);
    expect(before.map((s) => s.imposterId)).not.toContain(after[8].imposterId);
    const state = await host.state(code);
    expect(state.players.every((p) => p.total === 0)).toBe(true);
    await host.act(code, "rounds", { afterSeq: 1 });
    expect((await host.state(code)).live!.number).toBe(1);
  });

  it("reuses the voided imposter only when everyone else is drawn, and still plays every round", async () => {
    const { host, code } = await table(5, 5);
    const { game, live } = await host.state(code);
    const { imposterId } = await truth(live!.id);
    await host.act(code, "void", { roundId: live!.id });
    expect((await drawn(game.id)).at(-1)!.imposterId).toBe(imposterId);
    for (let i = 0; i < 5; i++) {
      await host.act(code, "rounds", { afterSeq: (await host.state(code)).lastSeq });
      await playRound(host, code, 1);
    }
    const end = await host.state(code);
    expect(end.game.status).toBe("finished");
    const seen = end.history.flatMap((h) => (h.status === "finished" ? [h.result.imposterId] : []));
    expect(new Set(seen).size).toBe(5);
  });
});

describe("coming back", () => {
  it("restores the seat and card from the cookie, in round 3", async () => {
    const { host, phones, code } = await table(6, 5);
    for (let i = 0; i < 2; i++) {
      const { state } = await playRound(host, code, 1);
      await host.act(code, "rounds", { afterSeq: state.lastSeq });
    }
    const reopened = new Phone();
    reopened.cookies = new Map(phones[3].cookies);
    expect((await reopened.state(code)).me!.id).toBe(phones[3].id);
    expect((await reopened.state(code)).live!.number).toBe(3);
    expect(await reopened.myCard(code)).toEqual(await phones[3].myCard(code));
  });

  it("gives a seat back without its cookie, but never the live card", async () => {
    const { host, phones, code } = await table(6, 5);
    const { state } = await playRound(host, code, 1);
    await host.act(code, "rounds", { afterSeq: state.lastSeq });
    const money = (await host.state(code)).players.find((p) => p.id === phones[2].id)!.total;
    const { word, category } = await truth((await host.state(code)).live!.id);

    const fresh = new Phone();
    const guest = (await fresh.view(code)).body;
    expect(guest.access).toBe("guest");
    expect(guest.game.seats).toHaveLength(6);
    expect((await fresh.act(code, "rejoin", { playerId: phones[2].id })).status).toBe(200);

    const mine = await fresh.state(code);
    expect(mine.me!.id).toBe(phones[2].id);
    expect(mine.players.find((p) => p.id === phones[2].id)).toMatchObject({ total: money, seatMoves: 1 });
    const card = await fresh.card(code);
    expect(card.body.card.locked).toBe(true);
    expect(card.text).not.toContain(word);
    expect(card.text).not.toContain(category);
    expect(card.text).not.toMatch(/role|imposter/);
    expect((await phones[2].view(code)).body.access).toBe("guest");

    const next = await playRound(host, code, 1);
    await host.act(code, "rounds", { afterSeq: next.state.lastSeq });
    expect((await fresh.myCard(code))!.locked).toBe(false);
  });
});

it("a new game keeps the old one, voids its live round and points everyone to the next", async () => {
  const { host, phones, code } = await table(5, 5);
  const body = { requestId: crypto.randomUUID(), previousCode: code };
  const next = (await host.games(body)).body.code;
  expect((await host.games({ ...body, requestId: crypto.randomUUID() })).body.code).toBe(next);
  const old = await phones[1].state(code);
  expect(old.game).toMatchObject({ status: "finished", nextCode: next });
  expect(old.live).toBeNull();
  expect(old.history[0].status).toBe("void");
  expect((await host.games()).body.games.map((g: { code: string }) => g.code)).toEqual(expect.arrayContaining([code, next]));
});
