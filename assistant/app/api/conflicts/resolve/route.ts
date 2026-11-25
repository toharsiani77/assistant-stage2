import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
import { db } from "@/lib/db";
import { nextFreeSlot } from "@/lib/conflicts";
// action: postpone = דחיית האירוע הקודם לחלון פנוי | delete = מחיקת הקודם | merge = ביצוע במקביל
export async function POST(req: Request) {
  if (!isAuthed(req)) return NextResponse.json({}, { status: 401 });
  const { action, existing_id, new_event_id } = await req.json();
  const { data: ex } = await db.from("events").select("*").eq("id", existing_id).single();
  if (!ex) return NextResponse.json({ error: "לא נמצא" }, { status: 404 });
  if (action === "delete") await db.from("events").delete().eq("id", existing_id);
  else if (action === "merge") {
    await db.from("events").update({ overlap_ok: true }).in("id", [existing_id, new_event_id].filter(Boolean));
  } else if (action === "postpone") {
    const dur = (new Date(ex.end_at).getTime() - new Date(ex.start_at).getTime()) / 6e4;
    const { data: nw } = await db.from("events").select("end_at").eq("id", new_event_id).single();
    const slot = await nextFreeSlot(nw?.end_at || ex.end_at, dur, existing_id);
    if (!slot) return NextResponse.json({ error: "אין חלון פנוי" }, { status: 409 });
    await db.from("events").update({ ...slot, reminded_at: null }).eq("id", existing_id);
    return NextResponse.json({ ok: true, moved_to: slot });
  }
  return NextResponse.json({ ok: true });
}
