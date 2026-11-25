import { NextResponse } from "next/server";
import Anthropic from "@anthropic-ai/sdk";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { PROMPTS, Secretary } from "@/lib/secretaries";
import { findConflicts } from "@/lib/conflicts";
import { addDays, parts, dayRangeUtc } from "@/lib/time";

const ai = new Anthropic();
const MODEL = "claude-sonnet-5-5";

const tools: Anthropic.Tool[] = [
  { name: "create_event", description: "יצירת אירוע/תזכורת/משימה בלו\"ז. אם יש התנגשות, האירוע לא נשמר והיא מוחזרת.",
    input_schema: { type: "object", properties: {
      kind: { type: "string", enum: ["task", "workout", "routine", "reminder"] }, title: { type: "string" },
      start_at: { type: "string", description: "ISO 8601 עם אזור זמן" }, end_at: { type: "string" },
      remind_before_min: { type: "number" } }, required: ["kind", "title", "start_at", "end_at"] } },
  { name: "upsert_status", description: "הוספה/עדכון סטטוס עבודה (שם וצבע hex)",
    input_schema: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, color: { type: "string" } }, required: ["name", "color"] } },
  { name: "set_workload_rules", description: "הגדרת חוקי עומס: mode=hours|count, green_max, yellow_max",
    input_schema: { type: "object", properties: { mode: { type: "string", enum: ["hours", "count"] }, green_max: { type: "number" }, yellow_max: { type: "number" } }, required: ["mode", "green_max", "yellow_max"] } },
];
const allowed: Record<Secretary, string[]> = {
  reminders: ["create_event"], conflicts: [], logistics: [], customization: ["upsert_status", "set_workload_rules"], operations: [],
};

async function runTool(name: string, input: any) {
  if (name === "create_event") {
    const c = await findConflicts(input.start_at, input.end_at);
    if (c.length) return { saved: false, conflicts: c.map(x => ({ id: x.id, title: x.title, start_at: x.start_at, end_at: x.end_at })) };
    const { data } = await db.from("events").insert(input).select().single();
    return { saved: true, event: data };
  }
  if (name === "upsert_status") {
    const { data } = input.id ? await db.from("statuses").update({ name: input.name, color: input.color }).eq("id", input.id).select().single()
                              : await db.from("statuses").insert({ name: input.name, color: input.color, sort: 99 }).select().single();
    return { saved: true, status: data };
  }
  if (name === "set_workload_rules") { await db.from("settings").update({ workload_rules: input }).eq("id", 1); return { saved: true }; }
  return { error: "unknown tool" };
}

async function buildContext() {
  const today = parts().date;
  const { from } = dayRangeUtc(today), to = dayRangeUtc(addDays(today, 7)).to;
  const [ev, jobs, st] = await Promise.all([
    db.from("events").select("id,kind,title,start_at,end_at,done,job_id").gte("start_at", from.toISOString()).lt("start_at", to.toISOString()).order("start_at"),
    db.from("jobs").select("id,title,status_id,status_changed_at,highlights,clients(full_name),gear_items(name,packed)").limit(50),
    db.from("statuses").select("*").order("sort"),
  ]);
  return JSON.stringify({ today, next7days_events: ev.data, jobs: jobs.data, statuses: st.data });
}

export async function POST(req: Request) {
  if (!isAuthed(req)) return NextResponse.json({}, { status: 401 });
  const { secretary, message } = (await req.json()) as { secretary: Secretary; message: string };
  if (!PROMPTS[secretary]) return NextResponse.json({ error: "מזכירה לא קיימת" }, { status: 400 });

  const { data: hist } = await db.from("secretary_messages").select("role,content").eq("secretary", secretary).order("id", { ascending: false }).limit(10);
  const messages: Anthropic.MessageParam[] = [...(hist || []).reverse() as any, { role: "user", content: message }];
  await db.from("secretary_messages").insert({ secretary, role: "user", content: message });

  const system = `${PROMPTS[secretary]}\n\nהקשר נוכחי (JSON):\n${await buildContext()}`;
  const myTools = tools.filter(t => allowed[secretary].includes(t.name));
  let text = "";
  for (let turn = 0; turn < 4; turn++) {
    const r = await ai.messages.create({ model: MODEL, max_tokens: 1000, system, messages, ...(myTools.length ? { tools: myTools } : {}) });
    text = r.content.filter(b => b.type === "text").map((b: any) => b.text).join("\n");
    const uses = r.content.filter(b => b.type === "tool_use") as Anthropic.ToolUseBlock[];
    if (r.stop_reason !== "tool_use" || !uses.length) break;
    messages.push({ role: "assistant", content: r.content });
    messages.push({ role: "user", content: await Promise.all(uses.map(async u => ({
      type: "tool_result" as const, tool_use_id: u.id, content: JSON.stringify(await runTool(u.name, u.input)) }))) });
  }
  await db.from("secretary_messages").insert({ secretary, role: "assistant", content: text });
  return NextResponse.json({ reply: text });
}
