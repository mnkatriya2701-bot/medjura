import crypto from "node:crypto";
import { dbQuery } from "@/lib/db";
import { jsonError, jsonOk, requireUser } from "@/lib/portal-api";

export const dynamic = "force-dynamic";

interface CalendarEventRow {
  id: string;
  title: string;
  date: string;
  description: string;
  created_by: string;
  creator_name: string;
  created_at: string;
}

interface PublicHoliday {
  date: string;
  title: string;
  kind: "Public holiday" | "Observance";
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function unescapeIcsText(value: string): string {
  return value
    .replace(/\\[nN]/g, "\n")
    .replace(/\\([\\;,])/g, "$1");
}

function parseIndiaHolidays(calendar: string, month: string): PublicHoliday[] {
  if (!calendar.startsWith("BEGIN:VCALENDAR")) {
    throw new Error("Holiday calendar returned an invalid response.");
  }

  const unfolded = calendar.replace(/\r?\n[ \t]/g, "");
  const events = unfolded.split("BEGIN:VEVENT").slice(1);
  const holidays: PublicHoliday[] = [];

  for (const event of events) {
    const fields = event.split(/\r?\n/);
    const getValue = (name: string) => {
      const field = fields.find((line) => line.startsWith(`${name}:`) || line.startsWith(`${name};`));
      const colon = field?.indexOf(":") ?? -1;
      return colon >= 0 ? field?.slice(colon + 1) || "" : "";
    };

    const rawDate = getValue("DTSTART");
    const dateMatch = /^(\d{4})(\d{2})(\d{2})$/.exec(rawDate);
    if (!dateMatch) continue;
    const date = `${dateMatch[1]}-${dateMatch[2]}-${dateMatch[3]}`;
    if (!date.startsWith(`${month}-`)) continue;

    const title = unescapeIcsText(getValue("SUMMARY")).trim();
    if (!title) continue;
    const description = unescapeIcsText(getValue("DESCRIPTION"));
    holidays.push({
      date,
      title,
      kind: /public holiday/i.test(description) ? "Public holiday" : "Observance",
    });
  }

  return holidays;
}

function mapEvent(row: CalendarEventRow) {
  return {
    id: row.id,
    title: row.title,
    date: row.date,
    description: row.description,
    createdBy: row.created_by,
    creatorName: row.creator_name,
    createdAt: row.created_at,
  };
}

export async function GET(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const month = new URL(req.url).searchParams.get("month")?.trim() || "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return jsonError("Provide a valid month in YYYY-MM format.");
  }

  const [yearText, monthText] = month.split("-");
  const year = Number(yearText);
  const monthNumber = Number(monthText);
  if (year < 1900 || year > 2200) return jsonError("Month is outside the supported range.");

  const startDate = `${month}-01`;
  const endDate = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);

  try {
    const result = await dbQuery<CalendarEventRow>(
      `SELECT e.id, e.title, e.date, e.description, e.created_by,
              u.name AS creator_name, e.created_at::text AS created_at
       FROM portal_calendar_events e
       JOIN portal_users u ON u.id = e.created_by
       WHERE e.date >= $1 AND e.date < $2
       ORDER BY e.date ASC, e.created_at ASC`,
      [startDate, endDate]
    );

    let holidays: PublicHoliday[] = [];
    let holidayError = "";
    try {
      const response = await fetch(
        "https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics",
        { next: { revalidate: 86400 }, signal: AbortSignal.timeout(8000) }
      );
      if (!response.ok) throw new Error(`Holiday service returned ${response.status}.`);
      holidays = parseIndiaHolidays(await response.text(), month);
    } catch (err) {
      console.error("Calendar holiday feed error:", err);
      holidayError = "Public holiday data is temporarily unavailable.";
    }

    return jsonOk({ events: result.rows.map(mapEvent), holidays, holidayError });
  } catch (err) {
    console.error("Calendar events GET error:", err);
    return jsonError("Could not load calendar events.", 500);
  }
}

export async function POST(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  try {
    const body = (await req.json()) as {
      title?: unknown;
      date?: unknown;
      description?: unknown;
    };
    const title = typeof body.title === "string" ? body.title.trim() : "";
    const date = typeof body.date === "string" ? body.date.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";

    if (!title) return jsonError("Enter an event title.");
    if (title.length > 120) return jsonError("Event title must be 120 characters or fewer.");
    if (!isValidDate(date)) return jsonError("Enter a valid event date.");
    if (description.length > 500) {
      return jsonError("Event details must be 500 characters or fewer.");
    }

    const id = crypto.randomUUID();
    const result = await dbQuery<CalendarEventRow>(
      `INSERT INTO portal_calendar_events (id, title, date, description, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, date, description, created_by,
         (SELECT name FROM portal_users WHERE id = $5) AS creator_name,
         created_at::text AS created_at`,
      [id, title, date, description, auth.user.id]
    );
    return jsonOk({ event: mapEvent(result.rows[0]) }, 201);
  } catch (err) {
    console.error("Calendar events POST error:", err);
    return jsonError("Could not save calendar event.", 500);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireUser();
  if ("response" in auth) return auth.response;

  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id) return jsonError("Provide an event ID.");

  try {
    const result = auth.user.role === "admin"
      ? await dbQuery<{ id: string }>(
          "DELETE FROM portal_calendar_events WHERE id = $1 RETURNING id",
          [id]
        )
      : await dbQuery<{ id: string }>(
          "DELETE FROM portal_calendar_events WHERE id = $1 AND created_by = $2 RETURNING id",
          [id, auth.user.id]
        );
    if (!result.rows[0]) return jsonError("Event not found or you do not have permission.", 404);
    return jsonOk({ deleted: 1 });
  } catch (err) {
    console.error("Calendar events DELETE error:", err);
    return jsonError("Could not delete calendar event.", 500);
  }
}
