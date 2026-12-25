import { type CodeContext, json, route } from "@/lib/api";
import { currentPlayer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { findGame, GameError, getCard } from "@/lib/game/service";

export const GET = route<CodeContext>(async (req, ctx) => {
  const db = getDb();
  const game = await findGame(db, (await ctx.params).code);
  const me = await currentPlayer(db, req, game);
  if (!me) throw new GameError(401, "Join the game to get a card.");
  return json({ card: await getCard(db, game.id, me.id) });
});
