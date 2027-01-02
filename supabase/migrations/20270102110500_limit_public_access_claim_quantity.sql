CREATE OR REPLACE FUNCTION public.enforce_public_access_ticket_quantity_limit()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.order_type = 'public_access'
    AND (NEW.quantity IS NULL OR NEW.quantity < 1 OR NEW.quantity > 5) THEN
    RAISE EXCEPTION 'Jumlah tiket akses gratis harus antara 1 dan 5';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.enforce_public_access_ticket_quantity_limit()
  FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS enforce_public_access_ticket_quantity_limit ON public.ticket_orders;
CREATE TRIGGER enforce_public_access_ticket_quantity_limit
  BEFORE INSERT OR UPDATE OF order_type, quantity ON public.ticket_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_public_access_ticket_quantity_limit();
