"use client";

import React, { useEffect, useState } from "react";
import { apiFetch } from "@/lib/portal-client";
import {
  DIVISION_BRANDS,
  groupFromSpec,
  todayIST,
  type DoctorRecord,
  type ReportRecord,
} from "@/lib/portal-constants";
import { PortalCard, PortalHeading } from "./PortalUi";

export function NewReportTab({
  doctors,
  initialDate,
  onToast,
}: {
  doctors: DoctorRecord[];
  initialDate: string;
  onToast: (msg: string) => void;
}) {
  const today = todayIST();
  const [selectedDate, setSelectedDate] = useState(initialDate);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [docInput, setDocInput] = useState("");
  const [matchedDoc, setMatchedDoc] = useState<DoctorRecord | null>(null);
  const [division, setDivision] = useState<"Gynecologist" | "Orthopedic" | "Physician">(
    "Gynecologist"
  );
  const [checkedProducts, setCheckedProducts] = useState<string[]>([]);
  const [samples, setSamples] = useState<Record<string, string>>({});
  const [orderValue, setOrderValue] = useState("0");
  const [remark, setRemark] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const checkReports = async () => {
    try {
      const res = await apiFetch<{ reports: ReportRecord[] }>("/api/admin/reports");
      setReports(res.reports);
    } catch {
      setReports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Load existing reports asynchronously to prevent duplicate doctor reports.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    checkReports();
  }, []);

  const onLeaveSelectedDate = reports.some(
    (report) => report.type === "leave" && report.date === selectedDate
  );
  const selectedDateVisits = reports.filter(
    (report) => report.type === "visit" && report.date === selectedDate
  );

  const findDoc = (val: string) => {
    const q = val.trim().toLowerCase();
    return (
      doctors.find((d) => `${d.no} - ${d.name}`.toLowerCase() === q) ||
      doctors.find((d) => d.name.toLowerCase() === q) ||
      null
    );
  };

  const isDoctorAlreadyVisited = (name: string, no = "") => {
    const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, " ");
    const normalizedName = normalize(name);
    const normalizedNo = normalize(no);
    return selectedDateVisits.some(
      (report) =>
        (normalizedNo && normalize(report.docNo) === normalizedNo) ||
        normalize(report.docName) === normalizedName
    );
  };

  const candidateDoctorName = matchedDoc?.name || docInput.trim();
  const isDuplicateVisit =
    Boolean(candidateDoctorName) &&
    isDoctorAlreadyVisited(candidateDoctorName, matchedDoc?.no || "");

  const handleDoctorChange = (val: string) => {
    setDocInput(val);
    setError("");
    const d = findDoc(val);
    setMatchedDoc(d);
    if (isDoctorAlreadyVisited(d?.name || val.trim(), d?.no || "")) {
      setError("This doctor already has a visit report for this date.");
    }
    if (d) setDivision(groupFromSpec(d.spec));
    setCheckedProducts([]);
  };

  const allChips = DIVISION_BRANDS[division];

  const toggleProduct = (brand: string) => {
    setCheckedProducts((prev) =>
      prev.includes(brand) ? prev.filter((x) => x !== brand) : [...prev, brand]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = docInput.trim();
    if (!trimmed) {
      setError("Enter the doctor name.");
      return;
    }
    if (isDoctorAlreadyVisited(matchedDoc?.name || trimmed, matchedDoc?.no || "")) {
      setError("This doctor already has a visit report for this date.");
      return;
    }

    const sampleCounts: Record<string, number> = {};
    for (const b of DIVISION_BRANDS[division]) {
      const qty = Number(samples[b] || 0);
      if (qty > 0) sampleCounts[b] = Math.round(qty);
    }

    setSaving(true);
    setError("");
    try {
      const result = await apiFetch<{ report: ReportRecord }>("/api/admin/reports", {
        method: "POST",
        body: JSON.stringify({
          type: "visit",
          date: selectedDate,
          docNo: matchedDoc?.no || "",
          docName: matchedDoc ? matchedDoc.name : trimmed,
          spec: matchedDoc?.spec || division,
          cls: matchedDoc?.cls || "",
          products: checkedProducts,
          samples: sampleCounts,
          order: Number(orderValue) || 0,
          remark: remark.trim(),
        }),
      });
      setReports((current) => [...current, result.report]);
      onToast("Report saved");
      setDocInput("");
      setMatchedDoc(null);
      setCheckedProducts([]);
      setSamples({});
      setOrderValue("0");
      setRemark("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save report.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <p className="text-sm text-[#66708f] py-4">Loading…</p>;
  }

  return (
    <PortalCard>
      <PortalHeading>New visit report</PortalHeading>
      <form onSubmit={handleSave}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
              Report date
            </label>
            <input
              type="date"
              value={selectedDate}
              max={today}
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setError("");
              }}
              required
              className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
            />
          </div>
          <div>
            <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
              Doctor name
            </label>
            <input
              list="medjura-doctor-datalist"
              value={docInput}
              onChange={(e) => handleDoctorChange(e.target.value)}
              placeholder="Type or choose"
              autoComplete="off"
              className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
            />
            <datalist id="medjura-doctor-datalist">
              {doctors.filter((d) => !isDoctorAlreadyVisited(d.name, d.no)).map((d, i) => (
                <option key={`${d.no}-${d.name}-${i}`} value={`${d.no} - ${d.name}`} />
              ))}
            </datalist>
          </div>
        </div>

        {onLeaveSelectedDate && (
          <p className="text-sm text-[#66708f] dark:text-[#98a2c4] mt-2">
            Leave is marked for this date. Choose another date or cancel the leave on the Calendar tab.
          </p>
        )}

        <div
          className={`mt-2.5 rounded-[10px] px-3 py-2 text-sm border border-[#dde3f0] dark:border-[#2a3358] bg-[#f3f6fb] dark:bg-[#0f1426] ${
            matchedDoc ? "" : "text-[#66708f] dark:text-[#98a2c4]"
          }`}
        >
          {isDuplicateVisit ? (
            <span className="font-semibold text-[#c2392f] dark:text-[#e5766c]">
              This doctor already has a visit report for this date. Choose a different doctor.
            </span>
          ) : matchedDoc ? (
            <>
              <b>{matchedDoc.name}</b> · {matchedDoc.spec} · Class {matchedDoc.cls}
              {matchedDoc.mobile ? ` · ${matchedDoc.mobile}` : ""}
            </>
          ) : docInput.trim() ? (
            "Not in the doctor list. It will be saved with the name you typed. Choose the brand list below."
          ) : (
            "Type the doctor name. If the doctor is in your list, details fill in automatically."
          )}
        </div>

        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mt-3 mb-1">
          Brand list
        </label>
        <select
          value={division}
          onChange={(e) => {
            const next = e.target.value as "Gynecologist" | "Orthopedic" | "Physician";
            setDivision(next);
          }}
          className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
        >
          {Object.keys(DIVISION_BRANDS).map((g) => (
            <option key={g} value={g}>
              {g}
            </option>
          ))}
        </select>

        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mt-3 mb-1.5">
          Brands shown to doctor
        </label>
        <div className="flex flex-wrap gap-2">
          {allChips.map((brand) => {
            const checked = checkedProducts.includes(brand);
            return (
              <label
                key={brand}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm cursor-pointer select-none ${
                  checked
                    ? "bg-[#2f3e7e] text-white border-[#2f3e7e]"
                    : "bg-[#f3f6fb] dark:bg-[#0f1426] border-[#dde3f0] dark:border-[#2a3358]"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleProduct(brand)}
                  className="w-auto accent-[#8dc63f]"
                />
                {brand}
              </label>
            );
          })}
        </div>

        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mt-3 mb-1">
          Samples given (strips)
        </label>
        <div className="space-y-1.5">
          {DIVISION_BRANDS[division].map((brand) => (
            <div key={brand} className="grid grid-cols-[1fr_92px] gap-2 items-center">
              <span className="text-sm">{brand}</span>
              <input
                type="number"
                min="0"
                inputMode="numeric"
                placeholder="0"
                value={samples[brand] ?? ""}
                onChange={(e) =>
                  setSamples((prev) => ({ ...prev, [brand]: e.target.value }))
                }
                className="w-full px-3 py-2 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm text-center"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
          <div>
            <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
              Order value (₹)
            </label>
            <input
              type="number"
              min="0"
              value={orderValue}
              onChange={(e) => setOrderValue(e.target.value)}
              className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
            />
          </div>
        </div>

        <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mt-3 mb-1">
          Remarks
        </label>
        <textarea
          value={remark}
          onChange={(e) => setRemark(e.target.value)}
          className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm min-h-[68px]"
        />

        {error && <div className="text-sm text-[#c2392f] dark:text-[#e5766c] mt-2">{error}</div>}

        <button
          type="submit"
          disabled={saving || isDuplicateVisit || onLeaveSelectedDate}
          className="w-full mt-3 py-3 px-4 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save report"}
        </button>
      </form>
    </PortalCard>
  );
}
