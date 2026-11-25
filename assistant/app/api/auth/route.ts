import { NextResponse } from "next/server";
import { hashPin, makeToken } from "@/lib/auth";
const fails = new Map<string, { n: number; until: number }>();
export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "x";
  const f = fails.get(ip);
  if (f && f.until > Date.now()) return NextResponse.json({ error: "נסה שוב מאוחר יותר" }, { status: 429 });
  const { pin } = await req.json();
  if (hashPin(String(pin)) === process.env.APP_PIN_HASH) { fails.delete(ip); return NextResponse.json({ token: makeToken() }); }
  const n = (f?.n || 0) + 1;
  fails.set(ip, { n, until: n >= 5 ? Date.now() + 5 * 60e3 : 0 });
  return NextResponse.json({ error: "קוד שגוי" }, { status: 401 });
}
