import { z } from "zod";
import { body, type CodeContext, hostRoute, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { startGame } from "@/lib/game/service";

const Input = z.object({ totalRounds: z.int("Choose how many rounds to play.").min(1).max(40) });

export const POST = hostRoute<CodeContext>(async (req, ctx) => {
  const input = await body(req, Input);
  return json(await startGame(getDb(), (await ctx.params).code, input.totalRounds));
});
