import { hashPassword, sessionCookieOptions, signSessionToken } from "@/lib/auth";
import { dbQuery, withTransaction } from "@/lib/db";
import { jsonError, jsonOk, loadUsersSummary, requireAdmin } from "@/lib/portal-api";
import { todayIST, type PortalRole } from "@/lib/portal-constants";

export async function GET() {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;
  try {
    const users = await loadUsersSummary();
    return jsonOk({ users });
  } catch (err) {
    console.error("Users GET error:", err);
    return jsonError("Could not load users.", 500);
  }
}

/** Create or reset a user (MR or Admin). */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      id?: string;
      name?: string;
      password?: string;
      role?: PortalRole;
    };
    const id = String(body.id || "").trim();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const role: PortalRole = body.role === "admin" ? "admin" : "mr";

    if (!name || !/^[A-Za-z0-9_-]+$/.test(id) || password.length < 4) {
      return jsonError(
        "Enter a name, an ID with letters, numbers, - or _ only, and a password of at least 4 characters."
      );
    }

    const pwHash = await hashPassword(password);
    const existing = await dbQuery<{ since: string; role: PortalRole }>(
      "SELECT since, role FROM portal_users WHERE id = $1",
      [id]
    );

    if (existing.rows[0]) {
      // Prevent demoting the sole remaining admin
      if (existing.rows[0].role === "admin" && role !== "admin") {
        const admins = await dbQuery<{ cnt: string }>(
          "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin' AND active = TRUE"
        );
        if (Number(admins.rows[0]?.cnt || 0) <= 1) {
          return jsonError("Cannot change the only admin to employee role.");
        }
      }
      await dbQuery(
        "UPDATE portal_users SET name = $1, role = $2, password_hash = $3, active = TRUE, updated_at = NOW() WHERE id = $4",
        [name, role, pwHash, id]
      );
      await dbQuery("UPDATE portal_reports SET emp_name = $1 WHERE emp_id = $2", [name, id]);
    } else {
      await dbQuery(
        `INSERT INTO portal_users (id, name, role, password_hash, since)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, name, role, pwHash, todayIST()]
      );
    }

    const users = await loadUsersSummary();
    return jsonOk({ users });
  } catch (err) {
    console.error("Users POST error:", err);
    return jsonError("Could not save user.", 500);
  }
}

/** Edit an existing user (supports renaming ID, changing name/role, optional password). */
export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      oldId?: string;
      id?: string;
      name?: string;
      role?: PortalRole;
      password?: string;
    };
    const oldId = String(body.oldId || "").trim();
    const newId = String(body.id || "").trim();
    const name = String(body.name || "").trim();
    const role: PortalRole = body.role === "admin" ? "admin" : "mr";
    const password = String(body.password || "");

    if (!oldId || !name || !/^[A-Za-z0-9_-]+$/.test(newId)) {
      return jsonError("Enter a name and a valid user ID (letters, numbers, - or _).");
    }
    if (password && password.length < 4) {
      return jsonError("Password needs at least 4 characters.");
    }

    const curRes = await dbQuery<{ id: string; role: PortalRole }>(
      "SELECT id, role FROM portal_users WHERE id = $1",
      [oldId]
    );
    const cur = curRes.rows[0];
    if (!cur) return jsonError("User not found.", 404);

    if (newId !== oldId) {
      const clash = await dbQuery("SELECT id FROM portal_users WHERE id = $1", [newId]);
      if (clash.rows[0]) return jsonError("This ID is already used.");
    }

    if (cur.role === "admin" && role !== "admin") {
      const admins = await dbQuery<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin' AND active = TRUE"
      );
      if (Number(admins.rows[0]?.cnt || 0) <= 1) {
        return jsonError("Cannot remove the last admin account.");
      }
    }

    const pwHash = password ? await hashPassword(password) : null;

    await withTransaction(async (client) => {
      if (pwHash) {
        await client.query(
          "UPDATE portal_users SET id = $1, name = $2, role = $3, password_hash = $4, updated_at = NOW() WHERE id = $5",
          [newId, name, role, pwHash, oldId]
        );
      } else {
        await client.query(
          "UPDATE portal_users SET id = $1, name = $2, role = $3, updated_at = NOW() WHERE id = $4",
          [newId, name, role, oldId]
        );
      }
      await client.query("UPDATE portal_reports SET emp_name = $1 WHERE emp_id = $2", [
        name,
        newId,
      ]);
    });

    const users = await loadUsersSummary();
    const res = jsonOk({ users });
    if (oldId === auth.user.id) {
      res.cookies.set({
        ...sessionCookieOptions(),
        value: signSessionToken({ id: newId, name, role }),
      });
    }
    return res;
  } catch (err) {
    console.error("Users PUT error:", err);
    return jsonError("Could not update user.", 500);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id")?.trim() || "";
    if (!id) return jsonError("Missing user ID.");
    if (id === auth.user.id) {
      return jsonError("You cannot delete the account you are currently logged in with.");
    }

    const target = await dbQuery<{ role: PortalRole }>(
      "SELECT role FROM portal_users WHERE id = $1",
      [id]
    );
    if (!target.rows[0]) return jsonError("User not found.", 404);
    if (target.rows[0].role === "admin") {
      const admins = await dbQuery<{ cnt: string }>(
        "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin' AND active = TRUE"
      );
      if (Number(admins.rows[0]?.cnt || 0) <= 1) {
        return jsonError("Cannot delete the last admin account.");
      }
    }

    await dbQuery("DELETE FROM portal_users WHERE id = $1", [id]);
    const users = await loadUsersSummary();
    return jsonOk({ users });
  } catch (err) {
    console.error("Users DELETE error:", err);
    return jsonError("Could not delete user.", 500);
  }
}
