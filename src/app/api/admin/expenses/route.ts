import { dbQuery } from "@/lib/db";
import { jsonError, jsonOk, requireUser } from "@/lib/portal-api";
import type { ExpenseRow, ExpenseStatementData } from "@/lib/portal-constants";

export const dynamic = "force-dynamic";

interface ExpenseDbRow {
  user_id: string;
  employee_name: string;
  month: string;
  statement: ExpenseStatementData;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validMonth(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

function daysInMonth(month: string) {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(year, monthNumber, 0).getDate();
}

function cleanText(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function parseStatement(value: unknown, month: string): ExpenseStatementData | null {
  if (!isRecord(value) || !Array.isArray(value.rows)) return null;
  if (value.rows.length !== daysInMonth(month)) return null;

  const rows: ExpenseRow[] = [];
  for (let index = 0; index < value.rows.length; index++) {
    const row = value.rows[index];
    if (!isRecord(row) || Number(row.date) !== index + 1) return null;

    const text = (key: keyof Omit<ExpenseRow, "date">) => cleanText(row[key], 250);
    rows.push({
      date: index + 1,
      from: text("from"),
      worked: text("worked"),
      to: text("to"),
      doctors: text("doctors"),
      chemists: text("chemists"),
      workedHq: text("workedHq"),
      allowance: text("allowance"),
      trainBus: text("trainBus"),
      kms: text("kms"),
      fare: text("fare"),
      expenseDetails: text("expenseDetails"),
      expenseAmount: text("expenseAmount"),
      total: text("total"),
      hqOnly: text("hqOnly"),
    });
  }

  return {
    employeeNo: cleanText(value.employeeNo, 80),
    designation: cleanText(value.designation, 80),
    state: cleanText(value.state, 80),
    rows,
  };
}

function mapExpense(row: ExpenseDbRow) {
  return {
    userId: row.user_id,
    employeeName: row.employee_name,
    month: row.month,
    statement: row.statement,
  };
}

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const params: unknown[] = [];
    const conditions: string[] = [];
    const url = new URL(req.url);
    const month = url.searchParams.get("month");
    const employeeId = url.searchParams.get("empId")?.trim();

    if (month) {
      if (!validMonth(month)) return jsonError("Invalid month format.");
      params.push(month);
      conditions.push(`s.month = $${params.length}`);
    }

    if (auth.user.role === "admin") {
      if (employeeId) {
        params.push(employeeId);
        conditions.push(`s.user_id = $${params.length}`);
      }
    } else {
      params.push(auth.user.id);
      conditions.push(`s.user_id = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
    const result = await dbQuery<ExpenseDbRow>(
      `SELECT s.user_id, u.name AS employee_name, s.month, s.statement
       FROM portal_expense_statements s
       JOIN portal_users u ON u.id = s.user_id
       ${where}
       ORDER BY s.month DESC, u.name ASC`,
      params
    );

    return jsonOk({ records: result.rows.map(mapExpense) });
  } catch (err) {
    console.error("Expense statements GET error:", err);
    return jsonError("Could not load expense statements.", 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("Invalid request body.");
  }
  if (!isRecord(body) || !validMonth(body.month)) {
    return jsonError("A valid expense month is required.");
  }

  const statement = parseStatement(body.statement, body.month);
  if (!statement) return jsonError("Invalid expense statement.");

  try {
    await dbQuery(
      `INSERT INTO portal_expense_statements (user_id, month, statement)
       VALUES ($1, $2, $3::jsonb)
       ON CONFLICT (user_id, month)
       DO UPDATE SET statement = EXCLUDED.statement, updated_at = NOW()`,
      [auth.user.id, body.month, JSON.stringify(statement)]
    );

    return jsonOk({
      record: {
        userId: auth.user.id,
        employeeName: auth.user.name,
        month: body.month,
        statement,
      },
    });
  } catch (err) {
    console.error("Expense statements POST error:", err);
    return jsonError("Could not save expense statement.", 500);
  }
}
