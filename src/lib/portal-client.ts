"use client";

import * as XLSX from "xlsx";
import {
  ALL_BRANDS,
  formatDMY,
  type DoctorRecord,
  type ReportRecord,
} from "./portal-constants";

export async function apiFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export function saveWorkbook(filename: string, sheets: Array<[string, unknown[][]]>) {
  const wb = XLSX.utils.book_new();
  for (const [name, rows] of sheets) {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
    ws["!cols"] = Array.from({ length: maxCols }, () => ({ wch: 16 }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  }
  XLSX.writeFile(wb, filename);
}

export function exportReportsWorkbook(
  rows: ReportRecord[],
  doctorsByEmp: Record<string, DoctorRecord[]>,
  label: string
) {
  const header = [
    "No",
    "Doctor name",
    "Speciality",
    "Class",
    "Mobile",
    "Birthday",
    "Marriage anniversary",
    "Hospital anniversary",
    "P1",
    "P2",
    "P3",
    "Visit date",
    "Employee",
    "Products shown",
    ...ALL_BRANDS.map((b) => `${b} (strips)`),
    "Order value",
    "Remarks",
  ];

  const sorted = rows.slice().sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  const dataRows: unknown[][] = [
    header,
    ...sorted.map((r) => {
      const list = doctorsByEmp[r.emp] || [];
      const doc =
        list.find((x) => String(x.no) === String(r.docNo) && x.name === r.docName) ||
        list.find((x) => x.name === r.docName);
      return [
        r.docNo || doc?.no || "",
        r.docName,
        r.spec || doc?.spec || "",
        r.cls || doc?.cls || "",
        doc?.mobile || "",
        doc?.bday || "",
        doc?.anniv || "",
        doc?.hanniv || "",
        doc?.p1 || "",
        doc?.p2 || "",
        doc?.p3 || "",
        formatDMY(r.date),
        r.empName,
        (r.products || []).join(", "),
        ...ALL_BRANDS.map((b) => r.samples?.[b] || ""),
        r.order || 0,
        r.remark || "",
      ];
    }),
  ];

  const summaryMap: Record<string, { v: number; l: number; s: number; o: number }> = {};
  for (const r of sorted) {
    const entry = (summaryMap[r.empName] ||= { v: 0, l: 0, s: 0, o: 0 });
    if (r.type === "leave") entry.l++;
    else entry.v++;
    entry.s += Object.values(r.samples || {}).reduce((a, b) => a + b, 0);
    entry.o += r.order || 0;
  }

  const summaryRows: unknown[][] = [
    ["Employee", "Visits", "Leave days", "Strips given", "Order value"],
    ...Object.entries(summaryMap).map(([k, o]) => [k, o.v, o.l, o.s, o.o]),
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(dataRows);
  ws["!cols"] = header.map((_, i) => ({
    wch: i === 1 || i === 13 || i === header.length - 1 ? 26 : 14,
  }));
  XLSX.utils.book_append_sheet(wb, ws, "Reports");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");
  XLSX.writeFile(wb, `Medjura_Reports_${label}.xlsx`);
}
