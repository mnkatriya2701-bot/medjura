"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, exportReportsWorkbook } from "@/lib/portal-client";
import {
  todayIST,
  type DoctorRecord,
  type PortalUserSummary,
  type ReportRecord,
  type SessionUser,
} from "@/lib/portal-constants";
import { ConfirmDialog, PortalCard, ReportsByDay, ReportsDashboard } from "./PortalUi";

function computeMissedDays(
  emp: PortalUserSummary,
  ym: string,
  allReports: ReportRecord[],
  today: string
): number[] {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return [];
  const daysInMonth = new Date(y, m, 0).getDate();
  const out: number[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const ds = `${ym}-${String(d).padStart(2, "0")}`;
    if (ds >= today) break;
    if (new Date(y, m - 1, d).getDay() === 0) continue;
    if (emp.since && ds < emp.since) continue;
    if (!allReports.some((r) => r.emp === emp.id && r.date === ds)) {
      out.push(d);
    }
  }
  return out;
}

export function ReportsTab({
  user,
  employees,
  onToast,
}: {
  user: SessionUser;
  employees: PortalUserSummary[];
  onToast: (msg: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const today = todayIST();

  const [empFilter, setEmpFilter] = useState("");
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [query, setQuery] = useState("");
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmAction, setConfirmAction] = useState<{
    message: string;
    ids: string[];
  } | null>(null);

  const loadReports = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ reports: ReportRecord[] }>("/api/admin/reports");
      setReports(res.reports);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load reports");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id]);

  if (loading) {
    return <p className="text-sm text-[#66708f] py-4">Loading…</p>;
  }

  const q = query.trim().toLowerCase();
  const filtered = reports.filter(
    (r) =>
      (!isAdmin || !empFilter || r.emp === empFilter) &&
      (!month || (r.date || "").startsWith(month)) &&
      (!q || (r.docName || "").toLowerCase().includes(q))
  );

  const mrList = employees.filter((e) => e.role === "mr");
  const missedTargets = empFilter
    ? employees.filter((e) => e.id === empFilter)
    : mrList.length
      ? mrList
      : employees;

  const handleExport = async () => {
    if (!filtered.length) {
      onToast("No reports to export");
      return;
    }
    try {
      const docRes = await apiFetch<{ byEmp: Record<string, DoctorRecord[]> }>(
        "/api/admin/doctors?all=1"
      );
      exportReportsWorkbook(filtered, docRes.byEmp, month || "all");
      onToast("Excel ready");
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not export Excel");
    }
  };

  const executeDelete = async (ids: string[]) => {
    try {
      await apiFetch("/api/admin/reports", {
        method: "DELETE",
        body: JSON.stringify({ ids }),
      });
      setConfirmAction(null);
      onToast(ids.length > 1 ? `${ids.length} reports deleted` : "Report deleted");
      await loadReports();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not delete");
    }
  };

  return (
    <>
      {confirmAction && (
        <ConfirmDialog
          message={confirmAction.message}
          onCancel={() => setConfirmAction(null)}
          onConfirm={() => executeDelete(confirmAction.ids)}
        />
      )}

      {isAdmin ? (
        <PortalCard>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Employee
              </label>
              <select
                value={empFilter}
                onChange={(e) => setEmpFilter(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              >
                <option value="">All</option>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} ({e.role === "admin" ? "Admin" : e.id})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
                Month
              </label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            </div>
          </div>

          <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mt-3 mb-1">
            Search doctor
          </label>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Doctor name"
            className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
          />

          <div className="mt-3 rounded-[10px] px-3 py-2 text-sm border border-[#dde3f0] dark:border-[#2a3358] bg-[#f3f6fb] dark:bg-[#0f1426]">
            {month ? (
              missedTargets.length ? (
                missedTargets.map((e) => {
                  const missed = computeMissedDays(e, month, reports, today);
                  return (
                    <div key={e.id}>
                      <b>{e.name}</b>:{" "}
                      {missed.length
                        ? `no report on day ${missed.join(", ")}`
                        : "all days reported"}
                    </div>
                  );
                })
              ) : (
                "No employees yet."
              )
            ) : (
              "Pick a month to see missed days."
            )}
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            <button
              type="button"
              onClick={handleExport}
              className="px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
            >
              Download Excel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!filtered.length) return;
                setConfirmAction({
                  message: `Delete these ${filtered.length} reports?`,
                  ids: filtered.map((r) => r.id),
                });
              }}
              className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
            >
              Delete shown
            </button>
          </div>
        </PortalCard>
      ) : (
        <PortalCard>
          <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
            Month
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
          />
        </PortalCard>
      )}

      {filtered.length > 0 ? (
        <>
          <ReportsDashboard rows={filtered} isAdmin={isAdmin} month={month} />
          <ReportsByDay
            rows={filtered}
            isAdmin={isAdmin}
            onDelete={(id) =>
              setConfirmAction({ message: "Delete this report?", ids: [id] })
            }
          />
        </>
      ) : (
        <PortalCard>
          <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">
            {isAdmin ? "No reports found." : "No reports for this month."}
          </p>
        </PortalCard>
      )}
    </>
  );
}
