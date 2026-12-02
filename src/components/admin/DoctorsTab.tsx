"use client";

import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { apiFetch } from "@/lib/portal-client";
import {
  parseDayMonth,
  type DoctorRecord,
  type PortalUserSummary,
} from "@/lib/portal-constants";
import {
  ConfirmDialog,
  FormDialog,
  PortalCard,
  PortalHeading,
  type DialogField,
} from "./PortalUi";

const DOCTOR_FIELDS: DialogField[] = [
  { key: "no", label: "No" },
  { key: "name", label: "Doctor name" },
  { key: "spec", label: "Speciality" },
  { key: "cls", label: "Class" },
  { key: "mobile", label: "Mobile" },
  { key: "bday", label: "Birthday (dd/mm/yyyy)" },
  { key: "anniv", label: "Marriage anniversary (dd/mm/yyyy)" },
  { key: "hanniv", label: "Hospital anniversary (dd/mm/yyyy)" },
  { key: "p1", label: "P1" },
  { key: "p2", label: "P2" },
  { key: "p3", label: "P3" },
];

export function DoctorsTab({
  employees,
  onToast,
}: {
  employees: PortalUserSummary[];
  onToast: (msg: string) => void;
}) {
  const mrUsers = employees.filter((e) => e.role === "mr");
  const selectable = mrUsers.length ? mrUsers : employees;

  const [empId, setEmpId] = useState(() => selectable[0]?.id || "");
  const [list, setList] = useState<DoctorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmState, setConfirmState] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [dialogState, setDialogState] = useState<{
    title: string;
    initial: Record<string, string>;
    onSave: (vals: Record<string, string>) => Promise<void>;
  } | null>(null);

  useEffect(() => {
    if (!selectable.some((e) => e.id === empId)) {
      setEmpId(selectable[0]?.id || "");
    }
  }, [empId, selectable]);

  const loadDoctors = async (id: string) => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<{ list: DoctorRecord[] }>(
        `/api/admin/doctors?empId=${encodeURIComponent(id)}`
      );
      setList(res.list);
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Could not load doctors");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDoctors(empId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empId]);

  const persistList = async (next: DoctorRecord[]) => {
    const res = await apiFetch<{ list: DoctorRecord[] }>("/api/admin/doctors", {
      method: "PUT",
      body: JSON.stringify({ empId, list: next }),
    });
    setList(res.list);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const rows = (
        XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], {
          header: 1,
          raw: true,
          defval: "",
        }) as unknown[][]
      ).slice(1);

      const parseExcelDate = (v: unknown) => {
        if (typeof v === "number") {
          const o = XLSX.SSF.parse_date_code(v);
          return o
            ? `${String(o.d).padStart(2, "0")}/${String(o.m).padStart(2, "0")}/${o.y}`
            : "";
        }
        return String(v ?? "").trim();
      };

      const nextList: DoctorRecord[] = rows
        .filter((r) => {
          const nm = String(r[1] ?? "").trim();
          return nm && !/^(doctor )?name$/i.test(nm);
        })
        .map((r, i) => {
          const col = (k: number) => String(r[k] ?? "").trim();
          return {
            no: col(0) || String(i + 1),
            name: col(1),
            spec: col(2),
            cls: col(3),
            mobile: col(4),
            bday: parseExcelDate(r[5]),
            anniv: parseExcelDate(r[6]),
            hanniv: parseExcelDate(r[7]),
            p1: col(8),
            p2: col(9),
            p3: col(10),
          };
        });

      if (!nextList.length) {
        setError("No doctors found. Check the column order.");
        return;
      }

      await persistList(nextList);
      const badDates = nextList.reduce(
        (acc, d) =>
          acc +
          [d.bday, d.anniv, d.hanniv].filter((v) => v && !parseDayMonth(v)).length,
        0
      );
      onToast(
        `${nextList.length} doctors added${
          badDates ? `. ${badDates} dates could not be read` : ""
        }`
      );
    } catch {
      setError("Could not read this file. Use .xlsx or .csv.");
    }
  };

  if (!selectable.length) {
    return (
      <PortalCard>
        <p className="text-sm text-[#66708f]">
          Add employees first. Then you can add a doctor list for each one.
        </p>
      </PortalCard>
    );
  }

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
          fields={DOCTOR_FIELDS}
          initialValues={dialogState.initial}
          onCancel={() => setDialogState(null)}
          onSave={async (vals) => {
            if (!vals.name) return;
            await dialogState.onSave(vals);
            setDialogState(null);
          }}
        />
      )}

      <PortalCard>
        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
          Employee
        </label>
        <select
          value={empId}
          onChange={(e) => setEmpId(e.target.value)}
          className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
        >
          {selectable.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} ({e.id})
            </option>
          ))}
        </select>

        <PortalHeading className="mt-4">Doctor list: {list.length} doctors</PortalHeading>
        <p className="text-xs text-[#66708f] dark:text-[#98a2c4] mb-2">
          Upload an Excel (.xlsx or .csv) for this employee, with a header row and columns in
          this order: No, Doctor name, Speciality, Class, Mobile, Birthday, Marriage
          anniversary, Hospital anniversary, P1, P2, P3. Uploading replaces this
          employee&apos;s current list.
        </p>

        <input
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileUpload}
          className="w-full px-3 py-2 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
        />

        {error && <div className="text-sm text-[#c2392f] mt-2">{error}</div>}

        <div className="flex flex-wrap gap-2 mt-3">
          <button
            type="button"
            onClick={() =>
              setDialogState({
                title: "Add doctor",
                initial: { no: String(list.length + 1) },
                onSave: async (vals) => {
                  await persistList([...list, vals as unknown as DoctorRecord]);
                  onToast("Doctor added");
                },
              })
            }
            className="px-4 py-2.5 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
          >
            Add doctor
          </button>
          {list.length > 0 && (
            <button
              type="button"
              onClick={() =>
                setConfirmState({
                  message: "Remove the whole doctor list of this employee?",
                  onConfirm: async () => {
                    await persistList([]);
                    onToast("Doctor list cleared");
                  },
                })
              }
              className="px-4 py-2.5 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
            >
              Remove whole list
            </button>
          )}
        </div>
      </PortalCard>

      <PortalCard className="overflow-x-auto">
        {loading ? (
          <p className="text-sm text-[#66708f]">Loading…</p>
        ) : list.length ? (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="text-[#66708f] uppercase">
                {[
                  "No",
                  "Name",
                  "Speciality",
                  "Class",
                  "Mobile",
                  "Birthday",
                  "Anniv.",
                  "Hosp. anniv.",
                  "P1",
                  "P2",
                  "P3",
                ].map((h) => (
                  <th
                    key={h}
                    className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] text-left"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((d, i) => (
                <tr key={`${d.no}-${d.name}-${i}`}>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.no}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    <div className="font-medium">{d.name}</div>
                    <div className="flex gap-1.5 mt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDialogState({
                            title: "Edit doctor",
                            initial: d as unknown as Record<string, string>,
                            onSave: async (vals) => {
                              const next = list.map((item, idx) =>
                                idx === i ? (vals as unknown as DoctorRecord) : item
                              );
                              await persistList(next);
                              onToast("Doctor updated");
                            },
                          })
                        }
                        className="text-[11px] text-[#2f3e7e] dark:text-[#8ea1f2] border border-[#2f3e7e] dark:border-[#8ea1f2] rounded-lg px-2 py-0.5 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmState({
                            message: "Remove this doctor?",
                            onConfirm: async () => {
                              await persistList(list.filter((_, idx) => idx !== i));
                              onToast("Doctor removed");
                            },
                          })
                        }
                        className="text-[11px] text-[#c2392f] dark:text-[#e5766c] border border-[#c2392f] dark:border-[#e5766c] rounded-lg px-2 py-0.5 cursor-pointer"
                      >
                        Remove
                      </button>
                    </div>
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.spec}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.cls}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.mobile}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.bday}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.anniv}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.hanniv}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.p1}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.p2}
                  </td>
                  <td className="p-2 border-b border-[#dde3f0] dark:border-[#2a3358] align-top">
                    {d.p3}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-[#66708f]">No doctors for this employee yet.</p>
        )}
      </PortalCard>
    </>
  );
}
