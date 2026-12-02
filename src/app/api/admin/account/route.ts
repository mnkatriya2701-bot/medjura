import { hashPassword, sessionCookieOptions, signSessionToken, verifyPassword } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { jsonError, jsonOk, requireUser } from "@/lib/portal-api";

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
      newName?: string;
    };
    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");
    const newName = String(body.newName || "").trim();

    if (!currentPassword) {
      return jsonError("Enter your current password.");
    }
    if (newPassword && newPassword.length < 4) {
      return jsonError("New password needs at least 4 characters.");
    }

    const res = await dbQuery<{ password_hash: string; name: string }>(
      "SELECT password_hash, name FROM portal_users WHERE id = $1",
      [auth.user.id]
    );
    const row = res.rows[0];
    if (!row || !(await verifyPassword(currentPassword, row.password_hash))) {
      return jsonError("Current password is incorrect.", 401);
    }

    const updatedName = newName || row.name;
    const updatedHash = newPassword ? await hashPassword(newPassword) : row.password_hash;

    await dbQuery(
      "UPDATE portal_users SET name = $1, password_hash = $2, updated_at = NOW() WHERE id = $3",
      [updatedName, updatedHash, auth.user.id]
    );
    if (updatedName !== row.name) {
      await dbQuery("UPDATE portal_reports SET emp_name = $1 WHERE emp_id = $2", [
        updatedName,
        auth.user.id,
      ]);
    }

    const updatedUser = { ...auth.user, name: updatedName };
    const response = jsonOk({ user: updatedUser });
    response.cookies.set({ ...sessionCookieOptions(), value: signSessionToken(updatedUser) });
    return response;
  } catch (err) {
    console.error("Account update error:", err);
    return jsonError("Could not update account.", 500);
  }
}
