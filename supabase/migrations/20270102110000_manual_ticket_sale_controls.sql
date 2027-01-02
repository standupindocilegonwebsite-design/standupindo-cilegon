ALTER TABLE public.event_tickets
  ADD COLUMN IF NOT EXISTS public_sale_override text NOT NULL DEFAULT 'auto';

ALTER TABLE public.event_tickets
  DROP CONSTRAINT IF EXISTS event_tickets_public_sale_override_check;
ALTER TABLE public.event_tickets
  ADD CONSTRAINT event_tickets_public_sale_override_check
  CHECK (public_sale_override IN ('auto', 'open', 'closed'));

CREATE OR REPLACE FUNCTION public.is_public_ticket_sale_open(
  p_available_public boolean,
  p_public_sale_override text,
  p_public_sale_starts_at timestamptz,
  p_current_time timestamptz DEFAULT now()
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT coalesce(p_available_public, false)
    AND coalesce(p_public_sale_override, 'auto') <> 'closed'
    AND (
      coalesce(p_public_sale_override, 'auto') = 'open'
      OR (
        coalesce(p_public_sale_override, 'auto') = 'auto'
        AND (p_public_sale_starts_at IS NULL OR p_public_sale_starts_at <= p_current_time)
      )
    );
$$;

REVOKE ALL ON FUNCTION public.is_public_ticket_sale_open(boolean, text, timestamptz, timestamptz)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.prepare_ticket_order()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  selected_ticket public.event_tickets%ROWTYPE;
  selected_channel_price integer;
  selected_channel_available boolean;
BEGIN
  IF NEW.order_type NOT IN ('paid', 'free_pass', 'public_access') THEN
    RAISE EXCEPTION 'Jenis order tidak valid';
  END IF;
  IF NEW.order_type IN ('free_pass', 'public_access')
    AND auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Tiket gratis hanya dapat diterbitkan melalui server';
  END IF;
  IF NEW.sale_channel NOT IN ('online', 'ots', 'community', 'free_pass') THEN
    RAISE EXCEPTION 'Sumber transaksi tidak valid';
  END IF;

  SELECT * INTO selected_ticket
  FROM public.event_tickets
  WHERE id = NEW.ticket_id
    AND event_id = NEW.event_id
    AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket tidak tersedia untuk event ini';
  END IF;

  IF NEW.order_type = 'paid' AND NEW.sale_channel = 'online' THEN
    IF NOT selected_ticket.available_public THEN
      RAISE EXCEPTION 'Kategori tiket tidak tersedia untuk pembelian publik';
    END IF;
    IF selected_ticket.price = 0 THEN
      RAISE EXCEPTION 'Tiket gratis harus diklaim melalui alur Tiket Akses Gratis';
    END IF;
    IF NOT public.is_public_ticket_sale_open(
      selected_ticket.available_public,
      selected_ticket.public_sale_override,
      selected_ticket.public_sale_starts_at,
      now()
    ) THEN
      RAISE EXCEPTION 'Penjualan tiket belum dibuka atau sudah ditutup';
    END IF;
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
  ELSIF NEW.order_type = 'public_access' THEN
    IF NEW.sale_channel <> 'online'
      OR NOT selected_ticket.available_public
      OR selected_ticket.price <> 0
      OR NOT public.is_public_ticket_sale_open(
        selected_ticket.available_public,
        selected_ticket.public_sale_override,
        selected_ticket.public_sale_starts_at,
        now()
      ) THEN
      RAISE EXCEPTION 'Tiket akses gratis tidak tersedia untuk klaim';
    END IF;
    NEW.free_pass_reason := NULL;
    NEW.issued_by := NULL;
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := 0;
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
    IF NEW.sale_channel = 'community' THEN
      selected_channel_available := selected_ticket.available_community;
      selected_channel_price := selected_ticket.community_price;
    ELSE
      selected_channel_available := selected_ticket.available_ots;
      selected_channel_price := selected_ticket.ots_price;
    END IF;

    IF NOT selected_channel_available OR selected_channel_price IS NULL THEN
      RAISE EXCEPTION 'Kategori tiket tidak tersedia untuk channel penjualan ini';
    END IF;
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := selected_channel_price;
    NEW.total_price := selected_channel_price * NEW.quantity;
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
    NEW.ticket_category := selected_ticket.name;
    NEW.unit_price := selected_ticket.price;
    NEW.total_price := coalesce(NEW.total_price, selected_ticket.price * NEW.quantity);
    NEW.status := 'Menunggu Pembayaran';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.issue_public_free_ticket_access(
  p_request_id uuid,
  p_order_number text,
  p_event_id uuid,
  p_ticket_id uuid,
  p_full_name text,
  p_email text,
  p_whatsapp text,
  p_quantity integer,
  p_access_code_hash text,
  p_whatsapp_code_hash text,
  p_access_code_ciphertext text,
  p_qr_tokens jsonb
)
RETURNS TABLE (issued_order_id uuid, resolved_access_code_id uuid, issued_ticket_count integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  selected_event public.events%ROWTYPE;
  selected_ticket public.event_tickets%ROWTYPE;
  selected_code public.ticket_access_codes%ROWTYPE;
  existing_request public.ticket_public_access_requests%ROWTYPE;
  normalized_phone text;
  normalized_email text;
  request_hash text;
  committed_quantity bigint;
  token_value jsonb;
  token_index integer := 0;
  new_order_id uuid := gen_random_uuid();
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    RAISE EXCEPTION 'Operasi harus dipanggil melalui Ticketing server';
  END IF;
  IF p_request_id IS NULL THEN
    RAISE EXCEPTION 'Kunci klaim tiket wajib diisi';
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 OR p_quantity > 10 THEN
    RAISE EXCEPTION 'Jumlah tiket harus antara 1 dan 10';
  END IF;
  IF p_full_name IS NULL OR nullif(trim(p_full_name), '') IS NULL OR length(trim(p_full_name)) > 160 THEN
    RAISE EXCEPTION 'Nama lengkap wajib diisi maksimal 160 karakter';
  END IF;
  IF p_order_number IS NULL OR p_order_number !~ '^[A-Z]{3}-[A-Z0-9]{6}$' THEN
    RAISE EXCEPTION 'Nomor order tidak valid';
  END IF;
  normalized_email := nullif(lower(trim(p_email)), '');
  IF normalized_email IS NULL OR length(normalized_email) > 254
    OR normalized_email !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN
    RAISE EXCEPTION 'Alamat email tidak valid';
  END IF;
  normalized_phone := public.normalize_ticket_whatsapp(p_whatsapp);
  IF length(normalized_phone) < 10 OR length(normalized_phone) > 15 THEN
    RAISE EXCEPTION 'Nomor WhatsApp tidak valid';
  END IF;
  IF p_qr_tokens IS NULL OR jsonb_typeof(p_qr_tokens) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_qr_tokens) < p_quantity
    OR jsonb_array_length(p_qr_tokens) > p_quantity * 10 THEN
    RAISE EXCEPTION 'Token QR tidak valid untuk jumlah tiket';
  END IF;

  request_hash := md5(jsonb_build_array(
    p_event_id, p_ticket_id, trim(p_full_name), normalized_email,
    normalized_phone, p_quantity
  )::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text, 0));
  SELECT * INTO existing_request
  FROM public.ticket_public_access_requests
  WHERE request_id = p_request_id;
  IF FOUND THEN
    IF existing_request.request_hash IS DISTINCT FROM request_hash THEN
      RAISE EXCEPTION 'Kunci klaim sudah digunakan untuk data tiket yang berbeda';
    END IF;
    RETURN QUERY
    SELECT existing_request.order_id,
      order_row.access_code_id,
      (SELECT count(*)::integer FROM public.ticket_instances WHERE ticket_order_id = existing_request.order_id)
    FROM public.ticket_orders AS order_row
    WHERE order_row.id = existing_request.order_id;
    RETURN;
  END IF;

  SELECT * INTO selected_event
  FROM public.events
  WHERE id = p_event_id
    AND published = true
    AND status = 'upcoming'
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event tidak tersedia untuk klaim tiket';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_ticket_id::text, 0));
  SELECT * INTO selected_ticket
  FROM public.event_tickets
  WHERE id = p_ticket_id
    AND event_id = p_event_id
    AND status = 'active'
    AND available_public = true
  FOR UPDATE;
  IF NOT FOUND OR selected_ticket.price <> 0 THEN
    RAISE EXCEPTION 'Kategori tiket akses gratis tidak tersedia';
  END IF;
  IF NOT public.is_public_ticket_sale_open(
    selected_ticket.available_public,
    selected_ticket.public_sale_override,
    selected_ticket.public_sale_starts_at,
    now()
  ) THEN
    RAISE EXCEPTION 'Penjualan tiket belum dibuka atau sudah ditutup';
  END IF;

  IF jsonb_array_length(p_qr_tokens) <> p_quantity * selected_ticket.qr_per_purchase THEN
    RAISE EXCEPTION 'Jumlah token QR tidak sesuai kategori tiket';
  END IF;

  UPDATE public.ticket_orders
  SET status = 'Expired', updated_at = now()
  WHERE ticket_id = p_ticket_id
    AND status IN ('Draft Pembayaran', 'Menunggu Pembayaran', 'Menunggu Verifikasi', 'Sudah Bayar')
    AND expires_at IS NOT NULL
    AND expires_at <= now();

  SELECT coalesce(sum(quantity * selected_ticket.qr_per_purchase), 0) INTO committed_quantity
  FROM public.ticket_orders
  WHERE ticket_id = p_ticket_id
    AND status IN ('Draft Pembayaran', 'Menunggu Pembayaran', 'Menunggu Verifikasi', 'Sudah Bayar', 'Lunas', 'Terverifikasi', 'Selesai');
  IF selected_ticket.quota IS NOT NULL
    AND committed_quantity + (p_quantity * selected_ticket.qr_per_purchase) > selected_ticket.quota THEN
    RAISE EXCEPTION 'Kuota tiket tidak mencukupi';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(p_event_id::text || ':' || normalized_phone, 0));
  SELECT * INTO selected_code
  FROM public.ticket_access_codes
  WHERE event_id = p_event_id
    AND whatsapp_normalized = normalized_phone
    AND status = 'active'
  FOR UPDATE;
  IF NOT FOUND THEN
    IF nullif(p_access_code_hash, '') IS NULL
      OR nullif(p_whatsapp_code_hash, '') IS NULL
      OR nullif(p_access_code_ciphertext, '') IS NULL THEN
      RAISE EXCEPTION 'Kode akses baru harus disiapkan server';
    END IF;
    IF EXISTS (
      SELECT 1
      FROM public.ticket_access_codes
      WHERE whatsapp_normalized = normalized_phone
        AND whatsapp_code_hash = p_whatsapp_code_hash
    ) THEN
      RAISE EXCEPTION 'Kode akses pernah digunakan; buat kode baru';
    END IF;
    INSERT INTO public.ticket_access_codes (
      event_id, whatsapp_normalized, access_code_hash, whatsapp_code_hash, access_code_ciphertext
    ) VALUES (
      p_event_id, normalized_phone, p_access_code_hash, p_whatsapp_code_hash, p_access_code_ciphertext
    ) RETURNING * INTO selected_code;
  END IF;

  INSERT INTO public.ticket_orders (
    id, order_number, event_id, ticket_id, ticket_category, full_name, email, whatsapp,
    quantity, unit_price, total_price, status, expires_at, payment_amount,
    order_type, sale_channel, access_code_id
  ) VALUES (
    new_order_id, p_order_number, p_event_id, p_ticket_id, selected_ticket.name,
    trim(p_full_name), normalized_email, normalized_phone, p_quantity,
    0, 0, 'Lunas', NULL, 0, 'public_access', 'online', selected_code.id
  );

  FOR token_value IN SELECT value FROM jsonb_array_elements(p_qr_tokens)
  LOOP
    token_index := token_index + 1;
    IF nullif(token_value->>'hash', '') IS NULL OR nullif(token_value->>'ciphertext', '') IS NULL THEN
      RAISE EXCEPTION 'Token QR tidak valid';
    END IF;
    INSERT INTO public.ticket_instances (
      ticket_order_id, event_id, event_ticket_id, sequence_no, qr_token_hash, qr_token_ciphertext
    ) VALUES (
      new_order_id, p_event_id, p_ticket_id, token_index,
      token_value->>'hash', token_value->>'ciphertext'
    );
  END LOOP;

  INSERT INTO public.ticket_public_access_requests (request_id, request_hash, order_id)
  VALUES (p_request_id, request_hash, new_order_id);

  RETURN QUERY SELECT new_order_id, selected_code.id, token_index;
END;
$$;
