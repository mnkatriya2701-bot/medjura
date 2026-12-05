import crypto from "node:crypto";
import { dbQuery } from "@/lib/db";
import { jsonError, jsonOk, requireUser } from "@/lib/portal-api";
import { todayIST, type ReportRecord } from "@/lib/portal-constants";

export const dynamic = "force-dynamic";

interface ReportRow {
  id: string;
  type: "visit" | "leave";
  date: string;
  emp_id: string;
  emp_name: string;
  doc_no: string;
  doc_name: string;
  spec: string;
  cls: string;
  products: string[];
  samples: Record<string, number>;
  order_value: string;
  remark: string;
}

function mapReport(r: ReportRow): ReportRecord {
  return {
    id: r.id,
    type: r.type,
    date: r.date,
    emp: r.emp_id,
    empName: r.emp_name,
    docNo: r.doc_no,
    docName: r.doc_name,
    spec: r.spec,
    cls: r.cls,
    products: Array.isArray(r.products) ? r.products : [],
    samples: r.samples && typeof r.samples === "object" ? r.samples : {},
    order: Number(r.order_value) || 0,
    remark: r.remark,
  };
}

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const url = new URL(req.url);
    const empParam = url.searchParams.get("empId")?.trim();
    const targetEmp = auth.user.role === "admin" ? empParam || null : auth.user.id;

    const res = targetEmp
      ? await dbQuery<ReportRow>(
          `SELECT id, type, date, emp_id, emp_name, doc_no, doc_name, spec, cls, products, samples, order_value::text, remark
           FROM portal_reports
           WHERE emp_id = $1
           ORDER BY date DESC, created_at DESC`,
          [targetEmp]
        )
      : await dbQuery<ReportRow>(
          `SELECT id, type, date, emp_id, emp_name, doc_no, doc_name, spec, cls, products, samples, order_value::text, remark
           FROM portal_reports
           ORDER BY date DESC, created_at DESC`
        );

    return jsonOk({ reports: res.rows.map(mapReport) });
  } catch (err) {
    console.error("Reports GET error:", err);
    return jsonError("Could not load reports.", 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as Partial<ReportRecord>;
    const type = body.type === "leave" ? "leave" : "visit";
    const today = todayIST();
    const date = String(body.date || today).trim();

    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? new Date(`${date}T00:00:00.000Z`)
      : null;
    if (
      !parsedDate ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== date
    ) {
      return jsonError("Invalid date format.");
    }
    if (type === "visit" && date > today) {
      return jsonError("Visit reports cannot be recorded for future dates.");
    }
    if (type === "leave" && date < today) {
      return jsonError("Cannot mark leave for past dates.");
    }

    if (type === "visit") {
      const leaveCheck = await dbQuery(
        "SELECT id FROM portal_reports WHERE emp_id = $1 AND date = $2 AND type = 'leave'",
        [auth.user.id, date]
      );
      if (leaveCheck.rows[0]) {
        return jsonError("Leave is marked for this date. Cancel leave first to submit a visit report.");
      }
      const docName = String(body.docName || "").trim();
      if (!docName) return jsonError("Enter the doctor name.");
      const docNo = String(body.docNo || "").trim();
      const duplicateVisit = await dbQuery(
        `SELECT id
         FROM portal_reports
         WHERE emp_id = $1 AND date = $2 AND type = 'visit'
           AND (
             ($3 <> '' AND LOWER(BTRIM(doc_no)) = LOWER(BTRIM($3)))
             OR LOWER(BTRIM(doc_name)) = LOWER(BTRIM($4))
           )
         LIMIT 1`,
        [auth.user.id, date, docNo, docName]
      );
      if (duplicateVisit.rows[0]) {
        return jsonError("A visit report for this doctor is already recorded for this date.", 409);
      }
    } else {
      const existing = await dbQuery(
        "SELECT id FROM portal_reports WHERE emp_id = $1 AND date = $2",
        [auth.user.id, date]
      );
      if (existing.rows[0]) {
        return jsonError("A report or leave already exists for this date.");
      }
    }

    const samples: Record<string, number> = {};
    if (body.samples && typeof body.samples === "object") {
      for (const [k, v] of Object.entries(body.samples)) {
        const qty = Number(v);
        if (k && Number.isFinite(qty) && qty > 0) {
          samples[k] = Math.round(qty);
        }
      }
    }

    const products = Array.isArray(body.products)
      ? body.products.map((p) => String(p).trim()).filter(Boolean)
      : [];

    const id = crypto.randomUUID();
    const docName = type === "leave" ? "LEAVE" : String(body.docName || "").trim();
    const orderVal = type === "leave" ? 0 : Math.max(0, Number(body.order) || 0);
    const remark = type === "leave" ? "Leave" : String(body.remark || "").trim();

    await dbQuery(
      `INSERT INTO portal_reports
        (id, type, date, emp_id, emp_name, doc_no, doc_name, spec, cls, products, samples, order_value, remark)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,$12,$13)`,
      [
        id,
        type,
        date,
        auth.user.id,
        auth.user.name,
        type === "leave" ? "" : String(body.docNo || "").trim(),
        docName,
        type === "leave" ? "" : String(body.spec || "").trim(),
        type === "leave" ? "" : String(body.cls || "").trim(),
        JSON.stringify(products),
        JSON.stringify(samples),
        orderVal,
        remark,
      ]
    );

    const report: ReportRecord = {
      id,
      type,
      date,
      emp: auth.user.id,
      empName: auth.user.name,
      docNo: type === "leave" ? "" : String(body.docNo || "").trim(),
      docName,
      spec: type === "leave" ? "" : String(body.spec || "").trim(),
      cls: type === "leave" ? "" : String(body.cls || "").trim(),
      products,
      samples,
      order: orderVal,
      remark,
    };

    return jsonOk({ report }, 201);
  } catch (err) {
    console.error("Reports POST error:", err);
    return jsonError("Could not save report.", 500);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as { ids?: string[]; id?: string };
    const url = new URL(req.url);
    const singleId = url.searchParams.get("id")?.trim() || body.id?.trim();
    const ids = Array.isArray(body.ids)
      ? body.ids.map((x) => String(x).trim()).filter(Boolean)
      : singleId
        ? [singleId]
        : [];

    if (!ids.length) return jsonError("No report ID provided.");

    if (auth.user.role === "admin") {
      await dbQuery("DELETE FROM portal_reports WHERE id = ANY($1::text[])", [ids]);
      return jsonOk({ deleted: ids.length });
    }

    // MRs may only cancel their own upcoming/today leave
    if (ids.length !== 1) return jsonError("Forbidden.", 403);
    const today = todayIST();
    const res = await dbQuery<{ id: string; type: string; date: string; emp_id: string }>(
      "SELECT id, type, date, emp_id FROM portal_reports WHERE id = $1",
      [ids[0]]
    );
    const row = res.rows[0];
    if (!row) return jsonError("Report not found.", 404);
    if (row.emp_id !== auth.user.id || row.type !== "leave" || row.date < today) {
      return jsonError("You can only cancel your own leave for today or upcoming dates.", 403);
    }
    await dbQuery("DELETE FROM portal_reports WHERE id = $1", [row.id]);
    return jsonOk({ deleted: 1 });
  } catch (err) {
    console.error("Reports DELETE error:", err);
    return jsonError("Could not delete report.", 500);
  }
}
