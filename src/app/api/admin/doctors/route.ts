import { dbQuery, withTransaction } from "@/lib/db";
import {
  jsonError,
  jsonOk,
  loadDoctorsForEmp,
  requireAdmin,
  requireUser,
} from "@/lib/portal-api";
import type { DoctorRecord } from "@/lib/portal-constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const url = new URL(req.url);
    const all = url.searchParams.get("all") === "1";
    const empId = url.searchParams.get("empId")?.trim();

    if (all) {
      if (auth.user.role !== "admin") {
        return jsonError("Forbidden.", 403);
      }
      const res = await dbQuery<{
        emp_id: string;
        doc_no: string;
        name: string;
        spec: string;
        cls: string;
        mobile: string;
        bday: string;
        anniv: string;
        hanniv: string;
        p1: string;
        p2: string;
        p3: string;
      }>(
        `SELECT d.emp_id, d.doc_no, d.name, d.spec, d.cls, d.mobile, d.bday, d.anniv, d.hanniv, d.p1, d.p2, d.p3
         FROM portal_doctors d
         JOIN portal_users u ON u.id = d.emp_id
         WHERE u.role = 'mr'
         ORDER BY d.emp_id ASC, d.sort_order ASC, d.id ASC`
      );
      const byEmp: Record<string, DoctorRecord[]> = {};
      for (const r of res.rows) {
        (byEmp[r.emp_id] ||= []).push({
          no: r.doc_no,
          name: r.name,
          spec: r.spec,
          cls: r.cls,
          mobile: r.mobile,
          bday: r.bday,
          anniv: r.anniv,
          hanniv: r.hanniv,
          p1: r.p1,
          p2: r.p2,
          p3: r.p3,
        });
      }
      return jsonOk({ byEmp });
    }

    const targetEmp =
      auth.user.role === "admin" && empId ? empId : auth.user.id;
    const list = await loadDoctorsForEmp(targetEmp);
    return jsonOk({ empId: targetEmp, list });
  } catch (err) {
    console.error("Doctors GET error:", err);
    return jsonError("Could not load doctor list.", 500);
  }
}

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      empId?: string;
      list?: DoctorRecord[];
    };
    const empId = String(body.empId || "").trim();
    const list = Array.isArray(body.list) ? body.list : [];

    if (!empId) return jsonError("Missing employee ID.");

    const userCheck = await dbQuery<{ id: string; role: string }>(
      "SELECT id, role FROM portal_users WHERE id = $1",
      [empId]
    );
    if (!userCheck.rows[0]) return jsonError("Employee not found.", 404);
    if (userCheck.rows[0].role !== "mr") {
      return jsonError("Doctor lists can only be assigned to MR accounts.");
    }

    await withTransaction(async (client) => {
      await client.query("DELETE FROM portal_doctors WHERE emp_id = $1", [empId]);
      for (let i = 0; i < list.length; i++) {
        const d = list[i];
        const name = String(d.name || "").trim();
        if (!name) continue;
        await client.query(
          `INSERT INTO portal_doctors
            (emp_id, doc_no, name, spec, cls, mobile, bday, anniv, hanniv, p1, p2, p3, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
          [
            empId,
            String(d.no || String(i + 1)).trim(),
            name,
            String(d.spec || "").trim(),
            String(d.cls || "").trim(),
            String(d.mobile || "").trim(),
            String(d.bday || "").trim(),
            String(d.anniv || "").trim(),
            String(d.hanniv || "").trim(),
            String(d.p1 || "").trim(),
            String(d.p2 || "").trim(),
            String(d.p3 || "").trim(),
            i,
          ]
        );
      }
    });

    const updated = await loadDoctorsForEmp(empId);
    return jsonOk({ empId, list: updated });
  } catch (err) {
    console.error("Doctors PUT error:", err);
    return jsonError("Could not save doctor list.", 500);
  }
}
