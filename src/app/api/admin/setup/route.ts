import { hashPassword, sessionCookieOptions, signSessionToken } from "@/lib/auth";
import { dbQuery, isDatabaseConfigured } from "@/lib/db";
import { jsonError, jsonOk } from "@/lib/portal-api";
import { todayIST } from "@/lib/portal-constants";

export async function POST(req: Request) {
  if (!isDatabaseConfigured()) {
    return jsonError("DATABASE_URL is not configured.", 503);
  }
  try {
    const body = (await req.json()) as { id?: string; name?: string; password?: string };
    const id = String(body.id || "").trim();
    const name = String(body.name || id || "Admin").trim();
    const password = String(body.password || "");

    if (!/^[A-Za-z0-9_-]+$/.test(id) || password.length < 4) {
      return jsonError("Enter a valid ID (letters, numbers, - or _) and a password of at least 4 characters.");
    }

    const existing = await dbQuery<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin'"
    );
    if (Number(existing.rows[0]?.cnt || 0) > 0) {
      return jsonError("Admin account is already set up. Please log in.", 403);
    }

    const pwHash = await hashPassword(password);
    await dbQuery(
      `INSERT INTO portal_users (id, name, role, password_hash, since)
       VALUES ($1, $2, 'admin', $3, $4)`,
      [id, name, pwHash, todayIST()]
    );

    const user = { id, name, role: "admin" as const };
    const res = jsonOk({ user });
    res.cookies.set({ ...sessionCookieOptions(), value: signSessionToken(user) });
    return res;
  } catch (err) {
    console.error("Setup error:", err);
    return jsonError("Could not create admin account.", 500);
  }
}
