import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { isHostRequest } from "@/lib/auth";
import { GameError } from "@/lib/game/service";

export type CodeContext = { params: Promise<{ code: string }> };

export function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

/** Turns thrown errors into safe messages. Unexpected ones are logged, never echoed. */
export function route<C>(handler: (req: NextRequest, ctx: C) => Promise<NextResponse>) {
  return async (req: NextRequest, ctx: C) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof GameError) return json({ error: e.message }, e.status);
      if (e instanceof ZodError) return json({ error: e.issues[0]?.message ?? "That doesn't look right." }, 400);
      console.error(e);
      return json({ error: "Something went wrong. Try again." }, 500);
    }
  };
}

/** The same, for actions only the host may take. The check runs before anything else. */
export function hostRoute<C>(handler: (req: NextRequest, ctx: C) => Promise<NextResponse>) {
  return route<C>(async (req, ctx) => {
    if (!isHostRequest(req)) throw new GameError(401, "Only the host can do that.");
    return handler(req, ctx);
  });
}

export async function body<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  return schema.parse(await req.json().catch(() => null));
}
