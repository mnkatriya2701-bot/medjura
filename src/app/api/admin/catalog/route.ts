import { withTransaction } from "@/lib/db";
import { jsonError, jsonOk, loadCatalog, requireAdmin } from "@/lib/portal-api";
import { slugify, type ProductItem } from "@/lib/portal-constants";

export async function PUT(req: Request) {
  const auth = await requireAdmin();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      products?: ProductItem[];
      stockists?: string[];
    };

    await withTransaction(async (client) => {
      if (Array.isArray(body.products)) {
        await client.query("DELETE FROM portal_products");
        const seen = new Set<string>();
        let idx = 0;
        for (const p of body.products) {
          const name = String(p.name || "").trim().toUpperCase();
          if (!name || seen.has(name)) continue;
          seen.add(name);
          await client.query(
            "INSERT INTO portal_products (name, pack, pts, sort_order) VALUES ($1, $2, $3, $4)",
            [name, String(p.pack || "").trim(), Number(p.pts) || 0, idx++]
          );
        }
      }

      if (Array.isArray(body.stockists)) {
        await client.query("DELETE FROM portal_stockists");
        const seen = new Set<string>();
        let idx = 0;
        for (const s of body.stockists) {
          const name = String(s || "").trim().toUpperCase();
          const slug = slugify(name);
          if (!name || seen.has(slug)) continue;
          seen.add(slug);
          await client.query(
            "INSERT INTO portal_stockists (name, slug, sort_order) VALUES ($1, $2, $3)",
            [name, slug, idx++]
          );
        }
      }
    });

    const catalog = await loadCatalog();
    return jsonOk(catalog);
  } catch (err) {
    console.error("Catalog PUT error:", err);
    return jsonError("Could not update catalog.", 500);
  }
}
