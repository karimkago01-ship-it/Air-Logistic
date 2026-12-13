import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const read = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8');
const auth = read('../auth.js');
const dispatch = read('../dispatch.js');
const html = read('../index.html');
const sw = read('../sw.js');
const diagnostics = read('../diagnostics.js');
const diagnosticsMigration = read('../supabase/migrations/20261110051139_owner_only_app_diagnostics.sql');
const deliveryManagerScope = read('../supabase/pending-migrations/20261213090000_delivery_manager_role_scope.sql');
const auditMigration = read('../supabase/migrations/20261109051126_central_append_only_air_logistic_activity_audit.sql');
const pushFunction = read('../supabase/functions/air-logistic-push/index.ts');

new vm.Script(auth, { filename: 'auth.js' });
new vm.Script(dispatch, { filename: 'dispatch.js' });
new vm.Script(sw, { filename: 'sw.js' });
new vm.Script(diagnostics, { filename: 'diagnostics.js' });

const inlineScripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim());

assert.ok(inlineScripts.length > 0, 'index.html must contain application scripts');
inlineScripts.forEach((source, index) => {
  new vm.Script(source, { filename: 'index.html:inline-script-' + (index + 1) });
});

assert.ok(diagnostics.includes('air_diagnostics') === false, 'diagnostics must use the dedicated private table');
assert.match(diagnostics, /const\s+OWNER_ID\s*=\s*'0e7fe9b5-bc54-403b-9884-ad1facf5efe0'\s*;/, 'diagnostics capture must be restricted to the owner account');
assert.ok(diagnostics.includes("from('app_diagnostics')"), 'runtime diagnostics must be stored in the private diagnostics table');
assert.ok(diagnosticsMigration.includes('enable row level security'), 'diagnostics table must enforce RLS');
assert.ok(diagnosticsMigration.includes('app_diagnostics_owner_read') && diagnosticsMigration.includes('app_diagnostics_owner_insert'), 'diagnostics access must be owner-only');
assert.ok(diagnosticsMigration.includes('revoke all on public.app_diagnostics from anon, authenticated'), 'diagnostics table must not expose anonymous or broad client permissions');
assert.ok(auth.includes('let activeAuthUser = null;'), 'auth state must be declared inside the strict-mode auth scope');
assert.ok(auth.includes("activateSession(session,{loginEvent:event === 'SIGNED_IN'})"), 'login alerts must run only for real successful sign-in events');
assert.ok(auth.includes("body:{login_event:true}"), 'successful sign-ins must call the protected login-alert function');
assert.ok(pushFunction.includes('if (body.login_event === true)'), 'push function must support login alerts');
assert.ok(pushFunction.includes('.eq("active", true)') && pushFunction.includes('.or(`role.eq.admin,user_id.eq.${ownerId}`)'), 'login alerts must target active system administrators and the protected owner only');
assert.ok(pushFunction.includes('payload: { kind: "login_event"'), 'login alerts must be stored in the private notification inbox');
assert.ok(auth.includes('air_logistic_recovery_v1'), 'local recovery archive must remain enabled');
assert.ok(!auth.includes("removeItem('air_logistic_full_v1')"), 'local recovery snapshot must never be silently removed');
assert.ok(auth.includes('resolveAirCourierUserId'), 'authenticated courier resolver must exist');
assert.ok(auth.includes("const courierPages = new Set(['home','portalDispatch','portalMore','courierPortal','chat','notifications'])"), 'courier accounts must be restricted to their dedicated pages within the five-portal navigation');
assert.equal((html.match(/class="air-main-portal/g)||[]).length,5,'main navigation must contain exactly five top-level portals');
for (const page of ['home','portalShipments','portalDispatch','portalFinance','portalMore']) assert.ok(html.includes('id="'+page+'"'), 'required five-portal destination must exist: '+page);
assert.ok(html.includes("{page:'portalMore',icon:'☰',label:'المزيد'}"), 'mobile navigation must expose the fifth More destination');
assert.ok(html.includes('data-subpage="scanner"'), 'scanner tools must remain accessible within the consolidated portals');
assert.ok(html.includes('data-subpage="customers"') && html.includes('data-subpage="notifications"'), 'directory and service tools must remain accessible within More');
assert.ok(auth.includes("#airMobileBottomNav button[data-mobile-page]"), 'courier restrictions must also cover mobile navigation');
assert.ok(dispatch.includes('airDispatchPanel'), 'courier bulk dispatch portal must exist inside the Transfers section');
assert.ok(dispatch.includes('window.resolveAirCourierUserId(target)'), 'dispatch must resolve the authenticated courier account before assignment');
assert.ok(dispatch.includes('dispatchBatchId=batchId'), 'bulk dispatch must persist a batch reference on each issued shipment');
assert.ok(dispatch.includes('type:\'صرف شحنة للمندوب\''), 'bulk dispatch must create an auditable transfer ledger row');
assert.ok(dispatch.includes('refusalPaymentStatus'), 'refusal workflow must persist payment status');
assert.ok(dispatch.includes('refusalPaidAmount'), 'refusal workflow must persist the amount paid');
assert.ok(dispatch.includes('function') && dispatch.includes('ملاحظة التأجيل / الرفض'), 'home page must show an explicit postponement/refusal note');
assert.ok(dispatch.includes('courier_user_id||\'\')===String(profile.user_id)'), 'courier manifest must scope shipments to the signed-in courier ID');
assert.ok(dispatch.includes('const x=old?{...old,...values}:values'), 'shipment edit must preserve assignment and outcome metadata');
assert.ok(dispatch.includes('window.renderTransfers=function()'), 'Transfers page must show dispatch rows in its activity ledger');
assert.ok(dispatch.includes("document.getElementById('dispatchCourier')?.addEventListener('change'"), 'dispatch courier picker must refresh its metrics on selection');
assert.ok(dispatch.includes("status.includes('لم يتم الرد')"), 'no-answer workflow states must display their recorded reason');
assert.ok(auth.includes("String(item.courier_user_id || '')"), 'courier cloud sync must be scoped by authenticated user ID');
assert.ok(auth.includes(".update({data:row.data,updated_by:profile.user_id})"), 'courier sync must update assigned rows without attempting an unauthorized insert');
assert.ok(auth.includes(".eq('collection','shipments')"), 'courier sync updates must be restricted to shipment records');
assert.ok(auth.includes("result.data.length !== 1"), 'courier sync must detect when RLS prevents the assigned shipment update');
assert.ok(auth.includes('const hasUnread = unread > 0;'), 'notification inbox must restore unread state from the server when the app opens');
assert.ok(auth.includes("navButton.insertAdjacentHTML('beforeend','<span class=\"air-unread-dot\">جديد</span>')"), 'unread notifications must display the navigation badge without requiring a push event');
assert.ok(auth.includes('else if (!hasUnread) dot?.remove();'), 'the unread navigation badge must clear after all notifications are read');

assert.ok(html.includes("shipForm').onsubmit=async"), 'shipment save must resolve courier account before saving');
assert.ok(html.includes('async function commitImport()'), 'bulk import must resolve courier accounts before saving');
assert.ok(html.includes("transferForm').onsubmit=async"), 'shipment transfer must resolve courier account before saving');
assert.ok(html.includes('s.courier_user_id=courierUserId'), 'shipment transfer must persist courier user ID');
assert.ok(auth.includes('window.renderAirActivityLog'), 'central activity log viewer must exist');
assert.ok(auth.includes("activityNav.style.display = ['admin','manager'].includes(profile.role)"), 'activity log navigation must be restricted to managers');
assert.ok(html.includes('id="activityLog"'), 'central activity log page must be visible in the application');
assert.ok(auditMigration.includes('create trigger air_logistic_record_audit'), 'database audit trigger migration must exist');
assert.ok(auditMigration.includes('revoke insert, update, delete on public.activity_log'), 'client accounts must not edit or forge central audit rows');

assert.ok(html.includes('startWaybillCamera'), 'live camera capture for waybill OCR must exist');
assert.ok(html.includes('captureWaybillFromCamera'), 'captured camera frames must be sent to OCR');
assert.ok(html.includes('readWaybillImage(blob)'), 'camera images must use the shared Arabic/English OCR pipeline');
assert.ok(html.includes('tessdata_fast'), 'waybill OCR must use compact fast language models');
assert.ok(html.includes('waybillOCRWorkerPromise'), 'waybill OCR worker must be reused across scans');
assert.ok(html.includes("cacheMethod:'write'"), 'OCR language data must be cached for subsequent scans');
assert.ok(html.includes('toggleCameraTorch'), 'camera flashlight toggle must be available');
assert.ok(html.includes('ocrTorchButton'), 'waybill camera must expose a flashlight control');
assert.ok(html.includes('scannerTorchButton'), 'barcode scanner camera must expose a flashlight control');
assert.ok(html.includes('getCapabilities'), 'flashlight control must detect device torch support');
assert.ok(html.includes("tessedit_pageseg_mode:'6'"), 'OCR must use a block-oriented page mode for faster waybill recognition');
assert.ok(html.includes('maxSide=2000,scale=Math.min(1'), 'OCR image preparation must avoid unnecessary upscaling');
assert.ok(html.includes("'image/jpeg',0.9"), 'OCR image preparation must use compressed JPEG to reduce processing time');

assert.ok(html.includes('capture="environment"'), 'waybill image input must request the rear camera on mobile');
assert.ok(html.includes('air-logo-transition-styles'), 'segmented brand logo transition styles must exist');
assert.ok(html.includes('air-logo-page-transition'), 'page navigation must show the segmented brand logo loader');
assert.ok(html.includes("#nav button[data-page],#airMobileBottomNav button[data-mobile-page]"), 'loader must cover desktop and mobile page navigation');
assert.ok(/serviceWorker|service-worker/i.test(html), 'PWA service worker registration must remain present');
assert.ok(/CACHE_NAME|cacheName/i.test(sw), 'service worker must define a cache version');
assert.ok(sw.includes('"./dispatch.js"'), 'service worker app shell must cache the dispatch module');
assert.match(sw, /const\s+CACHE_NAME\s*=\s*["']air-logistic-pwa-v\d+["']/, 'PWA cache name must be versioned so installed clients refresh the app shell');

const financialSummaryFunction = read('../supabase/functions/air-owner-financial-summary/index.ts');
assert.ok(financialSummaryFunction.includes('pendingShippingFees') && financialSummaryFunction.includes('exceptionShippingFees') && financialSummaryFunction.includes('deliveredShippingFees'), 'financial summary must separate pending, exception and delivered shipment fees');
assert.ok(financialSummaryFunction.includes('const completedServiceFees = deliveredShippingFees + returnFees'), 'undelivered shipment fees must not inflate the completed-service fee indicator');
assert.ok(financialSummaryFunction.includes('refusalAmountsPaid') && financialSummaryFunction.includes('refusalPaymentStatus || "") === "تم الدفع"'), 'paid refusal amounts must be shown separately and only when explicitly marked paid');

assert.ok(financialSummaryFunction.includes("const FINANCIAL_PAGE_SIZE = 1000") && financialSummaryFunction.includes("const FINANCIAL_MAX_RECORDS = 50000"), "financial summary must use bounded pages and a documented safety cap");
assert.ok(html.indexOf("let scannerStream=null, scannerTimer=null") < html.indexOf("document.querySelectorAll('#nav button').forEach"), 'scanner timer must initialize before navigation handlers can call stopMobileScanner');
assert.ok(sw.includes('const CACHE_NAME = "air-logistic-pwa-v47"'), 'service worker cache must refresh installed clients after the scanner fix');
assert.ok(financialSummaryFunction.includes('.order("created_at", { ascending: true })') && financialSummaryFunction.includes('.order("id", { ascending: true })') && financialSummaryFunction.includes(".range(from, to)"), "financial pages must use deterministic ordering and inclusive range pagination");
assert.ok(financialSummaryFunction.includes(".range(FINANCIAL_MAX_RECORDS, FINANCIAL_MAX_RECORDS)") && financialSummaryFunction.includes("FINANCIAL_RECORD_LIMIT_REACHED"), "financial summary must reject an over-cap dataset instead of returning partial totals");
assert.ok(!financialSummaryFunction.includes(".limit(20000)") && financialSummaryFunction.includes("recordsRead: rows.length") && financialSummaryFunction.includes("complete: true"), "financial coverage must no longer silently stop at 20,000 rows and must disclose completeness");
assert.ok(financialSummaryFunction.includes("parsed.hostname.endsWith(\".abo-rizq-owner-console.pages.dev\")") && financialSummaryFunction.includes("if (!isAllowedOrigin(origin))"), "the owner-only financial endpoint must allow HTTPS Cloudflare preview origins for validated preview builds");

assert.ok(deliveryManagerScope.includes("collection in ('shipments','customers','drivers','transfers')"), 'delivery managers must be scoped to approved operational collections');
assert.ok(deliveryManagerScope.includes("(select private.my_role()) = 'courier'"), 'courier-specific row scope must remain intact');
assert.ok(deliveryManagerScope.includes('Delete remains restricted to admin/manager'), 'delivery managers must not gain delete access');
assert.ok(auth.includes('employeeCollections'), 'delivery-manager sync must exclude finance and policy collections');
assert.ok(auth.includes("profile.role === 'employee' && !employeeCollections.has(collection)"), 'delivery-manager cloud sync must enforce the operational allowlist');
const realtimeStart = auth.indexOf('function subscribeRealtime()');
const realtimeEnd = auth.indexOf('Private identity-document center', realtimeStart);
const realtimeSource = auth.slice(realtimeStart, realtimeEnd);
assert.ok(realtimeSource.includes("profile.role === 'employee' && !employeeCollections.has(row.collection)"), 'realtime updates must not hydrate non-operational data for delivery managers');
assert.ok(realtimeSource.includes("String((row.data || {}).courier_user_id || '') !== String(profile.user_id)"), 'realtime shipment updates must be assigned to the active courier');

assert.ok(auth.includes("const financeAllowed = ['admin','manager'].includes(profile.role)"), 'finance navigation must be hidden from delivery managers');
assert.ok(dispatch.includes("['admin','manager','employee'].includes(profile.role)"), 'delivery managers must be allowed to assign shipments');
assert.ok(html.includes("['portalFinance','finance','financeLedger','settlements'].includes(page)"), 'direct finance navigation must be blocked for delivery managers');

assert.ok(auth.includes('CACHE_KEY_PREFIX') && auth.includes('DELETE_QUEUE_KEY_PREFIX'), 'local caches and pending delete queues must be partitioned by account and role');
assert.ok(auth.includes('function activateLocalScope(profile)'), 'account-scoped local state must be loaded only after profile verification');
assert.ok(auth.includes("LEGACY_SNAPSHOT_KEY = 'air_logistic_full_v1'"), 'the former shared owner snapshot must remain available for verified owner migration only');
assert.ok(auth.includes("if (isOwnerAccount(profile) && profile.role === 'admin')"), 'only the verified owner may read the legacy shared snapshot');
assert.ok(!auth.includes("localStorage.setItem('air_logistic_full_v1'"), 'no account may write to the former shared cache key');
assert.ok(auth.includes('if (!activeDeleteQueueKey) return;'), 'pending deletion queues must never be persisted without an authenticated account scope');
assert.ok(auth.includes('clearRuntimeAccountData()'), 'sign-out and account changes must clear the in-memory dataset');
assert.ok(auth.includes('activeProfileScope !== profileScope'), 'account and role switches must reinitialize the active data scope');
assert.ok(html.includes("function loadDB(){return{shipments:[]"), 'the application must not hydrate the legacy shared cache before authentication');
assert.ok(html.includes("window.currentProfile?.role==='employee'&&['portalFinance','finance','financeLedger','settlements'].includes(page)"), 'capture-phase navigation guard must block every employee finance route');
assert.ok(html.includes("function save(){if(typeof window.airLogisticSave==='function')return window.airLogisticSave();render()}"), 'all application saves must delegate to the account-scoped persistence path');

const courierResolverStart = auth.indexOf('window.resolveAirCourierUserId');
const courierResolverEnd = auth.indexOf('async function renderAirOwnerGraceRequests', courierResolverStart);
const courierResolver = auth.slice(courierResolverStart, courierResolverEnd);
assert.ok(courierResolver.includes("client.rpc('air_resolve_delivery_courier'") && !courierResolver.includes("client.from('profiles')"), 'delivery managers must resolve courier IDs through a narrow RPC, not broad profile reads');
assert.ok(deliveryManagerScope.includes('create or replace function public.air_resolve_delivery_courier'), 'staged permission migration must include the courier-resolution RPC');
assert.ok(deliveryManagerScope.includes('security definer') && deliveryManagerScope.includes("actor.role in ('admin','manager','employee')"), 'courier-resolution RPC must enforce authenticated active operational roles');
assert.ok(deliveryManagerScope.includes('revoke all on function public.air_resolve_delivery_courier(text) from public, anon'), 'courier-resolution RPC must not be executable by anonymous users');

console.log('Air Logistic validation passed.');
console.log('Validated auth.js, sw.js, and ' + inlineScripts.length + ' inline application scripts.');


// Server-side push broadcast safety invariants.
assert.ok(pushFunction.includes('body.event_kind !== "chat_image"'), 'workspace-wide pushes must accept only the fixed chat-image event');
assert.ok(pushFunction.includes('.from("activity_log")') && pushFunction.includes('action: "push_broadcast"'), 'broadcast attempts must be audited');
assert.ok(pushFunction.includes('.gte("created_at", windowStart)') && pushFunction.includes('(recentBroadcasts || 0) > 3'), 'broadcasts must use a database-backed per-user rate limit');
assert.ok(!pushFunction.includes('body.actions'), 'callers must not inject arbitrary workspace-wide push copy');
assert.ok(pushFunction.includes('body.exclude_user_id === userData.user.id'), 'the sender exclusion must be retained for chat-image pushes');
assert.ok(auth.includes("event_kind:'chat_image'") && !auth.includes("actions:[String(p.full_name"), 'the client must emit the fixed chat-image event without arbitrary push text');
assert.ok(html.includes('متاح لمالك النظام فقط، وسيصل إلى جميع الحسابات النشطة في الفرع.'), 'announcement UI must match the owner-only permission check');
