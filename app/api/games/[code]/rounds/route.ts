import { z } from "zod";
import { body, type CodeContext, hostRoute, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { startRound } from "@/lib/game/service";

const Input = z.object({ afterSeq: z.int().min(0) });

export const POST = hostRoute<CodeContext>(async (req, ctx) => {
  const input = await body(req, Input);
  return json(await startRound(getDb(), (await ctx.params).code, input.afterSeq));
});
