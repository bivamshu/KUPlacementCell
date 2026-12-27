-- Launch readiness: verification documents, admin workflows, password reset,
-- chat/dashboard read models, and RLS hardening.
-- Idempotent. Apply after all Phase 2-5 migrations.

-- ---------------------------------------------------------------------
-- 1. Company verification
-- ---------------------------------------------------------------------

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS verification_note TEXT,
  ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE;

-- file_url keeps holding legacy external links; new uploads use storage_path.
ALTER TABLE public.company_verification_requests
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS file_name TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'company-documents',
  'company-documents',
  false,
  10485760,
  ARRAY['application/pdf', 'image/jpeg', 'image/png']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Mirror account suspension onto companies so job queries need no extra join.
CREATE OR REPLACE FUNCTION public.sync_company_suspension()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  UPDATE public.companies SET suspended = (NEW.status <> 'active') WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_sync_company_suspension ON public.users;
CREATE TRIGGER trg_users_sync_company_suspension
AFTER UPDATE OF status ON public.users
FOR EACH ROW EXECUTE FUNCTION public.sync_company_suspension();

UPDATE public.companies c
SET suspended = TRUE
FROM public.users u
WHERE u.id = c.id AND u.status <> 'active' AND NOT c.suspended;

-- ---------------------------------------------------------------------
-- 2. Admin audit log, reports, password reset
-- ---------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.users (id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  -- Not foreign keys: the log must outlive the row it describes.
  target_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created_at
  ON public.admin_audit_logs (created_at DESC);

ALTER TABLE public.reports
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports (status, created_at);

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id
  ON public.password_reset_tokens (user_id, created_at DESC);

-- No policies on purpose: only the service role may touch these.
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.password_reset_tokens ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 3. Hot-path indexes
-- ---------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_messages_conversation_sent
  ON public.messages (conversation_id, sent_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_unread
  ON public.messages (conversation_id, sender_id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at
  ON public.analytics_events (created_at);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON public.users (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_open_created_at
  ON public.jobs (created_at DESC) WHERE status = 'open';

-- ---------------------------------------------------------------------
-- 4. Discover feed: exclusion happens in SQL so it scales with swipe history
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_open_jobs(
  p_student_id UUID DEFAULT NULL,
  p_q TEXT DEFAULT NULL,
  p_job_type TEXT DEFAULT NULL,
  p_location TEXT DEFAULT NULL,
  p_min_cgpa NUMERIC DEFAULT NULL,
  p_limit INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS SETOF public.jobs
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT j.*
  FROM public.jobs j
  JOIN public.companies c ON c.id = j.company_id
  WHERE j.status = 'open'
    AND c.verification_status = 'approved'
    AND NOT c.suspended
    AND (p_job_type IS NULL OR j.job_type = p_job_type)
    AND (p_location IS NULL OR position(lower(p_location) IN lower(coalesce(j.location, ''))) > 0)
    AND (
      p_q IS NULL
      OR position(lower(p_q) IN lower(j.title)) > 0
      OR position(lower(p_q) IN lower(j.description)) > 0
      OR position(lower(p_q) IN lower(c.company_name)) > 0
    )
    AND (p_min_cgpa IS NULL OR j.min_cgpa IS NULL OR j.min_cgpa <= p_min_cgpa)
    AND (
      p_student_id IS NULL
      OR NOT EXISTS (
        SELECT 1 FROM public.swipes s
        WHERE s.student_id = p_student_id AND s.job_id = j.id
      )
    )
  ORDER BY j.created_at DESC, j.id
  LIMIT p_limit OFFSET p_offset;
$$;

-- ---------------------------------------------------------------------
-- 5. Chat read model
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.list_conversations(
  p_user_id UUID,
  p_conversation_id UUID DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  match_id UUID,
  created_at TIMESTAMPTZ,
  job_id UUID,
  job_title TEXT,
  job_status TEXT,
  student_id UUID,
  student_name TEXT,
  student_avatar_url TEXT,
  company_id UUID,
  company_name TEXT,
  company_logo_url TEXT,
  last_message JSONB,
  unread_count BIGINT
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT
    c.id, c.match_id, c.created_at,
    j.id, j.title, j.status,
    s.id, s.full_name, s.profile_picture_url,
    co.id, co.company_name, co.logo_url,
    to_jsonb(lm.*),
    (
      SELECT count(*) FROM public.messages u
      WHERE u.conversation_id = c.id AND u.sender_id <> p_user_id AND u.read_at IS NULL
    )
  FROM public.conversations c
  JOIN public.matches m ON m.id = c.match_id
  JOIN public.jobs j ON j.id = m.job_id
  JOIN public.students s ON s.id = m.student_id
  JOIN public.companies co ON co.id = m.company_id
  LEFT JOIN LATERAL (
    SELECT x.id, x.conversation_id, x.sender_id, x.content, x.sent_at, x.read_at
    FROM public.messages x
    WHERE x.conversation_id = c.id
    ORDER BY x.sent_at DESC, x.id DESC
    LIMIT 1
  ) lm ON TRUE
  WHERE (m.student_id = p_user_id OR m.company_id = p_user_id)
    AND (p_conversation_id IS NULL OR c.id = p_conversation_id)
  ORDER BY coalesce(lm.sent_at, c.created_at) DESC;
$$;

-- Give every existing match a thread, so matches made before chat can talk.
INSERT INTO public.conversations (match_id)
SELECT m.id FROM public.matches m
ON CONFLICT (match_id) DO NOTHING;

-- ---------------------------------------------------------------------
-- 6. Dashboards
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.unread_message_count(p_user_id UUID)
RETURNS BIGINT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT count(*)
  FROM public.messages msg
  JOIN public.conversations c ON c.id = msg.conversation_id
  JOIN public.matches m ON m.id = c.match_id
  WHERE (m.student_id = p_user_id OR m.company_id = p_user_id)
    AND msg.sender_id <> p_user_id
    AND msg.read_at IS NULL;
$$;

CREATE OR REPLACE FUNCTION public.student_dashboard(p_student_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'resume_score', (
      SELECT ra.ats_score
      FROM public.students s
      JOIN public.resume_analysis ra ON ra.resume_id = s.resume_id
      WHERE s.id = p_student_id AND ra.status = 'completed'
      ORDER BY ra.analyzed_at DESC
      LIMIT 1
    ),
    'match_count', (SELECT count(*) FROM public.matches WHERE student_id = p_student_id),
    'liked_count', (
      SELECT count(*) FROM public.swipes
      WHERE student_id = p_student_id AND direction = 'right'
    ),
    'saved_count', (SELECT count(*) FROM public.saved_jobs WHERE student_id = p_student_id),
    'unread_messages', public.unread_message_count(p_student_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.company_dashboard(p_company_id UUID)
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'open_jobs', (SELECT count(*) FROM public.jobs WHERE company_id = p_company_id AND status = 'open'),
    'draft_jobs', (SELECT count(*) FROM public.jobs WHERE company_id = p_company_id AND status = 'draft'),
    'interested_students', (
      SELECT count(*) FROM public.swipes
      WHERE company_id = p_company_id AND direction = 'right'
    ),
    'match_count', (SELECT count(*) FROM public.matches WHERE company_id = p_company_id),
    'unread_messages', public.unread_message_count(p_company_id),
    'jobs', coalesce((
      SELECT jsonb_agg(to_jsonb(t.*) ORDER BY t.created_at DESC)
      FROM (
        SELECT j.id, j.title, j.status, j.created_at,
          (SELECT count(*) FROM public.swipes s
            WHERE s.job_id = j.id AND s.direction = 'right') AS interested,
          (SELECT count(*) FROM public.matches m WHERE m.job_id = j.id) AS matched
        FROM public.jobs j
        WHERE j.company_id = p_company_id AND j.status <> 'draft'
        ORDER BY j.created_at DESC
        LIMIT 5
      ) t
    ), '[]'::jsonb)
  );
$$;

CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS JSONB
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'students', (SELECT count(*) FROM public.users WHERE role = 'STUDENT'),
    'companies', (SELECT count(*) FROM public.users WHERE role = 'COMPANY'),
    'pending_companies', (SELECT count(*) FROM public.companies WHERE verification_status = 'pending'),
    'suspended_users', (SELECT count(*) FROM public.users WHERE status = 'suspended'),
    'open_jobs', (SELECT count(*) FROM public.jobs WHERE status = 'open'),
    'likes', (SELECT count(*) FROM public.swipes WHERE direction = 'right'),
    'matches', (SELECT count(*) FROM public.matches),
    'messages', (SELECT count(*) FROM public.messages),
    'open_reports', (SELECT count(*) FROM public.reports WHERE status = 'open'),
    'top_skills', coalesce((
      SELECT jsonb_agg(jsonb_build_object('name', t.name, 'count', t.n) ORDER BY t.n DESC, t.name)
      FROM (
        SELECT sk.name, count(*) AS n
        FROM public.student_skills ss
        JOIN public.skills sk ON sk.id = ss.skill_id
        GROUP BY sk.name
        ORDER BY n DESC, sk.name
        LIMIT 8
      ) t
    ), '[]'::jsonb)
  );
$$;

-- Days are calendar days in Nepal, where every user of the platform is.
CREATE OR REPLACE FUNCTION public.admin_daily_activity(p_days INTEGER DEFAULT 30)
RETURNS TABLE (
  day DATE,
  signups BIGINT,
  active_users BIGINT,
  likes BIGINT,
  matches BIGINT,
  messages BIGINT
)
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  WITH bounds AS (
    SELECT (now() AT TIME ZONE 'Asia/Kathmandu')::date AS today
  ),
  days AS (
    SELECT generate_series(b.today - (p_days - 1), b.today, interval '1 day')::date AS day
    FROM bounds b
  ),
  since AS (
    SELECT (min(day)::timestamp AT TIME ZONE 'Asia/Kathmandu') AS ts FROM days
  ),
  u AS (
    SELECT (created_at AT TIME ZONE 'Asia/Kathmandu')::date AS d, count(*) AS n
    FROM public.users, since WHERE created_at >= since.ts GROUP BY 1
  ),
  a AS (
    SELECT (created_at AT TIME ZONE 'Asia/Kathmandu')::date AS d, count(DISTINCT user_id) AS n
    FROM public.analytics_events, since WHERE created_at >= since.ts GROUP BY 1
  ),
  l AS (
    SELECT (swiped_at AT TIME ZONE 'Asia/Kathmandu')::date AS d, count(*) AS n
    FROM public.swipes, since WHERE swiped_at >= since.ts AND direction = 'right' GROUP BY 1
  ),
  m AS (
    SELECT (matched_at AT TIME ZONE 'Asia/Kathmandu')::date AS d, count(*) AS n
    FROM public.matches, since WHERE matched_at >= since.ts GROUP BY 1
  ),
  g AS (
    SELECT (sent_at AT TIME ZONE 'Asia/Kathmandu')::date AS d, count(*) AS n
    FROM public.messages, since WHERE sent_at >= since.ts GROUP BY 1
  )
  SELECT days.day,
    coalesce(u.n, 0), coalesce(a.n, 0), coalesce(l.n, 0), coalesce(m.n, 0), coalesce(g.n, 0)
  FROM days
  LEFT JOIN u ON u.d = days.day
  LEFT JOIN a ON a.d = days.day
  LEFT JOIN l ON l.d = days.day
  LEFT JOIN m ON m.d = days.day
  LEFT JOIN g ON g.d = days.day
  ORDER BY days.day;
$$;

-- ---------------------------------------------------------------------
-- 7. Admin mutations: the change and its audit row commit together
-- ---------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.admin_review_company(
  p_admin_id UUID,
  p_company_id UUID,
  p_status TEXT,
  p_note TEXT DEFAULT NULL
)
RETURNS SETOF public.companies
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  updated public.companies;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'invalid review status %', p_status;
  END IF;

  UPDATE public.companies
  SET verification_status = p_status,
      verified_at = CASE WHEN p_status = 'approved' THEN now() ELSE NULL END,
      verification_note = CASE WHEN p_status = 'rejected' THEN p_note ELSE NULL END
  WHERE id = p_company_id
  RETURNING * INTO updated;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  UPDATE public.company_verification_requests
  SET status = p_status, reviewed_at = now()
  WHERE company_id = p_company_id AND status = 'pending';

  INSERT INTO public.notifications (user_id, type, payload)
  VALUES (p_company_id, 'verification', jsonb_build_object('status', p_status, 'note', p_note));

  INSERT INTO public.admin_audit_logs (admin_id, action, target_id, details)
  VALUES (p_admin_id, 'company.' || p_status, p_company_id,
    jsonb_build_object('company_name', updated.company_name, 'note', p_note));

  RETURN NEXT updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_status(
  p_admin_id UUID,
  p_user_id UUID,
  p_status TEXT,
  p_reason TEXT DEFAULT NULL
)
RETURNS SETOF public.users
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  updated public.users;
BEGIN
  IF p_status NOT IN ('active', 'suspended') THEN
    RAISE EXCEPTION 'invalid user status %', p_status;
  END IF;

  -- Admin accounts are never changed from inside the app.
  UPDATE public.users SET status = p_status
  WHERE id = p_user_id AND role <> 'ADMIN'
  RETURNING * INTO updated;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF p_status = 'suspended' THEN
    -- Cascades to refresh_tokens, so access ends immediately.
    DELETE FROM public.sessions WHERE user_id = p_user_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_id, details)
  VALUES (p_admin_id, 'user.' || p_status, p_user_id,
    jsonb_build_object('email', updated.email, 'reason', p_reason));

  RETURN NEXT updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_resolve_report(
  p_admin_id UUID,
  p_report_id UUID,
  p_status TEXT
)
RETURNS SETOF public.reports
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  updated public.reports;
BEGIN
  IF p_status NOT IN ('reviewed', 'dismissed') THEN
    RAISE EXCEPTION 'invalid report status %', p_status;
  END IF;

  UPDATE public.reports SET status = p_status, reviewed_at = now()
  WHERE id = p_report_id
  RETURNING * INTO updated;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_id, details)
  VALUES (p_admin_id, 'report.' || p_status, p_report_id,
    jsonb_build_object('target_user_id', updated.target_user_id));

  RETURN NEXT updated;
END;
$$;

-- ---------------------------------------------------------------------
-- 8. Security hardening
--
-- Every write goes through the API's service role, which enforces the business
-- rules (KU email, company approval, match-before-chat). The policies below let
-- anyone holding the public anon key skip those rules, e.g. a company setting
-- its own verification_status to 'approved'. Reads stay limited to own rows.
-- ---------------------------------------------------------------------

DROP POLICY IF EXISTS "Companies can manage their own profile" ON public.companies;
DROP POLICY IF EXISTS "Companies can view their own profile" ON public.companies;
CREATE POLICY "Companies can view their own profile"
  ON public.companies FOR SELECT USING (auth.uid() = id);

DROP POLICY IF EXISTS "Companies manage their own jobs" ON public.jobs;
DROP POLICY IF EXISTS "Companies can view their own jobs" ON public.jobs;
CREATE POLICY "Companies can view their own jobs"
  ON public.jobs FOR SELECT USING (auth.uid() = company_id);

DROP POLICY IF EXISTS "Companies manage their verification requests" ON public.company_verification_requests;
DROP POLICY IF EXISTS "Companies can view their verification requests" ON public.company_verification_requests;
CREATE POLICY "Companies can view their verification requests"
  ON public.company_verification_requests FOR SELECT USING (auth.uid() = company_id);

DROP POLICY IF EXISTS "Students manage their own resumes" ON public.resumes;
DROP POLICY IF EXISTS "Students can view their own resumes" ON public.resumes;
CREATE POLICY "Students can view their own resumes"
  ON public.resumes FOR SELECT USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage their own skill links" ON public.student_skills;
DROP POLICY IF EXISTS "Students can view their own skill links" ON public.student_skills;
CREATE POLICY "Students can view their own skill links"
  ON public.student_skills FOR SELECT USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage their own swipes" ON public.swipes;
DROP POLICY IF EXISTS "Students can view their own swipes" ON public.swipes;
CREATE POLICY "Students can view their own swipes"
  ON public.swipes FOR SELECT USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students manage their own saved jobs" ON public.saved_jobs;
DROP POLICY IF EXISTS "Students can view their own saved jobs" ON public.saved_jobs;
CREATE POLICY "Students can view their own saved jobs"
  ON public.saved_jobs FOR SELECT USING (auth.uid() = student_id);

DROP POLICY IF EXISTS "Students can update their own profile" ON public.students;
DROP POLICY IF EXISTS "Students can insert their own profile" ON public.students;
DROP POLICY IF EXISTS "Students can insert analysis for their own resumes" ON public.resume_analysis;
DROP POLICY IF EXISTS "Only conversation participants can send messages" ON public.messages;
DROP POLICY IF EXISTS "Participants can update messages in their conversations" ON public.messages;
DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
DROP POLICY IF EXISTS "Users can file reports" ON public.reports;
DROP POLICY IF EXISTS "Users can insert their own analytics events" ON public.analytics_events;

-- Supabase grants EXECUTE on new functions to anon/authenticated by default.
-- register_* are SECURITY DEFINER, so that also bypassed the KU email check.
DO $$
DECLARE
  fn TEXT;
BEGIN
  FOREACH fn IN ARRAY ARRAY[
    'public.register_student_profile(uuid, text, text, text)',
    'public.register_company_profile(uuid, text, text, text, boolean)',
    'public.sync_company_suspension()',
    'public.list_open_jobs(uuid, text, text, text, numeric, integer, integer)',
    'public.list_conversations(uuid, uuid)',
    'public.unread_message_count(uuid)',
    'public.student_dashboard(uuid)',
    'public.company_dashboard(uuid)',
    'public.admin_overview()',
    'public.admin_daily_activity(integer)',
    'public.admin_review_company(uuid, uuid, text, text)',
    'public.admin_set_user_status(uuid, uuid, text, text)',
    'public.admin_resolve_report(uuid, uuid, text)'
  ]
  LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION %s FROM PUBLIC, anon, authenticated', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role', fn);
  END LOOP;
END $$;
