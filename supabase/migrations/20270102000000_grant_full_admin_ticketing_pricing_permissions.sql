CREATE OR REPLACE FUNCTION public.user_has_scoped_ticket_admin_access(target_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT target_event_id IS NOT NULL
    AND (
      public.jwt_has_role('admin')
      OR (
        public.jwt_has_role('admin_ticket')
        AND EXISTS (
          SELECT 1
          FROM public.admin_event_scopes scope
          WHERE scope.user_id = auth.uid()
            AND scope.role = 'admin_ticket'
            AND (scope.scope_all OR scope.event_id = target_event_id)
        )
      )
    );
$$;

REVOKE ALL ON FUNCTION public.user_has_scoped_ticket_admin_access(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.user_has_scoped_ticket_admin_access(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_ticket_voucher_status(
  p_voucher_id uuid,
  p_is_active boolean,
  p_delete boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_event_id uuid;
BEGIN
  IF NOT (public.jwt_has_role('admin') OR public.jwt_has_role('admin_ticket')) THEN
    RAISE EXCEPTION 'Hanya Admin Penuh atau Admin Tiket yang dapat mengubah status voucher';
  END IF;

  SELECT event_id INTO selected_event_id
  FROM public.ticket_vouchers
  WHERE id = p_voucher_id
  FOR UPDATE;

  IF NOT FOUND OR NOT public.user_has_scoped_ticket_admin_access(selected_event_id) THEN
    RAISE EXCEPTION 'Voucher berada di luar scope Admin Tiket';
  END IF;

  UPDATE public.ticket_vouchers
  SET is_active = CASE WHEN coalesce(p_delete, false) THEN false ELSE coalesce(p_is_active, false) END,
      deleted_at = CASE WHEN coalesce(p_delete, false) THEN coalesce(deleted_at, now()) ELSE deleted_at END,
      updated_at = now()
  WHERE id = p_voucher_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_archived_ticket_voucher(p_voucher_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_event_id uuid;
BEGIN
  IF NOT (public.jwt_has_role('admin') OR public.jwt_has_role('admin_ticket')) THEN
    RAISE EXCEPTION 'Hanya Admin Penuh atau Admin Tiket yang dapat menghapus voucher';
  END IF;

  SELECT event_id INTO selected_event_id
  FROM public.ticket_vouchers
  WHERE id = p_voucher_id
    AND deleted_at IS NOT NULL
    AND is_active = false
  FOR UPDATE;

  IF NOT FOUND OR NOT public.user_has_scoped_ticket_admin_access(selected_event_id) THEN
    RAISE EXCEPTION 'Voucher tidak ditemukan, belum diarsipkan, atau berada di luar scope Admin Tiket';
  END IF;

  DELETE FROM public.ticket_voucher_categories
  WHERE voucher_id = p_voucher_id;

  DELETE FROM public.ticket_voucher_allowed_buyers
  WHERE voucher_id = p_voucher_id;

  DELETE FROM public.ticket_vouchers
  WHERE id = p_voucher_id;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_archived_ticket_voucher(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_archived_ticket_voucher(uuid) TO authenticated;
