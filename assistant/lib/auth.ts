import crypto from "crypto";
const sign = (v: string) => crypto.createHmac("sha256", process.env.SESSION_SECRET!).update(v).digest("hex");
export const hashPin = (pin: string) => crypto.createHash("sha256").update(pin).digest("hex");
export function makeToken() { const exp = Date.now() + 30 * 864e5; return `${exp}.${sign(String(exp))}`; }
export function verifyToken(t?: string | null) {
  if (!t) return false;
  const [exp, sig] = t.split(".");
  if (!exp || !sig || +exp < Date.now()) return false;
  const good = sign(exp);
  return sig.length === good.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good));
}
export const isAuthed = (req: Request) => verifyToken(req.headers.get("x-app-token"));
export const isCron = (req: Request) => req.headers.get("authorization") === `Bearer ${process.env.CRON_SECRET}`;
