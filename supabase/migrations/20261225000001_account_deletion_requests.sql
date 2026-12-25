/*
  PrintAir — account deletion requests.

  Google Play requires any app where people create an account to let them ask,
  from inside the app and from a web page, for that account and its data to be
  deleted. This migration adds the request and nothing else: it records who
  asked and when, lets them change their mind, and gives admins a queue.

  It deliberately does NOT erase anything. Erasing an account here is not a
  DELETE: profiles cascades into projects and orders, and the append-only
  ledgers (order_status_events, audit_events, paid payments — security P3)
  refuse deletes by design. Carrying a request out means anonymising the
  person's details while keeping the records other people and the books rely
  on, and that is its own piece of work with its own tests. Until it exists,
  an admin marks a request completed only after doing that by hand.

  Additive only: one new table, three new functions. Nothing existing changes.
*/

CREATE TABLE IF NOT EXISTS account_deletion_requests (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  reason           text CHECK (reason IS NULL OR length(reason) <= 1000),
  status           text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cancelled', 'completed')),
  requested_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at      timestamptz,
  resolved_by      uuid REFERENCES profiles(id) ON DELETE SET NULL,
  resolution_note  text
);

-- One open request per person. History (cancelled, completed) is kept.
CREATE UNIQUE INDEX IF NOT EXISTS uq_account_deletion_requests_pending
  ON account_deletion_requests (user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_account_deletion_requests_queue
  ON account_deletion_requests (status, requested_at);

ALTER TABLE account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON account_deletion_requests FROM PUBLIC, anon, authenticated;
-- Read only, and only your own row (admins: every row). All writes go through the functions below.
GRANT SELECT ON account_deletion_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE ON account_deletion_requests TO service_role;

DROP POLICY IF EXISTS account_deletion_requests_read ON account_deletion_requests;
CREATE POLICY account_deletion_requests_read ON account_deletion_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR is_admin());

-- ---------------------------------------------------------------------------
-- Ask for my account to be deleted. Asking twice returns the request already open.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_account_deletion(p_reason text DEFAULT NULL)
RETURNS account_deletion_requests
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_request account_deletion_requests;
BEGIN
  -- Not assert_active(): a suspended account must still be able to ask to be deleted.
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You need to be signed in to do that.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid()) THEN
    RAISE EXCEPTION 'That account no longer exists.';
  END IF;

  SELECT * INTO v_request FROM account_deletion_requests
   WHERE user_id = auth.uid() AND status = 'pending';
  IF FOUND THEN
    RETURN v_request;
  END IF;

  BEGIN
    INSERT INTO account_deletion_requests (user_id, reason)
    VALUES (auth.uid(), nullif(left(btrim(coalesce(p_reason, '')), 1000), ''))
    RETURNING * INTO v_request;
  EXCEPTION WHEN unique_violation THEN
    -- Two taps at once: the other one won, hand back its row.
    SELECT * INTO v_request FROM account_deletion_requests
     WHERE user_id = auth.uid() AND status = 'pending';
    RETURN v_request;
  END;

  PERFORM audit_event('account_deletion:requested', 'account_deletion_requests', v_request.id::text);
  RETURN v_request;
END;
$$;

-- ---------------------------------------------------------------------------
-- Change my mind, any time before an admin has carried the request out.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cancel_account_deletion() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'You need to be signed in to do that.';
  END IF;

  UPDATE account_deletion_requests
     SET status = 'cancelled', resolved_at = now(), resolved_by = auth.uid()
   WHERE user_id = auth.uid() AND status = 'pending'
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    RAISE EXCEPTION 'There is no deletion request to cancel.';
  END IF;

  PERFORM audit_event('account_deletion:cancelled', 'account_deletion_requests', v_id::text);
END;
$$;

-- ---------------------------------------------------------------------------
-- Admin: record that a request has been carried out. The note says what was done.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_resolve_account_deletion(p_request_id uuid, p_note text)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid;
BEGIN
  IF NOT is_admin() THEN
    RAISE EXCEPTION 'Admin access required.';
  END IF;
  IF nullif(btrim(coalesce(p_note, '')), '') IS NULL THEN
    RAISE EXCEPTION 'A reason is required.';
  END IF;

  UPDATE account_deletion_requests
     SET status = 'completed', resolved_at = now(), resolved_by = auth.uid(), resolution_note = btrim(p_note)
   WHERE id = p_request_id AND status = 'pending'
  RETURNING user_id INTO v_user;

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'That request is no longer waiting.';
  END IF;

  -- Mirrored into the hash-chained audit_events by the trigger on admin_audit_log.
  INSERT INTO admin_audit_log (actor_id, action, target_table, target_id, reason)
  VALUES (auth.uid(), 'account_deletion:completed', 'account_deletion_requests', p_request_id, btrim(p_note));
END;
$$;

REVOKE ALL ON FUNCTION
  public.request_account_deletion(text),
  public.cancel_account_deletion(),
  public.admin_resolve_account_deletion(uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION
  public.request_account_deletion(text),
  public.cancel_account_deletion(),
  public.admin_resolve_account_deletion(uuid, text)
  TO authenticated;
