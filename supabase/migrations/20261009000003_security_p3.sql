-- ============================================================================
-- Security slice P3 (2026-10-07 audit: tamper-evident audit)
--
-- 1. audit_events — one append-only, hash-chained log for every action that
--    matters: admin actions (mirrored from admin_audit_log), order and design
--    order status changes, payment status changes, role/account status
--    changes, partner/designer review decisions, and every settled or refused
--    payment event. Each row's hash covers the previous row's hash, so a
--    removed or edited row is detectable; written by triggers inside the same
--    transaction as the action.
-- 2. Refuse-change triggers: admin_audit_log, order_status_events,
--    design_order_status_events, payment_webhook_events and audit_events can
--    only be appended to; booking_payments / design_payments can't be deleted,
--    and a paid payment's amount, currency and paid_at are frozen.
-- 3. audit_chain_verify() walks the chain; a daily pg_cron job records the
--    result in audit_chain_checks (visible to admins) and raises a WARNING in
--    the Postgres log on a break, so the check lives outside the app's code.
--
-- Safe to re-run.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. The chain
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS audit_events (
  seq          bigserial PRIMARY KEY,
  id           uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  actor_id     uuid,
  actor_role   text NOT NULL DEFAULT 'system',
  action       text NOT NULL,
  target_table text NOT NULL,
  target_id    text,
  details      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  prev_hash    text NOT NULL,
  hash         text NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_events_target ON audit_events (target_table, target_id, seq);
CREATE INDEX IF NOT EXISTS idx_audit_events_actor  ON audit_events (actor_id, seq);
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON audit_events TO authenticated;      -- RLS below: admins only
GRANT SELECT ON audit_events TO service_role;
DROP POLICY IF EXISTS audit_events_admin_read ON audit_events;
CREATE POLICY audit_events_admin_read ON audit_events FOR SELECT TO authenticated USING (is_admin());

CREATE OR REPLACE FUNCTION audit_events_chain() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_prev text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('audit_events'));
  SELECT hash INTO v_prev FROM audit_events ORDER BY seq DESC LIMIT 1;
  NEW.prev_hash := coalesce(v_prev, repeat('0', 64));
  NEW.created_at := coalesce(NEW.created_at, now());
  NEW.hash := encode(sha256(convert_to(
    NEW.prev_hash || '|' || NEW.id::text || '|' || coalesce(NEW.actor_id::text, '') || '|' || NEW.actor_role || '|' ||
    NEW.action || '|' || NEW.target_table || '|' || coalesce(NEW.target_id, '') || '|' || NEW.details::text || '|' || NEW.created_at::text,
    'utf8')), 'hex');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_events_chain ON audit_events;
CREATE TRIGGER trg_audit_events_chain BEFORE INSERT ON audit_events FOR EACH ROW EXECUTE FUNCTION audit_events_chain();

-- The one refuse-change trigger body, shared by every append-only table.
CREATE OR REPLACE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END $$;
DROP TRIGGER IF EXISTS trg_audit_events_immutable ON audit_events;
CREATE TRIGGER trg_audit_events_immutable BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- Writers call this. SECURITY DEFINER so it works from triggers that run as
-- the customer or partner (RLS would otherwise refuse the insert).
CREATE OR REPLACE FUNCTION audit_event(
  p_action text, p_target_table text, p_target_id text, p_details jsonb DEFAULT '{}'::jsonb,
  p_actor_id uuid DEFAULT NULL, p_actor_role text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor uuid := coalesce(p_actor_id, auth.uid());
  v_role  text := coalesce(p_actor_role,
             CASE WHEN auth.uid() IS NULL THEN 'system'
                  WHEN is_admin() THEN 'admin'
                  ELSE coalesce((SELECT role FROM profiles WHERE id = auth.uid()), 'user') END);
BEGIN
  INSERT INTO audit_events (actor_id, actor_role, action, target_table, target_id, details)
  VALUES (v_actor, v_role, p_action, p_target_table, p_target_id, coalesce(p_details, '{}'::jsonb));
END $$;
REVOKE ALL ON FUNCTION audit_event(text, text, text, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION audit_event(text, text, text, jsonb, uuid, text) TO service_role;

-- ---------------------------------------------------------------------------
-- 2. What gets written
-- ---------------------------------------------------------------------------
-- Admin actions: every admin_audit_log row is mirrored into the chain.
CREATE OR REPLACE FUNCTION audit_admin_audit_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM audit_event(NEW.action, NEW.target_table, NEW.target_id::text,
    jsonb_build_object('reason', NEW.reason, 'admin_audit_log_id', NEW.id), NEW.actor_id, 'admin');
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_admin_audit_log ON admin_audit_log;
CREATE TRIGGER trg_audit_admin_audit_log AFTER INSERT ON admin_audit_log FOR EACH ROW EXECUTE FUNCTION audit_admin_audit_log();

-- Status changes on orders, design orders and payments.
CREATE OR REPLACE FUNCTION audit_status_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM audit_event(TG_TABLE_NAME || '.status', TG_TABLE_NAME, NEW.id::text,
      jsonb_build_object('from', OLD.status, 'to', NEW.status));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_orders_status ON orders;
CREATE TRIGGER trg_audit_orders_status AFTER UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION audit_status_change();
DROP TRIGGER IF EXISTS trg_audit_design_orders_status ON design_orders;
CREATE TRIGGER trg_audit_design_orders_status AFTER UPDATE OF status ON design_orders FOR EACH ROW EXECUTE FUNCTION audit_status_change();
DROP TRIGGER IF EXISTS trg_audit_booking_payments_status ON booking_payments;
CREATE TRIGGER trg_audit_booking_payments_status AFTER UPDATE OF status ON booking_payments FOR EACH ROW EXECUTE FUNCTION audit_status_change();
DROP TRIGGER IF EXISTS trg_audit_design_payments_status ON design_payments;
CREATE TRIGGER trg_audit_design_payments_status AFTER UPDATE OF status ON design_payments FOR EACH ROW EXECUTE FUNCTION audit_status_change();
DROP TRIGGER IF EXISTS trg_audit_partner_profiles_status ON partner_profiles;
CREATE TRIGGER trg_audit_partner_profiles_status AFTER UPDATE OF status ON partner_profiles FOR EACH ROW EXECUTE FUNCTION audit_status_change();
DROP TRIGGER IF EXISTS trg_audit_designer_profiles_status ON designer_profiles;
CREATE TRIGGER trg_audit_designer_profiles_status AFTER UPDATE OF status ON designer_profiles FOR EACH ROW EXECUTE FUNCTION audit_status_change();

-- Role and account status on profiles.
CREATE OR REPLACE FUNCTION audit_profile_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role OR NEW.status IS DISTINCT FROM OLD.status THEN
    PERFORM audit_event('profiles.privileges', 'profiles', NEW.id::text,
      jsonb_build_object('role_from', OLD.role, 'role_to', NEW.role, 'status_from', OLD.status, 'status_to', NEW.status));
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_profile_change ON profiles;
CREATE TRIGGER trg_audit_profile_change AFTER UPDATE OF role, status ON profiles FOR EACH ROW EXECUTE FUNCTION audit_profile_change();

-- Every provider event the webhook settled or refused.
CREATE OR REPLACE FUNCTION audit_payment_webhook_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.result IS NOT NULL AND NEW.result IS DISTINCT FROM OLD.result THEN
    PERFORM audit_event('payment.webhook', 'payment_webhook_events', NEW.event_id,
      jsonb_build_object('checkout_id', NEW.checkout_id, 'outcome', NEW.outcome, 'result', NEW.result), NULL, 'system');
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_audit_payment_webhook_event ON payment_webhook_events;
CREATE TRIGGER trg_audit_payment_webhook_event AFTER UPDATE OF result ON payment_webhook_events FOR EACH ROW EXECUTE FUNCTION audit_payment_webhook_event();

-- ---------------------------------------------------------------------------
-- 3. Append-only ledgers and frozen money
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_admin_audit_log_immutable ON admin_audit_log;
CREATE TRIGGER trg_admin_audit_log_immutable BEFORE UPDATE OR DELETE ON admin_audit_log FOR EACH ROW EXECUTE FUNCTION refuse_change();
DROP TRIGGER IF EXISTS trg_order_status_events_immutable ON order_status_events;
CREATE TRIGGER trg_order_status_events_immutable BEFORE UPDATE OR DELETE ON order_status_events FOR EACH ROW EXECUTE FUNCTION refuse_change();
DROP TRIGGER IF EXISTS trg_design_order_status_events_immutable ON design_order_status_events;
CREATE TRIGGER trg_design_order_status_events_immutable BEFORE UPDATE OR DELETE ON design_order_status_events FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- The webhook log: the settle function fills in `result` once; nothing else may change, and rows are never removed.
CREATE OR REPLACE FUNCTION payment_webhook_events_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'payment_webhook_events is append-only'; END IF;
  IF NEW.event_id <> OLD.event_id OR NEW.checkout_id IS DISTINCT FROM OLD.checkout_id OR NEW.outcome IS DISTINCT FROM OLD.outcome
     OR NEW.received_at <> OLD.received_at OR (OLD.result IS NOT NULL AND NEW.result IS DISTINCT FROM OLD.result) THEN
    RAISE EXCEPTION 'payment_webhook_events rows cannot be rewritten';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_payment_webhook_events_guard ON payment_webhook_events;
CREATE TRIGGER trg_payment_webhook_events_guard BEFORE UPDATE OR DELETE ON payment_webhook_events FOR EACH ROW EXECUTE FUNCTION payment_webhook_events_guard();

-- Payments: never deleted; once paid, the money columns are frozen (a refund
-- is a status change with its own audit row, not a rewrite of the amount).
CREATE OR REPLACE FUNCTION payments_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION '% rows are never deleted', TG_TABLE_NAME; END IF;
  IF NEW.order_id <> OLD.order_id THEN RAISE EXCEPTION 'a payment cannot move to another order'; END IF;
  IF OLD.status = 'paid' AND (NEW.amount <> OLD.amount OR NEW.currency <> OLD.currency OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
       OR NEW.provider_payment_id IS DISTINCT FROM OLD.provider_payment_id) THEN
    RAISE EXCEPTION 'a paid payment is frozen; record a refund instead';
  END IF;
  IF OLD.status = 'paid' AND NEW.status NOT IN ('paid', 'refunded') THEN
    RAISE EXCEPTION 'a paid payment can only move to refunded';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_booking_payments_guard ON booking_payments;
CREATE TRIGGER trg_booking_payments_guard BEFORE UPDATE OR DELETE ON booking_payments FOR EACH ROW EXECUTE FUNCTION payments_guard();
DROP TRIGGER IF EXISTS trg_design_payments_guard ON design_payments;
CREATE TRIGGER trg_design_payments_guard BEFORE UPDATE OR DELETE ON design_payments FOR EACH ROW EXECUTE FUNCTION payments_guard();

-- ---------------------------------------------------------------------------
-- 4. Verification, daily
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION audit_chain_verify()
RETURNS TABLE (ok boolean, checked bigint, first_bad_seq bigint, problem text, last_seq bigint, last_hash text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; v_prev text := repeat('0', 64); v_hash text; v_n bigint := 0; v_last_seq bigint := 0;
BEGIN
  ok := true; checked := 0; first_bad_seq := NULL; problem := NULL; last_seq := NULL; last_hash := NULL;
  FOR r IN SELECT * FROM audit_events ORDER BY audit_events.seq LOOP
    v_n := v_n + 1;
    IF r.prev_hash <> v_prev THEN
      ok := false; checked := v_n; first_bad_seq := r.seq; problem := 'prev_hash does not match the previous row'; last_seq := v_last_seq; last_hash := v_prev;
      RETURN NEXT; RETURN;
    END IF;
    v_hash := encode(sha256(convert_to(
      r.prev_hash || '|' || r.id::text || '|' || coalesce(r.actor_id::text, '') || '|' || r.actor_role || '|' ||
      r.action || '|' || r.target_table || '|' || coalesce(r.target_id, '') || '|' || r.details::text || '|' || r.created_at::text,
      'utf8')), 'hex');
    IF v_hash <> r.hash THEN
      ok := false; checked := v_n; first_bad_seq := r.seq; problem := 'row contents do not match its hash'; last_seq := v_last_seq; last_hash := v_prev;
      RETURN NEXT; RETURN;
    END IF;
    v_prev := r.hash; v_last_seq := r.seq;
  END LOOP;
  checked := v_n; last_seq := v_last_seq; last_hash := v_prev;
  RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION audit_chain_verify() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION audit_chain_verify() TO service_role;

CREATE TABLE IF NOT EXISTS audit_chain_checks (
  id            bigserial PRIMARY KEY,
  checked_at    timestamptz NOT NULL DEFAULT now(),
  ok            boolean NOT NULL,
  checked       bigint NOT NULL,
  first_bad_seq bigint,
  problem       text,
  last_seq      bigint,
  last_hash     text
);
ALTER TABLE audit_chain_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON audit_chain_checks FROM PUBLIC, anon, authenticated;
GRANT SELECT ON audit_chain_checks TO authenticated, service_role;
DROP POLICY IF EXISTS audit_chain_checks_admin_read ON audit_chain_checks;
CREATE POLICY audit_chain_checks_admin_read ON audit_chain_checks FOR SELECT TO authenticated USING (is_admin());
DROP TRIGGER IF EXISTS trg_audit_chain_checks_immutable ON audit_chain_checks;
CREATE TRIGGER trg_audit_chain_checks_immutable BEFORE UPDATE OR DELETE ON audit_chain_checks FOR EACH ROW EXECUTE FUNCTION refuse_change();

-- Run by pg_cron (as postgres). Keeps the last hash, so a tampered tail that
-- re-hashes itself consistently still differs from yesterday's recorded head.
CREATE OR REPLACE FUNCTION run_audit_chain_check() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v record; v_prev record;
BEGIN
  SELECT * INTO v FROM audit_chain_verify();
  SELECT * INTO v_prev FROM audit_chain_checks ORDER BY id DESC LIMIT 1;
  IF v.ok AND v_prev.id IS NOT NULL AND v_prev.ok AND v_prev.last_seq IS NOT NULL AND v_prev.last_seq > 0 THEN
    -- The row that was the head yesterday must still carry the same hash.
    IF NOT EXISTS (SELECT 1 FROM audit_events WHERE seq = v_prev.last_seq AND hash = v_prev.last_hash) THEN
      v.ok := false; v.problem := 'the chain was rewritten since the previous check'; v.first_bad_seq := v_prev.last_seq;
    END IF;
  END IF;
  INSERT INTO audit_chain_checks (ok, checked, first_bad_seq, problem, last_seq, last_hash)
  VALUES (v.ok, v.checked, v.first_bad_seq, v.problem, v.last_seq, v.last_hash);
  IF NOT v.ok THEN
    RAISE WARNING 'audit_events chain check FAILED at seq %: %', v.first_bad_seq, v.problem;
  END IF;
END $$;
REVOKE ALL ON FUNCTION run_audit_chain_check() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION run_audit_chain_check() TO service_role;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'audit-chain-check') THEN
      PERFORM cron.unschedule('audit-chain-check');
    END IF;
    PERFORM cron.schedule('audit-chain-check', '15 18 * * *', 'SELECT public.run_audit_chain_check();'); -- 02:15 Manila
  END IF;
END $$;
