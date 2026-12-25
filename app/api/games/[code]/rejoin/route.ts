import { z } from "zod";
import { body, type CodeContext, json, route } from "@/lib/api";
import { hashToken, newPlayerToken, setPlayerCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { findGame, reclaimSeat } from "@/lib/game/service";

const Rejoin = z.object({ playerId: z.uuid() });

export const POST = route<CodeContext>(async (req, ctx) => {
  const db = getDb();
  const { playerId } = await body(req, Rejoin);
  const game = await findGame(db, (await ctx.params).code);
  const token = newPlayerToken();
  const player = await reclaimSeat(db, game.code, { playerId, tokenHash: hashToken(token) });
  const res = json({ player });
  setPlayerCookie(req, res, game.code, token);
  return res;
});
