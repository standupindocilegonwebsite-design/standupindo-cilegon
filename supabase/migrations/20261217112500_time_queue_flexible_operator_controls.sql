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
    WHERE id = p_performer_id
      AND session_id = p_session_id
    FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Penampil tidak ditemukan pada sesi ini.'; END IF;

    IF v_session.status = 'running'
      AND (
        v_performer.id = v_session.current_performer_id
        OR v_performer.actual_duration_seconds IS NOT NULL
      )
    THEN
      RAISE EXCEPTION 'Saat sesi berjalan, penampil aktif atau yang sudah tampil tidak dapat diedit.';
    END IF;

    UPDATE public.time_queue_performers
    SET komika_id = p_komika_id,
        display_name = trim(p_display_name),
        duration_seconds = p_duration_seconds,
        updated_at = v_now
    WHERE id = p_performer_id
      AND session_id = p_session_id
    RETURNING id INTO v_performer_id;
  END IF;

  UPDATE public.time_queue_sessions
  SET version = version + 1,
      updated_at = v_now
  WHERE id = p_session_id;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (
    p_session_id,
    auth.uid(),
    CASE WHEN p_performer_id IS NULL THEN 'performer_added' ELSE 'performer_updated' END,
    jsonb_build_object('performer_id', v_performer_id)
  );

  RETURN v_performer_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_delete_performer(
  p_session_id uuid,
  p_expected_version bigint,
  p_performer_id uuid
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_session public.time_queue_sessions%ROWTYPE;
  v_performer public.time_queue_performers%ROWTYPE;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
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

  SELECT * INTO v_performer
  FROM public.time_queue_performers
  WHERE id = p_performer_id
    AND session_id = p_session_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Penampil tidak ditemukan pada sesi ini.'; END IF;

  IF v_session.status = 'running'
    AND (
      v_performer.id = v_session.current_performer_id
      OR v_performer.actual_duration_seconds IS NOT NULL
    )
  THEN
    RAISE EXCEPTION 'Saat sesi berjalan, penampil aktif atau yang sudah tampil tidak dapat dihapus.';
  ELSIF v_session.current_performer_id = p_performer_id THEN
    RAISE EXCEPTION 'Penampil aktif tidak dapat dihapus. Pindahkan antrean terlebih dahulu.';
  END IF;

  DELETE FROM public.time_queue_performers
  WHERE id = p_performer_id
    AND session_id = p_session_id;

  UPDATE public.time_queue_sessions
  SET version = version + 1,
      updated_at = v_now
  WHERE id = p_session_id
  RETURNING version INTO v_session.version;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (p_session_id, auth.uid(), 'performer_deleted', jsonb_build_object('performer_id', p_performer_id));

  RETURN v_session.version;
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_reorder_performers(
  p_session_id uuid,
  p_expected_version bigint,
  p_performer_ids uuid[]
)
RETURNS bigint
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_session public.time_queue_sessions%ROWTYPE;
  v_count integer;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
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

  SELECT count(*) INTO v_count
  FROM public.time_queue_performers
  WHERE session_id = p_session_id;

  IF v_count <> cardinality(COALESCE(p_performer_ids, ARRAY[]::uuid[]))
    OR v_count <> (
      SELECT count(DISTINCT performer_id)
      FROM unnest(COALESCE(p_performer_ids, ARRAY[]::uuid[])) performer_id
    )
    OR EXISTS (
      SELECT 1
      FROM unnest(COALESCE(p_performer_ids, ARRAY[]::uuid[])) requested(id)
      WHERE NOT EXISTS (
        SELECT 1
        FROM public.time_queue_performers p
        WHERE p.id = requested.id
          AND p.session_id = p_session_id
      )
    )
  THEN
    RAISE EXCEPTION 'Urutan penampil tidak sesuai dengan antrean sesi.';
  END IF;

  UPDATE public.time_queue_performers p
  SET sort_order = requested.ordinality - 1,
      updated_at = v_now
  FROM unnest(COALESCE(p_performer_ids, ARRAY[]::uuid[]))
    WITH ORDINALITY requested(id, ordinality)
  WHERE p.id = requested.id
    AND p.session_id = p_session_id;

  UPDATE public.time_queue_sessions
  SET version = version + 1,
      updated_at = v_now
  WHERE id = p_session_id
  RETURNING version INTO v_session.version;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action)
  VALUES (p_session_id, auth.uid(), 'performers_reordered');

  RETURN v_session.version;
END;
$$;

CREATE OR REPLACE FUNCTION public.time_queue_play_performer(
  p_session_id uuid,
  p_expected_version bigint,
  p_performer_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_session public.time_queue_sessions%ROWTYPE;
  v_current public.time_queue_performers%ROWTYPE;
  v_target public.time_queue_performers%ROWTYPE;
  v_now timestamptz := clock_timestamp();
  v_details jsonb := '{}'::jsonb;
  v_remaining_ms bigint;
  v_actual_duration_seconds integer;
  v_completed_performer_id uuid;
  v_completed_performer_name text;
  v_planned_duration_seconds integer;
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_session
  FROM public.time_queue_sessions
  WHERE id = p_session_id
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi Time Queue tidak ditemukan.'; END IF;
  IF v_session.archived_at IS NOT NULL THEN
    RAISE EXCEPTION 'Sesi telah diarsipkan.';
  END IF;
  IF v_session.status = 'completed' THEN
    RAISE EXCEPTION 'Buka kembali sesi sebelum memilih penampil.';
  END IF;
  IF v_session.version <> p_expected_version THEN
    RAISE EXCEPTION 'Timer berubah di perangkat lain. Sinkronkan ulang sebelum mencoba lagi.' USING ERRCODE = '40001';
  END IF;
  IF v_session.current_performer_id = p_performer_id THEN
    RAISE EXCEPTION 'Penampil tersebut sudah aktif.';
  END IF;

  SELECT * INTO v_target
  FROM public.time_queue_performers
  WHERE id = p_performer_id
    AND session_id = p_session_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Penampil tidak ditemukan pada sesi ini.';
  END IF;

  IF v_session.current_performer_id IS NOT NULL THEN
    SELECT * INTO v_current
    FROM public.time_queue_performers
    WHERE id = v_session.current_performer_id
      AND session_id = p_session_id
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Penampil aktif tidak ditemukan; sinkronkan sesi sebelum melanjutkan.';
    END IF;
  END IF;

  IF v_session.status IN ('running', 'paused') THEN
    IF v_current.id IS NULL THEN
      RAISE EXCEPTION 'Penampil aktif tidak ditemukan; sinkronkan sesi sebelum melanjutkan.';
    END IF;
    IF v_session.status = 'running' AND v_session.ends_at IS NULL THEN
      RAISE EXCEPTION 'Waktu mulai penampil tidak tersedia; sinkronkan sesi sebelum melanjutkan.';
    END IF;
    IF v_session.status = 'paused' AND v_session.paused_remaining_ms IS NULL THEN
      RAISE EXCEPTION 'Sisa waktu jeda tidak tersedia; sinkronkan sesi sebelum melanjutkan.';
    END IF;

    v_remaining_ms := CASE
      WHEN v_session.status = 'running'
        THEN floor(extract(epoch FROM (v_session.ends_at - v_now)) * 1000)::bigint
      ELSE v_session.paused_remaining_ms
    END;
    v_actual_duration_seconds := GREATEST(
      0,
      round((v_current.duration_seconds::numeric * 1000 - v_remaining_ms) / 1000)::integer
    );
    v_completed_performer_id := v_current.id;
    v_completed_performer_name := v_current.display_name;
    v_planned_duration_seconds := v_current.duration_seconds;

    UPDATE public.time_queue_performers
    SET actual_duration_seconds = v_actual_duration_seconds,
        completed_at = v_now,
        updated_at = v_now
    WHERE id = v_current.id;

    v_details := jsonb_build_object(
      'previous_performer_id', v_current.id,
      'actual_duration_seconds', v_actual_duration_seconds,
      'planned_duration_seconds', v_current.duration_seconds,
      'difference_seconds', v_actual_duration_seconds - v_current.duration_seconds
    );
  END IF;

  UPDATE public.time_queue_performers
  SET actual_duration_seconds = NULL,
      completed_at = NULL,
      updated_at = v_now
  WHERE id = v_target.id;

  UPDATE public.time_queue_sessions
  SET current_performer_id = v_target.id,
      status = 'running',
      ends_at = v_now + v_target.duration_seconds * interval '1 second',
      paused_remaining_ms = NULL,
      pending_start_confirmation = false,
      version = version + 1,
      updated_at = v_now
  WHERE id = p_session_id
  RETURNING * INTO v_session;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (
    p_session_id,
    auth.uid(),
    'performer_started',
    v_details || jsonb_build_object('target_performer_id', v_target.id)
  );

  RETURN jsonb_build_object(
    'session_id', v_session.id,
    'status', v_session.status,
    'current_performer_id', v_session.current_performer_id,
    'ends_at', v_session.ends_at,
    'paused_remaining_ms', v_session.paused_remaining_ms,
    'pending_start_confirmation', v_session.pending_start_confirmation,
    'version', v_session.version,
    'server_now', v_now,
    'performance_result', CASE
      WHEN v_completed_performer_id IS NULL THEN NULL
      ELSE jsonb_build_object(
        'performer_id', v_completed_performer_id,
        'display_name', v_completed_performer_name,
        'actual_duration_seconds', v_actual_duration_seconds,
        'planned_duration_seconds', v_planned_duration_seconds,
        'difference_seconds', v_actual_duration_seconds - v_planned_duration_seconds
      )
    END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.time_queue_play_performer(uuid, bigint, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_play_performer(uuid, bigint, uuid) TO authenticated;
