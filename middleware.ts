import { next } from '@vercel/functions';

const SITE_ORIGIN = 'https://www.standupindocilegon.id';
const STATIC_ROUTES = new Set([
  '/',
  '/open-mic',
  '/event',
  '/komika',
  '/tiket',
  '/panduan',
  '/more',
  '/more/tentang',
  '/more/kerja-sama',
  '/more/kontak',
  '/more/gabung',
  '/syarat-ketentuan',
  '/kebijakan-privasi',
  '/robots.txt',
  '/sitemap.xml',
  '/llms.txt',
]);
const PROTECTED_PREFIXES = ['/admin', '/member', '/evaluator'];
const DYNAMIC_PREFIXES = new Set(['open-mic', 'event', 'komika', 'recap']);

export const config = {
  matcher: ['/((?!api/|assets/).*)'],
};

function decodeSegment(value: string): string | null {
  try {
    const decoded = decodeURIComponent(value);
    if (!decoded || decoded.includes('\\') || decoded.includes('/') || [...decoded].some((character) => character.charCodeAt(0) < 32)) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

function notFound(method: string): Response {
  const body = method === 'HEAD' ? null : `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8">
    <meta name="robots" content="noindex, follow">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Halaman tidak ditemukan | Standupindo Cilegon</title>
  </head>
  <body>
    <main>
      <h1>Halaman tidak ditemukan</h1>
      <p>Halaman yang kamu cari tidak tersedia atau sudah dipindahkan.</p>
      <a href="${SITE_ORIGIN}/">Kembali ke beranda Standupindo Cilegon</a>
    </main>
  </body>
</html>`;
  return new Response(body, {
    status: 404,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/html; charset=utf-8',
      'X-Robots-Tag': 'noindex, follow',
    },
  });
}

function unavailable(method: string): Response {
  const body = method === 'HEAD' ? null : 'Layanan pengecekan halaman publik sedang tidak tersedia.';
  return new Response(body, {
    status: 503,
    headers: {
      'Cache-Control': 'no-store',
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': '60',
    },
  });
}

async function findPublicRow(
  table: string,
  filters: Record<string, string>,
  select = 'id',
): Promise<Record<string, unknown> | null> {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !anonKey) throw new Error('Public route validation is not configured.');

  const url = new URL(`/rest/v1/${table}`, supabaseUrl);
  url.search = new URLSearchParams({ select, limit: '1', ...filters }).toString();
  const response = await fetch(url, {
    headers: {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error(`Public route lookup failed for ${table} (${response.status}).`);

  const rows = await response.json();
  if (!Array.isArray(rows)) throw new Error(`Public route lookup returned an invalid response for ${table}.`);
  return (rows[0] as Record<string, unknown> | undefined) ?? null;
}

async function routeExists(pathname: string): Promise<boolean> {
  const segments: string[] = [];
  for (const part of pathname.split('/').filter(Boolean)) {
    const segment = decodeSegment(part);
    if (segment === null) return false;
    segments.push(segment);
  }
  const [section, rawSlug, subroute, resourceId] = segments;

  if (section === 'open-mic' && rawSlug && (segments.length === 2 || (segments.length === 3 && subroute === 'daftar'))) {
    return Boolean(await findPublicRow('open_mics', { slug: `eq.${rawSlug}`, published: 'eq.true' }));
  }

  if (section === 'event' && rawSlug && segments.length >= 2 && segments.length <= 4) {
    const allowedSubroutes = new Set(['dokumentasi', 'daftar', 'tiket']);
    if (segments.length > 2 && !allowedSubroutes.has(subroute)) return false;
    if (segments.length === 4 && (subroute !== 'tiket' || !resourceId)) return false;

    const event = await findPublicRow('events', {
      slug: `eq.${rawSlug}`,
      published: 'eq.true',
    }, 'id,documentation_photos');
    if (!event) return false;

    if (subroute === 'dokumentasi') {
      return Array.isArray(event.documentation_photos)
        && event.documentation_photos.some((photo) => typeof photo === 'string' && photo.trim());
    }

    if (segments.length === 4) {
      return Boolean(await findPublicRow('event_tickets', {
        id: `eq.${resourceId}`,
        event_id: `eq.${String(event.id)}`,
        status: 'eq.active',
        available_public: 'eq.true',
      }));
    }
    return true;
  }

  if (section === 'komika' && rawSlug && segments.length === 2) {
    return Boolean(await findPublicRow('komika', {
      slug: `eq.${rawSlug}`,
      published: 'eq.true',
      status: 'eq.active',
    }));
  }

  if (section === 'recap' && rawSlug && segments.length === 2 && /^\d{4}$/.test(rawSlug)) {
    const year = Number(rawSlug);
    if (year < 1900) return false;
    return Boolean(await findPublicRow('annual_recaps', {
      year: `eq.${year}`,
      published: 'eq.true',
    }));
  }

  return false;
}

export default async function middleware(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname;

  if (pathname === '/api' || pathname.startsWith('/api/') || pathname === '/assets' || pathname.startsWith('/assets/')) {
    return next();
  }
  if (PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return next();
  }
  if (/^\/stage\/[0-9a-f]{64}$/.test(pathname)) {
    return next();
  }

  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  if (normalizedPath !== pathname) {
    return Response.redirect(new URL(`${normalizedPath}${url.search}`, url.origin), 308);
  }
  if (STATIC_ROUTES.has(pathname)) return next();

  const firstSegment = pathname.split('/').filter(Boolean)[0] ?? '';
  if (!DYNAMIC_PREFIXES.has(firstSegment)) {
    return /\.[^/]+$/.test(pathname) ? next() : notFound(request.method);
  }

  try {
    return await routeExists(pathname) ? next() : notFound(request.method);
  } catch (error) {
    console.error('Public route validation failed.', error);
    return unavailable(request.method);
  }
}
