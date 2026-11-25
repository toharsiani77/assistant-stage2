import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isCron } from "@/lib/auth";
import { sendPush } from "@/lib/push";
import { addDays, dayRangeUtc, hm, parts, zonedToUtc } from "@/lib/time";

// נקרא כל ~5 דקות (cron-job.org / Supabase pg_cron). Vercel Hobby מריץ פעם ביום בלבד.
const within = (hh: number, mm: number, target: string, win = 7) => {
  const [th, tm] = target.split(":").map(Number);
  const diff = (hh * 60 + mm) - (th * 60 + tm);
  return diff >= 0 && diff < win;
};
async function once(key: string, kind: string, payload?: any) {
  const { error } = await db.from("ops_log").insert({ kind, dedupe_key: key, payload });
  return !error; // כשל על unique = כבר נשלח
}

async function generateRecurring() {
  const { data: tpls } = await db.from("recurring_templates").select("*").eq("active", true);
  const today = parts().date; const rows: any[] = [];
  for (const t of tpls || []) for (let i = 0; i < 45; i++) {
    const d = addDays(today, i);
    const dow = new Date(d + "T12:00:00Z").getUTCDay();
    if (!t.days_of_week.includes(dow)) continue;
    const start = zonedToUtc(d, String(t.start_time).slice(0, 5));
    rows.push({ kind: t.kind, title: t.title, template_id: t.id, start_at: start.toISOString(),
      end_at: new Date(start.getTime() + t.duration_min * 6e4).toISOString(), remind_before_min: t.remind_before_min });
  }
  if (rows.length) await db.from("events").upsert(rows, { onConflict: "template_id,start_at", ignoreDuplicates: true });
}

async function dayDigest(date: string) {
  const { from, to } = dayRangeUtc(date);
  const { data: ev } = await db.from("events").select("title,kind,start_at,job_id").eq("done", false)
    .gte("start_at", from.toISOString()).lt("start_at", to.toISOString()).order("start_at");
  const jobIds = (ev || []).map(e => e.job_id).filter(Boolean);
  const { data: jobs } = jobIds.length ? await db.from("jobs").select("id,title,highlights,gear_items(name,packed)").in("id", jobIds) : { data: [] as any[] };
  return { ev: ev || [], jobs: jobs || [] };
}
const gearLine = (jobs: any[]) => jobs.map(j => {
  const missing = (j.gear_items || []).filter((g: any) => !g.packed).map((g: any) => g.name);
  return `${j.title}: ${missing.length ? "לארוז — " + missing.join(", ") : "הציוד מוכן"}${j.highlights ? " | דגש: " + j.highlights : ""}`;
}).join("\n");

export async function GET(req: Request) {
  if (!isCron(req)) return NextResponse.json({}, { status: 401 });
  const now = parts(); const done: string[] = [];
  const { data: s } = await db.from("settings").select("*").eq("id", 1).single();

  await generateRecurring();

  // 1) תזכורות לפני אירוע
  const { data: due } = await db.from("events").select("id,title,start_at,remind_before_min").eq("done", false).is("reminded_at", null)
    .not("remind_before_min", "is", null).gt("start_at", new Date().toISOString()).lt("start_at", new Date(Date.now() + 6 * 36e5).toISOString());
  for (const e of due || []) if (new Date(e.start_at).getTime() - Date.now() <= e.remind_before_min * 6e4) {
    await sendPush("⏰ " + e.title, `מתחיל ב-${hm(e.start_at)}`);
    await db.from("events").update({ reminded_at: new Date().toISOString() }).eq("id", e.id); done.push("reminder:" + e.id);
  }

  const tomorrow = addDays(now.date, 1);
  // 2) סיכום "יום לפני" + 3) ציוד ערב
  if (within(now.hh, now.mm, s.evening_time) && await once(`evening:${now.date}`, "evening_sent")) {
    const { ev, jobs } = await dayDigest(tomorrow);
    await sendPush("📅 מחר", ev.length ? ev.map(e => `${hm(e.start_at)} ${e.title}`).join("\n") : "אין משימות למחר");
    if (jobs.length && await once(`gear_eve:${tomorrow}`, "gear_evening")) await sendPush("🎒 ציוד ודגשים למחר", gearLine(jobs));
    done.push("evening");
  }
  // 4) ציוד בוקר
  if (within(now.hh, now.mm, s.morning_time) && await once(`gear_morn:${now.date}`, "gear_morning")) {
    const { jobs } = await dayDigest(now.date);
    if (jobs.length) await sendPush("🎒 ציוד להיום", gearLine(jobs)); done.push("morning");
  }
  // 5) דוח תפעולי שבועי + עבודות תקועות
  if (now.dow === s.weekly_report_dow && within(now.hh, now.mm, s.morning_time) && await once(`weekly:${now.date}`, "weekly_report")) {
    const cutoff = new Date(Date.now() - s.stale_quote_days * 864e5).toISOString();
    const { data: stale } = await db.from("jobs").select("title,status_changed_at,statuses!inner(name,stale_alert)")
      .eq("statuses.stale_alert", true).lt("status_changed_at", cutoff);
    const { data: wk } = await db.from("events").select("done").gte("start_at", new Date(Date.now() - 7 * 864e5).toISOString()).lt("start_at", new Date().toISOString());
    const pct = wk?.length ? Math.round((wk.filter(e => e.done).length / wk.length) * 100) : 0;
    await sendPush("📊 דוח שבועי", `עמידה במשימות: ${pct}%\n` + (stale?.length ? `תקועות: ${stale.map(j => j.title).join(", ")}` : "אין עבודות תקועות"));
    done.push("weekly");
  }
  return NextResponse.json({ ok: true, done });
}
