ALTER TABLE public.site_settings
ADD COLUMN IF NOT EXISTS public_komika_sort_order text NOT NULL DEFAULT 'alphabetical'
CHECK (public_komika_sort_order IN ('alphabetical', 'random'));
