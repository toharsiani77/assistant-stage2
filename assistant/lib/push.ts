import webpush from "web-push";
import { db } from "./db";
let vapidSet = false;
export async function sendPush(title: string, body: string, url = "/") {
  if (!vapidSet) { webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!); vapidSet = true; }
  const { data: subs } = await db.from("push_subscriptions").select("*");
  const payload = JSON.stringify({ title, body, url });
  await Promise.all((subs || []).map(async s => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload); }
    catch (e: any) { if ([404, 410].includes(e.statusCode)) await db.from("push_subscriptions").delete().eq("id", s.id); }
  }));
}
