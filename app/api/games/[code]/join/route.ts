import { z } from "zod";
import { body, type CodeContext, json, route } from "@/lib/api";
import { currentPlayer, hashToken, isHostRequest, newPlayerToken, setPlayerCookie } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { findGame, joinGame } from "@/lib/game/service";

const Join = z.object({
  name: z.string("Enter your name.").trim().min(1, "Enter your name.").max(20, "Keep your name to 20 characters."),
});

export const POST = route<CodeContext>(async (req, ctx) => {
  const db = getDb();
  const { name } = await body(req, Join);
  const game = await findGame(db, (await ctx.params).code);
  const existing = await currentPlayer(db, req, game);
  if (existing) return json({ player: { id: existing.id, name: existing.name } });
  const token = newPlayerToken();
  const player = await joinGame(db, game.code, { name, tokenHash: hashToken(token), isHost: isHostRequest(req) });
  const res = json({ player });
  setPlayerCookie(req, res, game.code, token);
  return res;
});
