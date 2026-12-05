"use client";

import React, { useState } from "react";
import Image from "next/image";
import {
  COMPANY_CARD,
  formatINR,
  formatLongDate,
  normText,
  type ReportRecord,
} from "@/lib/portal-constants";

export function PortalCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white dark:bg-[#171e38] border border-[#e4e9f2] dark:border-[#2a3358] rounded-2xl p-3.5 sm:p-5 mb-4 shadow-[0_8px_24px_rgba(31,42,77,0.045)] dark:shadow-none ${className}`}
    >
      {children}
    </div>
  );
}

export function PortalHeading({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <h2
      className={`!text-[1.05rem] !leading-snug font-bold text-[#1d2c68] dark:text-[#8ea1f2] mb-3 ${className}`}
    >
      {children}
    </h2>
  );
}

export function CompanyContactCard() {
  return (
    <PortalCard className="border-t-4 border-t-[#8dc63f]">
      <div className="flex flex-wrap items-center gap-3.5 mb-2">
        <span className="inline-flex bg-white rounded-xl px-3 py-1.5 border border-[#dde3f0]">
          <Image
            src="/images/logo.png"
            alt="Medjura Lifecare"
            width={160}
            height={68}
            className="h-14 w-auto object-contain"
          />
        </span>
        <h2 className="!text-[1.12rem] !leading-snug font-bold text-[#2f3e7e] dark:text-[#8ea1f2] m-0">
          {COMPANY_CARD.name}
        </h2>
      </div>
      <div className="divide-y divide-[#dde3f0] dark:divide-[#2a3358] text-[0.92rem]">
        <a
          href={`https://${COMPANY_CARD.web}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block py-2 hover:underline"
        >
          🌐 {COMPANY_CARD.web}
        </a>
        <a href={`mailto:${COMPANY_CARD.mail}`} className="block py-2 hover:underline">
          ✉️ {COMPANY_CARD.mail}
        </a>
        <a href={`tel:+91${COMPANY_CARD.tel}`} className="block py-2 hover:underline">
          📞 {COMPANY_CARD.tel}
        </a>
        <div className="py-2">📍 {COMPANY_CARD.addr}</div>
      </div>
    </PortalCard>
  );
}

export function ConfirmDialog({
  message,
  onConfirm,
  onCancel,
}: {
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white dark:bg-[#171e38] text-[#1f2a4d] dark:text-[#e8ecf8] rounded-[14px] p-5 w-full max-w-[420px] shadow-xl">
        <p className="text-sm mb-4">{message}</p>
        <div className="flex gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] bg-white dark:bg-[#171e38] font-semibold text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex-1 py-2.5 px-4 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
          >
            Yes
          </button>
        </div>
      </div>
    </div>
  );
}

export interface DialogField {
  key: string;
  label: string;
  type?: "text" | "number" | "password" | "select";
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
}

export function FormDialog({
  title,
  fields,
  initialValues,
  onSave,
  onCancel,
}: {
  title: string;
  fields: DialogField[];
  initialValues: Record<string, string>;
  onSave: (values: Record<string, string>) => void;
  onCancel: () => void;
}) {
  const [vals, setVals] = useState<Record<string, string>>(initialValues);

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cleaned: Record<string, string> = {};
          for (const f of fields) {
            cleaned[f.key] = (vals[f.key] ?? "").trim();
          }
          onSave(cleaned);
        }}
        className="bg-white dark:bg-[#171e38] text-[#1f2a4d] dark:text-[#e8ecf8] rounded-[14px] p-5 w-full max-w-[430px] max-h-[90vh] overflow-y-auto shadow-xl"
      >
        <PortalHeading>{title}</PortalHeading>
        {fields.map((f) => (
          <div key={f.key} className="mt-2.5">
            <label className="block font-semibold text-xs text-[#66708f] dark:text-[#98a2c4] mb-1">
              {f.label}
            </label>
            {f.type === "select" && f.options ? (
              <select
                value={vals[f.key] ?? ""}
                onChange={(e) => setVals((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              >
                {f.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type={f.type || "text"}
                step={f.type === "number" ? "any" : undefined}
                placeholder={f.placeholder}
                value={vals[f.key] ?? ""}
                onChange={(e) => setVals((prev) => ({ ...prev, [f.key]: e.target.value }))}
                className="w-full px-3 py-2.5 border border-[#dde3f0] dark:border-[#2a3358] rounded-[10px] bg-[#f3f6fb] dark:bg-[#0f1426] text-sm"
              />
            )}
          </div>
        ))}
        <div className="flex gap-2.5 mt-4">
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 py-2.5 px-4 rounded-[10px] border border-[#dde3f0] dark:border-[#2a3358] font-semibold text-sm cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="flex-1 py-2.5 px-4 rounded-[10px] bg-[#2f3e7e] text-white font-bold text-sm cursor-pointer"
          >
            Save
          </button>
        </div>
      </form>
    </div>
  );
}

export function ReportEntryList({
  rows,
  isAdmin,
  onDelete,
}: {
  rows: ReportRecord[];
  isAdmin: boolean;
  onDelete?: (id: string) => void;
}) {
  return (
    <>
      {rows.map((r) => {
        const samples = Object.entries(r.samples || {});
        const products = r.products || [];
        const isLeave = r.type === "leave";

        return (
          <div
            key={r.id}
            className={`border border-[#dde3f0] dark:border-[#2a3358] border-l-4 ${
              isLeave ? "border-l-[#f0aa3c]" : "border-l-[#8dc63f]"
            } rounded-xl p-3 mt-2.5 bg-[#f3f6fb] dark:bg-[#0f1426]`}
          >
            <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <b className="min-w-0 flex-1 break-words text-[0.95rem]">
                {isLeave ? "🌴 On leave" : `Dr. ${r.docName}`}
              </b>
              {isAdmin && (
                <span className="shrink-0 bg-[#2f3e7e] text-white rounded-full px-2.5 py-0.5 text-xs whitespace-nowrap">
                  {r.empName}
                </span>
              )}
            </div>

            {!isLeave && (
              <>
                {(r.spec || r.cls) && (
                  <div className="text-xs text-[#66708f] dark:text-[#98a2c4] mt-0.5">
                    {r.spec}
                    {r.cls ? ` · Class ${r.cls}` : ""}
                  </div>
                )}
                {products.length > 0 && (
                  <>
                    <div className="text-[0.7rem] text-[#66708f] dark:text-[#98a2c4] uppercase tracking-wider mt-2">
                      Brands shown
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {products.map((p) => (
                        <span
                          key={p}
                          className="bg-[#4a9fd4]/20 rounded-full px-2.5 py-0.5 text-xs"
                        >
                          {p}
                        </span>
                      ))}
                    </div>
                  </>
                )}
                {samples.length > 0 && (
                  <>
                    <div className="text-[0.7rem] text-[#66708f] dark:text-[#98a2c4] uppercase tracking-wider mt-2">
                      Samples given
                    </div>
                    <div className="flex flex-wrap gap-1.5 mt-1">
                      {samples.map(([k, v]) => (
                        <span
                          key={k}
                          className="bg-[#8dc63f]/30 rounded-full px-2.5 py-0.5 text-xs"
                        >
                          {k} · {v} strip{v > 1 ? "s" : ""}
                        </span>
                      ))}
                    </div>
                  </>
                )}
                {r.order > 0 && (
                  <div className="text-xs mt-2">
                    <span className="text-[#66708f] dark:text-[#98a2c4] uppercase tracking-wider">
                      Order value:{" "}
                    </span>
                    <b>{formatINR(r.order)}</b>
                  </div>
                )}
                {r.remark && (
                  <div className="text-xs text-[#66708f] dark:text-[#98a2c4] mt-1">
                    “{r.remark}”
                  </div>
                )}
              </>
            )}

            {isAdmin && onDelete && (
              <button
                type="button"
                onClick={() => onDelete(r.id)}
                className="mt-2 text-xs text-[#c2392f] dark:text-[#e5766c] border border-[#c2392f] dark:border-[#e5766c] rounded-lg px-2.5 py-0.5 cursor-pointer hover:bg-[#c2392f]/10"
              >
                Delete
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}

export function ReportsByDay({
  rows,
  isAdmin,
  onDelete,
}: {
  rows: ReportRecord[];
  isAdmin: boolean;
  onDelete?: (id: string) => void;
}) {
  const grouped: Record<string, ReportRecord[]> = {};
  for (const r of rows) {
    (grouped[r.date] ||= []).push(r);
  }
  const dates = Object.keys(grouped).sort().reverse();

  return (
    <>
      {dates.map((d) => {
        const list = grouped[d];
        const visits = list.filter((r) => r.type !== "leave");
        const leaves = list.length - visits.length;
        const strips = visits.reduce(
          (acc, r) => acc + Object.values(r.samples || {}).reduce((a, b) => a + b, 0),
          0
        );
        const order = visits.reduce((acc, r) => acc + (r.order || 0), 0);

        return (
          <PortalCard key={d}>
            <PortalHeading>{formatLongDate(d)}</PortalHeading>
            <div className="flex flex-wrap gap-1.5">
              {visits.length > 0 && (
                <>
                  <span className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-full px-2.5 py-0.5 text-xs text-[#66708f]">
                    {visits.length} visit{visits.length > 1 ? "s" : ""}
                  </span>
                  <span className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-full px-2.5 py-0.5 text-xs text-[#66708f]">
                    {strips} strips
                  </span>
                  {order > 0 && (
                    <span className="bg-[#f3f6fb] dark:bg-[#0f1426] border border-[#dde3f0] dark:border-[#2a3358] rounded-full px-2.5 py-0.5 text-xs text-[#66708f]">
                      {formatINR(order)}
                    </span>
                  )}
                </>
              )}
              {leaves > 0 && (
                <span className="bg-[#f0aa3c]/30 rounded-full px-2.5 py-0.5 text-xs">
                  Leave
                </span>
              )}
            </div>
            <ReportEntryList rows={list} isAdmin={isAdmin} onDelete={onDelete} />
          </PortalCard>
        );
      })}
    </>
  );
}

export function ReportsDashboard({
  rows,
  isAdmin,
  month,
}: {
  rows: ReportRecord[];
  isAdmin: boolean;
  month: string;
}) {
  const visits = rows.filter((r) => r.type !== "leave");
  const leaves = rows.length - visits.length;
  const strips = visits.reduce(
    (acc, r) => acc + Object.values(r.samples || {}).reduce((a, b) => a + b, 0),
    0
  );
  const order = visits.reduce((acc, r) => acc + (r.order || 0), 0);
  const docs = new Set(visits.map((r) => `${r.emp}|${normText(r.docName)}`)).size;

  const perDay: Record<number, number> = {};
  for (const r of visits) {
    const dayNum = Number(r.date.slice(8));
    perDay[dayNum] = (perDay[dayNum] || 0) + 1;
  }
  const daysInMonth = month
    ? new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()
    : 31;
  const maxDay = Math.max(1, ...Object.values(perDay));

  const byBrand: Record<string, number> = {};
  const byEmp: Record<string, number> = {};
  for (const r of visits) {
    for (const [b, q] of Object.entries(r.samples || {})) {
      byBrand[b] = (byBrand[b] || 0) + q;
    }
    byEmp[r.empName] = (byEmp[r.empName] || 0) + 1;
  }

  const renderBars = (map: Record<string, number>) => {
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
      return <p className="text-sm text-[#66708f]">No data yet.</p>;
    }
    const maxVal = Math.max(1, ...entries.map((e) => e[1]));
    return entries.map(([label, qty]) => (
      <div
        key={label}
        className="grid min-w-0 grid-cols-[minmax(64px,90px)_minmax(0,1fr)_30px] gap-2 items-center my-1.5 text-xs sm:grid-cols-[110px_minmax(0,1fr)_38px]"
      >
        <span className="truncate">{label}</span>
        <div className="bg-[#f3f6fb] dark:bg-[#0f1426] rounded-full h-2.5 overflow-hidden">
          <i
            className="block h-full rounded-full bg-gradient-to-r from-[#8dc63f] to-[#4a9fd4]"
            style={{ width: `${(qty * 100) / maxVal}%` }}
          />
        </div>
        <b className="text-right">{qty}</b>
      </div>
    ));
  };

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mb-3.5">
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#2f3e7e] to-[#4a63c4]">
          <b className="block text-2xl leading-tight">{visits.length}</b>
          <span className="text-xs opacity-90">Visits</span>
        </div>
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#5c9e1d] to-[#8dc63f]">
          <b className="block text-2xl leading-tight">{docs}</b>
          <span className="text-xs opacity-90">Doctors covered</span>
        </div>
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#d9487a] to-[#f2a0b6]">
          <b className="block text-2xl leading-tight">{strips}</b>
          <span className="text-xs opacity-90">Strips given</span>
        </div>
        <div className="rounded-[14px] p-3.5 text-white shadow bg-gradient-to-br from-[#1f86b8] to-[#4a9fd4]">
          <b className="block text-2xl leading-tight">{formatINR(order)}</b>
          <span className="text-xs opacity-90">
            Order value{leaves ? ` · ${leaves} leave` : ""}
          </span>
        </div>
      </div>

      <PortalCard>
        <PortalHeading>Visits per day</PortalHeading>
        <svg viewBox={`0 0 ${daysInMonth * 10} 92`} className="w-full h-auto" role="img" aria-label="Visits per day">
          {Array.from({ length: daysInMonth }, (_, idx) => {
            const d = idx + 1;
            const c = perDay[d] || 0;
            const h = Math.round((c * 60) / maxDay);
            return (
              <g key={d}>
                <rect
                  x={(d - 1) * 10 + 1}
                  y={72 - h}
                  width={8}
                  height={Math.max(h, 1)}
                  rx={2}
                  className="fill-[#2f3e7e] dark:fill-[#5b70d1]"
                  opacity={c ? 1 : 0.25}
                />
                {c > 0 && (
                  <text
                    x={(d - 1) * 10 + 5}
                    y={68 - h}
                    textAnchor="middle"
                    className="fill-[#66708f] text-[7px]"
                  >
                    {c}
                  </text>
                )}
                {(d % 5 === 0 || d === 1) && (
                  <text
                    x={(d - 1) * 10 + 5}
                    y={86}
                    textAnchor="middle"
                    className="fill-[#66708f] text-[7px]"
                  >
                    {d}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </PortalCard>

      <PortalCard>
        <PortalHeading>Samples by brand (strips)</PortalHeading>
        {renderBars(byBrand)}
      </PortalCard>

      {isAdmin && (
        <PortalCard>
          <PortalHeading>Visits by employee</PortalHeading>
          {renderBars(byEmp)}
        </PortalCard>
      )}
    </>
  );
}
