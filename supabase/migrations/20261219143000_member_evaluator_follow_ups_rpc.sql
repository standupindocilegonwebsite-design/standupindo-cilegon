CREATE OR REPLACE FUNCTION public.get_member_evaluator_follow_ups()
RETURNS TABLE (
  open_mic_id uuid,
  evaluator_user_id uuid,
  open_mic_title text,
  open_mic_slug text,
  open_mic_date date,
  evaluator_name text,
  evaluator_whatsapp text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
  WITH member_komika AS (
    SELECT k.id
    FROM public.komika AS k
    WHERE k.user_id = auth.uid() OR k.id = auth.uid()
    ORDER BY CASE WHEN k.user_id = auth.uid() THEN 0 ELSE 1 END
    LIMIT 1
  ),
  attended_open_mics AS (
    SELECT DISTINCT r.open_mic_id, member_komika.id AS komika_id
    FROM member_komika
    JOIN public.open_mic_registrations AS r ON r.komika_id = member_komika.id
    WHERE r.status = 'confirmed'
      AND r.attendance_status = 'attended'
  ),
  assignment_pairs AS (
    SELECT attended.open_mic_id, assignment.evaluator_user_id
    FROM attended_open_mics AS attended
    JOIN public.evaluator_assignments AS assignment
      ON assignment.open_mic_id = attended.open_mic_id
      OR assignment.open_mic_id IS NULL
    WHERE assignment.status = 'active'
  ),
  evaluation_pairs AS (
    SELECT DISTINCT attended.open_mic_id, evaluation.evaluator_user_id
    FROM attended_open_mics AS attended
    JOIN public.evaluations AS evaluation
      ON evaluation.open_mic_id = attended.open_mic_id
     AND (
       evaluation.performer_komika_id = attended.komika_id
       OR EXISTS (
         SELECT 1
         FROM public.open_mic_registrations AS registration
         WHERE registration.id = evaluation.performer_registration_id
           AND registration.komika_id = attended.komika_id
       )
     )
  ),
  relevant_pairs AS (
    SELECT open_mic_id, evaluator_user_id FROM assignment_pairs
    UNION
    SELECT open_mic_id, evaluator_user_id FROM evaluation_pairs
  )
  SELECT
    relevant.open_mic_id,
    relevant.evaluator_user_id,
    open_mic.title,
    open_mic.slug,
    open_mic.date,
    COALESCE(evaluator.stage_name, evaluator.full_name, 'Evaluator'),
    evaluator.whatsapp
  FROM relevant_pairs AS relevant
  JOIN public.open_mics AS open_mic ON open_mic.id = relevant.open_mic_id
  LEFT JOIN LATERAL (
    SELECT profile.stage_name, profile.full_name, profile.whatsapp
    FROM public.komika AS profile
    WHERE profile.user_id = relevant.evaluator_user_id
    ORDER BY profile.created_at DESC NULLS LAST
    LIMIT 1
  ) AS evaluator ON TRUE
  WHERE auth.uid() IS NOT NULL;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.get_member_evaluator_follow_ups() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_member_evaluator_follow_ups() TO authenticated;
