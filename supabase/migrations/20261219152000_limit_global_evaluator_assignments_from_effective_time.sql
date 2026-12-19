CREATE OR REPLACE FUNCTION public.evaluator_has_active_assignment_for_open_mic(p_open_mic_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $function$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.evaluator_assignments AS assignment
    JOIN public.open_mics AS open_mic ON open_mic.id = p_open_mic_id
    WHERE assignment.evaluator_user_id = auth.uid()
      AND assignment.status = 'active'
      AND (
        assignment.open_mic_id = open_mic.id
        OR (
          assignment.open_mic_id IS NULL
          AND CASE
            WHEN open_mic.time ~ '^(0?[0-9]|1[0-9]|2[0-3])([:.])[0-5][0-9]$' THEN
              (open_mic.date + replace(open_mic.time, '.', ':')::time) AT TIME ZONE 'Asia/Jakarta'
                > GREATEST(assignment.created_at, assignment.updated_at)
            ELSE
              open_mic.date > (GREATEST(assignment.created_at, assignment.updated_at) AT TIME ZONE 'Asia/Jakarta')::date
          END
        )
      )
  );
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.evaluator_has_active_assignment_for_open_mic(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluator_has_active_assignment_for_open_mic(uuid) TO authenticated;

DROP POLICY IF EXISTS "evaluator_manage_own_evaluations" ON public.evaluations;
CREATE POLICY "evaluator_manage_own_evaluations" ON public.evaluations
  FOR INSERT TO authenticated
  WITH CHECK (
    evaluator_user_id = auth.uid()
    AND public.evaluator_has_active_assignment_for_open_mic(open_mic_id)
    AND EXISTS (
      SELECT 1
      FROM public.open_mic_registrations AS registration
      WHERE registration.id = evaluations.performer_registration_id
        AND registration.open_mic_id = evaluations.open_mic_id
    )
  );

DROP POLICY IF EXISTS "evaluator_update_own_evaluations" ON public.evaluations;
CREATE POLICY "evaluator_update_own_evaluations" ON public.evaluations
  FOR UPDATE TO authenticated
  USING (
    evaluator_user_id = auth.uid()
    AND evaluations.status = 'draft'
    AND public.evaluator_has_active_assignment_for_open_mic(open_mic_id)
  )
  WITH CHECK (
    evaluator_user_id = auth.uid()
    AND evaluations.status = 'draft'
    AND public.evaluator_has_active_assignment_for_open_mic(open_mic_id)
  );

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
    SELECT profile.id
    FROM public.komika AS profile
    WHERE profile.user_id = auth.uid() OR profile.id = auth.uid()
    ORDER BY CASE WHEN profile.user_id = auth.uid() THEN 0 ELSE 1 END
    LIMIT 1
  ),
  attended_open_mics AS (
    SELECT DISTINCT registration.open_mic_id, member_komika.id AS komika_id
    FROM member_komika
    JOIN public.open_mic_registrations AS registration ON registration.komika_id = member_komika.id
    WHERE registration.status = 'confirmed'
      AND registration.attendance_status = 'attended'
  ),
  assignment_pairs AS (
    SELECT attended.open_mic_id, assignment.evaluator_user_id
    FROM attended_open_mics AS attended
    JOIN public.open_mics AS open_mic ON open_mic.id = attended.open_mic_id
    JOIN public.evaluator_assignments AS assignment
      ON assignment.open_mic_id = attended.open_mic_id
      OR (
        assignment.open_mic_id IS NULL
        AND CASE
          WHEN open_mic.time ~ '^(0?[0-9]|1[0-9]|2[0-3])([:.])[0-5][0-9]$' THEN
            (open_mic.date + replace(open_mic.time, '.', ':')::time) AT TIME ZONE 'Asia/Jakarta'
              > GREATEST(assignment.created_at, assignment.updated_at)
          ELSE
            open_mic.date > (GREATEST(assignment.created_at, assignment.updated_at) AT TIME ZONE 'Asia/Jakarta')::date
        END
      )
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
