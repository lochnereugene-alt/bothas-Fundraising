import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const paypalBase = () =>
  Deno.env.get("PAYPAL_ENV") === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";

function requiredHeader(req: Request, name: string): string {
  const value = req.headers.get(name);
  if (!value) throw new Error("Missing PayPal signature header");
  return value;
}

function parseAmount(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0 || amount > 1000000000) return null;
  return amount;
}

function deriveZarAmount(resource: Record<string, any>): number | null {
  const breakdown = resource.seller_receivable_breakdown || {};
  const receivable = breakdown.receivable_amount;
  if (receivable && receivable.currency_code === "ZAR") {
    const value = parseAmount(receivable.value);
    return value === null ? null : Math.round(value * 100) / 100;
  }

  const net = breakdown.net_amount || resource.amount;
  if (net && net.currency_code === "ZAR") {
    const value = parseAmount(net.value);
    return value === null ? null : Math.round(value * 100) / 100;
  }

  const exchange = breakdown.exchange_rate;
  if (
    net && net.currency_code &&
    exchange && exchange.source_currency === net.currency_code &&
    exchange.target_currency === "ZAR"
  ) {
    const netValue = parseAmount(net.value);
    const rate = parseAmount(exchange.value);
    if (netValue === null || rate === null || rate <= 0) return null;
    return Math.round(netValue * rate * 100) / 100;
  }
  return null;
}

function getSupabaseServerKey(): string {
  const keyMap = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (keyMap) {
    try {
      const parsed = JSON.parse(keyMap);
      if (typeof parsed.default === "string" && parsed.default) return parsed.default;
    } catch {
      // Use the legacy server key below if present.
    }
  }
  const legacyKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (legacyKey) return legacyKey;
  throw new Error("Supabase server key is not configured");
}

async function getPayPalToken(): Promise<string> {
  const clientId = Deno.env.get("PAYPAL_CLIENT_ID");
  const clientSecret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!clientId || !clientSecret) throw new Error("PayPal credentials are not configured");

  const response = await fetch(paypalBase() + "/v1/oauth2/token", {
    method: "POST",
    headers: {
      Authorization: "Basic " + btoa(clientId + ":" + clientSecret),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!response.ok) throw new Error("PayPal authentication failed");
  const payload = await response.json();
  if (typeof payload.access_token !== "string") throw new Error("PayPal token missing");
  return payload.access_token;
}

async function verifySignature(
  req: Request,
  event: Record<string, any>,
  accessToken: string,
): Promise<boolean> {
  const certUrl = requiredHeader(req, "paypal-cert-url");
  const cert = new URL(certUrl);
  const allowedHosts = new Set([
    "api.paypal.com",
    "api-m.paypal.com",
    "api.sandbox.paypal.com",
    "api-m.sandbox.paypal.com",
  ]);
  if (cert.protocol !== "https:" || !allowedHosts.has(cert.hostname)) return false;

  const webhookId = Deno.env.get("PAYPAL_WEBHOOK_ID");
  if (!webhookId) throw new Error("PayPal webhook ID is not configured");

  const verifyBody = {
    auth_algo: requiredHeader(req, "paypal-auth-algo"),
    cert_url: certUrl,
    transmission_id: requiredHeader(req, "paypal-transmission-id"),
    transmission_sig: requiredHeader(req, "paypal-transmission-sig"),
    transmission_time: requiredHeader(req, "paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  };

  const response = await fetch(paypalBase() + "/v1/notifications/verify-webhook-signature", {
    method: "POST",
    headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
    body: JSON.stringify(verifyBody),
  });
  if (!response.ok) throw new Error("PayPal signature verification request failed");
  const result = await response.json();
  return result.verification_status === "SUCCESS";
}

async function insertServerRow(
  table: string,
  row: Record<string, unknown>,
  serverKey: string,
): Promise<boolean> {
  const baseUrl = Deno.env.get("SUPABASE_URL");
  if (!baseUrl) throw new Error("Supabase URL is not configured");

  const headers = new Headers({
    apikey: serverKey,
    "Content-Type": "application/json",
    Prefer: "resolution=ignore-duplicates,return=representation",
  });
  // New sb_secret keys are sent as apikey only; legacy service-role JWTs also need Bearer.
  if (!serverKey.startsWith("sb_secret_")) {
    headers.set("Authorization", "Bearer " + serverKey);
  }

  const response = await fetch(baseUrl + "/rest/v1/" + table, {
    method: "POST",
    headers,
    body: JSON.stringify(row),
  });
  if (!response.ok) throw new Error("Supabase could not save the verified event");
  const rows = await response.json();
  return Array.isArray(rows) && rows.length > 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return reply({ error: "Method not allowed" }, 405);

  let event: Record<string, any>;
  try {
    event = await req.json();
  } catch {
    return reply({ error: "Invalid JSON" }, 400);
  }
  if (!event || typeof event.id !== "string" || typeof event.event_type !== "string") {
    return reply({ error: "Invalid PayPal event" }, 400);
  }

  try {
    const accessToken = await getPayPalToken();
    if (!(await verifySignature(req, event, accessToken))) {
      return reply({ error: "PayPal signature not verified" }, 401);
    }

    if (event.event_type !== "PAYMENT.CAPTURE.COMPLETED") {
      return reply({ received: true, processed: false, reason: "Event type not used by this fundraiser" });
    }

    const resource = event.resource || {};
    if (resource.status !== "COMPLETED" || typeof resource.id !== "string") {
      return reply({ received: true, processed: false, reason: "Capture is not completed" });
    }

    const breakdown = resource.seller_receivable_breakdown || {};
    const gross = breakdown.gross_amount || resource.amount;
    const net = breakdown.net_amount || resource.amount;
    const grossValue = parseAmount(gross && gross.value);
    const netValue = parseAmount(net && net.value);
    if (
      grossValue === null || netValue === null ||
      typeof (gross && gross.currency_code) !== "string" ||
      typeof (net && net.currency_code) !== "string"
    ) {
      return reply({ error: "Completed capture has no valid amount" }, 422);
    }

    const amountZar = deriveZarAmount(resource);
    const serverKey = getSupabaseServerKey();

    // Both the PayPal event ID and capture ID are unique, so retries cannot double-count.
    const inserted = await insertServerRow("fundraising_donations", {
      paypal_event_id: event.id,
      capture_id: resource.id,
      gross_amount: grossValue,
      gross_currency: gross.currency_code,
      net_amount: netValue,
      net_currency: net.currency_code,
      amount_zar: amountZar,
      status: amountZar === null ? "needs_conversion" : "completed",
    }, serverKey);

    await insertServerRow("paypal_webhook_events", {
      paypal_event_id: event.id,
      event_type: event.event_type,
      processing_result: inserted
        ? (amountZar === null ? "needs_conversion" : "counted")
        : "duplicate_capture",
    }, serverKey);

    return reply({
      received: true,
      processed: inserted,
      included_in_zar_total: inserted && amountZar !== null,
      duplicate: !inserted,
    });
  } catch {
    // Transient errors return 5xx so PayPal retries delivery.
    return reply({ error: "Webhook processing failed; PayPal may retry" }, 500);
  }
});