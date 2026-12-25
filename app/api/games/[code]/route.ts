import { type CodeContext, json, route } from "@/lib/api";
import { currentPlayer, isHostRequest } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { findGame, getState, listSeats } from "@/lib/game/service";

/** Guests see who is playing so they can take their own seat back. Players and the host get the shared state. */
export const GET = route<CodeContext>(async (req, ctx) => {
  const db = getDb();
  const game = await findGame(db, (await ctx.params).code);
  const me = await currentPlayer(db, req, game);
  const isHost = isHostRequest(req);
  if (!me && !isHost) return json({ access: "guest", game: { code: game.code, status: game.status, seats: await listSeats(db, game.id) } });
  return json({ access: "member", state: await getState(db, game, { me, isHost }) });
});
