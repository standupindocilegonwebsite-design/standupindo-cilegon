CREATE TABLE IF NOT EXISTS public.event_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  file_path text NOT NULL UNIQUE,
  file_name text NOT NULL,
  mime_type text NOT NULL CHECK (
    mime_type IN (
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    )
  ),
  file_size bigint NOT NULL CHECK (file_size > 0),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_proposals_event_created
  ON public.event_proposals(event_id, created_at DESC);

ALTER TABLE public.event_proposals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "event_proposals_admin_manage" ON public.event_proposals;
CREATE POLICY "event_proposals_admin_manage"
  ON public.event_proposals
  FOR ALL
  TO authenticated
  USING (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  WITH CHECK (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'));

REVOKE ALL ON TABLE public.event_proposals FROM PUBLIC;
REVOKE ALL ON TABLE public.event_proposals FROM anon;
REVOKE ALL ON TABLE public.event_proposals FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.event_proposals TO authenticated;

INSERT INTO storage.buckets (id, name, public, allowed_mime_types, file_size_limit)
VALUES (
  'event-proposals',
  'event-proposals',
  false,
  ARRAY[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ],
  26214400
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    allowed_mime_types = EXCLUDED.allowed_mime_types,
    file_size_limit = EXCLUDED.file_size_limit;

DROP POLICY IF EXISTS "event_proposals_storage_select" ON storage.objects;
CREATE POLICY "event_proposals_storage_select"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'event-proposals'
    AND (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  );

DROP POLICY IF EXISTS "event_proposals_storage_insert" ON storage.objects;
CREATE POLICY "event_proposals_storage_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'event-proposals'
    AND (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  );

DROP POLICY IF EXISTS "event_proposals_storage_update" ON storage.objects;
CREATE POLICY "event_proposals_storage_update"
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'event-proposals'
    AND (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  )
  WITH CHECK (
    bucket_id = 'event-proposals'
    AND (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  );

DROP POLICY IF EXISTS "event_proposals_storage_delete" ON storage.objects;
CREATE POLICY "event_proposals_storage_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'event-proposals'
    AND (public.jwt_has_role('admin') OR public.jwt_has_role('event_admin'))
  );

NOTIFY pgrst, 'reload schema';
