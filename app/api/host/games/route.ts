import { z } from "zod";
import { body, hostRoute, json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { createGame, listGames } from "@/lib/game/service";

const NewGame = z.object({ requestId: z.uuid(), previousCode: z.string().max(10).optional() });

export const GET = hostRoute(async () => json({ games: await listGames(getDb()) }));
export const POST = hostRoute(async (req) => json(await createGame(getDb(), await body(req, NewGame))));
