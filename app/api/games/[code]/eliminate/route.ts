import { z } from "zod";
import { body, type CodeContext, hostRoute, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { confirmElimination } from "@/lib/game/service";

const Input = z.object({
  roundId: z.uuid(),
  subRound: z.int().min(1),
  playerIds: z.array(z.uuid()).min(1).max(2),
});

export const POST = hostRoute<CodeContext>(async (req, ctx) => {
  const input = await body(req, Input);
  return json(await confirmElimination(getDb(), (await ctx.params).code, input));
});
