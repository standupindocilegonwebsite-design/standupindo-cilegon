CREATE OR REPLACE FUNCTION public.time_queue_create_session(
  p_name text,
  p_display_token text,
  p_event_id uuid DEFAULT NULL,
  p_open_mic_id uuid DEFAULT NULL,
  p_next_behavior text DEFAULT 'stop'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.jwt_has_role('admin')
    AND NOT EXISTS (
      SELECT 1
      FROM public.time_queue_session_operators o
      WHERE o.user_id = auth.uid()
    )
  THEN
    RAISE EXCEPTION 'Hanya Admin Penuh atau Operator Time Queue yang dapat membuat sesi.'
      USING ERRCODE = '42501';
  END IF;
  IF p_name IS NULL OR NULLIF(trim(p_name), '') IS NULL OR length(trim(p_name)) > 160 THEN
    RAISE EXCEPTION 'Nama sesi wajib diisi maksimal 160 karakter.';
  END IF;
  IF p_event_id IS NOT NULL AND p_open_mic_id IS NOT NULL THEN
    RAISE EXCEPTION 'Sesi hanya dapat dihubungkan ke Event atau Open Mic, bukan keduanya.';
  END IF;
  IF p_next_behavior IS NULL OR p_next_behavior NOT IN ('stop', 'auto_start', 'confirm') THEN
    RAISE EXCEPTION 'Perilaku Next tidak valid.';
  END IF;
  IF p_display_token IS NULL OR p_display_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Token display tidak valid.';
  END IF;

  INSERT INTO public.time_queue_sessions (name, event_id, open_mic_id, next_behavior, display_token_hash, created_by)
  VALUES (
    trim(p_name),
    p_event_id,
    p_open_mic_id,
    p_next_behavior,
    encode(digest(convert_to(p_display_token, 'UTF8'), 'sha256'), 'hex'),
    auth.uid()
  )
  RETURNING id INTO v_id;

  INSERT INTO public.time_queue_session_operators (session_id, user_id)
  VALUES (v_id, auth.uid());

  INSERT INTO public.time_queue_logs (session_id, actor_id, action)
  VALUES (v_id, auth.uid(), 'session_created');
  RETURN v_id;
END;
$$;
