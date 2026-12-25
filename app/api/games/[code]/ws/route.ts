import { upgradeWebSocket } from "@vercel/functions";
import { NextResponse } from "next/server";
import { type CodeContext, route } from "@/lib/api";
import { GameError } from "@/lib/game/service";
import { authorizeSocket } from "@/lib/realtime/authorize";
import { attach } from "@/lib/realtime/hub";

/** Sockets close when the function hits this limit. Phones reconnect by themselves. */
export const maxDuration = 300;

export const GET = route<CodeContext>(async (req, ctx) => {
  if (req.headers.get("upgrade")?.toLowerCase() !== "websocket") throw new GameError(426, "Expected a WebSocket.");
  const gameId = await authorizeSocket(req, (await ctx.params).code);
  return (await upgradeWebSocket((ws) => attach(ws, gameId), { maxPayload: 1024 })) as NextResponse;
});
