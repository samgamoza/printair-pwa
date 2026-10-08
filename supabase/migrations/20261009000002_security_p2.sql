-- ============================================================================
-- Security slice P2 (2026-10-07 audit: PA-9, PA-10, PA-14 dispatcher items)
--
-- 1. Payments settle in ONE transaction through settle_checkout_payment():
--    payment row, order status and the status event move together or not at
--    all, so a webhook retry can never find "paid" with the order still
--    AWAITING_PAYMENT (PA-10). The function checks amount and currency against
--    what we charged, and remembers every provider event id so a replayed
--    event is a no-op.
-- 2. Every checkout session the customer opens is remembered in
--    checkout_sessions, and the webhook also falls back to the reference
--    number (the order id), so a payment made on an older tab's session still
--    confirms the order instead of being acknowledged and dropped (PA-9).
--    provider_checkout_id is unique per payments table.
-- 3. The notification dispatcher claims rows with FOR UPDATE SKIP LOCKED
--    (claim_notifications), so two overlapping runs never send the same mail
--    twice; a claim that never reports back is released after 10 minutes.
--
-- Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Checkout sessions and webhook event log (PA-9)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS checkout_sessions (
  provider_checkout_id text PRIMARY KEY,
  kind                 text NOT NULL CHECK (kind IN ('print', 'design')),
  order_id             uuid NOT NULL,
  amount               numeric(12,2) NOT NULL CHECK (amount > 0),
  currency             text NOT NULL DEFAULT 'PHP',
  created_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_order ON checkout_sessions (order_id, created_at DESC);
ALTER TABLE checkout_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON checkout_sessions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON checkout_sessions TO service_role;

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  event_id    text PRIMARY KEY,
  checkout_id text,
  outcome     text,
  result      jsonb,
  received_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE payment_webhook_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON payment_webhook_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON payment_webhook_events TO service_role;

-- One checkout id can belong to one payment only.
CREATE UNIQUE INDEX IF NOT EXISTS uq_booking_payments_checkout ON booking_payments (provider_checkout_id) WHERE provider_checkout_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_design_payments_checkout  ON design_payments  (provider_checkout_id) WHERE provider_checkout_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Atomic settlement (PA-10)
-- ---------------------------------------------------------------------------
-- Returns {handled, already?, duplicate?, reason?, kind?, order_id?}.
-- handled=false with a reason means "not ours / does not match": the caller
-- acknowledges the event (retrying cannot fix it) and logs the reason.
CREATE OR REPLACE FUNCTION settle_checkout_payment(
  p_checkout_id        text,
  p_reference          text DEFAULT NULL,   -- PayMongo reference_number = our order id
  p_outcome            text DEFAULT 'paid', -- 'paid' | 'failed'
  p_provider_payment_id text DEFAULT NULL,
  p_event_id           text DEFAULT NULL,   -- provider event id, for replay protection
  p_amount_centavos    bigint DEFAULT NULL, -- what the provider says was paid
  p_currency           text DEFAULT NULL,
  p_kind               text DEFAULT NULL    -- 'print' | 'design' when the caller knows
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_kind        text := p_kind;
  v_order_id    uuid;
  v_payments    text;
  v_orders      text;
  v_events      text;
  v_note        text;
  v_pay         record;
  v_expected    bigint;
  v_result      jsonb;
  v_updated     int;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('settle_checkout_payment'), hashtext(coalesce(p_checkout_id, p_reference, '')));

  IF p_event_id IS NOT NULL THEN
    INSERT INTO payment_webhook_events (event_id, checkout_id, outcome)
    VALUES (p_event_id, p_checkout_id, p_outcome)
    ON CONFLICT (event_id) DO NOTHING;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('handled', true, 'duplicate', true);
    END IF;
  END IF;

  -- Which payment is this? The session we recorded, the id on a payments row,
  -- or (an older session we never saw) the reference number = order id.
  IF v_kind IS NULL OR v_order_id IS NULL THEN
    SELECT kind, order_id INTO v_kind, v_order_id FROM checkout_sessions WHERE provider_checkout_id = p_checkout_id;
  END IF;
  IF v_order_id IS NULL AND p_checkout_id IS NOT NULL THEN
    SELECT 'print', order_id INTO v_kind, v_order_id FROM booking_payments WHERE provider_checkout_id = p_checkout_id;
  END IF;
  IF v_order_id IS NULL AND p_checkout_id IS NOT NULL THEN
    SELECT 'design', order_id INTO v_kind, v_order_id FROM design_payments WHERE provider_checkout_id = p_checkout_id;
  END IF;
  IF v_order_id IS NULL AND p_reference ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    IF p_kind IS DISTINCT FROM 'design' THEN
      SELECT 'print', order_id INTO v_kind, v_order_id FROM booking_payments WHERE order_id = p_reference::uuid;
    END IF;
    IF v_order_id IS NULL AND p_kind IS DISTINCT FROM 'print' THEN
      SELECT 'design', order_id INTO v_kind, v_order_id FROM design_payments WHERE order_id = p_reference::uuid;
    END IF;
  END IF;
  IF v_order_id IS NULL THEN
    v_result := jsonb_build_object('handled', false, 'reason', 'unknown checkout');
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;

  IF v_kind = 'print' THEN
    v_payments := 'booking_payments'; v_orders := 'orders'; v_events := 'order_status_events';
    v_note := 'Platform fee received — order confirmed.';
  ELSE
    v_payments := 'design_payments'; v_orders := 'design_orders'; v_events := 'design_order_status_events';
    v_note := 'Platform fee received — order confirmed. The designer has been notified.';
  END IF;

  EXECUTE format('SELECT id, status, amount, currency, provider_checkout_id FROM %I WHERE order_id = $1 FOR UPDATE', v_payments)
    INTO v_pay USING v_order_id;
  IF v_pay.id IS NULL THEN
    v_result := jsonb_build_object('handled', false, 'reason', 'no payment row');
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;

  IF v_pay.status = 'paid' THEN
    v_result := jsonb_build_object('handled', true, 'already', true, 'kind', v_kind, 'order_id', v_order_id);
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;

  IF p_outcome <> 'paid' THEN
    EXECUTE format('UPDATE %I SET status = ''failed'' WHERE id = $1 AND status = ''pending''', v_payments) USING v_pay.id;
    v_result := jsonb_build_object('handled', true, 'failed', true, 'kind', v_kind, 'order_id', v_order_id);
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;

  -- The provider's figure must match what we charged, to the centavo.
  v_expected := round(v_pay.amount * 100)::bigint;
  IF p_amount_centavos IS NOT NULL AND p_amount_centavos <> v_expected THEN
    v_result := jsonb_build_object('handled', false, 'reason', 'amount mismatch', 'expected_centavos', v_expected, 'got_centavos', p_amount_centavos, 'kind', v_kind, 'order_id', v_order_id);
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;
  IF p_currency IS NOT NULL AND upper(p_currency) <> upper(v_pay.currency) THEN
    v_result := jsonb_build_object('handled', false, 'reason', 'currency mismatch', 'expected', v_pay.currency, 'got', p_currency, 'kind', v_kind, 'order_id', v_order_id);
    UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
    RETURN v_result;
  END IF;

  -- All three writes in this one transaction.
  EXECUTE format(
    'UPDATE %I SET status = ''paid'', paid_at = now(), provider_payment_id = $2, provider_checkout_id = coalesce($3, provider_checkout_id) WHERE id = $1',
    v_payments) USING v_pay.id, p_provider_payment_id, p_checkout_id;
  EXECUTE format('UPDATE %I SET status = ''CONFIRMED'' WHERE id = $1 AND status = ''AWAITING_PAYMENT''', v_orders) USING v_order_id;
  GET DIAGNOSTICS v_updated = ROW_COUNT;
  IF v_updated > 0 THEN
    EXECUTE format('INSERT INTO %I (order_id, status, note, created_by) VALUES ($1, ''CONFIRMED'', $2, NULL)', v_events) USING v_order_id, v_note;
  END IF;

  v_result := jsonb_build_object('handled', true, 'confirmed', v_updated > 0, 'kind', v_kind, 'order_id', v_order_id);
  UPDATE payment_webhook_events SET result = v_result WHERE event_id = p_event_id;
  RETURN v_result;
END;
$$;
REVOKE ALL ON FUNCTION settle_checkout_payment(text, text, text, text, text, bigint, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION settle_checkout_payment(text, text, text, text, text, bigint, text, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 3. Dispatcher claims rows (PA-14 / P3 "no row claiming")
-- ---------------------------------------------------------------------------
ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_status_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_status_check
  CHECK (status IN ('PENDING', 'SENDING', 'SENT', 'FAILED', 'SKIPPED'));
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS claimed_at timestamptz;

-- Claims up to p_limit PENDING rows for this run: marks them SENDING and counts
-- the attempt. Rows another run is holding are skipped, not waited for. A run
-- that died mid-batch leaves SENDING rows behind; anything claimed more than
-- 10 minutes ago is treated as PENDING again.
CREATE OR REPLACE FUNCTION claim_notifications(p_limit int DEFAULT 25, p_max_attempts int DEFAULT 5)
RETURNS SETOF notifications
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE notifications n
     SET status = 'SENDING', claimed_at = now(), attempts = attempts + 1
   WHERE n.id IN (
     SELECT id FROM notifications
      WHERE (status = 'PENDING' OR (status = 'SENDING' AND claimed_at < now() - interval '10 minutes'))
        AND attempts < p_max_attempts
      ORDER BY created_at
      FOR UPDATE SKIP LOCKED
      LIMIT greatest(1, least(p_limit, 100))
   )
  RETURNING n.*;
$$;
REVOKE ALL ON FUNCTION claim_notifications(int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION claim_notifications(int, int) TO service_role;
