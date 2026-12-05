import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = {
  "Access-Control-Allow-Origin": "https://karimkago01-ship-it.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json"
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const url = Deno.env.get("SUPABASE_URL")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
function decodeBase64Url(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
}

function validPublicKey(value: string) {
  try {
    const raw = decodeBase64Url(value);
    return raw.length === 65 && raw[0] === 4;
  } catch { return false; }
}

function validPrivateKey(value: string) {
  try { return decodeBase64Url(value).length === 32; }
  catch { return false; }
}

async function sendToSubscription(admin: ReturnType<typeof createClient>, sub: { id: string; endpoint: string; p256dh: string; auth_key: string }, payload: unknown) {
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth_key } },
      JSON.stringify(payload),
      { TTL: 60 * 60 * 12 }
    );
    await admin.from("push_subscriptions").update({ last_seen_at: new Date().toISOString() }).eq("id", sub.id);
    return { sent: 1, failed: 0 };
  } catch (error) {
    const status = Number((error as { statusCode?: number })?.statusCode || 0);
    if (status === 404 || status === 410) {
      await admin.from("push_subscriptions").delete().eq("id", sub.id);
    }
    return { sent: 0, failed: 1 };
  }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET" && req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "");
  if (!token) return reply({ error: "Unauthorized" }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: `Bearer ${token}` } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return reply({ error: "Unauthorized" }, 401);

  const admin = createClient(url, serviceKey);
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("user_id,workspace_id,full_name,role,active").eq("user_id", userData.user.id).maybeSingle();
  if (profileError || !profile?.active) return reply({ error: "Forbidden" }, 403);

  // VAPID material lives encrypted in Supabase Vault. This RPC is executable only by service_role.
  const { data: vapidRows, error: vapidError } = await admin.rpc("air_get_vapid_config");
  const vapid = Array.isArray(vapidRows) ? vapidRows[0] : null;
  const publicKey = String(vapid?.public_key || "");
  const privateKey = String(vapid?.private_key || "");
  const subject = String(vapid?.subject || "");
  if (vapidError || !validPublicKey(publicKey) || !validPrivateKey(privateKey) || !subject) {
    console.error("Air Logistic VAPID Vault configuration unavailable:", vapidError?.message || "Invalid stored key material");
    return reply({ error: "VAPID secrets missing or invalid" }, 503);
  }

  if (req.method === "GET") return reply({ publicKey });
  const body = await req.json().catch(() => ({}));
  try { webpush.setVapidDetails(subject, publicKey, privateKey); }
  catch (error) {
    console.error("Air Logistic VAPID setup failed:", error);
    return reply({ error: "Invalid VAPID configuration" }, 503);
  }

  // Login alerts are private to active system administrators and the protected owner.
  // The caller cannot choose recipients or message content.
  if (body.login_event === true) {
    const ownerId = "0e7fe9b5-bc54-403b-9884-ad1facf5efe0";
    const { data: admins, error: adminsError } = await admin.from("profiles")
      .select("user_id")
      .eq("workspace_id", profile.workspace_id)
      .eq("active", true)
      .or(`role.eq.admin,user_id.eq.${ownerId}`);
    if (adminsError) return reply({ error: "Could not load administrator recipients" }, 500);
    const recipientIds = [...new Set((admins || []).map(x => x.user_id).filter(Boolean))];
    if (!recipientIds.length) return reply({ login_event: true, notifications: 0, sent: 0, failed: 0, recipients: 0 });

    const eventId = crypto.randomUUID();
    const roleLabel: Record<string,string> = {
      admin: "مدير النظام", manager: "مدير", employee: "مدير التسليمات", courier: "مندوب"
    };
    const title = "تسجيل دخول جديد إلى Air Logistic";
    const message = `${String(profile.full_name || "مستخدم").slice(0,100)} (${roleLabel[profile.role] || "مستخدم"}) فتح التطبيق بنجاح.`;
    const rows = recipientIds.map(recipient_id => ({
      workspace_id: profile.workspace_id,
      recipient_id,
      title,
      body: message,
      link: "./",
      payload: { kind: "login_event", actor_id: userData.user.id, event_id: eventId }
    }));
    const saved = await admin.from("notifications").insert(rows).select("id,recipient_id");
    if (saved.error) return reply({ error: "Could not save administrator login alerts" }, 500);

    const { data: subscriptions, error: subscriptionsError } = await admin.from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth_key")
      .eq("workspace_id", profile.workspace_id)
      .in("user_id", recipientIds);
    if (subscriptionsError) return reply({ login_event: true, notifications: saved.data?.length || 0, sent: 0, failed: 0, push_error: "Could not load device subscriptions" }, 200);

    let sent = 0, failed = 0;
    for (const sub of subscriptions || []) {
      const result = await sendToSubscription(admin, sub, {
        title, body: message, url: "./", tag: "air-logistic-login-" + eventId
      });
      sent += result.sent;
      failed += result.failed;
    }
    return reply({ login_event: true, notifications: saved.data?.length || 0, sent, failed, devices: subscriptions?.length || 0, recipients: recipientIds.length });
  }

  // Device-scoped smoke test: the authenticated user can send only to their exact
  // subscription endpoint in their own workspace. No inbox or shipment rows are created.
  if (body.test_self === true) {
    const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
    if (!endpoint.startsWith("https://") || endpoint.length > 2048) {
      return reply({ error: "Invalid test endpoint" }, 400);
    }
    const { data: sub, error: subError } = await admin.from("push_subscriptions")
      .select("id,endpoint,p256dh,auth_key")
      .eq("workspace_id", profile.workspace_id)
      .eq("user_id", userData.user.id)
      .eq("endpoint", endpoint)
      .maybeSingle();
    if (subError) return reply({ error: "Could not load this device subscription" }, 500);
    if (!sub) return reply({ error: "This device is not registered" }, 404);
    const result = await sendToSubscription(admin, sub, {
      title: "اختبار إشعارات Air Logistic",
      body: "نجح اتصال الإشعارات بالخلفية على هذا الهاتف.",
      url: "./",
      tag: "air-logistic-device-test"
    });
    return reply({ test: true, ...result }, result.sent === 1 ? 200 : 502);
  }

  // Only the fixed chat-image event may generate a workspace-wide push.
  // The caller cannot supply arbitrary notification copy or recipient lists.
  if (body.broadcast_event === true) {
    if (body.event_kind !== "chat_image") {
      return reply({ error: "Unsupported broadcast event" }, 400);
    }

    const eventId = typeof body.event_id === "string" && /^[A-Za-z0-9._-]{1,80}$/.test(body.event_id)
      ? body.event_id : crypto.randomUUID();

    // Record each attempt in the existing append-only activity log.
    // The service-role client is used only after the caller's JWT and active profile were verified.
    const audit = await admin.from("activity_log").insert({
      workspace_id: profile.workspace_id,
      actor_id: userData.user.id,
      action: "push_broadcast",
      details: { kind: "chat_image", event_id: eventId }
    });
    if (audit.error) return reply({ error: "Could not record broadcast event" }, 500);

    // Database-backed limit: at most 3 chat-image push attempts per account per 60 seconds.
    // Fail closed if the rate-limit audit query cannot be verified.
    const windowStart = new Date(Date.now() - 60_000).toISOString();
    const { count: recentBroadcasts, error: rateError } = await admin.from("activity_log")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", profile.workspace_id)
      .eq("actor_id", userData.user.id)
      .eq("action", "push_broadcast")
      .gte("created_at", windowStart);
    if (rateError) return reply({ error: "Could not verify broadcast rate limit" }, 503);
    if ((recentBroadcasts || 0) > 3) return reply({ error: "Broadcast rate limit reached" }, 429);

    const { data: activeProfiles, error: activeError } = await admin.from("profiles")
      .select("user_id").eq("workspace_id", profile.workspace_id).eq("active", true);
    if (activeError) return reply({ error: "Could not load active workspace accounts" }, 500);
    const activeIds = (activeProfiles || []).map(x => x.user_id);
    const excludedUserId = body.exclude_user_id === userData.user.id ? userData.user.id : null;
    const recipientIds = excludedUserId ? activeIds.filter(id => id !== excludedUserId) : activeIds;
    if (!recipientIds.length) return reply({ broadcast: true, sent: 0, failed: 0, devices: 0, recipients: 0 });

    const { data: subscriptions, error: subscriptionsError } = await admin.from("push_subscriptions")
      .select("id,user_id,endpoint,p256dh,auth_key")
      .eq("workspace_id", profile.workspace_id).in("user_id", recipientIds);
    if (subscriptionsError) return reply({ error: "Could not load device subscriptions" }, 500);

    const message = `${String(profile.full_name || "عضو الفريق").slice(0, 80)} أرسل صورة في محادثة الفريق.`;
    let sent = 0, failed = 0;
    for (const sub of subscriptions || []) {
      const result = await sendToSubscription(admin, sub, {
        title: "تحديث جديد في Air Logistic",
        body: message,
        url: "./",
        tag: "air-logistic-event-" + eventId
      });
      sent += result.sent;
      failed += result.failed;
    }
    return reply({ broadcast: true, sent, failed, devices: subscriptions?.length || 0, recipients: recipientIds.length });
  }

  // Preserve the inbox-announcement path. Managers/admins may send the rows they
  // created to their entire workspace; ordinary employees remain restricted to their own rows.
  const ids = Array.isArray(body.notification_ids)
    ? body.notification_ids.filter((x: unknown) => typeof x === "string").slice(0, 100)
    : [];
  if (!ids.length) return reply({ sent: 0, failed: 0, notifications: 0, message: "No notification IDs" });

  let rowsQuery = admin.from("notifications")
    .select("id,workspace_id,recipient_id,title,body,link")
    .eq("workspace_id", profile.workspace_id).in("id", ids);
  if (!["admin", "manager"].includes(profile.role)) rowsQuery = rowsQuery.eq("recipient_id", userData.user.id);

  const { data: rows, error: rowsError } = await rowsQuery;
  if (rowsError) return reply({ error: "Could not load notifications" }, 500);

  let sent = 0, failed = 0;
  for (const row of rows || []) {
    const { data: subscriptions, error: subError } = await admin.from("push_subscriptions")
      .select("id,endpoint,p256dh,auth_key")
      .eq("workspace_id", row.workspace_id).eq("user_id", row.recipient_id);
    if (subError) { failed++; continue; }
    for (const sub of subscriptions || []) {
      const result = await sendToSubscription(admin, sub, {
        title: row.title || "Air Logistic", body: row.body || "", url: row.link || "./", tag: "air-logistic-" + row.id
      });
      sent += result.sent;
      failed += result.failed;
    }
  }
  return reply({ sent, failed, notifications: rows?.length || 0 });
});