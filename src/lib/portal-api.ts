import { NextResponse } from "next/server";
import { getSessionUser } from "./auth";
import { dbQuery, isDatabaseConfigured } from "./db";
import {
  moveDirectSupplyLast,
  type DoctorRecord,
  type PortalRole,
  type PortalUserSummary,
  type ProductItem,
  type SessionUser,
} from "./portal-constants";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function requireUser(): Promise<
  { user: SessionUser } | { response: NextResponse }
> {
  if (!isDatabaseConfigured()) {
    return { response: jsonError("Database is not configured.", 503) };
  }
  const user = await getSessionUser();
  if (!user) {
    return { response: jsonError("Unauthorized. Please log in.", 401) };
  }
  const check = await dbQuery<{ id: string; name: string; role: PortalRole; active: boolean }>(
    "SELECT id, name, role, active FROM portal_users WHERE id = $1",
    [user.id]
  );
  const dbUser = check.rows[0];
  if (!dbUser || !dbUser.active) {
    return { response: jsonError("Account is inactive or removed.", 401) };
  }
  return { user: { id: dbUser.id, name: dbUser.name, role: dbUser.role } };
}

export async function requireAdmin(): Promise<
  { user: SessionUser } | { response: NextResponse }
> {
  const auth = await requireUser();
  if ("response" in auth) return auth;
  if (auth.user.role !== "admin") {
    return { response: jsonError("Forbidden. Admin access required.", 403) };
  }
  return auth;
}

export async function loadCatalog(): Promise<{
  products: ProductItem[];
  stockists: string[];
}> {
  const [prodRes, partyRes] = await Promise.all([
    dbQuery<{ name: string; pack: string; pts: string }>(
      "SELECT name, pack, pts::text FROM portal_products ORDER BY sort_order ASC, id ASC"
    ),
    dbQuery<{ name: string }>(
      "SELECT name FROM portal_stockists ORDER BY sort_order ASC, id ASC"
    ),
  ]);
  return {
    products: prodRes.rows.map((r) => ({
      name: r.name,
      pack: r.pack,
      pts: Number(r.pts) || 0,
    })),
    stockists: moveDirectSupplyLast(partyRes.rows.map((r) => r.name)),
  };
}

export async function loadUsersSummary(roleFilter?: PortalRole): Promise<PortalUserSummary[]> {
  const res = roleFilter
    ? await dbQuery<PortalUserSummary>(
        "SELECT id, name, role, since, active FROM portal_users WHERE role = $1 ORDER BY name ASC, id ASC",
        [roleFilter]
      )
    : await dbQuery<PortalUserSummary>(
        "SELECT id, name, role, since, active FROM portal_users ORDER BY role ASC, name ASC, id ASC"
      );
  return res.rows;
}

export async function loadDoctorsForEmp(empId: string): Promise<DoctorRecord[]> {
  const res = await dbQuery<{
    doc_no: string;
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
  }>(
    `SELECT doc_no, name, spec, cls, mobile, bday, anniv, hanniv, p1, p2, p3
     FROM portal_doctors
     WHERE emp_id = $1
     ORDER BY sort_order ASC, id ASC`,
    [empId]
  );
  return res.rows.map((r) => ({
    no: r.doc_no,
    name: r.name,
    spec: r.spec,
    cls: r.cls,
    mobile: r.mobile,
    bday: r.bday,
    anniv: r.anniv,
    hanniv: r.hanniv,
    p1: r.p1,
    p2: r.p2,
    p3: r.p3,
  }));
}
