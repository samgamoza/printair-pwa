-- ============================================================================
-- Security slice P4 (2026-10-07 audit: PA-14, PA-18 and the client/edge list)
--
-- 1. email_exists() is throttled: 10 checks per address per hour and 120 per
--    minute site-wide, counted with the P1 limiter. Over the limit it answers
--    FALSE (the sign-up path), so the screen keeps working and nobody can walk
--    a list of addresses through it.
-- 2. The public portfolio bucket only lists files of ACTIVE designers (the
--    owner and admins still see everything); pending and rejected applicants'
--    uploads are no longer public.
-- 3. Public (anon) readers of reviews no longer get the reviewer's account id
--    or the moderation reason; signed-in readers are unchanged.
--
-- Safe to re-run.
-- ============================================================================

-- 1. email_exists throttle (PA-14) ------------------------------------------
CREATE OR REPLACE FUNCTION public.email_exists(p_email text) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE v_email text := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF v_email = '' OR length(v_email) > 254 THEN RETURN false; END IF;
  -- One address: 10 looks an hour. Everyone: 120 a minute. Keys are hashed so
  -- the limiter table never stores addresses.
  IF NOT rate_limit_hit('email_exists:' || encode(sha256(convert_to(v_email, 'utf8')), 'hex'), 10, 3600)
     OR NOT rate_limit_hit('email_exists:all', 120, 60) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = v_email);
END;
$$;
-- (VOLATILE, not STABLE as before: the limiter writes.)
REVOKE ALL ON FUNCTION public.email_exists(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.email_exists(text) TO anon, authenticated;

-- 2. Portfolio bucket (PA-18) ----------------------------------------------
DROP POLICY IF EXISTS designer_portfolio_read ON storage.objects;
CREATE POLICY designer_portfolio_read ON storage.objects
  FOR SELECT TO anon, authenticated
  USING (
    bucket_id = 'designer-portfolio'
    AND (
      EXISTS (
        SELECT 1 FROM public.designer_profiles dp
         WHERE dp.id::text = split_part(name, '/', 1) AND dp.status = 'active'
      )
      OR (auth.uid() IS NOT NULL AND nullif(split_part(name, '/', 1), '')::uuid = public.my_designer_id())
      OR public.is_admin()
    )
  );

-- 3. Reviews: no reviewer id for the public (PA-18) ------------------------
REVOKE SELECT ON public.reviews FROM anon;
GRANT SELECT (id, order_id, project_id, partner_id, rating, comment, would_work_again, hidden, created_at) ON public.reviews TO anon;
REVOKE SELECT ON public.design_reviews FROM anon;
GRANT SELECT (id, order_id, request_id, designer_id, rating, comment, would_work_again, hidden, created_at) ON public.design_reviews TO anon;
