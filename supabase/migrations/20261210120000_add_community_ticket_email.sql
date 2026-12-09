ALTER TABLE public.ticket_email_logs
  DROP CONSTRAINT IF EXISTS ticket_email_logs_email_type_check;
ALTER TABLE public.ticket_email_logs
  ADD CONSTRAINT ticket_email_logs_email_type_check
  CHECK (email_type IN ('payment_confirmation', 'free_pass_access', 'community_access'));

CREATE OR REPLACE FUNCTION public.issue_ticket_community_with_payment(
  p_order_number text,
  p_event_id uuid,
  p_ticket_id uuid,
  p_full_name text,
  p_whatsapp text,
  p_quantity integer,
  p_actor_id uuid,
  p_access_code_hash text,
  p_whatsapp_code_hash text,
  p_access_code_ciphertext text,
  p_qr_tokens jsonb,
  p_ots_payment_method text,
  p_ots_payment_source text,
  p_ots_payment_method_id uuid,
  p_ots_payment_snapshot jsonb,
  p_email text
)
RETURNS TABLE (issued_order_id uuid, resolved_access_code_id uuid, issued_ticket_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  issued_result record;
  normalized_email text := nullif(lower(trim(p_email)), '');
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Operasi harus dipanggil melalui Admin Tiket';
  END IF;
  IF normalized_email IS NOT NULL
    AND (length(normalized_email) > 254 OR normalized_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$') THEN
    RAISE EXCEPTION 'Alamat email penerima tidak valid';
  END IF;

  SELECT * INTO issued_result
  FROM public.issue_ticket_community_with_payment(
    p_order_number,
    p_event_id,
    p_ticket_id,
    p_full_name,
    p_whatsapp,
    p_quantity,
    p_actor_id,
    p_access_code_hash,
    p_whatsapp_code_hash,
    p_access_code_ciphertext,
    p_qr_tokens,
    p_ots_payment_method,
    p_ots_payment_source,
    p_ots_payment_method_id,
    p_ots_payment_snapshot
  );

  UPDATE public.ticket_orders
  SET email = normalized_email
  WHERE id = issued_result.issued_order_id
    AND sale_channel = 'community';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Email penerima tidak dapat disimpan pada order komunitas';
  END IF;

  RETURN QUERY SELECT issued_result.issued_order_id, issued_result.resolved_access_code_id, issued_result.issued_ticket_count;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_ticket_community_with_payment(text, uuid, uuid, text, text, integer, uuid, text, text, text, jsonb, text, text, uuid, jsonb, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_ticket_community_with_payment(text, uuid, uuid, text, text, integer, uuid, text, text, text, jsonb, text, text, uuid, jsonb, text)
  TO service_role;
