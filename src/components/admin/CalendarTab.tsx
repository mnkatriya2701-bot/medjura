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

interface DoctorCalendarEvent {
  d: DoctorRecord;
  k: string;
  emps: string[];
}

interface UserCalendarEvent {
  id: string;
  title: string;
  date: string;
  description: string;
  createdBy: string;
  creatorName: string;
}

interface PublicHoliday {
  date: string;
  title: string;
  kind: "Public holiday" | "Observance";
}

function buildEventMap(
  lists: Array<{ emp: string; list: DoctorRecord[] }>,
  ym: string
): Record<string, DoctorCalendarEvent[]> {
  const monthNum = Number(ym.split("-")[1]);
  const out: Record<string, DoctorCalendarEvent[]> = {};
  const seen = new Map<string, DoctorCalendarEvent>();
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
          const identity = `${ds}|${k}|${d.name.trim().toLowerCase()}|${d.mobile.replace(/\D/g, "")}`;
          const existing = seen.get(identity);
          if (existing) {
            if (emp && !existing.emps.includes(emp)) existing.emps.push(emp);
            continue;
          }
          const event = { d, k, emps: emp ? [emp] : [] };
          seen.set(identity, event);
          (out[ds] ||= []).push(event);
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
  const [userEvents, setUserEvents] = useState<UserCalendarEvent[]>([]);
  const [holidays, setHolidays] = useState<PublicHoliday[]>([]);
  const [holidayError, setHolidayError] = useState("");
  const [calendarItemsLoading, setCalendarItemsLoading] = useState(true);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);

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

  const loadCalendarItems = async () => {
    try {
      const data = await apiFetch<{
        events: UserCalendarEvent[];
        holidays: PublicHoliday[];
        holidayError: string;
      }>(`/api/admin/calendar-events?month=${encodeURIComponent(month)}`);
      setUserEvents(data.events);
      setHolidays(data.holidays);
      setHolidayError(data.holidayError);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load calendar events");
    } finally {
      setCalendarItemsLoading(false);
    }
  };

  useEffect(() => {
    // Load results asynchronously; the initial busy state is set before this effect runs.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id, isAdmin, myDoctors]);

  useEffect(() => {
    // This effect starts an async fetch; the busy state is cleared after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadCalendarItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  if (loading) {
    return <p className="text-sm text-[#66708f] py-4">Loading…</p>;
  }

  const visibleLists = isAdmin
    ? (empFilter ? employees.filter((e) => e.id === empFilter) : employees).map((e) => ({
        emp: e.name,
        list: doctorsByEmp[e.id] || [],
      }))
    : [{ emp: "", list: myDoctors }];

  const evMap = buildEventMap(visibleLists, month);
  const userEventMap = userEvents.reduce<Record<string, UserCalendarEvent[]>>((map, event) => {
    (map[event.date] ||= []).push(event);
    return map;
  }, {});
  const holidayMap = holidays.reduce<Record<string, PublicHoliday[]>>((map, holiday) => {
    (map[holiday.date] ||= []).push(holiday);
    return map;
  }, {});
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
  const selectedUserEvents = userEventMap[selectedDate] || [];
  const selectedHolidays = holidayMap[selectedDate] || [];
  const monthEventKeys = Object.keys(evMap).sort();
  const calendarItemDates = Array.from(
    new Set([...Object.keys(userEventMap), ...Object.keys(holidayMap)])
  )
    .filter((date) => date.startsWith(`${month}-`))
    .sort();

  const shiftMonth = (delta: number) => {
    const next = new Date(yearNum, monthNum - 1 + delta, 1);
    const nextMonth = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}`;
    const selectedDay = Number(selectedDate.slice(-2));
    const day = Math.min(selectedDay, new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate());
    setCalendarItemsLoading(true);
    setMonth(nextMonth);
    setSelectedDate(`${nextMonth}-${String(day).padStart(2, "0")}`);
  };

  const handleCreateCalendarEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/api/admin/calendar-events", {
        method: "POST",
        body: JSON.stringify({
          title: eventTitle,
          description: eventDescription,
          date: selectedDate,
        }),
      });
      setEventTitle("");
      setEventDescription("");
      onToast("Calendar event added");
      setCalendarItemsLoading(true);
      await loadCalendarItems();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not add calendar event");
    }
  };

  const handleDeleteCalendarEvent = async (id: string) => {
    try {
      await apiFetch(`/api/admin/calendar-events?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      setConfirmDeleteEventId(null);
      onToast("Calendar event deleted");
      setCalendarItemsLoading(true);
      await loadCalendarItems();
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not delete calendar event");
    }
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
      {confirmDeleteEventId && (
        <ConfirmDialog
          message="Delete this calendar event?"
          onCancel={() => setConfirmDeleteEventId(null)}
          onConfirm={() => handleDeleteCalendarEvent(confirmDeleteEventId)}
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
            const dayHolidays = holidayMap[ds] || [];
            const dayUserEvents = userEventMap[ds] || [];
            const isPublicHoliday = dayHolidays.some((holiday) => holiday.kind === "Public holiday");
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
              } else if (ds < today && !isPublicHoliday) {
                if (dow === 0) {
                  opacity = "opacity-50";
                  label = "Off";
                } else if (!(meSummary?.since && ds < meSummary.since)) {
                  bg = "bg-[#c2392f]/15";
                  label = "Missed";
                }
              }
            }
            if (isPublicHoliday && !visitsCount && !leaveCount && (isAdmin || dow !== 0)) {
              bg = "bg-[#fef3c7] dark:bg-[#3b2f13]";
              if (label === "Missed") label = "";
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
                {dayHolidays.length > 0 && (
                  <small className="max-w-full truncate text-[0.55rem] leading-tight text-[#9a6500]" title={dayHolidays.map((holiday) => holiday.title).join(", ")}>
                    {dayHolidays.some((holiday) => holiday.kind === "Public holiday") ? "Holiday" : "Observance"}
                  </small>
                )}
                {dayUserEvents.length > 0 && (
                  <small className="max-w-full truncate text-[0.55rem] leading-tight text-[#2f3e7e] dark:text-[#aebbf5]">
                    {dayUserEvents.length} event{dayUserEvents.length === 1 ? "" : "s"}
                  </small>
                )}
                {hasEvents && <span className="text-[0.7rem] leading-none">🎂{evMap[ds].length}</span>}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mt-3">
          {isAdmin
            ? "Pink border 🎂 = doctor birthday or anniversary. Green = visits, yellow = leave, pale yellow = public holiday."
            : "Pink border 🎂 = doctor birthday or anniversary. Green = visits, yellow = leave, pale yellow = public holiday. Past working days without reports show as Missed; Sundays are off."}
        </p>
      </PortalCard>

      <PortalCard>
        <PortalHeading>India holidays and events · {monthTitle}</PortalHeading>
        <p className="mb-2 text-xs text-[#66708f] dark:text-[#98a2c4]">
          Holiday and observance data from Google Calendar.
        </p>
        {calendarItemsLoading && (
          <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">Loading holidays and events…</p>
        )}
        {holidayError && (
          <p role="status" className="mb-2 text-sm text-[#9a6500]">{holidayError}</p>
        )}
        {!calendarItemsLoading && calendarItemDates.length === 0 && (
          <p className="text-sm text-[#66708f] dark:text-[#98a2c4]">
            No public holidays or custom events this month.
          </p>
        )}
        {calendarItemDates.map((date) => (
          <div
            key={date}
            className="mt-2 rounded-[10px] border border-[#dde3f0] bg-[#f8fafc] px-3 py-2 text-sm dark:border-[#2a3358] dark:bg-[#0f1426]"
          >
            <b>{formatLongDate(date)}</b>
            {(holidayMap[date] || []).map((holiday) => (
              <div key={`${holiday.date}-${holiday.title}`} className="mt-1 text-[#8a5b00] dark:text-[#f2c45c]">
                🇮🇳 {holiday.title} · {holiday.kind}
              </div>
            ))}
            {(userEventMap[date] || []).map((event) => (
              <div key={event.id} className="mt-1 text-[#2f3e7e] dark:text-[#aebbf5]">
                📌 {event.title} · {event.creatorName}
              </div>
            ))}
          </div>
        ))}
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
                  {x.emps.length ? ` · ${x.emps.join(", ")}` : ""}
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
        <form onSubmit={handleCreateCalendarEvent} className="mb-3 rounded-xl border border-[#dde3f0] bg-[#f8fafc] p-3 dark:border-[#2a3358] dark:bg-[#0f1426]">
          <p className="mb-2 text-sm font-semibold">Add an event for this day</p>
          <div className="grid gap-2 sm:grid-cols-[1fr_1.5fr_auto]">
            <input
              aria-label="Event title"
              required
              maxLength={120}
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event title"
              className="min-w-0 rounded-[10px] border border-[#dde3f0] bg-white px-3 py-2 text-sm dark:border-[#2a3358] dark:bg-[#171e38]"
            />
            <input
              aria-label="Event details"
              maxLength={500}
              value={eventDescription}
              onChange={(e) => setEventDescription(e.target.value)}
              placeholder="Details (optional)"
              className="min-w-0 rounded-[10px] border border-[#dde3f0] bg-white px-3 py-2 text-sm dark:border-[#2a3358] dark:bg-[#171e38]"
            />
            <button
              type="submit"
              disabled={!eventTitle.trim()}
              className="rounded-[10px] bg-[#2f3e7e] px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              Add event
            </button>
          </div>
        </form>

        {calendarItemsLoading && (
          <p className="mb-2 text-xs text-[#66708f] dark:text-[#98a2c4]">Updating holidays and events…</p>
        )}
        {holidayError && (
          <p role="status" className="mb-2 text-sm text-[#9a6500]">{holidayError}</p>
        )}
        {selectedHolidays.map((holiday) => (
          <div
            key={`${holiday.date}-${holiday.title}`}
            className="mb-2 rounded-[10px] border border-[#f1d27b] bg-[#fff8e1] px-3 py-2 text-sm text-[#765000] dark:border-[#705a25] dark:bg-[#3b2f13] dark:text-[#f2c45c]"
          >
            🇮🇳 <b>{holiday.title}</b> · {holiday.kind}
          </div>
        ))}
        {selectedUserEvents.map((event) => (
          <div
            key={event.id}
            className="mb-2 flex items-start justify-between gap-3 rounded-[10px] border border-[#cbd5f0] bg-[#f3f6fb] px-3 py-2 text-sm dark:border-[#2a3358] dark:bg-[#0f1426]"
          >
            <div className="min-w-0">
              <b>📌 {event.title}</b>
              <div className="text-xs text-[#66708f] dark:text-[#98a2c4]">Added by {event.creatorName}</div>
              {event.description && <p className="mt-1 whitespace-pre-wrap">{event.description}</p>}
            </div>
            {(isAdmin || event.createdBy === user.id) && (
              <button
                type="button"
                onClick={() => setConfirmDeleteEventId(event.id)}
                className="shrink-0 rounded-md px-2 py-1 text-xs font-semibold text-[#a52828] hover:bg-[#fdecec] dark:text-[#ff8c8c] dark:hover:bg-[#3b1e2b]"
              >
                Delete
              </button>
            )}
          </div>
        ))}
        {dayEvents.map((x, idx) => (
          <div
            key={idx}
            className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#e0587a] rounded-[10px] px-3 py-2 text-sm mb-2"
          >
            {eventIcon(x.k)} <b>Dr. {x.d.name}</b> · {x.k}
            {x.emps.length ? ` · ${x.emps.join(", ")}` : ""}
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
