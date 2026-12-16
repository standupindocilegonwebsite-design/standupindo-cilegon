ALTER TABLE public.time_queue_performers
  ADD COLUMN IF NOT EXISTS actual_duration_seconds integer
    CHECK (actual_duration_seconds IS NULL OR actual_duration_seconds >= 0),
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE OR REPLACE FUNCTION public.time_queue_clear_result_on_duration_change()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.duration_seconds IS DISTINCT FROM OLD.duration_seconds THEN
    NEW.actual_duration_seconds := NULL;
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS time_queue_clear_result_on_duration_change
  ON public.time_queue_performers;
CREATE TRIGGER time_queue_clear_result_on_duration_change
  BEFORE UPDATE OF duration_seconds ON public.time_queue_performers
  FOR EACH ROW
  EXECUTE FUNCTION public.time_queue_clear_result_on_duration_change();

CREATE OR REPLACE FUNCTION public.time_queue_control(
  p_session_id uuid,
  p_expected_version bigint,
  p_action text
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
  IF p_action IS NULL OR p_action NOT IN ('start', 'pause', 'reset', 'stop', 'next', 'previous', 'complete') THEN
    RAISE EXCEPTION 'Perintah timer tidak valid.';
  END IF;

  SELECT * INTO v_session FROM public.time_queue_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Sesi Time Queue tidak ditemukan.'; END IF;
  IF v_session.archived_at IS NOT NULL THEN RAISE EXCEPTION 'Sesi telah diarsipkan.'; END IF;
  IF v_session.version <> p_expected_version THEN
    RAISE EXCEPTION 'Timer berubah di perangkat lain. Sinkronkan ulang sebelum mencoba lagi.' USING ERRCODE = '40001';
  END IF;

  IF v_session.current_performer_id IS NOT NULL THEN
    SELECT * INTO v_current
    FROM public.time_queue_performers
    WHERE id = v_session.current_performer_id AND session_id = p_session_id;
  END IF;

  IF p_action = 'start' THEN
    IF v_session.status IN ('running', 'completed') THEN RAISE EXCEPTION 'Timer tidak dapat dimulai dari status saat ini.'; END IF;
    IF v_current.id IS NULL THEN
      SELECT * INTO v_current FROM public.time_queue_performers
      WHERE session_id = p_session_id ORDER BY sort_order, created_at LIMIT 1;
    END IF;
    IF v_current.id IS NULL THEN RAISE EXCEPTION 'Tambahkan minimal satu penampil sebelum memulai timer.'; END IF;
    IF v_session.status <> 'paused' THEN
      UPDATE public.time_queue_performers
      SET actual_duration_seconds = NULL, completed_at = NULL, updated_at = v_now
      WHERE id = v_current.id;
    END IF;
    UPDATE public.time_queue_sessions
    SET status = 'running',
        current_performer_id = v_current.id,
        ends_at = v_now + CASE
          WHEN v_session.status = 'paused' AND v_session.paused_remaining_ms IS NOT NULL
            THEN v_session.paused_remaining_ms * interval '1 millisecond'
          ELSE v_current.duration_seconds * interval '1 second'
        END,
        paused_remaining_ms = NULL,
        pending_start_confirmation = false
    WHERE id = p_session_id;
  ELSIF p_action = 'pause' THEN
    IF v_session.status <> 'running' OR v_session.ends_at IS NULL THEN RAISE EXCEPTION 'Timer tidak sedang berjalan.'; END IF;
    UPDATE public.time_queue_sessions
    SET status = 'paused',
        paused_remaining_ms = floor(extract(epoch FROM (ends_at - v_now)) * 1000)::bigint,
        ends_at = NULL
    WHERE id = p_session_id;
  ELSIF p_action = 'reset' THEN
    IF v_current.id IS NULL OR v_session.status = 'completed' THEN RAISE EXCEPTION 'Tidak ada timer aktif untuk diulang.'; END IF;
    UPDATE public.time_queue_performers
    SET actual_duration_seconds = NULL, completed_at = NULL, updated_at = v_now
    WHERE id = v_current.id;
    UPDATE public.time_queue_sessions
    SET status = 'idle', ends_at = NULL, paused_remaining_ms = NULL, pending_start_confirmation = false
    WHERE id = p_session_id;
  ELSIF p_action = 'complete' THEN
    IF v_session.status IN ('running', 'paused') AND v_current.id IS NOT NULL THEN
      IF v_session.status = 'running' AND v_session.ends_at IS NULL THEN
        RAISE EXCEPTION 'Waktu mulai penampil tidak tersedia; sinkronkan sesi sebelum mengakhiri.';
      END IF;
      v_remaining_ms := CASE
        WHEN v_session.status = 'running' THEN floor(extract(epoch FROM (v_session.ends_at - v_now)) * 1000)::bigint
        ELSE COALESCE(v_session.paused_remaining_ms, 0)
      END;
      v_actual_duration_seconds := GREATEST(0, round((v_current.duration_seconds::numeric * 1000 - v_remaining_ms) / 1000)::integer);
      v_completed_performer_id := v_current.id;
      v_completed_performer_name := v_current.display_name;
      v_planned_duration_seconds := v_current.duration_seconds;
      UPDATE public.time_queue_performers
      SET actual_duration_seconds = v_actual_duration_seconds, completed_at = v_now, updated_at = v_now
      WHERE id = v_current.id;
      v_details := jsonb_build_object(
        'performer_id', v_current.id,
        'actual_duration_seconds', v_actual_duration_seconds,
        'planned_duration_seconds', v_current.duration_seconds,
        'difference_seconds', v_actual_duration_seconds - v_current.duration_seconds
      );
    END IF;
    UPDATE public.time_queue_sessions
    SET status = 'completed', ends_at = NULL, paused_remaining_ms = NULL, pending_start_confirmation = false
    WHERE id = p_session_id;
  ELSIF p_action IN ('next', 'stop') THEN
    IF v_session.status = 'completed' THEN RAISE EXCEPTION 'Sesi telah selesai.'; END IF;
    IF p_action = 'stop' AND (
      v_session.status NOT IN ('running', 'paused') OR v_current.id IS NULL
    ) THEN
      RAISE EXCEPTION 'Penampil aktif tidak sedang berjalan.';
    END IF;

    IF v_session.status IN ('running', 'paused') AND v_current.id IS NOT NULL THEN
      IF v_session.status = 'running' AND v_session.ends_at IS NULL THEN
        RAISE EXCEPTION 'Waktu mulai penampil tidak tersedia; sinkronkan sesi sebelum melanjutkan.';
      END IF;
      v_remaining_ms := CASE
        WHEN v_session.status = 'running' THEN floor(extract(epoch FROM (v_session.ends_at - v_now)) * 1000)::bigint
        ELSE COALESCE(v_session.paused_remaining_ms, 0)
      END;
      v_actual_duration_seconds := GREATEST(0, round((v_current.duration_seconds::numeric * 1000 - v_remaining_ms) / 1000)::integer);
      v_completed_performer_id := v_current.id;
      v_completed_performer_name := v_current.display_name;
      v_planned_duration_seconds := v_current.duration_seconds;
      UPDATE public.time_queue_performers
      SET actual_duration_seconds = v_actual_duration_seconds, completed_at = v_now, updated_at = v_now
      WHERE id = v_current.id;
      v_details := jsonb_build_object(
        'performer_id', v_current.id,
        'actual_duration_seconds', v_actual_duration_seconds,
        'planned_duration_seconds', v_current.duration_seconds,
        'difference_seconds', v_actual_duration_seconds - v_current.duration_seconds
      );
    END IF;

    IF v_current.id IS NULL THEN
      SELECT * INTO v_target FROM public.time_queue_performers
      WHERE session_id = p_session_id ORDER BY sort_order, created_at LIMIT 1;
    ELSE
      SELECT * INTO v_target FROM public.time_queue_performers
      WHERE session_id = p_session_id
        AND (sort_order, created_at, id) > (v_current.sort_order, v_current.created_at, v_current.id)
      ORDER BY sort_order, created_at, id LIMIT 1;
    END IF;

    IF v_target.id IS NULL THEN
      IF v_current.id IS NOT NULL THEN
        UPDATE public.time_queue_sessions
        SET status = 'completed', ends_at = NULL, paused_remaining_ms = NULL, pending_start_confirmation = false
        WHERE id = p_session_id;
      ELSE
        RAISE EXCEPTION 'Tidak ada penampil berikutnya pada antrean.';
      END IF;
    ELSE
      UPDATE public.time_queue_sessions
      SET current_performer_id = v_target.id,
          status = CASE WHEN v_session.next_behavior = 'auto_start' THEN 'running' ELSE 'idle' END,
          ends_at = CASE WHEN v_session.next_behavior = 'auto_start'
            THEN v_now + v_target.duration_seconds * interval '1 second'
            ELSE NULL END,
          paused_remaining_ms = NULL,
          pending_start_confirmation = v_session.next_behavior = 'confirm'
      WHERE id = p_session_id;
      v_details := v_details || jsonb_build_object(
        'next_performer_id', v_target.id,
        'next_behavior', v_session.next_behavior
      );
    END IF;
  ELSE
    IF v_session.status = 'completed' THEN RAISE EXCEPTION 'Sesi telah selesai.'; END IF;
    IF v_current.id IS NULL THEN RAISE EXCEPTION 'Tidak ada penampil aktif untuk kembali.'; END IF;
    SELECT * INTO v_target FROM public.time_queue_performers
    WHERE session_id = p_session_id
      AND (sort_order, created_at, id) < (v_current.sort_order, v_current.created_at, v_current.id)
    ORDER BY sort_order DESC, created_at DESC, id DESC LIMIT 1;
    IF v_target.id IS NULL THEN
      RAISE EXCEPTION 'Tidak ada penampil sebelumnya pada antrean.';
    END IF;
    UPDATE public.time_queue_sessions
    SET current_performer_id = v_target.id,
        status = 'idle',
        ends_at = NULL,
        paused_remaining_ms = NULL,
        pending_start_confirmation = false
    WHERE id = p_session_id;
    v_details := jsonb_build_object('performer_id', v_target.id);
  END IF;

  UPDATE public.time_queue_sessions
  SET version = version + 1, updated_at = v_now
  WHERE id = p_session_id
  RETURNING * INTO v_session;
  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (p_session_id, auth.uid(), p_action, v_details);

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

CREATE OR REPLACE FUNCTION public.time_queue_operator_snapshot(p_session_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_snapshot jsonb;
BEGIN
  IF NOT public.time_queue_user_can_access(p_session_id) THEN
    RAISE EXCEPTION 'Akses ke sesi Time Queue ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'server_now', clock_timestamp(),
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
      'updated_at', s.updated_at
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

REVOKE ALL ON FUNCTION public.time_queue_control(uuid, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_control(uuid, bigint, text) TO authenticated;
REVOKE ALL ON FUNCTION public.time_queue_operator_snapshot(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_operator_snapshot(uuid) TO authenticated;
