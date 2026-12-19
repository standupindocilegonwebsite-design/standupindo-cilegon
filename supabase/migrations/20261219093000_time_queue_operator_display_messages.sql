ALTER TABLE public.time_queue_sessions
  ADD COLUMN IF NOT EXISTS display_message_title text,
  ADD COLUMN IF NOT EXISTS display_message_body text,
  ADD COLUMN IF NOT EXISTS display_message_expires_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'time_queue_sessions_display_message_title_length'
      AND conrelid = 'public.time_queue_sessions'::regclass
  ) THEN
    ALTER TABLE public.time_queue_sessions
      ADD CONSTRAINT time_queue_sessions_display_message_title_length
      CHECK (display_message_title IS NULL OR length(trim(display_message_title)) BETWEEN 1 AND 80);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'time_queue_sessions_display_message_body_length'
      AND conrelid = 'public.time_queue_sessions'::regclass
  ) THEN
    ALTER TABLE public.time_queue_sessions
      ADD CONSTRAINT time_queue_sessions_display_message_body_length
      CHECK (display_message_body IS NULL OR length(trim(display_message_body)) <= 280);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'time_queue_sessions_display_message_requires_title'
      AND conrelid = 'public.time_queue_sessions'::regclass
  ) THEN
    ALTER TABLE public.time_queue_sessions
      ADD CONSTRAINT time_queue_sessions_display_message_requires_title
      CHECK (display_message_title IS NOT NULL OR (display_message_body IS NULL AND display_message_expires_at IS NULL));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_set_display_message(
  p_session_id uuid,
  p_expected_version bigint,
  p_title text,
  p_body text,
  p_duration_seconds integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_session public.time_queue_sessions%ROWTYPE;
  v_title text;
  v_body text;
  v_now timestamptz;
  v_expires_at timestamptz;
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session
  FROM public.time_queue_sessions
  WHERE id = p_session_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi Time Queue tidak ditemukan.'; END IF;
  IF v_session.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Sesi telah diarsipkan.'; END IF;
  IF p_expected_version IS NULL OR v_session.version <> p_expected_version THEN
    RAISE EXCEPTION 'Sesi berubah di perangkat lain. Sinkronkan ulang sebelum mencoba lagi.' USING ERRCODE = '40001';
  END IF;

  IF p_title IS NULL THEN
    IF p_body IS NOT NULL OR p_duration_seconds IS NOT NULL THEN
      RAISE EXCEPTION 'Perintah hapus cue tidak valid.';
    END IF;
  ELSE
    v_title := NULLIF(trim(p_title), '');
    v_body := NULLIF(trim(p_body), '');
    IF v_title IS NULL OR length(v_title) > 80 THEN
      RAISE EXCEPTION 'Judul cue wajib diisi maksimal 80 karakter.';
    END IF;
    IF length(COALESCE(v_body, '')) > 280 THEN
      RAISE EXCEPTION 'Pesan cue maksimal 280 karakter.';
    END IF;
    IF p_duration_seconds IS NOT NULL AND p_duration_seconds NOT IN (5, 10, 30) THEN
      RAISE EXCEPTION 'Durasi cue tidak valid.';
    END IF;
  END IF;

  v_now := clock_timestamp();
  IF p_title IS NOT NULL AND p_duration_seconds IS NOT NULL THEN
    v_expires_at := v_now + make_interval(secs => p_duration_seconds);
  END IF;

  UPDATE public.time_queue_sessions
  SET display_message_title = v_title,
      display_message_body = v_body,
      display_message_expires_at = v_expires_at,
      version = version + 1,
      updated_at = v_now
  WHERE id = p_session_id
  RETURNING * INTO v_session;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (
    p_session_id,
    auth.uid(),
    CASE WHEN p_title IS NULL THEN 'display_message_cleared' ELSE 'display_message_set' END,
    jsonb_build_object('expires_at', v_expires_at)
  );

  RETURN jsonb_build_object(
    'server_now', v_now,
    'version', v_session.version,
    'display_message_expires_at', v_session.display_message_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_display_snapshot(p_display_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_snapshot jsonb;
  v_token_hash text;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_display_token IS NULL OR p_display_token !~ '^[0-9a-f]{64}$' THEN
    RETURN NULL;
  END IF;
  v_token_hash := encode(digest(convert_to(p_display_token, 'UTF8'), 'sha256'), 'hex');

  SELECT jsonb_build_object(
    'server_now', v_now,
    'session', jsonb_build_object(
      'id', s.id,
      'name', s.name,
      'status', s.status,
      'next_behavior', s.next_behavior,
      'current_performer_id', s.current_performer_id,
      'ends_at', s.ends_at,
      'paused_remaining_ms', s.paused_remaining_ms,
      'pending_start_confirmation', s.pending_start_confirmation,
      'warning_intervals_seconds', s.warning_intervals_seconds,
      'critical_threshold_seconds', s.critical_threshold_seconds,
      'version', s.version,
      'display_message_title', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_title END,
      'display_message_body', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_body END,
      'display_message_expires_at', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_expires_at END
    ),
    'performers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'display_name', p.display_name,
        'sort_order', p.sort_order,
        'duration_seconds', p.duration_seconds
      ) ORDER BY p.sort_order, p.created_at, p.id)
      FROM public.time_queue_performers p
      WHERE p.session_id = s.id
    ), '[]'::jsonb)
  )
  INTO v_snapshot
  FROM public.time_queue_sessions s
  WHERE s.display_token_hash = v_token_hash
    AND s.display_token_revoked_at IS NULL
    AND s.archived_at IS NULL;

  RETURN v_snapshot;
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_operator_snapshot(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_snapshot jsonb;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'server_now', v_now,
    'session', jsonb_build_object(
      'id', s.id,
      'name', s.name,
      'event_id', s.event_id,
      'open_mic_id', s.open_mic_id,
      'status', s.status,
      'next_behavior', s.next_behavior,
      'current_performer_id', s.current_performer_id,
      'ends_at', s.ends_at,
      'paused_remaining_ms', s.paused_remaining_ms,
      'pending_start_confirmation', s.pending_start_confirmation,
      'warning_intervals_seconds', s.warning_intervals_seconds,
      'critical_threshold_seconds', s.critical_threshold_seconds,
      'version', s.version,
      'created_by', s.created_by,
      'archived_at', s.archived_at,
      'created_at', s.created_at,
      'updated_at', s.updated_at,
      'display_message_title', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_title END,
      'display_message_body', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_body END,
      'display_message_expires_at', CASE WHEN s.display_message_expires_at IS NULL OR s.display_message_expires_at > v_now THEN s.display_message_expires_at END
    ),
    'performers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', p.id,
        'session_id', p.session_id,
        'komika_id', p.komika_id,
        'display_name', p.display_name,
        'sort_order', p.sort_order,
        'duration_seconds', p.duration_seconds,
        'actual_duration_seconds', p.actual_duration_seconds,
        'completed_at', p.completed_at,
        'created_at', p.created_at,
        'updated_at', p.updated_at
      ) ORDER BY p.sort_order, p.created_at, p.id)
      FROM public.time_queue_performers p
      WHERE p.session_id = s.id
    ), '[]'::jsonb)
  )
  INTO v_snapshot
  FROM public.time_queue_sessions s
  WHERE s.id = p_session_id;

  RETURN v_snapshot;
END;
$$;

REVOKE ALL ON FUNCTION public.time_queue_set_display_message(uuid, bigint, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_set_display_message(uuid, bigint, text, text, integer) TO authenticated;
