export const TZ = process.env.APP_TZ || "Asia/Jerusalem";
export function parts(d = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(d);
  const g = (t: string) => f.find(p => p.type === t)!.value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, hh: +g("hour"), mm: +g("minute"), dow: ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].indexOf(g("weekday")) };
}
// "YYYY-MM-DD" + "HH:MM" בשעון ישראל -> Date (UTC)
export function zonedToUtc(date: string, time: string): Date {
  const guess = new Date(`${date}T${time}:00Z`);
  const p = parts(guess);
  const asIfLocal = new Date(`${p.date}T${String(p.hh).padStart(2,"0")}:${String(p.mm).padStart(2,"0")}:00Z`);
  return new Date(guess.getTime() - (asIfLocal.getTime() - guess.getTime()));
}
export const dayRangeUtc = (date: string) => ({ from: zonedToUtc(date, "00:00"), to: new Date(zonedToUtc(date, "00:00").getTime() + 864e5) });
export const addDays = (date: string, n: number) => new Date(new Date(date + "T12:00:00Z").getTime() + n * 864e5).toISOString().slice(0, 10);
export const hm = (iso: string) => new Intl.DateTimeFormat("he-IL", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
