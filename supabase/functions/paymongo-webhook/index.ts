/*
  PayMongo webhook receiver. verify_jwt = false in supabase/config.toml —
  PayMongo doesn't send a Supabase user JWT, it sends its own HMAC signature
  in the Paymongo-Signature header, verified below.

  Runs entirely as service_role: this is the one place in the app allowed to
  flip an order from AWAITING_PAYMENT to CONFIRMED, and it is not something
  the browser can be trusted to assert on its own (there is no client RPC for
  this transition — see supabase/migrations/20260807000100_booking_payments.sql).

  Settles either orders/booking_payments (print) or design_orders/design_payments
  (design) from the one checkout id, branching rather than duplicating this
  function — see the note in
  supabase/migrations/20260810000200_designer_marketplace_schema.sql section 9.
  A real PayMongo event carries no app-specific "kind" field, so a live
  checkout id is looked up in booking_payments first, then design_payments.
  The mock payload (sent by MockCheckoutPage) states its kind explicitly
  instead, since a mock checkout id is never looked up against PayMongo.

  Mock-mode bypass: when PAYMONGO_MOCK=true, a synthetic
  { mock: true, provider_checkout_id, outcome, kind? } payload (sent by
  src/pages/checkout/MockCheckoutPage.tsx) is accepted without signature
  verification. That payload shape is rejected outright whenever the server
  is NOT in mock mode — a mock payload can never fake a real payment in a
  real deployment.
*/
import { createClient } from "npm:@supabase/supabase-js@2";
import { jsonResponse } from "../_shared/cors.ts";
import { resolvePayMongoMode, verifyWebhookSignature } from "../_shared/paymongo.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

type Outcome = "paid" | "failed";
type Kind = "print" | "design";

type SettleResult = {
  handled: boolean;
  duplicate?: boolean;
  already?: boolean;
  confirmed?: boolean;
  failed?: boolean;
  reason?: string;
  kind?: Kind;
  order_id?: string;
};

/**
 * Security P2 (PA-9, PA-10): settlement is one database transaction —
 * settle_checkout_payment() finds the payment by checkout id, by any session
 * we recorded for the order, or by the reference number (the order id), checks
 * the amount and currency against what we charged, remembers the provider
 * event id so a replay is a no-op, and flips payment + order + status event
 * together. A retry can never find "paid" with the order still waiting.
 */
async function settle(input: {
  checkoutId: string | null;
  reference: string | null;
  outcome: Outcome;
  providerPaymentId: string | null;
  eventId: string | null;
  amountCentavos: number | null;
  currency: string | null;
  kind?: Kind;
}): Promise<SettleResult> {
  const serviceClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const { data, error } = await serviceClient.rpc("settle_checkout_payment", {
    p_checkout_id: input.checkoutId,
    p_reference: input.reference,
    p_outcome: input.outcome,
    p_provider_payment_id: input.providerPaymentId,
    p_event_id: input.eventId,
    p_amount_centavos: input.amountCentavos,
    p_currency: input.currency,
    p_kind: input.kind ?? null,
  });
  if (error) throw error;
  const result = data as SettleResult;
  if (!result.handled) {
    // Retrying cannot fix any of these, so the event is acknowledged — but it is
    // logged loudly and kept in payment_webhook_events for a human to look at.
    console.error(`paymongo-webhook: not settled (${result.reason}) checkout=${input.checkoutId} ref=${input.reference} event=${input.eventId}`);
  }
  return result;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok");
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405);

  const rawBody = await req.text();

  try {
    const body = JSON.parse(rawBody);
    const mode = resolvePayMongoMode();

    if (body?.mock === true) {
      if (mode !== "mock") {
        return jsonResponse({ error: "Mock payloads are not accepted outside mock mode." }, 403);
      }
      const checkoutId = body.provider_checkout_id;
      const outcome: Outcome = body.outcome === "paid" ? "paid" : "failed";
      const kind: Kind = body.kind === "design" ? "design" : "print";
      if (!checkoutId) return jsonResponse({ error: "provider_checkout_id is required." }, 400);

      const result = await settle({
        checkoutId,
        reference: null,
        outcome,
        providerPaymentId: `mock_payment_${crypto.randomUUID()}`,
        eventId: null,
        amountCentavos: null,
        currency: null,
        kind,
      });
      return jsonResponse({ ok: result.handled });
    }

    const verified = await verifyWebhookSignature(
      rawBody,
      req.headers.get("Paymongo-Signature"),
      Deno.env.get("PAYMONGO_WEBHOOK_SECRET"),
    );
    if (!verified) return jsonResponse({ error: "Invalid webhook signature." }, 401);

    const eventId: string | null = typeof body?.data?.id === "string" ? body.data.id : null;
    const eventType: string | undefined = body?.data?.attributes?.type;
    const resource = body?.data?.attributes?.data;
    const checkoutId: string | undefined = resource?.id;

    if (!checkoutId) return jsonResponse({ error: "No checkout session id in event payload." }, 400);

    if (eventType === "checkout_session.payment.paid") {
      const payment = resource?.attributes?.payments?.[0];
      const providerPaymentId: string | null = payment?.id ?? null;
      const amountCentavos = Number.isInteger(payment?.attributes?.amount) ? Number(payment.attributes.amount) : null;
      const currency: string | null = typeof payment?.attributes?.currency === "string" ? payment.attributes.currency : null;
      const reference: string | null = typeof resource?.attributes?.reference_number === "string" ? resource.attributes.reference_number : null;
      await settle({ checkoutId, reference, outcome: "paid", providerPaymentId, eventId, amountCentavos, currency });
    }
    // Other event types (expired sessions, failed payment attempts, etc.) are
    // acknowledged but not acted on for this MVP — the customer can always
    // retry checkout via create-booking-checkout, which issues a fresh session.

    return jsonResponse({ ok: true });
  } catch (e) {
    console.error("paymongo-webhook failed:", e);
    return jsonResponse({ error: "Webhook processing failed." }, 500);
  }
});
