import { sessionCookieOptions, signSessionToken, verifyPassword } from "@/lib/auth";
import { dbQuery, isDatabaseConfigured } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/portal-api";
import type { PortalRole } from "@/lib/portal-constants";

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured.", 503);
  }
  try {
    const body = (await req.json()) as { id?: string; password?: string };
    const id = String(body.id || "").trim();
    const password = String(body.password || "");

    if (!id || !password) {
      return jsonError("Enter both ID and password.", 400);
    }

    const res = await dbQuery<{
      id: string;
      name: string;
      role: PortalRole;
      password_hash: string;
      active: boolean;
    }>("SELECT id, name, role, password_hash, active FROM portal_users WHERE id = $1", [id]);

    const row = res.rows[0];
    if (!row || !row.active) {
      return jsonError("Wrong ID or password.", 401);
    }
    const valid = await verifyPassword(password, row.password_hash);
    if (!valid) {
      return jsonError("Wrong ID or password.", 401);
    }

    const user = { id: row.id, name: row.name, role: row.role };
    const response = jsonOk({ user });
    response.cookies.set({ ...sessionCookieOptions(), value: signSessionToken(user) });
    return response;
  } catch (err) {
    console.error("Login error:", err);
    return jsonError("Could not sign in.", 500);
  }
}
