ALTER TABLE public.member_stage_experiences
  ADD COLUMN IF NOT EXISTS is_internal boolean NOT NULL DEFAULT false;

UPDATE public.member_stage_experiences AS experience
SET is_internal = true
WHERE regexp_replace(lower(coalesce(experience.organizer, '')), '[^a-z0-9]', '', 'g')
  IN ('standupindocilegon', 'komunitasstandupindocilegon');

CREATE OR REPLACE FUNCTION public.mark_internal_stage_experience()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (TG_OP = 'UPDATE' AND OLD.is_internal) OR (
    regexp_replace(lower(coalesce(NEW.organizer, '')), '[^a-z0-9]', '', 'g')
      IN ('standupindocilegon', 'komunitasstandupindocilegon')
  ) THEN
    NEW.is_internal := true;
  ELSE
    NEW.is_internal := false;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_internal_stage_experience() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER mark_internal_stage_experience
  BEFORE INSERT OR UPDATE OF komika_id, event_date, event_name, organizer, is_internal
  ON public.member_stage_experiences
  FOR EACH ROW
  EXECUTE FUNCTION public.mark_internal_stage_experience();

DROP POLICY IF EXISTS "member_insert_own_stage_experiences"
  ON public.member_stage_experiences;
CREATE POLICY "member_insert_own_stage_experiences"
  ON public.member_stage_experiences FOR INSERT TO authenticated
  WITH CHECK (public.member_owns_komika(komika_id) AND NOT is_internal);

DROP POLICY IF EXISTS "member_update_own_stage_experiences"
  ON public.member_stage_experiences;
CREATE POLICY "member_update_own_stage_experiences"
  ON public.member_stage_experiences FOR UPDATE TO authenticated
  USING (public.member_owns_komika(komika_id) AND NOT is_internal)
  WITH CHECK (public.member_owns_komika(komika_id) AND NOT is_internal);

DROP POLICY IF EXISTS "member_delete_own_stage_experiences"
  ON public.member_stage_experiences;
CREATE POLICY "member_delete_own_stage_experiences"
  ON public.member_stage_experiences FOR DELETE TO authenticated
  USING (public.member_owns_komika(komika_id) AND NOT is_internal);
