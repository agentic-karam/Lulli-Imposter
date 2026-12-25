import { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import * as card from "@/app/api/games/[code]/card/route";
import * as eliminate from "@/app/api/games/[code]/eliminate/route";
import * as join from "@/app/api/games/[code]/join/route";
import * as rejoin from "@/app/api/games/[code]/rejoin/route";
import * as remove from "@/app/api/games/[code]/remove/route";
import * as roundsRoute from "@/app/api/games/[code]/rounds/route";
import * as state from "@/app/api/games/[code]/route";
import * as start from "@/app/api/games/[code]/start/route";
import * as voidRoute from "@/app/api/games/[code]/void/route";
import * as hostGames from "@/app/api/host/games/route";
import * as login from "@/app/api/host/login/route";
import { getDb } from "@/lib/db";
import { players, rounds, schedule, words } from "@/lib/db/schema";
import type { CardView, GameState } from "@/lib/game/types";

const GAME_ROUTES = { start, rounds: roundsRoute, eliminate, void: voidRoute, remove, join, rejoin };
export type Action = keyof typeof GAME_ROUTES;

/** One browser: a cookie jar that calls the real route handlers. */
export class Phone {
  cookies = new Map<string, string>();
  id = "";

  private request(path: string, body?: unknown) {
    return new NextRequest(`http://localhost${path}`, {
      method: body === undefined ? "GET" : "POST",
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ") },
    });
  }
  private async read(res: Response & { cookies?: { getAll(): { name: string; value: string }[] } }) {
    res.cookies?.getAll().forEach((c) => this.cookies.set(c.name, c.value));
    const text = await res.text();
    return { status: res.status, text, body: JSON.parse(text) };
  }
  private ctx = (code: string) => ({ params: Promise.resolve({ code }) });

  login = async (email = "admin123", password = "admin123") =>
    this.read(await login.POST(this.request("/api/host/login", { email, password }), {}));
  games = async (body?: unknown) =>
    this.read(await (body === undefined ? hostGames.GET : hostGames.POST)(this.request("/api/host/games", body), {}));
  act = async (code: string, action: Action, body: unknown) =>
    this.read(await GAME_ROUTES[action].POST(this.request(`/api/games/${code}/${action}`, body), this.ctx(code)));
  view = async (code: string) => this.read(await state.GET(this.request(`/api/games/${code}`), this.ctx(code)));
  state = async (code: string): Promise<GameState> => (await this.view(code)).body.state;
  card = async (code: string) => this.read(await card.GET(this.request(`/api/games/${code}/card`), this.ctx(code)));
  myCard = async (code: string): Promise<CardView | null> => (await this.card(code)).body.card;
  async join(code: string, name: string) {
    const res = await this.act(code, "join", { name });
    if (res.status === 200) this.id = res.body.player.id;
    return res;
  }
}

export async function table(count: number, started?: number) {
  const host = new Phone();
  await host.login();
  const code: string = (await host.games({ requestId: crypto.randomUUID() })).body.code;
  const phones = [host, ...Array.from({ length: count - 1 }, () => new Phone())];
  for (const [i, p] of phones.entries()) await p.join(code, `Player ${i + 1}`);
  if (started) await host.act(code, "start", { totalRounds: started });
  return { host, phones, code };
}

/** Reads the answer straight from the database. Only tests get to do this. */
export async function truth(roundId: string) {
  const [row] = await getDb()
    .select({ imposterId: schedule.imposterId, word: words.word, category: words.category, imposter: players.name })
    .from(rounds)
    .innerJoin(schedule, eq(schedule.id, rounds.slotId))
    .innerJoin(words, eq(words.id, schedule.wordId))
    .innerJoin(players, eq(players.id, schedule.imposterId))
    .where(eq(rounds.id, roundId));
  return row;
}

/** Plays the live round. catchAt = the sub-round the imposter falls in; 0 = never. */
export async function playRound(host: Phone, code: string, catchAt: number) {
  const first = await host.state(code);
  const roundId = first.live!.id;
  const { imposterId } = await truth(roundId);
  for (let sub = 1; ; sub++) {
    const now = await host.state(code);
    if (now.live?.id !== roundId) return { state: now, roundId, imposterId };
    const innocent = now.players.map((p) => p.id).filter((id) => id !== imposterId && !now.live!.eliminatedIds.includes(id));
    const needed = now.players.length <= 4 ? 1 : 2;
    const playerIds = (sub === catchAt ? [imposterId, ...innocent] : innocent).slice(0, needed);
    const res = await host.act(code, "eliminate", { roundId, subRound: now.live!.subRound, playerIds });
    if (res.status !== 200) throw new Error(res.text);
  }
}
