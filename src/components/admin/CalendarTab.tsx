"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/portal-client";
import {
  formatLongDate,
  parseDayMonth,
  todayIST,
  type DoctorRecord,
  type PortalUserSummary,
  type ReportRecord,
  type SessionUser,
} from "@/lib/portal-constants";
import {
  CompanyContactCard,
  ConfirmDialog,
  PortalCard,
  PortalHeading,
  ReportEntryList,
} from "./PortalUi";

interface CalendarEvent {
  d: DoctorRecord;
  k: string;
  emp: string;
}

function buildEventMap(
  lists: Array<{ emp: string; list: DoctorRecord[] }>,
  ym: string
): Record<string, CalendarEvent[]> {
  const monthNum = Number(ym.split("-")[1]);
  const out: Record<string, CalendarEvent[]> = {};
  for (const { emp, list } of lists) {
    for (const d of list) {
      const pairs: Array<[string, string]> = [
        ["Birthday", d.bday],
        ["Marriage anniversary", d.anniv],
        ["Hospital anniversary", d.hanniv],
      ];
      for (const [k, v] of pairs) {
        const parsed = parseDayMonth(v);
        if (parsed && parsed.m === monthNum) {
          const ds = `${ym}-${String(parsed.d).padStart(2, "0")}`;
          (out[ds] ||= []).push({ d, k, emp });
        }
      }
    }
  }
  return out;
}

const eventIcon = (k: string) =>
  k === "Birthday" ? "🎂" : k.startsWith("Marriage") ? "💍" : "🏥";

export function CalendarTab({
  user,
  employees,
  myDoctors,
  onGoNewReport,
  onToast,
}: {
  user: SessionUser;
  employees: PortalUserSummary[];
  myDoctors: DoctorRecord[];
  onGoNewReport: () => void;
  onToast: (msg: string) => void;
}) {
  const isAdmin = user.role === "admin";
  const today = todayIST();

  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState(() => today);
  const [empFilter, setEmpFilter] = useState("");
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [doctorsByEmp, setDoctorsByEmp] = useState<Record<string, DoctorRecord[]>>({});
  const [loading, setLoading] = useState(true);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const repPromise = apiFetch<{ reports: ReportRecord[] }>("/api/admin/reports");
      if (isAdmin) {
        const [repRes, docRes] = await Promise.all([
          repPromise,
          apiFetch<{ byEmp: Record<string, DoctorRecord[]> }>("/api/admin/doctors?all=1"),
        ]);
        setReports(repRes.reports);
        setDoctorsByEmp(docRes.byEmp);
      } else {
        const repRes = await repPromise;
        setReports(repRes.reports);
        setDoctorsByEmp({ [user.id]: myDoctors });
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load calendar");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, isAdmin, myDoctors]);

  if (loading) {
    return <p className="text-sm text-[#66708f] py-4">Loading…</p>;
  }

  const mrEmployees = employees.filter((e) => e.role === "mr");
  const visibleLists = isAdmin
    ? (empFilter ? employees.filter((e) => e.id === empFilter) : employees).map((e) => ({
        emp: e.name,
        list: doctorsByEmp[e.id] || [],
      }))
    : [{ emp: "", list: myDoctors }];

  const evMap = buildEventMap(visibleLists, month);
  const filteredReports =
    isAdmin && empFilter ? reports.filter((r) => r.emp === empFilter) : reports;

  const [yearNum, monthNum] = month.split("-").map(Number);
  const firstDow = new Date(yearNum, monthNum - 1, 1).getDay();
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const monthTitle = new Date(yearNum, monthNum - 1, 1).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const meSummary = employees.find((e) => e.id === user.id);

  // Today / tomorrow reminders for non-admin
  const reminders: Array<{ when: string; d: DoctorRecord; k: string }> = [];
  if (!isAdmin) {
    const [ty, tm, td] = today.split("-").map(Number);
    const tDate = new Date(ty, tm - 1, td);
    const tmDate = new Date(ty, tm - 1, td + 1);
    for (const d of myDoctors) {
      for (const [k, v] of [
        ["Birthday", d.bday],
        ["Marriage anniversary", d.anniv],
        ["Hospital anniversary", d.hanniv],
      ] as Array<[string, string]>) {
        const parsed = parseDayMonth(v);
        if (!parsed) continue;
        if (parsed.d === tDate.getDate() && parsed.m === tDate.getMonth() + 1) {
          reminders.push({ when: "Today", d, k });
        } else if (parsed.d === tmDate.getDate() && parsed.m === tmDate.getMonth() + 1) {
          reminders.push({ when: "Tomorrow", d, k });
        }
      }
    }
  }

  const dayReports = filteredReports.filter((r) => r.date === selectedDate);
  const dayLeave = dayReports.find((r) => r.type === "leave");
  const dayVisits = dayReports.filter((r) => r.type !== "leave");
  const dayEvents = evMap[selectedDate] || [];
  const monthEventKeys = Object.keys(evMap).sort();

  const shiftMonth = (delta: number) => {
    const next = new Date(yearNum, monthNum - 1 + delta, 1);
    setMonth(`${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`);
  };

  const handleMarkLeave = async () => {
    try {
      await apiFetch("/api/admin/reports", {
        method: "POST",
        body: JSON.stringify({ type: "leave", date: selectedDate }),
      });
      onToast("Leave marked");
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not mark leave");
    }
  };

  const handleCancelLeave = async () => {
    if (!dayLeave) return;
    try {
      await apiFetch(`/api/admin/reports?id=${encodeURIComponent(dayLeave.id)}`, {
        method: "DELETE",
      });
      onToast("Leave cancelled");
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not cancel leave");
    }
  };

  const handleDeleteReport = async (id: string) => {
    try {
      await apiFetch(`/api/admin/reports?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setConfirmDelId(null);
      onToast("Report deleted");
      await loadData();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not delete report");
    }
  };

  return (
    <>
      {confirmDelId && (
        <ConfirmDialog
          message="Delete this report?"
          onCancel={() => setConfirmDelId(null)}
          onConfirm={() => handleDeleteReport(confirmDelId)}
        />
      )}

      {!isAdmin ? (
        <PortalCard>
          <PortalHeading>Reminders</PortalHeading>
          {reminders.length ? (
            reminders.map((x, idx) => (
              <div
                key={idx}
                className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] px-3 py-2 text-sm mt-2"
              >
                <b>{x.when}</b> · Dr. {x.d.name} · {x.k}
                {x.d.mobile ? ` · ${x.d.mobile}` : ""}
              </div>
            ))
          ) : (
            <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">
              No doctor birthdays or anniversaries today or tomorrow.
            </p>
          )}
        </PortalCard>
      ) : (
        <PortalCard>
          <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
            Employee
          </label>
          <select
            value={empFilter}
            onChange={(e) => setEmpFilter(e.target.value)}
            className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
          >
            <option value="">All users</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} ({e.role === "admin" ? "Admin" : e.id})
              </option>
            ))}
          </select>
        </PortalCard>
      )}

      <PortalCard>
        <div className="flex justify-between items-center">
          <button
            type="button"
            onClick={() => shiftMonth(-1)}
            className="px-4 py-1.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-bold cursor-pointer"
          >
            ‹
          </button>
          <PortalHeading className="!mb-0">{monthTitle}</PortalHeading>
          <button
            type="button"
            onClick={() => shiftMonth(1)}
            className="px-4 py-1.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-bold cursor-pointer"
          >
            ›
          </button>
        </div>

        <div className="grid grid-cols-7 gap-1.5 mt-3 text-center text-xs text-[#66708f] font-semibold">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 mt-1.5">
          {Array.from({ length: firstDow }, (_, i) => (
            <div key={`empty-${i}`} />
          ))}
          {Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const ds = `${month}-${String(d).padStart(2, "0")}`;
            const dow = (firstDow + d - 1) % 7;
            const rs = filteredReports.filter((r) => r.date === ds);
            const visitsCount = rs.filter((r) => r.type !== "leave").length;
            const leaveCount = rs.length - visitsCount;
            const hasEvents = Boolean(evMap[ds]?.length);

            let bg = "bg-[#f3f6fb] dark:bg-[#0f1426]";
            let label = "";
            let opacity = "";

            if (isAdmin) {
              if (visitsCount) {
                bg = "bg-[#8dc63f]/30";
                label = `${visitsCount} visits${leaveCount ? ` · ${leaveCount} leave` : ""}`;
              } else if (leaveCount) {
                bg = "bg-[#f0aa3c]/30";
                label = `${leaveCount} leave`;
              }
            } else {
              if (rs.some((r) => r.type === "leave")) {
                bg = "bg-[#f0aa3c]/30";
                label = "Leave";
              } else if (visitsCount) {
                bg = "bg-[#8dc63f]/30";
                label = `${visitsCount}${visitsCount > 1 ? " visits" : " visit"}`;
              } else if (ds < today) {
                if (dow === 0) {
                  opacity = "opacity-50";
                  label = "Off";
                } else if (!(meSummary?.since && ds < meSummary.since)) {
                  bg = "bg-[#c2392f]/15";
                  label = "Missed";
                }
              }
            }

            return (
              <button
                key={ds}
                type="button"
                onClick={() => setSelectedDate(ds)}
                className={`flex flex-col items-center justify-center min-h-[56px] px-0.5 py-1 rounded-[10px] border cursor-pointer ${bg} ${opacity} ${
                  ds === today
                    ? "border-2 border-[#2f3e7e] dark:border-[#5b70d1]"
                    : "border-[#dde3f0] dark:border-[#2a3358]"
                } ${hasEvents ? "shadow-[inset_0_0_0_2px_#e0587a]" : ""} ${
                  ds === selectedDate ? "outline-2 outline-[#8dc63f] outline-offset-1" : ""
                }`}
              >
                <b className={ds === today ? "text-[#2f3e7e] dark:text-[#8ea1f2]" : ""}>{d}</b>
                {label && (
                  <small className="text-[0.6rem] leading-tight text-[#66708f] dark:text-[#98a2c4] text-center">
                    {label}
                  </small>
                )}
                {hasEvents && <span className="text-[0.7rem] leading-none">🎂{evMap[ds].length}</span>}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mt-3">
          {isAdmin
            ? "Pink border 🎂 = doctor birthday or anniversary. Green = visits reported, yellow = leave."
            : "Pink border 🎂 = doctor birthday or anniversary. The day changes at 12 midnight IST. A past day with no report or leave shows as Missed and cannot be filled later. Sunday is off."}
        </p>
      </PortalCard>

      <PortalCard>
        <PortalHeading>Birthdays and anniversaries · {monthTitle}</PortalHeading>
        {monthEventKeys.length ? (
          monthEventKeys.map((ds) => (
            <div
              key={ds}
              className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#e0587a] rounded-[10px] px-3 py-2 text-sm mt-2"
            >
              <b>{formatLongDate(ds)}</b>
              {evMap[ds].map((x, idx) => (
                <div key={idx} className="mt-0.5">
                  {eventIcon(x.k)} Dr. {x.d.name} · {x.k}
                  {x.emp ? ` · ${x.emp}` : ""}
                  {x.d.mobile ? ` · ${x.d.mobile}` : ""}
                </div>
              ))}
            </div>
          ))
        ) : (
          <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">
            No birthdays or anniversaries this month.
          </p>
        )}
      </PortalCard>

      <PortalCard className="overflow-x-auto">
        <PortalHeading>{formatLongDate(selectedDate)}</PortalHeading>
        {dayEvents.map((x, idx) => (
          <div
            key={idx}
            className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#e0587a] rounded-[10px] px-3 py-2 text-sm mb-2"
          >
            {eventIcon(x.k)} <b>Dr. {x.d.name}</b> · {x.k}
            {x.emp ? ` · ${x.emp}` : ""}
            {x.d.mobile ? ` · ${x.d.mobile}` : ""}
          </div>
        ))}

        {!isAdmin && dayLeave && (
          <div className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] px-3 py-2 text-sm mb-2">
            On leave
          </div>
        )}

        {(isAdmin ? dayReports : dayVisits).length > 0 ? (
          <ReportEntryList
            rows={isAdmin ? dayReports : dayVisits}
            isAdmin={isAdmin}
            onDelete={(id) => setConfirmDelId(id)}
          />
        ) : (
          !dayLeave && (
            <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">
              {isAdmin ? "No reports on this day." : "No report for this day."}
            </p>
          )
        )}

        {!isAdmin && (
          <div className="flex flex-wrap gap-2 mt-3">
            {selectedDate === today && !dayLeave && (
              <button
                type="button"
                onClick={onGoNewReport}
                className="px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
              >
                New report
              </button>
            )}
            {selectedDate >= today && !dayLeave && !dayVisits.length && (
              <button
                type="button"
                onClick={handleMarkLeave}
                className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
              >
                Mark leave
              </button>
            )}
            {selectedDate >= today && dayLeave && (
              <button
                type="button"
                onClick={handleCancelLeave}
                className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
              >
                Cancel leave
              </button>
            )}
            {selectedDate < today && (
              <p className="text-xs text-[#66708f] dark:text-[#98a2c4]">Past days are locked.</p>
            )}
          </div>
        )}
      </PortalCard>

      <CompanyContactCard />
    </>
  );
}
