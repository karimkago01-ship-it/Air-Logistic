import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const AIR_URL = Deno.env.get("SUPABASE_URL") ?? "";
const AIR_SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const OWNER_URL = "https://pfvlspauxehshkrzidoc.supabase.co";
const OWNER_PUBLISHABLE_KEY = "sb_publishable_-WoB_agEAKTo3YmX9RfjOw_9cKN_fr7";
const OWNER_CONSOLE_USER_ID = "dab35ee3-372a-40ac-8d2b-a895ade6986d";
const AIR_OWNER_USER_ID = "0e7fe9b5-bc54-403b-9884-ad1facf5efe0";
const SETTING_KEY = "air_logistic_financial_integration";
const PRODUCTION_OWNER_ORIGIN = "https://abo-rizq-owner-console.pages.dev";
const ALLOWED_ORIGINS = new Set([
  PRODUCTION_OWNER_ORIGIN,
  "https://aborizqcreative-hash.github.io"
]);
const isAllowedOrigin = (origin: string | null) => {
  if (!origin) return true;
  // Installed PWAs and sandboxed contexts can use the opaque Origin value "null".
  // This handles CORS only; the request still requires the verified HQ owner JWT,
  // active AAL2 session, and explicit Air Logistic read-only approval below.
  if (origin === "null") return true;
  try {
    const parsed = new URL(origin);
    return parsed.protocol === "https:" && (
      ALLOWED_ORIGINS.has(origin) ||
      parsed.hostname.endsWith(".abo-rizq-owner-console.pages.dev")
    );
  } catch {
    return false;
  }
};

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? (origin || PRODUCTION_OWNER_ORIGIN) : PRODUCTION_OWNER_ORIGIN,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store"
});
const reply = (data: unknown, status = 200, origin: string | null = null) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...cors(origin), "Content-Type": "application/json; charset=utf-8" }
  });

const numberOf = (value: unknown) => {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const n = Number(String(value ?? "").replace(/[,،\s]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const dateKey = (row: Record<string, unknown>) => {
  const d = row.date || row.at || row.created_at;
  if (!d) return "";
  const date = new Date(String(d));
  return Number.isNaN(date.getTime()) ? String(d).slice(0, 10) : date.toISOString().slice(0, 10);
};
const monthStart = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
};
function summarize(rows: Array<{ collection: string; data: Record<string, unknown>; created_at?: string }>, since?: string) {
  const inPeriod = (r: { data: Record<string, unknown>; created_at?: string }) => {
    if (!since) return true;
    const key = dateKey({ ...r.data, created_at: r.data.created_at || r.created_at });
    return key >= since && key <= new Date().toISOString().slice(0, 10);
  };
  const group = (name: string) => rows.filter(r => r.collection === name && inPeriod(r)).map(r => r.data || {});
  const shipments = group("shipments");
  const expenses = group("expenses");
  const remits = group("remits");
  const ledger = group("ledger");
  const settlements = group("settlements");
  const isDelivered = (s: Record<string, unknown>) =>
    /تم التسليم|تم الاستلام بالكامل|تم التسليم بالكامل/.test(String(s.status || ""));
  const isException = (s: Record<string, unknown>) =>
    /رفض|مرتجع|مرفوض|فشل|تعذر|إلغاء|الغاء|ملغي|ملغاة/.test(String(s.status || ""));
  const feeTotal = (items: Record<string, unknown>[]) =>
    items.reduce((n, s) => n + numberOf(s.fee), 0);
  const deliveredShipments = shipments.filter(isDelivered);
  const exceptionShipments = shipments.filter(s => !isDelivered(s) && isException(s));
  const pendingShipments = shipments.filter(s => !isDelivered(s) && !isException(s));
  const shippingFees = feeTotal(shipments);
  const deliveredShippingFees = feeTotal(deliveredShipments);
  const exceptionShippingFees = feeTotal(exceptionShipments);
  const pendingShippingFees = feeTotal(pendingShipments);
  const codExpected = shipments.reduce((n, s) => n + numberOf(s.cod), 0);
  const codCollected = shipments.reduce((n, s) => n + numberOf(s.collected), 0);
  const expensesTotal = expenses.reduce((n, e) => n + numberOf(e.amount), 0);
  const remitted = remits.reduce((n, r) => n + numberOf(r.amount), 0);
  const returnFees = shipments.reduce((n, s) => n + numberOf(s.returnFee), 0);
  const paidRefusalShipments = shipments.filter(s =>
    isException(s) && String(s.refusalPaymentStatus || "") === "تم الدفع" && numberOf(s.refusalPaidAmount) > 0
  );
  const refusalAmountsPaid = paidRefusalShipments.reduce((n, s) => n + numberOf(s.refusalPaidAmount), 0);
  // Refusal payments are displayed separately until their accounting treatment
  // is confirmed; they are not silently classified as company revenue.
  // Pending/exception shipment fees stay out of this provisional service-fee indicator.
  const completedServiceFees = deliveredShippingFees + returnFees;
  const operatingResult = completedServiceFees - expensesTotal;
  return {
    shipments: shipments.length,
    delivered: deliveredShipments.length,
    pendingShipments: pendingShipments.length,
    exceptionShipments: exceptionShipments.length,
    shippingFees,
    deliveredShippingFees,
    pendingShippingFees,
    exceptionShippingFees,
    codExpected,
    codCollected,
    codOutstanding: Math.max(0, codExpected - codCollected),
    expensesTotal,
    expenseRecords: expenses.length,
    remitted,
    remitRecords: remits.length,
    returnFees,
    refusalAmountsPaid,
    refusalPaymentRecords: paidRefusalShipments.length,
    completedServiceFees,
    ledgerRecords: ledger.length,
    settlementRecords: settlements.length,
    operatingSurplusBeforeUnrecordedCosts: operatingResult,
    provisionalOperatingResult: operatingResult
  };
}

const FINANCIAL_PAGE_SIZE = 1000;
const FINANCIAL_MAX_RECORDS = 50000;
const FINANCIAL_COLLECTIONS = ["shipments", "expenses", "remits", "ledger", "settlements"];

async function readFinancialRecords(admin: ReturnType<typeof createClient>, workspaceId: string) {
  const rows: Array<{ id: string; collection: string; data: Record<string, unknown>; created_at: string }> = [];

  for (let from = 0; from < FINANCIAL_MAX_RECORDS; from += FINANCIAL_PAGE_SIZE) {
    const to = Math.min(from + FINANCIAL_PAGE_SIZE, FINANCIAL_MAX_RECORDS) - 1;
    const expectedPageLength = to - from + 1;
    const { data, error } = await admin
      .from("app_records")
      .select("id,collection,data,created_at")
      .eq("workspace_id", workspaceId)
      .in("collection", FINANCIAL_COLLECTIONS)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to);

    if (error) return { rows: [], error, tooMany: false };
    const page = data || [];
    rows.push(...page);
    if (page.length < expectedPageLength) {
      return { rows, error: null, tooMany: false };
    }
  }

  // A one-row look-ahead prevents silently presenting a capped dataset as complete.
  const { data: lookAhead, error: lookAheadError } = await admin
    .from("app_records")
    .select("id")
    .eq("workspace_id", workspaceId)
    .in("collection", FINANCIAL_COLLECTIONS)
    .order("created_at", { ascending: true })
    .order("id", { ascending: true })
    .range(FINANCIAL_MAX_RECORDS, FINANCIAL_MAX_RECORDS);

  if (lookAheadError) return { rows: [], error: lookAheadError, tooMany: false };
  if ((lookAhead || []).length > 0) return { rows: [], error: null, tooMany: true };
  return { rows, error: null, tooMany: false };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405, origin);
  if (!isAllowedOrigin(origin)) return reply({ error: "Origin not allowed" }, 403, origin);
  if (!AIR_URL || !AIR_SERVICE_KEY) return reply({ error: "Air service unavailable" }, 500, origin);

  const authorization = req.headers.get("authorization") || "";
  const ownerJwt = authorization.startsWith("Bearer ") ? authorization.slice(7).trim() : "";
  if (!ownerJwt) return reply({ error: "Owner authentication required" }, 401, origin);

  const ownerClient = createClient(OWNER_URL, OWNER_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: userData, error: userError } = await ownerClient.auth.getUser(ownerJwt);
  const user = userData?.user;
  if (userError || !user || user.id !== OWNER_CONSOLE_USER_ID) return reply({ error: "Owner identity rejected" }, 403, origin);
  const { data: sessionGate, error: sessionGateError } =
    await ownerClient.rpc("ar_verify_owner_operational_session");
  if (sessionGateError || sessionGate?.authorized !== true) {
    return reply({
      error: "Owner AAL2 session verification failed",
      code: "OWNER_SESSION_GATE_FAILED",
      checks: sessionGate || null
    }, 403, origin);
  }
  const { data: ownerSnapshot, error: snapshotError } = await ownerClient.rpc("ar_owner_console_snapshot");
  if (snapshotError ||
      ownerSnapshot?.owner?.authenticated !== true ||
      ownerSnapshot?.owner?.identity_verified !== true ||
      ownerSnapshot?.owner?.user_id !== OWNER_CONSOLE_USER_ID) {
    return reply({ error: "Owner authorization failed" }, 403, origin);
  }

  if (sessionGate?.air_logistic_approved !== true) {
    return reply({ error: "Owner has not enabled this integration", code: "OWNER_APPROVAL_REQUIRED" }, 403, origin);
  }

  const admin = createClient(AIR_URL, AIR_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: airOwner, error: profileError } = await admin
    .from("profiles")
    .select("workspace_id,role,active")
    .eq("user_id", AIR_OWNER_USER_ID)
    .maybeSingle();
  if (profileError || !airOwner || airOwner.role !== "admin" || airOwner.active !== true) {
    return reply({ error: "Air Logistic owner account is not active" }, 403, origin);
  }
  const recordsResult = await readFinancialRecords(admin, airOwner.workspace_id);
  if (recordsResult.error) {
    console.error("air financial record pagination failed", { code: "FINANCIAL_RECORD_READ_FAILED" });
    return reply({ error: "Could not read the complete financial dataset", code: "FINANCIAL_RECORD_READ_FAILED" }, 502, origin);
  }
  if (recordsResult.tooMany) {
    return reply({
      error: "The financial dataset exceeds the safe aggregation limit. No partial totals were returned.",
      code: "FINANCIAL_RECORD_LIMIT_REACHED",
      maximum_records: FINANCIAL_MAX_RECORDS
    }, 503, origin);
  }

  const records = recordsResult.rows;
  const rows = records.map((r: any) => ({
    collection: String(r.collection || ""),
    data: r.data && typeof r.data === "object" && !Array.isArray(r.data) ? r.data : {},
    created_at: r.created_at
  }));
  return reply({
    ok: true,
    source: "Air Logistic",
    currency: "EGP",
    generatedAt: new Date().toISOString(),
    lifetime: summarize(rows),
    currentMonth: summarize(rows, monthStart()),
    coverage: {
      complete: true,
      recordsRead: rows.length,
      maximumRecords: FINANCIAL_MAX_RECORDS,
      shipmentRecords: rows.filter(r => r.collection === "shipments").length,
      expenseRecords: rows.filter(r => r.collection === "expenses").length,
      ledgerRecords: rows.filter(r => r.collection === "ledger").length,
      remitRecords: rows.filter(r => r.collection === "remits").length,
      settlementRecords: rows.filter(r => r.collection === "settlements").length
    },
    notes: {
      cod: "COD is the merchandise amount and is not counted as shipping revenue.",
      surplus: "Provisional operating result = recorded shipping and return fees minus recorded expenses; it excludes unrecorded costs, commissions, taxes and liabilities."
    }
  }, 200, origin);
});
