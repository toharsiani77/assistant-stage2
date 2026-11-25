import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isAuthed } from "@/lib/auth";
export async function POST(req: Request) {
  if (!isAuthed(req)) return NextResponse.json({}, { status: 401 });
  const s = await req.json(); // PushSubscription.toJSON()
  await db.from("push_subscriptions").upsert({ endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth }, { onConflict: "endpoint" });
  return NextResponse.json({ ok: true });
}
