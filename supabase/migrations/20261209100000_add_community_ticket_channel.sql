ALTER TABLE public.ticket_orders
  DROP CONSTRAINT IF EXISTS ticket_orders_sale_channel_check;
ALTER TABLE public.ticket_orders
  ADD CONSTRAINT ticket_orders_sale_channel_check
  CHECK (sale_channel IN ('online', 'ots', 'community', 'free_pass'));

ALTER TABLE public.ticket_orders
  DROP CONSTRAINT IF EXISTS ticket_orders_ots_payment_fields_valid;
ALTER TABLE public.ticket_orders
  ADD CONSTRAINT ticket_orders_ots_payment_fields_valid CHECK ((
    (
      ots_payment_status IS NULL
      AND ots_payment_method IS NULL
      AND ots_payment_source IS NULL
      AND ots_payment_method_id IS NULL
      AND ots_payment_snapshot IS NULL
      AND ots_payment_confirmed_at IS NULL
      AND ots_payment_confirmed_by IS NULL
    )
    OR (
      sale_channel IN ('ots', 'community')
      AND ots_payment_method IN ('cash', 'qris', 'bank_transfer')
      AND ots_payment_status IN ('pending', 'confirmed')
      AND (
        (
          ots_payment_method = 'cash'
          AND ots_payment_source IS NULL
          AND ots_payment_method_id IS NULL
          AND ots_payment_snapshot IS NULL
        )
        OR (
          ots_payment_method IN ('qris', 'bank_transfer')
          AND ots_payment_source IN ('website', 'other')
          AND jsonb_typeof(ots_payment_snapshot) = 'object'
        )
      )
      AND (
        (ots_payment_status = 'pending' AND ots_payment_confirmed_at IS NULL AND ots_payment_confirmed_by IS NULL)
        OR (ots_payment_status = 'confirmed' AND ots_payment_confirmed_at IS NOT NULL AND ots_payment_confirmed_by IS NOT NULL)
      )
    )
  ) IS TRUE);

DROP INDEX IF EXISTS public.idx_ticket_orders_ots_payment_report;
DROP INDEX IF EXISTS public.idx_ticket_orders_manual_payment_report;
CREATE INDEX idx_ticket_orders_manual_payment_report
  ON public.ticket_orders(event_id, sale_channel, ots_payment_status, created_at DESC)
  WHERE sale_channel IN ('ots', 'community');

CREATE OR REPLACE FUNCTION public.prepare_ticket_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_ticket public.event_tickets%ROWTYPE;
BEGIN
  IF NEW.order_type NOT IN ('paid', 'free_pass') THEN
    RAISE EXCEPTION 'Jenis order tidak valid';
  END IF;
  IF NEW.order_type = 'free_pass' AND auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Free Pass hanya dapat diterbitkan melalui Admin Tiket';
  END IF;
  IF NEW.sale_channel NOT IN ('online', 'ots', 'community', 'free_pass') THEN
    RAISE EXCEPTION 'Sumber transaksi tidak valid';
  END IF;

  SELECT * INTO selected_ticket
  FROM public.event_tickets
  WHERE id = NEW.ticket_id AND event_id = NEW.event_id AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket tidak tersedia untuk event ini';
  END IF;

  IF NEW.order_type = 'free_pass' THEN
    NEW.sale_channel := 'free_pass';
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := selected_ticket.price;
    NEW.total_price := 0;
    NEW.payment_amount := 0;
    NEW.payment_proof_path := NULL;
    NEW.payment_submitted_at := NULL;
    NEW.payment_method_id := NULL;
    NEW.payment_method_snapshot := NULL;
    NEW.payment_channel := NULL;
    NEW.payment_mode_snapshot := NULL;
    NEW.status := 'Lunas';
    NEW.expires_at := NULL;
  ELSIF NEW.sale_channel IN ('ots', 'community') THEN
    IF NOT selected_ticket.available_ots OR selected_ticket.ots_price IS NULL THEN
      RAISE EXCEPTION 'Kategori tiket tidak tersedia untuk penjualan OTS atau Tiket Komunitas';
    END IF;
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := selected_ticket.ots_price;
    NEW.total_price := selected_ticket.ots_price * NEW.quantity;
    NEW.payment_amount := NEW.total_price;
    NEW.payment_proof_path := NULL;
    NEW.payment_submitted_at := NULL;
    NEW.payment_method_id := NULL;
    NEW.payment_method_snapshot := NULL;
    NEW.payment_channel := NULL;
    NEW.payment_mode_snapshot := NULL;
    NEW.status := 'Lunas';
    NEW.expires_at := NULL;
  ELSE
    IF NOT selected_ticket.available_public THEN
      RAISE EXCEPTION 'Kategori tiket tidak tersedia untuk pembelian publik';
    END IF;
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := selected_ticket.price;
    NEW.total_price := coalesce(NEW.total_price, selected_ticket.price * NEW.quantity);
    NEW.status := 'Menunggu Pembayaran';
  END IF;
  RETURN NEW;
END;
$$;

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
  p_ots_payment_snapshot jsonb
)
RETURNS TABLE (issued_order_id uuid, resolved_access_code_id uuid, issued_ticket_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  issued_result record;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Operasi harus dipanggil melalui Admin Tiket';
  END IF;

  SELECT * INTO issued_result
  FROM public.issue_ticket_ots_with_payment(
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
  SET sale_channel = 'community'
  WHERE id = issued_result.issued_order_id
    AND sale_channel = 'ots';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order Tiket Komunitas gagal ditandai dengan channel yang benar';
  END IF;

  RETURN QUERY SELECT issued_result.issued_order_id, issued_result.resolved_access_code_id, issued_result.issued_ticket_count;
END;
$$;

REVOKE ALL ON FUNCTION public.issue_ticket_community_with_payment(text, uuid, uuid, text, text, integer, uuid, text, text, text, jsonb, text, text, uuid, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_ticket_community_with_payment(text, uuid, uuid, text, text, integer, uuid, text, text, text, jsonb, text, text, uuid, jsonb)
  TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_ticket_ots_payment(
  p_order_id uuid,
  p_actor_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_order public.ticket_orders%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Operasi harus dipanggil melalui Admin Tiket';
  END IF;
  IF p_actor_id IS NULL THEN RAISE EXCEPTION 'Admin konfirmasi tidak valid'; END IF;

  SELECT * INTO selected_order
  FROM public.ticket_orders
  WHERE id = p_order_id AND sale_channel IN ('ots', 'community')
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Transaksi tidak ditemukan'; END IF;
  IF selected_order.ots_payment_status = 'confirmed' THEN RETURN false; END IF;
  IF selected_order.ots_payment_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Status pembayaran tidak dapat dikonfirmasi';
  END IF;

  UPDATE public.ticket_orders
  SET ots_payment_status = 'confirmed',
      ots_payment_confirmed_at = now(),
      ots_payment_confirmed_by = p_actor_id,
      updated_at = now()
  WHERE id = selected_order.id;

  INSERT INTO public.ticket_ots_payment_history (
    ticket_order_id, previous_status, new_status, actor_id
  ) VALUES (
    selected_order.id, 'pending', 'confirmed', p_actor_id
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_ticket_ots_payment(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_ticket_ots_payment(uuid, uuid) TO service_role;
