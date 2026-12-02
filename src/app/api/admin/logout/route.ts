import { sessionCookieOptions } from "@/lib/auth";
import { jsonOk } from "@/lib/portal-api";

export async function POST() {
  const res = jsonOk({ ok: true });
  res.cookies.set({ ...sessionCookieOptions(0), value: "" });
  return res;
}
