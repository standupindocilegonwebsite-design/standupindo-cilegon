CREATE OR REPLACE FUNCTION public.time_queue_set_operators(
  p_session_id uuid,
  p_user_ids uuid[]
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions, pg_temp
AS $$
DECLARE
  v_allowed_roles text[] := ARRAY[
    'admin',
    'open_mic_admin',
    'event_admin',
    'admin_ticket',
    'admin_qr',
    'member',
    'evaluator'
  ];
BEGIN
  IF NOT public.jwt_has_role('admin') THEN
    RAISE EXCEPTION 'Hanya Admin Penuh yang dapat mengatur operator Time Queue.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.time_queue_sessions WHERE id = p_session_id FOR UPDATE) THEN
    RAISE EXCEPTION 'Sesi Time Queue tidak ditemukan.';
  END IF;
  IF cardinality(COALESCE(p_user_ids, ARRAY[]::uuid[])) > 25 THEN
    RAISE EXCEPTION 'Maksimal 25 operator dapat ditetapkan pada satu sesi.';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (SELECT DISTINCT unnest(COALESCE(p_user_ids, ARRAY[]::uuid[])) AS user_id) requested
    LEFT JOIN auth.users u ON u.id = requested.user_id
    WHERE u.id IS NULL
      OR (u.banned_until IS NOT NULL AND u.banned_until > now())
      OR NOT (
        u.raw_app_meta_data ->> 'role' = ANY(v_allowed_roles)
        OR COALESCE(u.raw_app_meta_data -> 'roles', '[]'::jsonb) ?| v_allowed_roles
        OR COALESCE(u.raw_app_meta_data -> 'user_roles', '[]'::jsonb) ?| v_allowed_roles
      )
  ) THEN
    RAISE EXCEPTION 'Satu atau beberapa akun bukan akun Admin atau Member yang aktif dan valid.';
  END IF;

  DELETE FROM public.time_queue_session_operators WHERE session_id = p_session_id;
  INSERT INTO public.time_queue_session_operators (session_id, user_id, granted_by)
  SELECT p_session_id, requested.user_id, auth.uid()
  FROM (SELECT DISTINCT unnest(COALESCE(p_user_ids, ARRAY[]::uuid[])) AS user_id) requested;

  INSERT INTO public.time_queue_logs (session_id, actor_id, action, details)
  VALUES (
    p_session_id,
    auth.uid(),
    'operators_updated',
    jsonb_build_object('operator_count', cardinality(COALESCE(p_user_ids, ARRAY[]::uuid[])))
  );
END;
$$;

REVOKE ALL ON FUNCTION public.time_queue_set_operators(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.time_queue_set_operators(uuid, uuid[]) TO authenticated;
