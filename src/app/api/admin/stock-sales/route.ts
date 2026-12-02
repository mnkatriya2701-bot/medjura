import { dbQuery, withTransaction } from "@/lib/db";
import { jsonError, jsonOk, loadCatalog, requireAdmin, requireUser } from "@/lib/portal-api";
import type { ProductItem, StockistEntry, StockSheetMonth } from "@/lib/portal-constants";

export const dynamic = "force-dynamic";

interface SSheetRow {
  month: string;
  prod_snapshot: ProductItem[];
  parties_snapshot: string[];
  entries: Record<string, StockistEntry>;
}

function mapMonth(r: SSheetRow): StockSheetMonth {
  return {
    id: r.month,
    prod: Array.isArray(r.prod_snapshot) ? r.prod_snapshot : [],
    parties: Array.isArray(r.parties_snapshot) ? r.parties_snapshot : [],
    entries: r.entries && typeof r.entries === "object" ? r.entries : {},
  };
}

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const url = new URL(req.url);
    const all = url.searchParams.get("all") === "1";
    const month = url.searchParams.get("month")?.trim();

    if (all) {
      const res = await dbQuery<SSheetRow>(
        "SELECT month, prod_snapshot, parties_snapshot, entries FROM portal_ssheet ORDER BY month ASC"
      );
      return jsonOk({ months: res.rows.map(mapMonth) });
    }

    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return jsonError("Provide a valid month (YYYY-MM).");
    }

    const res = await dbQuery<SSheetRow>(
      "SELECT month, prod_snapshot, parties_snapshot, entries FROM portal_ssheet WHERE month = $1",
      [month]
    );
    return jsonOk({ sheet: res.rows[0] ? mapMonth(res.rows[0]) : null });
  } catch (err) {
    console.error("Stock-sales GET error:", err);
    return jsonError("Could not load stock & sales data.", 500);
  }
}

export async function PUT(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      month?: string;
      prodSnapshot?: ProductItem[];
      partiesSnapshot?: string[];
      updates?: Record<string, Record<string, { s: number | null; c: number | null }>>;
    };
    const month = String(body.month || "").trim();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return jsonError("Invalid month format.");
    }
    const updates = body.updates || {};
    const updateKeys = Object.keys(updates).filter((k) => k.startsWith("p_"));
    if (!updateKeys.length) {
      return jsonError("No stockist updates provided.");
    }

    const catalog = await loadCatalog();
    const nowIso = new Date().toISOString();

    const saved = await withTransaction(async (client) => {
      const curRes = await client.query<SSheetRow>(
        "SELECT month, prod_snapshot, parties_snapshot, entries FROM portal_ssheet WHERE month = $1 FOR UPDATE",
        [month]
      );
      const cur = curRes.rows[0];
      const prodSnapshot = cur?.prod_snapshot?.length
        ? cur.prod_snapshot
        : body.prodSnapshot?.length
          ? body.prodSnapshot
          : catalog.products;
      const partiesSnapshot = cur?.parties_snapshot?.length
        ? cur.parties_snapshot
        : body.partiesSnapshot?.length
          ? body.partiesSnapshot
          : catalog.stockists;

      // Merge any newly added products or stockists into the month snapshot
      for (const p of catalog.products) {
        if (!prodSnapshot.some((x) => x.name === p.name)) prodSnapshot.push(p);
      }
      for (const s of catalog.stockists) {
        if (!partiesSnapshot.includes(s)) partiesSnapshot.push(s);
      }

      const entries: Record<string, StockistEntry> = { ...(cur?.entries || {}) };
      for (const k of updateKeys) {
        entries[k] = {
          rows: updates[k],
          by: auth.user.name,
          at: nowIso,
        };
      }

      await client.query(
        `INSERT INTO portal_ssheet (month, prod_snapshot, parties_snapshot, entries, updated_at)
         VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, NOW())
         ON CONFLICT (month) DO UPDATE SET
           prod_snapshot = EXCLUDED.prod_snapshot,
           parties_snapshot = EXCLUDED.parties_snapshot,
           entries = EXCLUDED.entries,
           updated_at = NOW()`,
        [month, JSON.stringify(prodSnapshot), JSON.stringify(partiesSnapshot), JSON.stringify(entries)]
      );

      return { id: month, prod: prodSnapshot, parties: partiesSnapshot, entries };
    });

    return jsonOk({ sheet: saved });
  } catch (err) {
    console.error("Stock-sales PUT error:", err);
    return jsonError("Could not save stock & sales data.", 500);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const url = new URL(req.url);
    const month = url.searchParams.get("month")?.trim() || "";
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return jsonError("Invalid month format.");
    }
    await dbQuery("DELETE FROM portal_ssheet WHERE month = $1", [month]);
    return jsonOk({ deleted: month });
  } catch (err) {
    console.error("Stock-sales DELETE error:", err);
    return jsonError("Could not clear month data.", 500);
  }
}
