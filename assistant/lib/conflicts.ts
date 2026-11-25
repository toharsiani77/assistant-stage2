import { db } from "./db";
export async function findConflicts(startISO: string, endISO: string, excludeId?: string) {
  let q = db.from("events").select("*").eq("done", false).eq("overlap_ok", false)
    .lt("start_at", endISO).gt("end_at", startISO);
  if (excludeId) q = q.neq("id", excludeId);
  const { data } = await q;
  return data || [];
}
// חלון פנוי הבא (קפיצות של רבע שעה, עד 24 שעות) בגודל המשך נתון
export async function nextFreeSlot(fromISO: string, durationMin: number, excludeId?: string) {
  let cursor = new Date(fromISO).getTime();
  for (let i = 0; i < 96; i++) {
    const s = new Date(cursor).toISOString(), e = new Date(cursor + durationMin * 6e4).toISOString();
    if (!(await findConflicts(s, e, excludeId)).length) return { start_at: s, end_at: e };
    cursor += 15 * 6e4;
  }
  return null;
}
