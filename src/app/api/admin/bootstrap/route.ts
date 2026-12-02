import { getSessionUser } from "@/lib/auth";
import { dbQuery, isDatabaseConfigured } from "@/lib/db";
import { jsonError, jsonOk, loadCatalog, loadDoctorsForEmp, loadUsersSummary } from "@/lib/portal-api";
import type { PortalRole } from "@/lib/portal-constants";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return jsonOk({
      dbConfigured: false,
      initialized: false,
      user: null,
      products: [],
      stockists: [],
      employees: [],
      doctors: [],
    });
  }

  try {
    const adminCheck = await dbQuery<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM portal_users WHERE role = 'admin' AND active = TRUE"
    );
    const initialized = Number(adminCheck.rows[0]?.cnt || 0) > 0;

    const session = await getSessionUser();
    if (!session) {
      return jsonOk({
        dbConfigured: true,
        initialized,
        user: null,
        products: [],
        stockists: [],
        employees: [],
        doctors: [],
      });
    }

    const userRes = await dbQuery<{ id: string; name: string; role: PortalRole; since: string; active: boolean }>(
      "SELECT id, name, role, since, active FROM portal_users WHERE id = $1",
      [session.id]
    );
    const dbUser = userRes.rows[0];
    if (!dbUser || !dbUser.active) {
      return jsonOk({
        dbConfigured: true,
        initialized,
        user: null,
        products: [],
        stockists: [],
        employees: [],
        doctors: [],
      });
    }

    const catalog = await loadCatalog();
    const employees =
      dbUser.role === "admin"
        ? await loadUsersSummary()
        : [{ id: dbUser.id, name: dbUser.name, role: dbUser.role, since: dbUser.since, active: dbUser.active }];
    const doctors = dbUser.role === "mr" ? await loadDoctorsForEmp(dbUser.id) : [];

    return jsonOk({
      dbConfigured: true,
      initialized,
      user: { id: dbUser.id, name: dbUser.name, role: dbUser.role },
      products: catalog.products,
      stockists: catalog.stockists,
      employees,
      doctors,
    });
  } catch (err) {
    console.error("Bootstrap error:", err);
    return jsonError(
      err instanceof Error ? `Database connection error: ${err.message}` : "Database connection failed.",
      500
    );
  }
}
