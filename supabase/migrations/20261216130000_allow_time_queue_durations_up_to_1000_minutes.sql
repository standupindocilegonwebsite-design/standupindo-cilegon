ALTER TABLE public.time_queue_performers
  DROP CONSTRAINT IF EXISTS time_queue_performers_duration_seconds_check;

ALTER TABLE public.time_queue_performers
  ADD CONSTRAINT time_queue_performers_duration_seconds_check
  CHECK (duration_seconds BETWEEN 1 AND 60000);

CREATE OR REPLACE FUNCTION public.time_queue_save_performer(
  p_session_id uuid,
  p_expected_version bigint,
  p_performer_id uuid,
  p_display_name text,
  p_duration_seconds integer,
  p_komika_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_session public.time_queue_sessions%ROWTYPE;
  v_performer public.time_queue_performers%ROWTYPE;
  v_current public.time_queue_performers%ROWTYPE;
  v_performer_id uuid;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
  END IF;
  IF p_display_name IS NULL OR NULLIF(trim(p_display_name), '') IS NULL OR length(trim(p_display_name)) > 160 THEN
    RAISE EXCEPTION 'Nama penampil wajib diisi maksimal 160 karakter.';
  END IF;
  IF p_duration_seconds NOT BETWEEN 1 AND 60000 THEN
    RAISE EXCEPTION 'Durasi harus antara 1 detik dan 1000 menit.';
  END IF;

  SELECT * INTO v_session
  FROM public.time_queue_sessions
  WHERE id = p_session_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi Time Queue tidak ditemukan.'; END IF;
  IF v_session.version <> p_expected_version THEN
    RAISE EXCEPTION 'Sesi berubah di perangkat lain. Muat ulang sebelum menyimpan.' USING ERRCODE = '40001';
  END IF;
  IF v_session.status = 'completed' OR v_session.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Buka kembali sesi sebelum mengubah antrean.';
  END IF;

  IF p_performer_id IS NULL THEN
    INSERT INTO public.time_queue_performers (session_id, komika_id, display_name, sort_order, duration_seconds)
    VALUES (
      p_session_id,
      p_komika_id,
      trim(p_display_name),
      COALESCE((SELECT max(sort_order) + 1 FROM public.time_queue_performers WHERE session_id = p_session_id), 0),
      p_duration_seconds
    )
    RETURNING id INTO v_performer_id;
  ELSE
    SELECT * INTO v_performer
    FROM public.time_queue_performers
    WHERE id = p_performer_id AND session_id = p_session_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Penampil tidak ditemukan pada sesi ini.'; END IF;

    IF v_session.status = 'running' THEN
      IF v_session.current_performer_id IS NULL THEN
        RAISE EXCEPTION 'Penampil aktif tidak ditemukan; sinkronkan sesi sebelum mengubah antrean.';
      END IF;
      SELECT * INTO v_current
      FROM public.time_queue_performers
      WHERE id = v_session.current_performer_id AND session_id = p_session_id;
      IF NOT FOUND OR (v_performer.sort_order, v_performer.created_at, v_performer.id)
        <= (v_current.sort_order, v_current.created_at, v_current.id) THEN
        RAISE EXCEPTION 'Saat sesi berjalan, hanya penampil yang belum tampil yang dapat diedit.';
      END IF;
    END IF;

    UPDATE public.time_queue_performers
    SET komika_id = p_komika_id,
        display_name = trim(p_display_name),
        duration_seconds = p_duration_seconds,
        updated_at = v_now
    WHERE id = p_performer_id AND session_id = p_session_id
    RETURNING id INTO v_performer_id;
  END IF;

  UPDATE public.time_queue_sessions
  SET version = version + 1, updated_at = v_now
  WHERE id = p_session_id;
  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (p_session_id, auth.uid(), CASE WHEN p_performer_id IS NULL THEN 'performer_added' ELSE 'performer_updated' END, jsonb_build_object('performer_id', v_performer_id));
  RETURN v_performer_id;
END;
$$;
