import { z } from "zod";
import { body, json, route } from "@/lib/api";
import { checkHostLogin, setHostCookie } from "@/lib/auth";
import { GameError } from "@/lib/game/service";

const Login = z.object({ email: z.string().max(200), password: z.string().max(200) });

export const POST = route(async (req) => {
  const { email, password } = await body(req, Login);
  if (!checkHostLogin(email.trim(), password)) throw new GameError(401, "That email or password isn't right.");
  const res = json({ ok: true });
  setHostCookie(req, res);
  return res;
});
