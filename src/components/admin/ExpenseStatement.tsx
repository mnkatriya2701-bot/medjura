"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import { formatINR } from "@/lib/portal-constants";
import { PortalCard, PortalHeading } from "./PortalUi";

interface ExpenseRow {
  date: number;
  from: string;
  worked: string;
  to: string;
  doctors: string;
  chemists: string;
  workedHq: string;
  allowance: string;
  trainBus: string;
  kms: string;
  fare: string;
  expenseDetails: string;
  expenseAmount: string;
  total: string;
  hqOnly: string;
}

const EXPENSE_COLUMN_WIDTHS = [42, 105, 105, 105, 60, 60, 60, 90, 60, 60, 70, 130, 75, 75, 75] as const;

const emptyRows = (days: number): ExpenseRow[] =>
  Array.from({ length: 31 }, (_, i) => {
    const date = i + 1;
    const isLeave = date === 20 || date === 21;
    const isHq = date <= days && !isLeave;
    return {
      date,
      from: date <= days ? "AHMEDABAD" : "",
      worked: date <= days ? "AHMEDABAD" : "",
      to: "",
      doctors: "",
      chemists: "",
      workedHq: isHq ? "HQ" : "",
      allowance: isHq ? "250.00" : "",
      trainBus: "",
      kms: "",
      fare: "",
      expenseDetails: "",
      expenseAmount: "",
      total: isHq ? "250.00" : "",
      hqOnly: "",
    };
  });

export function ExpenseStatement() {
  const [month, setMonth] = useState("2026-10");
  const [name, setName] = useState("JALPA RATHOD");
  const [employeeNo, setEmployeeNo] = useState("");
  const [designation, setDesignation] = useState("MR");
  const [state, setState] = useState("GUJARAT");
  const [rows, setRows] = useState<ExpenseRow[]>(() => emptyRows(31));

  const totals = useMemo(() => {
    const sum = (key: "allowance" | "trainBus" | "fare" | "expenseAmount" | "total") =>
      rows.reduce((n, row) => n + (Number(row[key]) || 0), 0);
    return {
      allowance: sum("allowance"),
      trainBus: sum("trainBus"),
      fare: sum("fare"),
      expenseAmount: sum("expenseAmount"),
      total: sum("total"),
    };
  }, [rows]);

  const updateRow = (date: number, key: keyof ExpenseRow, value: string) => {
    setRows((current) =>
      current.map((row) => {
        if (row.date !== date) return row;
        const next = { ...row, [key]: value };
        if (
          key === "allowance" ||
          key === "trainBus" ||
          key === "fare" ||
          key === "expenseAmount"
        ) {
          next.total = String(
            (Number(next.allowance) || 0) +
              (Number(next.trainBus) || 0) +
              (Number(next.fare) || 0) +
              (Number(next.expenseAmount) || 0)
          );
        }
        return next;
      })
    );
  };

  const monthLabel = new Date(`${month}-01T00:00:00`).toLocaleDateString("en-US", {
    month: "short",
    year: "2-digit",
  }).replace(" ", "-");

  const renderInput = (
    row: ExpenseRow,
    key: Exclude<keyof ExpenseRow, "date">,
    type: "text" | "number" = "text"
  ) => (
    <input
      type={type}
      step={type === "number" ? "any" : undefined}
      value={row[key]}
      onChange={(e) => updateRow(row.date, key, e.target.value)}
      className="h-7 w-full min-w-0 rounded-sm border border-[#aeb4bb] bg-[#d9dcd8] px-1.5 text-center text-[11px] text-[#111] outline-none focus:border-[#2f3e7e] focus:bg-white"
    />
  );

  return (
    <div className="expense-page space-y-4">
      <PortalCard className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div>
          <PortalHeading className="!mb-1">Expense period</PortalHeading>
          <p className="text-xs text-[#66708f] dark:text-[#98a2c4]">
            Select the month for this expense statement.
          </p>
        </div>
        <div className="w-full max-w-[220px]">
          <label className="mb-1 block text-xs font-semibold text-[#66708f] dark:text-[#98a2c4]">
            Month
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full rounded-[10px] border border-[#dde3f0] bg-[#f3f6fb] px-3 py-2.5 text-sm dark:border-[#2a3358] dark:bg-[#0f1426]"
          />
        </div>
      </PortalCard>

      <div className="mb-3 grid grid-cols-2 gap-2.5 print:hidden">
        <div className="rounded-[14px] bg-gradient-to-br from-[#2f3e7e] to-[#4a63c4] p-3.5 text-white shadow">
          <b className="block text-2xl leading-tight">{formatINR(totals.allowance)}</b>
          <span className="text-xs opacity-90">Daily allowance · {monthLabel}</span>
        </div>
        <div className="rounded-[14px] bg-gradient-to-br from-[#5c9e1d] to-[#8dc63f] p-3.5 text-white shadow">
          <b className="block text-2xl leading-tight">{formatINR(totals.total)}</b>
          <span className="text-xs opacity-90">Total expenses · {monthLabel}</span>
        </div>
      </div>

      <PortalCard className="expense-print-card print:!m-0 print:!rounded-none print:!border-0 print:!p-0 print:!shadow-none">
        <PortalHeading>Expense Statement · {monthLabel}</PortalHeading>
        <p className="mb-3 text-xs text-[#66708f] dark:text-[#98a2c4]">
          Fill the grey boxes only. Totals update automatically as expenses are entered.
        </p>
        <div className="overflow-x-auto">
          <div className="expense-sheet w-full min-w-0 border border-[#8a8f98] bg-white text-[#111]">
            <div className="grid min-h-[116px] grid-cols-1 border-b border-[#8a8f98] sm:grid-cols-[220px_minmax(0,1fr)]">
              <div className="flex items-center gap-3 border-b border-[#8a8f98] bg-[#f8fafc] px-4 py-3 sm:border-b-0 sm:border-r">
                <Image src="/images/logo.png" alt="Medjura Lifecare" width={64} height={64} className="h-16 w-16 shrink-0 object-contain" />
                <div className="text-[9px] leading-tight text-[#3d4658]">
                  <b className="mb-1 block text-[11px] text-[#202b46]">MEDJURA LIFECARE PVT. LTD.</b>
                  <span>GF 14 SHRRATNA COMPLEX</span><br />
                  <span>NAVA WADAJ, AHMEDABAD 380015</span>
                </div>
              </div>
              <div className="grid min-w-0 grid-rows-[38px_1fr]">
                <div className="flex items-center justify-between bg-[#538135] px-4 text-white">
                  <b className="text-sm tracking-wide">EXPENSES STATEMENT</b>
                  <span className="text-[10px] font-medium uppercase tracking-wider text-white/85">Monthly claim</span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-3">
                  <label className="flex min-w-0 flex-col justify-center border-b border-r border-[#d1d5db] px-3 py-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">Name</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} className="w-full bg-transparent text-xs font-bold text-[#202b46] outline-none" />
                  </label>
                  <label className="flex min-w-0 flex-col justify-center border-b border-r-0 border-[#d1d5db] px-3 py-1.5 lg:border-r">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">Designation</span>
                    <input value={designation} onChange={(e) => setDesignation(e.target.value)} className="w-full bg-transparent text-xs font-semibold text-[#202b46] outline-none" />
                  </label>
                  <label className="flex min-w-0 flex-col justify-center border-b border-r border-[#d1d5db] px-3 py-1.5 lg:border-r-0">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">HQ</span>
                    <input value="AHD" readOnly className="w-full bg-transparent text-xs font-semibold text-[#202b46] outline-none" />
                  </label>
                  <label className="flex min-w-0 flex-col justify-center border-b border-r-0 border-[#d1d5db] px-3 py-1.5 lg:border-b-0 lg:border-r">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">Employee No.</span>
                    <input value={employeeNo} onChange={(e) => setEmployeeNo(e.target.value)} className="w-full bg-transparent text-xs font-semibold text-[#202b46] outline-none" />
                  </label>
                  <div className="flex min-w-0 flex-col justify-center border-r border-[#d1d5db] px-3 py-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">Month</span>
                    <span className="text-xs font-semibold text-[#202b46]">{monthLabel}</span>
                  </div>
                  <label className="flex min-w-0 flex-col justify-center px-3 py-1.5">
                    <span className="text-[9px] font-semibold uppercase tracking-wide text-[#66708f]">State</span>
                    <input value={state} onChange={(e) => setState(e.target.value)} className="w-full bg-transparent text-xs font-semibold text-[#202b46] outline-none" />
                  </label>
                </div>
              </div>
            </div>

            <div className="expense-table-wrap w-full overflow-x-auto">
              <div className="min-w-[1172px]">
            <table className="w-[1172px] table-fixed border-collapse text-[10px]">
              <colgroup>
                {EXPENSE_COLUMN_WIDTHS.map((width, index) => (
                  <col key={index} style={{ width }} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th rowSpan={2} className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-[#111]">Date</th>
                  <th colSpan={6} className="border border-[#8a8f98] bg-[#538135] px-2 py-1.5 text-white">Field activity</th>
                  <th colSpan={4} className="border border-[#8a8f98] bg-[#538135] px-2 py-1.5 text-white">Travel</th>
                  <th colSpan={2} className="border border-[#8a8f98] bg-[#538135] px-2 py-1.5 text-white">Other expenses</th>
                  <th rowSpan={2} className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-[#111]">TOTAL</th>
                  <th rowSpan={2} className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-[#111]">H.O Use Only</th>
                </tr>
                <tr>
                  {[
                    "From", "Worked", "To", "Doctors Calls", "Chemists Calls", "Worked HQ / Ex.",
                    "Allowance", "Train / Bus", "KMS (One Way)", "Fare*", "Details", "Amount",
                  ].map((heading) => (
                    <th key={heading} className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-[#111]">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.date}>
                    <td className="border border-[#8a8f98] bg-white px-2 py-1 text-center">{row.date}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "from")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "worked")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "to")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "doctors", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "chemists", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "workedHq")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "allowance", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "trainBus", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "kms", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "fare", "number")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "expenseDetails")}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "expenseAmount", "number")}</td>
                    <td className="border border-[#8a8f98] bg-[#edf3e8] px-2 py-1 text-center font-semibold">{Number(row.total || 0).toFixed(2)}</td>
                    <td className="border border-[#8a8f98] bg-white p-1">{renderInput(row, "hqOnly")}</td>
                  </tr>
                ))}
                <tr className="font-bold">
                  <td colSpan={7} className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">Grand Total</td>
                  <td className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">{totals.allowance.toFixed(2)}</td>
                  <td className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">{totals.trainBus.toFixed(2)}</td>
                  <td className="border border-[#8a8f98] bg-[#fff200]" />
                  <td className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">{totals.fare.toFixed(2)}</td>
                  <td className="border border-[#8a8f98] bg-[#fff200]" />
                  <td className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">{totals.expenseAmount.toFixed(2)}</td>
                  <td className="border border-[#8a8f98] bg-[#fff200] px-2 py-1.5 text-center">{totals.total.toFixed(2)}</td>
                  <td className="border border-[#8a8f98] bg-[#fff200]" />
                </tr>
              </tbody>
            </table>

            <div className="grid grid-cols-[390px_1fr] border-t border-[#8a8f98] text-[9px]">
              <div className="min-h-[82px] border-r border-[#8a8f98] px-3 py-2">
                <p>I certify that the above expenses were incurred by me on official company business.</p>
                <div className="mt-12 flex justify-between">
                  <span>Employee&apos;s Signature</span><span>Date :</span>
                </div>
              </div>
              <div className="grid grid-cols-2 px-3 py-2">
                <div><b>Checked By</b></div>
                <div><b>Approved By</b></div>
              </div>
            </div>
              </div>
            </div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-[10px] bg-[#2f3e7e] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#263a80]"
          >
            Print statement
          </button>
        </div>
      </PortalCard>
      <style jsx global>{`
        @media print {
          @page { size: landscape; margin: 8mm; }
          body { background: white !important; }
          .expense-page { background: white !important; }
          .expense-sheet { width: 100%; min-width: 0 !important; overflow: visible !important; }
          .expense-table-wrap { overflow: visible !important; }
          .expense-table-wrap > div { min-width: 1172px !important; }
          .expense-sheet input { color: #111 !important; }
        }
      `}</style>
    </div>
  );
}
