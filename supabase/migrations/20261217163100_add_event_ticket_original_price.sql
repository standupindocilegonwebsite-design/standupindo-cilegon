ALTER TABLE public.event_tickets
  ADD COLUMN IF NOT EXISTS original_price integer;
