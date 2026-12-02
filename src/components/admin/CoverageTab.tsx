"use client";

import React, { useEffect, useState } from "react";
import { apiFetch, saveWorkbook } from "@/lib/portal-client";
import {
  formatDMY,
  formatShortDate,
  normText,
  todayIST,
  type DoctorRecord,
  type PortalUserSummary,
  type ReportRecord,
  type SessionUser,
} from "@/lib/portal-constants";
import { PortalCard, PortalHeading } from "./PortalUi";

export function CoverageTab({
  user,
  employees,
  onToast,
}: {
  user: SessionUser;
  employees: PortalUserSummary[];
  onToast: (msg: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const mrList = employees.filter((e) => e.role === "mr");
  const selectableUsers = mrList.length ? mrList : employees;

  const [empId, setEmpId] = useState(() =>
    isAdmin ? selectableUsers[0]?.id || "" : user.id
  );
  const [month, setMonth] = useState(() => todayIST().slice(0, 7));
  const [filter, setFilter] = useState<"all" | "none" | "half" | "done">("all");
  const [query, setQuery] = useState("");
  const [doctors, setDoctors] = useState<DoctorRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isAdmin && !selectableUsers.some((e) => e.id === empId)) {
      setEmpId(selectableUsers[0]?.id || "");
    }
  }, [isAdmin, empId, selectableUsers]);

  useEffect(() => {
    const activeId = isAdmin ? empId : user.id;
    if (!activeId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [docRes, repRes] = await Promise.all([
          apiFetch<{ list: DoctorRecord[] }>(
            `/api/admin/doctors?empId=${encodeURIComponent(activeId)}`
          ),
          apiFetch<{ reports: ReportRecord[] }>(
            `/api/admin/reports?empId=${encodeURIComponent(activeId)}`
          ),
        ]);
        if (!cancelled) {
          setDoctors(docRes.list);
          setReports(repRes.reports);
        }
      } catch (err) {
        if (!cancelled) {
          onToast(err instanceof Error ? err.message : "Could not load coverage");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin, empId, user.id]);

  if (isAdmin && !selectableUsers.length) {
    return (
      <PortalCard>
        <p className="text-sm text-[#66708f]">Add employees first.</p>
      </PortalCard>
    );
  }

  if (loading) {
    return <p className="text-sm text-[#66708f] py-4">Loading…</p>;
  }

  const monthVisits = reports.filter(
    (r) => r.type !== "leave" && (r.date || "").startsWith(month)
  );

  const coverageRows = doctors.map((d) => {
    const visits = monthVisits
      .filter(
        (r) =>
          normText(r.docName) === normText(d.name) &&
          (!r.docNo || !d.no || String(r.docNo) === String(d.no))
      )
      .sort((a, b) => a.date.localeCompare(b.date));
    const status: "done" | "half" | "none" =
      visits.length >= 2 ? "done" : visits.length === 1 ? "half" : "none";
    return { d, visits, status };
  });

  const doneCount = coverageRows.filter((x) => x.status === "done").length;
  const halfCount = coverageRows.filter((x) => x.status === "half").length;
  const noneCount = coverageRows.length - doneCount - halfCount;
  const gotVisits = coverageRows.reduce((acc, x) => acc + Math.min(x.visits.length, 2), 0);
  const targetVisits = coverageRows.length * 2;
  const pct = targetVisits ? Math.round((gotVisits * 100) / targetVisits) : 0;

  const nq = normText(query);
  const visibleRows = coverageRows.filter(
    (x) =>
      (filter === "all" || x.status === filter) &&
      (!nq || normText(x.d.name).includes(nq))
  );

  const handleExport = () => {
    saveWorkbook(`Medjura_Coverage_${month}.xlsx`, [
      [
        "Coverage",
        [
          [
            "No",
            "Doctor name",
            "Speciality",
            "Class",
            "Mobile",
            "Visit 1",
            "Visit 2",
            "Visit 3+",
            "Visits",
            "Target",
            "Status",
          ],
          ...coverageRows.map((x) => {
            const dt = x.visits.map((r) => formatDMY(r.date));
            return [
              x.d.no,
              x.d.name,
              x.d.spec,
              x.d.cls,
              x.d.mobile,
              dt[0] || "",
              dt[1] || "",
              dt.slice(2).join(", "),
              x.visits.length,
              2,
              x.status === "done"
                ? "Done"
                : x.status === "half"
                  ? "1 visit"
                  : "Not visited",
            ];
          }),
        ],
      ],
    ]);
    onToast("Excel ready");
  };

  return (
    <>
      <PortalCard>
        {isAdmin && (
          <>
            <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
              Employee
            </label>
            <select
              value={empId}
              onChange={(e) => setEmpId(e.target.value)}
              className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm mb-3"
            >
              {selectableUsers.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </>
        )}

        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
          Month
        </label>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value || todayIST().slice(0, 7))}
          className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
        />

        <PortalHeading className="mt-4">Target: 2 visits per doctor</PortalHeading>
        <div className="h-3.5 bg-[#f3f6fb] dark:bg-[#0f1426] rounded-full overflow-hidden border border-[#dde3f0] dark:border-[#2a3358]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#4a9fd4] to-[#8dc63f]"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mt-1.5">
          <b>{pct}%</b> complete · {gotVisits} of {targetVisits} visits
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
          {[
            [coverageRows.length, "Doctors"],
            [doneCount, "2 visits done"],
            [halfCount, "1 visit"],
            [noneCount, "Not visited"],
          ].map(([val, lbl]) => (
            <div
              key={String(lbl)}
              className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] py-2 px-1 text-center"
            >
              <b className="block text-base text-[#2f3e7e] dark:text-[#8ea1f2]">{val}</b>
              <span className="text-[0.7rem] text-[#66708f]">{lbl}</span>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="mt-3 px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
        >
          Download Excel
        </button>
      </PortalCard>

      <PortalCard>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {(
            [
              ["all", "All"],
              ["none", "Not visited"],
              ["half", "1 visit"],
              ["done", "Done"],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilter(k)}
              className={`px-3.5 py-1.5 rounded-full border text-xs font-medium cursor-pointer ${
                filter === k
                  ? "bg-[#2f3e7e] text-white border-[#2f3e7e]"
                  : "border-[#dde3f0] dark:border-[#2a3358]"
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search doctor"
          className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
        />

        {visibleRows.length ? (
          visibleRows.map((x, idx) => (
            <div
              key={`${x.d.no}-${x.d.name}-${idx}`}
              className={`flex items-center justify-between gap-2.5 px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] border-l-4 rounded-xl mt-2 ${
                x.status === "done"
                  ? "border-l-[#8dc63f]"
                  : x.status === "half"
                    ? "border-l-[#f0aa3c]"
                    : "border-l-[#c2392f]"
              }`}
            >
              <div>
                <b className="text-sm">Dr. {x.d.name}</b>
                <div className="text-xs text-[#66708f] dark:text-[#98a2c4]">
                  {x.d.spec}
                  {x.d.cls ? ` · Class ${x.d.cls}` : ""}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="inline-flex gap-1">
                  <i
                    className={`w-3.5 h-3.5 rounded-full border-2 ${
                      x.visits.length >= 1
                        ? "bg-[#8dc63f] border-[#8dc63f]"
                        : "border-[#dde3f0] dark:border-[#2a3358]"
                    }`}
                  />
                  <i
                    className={`w-3.5 h-3.5 rounded-full border-2 ${
                      x.visits.length >= 2
                        ? "bg-[#8dc63f] border-[#8dc63f]"
                        : "border-[#dde3f0] dark:border-[#2a3358]"
                    }`}
                  />
                </span>
                <div className="text-xs text-[#66708f] dark:text-[#98a2c4]">
                  {x.visits.length
                    ? x.visits.map((r) => formatShortDate(r.date)).join(" · ")
                    : "No visit"}
                </div>
              </div>
            </div>
          ))
        ) : (
          <p className="text-sm text-[#66708f] mt-3">No doctors found.</p>
        )}
      </PortalCard>
    </>
  );
}
