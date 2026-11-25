import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { findConflicts } from "@/lib/conflicts";
import { db } from "@/lib/db";
// נקרא לפני שמירת אירוע/עבודה חדשים. ה-UI מקפיץ התראה עם 3 כפתורים כשחוזרות התנגשויות.
export async function POST(req: Request) {
  if (!isAuthed(req)) return NextResponse.json({}, { status: 401 });
  const { start_at, end_at, exclude_id } = await req.json();
  const conflicts = await findConflicts(start_at, end_at, exclude_id);
  if (conflicts.length) await db.from("ops_log").insert({ kind: "conflict", payload: { start_at, end_at, ids: conflicts.map(c => c.id) } });
  return NextResponse.json({ conflicts });
}
