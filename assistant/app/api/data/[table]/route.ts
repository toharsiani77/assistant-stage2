import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { isAuthed } from "@/lib/auth";
// CRUD גנרי לטבלאות מורשות בלבד. GET params: select, order=col.asc|desc, gte/lt/eq=col:value
const OK = ["events","jobs","clients","statuses","gear_items","job_incomes","job_expenses","recurring_templates","settings"];
const split = (s: string) => { const i = s.indexOf(":"); return [s.slice(0, i), s.slice(i + 1)]; };
type Ctx = { params: { table: string } };
const guard = (req: Request, c: Ctx) => (!isAuthed(req) ? NextResponse.json({}, { status: 401 }) : !OK.includes(c.params.table) ? NextResponse.json({ error: "table" }, { status: 400 }) : null);

export async function GET(req: Request, c: Ctx) {
  const g = guard(req, c); if (g) return g;
  const sp = new URL(req.url).searchParams;
  let q: any = db.from(c.params.table).select(sp.get("select") || "*");
  for (const [k, f] of [["gte", "gte"], ["lt", "lt"], ["eq", "eq"]] as const) { const v = sp.get(k); if (v) { const [col, val] = split(v); q = q[f](col, val); } }
  const o = sp.get("order"); if (o) { const [col, dir] = o.split("."); q = q.order(col, { ascending: dir !== "desc" }); }
  const { data, error } = await q.limit(2000);
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
export async function POST(req: Request, c: Ctx) {
  const g = guard(req, c); if (g) return g;
  const b = await req.json();
  const { data, error } = await db.from(c.params.table).insert(Array.isArray(b) ? b : [b]).select();
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
export async function PATCH(req: Request, c: Ctx) {
  const g = guard(req, c); if (g) return g;
  const id = new URL(req.url).searchParams.get("id");
  const { data, error } = await db.from(c.params.table).update(await req.json()).eq("id", id!).select();
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json(data);
}
export async function DELETE(req: Request, c: Ctx) {
  const g = guard(req, c); if (g) return g;
  const { error } = await db.from(c.params.table).delete().eq("id", new URL(req.url).searchParams.get("id")!);
  return error ? NextResponse.json({ error: error.message }, { status: 400 }) : NextResponse.json({ ok: true });
}
