import { NextResponse } from "next/server";
import { isAuthed } from "@/lib/auth";
export async function GET(req: Request) {
  if (!isAuthed(req)) return NextResponse.json({}, { status: 401 });
  const host = req.headers.get("host");
  return NextResponse.json({ url: `webcal://${host}/api/calendar/feed?token=${process.env.CALENDAR_FEED_TOKEN}` });
}
