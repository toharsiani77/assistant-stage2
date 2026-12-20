"use client";
import { useEffect, useMemo, useState, useCallback } from "react";
import { parts, zonedToUtc, addDays, hm } from "@/lib/time";

const KIND: any = { task: ["📝", "משימה"], workout: ["🏋️", "אימון"], routine: ["🔁", "שגרה"], job: ["🛠️", "עבודה"], reminder: ["⏰", "תזכורת"] };
const SECS = [["reminders", "⏰", "תזכורות ולו\"ז"], ["conflicts", "⚡", "בלת\"מים והתנגשויות"], ["logistics", "🎒", "ציוד ודגשים"], ["customization", "🎛️", "שדרוגים והתאמות"], ["operations", "📊", "תפעול ובקרה"]];
const pad = (n: number) => String(n).padStart(2, "0");
const t24 = (iso: string) => { const p = parts(new Date(iso)); return `${pad(p.hh)}:${pad(p.mm)}`; };
const dOf = (iso: string) => parts(new Date(iso)).date;
const dayName = (d: string) => new Intl.DateTimeFormat("he-IL", { weekday: "long", day: "numeric", month: "numeric", timeZone: "UTC" }).format(new Date(d + "T12:00:00Z"));
const wa = (p: string) => { const d = p.replace(/\D/g, ""); return "https://wa.me/" + (d.startsWith("0") ? "972" + d.slice(1) : d); };
const ils = (n: number) => "₪" + Math.round(n).toLocaleString("he-IL");
const sum = (a: any[] = []) => a.reduce((s, x) => s + +x.amount, 0);

async function api(path: string, method = "GET", body?: any) {
  const r = await fetch(path, { method, headers: { "x-app-token": localStorage.getItem("tk") || "", "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  if (r.status === 401 && !path.includes("/auth")) { localStorage.removeItem("tk"); location.reload(); }
  return r.json();
}
const q = (t: string, p: Record<string, string> = {}) => api(`/api/data/${t}?` + new URLSearchParams(p));
const b64 = (s: string) => { const p = "=".repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };

export default function Page() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { setOk(!!localStorage.getItem("tk")); if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js"); }, []);
  if (ok === null) return null;
  return ok ? <Main /> : <Lock onOk={() => setOk(true)} />;
}

function Lock({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState(""); const [err, setErr] = useState("");
  async function go() { const r = await api("/api/auth", "POST", { pin }); if (r.token) { localStorage.setItem("tk", r.token); onOk(); } else { setErr(r.error || "שגיאה"); setPin(""); } }
  return <div className="app" style={{ paddingTop: "30vh", textAlign: "center" }}>
    <h1>🔒 העוזר האישי</h1>
    <input type="password" inputMode="numeric" autoFocus value={pin} placeholder="קוד PIN" style={{ textAlign: "center", fontSize: 24 }}
      onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === "Enter" && go()} />
    <p style={{ color: "var(--r)" }}>{err}</p><button className="btn" onClick={go}>כניסה</button>
  </div>;
}

function Main() {
  const [tab, setTab] = useState("today"); const [day, setDay] = useState(parts().date);
  const [ev, setEv] = useState<any[]>([]); const [jobs, setJobs] = useState<any[]>([]); const [sts, setSts] = useState<any[]>([]);
  const [cl, setCl] = useState<any[]>([]); const [set, setSet] = useState<any>(null);
  const [form, setForm] = useState<any>(null); const [jform, setJform] = useState<any>(null); const [conf, setConf] = useState<any>(null);
  const [period, setPeriod] = useState(7); const [jsub, setJsub] = useState("jobs");

  const load = useCallback(async () => {
    const today = parts().date;
    const from = zonedToUtc(addDays(today, -35), "00:00").toISOString(), to = zonedToUtc(addDays(today, 32), "00:00").toISOString();
    const [e, j, s, c, st] = await Promise.all([
      q("events", { gte: "start_at:" + from, lt: "start_at:" + to, order: "start_at.asc" }),
      q("jobs", { select: "*,clients(*),gear_items(*),job_incomes(*),job_expenses(*)", order: "created_at.desc" }),
      q("statuses", { order: "sort.asc" }), q("clients", { order: "full_name.asc" }), q("settings"),
    ]);
    setEv(Array.isArray(e) ? e : []); setJobs(Array.isArray(j) ? j : []); setSts(Array.isArray(s) ? s : []); setCl(Array.isArray(c) ? c : []); setSet(Array.isArray(st) ? st[0] : null);
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = set?.theme; if (t && t !== "auto") document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }, [set?.theme]);

  const byDay = useMemo(() => { const m: Record<string, any[]> = {}; ev.forEach(e => (m[dOf(e.start_at)] ??= []).push(e)); return m; }, [ev]);
  const rules = set?.workload_rules || { mode: "hours", green_max: 3, yellow_max: 6 };
  const load_ = (d: string) => { const a = byDay[d] || []; const v = rules.mode === "count" ? a.length : a.reduce((s, e) => s + (+new Date(e.end_at) - +new Date(e.start_at)) / 36e5, 0); return v <= rules.green_max ? "g" : v <= rules.yellow_max ? "y" : "r"; };
  const stMap = Object.fromEntries(sts.map(s => [s.id, s]));

  async function checkC(id: string, s: string, e: string) { const r = await api("/api/conflicts/check", "POST", { start_at: s, end_at: e, exclude_id: id }); if (r.conflicts?.length) setConf({ id, list: r.conflicts }); }
  async function resolve(action: string, exId: string) {
    await api("/api/conflicts/resolve", "POST", { action, existing_id: exId, new_event_id: conf.id });
    const list = conf.list.filter((x: any) => x.id !== exId); setConf(list.length ? { ...conf, list } : null); load();
  }
  async function cancelNew() { await api(`/api/data/events?id=${conf.id}`, "DELETE"); setConf(null); load(); }

  async function saveEvent(f: any) {
    const start = zonedToUtc(f.date, f.start), end = zonedToUtc(f.date, f.end);
    if (!f.title || end <= start) return alert("יש להזין כותרת ושעת סיום אחרי ההתחלה");
    const rem = f.rem === "" || f.rem == null ? null : +f.rem;
    const base: any = { kind: f.kind, title: f.title, notes: f.notes || null, start_at: start.toISOString(), end_at: end.toISOString(), remind_before_min: rem };
    setForm(null);
    if (f.id) { await api(`/api/data/events?id=${f.id}`, "PATCH", { ...base, reminded_at: null }); await load(); return checkC(f.id, base.start_at, base.end_at); }
    if (f.rec && f.dows.length) {
      const [tp] = await api("/api/data/recurring_templates", "POST", { title: f.title, kind: ["workout", "routine"].includes(f.kind) ? f.kind : "task", days_of_week: f.dows, start_time: f.start, duration_min: Math.round((+end - +start) / 6e4), remind_before_min: rem });
      const rows: any[] = [];
      for (let i = 0; i < 45; i++) { const d = addDays(f.date, i); if (!f.dows.includes(new Date(d + "T12:00:00Z").getUTCDay())) continue;
        const s = zonedToUtc(d, f.start); rows.push({ ...base, kind: tp.kind, template_id: tp.id, start_at: s.toISOString(), end_at: new Date(+s + (+end - +start)).toISOString() }); }
      await api("/api/data/events", "POST", rows); return load();
    }
    const [row] = await api("/api/data/events", "POST", base); await load(); checkC(row.id, base.start_at, base.end_at);
  }
  async function moveEvent(e: any, d: string) {
    const s = zonedToUtc(d, t24(e.start_at)), en = new Date(+s + (+new Date(e.end_at) - +new Date(e.start_at)));
    await api(`/api/data/events?id=${e.id}`, "PATCH", { start_at: s.toISOString(), end_at: en.toISOString(), reminded_at: null }); await load(); checkC(e.id, s.toISOString(), en.toISOString());
  }
  async function saveJob(f: any) {
    const start = zonedToUtc(f.date, f.start), end = zonedToUtc(f.date, f.end);
    if (!f.title || end <= start) return alert("יש להזין שם עבודה ושעות תקינות");
    let client = cl.find(c => c.full_name === f.client);
    if (!client && f.client) [client] = await api("/api/data/clients", "POST", { full_name: f.client, phone: f.phone || null, address: f.address || null });
    const [job] = await api("/api/data/jobs", "POST", { title: f.title, client_id: client?.id || null, status_id: sts[0]?.id, location: f.address || client?.address || null });
    const [row] = await api("/api/data/events", "POST", { kind: "job", title: `${f.title}${f.client ? " – " + f.client : ""}`, job_id: job.id, start_at: start.toISOString(), end_at: end.toISOString(), remind_before_min: 60 });
    setJform(null); await load(); checkC(row.id, row.start_at, row.end_at);
  }
  async function toggle(e: any) { await api(`/api/data/events?id=${e.id}`, "PATCH", { done: !e.done, done_at: e.done ? null : new Date().toISOString() }); load(); }

  const blank = (d = day) => ({ kind: "task", title: "", date: d, start: "09:00", end: "10:00", rem: "30", notes: "", rec: false, dows: [new Date(d + "T12:00:00Z").getUTCDay()] });
  const today = parts().date;

  function Row({ e }: { e: any }) {
    const [more, setMore] = useState(false);
    return <div className={"card " + (e.done ? "done" : "")}>
      <div className="row">
        <button className={"chk " + (e.done ? "on" : "")} onClick={() => toggle(e)}>{e.done ? "✓" : ""}</button>
        <div className="sp t"><div style={{ fontWeight: 700 }}>{KIND[e.kind][0]} {e.title}</div><div className="mut">{hm(e.start_at)}–{hm(e.end_at)} · {KIND[e.kind][1]}</div></div>
        <button className="btn g s" onClick={() => setMore(!more)}>⋯</button>
      </div>
      {more && <div className="row" style={{ marginTop: 10, flexWrap: "wrap" }}>
        <label style={{ margin: 0 }}>דחה ליום: <input type="date" style={{ width: 150 }} defaultValue={dOf(e.start_at)} onChange={x => x.target.value && moveEvent(e, x.target.value)} /></label>
        <button className="btn g s" onClick={() => setForm({ id: e.id, kind: e.kind, title: e.title, date: dOf(e.start_at), start: t24(e.start_at), end: t24(e.end_at), rem: e.remind_before_min ?? "", notes: e.notes || "" })}>עריכה</button>
        <button className="btn d s" onClick={async () => { if (confirm("למחוק?")) { await api(`/api/data/events?id=${e.id}`, "DELETE"); load(); } }}>מחיקה</button>
      </div>}
    </div>;
  }

  async function enablePush() {
    const standalone = (navigator as any).standalone || matchMedia("(display-mode: standalone)").matches;
    if (!standalone) return alert("באייפון צריך קודם: כפתור שיתוף ← הוסף למסך הבית, ואז לפתוח את האפליקציה מהאייקון ולנסות שוב.");
    if ((await Notification.requestPermission()) !== "granted") return alert("ההרשאה נדחתה. אפשר לאשר ב: הגדרות האייפון ← התראות ← העוזר.");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!) });
    await api("/api/push/subscribe", "POST", sub.toJSON()); alert("התראות הופעלו ✓");
  }
  async function patchSet(p: any) { await api("/api/data/settings?id=1", "PATCH", p); load(); }

  // ---------- views ----------
  const dayEv = byDay[day] || [];
  const TodayV = <>
    <div className="row"><h1 className="sp">{day === today ? "היום · " : ""}{dayName(day)}</h1><span className={"dot " + load_(day)} style={{ width: 22, height: 22 }} /></div>
    {day !== today && <button className="btn g s" onClick={() => setDay(today)}>← חזרה להיום</button>}
    <div className="row" style={{ margin: "10px 0" }}><button className="btn sp" onClick={() => setForm(blank())}>＋ משימה / אימון / תזכורת</button><button className="btn g" onClick={() => setTab("month")}>30 יום 📅</button></div>
    {dayEv.length ? dayEv.map(e => <Row key={e.id} e={e} />) : <p className="mut">אין כלום ליום הזה 🎉</p>}
  </>;

  const MonthV = <>
    <h1>30 הימים הקרובים</h1><p className="mut">🟢 קל · 🟡 רגיל · 🔴 עמוס (ניתן להגדיר ב־⚙)</p>
    {Array.from({ length: 30 }, (_, i) => addDays(today, i)).map(d => { const a = byDay[d] || [];
      return <div key={d} className="card row" onClick={() => { setDay(d); setTab("today"); }}>
        <span className={"dot " + load_(d)} style={{ width: 20, height: 20 }} /><b className="sp">{dayName(d)}</b><span className="mut">{a.length} פריטים · {a.filter(x => x.kind === "job").length} עבודות</span></div>; })}
  </>;

  const JobsV = <>
    <div className="row"><h1 className="sp">{jsub === "jobs" ? "עבודות" : "לקוחות"}</h1>
      <button className="btn g s" onClick={() => setJsub(jsub === "jobs" ? "clients" : "jobs")}>{jsub === "jobs" ? "לקוחות" : "עבודות"}</button>
      <button className="btn s" onClick={() => setJform({ title: "", client: "", phone: "", address: "", date: day, start: "09:00", end: "12:00" })}>＋ עבודה</button></div>
    {jsub === "jobs" ? jobs.map(j => <JobCard key={j.id} j={j} sts={sts} stMap={stMap} ev={ev} reload={load} />)
      : cl.map(c => <ClientCard key={c.id} c={c} jobs={jobs.filter(j => j.client_id === c.id)} stMap={stMap} reload={load} />)}
  </>;

  const TeamV = <Team load={load} />;

  const StatsV = (() => {
    const from = addDays(today, -(period - 1)); const nowIso = new Date().toISOString();
    const rel = ev.filter(e => dOf(e.start_at) >= from && e.start_at <= nowIso);
    const pct = (a: any[]) => (a.length ? Math.round((a.filter(x => x.done).length / a.length) * 100) : null);
    const rows = [["כללי", rel], ...["workout", "routine", "task", "job"].map(k => [({ workout: "אימונים", routine: "שגרות", task: "משימות", job: "עבודה (השלמת עבודות)" } as any)[k], rel.filter(e => e.kind === k)])] as any[];
    const inc = jobs.reduce((s, j) => s + sum(j.job_incomes), 0), exp = jobs.reduce((s, j) => s + sum(j.job_expenses), 0);
    return <>
      <h1>ביצועים</h1>
      <div className="row" style={{ marginBottom: 10 }}>{[[1, "יום"], [7, "שבוע"], [30, "חודש"]].map(([n, l]: any) => <button key={n} className={"btn sp " + (period === n ? "" : "g")} onClick={() => setPeriod(n)}>{l}</button>)}</div>
      {rows.map(([name, a]) => { const p = pct(a); return <div className="card" key={name}><div className="row"><b className="sp">{name}</b><b>{p === null ? "—" : p + "%"}</b></div>
        <div className="bar" style={{ margin: "8px 0 4px" }}><i style={{ width: (p || 0) + "%", background: (p || 0) >= 80 ? "var(--g)" : (p || 0) >= 50 ? "var(--y)" : "var(--r)" }} /></div>
        <div className="mut">{a.filter((x: any) => x.done).length} מתוך {a.length}{p !== null && p < 50 ? " · נקודת חולשה ⚠️" : ""}</div></div>; })}
      <h2>כספים (כל העבודות)</h2><div className="card row"><div className="sp">הכנסות<br /><b>{ils(inc)}</b></div><div className="sp">הוצאות<br /><b>{ils(exp)}</b></div><div className="sp">רווח נקי<br /><b style={{ color: inc - exp >= 0 ? "var(--g)" : "var(--r)" }}>{ils(inc - exp)}</b></div></div>
    </>;
  })();

  const SetV = <>
    <h1>הגדרות</h1>
    <div className="card"><b>התראות Push</b><p className="mut">באייפון: קודם "הוסף למסך הבית", אחר כך לפתוח מהאייקון.</p><button className="btn" onClick={enablePush}>הפעל התראות</button></div>
    <div className="card"><b>סנכרון ללוח השנה של אפל</b><p className="mut">מעתיק קישור מנוי (webcal). הדבק ב: הגדרות ← יומן ← חשבונות ← הוסף חשבון ← אחר ← הוסף יומן מנוי.</p>
      <button className="btn" onClick={async () => { const r = await api("/api/calendar/link"); try { await navigator.clipboard.writeText(r.url); alert("הקישור הועתק"); } catch { prompt("העתק את הקישור:", r.url); } }}>העתק קישור</button></div>
    {set && <div className="card"><b>זמנים ועומס</b>
      <label>סיכום "יום לפני" (שעה)</label><input type="time" defaultValue={set.evening_time} onBlur={e => patchSet({ evening_time: e.target.value })} />
      <label>תזכורת ציוד בבוקר</label><input type="time" defaultValue={set.morning_time} onBlur={e => patchSet({ morning_time: e.target.value })} />
      <label>חישוב עומס לפי</label><select defaultValue={rules.mode} onChange={e => patchSet({ workload_rules: { ...rules, mode: e.target.value } })}><option value="hours">שעות ביום</option><option value="count">כמות פריטים</option></select>
      <label>עד כמה יום נחשב קל (ירוק)</label><input type="number" defaultValue={rules.green_max} onBlur={e => patchSet({ workload_rules: { ...rules, green_max: +e.target.value } })} />
      <label>עד כמה יום נחשב רגיל (צהוב), מעבר לזה אדום</label><input type="number" defaultValue={rules.yellow_max} onBlur={e => patchSet({ workload_rules: { ...rules, yellow_max: +e.target.value } })} />
      <label>מצב תצוגה</label><select defaultValue={set.theme} onChange={e => patchSet({ theme: e.target.value })}><option value="auto">אוטומטי</option><option value="light">בהיר</option><option value="dark">כהה</option></select></div>}
    <button className="btn g" onClick={() => { localStorage.removeItem("tk"); location.reload(); }}>נעילה / יציאה</button>
  </>;

  const tabs = [["today", "📋", "היום"], ["month", "📅", "30 יום"], ["jobs", "🛠️", "עבודות"], ["team", "👥", "צוות"], ["stats", "📈", "ביצועים"], ["set", "⚙️", "הגדרות"]];
  return <div className="app">
    {tab === "today" && TodayV}{tab === "month" && MonthV}{tab === "jobs" && JobsV}{tab === "team" && TeamV}{tab === "stats" && StatsV}{tab === "set" && SetV}

    <div className="tabs">{tabs.map(([k, i, l]) => <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}><b>{i}</b>{l}</button>)}</div>

    {form && <div className="modal" onClick={() => setForm(null)}><div onClick={e => e.stopPropagation()}>
      <h2>{form.id ? "עריכה" : "פריט חדש"}</h2>
      <label>כותרת</label><input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />
      <label>סוג</label><select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{["task", "workout", "routine", "reminder"].map(k => <option key={k} value={k}>{KIND[k][1]}</option>)}</select>
      <label>תאריך</label><input type="date" value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} />
      <div className="row"><div className="sp"><label>התחלה</label><input type="time" value={form.start} onChange={e => setForm({ ...form, start: e.target.value })} /></div><div className="sp"><label>סיום</label><input type="time" value={form.end} onChange={e => setForm({ ...form, end: e.target.value })} /></div></div>
      <label>תזכורת (דקות לפני)</label><input type="number" value={form.rem ?? ""} onChange={e => setForm({ ...form, rem: e.target.value })} />
      <label>הערות</label><textarea rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} />
      {!form.id && <><label><input type="checkbox" style={{ width: "auto" }} checked={form.rec} onChange={e => setForm({ ...form, rec: e.target.checked })} /> 📌 קבוע (חוזר כל שבוע, מתמלא אוטומטית)</label>
        {form.rec && <div className="days">{["א", "ב", "ג", "ד", "ה", "ו", "ש"].map((n, i) => <button key={i} className={"btn s " + (form.dows.includes(i) ? "" : "g")}
          onClick={() => setForm({ ...form, dows: form.dows.includes(i) ? form.dows.filter((x: number) => x !== i) : [...form.dows, i] })}>{n}</button>)}</div>}</>}
      <div className="row" style={{ marginTop: 14 }}><button className="btn sp" onClick={() => saveEvent(form)}>שמור</button><button className="btn g" onClick={() => setForm(null)}>ביטול</button></div>
    </div></div>}

    {jform && <div className="modal" onClick={() => setJform(null)}><div onClick={e => e.stopPropagation()}>
      <h2>עבודה חדשה</h2>
      {[["title", "שם העבודה"], ["client", "שם לקוח"], ["phone", "טלפון"], ["address", "כתובת"]].map(([k, l]) => <div key={k}><label>{l}</label>
        <input list={k === "client" ? "cls" : undefined} value={jform[k]} onChange={e => { const v = e.target.value; const c = k === "client" ? cl.find(x => x.full_name === v) : null; setJform({ ...jform, [k]: v, ...(c ? { phone: c.phone || "", address: c.address || "" } : {}) }); }} /></div>)}
      <datalist id="cls">{cl.map(c => <option key={c.id} value={c.full_name} />)}</datalist>
      <label>תאריך</label><input type="date" value={jform.date} onChange={e => setJform({ ...jform, date: e.target.value })} />
      <div className="row"><div className="sp"><label>התחלה</label><input type="time" value={jform.start} onChange={e => setJform({ ...jform, start: e.target.value })} /></div><div className="sp"><label>סיום</label><input type="time" value={jform.end} onChange={e => setJform({ ...jform, end: e.target.value })} /></div></div>
      <div className="row" style={{ marginTop: 14 }}><button className="btn sp" onClick={() => saveJob(jform)}>שמור</button><button className="btn g" onClick={() => setJform(null)}>ביטול</button></div>
    </div></div>}

    {conf && <div className="modal"><div>
      <h2>⚡ התנגשות בלו"ז</h2>
      {conf.list.map((x: any) => <div className="card" key={x.id}><b>{KIND[x.kind]?.[0]} {x.title}</b><div className="mut">{dayName(dOf(x.start_at))} · {hm(x.start_at)}–{hm(x.end_at)}</div>
        <div className="row" style={{ marginTop: 8 }}><button className="btn s sp" onClick={() => resolve("postpone", x.id)}>דחה אותו</button><button className="btn d s sp" onClick={() => resolve("delete", x.id)}>מחק אותו</button><button className="btn g s sp" onClick={() => resolve("merge", x.id)}>שלב (במקביל)</button></div></div>)}
      <button className="btn g" style={{ width: "100%" }} onClick={cancelNew}>בטל את הפריט החדש</button>
    </div></div>}
  </div>;
}

function JobCard({ j, sts, stMap, ev, reload }: any) {
  const [open, setOpen] = useState(false); const [g, setG] = useState(""); const [f, setF] = useState({ t: "incomes", amount: "", note: "" });
  const st = stMap[j.status_id]; const c = j.clients; const first = ev.find((e: any) => e.job_id === j.id);
  const inc = sum(j.job_incomes), exp = sum(j.job_expenses);
  const patch = (p: any) => api(`/api/data/jobs?id=${j.id}`, "PATCH", p).then(reload);
  return <div className="card">
    <div className="row" onClick={() => setOpen(!open)}><div className="sp"><b>{j.title}</b><div className="mut">{c?.full_name || "ללא לקוח"}{first ? ` · ${dayName(dOf(first.start_at))} ${hm(first.start_at)}` : ""}</div></div>
      <span className="pill" style={{ background: st?.color }}>{st?.name}</span></div>
    {open && <div style={{ marginTop: 10 }}>
      <label>סטטוס</label><select value={j.status_id} onChange={e => patch({ status_id: e.target.value, status_changed_at: new Date().toISOString() })}>{sts.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      {c && <div className="row" style={{ margin: "10px 0", flexWrap: "wrap" }}>
        {c.phone && <><a className="btn s" href={`tel:${c.phone}`}>📞 חיוג</a><a className="btn s" href={wa(c.phone)}>💬 וואטסאפ</a></>}
        {(c.address || j.location) && <a className="btn s" href={`https://waze.com/ul?q=${encodeURIComponent(c.address || j.location)}&navigate=yes`}>🧭 ניווט</a>}</div>}
      <label>דגשים מיוחדים</label><textarea rows={2} defaultValue={j.highlights || ""} onBlur={e => patch({ highlights: e.target.value })} />
      <label>ציוד להביא</label>
      {(j.gear_items || []).map((x: any) => <div className="row" key={x.id} style={{ margin: "4px 0" }}>
        <input type="checkbox" style={{ width: 24, height: 24 }} checked={x.packed} onChange={e => api(`/api/data/gear_items?id=${x.id}`, "PATCH", { packed: e.target.checked }).then(reload)} />
        <span className="sp" style={{ textDecoration: x.packed ? "line-through" : "" }}>{x.name}</span><button className="btn g s" onClick={() => api(`/api/data/gear_items?id=${x.id}`, "DELETE").then(reload)}>✕</button></div>)}
      <div className="row"><input value={g} placeholder="הוסף פריט ציוד" onChange={e => setG(e.target.value)} /><button className="btn s" onClick={() => g && api("/api/data/gear_items", "POST", { job_id: j.id, name: g }).then(() => { setG(""); reload(); })}>＋</button></div>
      <h2>כספים</h2>
      <div className="row"><div className="sp">הכנסות <b>{ils(inc)}</b></div><div className="sp">הוצאות <b>{ils(exp)}</b></div><div className="sp">רווח <b style={{ color: inc - exp >= 0 ? "var(--g)" : "var(--r)" }}>{ils(inc - exp)}</b></div></div>
      {[["job_incomes", j.job_incomes, "note"], ["job_expenses", j.job_expenses, "category"]].map(([t, rows, nf]: any) => (rows || []).map((r: any) =>
        <div className="row mut" key={r.id}><span className="sp">{t === "job_incomes" ? "＋" : "－"} {ils(+r.amount)} {r[nf] || ""}</span><button className="btn g s" onClick={() => api(`/api/data/${t}?id=${r.id}`, "DELETE").then(reload)}>✕</button></div>))}
      <div className="row" style={{ marginTop: 6 }}><select style={{ width: 110 }} value={f.t} onChange={e => setF({ ...f, t: e.target.value })}><option value="incomes">הכנסה</option><option value="expenses">הוצאה</option></select>
        <input type="number" inputMode="decimal" placeholder="סכום" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /><input placeholder={f.t === "expenses" ? "סוג (דלק/חומרים/עובדים)" : "הערה"} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} />
        <button className="btn s" onClick={() => f.amount && api(`/api/data/job_${f.t}`, "POST", f.t === "incomes" ? { job_id: j.id, amount: +f.amount, note: f.note } : { job_id: j.id, amount: +f.amount, category: f.note }).then(() => { setF({ ...f, amount: "", note: "" }); reload(); })}>＋</button></div>
      <button className="btn d s" style={{ marginTop: 12 }} onClick={() => confirm("למחוק את העבודה?") && api(`/api/data/jobs?id=${j.id}`, "DELETE").then(reload)}>מחק עבודה</button>
    </div>}
  </div>;
}

function ClientCard({ c, jobs, stMap, reload }: any) {
  const [open, setOpen] = useState(false);
  const patch = (p: any) => api(`/api/data/clients?id=${c.id}`, "PATCH", p).then(reload);
  return <div className="card"><div className="row" onClick={() => setOpen(!open)}><b className="sp">{c.full_name}</b><span className="mut">{jobs.length} עבודות</span></div>
    {open && <div style={{ marginTop: 8 }}>
      <div className="row" style={{ flexWrap: "wrap" }}>{c.phone && <><a className="btn s" href={`tel:${c.phone}`}>📞 חיוג</a><a className="btn s" href={wa(c.phone)}>💬 וואטסאפ</a></>}
        {c.address && <a className="btn s" href={`https://waze.com/ul?q=${encodeURIComponent(c.address)}&navigate=yes`}>🧭 ניווט</a>}</div>
      <label>טלפון</label><input defaultValue={c.phone || ""} onBlur={e => patch({ phone: e.target.value })} />
      <label>כתובת</label><input defaultValue={c.address || ""} onBlur={e => patch({ address: e.target.value })} />
      <label>הערות</label><textarea rows={2} defaultValue={c.notes || ""} onBlur={e => patch({ notes: e.target.value })} />
      <h2>היסטוריית עבודות</h2>{jobs.map((j: any) => <div className="row" key={j.id}><span className="sp">{j.title}</span><span className="pill" style={{ background: stMap[j.status_id]?.color }}>{stMap[j.status_id]?.name}</span></div>)}
    </div>}</div>;
}

function Team({ load }: { load: () => void }) {
  const [sec, setSec] = useState("reminders"); const [msgs, setMsgs] = useState<Record<string, any[]>>({}); const [txt, setTxt] = useState(""); const [busy, setBusy] = useState(false);
  const cur = msgs[sec] || [];
  async function send(m = txt) {
    if (!m.trim() || busy) return; setTxt(""); setBusy(true);
    setMsgs(x => ({ ...x, [sec]: [...(x[sec] || []), { r: "u", t: m }] }));
    const r = await api("/api/secretaries/chat", "POST", { secretary: sec, message: m });
    setMsgs(x => ({ ...x, [sec]: [...(x[sec] || []), { r: "a", t: r.reply || r.error || "שגיאה" }] })); setBusy(false); load();
  }
  const quick: any = { operations: "תן לי סיכום תפעולי ושיפורים", logistics: "מה הציוד והדגשים של מחר?", reminders: "מה יש לי השבוע?", conflicts: "יש התנגשויות בשבוע הקרוב?", customization: "אילו שינויים אפשר לעשות בסטטוסים?" };
  return <>
    <h1>צוות המזכירות</h1>
    <div className="row" style={{ overflowX: "auto", paddingBottom: 6 }}>{SECS.map(([k, i, n]) => <button key={k} className={"btn s " + (sec === k ? "" : "g")} style={{ whiteSpace: "nowrap" }} onClick={() => setSec(k)}>{i} {n}</button>)}</div>
    <div style={{ minHeight: 200, margin: "10px 0" }}>{cur.length === 0 && <button className="btn g s" onClick={() => send(quick[sec])}>💡 {quick[sec]}</button>}
      {cur.map((m, i) => <div key={i} className={"msg " + m.r}>{m.t}</div>)}{busy && <div className="msg a">חושבת…</div>}</div>
    <div className="row"><input value={txt} placeholder="כתוב בחופשיות בעברית…" onChange={e => setTxt(e.target.value)} onKeyDown={e => e.key === "Enter" && send()} /><button className="btn" onClick={() => send()}>שלח</button></div>
  </>;
}
