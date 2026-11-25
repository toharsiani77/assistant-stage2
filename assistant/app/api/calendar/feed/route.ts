import { db } from "@/lib/db";
// הרשמה באייפון: webcal://YOUR-APP.vercel.app/api/calendar/feed?token=CALENDAR_FEED_TOKEN
const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const esc = (s = "") => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("token") !== process.env.CALENDAR_FEED_TOKEN) return new Response("forbidden", { status: 403 });
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: ev } = await db.from("events").select("id,title,notes,start_at,end_at,done,remind_before_min,created_at").gte("start_at", since);
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//PersonalAssistant//HE//", "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:העוזר האישי", "REFRESH-INTERVAL;VALUE=DURATION:PT15M", "X-PUBLISHED-TTL:PT15M"];
  for (const e of ev || []) {
    lines.push("BEGIN:VEVENT", `UID:${e.id}@assistant`, `DTSTAMP:${fmt(e.created_at)}`, `DTSTART:${fmt(e.start_at)}`, `DTEND:${fmt(e.end_at)}`,
      `SUMMARY:${esc((e.done ? "✓ " : "") + e.title)}`, ...(e.notes ? [`DESCRIPTION:${esc(e.notes)}`] : []));
    if (e.remind_before_min) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${esc(e.title)}`, `TRIGGER:-PT${e.remind_before_min}M`, "END:VALARM");
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.join("\r\n"), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
}
