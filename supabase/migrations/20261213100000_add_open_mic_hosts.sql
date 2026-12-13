CREATE TABLE IF NOT EXISTS public.open_mic_hosts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  open_mic_id uuid NOT NULL REFERENCES public.open_mics(id) ON DELETE CASCADE,
  komika_id uuid NOT NULL REFERENCES public.komika(id) ON DELETE CASCADE,
  stage_name text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT open_mic_hosts_open_mic_komika_unique UNIQUE (open_mic_id, komika_id)
);

CREATE INDEX IF NOT EXISTS idx_open_mic_hosts_open_mic_sort
  ON public.open_mic_hosts (open_mic_id, sort_order, created_at);

ALTER TABLE public.open_mic_hosts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read_published_open_mic_hosts" ON public.open_mic_hosts;
CREATE POLICY "public_read_published_open_mic_hosts"
  ON public.open_mic_hosts
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.open_mics
      WHERE open_mics.id = open_mic_hosts.open_mic_id
        AND open_mics.published = true
    )
  );

DROP POLICY IF EXISTS "open_mic_admin_manage_open_mic_hosts" ON public.open_mic_hosts;
CREATE POLICY "open_mic_admin_manage_open_mic_hosts"
  ON public.open_mic_hosts
  FOR ALL TO authenticated
  USING (public.jwt_has_role('admin') OR public.jwt_has_role('open_mic_admin'))
  WITH CHECK (public.jwt_has_role('admin') OR public.jwt_has_role('open_mic_admin'));

GRANT SELECT ON public.open_mic_hosts TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.open_mic_hosts TO authenticated;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
    AND NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'open_mic_hosts'
    ) THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.open_mic_hosts';
  END IF;
END;
$$;
