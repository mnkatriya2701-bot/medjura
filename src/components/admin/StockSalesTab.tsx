"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, saveWorkbook } from "@/lib/portal-client";
import {
  formatINR,
  formatMonthLabel,
  moveDirectSupplyLast,
  partyKey,
  slugify,
  todayIST,
  type ProductItem,
  type SessionUser,
  type StockSheetMonth,
} from "@/lib/portal-constants";
import {
  ConfirmDialog,
  FormDialog,
  PortalCard,
  PortalHeading,
  type DialogField,
} from "./PortalUi";

type CellMap = Record<string, string>; // key: `${prodName}::${partyName}::s|c`

export function StockSalesTab({
  user,
  products,
  stockists,
  onCatalogUpdated,
  onToast,
}: {
  user: SessionUser;
  products: ProductItem[];
  stockists: string[];
  onCatalogUpdated: (products: ProductItem[], stockists: string[]) => void;
  onToast: (msg: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const [view, setView] = useState<"month" | "total">("month");
  const [month, setMonth] = useState(() => todayIST().slice(0, 7));
  const [sheet, setSheet] = useState<StockSheetMonth | null>(null);
  const [allMonths, setAllMonths] = useState<StockSheetMonth[]>([]);
  const [cells, setCells] = useState<CellMap>({});
  const [dirtyParties, setDirtyParties] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [confirmState, setConfirmState] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [dialogState, setDialogState] = useState<{
    title: string;
    fields: DialogField[];
    initial: Record<string, string>;
    onSave: (vals: Record<string, string>) => Promise<void>;
  } | null>(null);

  const mergeProducts = (snap: ProductItem[] | undefined, cur: ProductItem[]) => {
    const out = (snap || []).map((x) => ({ ...x }));
    for (const x of cur) {
      if (!out.some((y) => y.name === x.name)) out.push({ ...x });
    }
    return out;
  };

  const mergeParties = (snap: string[] | undefined, cur: string[]) => {
    const out = (snap || []).slice();
    for (const x of cur) {
      if (!out.some((y) => slugify(y) === slugify(x))) out.push(x);
    }
    return moveDirectSupplyLast(out);
  };

  const loadMonthData = async () => {
    setLoading(true);
    try {
      if (view === "total") {
        const res = await apiFetch<{ months: StockSheetMonth[] }>(
          "/api/admin/stock-sales?all=1"
        );
        setAllMonths(res.months);
      } else {
        const res = await apiFetch<{ sheet: StockSheetMonth | null }>(
          `/api/admin/stock-sales?month=${encodeURIComponent(month)}`
        );
        setSheet(res.sheet);
        const nextCells: CellMap = {};
        if (res.sheet) {
          const P = mergeProducts(res.sheet.prod, products);
          const par = mergeParties(res.sheet.parties, stockists);
          for (const p of P) {
            for (const q of par) {
              const row = res.sheet.entries?.[partyKey(q)]?.rows?.[p.name];
              nextCells[`${p.name}::${q}::s`] =
                row?.s != null ? String(row.s) : "";
              nextCells[`${p.name}::${q}::c`] =
                row?.c != null ? String(row.c) : "";
            }
          }
        }
        setCells(nextCells);
        setDirtyParties(new Set());
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load stock & sales");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Load the selected sheet asynchronously; loading clears after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMonthData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, month, products, stockists]);

  const saveCatalog = async (nextProds: ProductItem[], nextParties: string[]) => {
    try {
      const res = await apiFetch<{ products: ProductItem[]; stockists: string[] }>(
        "/api/admin/catalog",
        {
          method: "PUT",
          body: JSON.stringify({ products: nextProds, stockists: nextParties }),
        }
      );
      onCatalogUpdated(res.products, res.stockists);
      onToast("Updated");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not update catalog");
    }
  };

  const bar = (
    <PortalCard>
      <div className="flex flex-wrap gap-1.5 mb-2">
        <button
          type="button"
          onClick={() => setView("month")}
          className={`px-3.5 py-1.5 rounded-full border text-xs font-medium cursor-pointer ${
            view === "month"
              ? "bg-[#2f3e7e] text-white border-[#2f3e7e]"
              : "border-[#dde3f0] dark:border-[#2a3358]"
          }`}
        >
          Month sheet
        </button>
        <button
          type="button"
          onClick={() => setView("total")}
          className={`px-3.5 py-1.5 rounded-full border text-xs font-medium cursor-pointer ${
            view === "total"
              ? "bg-[#2f3e7e] text-white border-[#2f3e7e]"
              : "border-[#dde3f0] dark:border-[#2a3358]"
          }`}
        >
          Total (month-wise)
        </button>
      </div>
      {view === "month" && (
        <>
          <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
            Month
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value || todayIST().slice(0, 7))}
            className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
          />
        </>
      )}
    </PortalCard>
  );

  if (loading) {
    return (
      <>
        {bar}
        <p className="text-sm text-[#66708f] py-4">Loading…</p>
      </>
    );
  }

  if (view === "total") {
    const ms = allMonths;
    const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
    const names = Array.from(
      new Set([
        ...products.map((p) => p.name),
        ...ms.flatMap((m) => (m.prod || []).map((p) => p.name)),
      ])
    );
    const ptsOf = (m: StockSheetMonth | undefined, n: string) =>
      m?.prod?.find((p) => p.name === n)?.pts ??
      products.find((p) => p.name === n)?.pts ??
      0;
    const unit = (m: StockSheetMonth, n: string, K: "s" | "c", pkey?: string) => {
      const keys = pkey ? [pkey] : Object.keys(m.entries || {});
      return keys.reduce(
        (acc, k) => acc + (m.entries?.[k]?.rows?.[n]?.[K] || 0),
        0
      );
    };
    const rupee = (m: StockSheetMonth, K: "s" | "c", pkey?: string) =>
      Math.round(names.reduce((acc, n) => acc + unit(m, n, K, pkey) * ptsOf(m, n), 0));

    const ts = ms.map((m) => rupee(m, "s"));
    const tc = ms.map((m) => rupee(m, "c"));
    const grandS = sum(ts);
    const latestC = tc.length ? tc[tc.length - 1] : 0;
    const lastM = ms[ms.length - 1];

    const partyNames: Record<string, string> = {};
    for (const m of ms) {
      for (const q of m.parties || []) partyNames[slugify(q)] = q;
    }
    for (const q of stockists) partyNames[slugify(q)] ||= q;
    const pSlugs = moveDirectSupplyLast(Object.values(partyNames)).map(slugify);

    const rows = names.map((n, i) => ({
      i,
      n,
      sArr: ms.map((m) => unit(m, n, "s")),
      cArr: ms.map((m) => unit(m, n, "c")),
    }));

    const partyRows = pSlugs.map((sl) => {
      const name = partyNames[sl];
      const k = partyKey(name);
      return {
        name,
        S: ms.map((m) => (m.entries?.[k] ? rupee(m, "s", k) : 0)),
        C: ms.map((m) => (m.entries?.[k] ? rupee(m, "c", k) : 0)),
      };
    });

    const handleExportTotal = () => {
      saveWorkbook("Medjura_Stock_Sales_Total.xlsx", [
        [
          "TOTAL",
          [
            [
              "Sl.No.",
              "Product",
              "PTS",
              ...ms.flatMap((m) => [
                `${formatMonthLabel(m.id)} Secondary`,
                `${formatMonthLabel(m.id)} Closing`,
              ]),
              "Total Secondary",
              "Closing (latest)",
            ],
            ...rows.map((r) => [
              r.i + 1,
              r.n,
              ptsOf(lastM, r.n),
              ...r.sArr.flatMap((x, j) => [x, r.cArr[j]]),
              sum(r.sArr),
              r.cArr.length ? r.cArr[r.cArr.length - 1] : 0,
            ]),
            [
              "",
              "Total (Rupee value)",
              "",
              ...ts.flatMap((x, j) => [x, tc[j]]),
              grandS,
              latestC,
            ],
          ],
        ],
        [
          "Stockist-wise",
          [
            [
              "Stockist",
              ...ms.flatMap((m) => [
                `${formatMonthLabel(m.id)} Secondary`,
                `${formatMonthLabel(m.id)} Closing`,
              ]),
              "Total Secondary",
              "Closing (latest)",
            ],
            ...partyRows.map((r) => [
              r.name,
              ...r.S.flatMap((x, j) => [x, r.C[j]]),
              sum(r.S),
              r.C.length ? r.C[r.C.length - 1] : 0,
            ]),
          ],
        ],
      ]);
      onToast("Excel ready");
    };

    return (
      <>
        {bar}
        {ms.length ? (
          <>
            <div className="grid grid-cols-2 gap-2.5 mb-3.5">
              <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#2f3e7e] to-[#4a63c4]">
                <b className="block text-2xl leading-tight">{formatINR(grandS)}</b>
                <span className="text-xs opacity-90">Secondary sale · all months</span>
              </div>
              <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#5c9e1d] to-[#8dc63f]">
                <b className="block text-2xl leading-tight">{formatINR(latestC)}</b>
                <span className="text-xs opacity-90">
                  Closing stock · {formatMonthLabel(lastM.id)}
                </span>
              </div>
            </div>

            <PortalCard>
              <PortalHeading>TOTAL · month-wise (all stockists, units)</PortalHeading>
              <div className="overflow-x-auto">
                <table className="border-collapse min-w-[620px] text-xs">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                        Sl.No.
                      </th>
                      <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                        Product
                      </th>
                      <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                        PTS
                      </th>
                      {ms.map((m) => (
                        <th
                          key={m.id}
                          colSpan={2}
                          className="border border-[#8a8f98] px-2 py-1.5 bg-[#538135] text-white"
                        >
                          {formatMonthLabel(m.id)}
                        </th>
                      ))}
                      <th colSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#538135] text-white">
                        Total
                      </th>
                    </tr>
                    <tr>
                      {ms.map((m) => (
                        <React.Fragment key={m.id}>
                          <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                            Secondary
                          </th>
                          <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                            Closing
                          </th>
                        </React.Fragment>
                      ))}
                      <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                        Secondary
                      </th>
                      <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                        Closing (latest)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.n}>
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                          {r.i + 1}
                        </td>
                        <td className="border border-[#8a8f98] px-2 py-1 bg-white text-[#111] whitespace-nowrap">
                          {r.n}
                        </td>
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                          {Number(ptsOf(lastM, r.n)).toFixed(2)}
                        </td>
                        {r.sArr.map((x, j) => (
                          <React.Fragment key={j}>
                            <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                              {x}
                            </td>
                            <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                              {r.cArr[j]}
                            </td>
                          </React.Fragment>
                        ))}
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111] font-bold">
                          {sum(r.sArr)}
                        </td>
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111] font-bold">
                          {r.cArr.length ? r.cArr[r.cArr.length - 1] : 0}
                        </td>
                      </tr>
                    ))}
                    <tr className="font-bold">
                      <td colSpan={3} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                        Total (Rupee value)
                      </td>
                      {ts.map((x, j) => (
                        <React.Fragment key={j}>
                          <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                            {x}
                          </td>
                          <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                            {tc[j]}
                          </td>
                        </React.Fragment>
                      ))}
                      <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                        {grandS}
                      </td>
                      <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                        {latestC}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <button
                type="button"
                onClick={handleExportTotal}
                className="mt-3 px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
              >
                Download Excel
              </button>
            </PortalCard>

            <PortalCard>
              <PortalHeading>Stockist-wise value (₹)</PortalHeading>
              <div className="overflow-x-auto">
                <table className="border-collapse min-w-[620px] text-xs">
                  <thead>
                    <tr>
                      <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                        Stockist
                      </th>
                      {ms.map((m) => (
                        <th
                          key={m.id}
                          colSpan={2}
                          className="border border-[#8a8f98] px-2 py-1.5 bg-[#538135] text-white"
                        >
                          {formatMonthLabel(m.id)}
                        </th>
                      ))}
                      <th colSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#538135] text-white">
                        Total
                      </th>
                    </tr>
                    <tr>
                      {ms.map((m) => (
                        <React.Fragment key={m.id}>
                          <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                            Secondary
                          </th>
                          <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                            Closing
                          </th>
                        </React.Fragment>
                      ))}
                      <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                        Secondary
                      </th>
                      <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                        Closing (latest)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {partyRows.map((r) => (
                      <tr key={r.name}>
                        <td className="border border-[#8a8f98] px-2 py-1 bg-white text-[#111] whitespace-nowrap">
                          {r.name}
                        </td>
                        {r.S.map((x, j) => (
                          <React.Fragment key={j}>
                            <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                              {x}
                            </td>
                            <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                              {r.C[j]}
                            </td>
                          </React.Fragment>
                        ))}
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111] font-bold">
                          {sum(r.S)}
                        </td>
                        <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111] font-bold">
                          {r.C.length ? r.C[r.C.length - 1] : 0}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </PortalCard>
          </>
        ) : (
          <PortalCard>
            <p className="text-sm text-[#66708f]">
              No month data yet. Open &quot;Month sheet&quot; and enter data.
            </p>
          </PortalCard>
        )}
      </>
    );
  }

  // Month sheet view
  const P = mergeProducts(sheet?.prod, products);
  const par = mergeParties(sheet?.parties, stockists);

  let totalSecValue = 0;
  let totalClsValue = 0;
  const partyTotals = par.map((q) => {
    let sec = 0;
    let cls = 0;
    for (const p of P) {
      sec += (Number(cells[`${p.name}::${q}::s`]) || 0) * p.pts;
      cls += (Number(cells[`${p.name}::${q}::c`]) || 0) * p.pts;
    }
    totalSecValue += sec;
    totalClsValue += cls;
    return { sec: Math.round(sec), cls: Math.round(cls) };
  });

  const lastUpdated = par
    .filter((q) => sheet?.entries?.[partyKey(q)]?.by)
    .map((q) => {
      const e = sheet!.entries[partyKey(q)];
      return `${q}: ${e.by} · ${(e.at || "").slice(0, 10)}`;
    })
    .join("  |  ");

  const handleCellChange = (prodName: string, partyName: string, kind: "s" | "c", val: string) => {
    setCells((prev) => ({ ...prev, [`${prodName}::${partyName}::${kind}`]: val }));
    setDirtyParties((prev) => {
      const next = new Set(prev);
      next.add(partyName);
      return next;
    });
  };

  const handleSaveMonth = async () => {
    if (!dirtyParties.size) {
      onToast("Nothing changed");
      return;
    }
    const updates: Record<string, Record<string, { s: number | null; c: number | null }>> = {};
    for (const q of dirtyParties) {
      const rows: Record<string, { s: number | null; c: number | null }> = {};
      for (const p of P) {
        const sRaw = cells[`${p.name}::${q}::s`] ?? "";
        const cRaw = cells[`${p.name}::${q}::c`] ?? "";
        if (sRaw !== "" || cRaw !== "") {
          rows[p.name] = {
            s: sRaw === "" ? null : Number(sRaw),
            c: cRaw === "" ? null : Number(cRaw),
          };
        }
      }
      updates[partyKey(q)] = rows;
    }

    setSaving(true);
    try {
      await apiFetch("/api/admin/stock-sales", {
        method: "PUT",
        body: JSON.stringify({
          month,
          prodSnapshot: P,
          partiesSnapshot: par,
          updates,
        }),
      });
      onToast("Saved");
      await loadMonthData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not save month data");
    } finally {
      setSaving(false);
    }
  };

  const handleExportMonth = () => {
    saveWorkbook(`Medjura_Stock_Sales_${month}.xlsx`, [
      [
        formatMonthLabel(month),
        [
          ["Stock and Sales Control Sheet"],
          ["MONTH", formatMonthLabel(month)],
          [],
          [
            "Sl.No.",
            "Product",
            "Pack",
            "PTS",
            ...par.flatMap((q) => [`${q} - Secondary`, `${q} - Closing stock`]),
          ],
          ...P.map((p, i) => [
            i + 1,
            p.name,
            p.pack,
            p.pts,
            ...par.flatMap((q) => [
              cells[`${p.name}::${q}::s`] ?? "",
              cells[`${p.name}::${q}::c`] ?? "",
            ]),
          ]),
          [
            "",
            "Total (Rupee value)",
            "",
            "",
            ...partyTotals.flatMap((t) => [t.sec, t.cls]),
          ],
        ],
      ],
    ]);
    onToast("Excel ready");
  };

  const productFields: DialogField[] = [
    { key: "name", label: "Product name" },
    { key: "pack", label: "Pack (e.g. 10'S)" },
    { key: "pts", label: "PTS", type: "number" },
  ];

  return (
    <>
      {confirmState && (
        <ConfirmDialog
          message={confirmState.message}
          onCancel={() => setConfirmState(null)}
          onConfirm={async () => {
            await confirmState.onConfirm();
            setConfirmState(null);
          }}
        />
      )}

      {dialogState && (
        <FormDialog
          title={dialogState.title}
          fields={dialogState.fields}
          initialValues={dialogState.initial}
          onCancel={() => setDialogState(null)}
          onSave={async (vals) => {
            await dialogState.onSave(vals);
            setDialogState(null);
          }}
        />
      )}

      {bar}

      <div className="grid grid-cols-2 gap-2.5 mb-3.5">
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#2f3e7e] to-[#4a63c4]">
          <b className="block text-2xl leading-tight">{formatINR(Math.round(totalSecValue))}</b>
          <span className="text-xs opacity-90">Secondary sale · {formatMonthLabel(month)}</span>
        </div>
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#5c9e1d] to-[#8dc63f]">
          <b className="block text-2xl leading-tight">{formatINR(Math.round(totalClsValue))}</b>
          <span className="text-xs opacity-90">Closing stock · {formatMonthLabel(month)}</span>
        </div>
      </div>

      <PortalCard>
        <PortalHeading>Stock and Sales Control Sheet · {formatMonthLabel(month)}</PortalHeading>
        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mb-3">
          Fill the grey boxes only. Totals = units × PTS.
          {lastUpdated && (
            <>
              <br />
              Last updated – {lastUpdated}
            </>
          )}
        </p>

        <div className="overflow-x-auto">
          <table className="border-collapse min-w-[620px] text-xs">
            <thead>
              <tr>
                <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                  Sl.No.
                </th>
                <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                  Product
                </th>
                <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                  Pack
                </th>
                <th rowSpan={2} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111]">
                  PTS
                </th>
                {par.map((q) => (
                  <th
                    key={q}
                    colSpan={2}
                    className="border border-[#8a8f98] px-2 py-1.5 bg-[#538135] text-white"
                  >
                    {q}
                  </th>
                ))}
              </tr>
              <tr>
                {par.map((q) => (
                  <React.Fragment key={q}>
                    <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                      Secondary
                      <br />
                      <small className="font-normal">(Units)</small>
                    </th>
                    <th className="border border-[#8a8f98] px-2 py-1 bg-[#fff200] text-[#111]">
                      Closing stock
                      <br />
                      <small className="font-normal">(Units)</small>
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>
            <tbody>
              {P.map((p, i) => (
                <tr key={p.name}>
                  <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                    {i + 1}
                  </td>
                  <td className="border border-[#8a8f98] px-2 py-1 bg-white text-[#111] whitespace-nowrap">
                    {p.name}
                  </td>
                  <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                    {p.pack}
                  </td>
                  <td className="border border-[#8a8f98] px-2 py-1 text-center bg-white text-[#111]">
                    {Number(p.pts).toFixed(2)}
                  </td>
                  {par.map((q) => (
                    <React.Fragment key={q}>
                      <td className="border border-[#8a8f98] p-1 text-center bg-white">
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          value={cells[`${p.name}::${q}::s`] ?? ""}
                          onChange={(e) => handleCellChange(p.name, q, "s", e.target.value)}
                          className="w-[68px] p-1 text-center bg-[#d9dcd7] text-[#111] border border-[#9aa0a6] rounded"
                        />
                      </td>
                      <td className="border border-[#8a8f98] p-1 text-center bg-white">
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          value={cells[`${p.name}::${q}::c`] ?? ""}
                          onChange={(e) => handleCellChange(p.name, q, "c", e.target.value)}
                          className="w-[68px] p-1 text-center bg-[#d9dcd7] text-[#111] border border-[#9aa0a6] rounded"
                        />
                      </td>
                    </React.Fragment>
                  ))}
                </tr>
              ))}
              <tr className="font-bold">
                <td colSpan={4} className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                  Total (Rupee value)
                </td>
                {partyTotals.map((t, j) => (
                  <React.Fragment key={j}>
                    <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                      {t.sec}
                    </td>
                    <td className="border border-[#8a8f98] px-2 py-1.5 bg-[#fff200] text-[#111] text-center">
                      {t.cls}
                    </td>
                  </React.Fragment>
                ))}
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveMonth}
            className="px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save month data"}
          </button>
          <button
            type="button"
            onClick={handleExportMonth}
            className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
          >
            Download Excel
          </button>
          {isAdmin && sheet && (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  message: `Clear all data of ${formatMonthLabel(month)}?`,
                  onConfirm: async () => {
                    await apiFetch(
                      `/api/admin/stock-sales?month=${encodeURIComponent(month)}`,
                      { method: "DELETE" }
                    );
                    onToast("Month cleared");
                    await loadMonthData();
                  },
                })
              }
              className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
            >
              Clear this month
            </button>
          )}
        </div>
      </PortalCard>

      {isAdmin && (
        <>
          <PortalCard>
            <PortalHeading>Products and PTS</PortalHeading>
            {products.map((p, i) => (
              <div
                key={p.name}
                className="flex flex-wrap items-center justify-between gap-2 bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] px-3 py-2 text-sm mt-2"
              >
                <span>
                  {p.name} · {p.pack} · ₹{p.pts}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDialogState({
                        title: "Edit product",
                        fields: productFields,
                        initial: { name: p.name, pack: p.pack, pts: String(p.pts) },
                        onSave: async (vals) => {
                          if (!vals.name) return;
                          const next = products.map((item, idx) =>
                            idx === i
                              ? {
                                  name: vals.name.toUpperCase(),
                                  pack: vals.pack,
                                  pts: Number(vals.pts) || 0,
                                }
                              : item
                          );
                          await saveCatalog(next, stockists);
                        },
                      })
                    }
                    className="text-xs text-[#2f3e7e] dark:text-[#8ea1f2] border border-[#2f3e7e] dark:border-[#8ea1f2] rounded-lg px-2.5 py-0.5 cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        message: "Remove this product from the sheet? Old months keep their data.",
                        onConfirm: async () => {
                          await saveCatalog(
                            products.filter((_, idx) => idx !== i),
                            stockists
                          );
                        },
                      })
                    }
                    className="text-xs text-[#c2392f] dark:text-[#e5766c] border border-[#c2392f] dark:border-[#e5766c] rounded-lg px-2.5 py-0.5 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setDialogState({
                  title: "Add product",
                  fields: productFields,
                  initial: { name: "", pack: "", pts: "" },
                  onSave: async (vals) => {
                    if (!vals.name) return;
                    const next = [
                      ...products,
                      {
                        name: vals.name.toUpperCase(),
                        pack: vals.pack,
                        pts: Number(vals.pts) || 0,
                      },
                    ];
                    await saveCatalog(next, stockists);
                  },
                })
              }
              className="mt-3 px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
            >
              Add product
            </button>
          </PortalCard>

          <PortalCard>
            <PortalHeading>Stockist columns</PortalHeading>
            {stockists.map((q, i) => (
              <div
                key={q}
                className="flex flex-wrap items-center justify-between gap-2 bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] px-3 py-2 text-sm mt-2"
              >
                <span>{q}</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDialogState({
                        title: "Rename stockist",
                        fields: [{ key: "name", label: "Stockist name" }],
                        initial: { name: q },
                        onSave: async (vals) => {
                          if (!vals.name) return;
                          const next = stockists.map((item, idx) =>
                            idx === i ? vals.name.toUpperCase() : item
                          );
                          await saveCatalog(products, next);
                        },
                      })
                    }
                    className="text-xs text-[#2f3e7e] dark:text-[#8ea1f2] border border-[#2f3e7e] dark:border-[#8ea1f2] rounded-lg px-2.5 py-0.5 cursor-pointer"
                  >
                    Rename
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmState({
                        message:
                          "Remove this stockist column? Old months keep their data.",
                        onConfirm: async () => {
                          await saveCatalog(
                            products,
                            stockists.filter((_, idx) => idx !== i)
                          );
                        },
                      })
                    }
                    className="text-xs text-[#c2392f] dark:text-[#e5766c] border border-[#c2392f] dark:border-[#e5766c] rounded-lg px-2.5 py-0.5 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() =>
                setDialogState({
                  title: "Add stockist",
                  fields: [{ key: "name", label: "Stockist name" }],
                  initial: { name: "" },
                  onSave: async (vals) => {
                    if (!vals.name) return;
                    await saveCatalog(products, [...stockists, vals.name.toUpperCase()]);
                  },
                })
              }
              className="mt-3 px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
            >
              Add stockist
            </button>
          </PortalCard>
        </>
      )}
    </>
  );
}
