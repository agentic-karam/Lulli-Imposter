import { z } from "zod";
import { body, type CodeContext, hostRoute, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { removePlayer } from "@/lib/game/service";

const Input = z.object({ playerId: z.uuid() });

export const POST = hostRoute<CodeContext>(async (req, ctx) => {
  const input = await body(req, Input);
  return json(await removePlayer(getDb(), (await ctx.params).code, input.playerId));
});
