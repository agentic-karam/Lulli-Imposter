import type { NextRequest } from "next/server";
import { currentPlayer, isHostRequest } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { findGame, GameError } from "@/lib/game/service";

/** Same-origin players and the host only. Browsers don't apply CORS to sockets, so check Origin here. */
export async function authorizeSocket(req: NextRequest, code: string) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin || new URL(origin).host !== host) throw new GameError(403, "Wrong origin.");
  const db = getDb();
  const game = await findGame(db, code);
  if (!isHostRequest(req) && !(await currentPlayer(db, req, game))) throw new GameError(401, "Join the game first.");
  return game.id;
}
