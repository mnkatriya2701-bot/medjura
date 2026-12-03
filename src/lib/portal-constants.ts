export type PortalRole = "admin" | "mr";

export interface SessionUser {
  id: string;
  name: string;
  role: PortalRole;
}

export interface PortalUserSummary extends SessionUser {
  since: string;
  active: boolean;
}

export interface DoctorRecord {
  no: string;
  name: string;
  spec: string;
  cls: string;
  mobile: string;
  bday: string;
  anniv: string;
  hanniv: string;
  p1: string;
  p2: string;
  p3: string;
}

export interface ReportRecord {
  id: string;
  type: "visit" | "leave";
  date: string;
  emp: string;
  empName: string;
  docNo: string;
  docName: string;
  spec: string;
  cls: string;
  products: string[];
  samples: Record<string, number>;
  order: number;
  remark: string;
}

export interface ExpenseRow {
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

export interface ExpenseStatementData {
  employeeNo: string;
  designation: string;
  state: string;
  rows: ExpenseRow[];
}

export interface ExpenseStatementRecord {
  userId: string;
  employeeName: string;
  month: string;
  statement: ExpenseStatementData;
}

export interface ProductItem {
  name: string;
  pack: string;
  pts: number;
}

export interface StockistEntry {
  rows: Record<string, { s: number | null; c: number | null }>;
  by: string;
  at: string;
}

export interface StockSheetMonth {
  id: string;
  prod: ProductItem[];
  parties: string[];
  entries: Record<string, StockistEntry>;
}

export const DIVISION_BRANDS: Record<"Gynecologist" | "Orthopedic" | "Physician", string[]> = {
  Gynecologist: ["Vamachol XT", "Auramag D", "Primovelle", "Primovelle 1000", "Chalixjura", "Hemjura"],
  Orthopedic: ["Jointcync", "Mytocarn T+", "Chalixjura", "Auramag D", "Sarcovent"],
  Physician: ["Mytocarn T+", "Sarcovent", "Auramag D", "Jointcync", "Chalixjura"],
};

export const ALL_BRANDS: string[] = Array.from(new Set(Object.values(DIVISION_BRANDS).flat()));

export const DEFAULT_PRODUCTS: ProductItem[] = [
  { name: "AURAMAG D", pack: "10'S", pts: 171.43 },
  { name: "CHALIXJURA", pack: "30'S", pts: 212.57 },
  { name: "JOINTCYNC", pack: "10'S", pts: 314 },
  { name: "MYTOCARNT T+", pack: "10'S", pts: 185.14 },
  { name: "PRIMOVELLE", pack: "10'S", pts: 171.43 },
  { name: "VAMACHOL XT", pack: "10'S", pts: 123.43 },
];

export const DEFAULT_STOCKISTS: string[] = [
  "SURYA SATTVA",
  "DHRUVI",
  "MORPEN",
  "DIRECT SUPPLY",
];

export const COMPANY_CARD = {
  name: "Medjura Lifecare Private Limited",
  web: "www.medjuralifecare.com",
  mail: "info@medjuralifecare.com",
  tel: "7405278264",
  addr: "GF-14, Shree Ratna Complex, Akhbarnagar Road, Nawa Wadaj, Ahmedabad, 380013",
};

/** Returns current date as YYYY-MM-DD in Asia/Kolkata (IST). */
export function todayIST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function groupFromSpec(spec: string): "Gynecologist" | "Orthopedic" | "Physician" {
  const s = (spec || "").toLowerCase();
  if (/gyn|obs/.test(s)) return "Gynecologist";
  if (/ortho/.test(s)) return "Orthopedic";
  return "Physician";
}

export function formatDMY(isoDate: string): string {
  const parts = (isoDate || "").split("-");
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate;
}

export function formatLongDate(isoDate: string): string {
  const [y, m, d] = (isoDate || "").split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = (isoDate || "").split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
  });
}

export function formatMonthLabel(ym: string): string {
  const [y, m] = (ym || "").split("-").map(Number);
  if (!y || !m) return ym;
  return new Date(y, m - 1, 1)
    .toLocaleDateString("en-GB", { month: "short", year: "2-digit" })
    .replace(" ", "-");
}

export function formatINR(n: number): string {
  return `₹${Number(n || 0).toLocaleString("en-IN")}`;
}

export function slugify(name: string): string {
  return (
    String(name || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "") || "x"
  );
}

export function moveDirectSupplyLast(stockists: string[]): string[] {
  const directSupply = stockists.filter((name) => slugify(name) === "direct_supply");
  return [...stockists.filter((name) => slugify(name) !== "direct_supply"), ...directSupply];
}

export function partyKey(name: string): string {
  return `p_${slugify(name)}`;
}

const MONTHS_SHORT = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

export function parseDayMonth(raw: string): { d: number; m: number } | null {
  const v = String(raw || "").trim();
  if (!v) return null;
  const named = v.match(/^(\d{1,2})[\s\-/.]([A-Za-z]{3,})[\s\-/.,]*(\d{2,4})?$/);
  if (named) {
    const idx = MONTHS_SHORT.indexOf(named[2].slice(0, 3).toLowerCase());
    if (idx >= 0) return { d: Number(named[1]), m: idx + 1 };
  }
  const numeric = v.match(/^(\d{1,2})[/\-.](\d{1,2})(?:[/\-.]\d{2,4})?$/);
  if (numeric) {
    let d = Number(numeric[1]);
    let mm = Number(numeric[2]);
    if (mm > 12 && d <= 12) [d, mm] = [mm, d];
    if (mm >= 1 && mm <= 12 && d >= 1 && d <= 31) return { d, m: mm };
  }
  const parsed = Date.parse(v);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    return { d: dt.getDate(), m: dt.getMonth() + 1 };
  }
  return null;
}

export function normText(v: string): string {
  return String(v || "").trim().toUpperCase();
}
