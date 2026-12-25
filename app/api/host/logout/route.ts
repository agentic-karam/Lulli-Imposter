import { json, route } from "@/lib/api";
import { clearHostCookie } from "@/lib/auth";

export const POST = route(async (req) => {
  const res = json({ ok: true });
  clearHostCookie(req, res);
  return res;
});
