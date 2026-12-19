ALTER TABLE public.time_queue_sessions
  DROP CONSTRAINT IF EXISTS time_queue_sessions_display_message_requires_title;

ALTER TABLE public.time_queue_sessions
  ADD CONSTRAINT time_queue_sessions_display_message_requires_content
  CHECK (
    display_message_title IS NOT NULL
    OR display_message_body IS NOT NULL
    OR display_message_expires_at IS NULL
  );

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
  v_is_clear boolean;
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

  v_is_clear := p_title IS NULL AND p_body IS NULL AND p_duration_seconds IS NULL;
  IF NOT v_is_clear THEN
    v_title := NULLIF(trim(COALESCE(p_title, '')), '');
    v_body := NULLIF(trim(COALESCE(p_body, '')), '');
    IF v_title IS NULL AND v_body IS NULL THEN
      RAISE EXCEPTION 'Isi judul atau pesan cue sebelum mengirim.';
    END IF;
    IF length(COALESCE(v_title, '')) > 80 THEN
      RAISE EXCEPTION 'Judul cue maksimal 80 karakter.';
    END IF;
    IF length(COALESCE(v_body, '')) > 280 THEN
      RAISE EXCEPTION 'Pesan cue maksimal 280 karakter.';
    END IF;
    IF p_duration_seconds IS NOT NULL AND p_duration_seconds NOT IN (5, 10, 30) THEN
      RAISE EXCEPTION 'Durasi cue tidak valid.';
    END IF;
  END IF;

  v_now := clock_timestamp();
  IF NOT v_is_clear AND p_duration_seconds IS NOT NULL THEN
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
    CASE WHEN v_is_clear THEN 'display_message_cleared' ELSE 'display_message_set' END,
    jsonb_build_object('expires_at', v_expires_at)
  );

  RETURN jsonb_build_object(
    'server_now', v_now,
    'version', v_session.version,
    'display_message_expires_at', v_session.display_message_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.time_queue_set_display_message(uuid, bigint, text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_set_display_message(uuid, bigint, text, text, integer) TO authenticated;
