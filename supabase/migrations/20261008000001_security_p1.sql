/*
  PrintAir — security slice P1 (audit 2026-10-07: PA-1 .. PA-7, PA-11, PA-17).

  Safe to re-run. Everything here is a permission, a policy or a constraint;
  no data is rewritten.

  1. Grants. A hosted Supabase project grants anon and authenticated every
     privilege on every new table and function (ALTER DEFAULT PRIVILEGES), so
     the "REVOKE ... FROM PUBLIC" blocks in earlier migrations never bit and
     row-level security was the only thing standing between the public key and
     the money tables. This resets the grants to exactly what the app uses,
     and sets the defaults so new objects start locked.
  2. profiles.email can no longer be changed by its owner (it is a copy of the
     auth email), and notifications rows can only be marked read. Together
     those closed the "PrintAir as a phishing relay" path (PA-2).
  3. A submitted quotation or proposal is immutable: edit = withdraw and
     resubmit. Orders snapshot the agreed price (PA-3).
  4. New printing partners start as pending_review and are approved by an
     admin, the same gate designers already have (PA-4). Existing partners are
     untouched.
  5. designer_profiles: the public can read the shopfront columns only; the
     applicant's note and the admin's review columns are hidden. A designer
     reads their own full row through my_designer_profile() (PA-5).
  6. Partners and designers who were not chosen (or declined, or whose project
     was cancelled) lose access to the brief (PA-11). Direct INSERTs into
     projects / design_requests can no longer set status or the selected
     quote (PA-17).
*/

-- ===========================================================================
-- 1. Grants
-- ===========================================================================

REVOKE ALL ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Hosted projects set these for the postgres role; local stacks for the
-- current role. Clear both so every future object starts locked.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- GoTrue runs the auth.users triggers as supabase_auth_admin; it must keep
-- EXECUTE on them or sign-ups break. The functions are SECURITY DEFINER, so
-- that role needs nothing else.
GRANT EXECUTE ON FUNCTION public.handle_new_user(), public.handle_user_email_change(), public.sync_admin_role_from_app_metadata()
  TO supabase_auth_admin;

-- Reference data ------------------------------------------------------------
GRANT SELECT ON print_categories, design_specialties TO anon, authenticated;
GRANT SELECT ON partner_capabilities, designer_specialties, designer_portfolio_items TO anon, authenticated;
GRANT INSERT, DELETE ON partner_capabilities, designer_specialties, designer_portfolio_items TO authenticated;

-- Accounts --------------------------------------------------------------------
GRANT SELECT ON profiles TO authenticated;
GRANT UPDATE (full_name, mobile, city, avatar_url) ON profiles TO authenticated;

GRANT SELECT ON partner_profiles TO anon, authenticated;
GRANT UPDATE (business_name, contact_name, city, description, typical_turnaround_days, service_areas, services, logo_url, portfolio_images)
  ON partner_profiles TO authenticated;

-- Shopfront columns only. application_note, reviewed_by, reviewed_at and
-- review_reason are read by the designer through my_designer_profile() and
-- by admins through designer_admin_review_queue / admin_designer_application().
GRANT SELECT (id, user_id, display_name, city, bio, typical_turnaround_days, rate_min, rate_max, avatar_url, status, created_at, updated_at)
  ON designer_profiles TO anon, authenticated;
GRANT UPDATE (display_name, city, bio, typical_turnaround_days, rate_min, rate_max, avatar_url)
  ON designer_profiles TO authenticated;

-- Print marketplace ----------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON projects TO authenticated;
GRANT SELECT, INSERT, DELETE ON project_files TO authenticated;
GRANT SELECT, UPDATE ON opportunities TO authenticated;
GRANT SELECT, INSERT, UPDATE ON quotes TO authenticated;
GRANT SELECT ON orders, order_status_events, booking_payments TO authenticated;
GRANT SELECT ON reviews TO anon, authenticated;

-- Designer marketplace -------------------------------------------------------
GRANT SELECT, INSERT, UPDATE, DELETE ON design_requests TO authenticated;
GRANT SELECT, INSERT, DELETE ON design_request_files TO authenticated;
GRANT SELECT, UPDATE ON design_opportunities TO authenticated;
GRANT SELECT, INSERT, UPDATE ON design_proposals TO authenticated;
GRANT SELECT ON design_orders, design_order_status_events, design_deliverables, design_payments TO authenticated;
GRANT SELECT ON design_reviews TO anon, authenticated;

-- Admin and notifications ----------------------------------------------------
GRANT SELECT ON admin_audit_log TO authenticated;
GRANT SELECT ON notifications TO authenticated;
GRANT UPDATE (read_at) ON notifications TO authenticated;

-- Views -------------------------------------------------------------------------
GRANT SELECT ON public.partner_directory, public.designer_directory TO anon, authenticated;
GRANT SELECT ON public.designer_admin_review_queue TO authenticated;

-- Functions ------------------------------------------------------------------
GRANT EXECUTE ON FUNCTION public.is_admin(), public.email_exists(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION
  public.my_role(), public.my_partner_id(), public.my_designer_id(), public.assert_active(),
  public.owns_project(uuid), public.owns_editable_project(uuid),
  public.partner_has_opportunity(uuid), public.partner_has_order(uuid),
  public.can_quote_on(uuid), public.can_read_order(uuid), public.order_stage_rank(text),
  public.submit_project(uuid), public.cancel_project(uuid),
  public.submit_quote(uuid), public.withdraw_quote(uuid), public.select_quote(uuid),
  public.update_order_status(uuid, text, text), public.create_review(uuid, int, text, boolean),
  public.admin_set_account_status(uuid, text, text), public.admin_moderate_review(uuid, boolean, text),
  public.owns_design_request(uuid), public.owns_editable_design_request(uuid),
  public.designer_has_opportunity(uuid), public.designer_has_order(uuid),
  public.can_propose_on(uuid), public.can_read_design_order(uuid), public.design_order_stage_rank(text),
  public.submit_design_request(uuid), public.cancel_design_request(uuid),
  public.submit_design_proposal(uuid), public.withdraw_design_proposal(uuid), public.select_design_proposal(uuid),
  public.update_design_order_status(uuid, text, text),
  public.submit_design_deliverable(uuid, text, text, text, bigint), public.review_design_deliverable(uuid, boolean, text),
  public.create_design_review(uuid, int, text, boolean),
  public.admin_review_designer(uuid, text, text), public.admin_moderate_design_review(uuid, boolean, text)
TO authenticated;
-- dispatch_notifications() stays reachable only by the pg_cron job (postgres).

-- ===========================================================================
-- 2. Email and notifications (PA-2)
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.guard_profile_privileges() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF current_user = 'postgres' THEN
    RETURN NEW;
  END IF;
  IF NOT is_admin() AND NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Account type cannot be changed.';
  END IF;
  IF NOT is_admin() AND NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Account status cannot be changed.';
  END IF;
  -- The profile email is a copy of the sign-in email (kept in step by the
  -- auth.users trigger). Changing it here would redirect every notification.
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'Email changes go through account settings.';
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_attempts_nonneg;
ALTER TABLE notifications ADD CONSTRAINT notifications_attempts_nonneg CHECK (attempts >= 0);

-- ===========================================================================
-- 3. Submitted quotations and proposals are immutable (PA-3)
-- ===========================================================================

DROP POLICY IF EXISTS quotes_update_own ON quotes;
CREATE POLICY quotes_update_own ON quotes
  FOR UPDATE TO authenticated
  USING (partner_id = my_partner_id() AND status = 'DRAFT')
  WITH CHECK (partner_id = my_partner_id());

DROP POLICY IF EXISTS design_proposals_update_own ON design_proposals;
CREATE POLICY design_proposals_update_own ON design_proposals
  FOR UPDATE TO authenticated
  USING (designer_id = my_designer_id() AND status = 'DRAFT')
  WITH CHECK (designer_id = my_designer_id());

ALTER TABLE orders        ADD COLUMN IF NOT EXISTS agreed_total numeric(12,2);
ALTER TABLE design_orders ADD COLUMN IF NOT EXISTS agreed_price numeric(12,2);

-- select_quote: same as before, plus the price snapshot and an optional
-- "this is the price I saw" check the client can pass.
CREATE OR REPLACE FUNCTION public.select_quote(p_quote_id uuid, p_expected_total numeric DEFAULT NULL) RETURNS orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_quote   quotes;
  v_project projects;
  v_order   orders;
  v_fee     numeric(12,2);
BEGIN
  PERFORM assert_active();

  SELECT * INTO v_quote FROM quotes WHERE id = p_quote_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That quotation no longer exists.';
  END IF;

  SELECT * INTO v_project FROM projects WHERE id = v_quote.project_id FOR UPDATE;
  IF v_project.customer_id <> auth.uid() THEN
    RAISE EXCEPTION 'You can only choose a printing partner for your own project.';
  END IF;
  IF v_project.status <> 'OPEN_FOR_QUOTES' THEN
    RAISE EXCEPTION 'A printing partner has already been chosen for this project.';
  END IF;
  IF v_quote.status <> 'SUBMITTED' THEN
    RAISE EXCEPTION 'That quotation is no longer available to choose.';
  END IF;
  IF p_expected_total IS NOT NULL AND v_quote.total_price IS DISTINCT FROM p_expected_total THEN
    RAISE EXCEPTION 'This quotation changed since you last looked. Please review it again before choosing.';
  END IF;

  UPDATE quotes SET status = 'SELECTED' WHERE id = p_quote_id;
  UPDATE quotes SET status = 'NOT_SELECTED'
   WHERE project_id = v_project.id
     AND id <> p_quote_id
     AND status IN ('DRAFT', 'SUBMITTED');

  UPDATE projects
     SET status = 'PROVIDER_SELECTED', selected_quote_id = p_quote_id
   WHERE id = v_project.id;

  INSERT INTO orders (project_id, quote_id, customer_id, partner_id, status, agreed_total)
  VALUES (v_project.id, p_quote_id, v_project.customer_id, v_quote.partner_id, 'AWAITING_PAYMENT', v_quote.total_price)
  RETURNING * INTO v_order;

  INSERT INTO order_status_events (order_id, status, note, created_by)
  VALUES (v_order.id, 'AWAITING_PAYMENT', 'Printing partner selected. Platform fee payment required to confirm.', auth.uid());

  v_fee := round(v_quote.total_price * booking_fee_pct() / 100, 2);
  INSERT INTO booking_payments (order_id, amount)
  VALUES (v_order.id, v_fee);

  RETURN v_order;
END;
$$;
REVOKE ALL ON FUNCTION public.select_quote(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_quote(uuid, numeric) TO authenticated;
-- The one-argument overload is superseded; drop it so PostgREST has one target.
DROP FUNCTION IF EXISTS public.select_quote(uuid);

CREATE OR REPLACE FUNCTION public.select_design_proposal(p_proposal_id uuid, p_expected_price numeric DEFAULT NULL) RETURNS design_orders
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_proposal design_proposals;
  v_request  design_requests;
  v_order    design_orders;
  v_fee      numeric(12,2);
BEGIN
  PERFORM assert_active();

  SELECT * INTO v_proposal FROM design_proposals WHERE id = p_proposal_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That proposal no longer exists.';
  END IF;

  SELECT * INTO v_request FROM design_requests WHERE id = v_proposal.request_id FOR UPDATE;
  IF v_request.customer_id <> auth.uid() THEN
    RAISE EXCEPTION 'You can only choose a designer for your own request.';
  END IF;
  IF v_request.status <> 'OPEN_FOR_PROPOSALS' THEN
    RAISE EXCEPTION 'A designer has already been chosen for this request.';
  END IF;
  IF v_proposal.status <> 'SUBMITTED' THEN
    RAISE EXCEPTION 'That proposal is no longer available to choose.';
  END IF;
  IF p_expected_price IS NOT NULL AND v_proposal.price IS DISTINCT FROM p_expected_price THEN
    RAISE EXCEPTION 'This proposal changed since you last looked. Please review it again before choosing.';
  END IF;

  UPDATE design_proposals SET status = 'SELECTED' WHERE id = p_proposal_id;
  UPDATE design_proposals SET status = 'NOT_SELECTED'
   WHERE request_id = v_request.id
     AND id <> p_proposal_id
     AND status IN ('DRAFT', 'SUBMITTED');

  UPDATE design_requests
     SET status = 'DESIGNER_SELECTED', selected_proposal_id = p_proposal_id
   WHERE id = v_request.id;

  INSERT INTO design_orders (request_id, proposal_id, customer_id, designer_id, status, agreed_price)
  VALUES (v_request.id, p_proposal_id, v_request.customer_id, v_proposal.designer_id, 'AWAITING_PAYMENT', v_proposal.price)
  RETURNING * INTO v_order;

  INSERT INTO design_order_status_events (order_id, status, note, created_by)
  VALUES (v_order.id, 'AWAITING_PAYMENT', 'Designer selected. Platform fee payment required to confirm.', auth.uid());

  v_fee := round(v_proposal.price * booking_fee_pct() / 100, 2);
  INSERT INTO design_payments (order_id, amount)
  VALUES (v_order.id, v_fee);

  RETURN v_order;
END;
$$;
REVOKE ALL ON FUNCTION public.select_design_proposal(uuid, numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.select_design_proposal(uuid, numeric) TO authenticated;
DROP FUNCTION IF EXISTS public.select_design_proposal(uuid);

-- ===========================================================================
-- 4. Printing partners are reviewed before they see briefs (PA-4)
-- ===========================================================================

ALTER TABLE partner_profiles DROP CONSTRAINT IF EXISTS partner_profiles_status_check;
ALTER TABLE partner_profiles ADD CONSTRAINT partner_profiles_status_check
  CHECK (status IN ('pending_review', 'active', 'rejected', 'suspended'));
ALTER TABLE partner_profiles ALTER COLUMN status SET DEFAULT 'pending_review';
ALTER TABLE partner_profiles
  ADD COLUMN IF NOT EXISTS reviewed_by    uuid REFERENCES profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at    timestamptz,
  ADD COLUMN IF NOT EXISTS review_reason  text;

-- The review columns are for the partner and admins only.
REVOKE SELECT ON partner_profiles FROM anon, authenticated;
GRANT SELECT (id, user_id, business_name, contact_name, city, description, typical_turnaround_days, service_areas, services, logo_url, portfolio_images, status, created_at, updated_at)
  ON partner_profiles TO anon, authenticated;

-- A partner reads their own full row (incl. the review reason) here.
CREATE OR REPLACE FUNCTION public.my_partner_profile() RETURNS SETOF partner_profiles
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM partner_profiles WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_partner_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_partner_profile() TO authenticated;

-- Admin-only view of the applications waiting for a decision.
CREATE OR REPLACE VIEW public.partner_admin_review_queue
WITH (security_invoker = false) AS
SELECT pp.id, pp.user_id, pp.business_name, pp.contact_name, pp.city, pp.description, pp.services,
       pp.service_areas, pp.typical_turnaround_days, pp.logo_url, pp.created_at AS applied_at,
       p.email, p.mobile
FROM partner_profiles pp
JOIN profiles p ON p.id = pp.user_id
WHERE pp.status = 'pending_review' AND is_admin();
GRANT SELECT ON public.partner_admin_review_queue TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_partner(
  p_partner_id uuid, p_decision text, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_current_status text; v_user uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required.';
  END IF;
  IF p_decision NOT IN ('active', 'rejected', 'suspended') THEN
    RAISE EXCEPTION 'Decision must be active, rejected, or suspended.';
  END IF;
  IF nullif(btrim(coalesce(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'A reason is required.';
  END IF;

  SELECT status, user_id INTO v_current_status, v_user FROM partner_profiles WHERE id = p_partner_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'That printing partner no longer exists.';
  END IF;
  IF p_decision IN ('active', 'rejected') AND v_current_status NOT IN ('pending_review', 'suspended') THEN
    RAISE EXCEPTION 'This application has already been decided.';
  END IF;
  IF p_decision = 'suspended' AND v_current_status <> 'active' THEN
    RAISE EXCEPTION 'Only an active printing partner can be suspended.';
  END IF;

  UPDATE partner_profiles
     SET status = p_decision, reviewed_by = auth.uid(), reviewed_at = now(), review_reason = btrim(p_reason)
   WHERE id = p_partner_id;

  INSERT INTO admin_audit_log (actor_id, action, target_table, target_id, reason)
  VALUES (auth.uid(), 'partner_review:' || p_decision, 'partner_profiles', p_partner_id, btrim(p_reason));

  -- A newly approved partner picks up the briefs that are already open.
  IF p_decision = 'active' THEN
    INSERT INTO opportunities (project_id, partner_id)
    SELECT pr.id, p_partner_id
      FROM projects pr
     WHERE pr.status = 'OPEN_FOR_QUOTES'
       AND EXISTS (
         SELECT 1 FROM partner_capabilities pc
          WHERE pc.partner_id = p_partner_id AND pc.category = pr.category)
       AND NOT EXISTS (
         SELECT 1 FROM opportunities o WHERE o.project_id = pr.id AND o.partner_id = p_partner_id);
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_review_partner(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_partner(uuid, text, text) TO authenticated;

-- admin_set_account_status: suspending an account suspends an *active*
-- partner; reactivating it only restores a *suspended* one. It never promotes
-- a pending or rejected application.
CREATE OR REPLACE FUNCTION public.admin_set_account_status(
  p_user_id uuid, p_status text, p_reason text
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required.';
  END IF;
  IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'Status must be active or suspended.';
  END IF;
  IF nullif(btrim(coalesce(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'A reason is required.';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'You cannot suspend your own account.';
  END IF;

  UPDATE profiles SET status = p_status WHERE id = p_user_id;

  IF p_status = 'suspended' THEN
    UPDATE partner_profiles  SET status = 'suspended' WHERE user_id = p_user_id AND status = 'active';
    UPDATE designer_profiles SET status = 'suspended' WHERE user_id = p_user_id AND status = 'active';
  ELSE
    UPDATE partner_profiles  SET status = 'active' WHERE user_id = p_user_id AND status = 'suspended';
    UPDATE designer_profiles SET status = 'active' WHERE user_id = p_user_id AND status = 'suspended';
  END IF;

  INSERT INTO admin_audit_log (actor_id, action, target_table, target_id, reason)
  VALUES (auth.uid(), 'set_account_status:' || p_status, 'profiles', p_user_id, btrim(p_reason));
END;
$$;

-- ===========================================================================
-- 5. Designer private columns (PA-5)
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.my_designer_profile() RETURNS SETOF designer_profiles
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT * FROM designer_profiles WHERE user_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_designer_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_designer_profile() TO authenticated;

-- ===========================================================================
-- 6. Brief access ends when the decision is made (PA-11); INSERTs pin status (PA-17)
-- ===========================================================================

CREATE OR REPLACE FUNCTION public.partner_has_opportunity(p_project_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM opportunities o JOIN projects p ON p.id = o.project_id
     WHERE o.project_id = p_project_id
       AND o.partner_id = public.my_partner_id()
       AND o.status <> 'DECLINED'
       AND p.status = 'OPEN_FOR_QUOTES')
  OR public.partner_has_order(p_project_id);
$$;

CREATE OR REPLACE FUNCTION public.designer_has_opportunity(p_request_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM design_opportunities o JOIN design_requests r ON r.id = o.request_id
     WHERE o.request_id = p_request_id
       AND o.designer_id = public.my_designer_id()
       AND o.status <> 'DECLINED'
       AND r.status = 'OPEN_FOR_PROPOSALS')
  OR public.designer_has_order(p_request_id);
$$;

DROP POLICY IF EXISTS projects_insert_own ON projects;
CREATE POLICY projects_insert_own ON projects
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() AND my_role() = 'customer'
              AND status = 'DRAFT' AND selected_quote_id IS NULL AND submitted_at IS NULL);

DROP POLICY IF EXISTS design_requests_insert_own ON design_requests;
CREATE POLICY design_requests_insert_own ON design_requests
  FOR INSERT TO authenticated
  WITH CHECK (customer_id = auth.uid() AND my_role() = 'customer'
              AND status = 'DRAFT' AND selected_proposal_id IS NULL AND submitted_at IS NULL);

-- ===========================================================================
-- 7. Request counters for the Edge Functions (PA-7)
-- ===========================================================================

-- Edge Functions keep no state between requests, so the chat assistant's
-- per-visitor and site-wide limits are counted here. service_role only.
CREATE TABLE IF NOT EXISTS public.edge_rate_limits (
  key          text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  hits         int NOT NULL DEFAULT 0 CHECK (hits >= 0)
);
ALTER TABLE public.edge_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.edge_rate_limits FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.edge_rate_limits TO service_role;

/* Counts one hit; TRUE while under the limit for this window, FALSE once over. */
CREATE OR REPLACE FUNCTION public.rate_limit_hit(p_key text, p_limit int, p_window_seconds int)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_hits int;
BEGIN
  INSERT INTO edge_rate_limits AS r (key, window_start, hits) VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    hits         = CASE WHEN r.window_start < now() - make_interval(secs => p_window_seconds) THEN 1 ELSE r.hits + 1 END,
    window_start = CASE WHEN r.window_start < now() - make_interval(secs => p_window_seconds) THEN now() ELSE r.window_start END
  RETURNING hits INTO v_hits;
  RETURN v_hits <= p_limit;
END;
$$;
REVOKE ALL ON FUNCTION public.rate_limit_hit(text, int, int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rate_limit_hit(text, int, int) TO service_role;
