ALTER TABLE public.site_settings
  ADD COLUMN IF NOT EXISTS home_hero_watermark_url text;

COMMENT ON COLUMN public.site_settings.home_hero_watermark_url IS
  'Optional public image used as the home hero watermark; NULL follows logo_url.';
